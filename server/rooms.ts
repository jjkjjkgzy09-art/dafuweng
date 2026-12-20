import { randomBytes } from "node:crypto";
import { AVATARS, MAX_PLAYERS, ROOM_CODE_LEN, TAUNTS } from "../shared/constants";
import type { AvatarId, GameState } from "../shared/types";
import { AI_DELAY_MS, HOP_MS_PER_TILE, TURN_TIMEOUT_MS } from "../shared/constants";
import {
  actionBuy,
  actionBuyCard,
  actionCommerceSelect,
  actionEndGame,
  actionEndTurn,
  actionLoan,
  actionLottery,
  actionLotterySkip,
  actionMortgage,
  actionPayJail,
  actionRailTransfer,
  actionRoll,
  actionSkipBuild,
  actionSkipUpgrade,
  actionStock,
  actionStockConfirm,
  actionUpgrade,
  actionUseCard,
  addChat,
  createLobbyState,
  currentPlayer,
  makePlayer,
  isStockMarketOpen,
  snapshot,
  startGame,
  timeoutStockMarket,
} from "./game";
import type { PropertyKind } from "../shared/types";
import { autoHumanTimeout, runAiStockMarket, runAiTurn } from "./ai";
import type { CardId, StockSymbol } from "../shared/types";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface SeatSession {
  token: string;
  playerId: string;
  roomCode: string;
}

interface Room {
  code: string;
  state: GameState;
  sessions: Map<string, SeatSession>;
  sockets: Map<string, string>;
  aiTimer: NodeJS.Timeout | null;
  turnTimer: NodeJS.Timeout | null;
}

type Broadcast = (room: Room) => void;

function makeCode(): string {
  let s = "";
  for (let i = 0; i < ROOM_CODE_LEN; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

function makeToken(): string {
  return randomBytes(16).toString("hex");
}

function nextSeat(state: GameState): number {
  const used = new Set(state.players.map((p) => p.seat));
  for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i;
  return -1;
}

function usedAvatars(state: GameState): Set<AvatarId> {
  return new Set(state.players.map((p) => p.avatar));
}

function freeAvatar(state: GameState, prefer?: AvatarId): AvatarId {
  const used = usedAvatars(state);
  if (prefer && !used.has(prefer)) return prefer;
  const found = AVATARS.find((a) => !used.has(a.id));
  return (found?.id ?? "panda") as AvatarId;
}

const BOT_NAMES = ["团子酱", "喵掌柜", "狐小闹", "柴柴总", "兔斯基", "龙小宝"];

export class RoomManager {
  rooms = new Map<string, Room>();
  tokenIndex = new Map<string, SeatSession>();
  broadcast: Broadcast = () => {};

  createRoom(name: string, avatar: AvatarId): { room: Room; session: SeatSession; error?: string } {
    let code = makeCode();
    while (this.rooms.has(code)) code = makeCode();
    const playerId = `p_${makeToken().slice(0, 10)}`;
    const state = createLobbyState(code, playerId);
    const player = makePlayer(playerId, sanitizeName(name), freeAvatar(state, avatar), 0, true, false);
    state.players.push(player);
    const session: SeatSession = { token: makeToken(), playerId, roomCode: code };
    const room: Room = {
      code,
      state,
      sessions: new Map([[session.token, session]]),
      sockets: new Map(),
      aiTimer: null,
      turnTimer: null,
    };
    this.rooms.set(code, room);
    this.tokenIndex.set(session.token, session);
    return { room, session };
  }

  joinRoom(code: string, name: string, avatar: AvatarId): { room?: Room; session?: SeatSession; error?: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { error: "房间不存在" };
    if (room.state.phase !== "lobby") return { error: "对局已经开始，无法加入" };
    if (room.state.players.length >= MAX_PLAYERS) return { error: "房间已满" };
    const playerId = `p_${makeToken().slice(0, 10)}`;
    const seat = nextSeat(room.state);
    const player = makePlayer(playerId, sanitizeName(name), freeAvatar(room.state, avatar), seat, false, false);
    room.state.players.push(player);
    const session: SeatSession = { token: makeToken(), playerId, roomCode: room.code };
    room.sessions.set(session.token, session);
    this.tokenIndex.set(session.token, session);
    room.state.chat = [
      ...room.state.chat,
      {
        id: `sys_${Date.now()}`,
        playerId: "system",
        name: "系统",
        text: `${player.name} 加入了房间`,
        kind: "system",
        at: Date.now(),
      },
    ];
    return { room, session };
  }

  reconnect(token: string): { room?: Room; session?: SeatSession; error?: string } {
    const session = this.tokenIndex.get(token);
    if (!session) return { error: "会话已失效" };
    const room = this.rooms.get(session.roomCode);
    if (!room) return { error: "房间已解散" };
    const player = room.state.players.find((p) => p.id === session.playerId);
    if (!player) return { error: "座位不存在" };
    player.connected = true;
    return { room, session };
  }

  bindSocket(room: Room, playerId: string, socketId: string) {
    room.sockets.set(socketId, playerId);
  }

  unbindSocket(socketId: string): { room: Room; playerId: string } | null {
    for (const room of this.rooms.values()) {
      const playerId = room.sockets.get(socketId);
      if (playerId) {
        room.sockets.delete(socketId);
        const still = [...room.sockets.values()].includes(playerId);
        if (!still) {
          const p = room.state.players.find((x) => x.id === playerId);
          if (p && !p.isBot) p.connected = false;
        }
        return { room, playerId };
      }
    }
    return null;
  }

  addBot(room: Room, hostId: string): string | null {
    if (room.state.hostId !== hostId) return "只有房主可以添加电脑";
    if (room.state.phase !== "lobby") return "对局已开始";
    if (room.state.players.length >= MAX_PLAYERS) return "座位已满";
    const seat = nextSeat(room.state);
    const avatar = freeAvatar(room.state);
    const name = BOT_NAMES[seat] ?? `电脑${seat + 1}`;
    const bot = makePlayer(`bot_${seat}_${Date.now().toString(36)}`, name, avatar, seat, false, true);
    room.state.players.push(bot);
    return null;
  }

  removeBot(room: Room, hostId: string, botId: string): string | null {
    if (room.state.hostId !== hostId) return "只有房主可以移除电脑";
    if (room.state.phase !== "lobby") return "对局已开始";
    const idx = room.state.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx < 0) return "找不到该电脑";
    room.state.players.splice(idx, 1);
    return null;
  }

  start(room: Room, hostId: string): string | null {
    if (room.state.hostId !== hostId) return "只有房主可以开始";
    return startGame(room.state);
  }

  handle(room: Room, playerId: string, event: string, payload: Record<string, unknown>): string | null {
    const s = room.state;
    switch (event) {
      case "roll":
        return actionRoll(s, playerId);
      case "buy":
        return actionBuy(s, playerId, true);
      case "skipBuy":
        return actionBuy(s, playerId, false);
      case "railTransfer":
        return actionRailTransfer(
          s,
          playerId,
          payload.tileId === undefined || payload.tileId === null ? null : Number(payload.tileId),
        );
      case "commerceSelect":
        return actionCommerceSelect(s, playerId, Number(payload.tileId));
      case "upgrade":
        return actionUpgrade(s, playerId, Number(payload.tileId), payload.propertyType as PropertyKind | undefined);
      case "skipBuild":
        return actionSkipBuild(s, playerId);
      case "skipUpgrade":
        return actionSkipUpgrade(s, playerId);
      case "useCard":
        return actionUseCard(s, playerId, payload.card as CardId, {
          targetId: payload.targetId as string | undefined,
          tileId: payload.tileId === undefined ? undefined : Number(payload.tileId),
          dice: payload.dice === undefined ? undefined : Number(payload.dice),
          equalizeAll: Boolean(payload.equalizeAll),
        });
      case "buyCard":
        return actionBuyCard(s, playerId);
      case "stock":
        return actionStock(
          s,
          playerId,
          payload.symbol as StockSymbol,
          Number(payload.shares),
          payload.side as "buy" | "sell",
          Boolean(payload.leverage),
        );
      case "stockConfirm":
        return actionStockConfirm(s, playerId);
      case "lottery":
        return actionLottery(s, playerId, payload.number === undefined ? undefined : Number(payload.number));
      case "lotterySkip":
        return actionLotterySkip(s, playerId);
      case "mortgage":
        return actionMortgage(s, playerId, Number(payload.tileId), Boolean(payload.on));
      case "loan":
        return actionLoan(s, playerId, Number(payload.amount), Boolean(payload.repay));
      case "payJail":
        return actionPayJail(s, playerId);
      case "endTurn":
        return actionEndTurn(s, playerId);
      case "endGame":
        return actionEndGame(s, playerId);
      case "chat":
        addChat(s, playerId, String(payload.text ?? ""), "chat");
        return null;
      case "taunt": {
        const text = String(payload.text ?? "");
        if (!(TAUNTS as readonly string[]).includes(text)) return "无效表情";
        addChat(s, playerId, text, "taunt");
        return null;
      }
      default:
        return "未知操作";
    }
  }

  schedule(room: Room) {
    if (room.aiTimer) clearTimeout(room.aiTimer);
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.aiTimer = null;
    room.turnTimer = null;
    if (room.state.phase !== "playing") return;
    if (isStockMarketOpen(room.state)) {
      const botsPending = room.state.players.some(
        (p) => p.isBot && !p.bankrupt && !room.state.stockMarket?.confirmations[p.id],
      );
      if (botsPending) {
        room.aiTimer = setTimeout(() => {
          const acted = runAiStockMarket(room.state);
          if (acted) this.broadcast(room);
          this.schedule(room);
        }, AI_DELAY_MS);
      }
      const timeoutAt = room.state.stockMarket?.timeoutAt ?? Date.now();
      const waitMs = Math.max(25, timeoutAt - Date.now());
      room.turnTimer = setTimeout(() => {
        if (timeoutStockMarket(room.state)) this.broadcast(room);
        this.schedule(room);
      }, waitMs);
      return;
    }
    const cur = currentPlayer(room.state);
    if (!cur) return;
    const needsAi = cur.isBot || !cur.connected;
    if (needsAi) {
      const hops = room.state.lastMove?.path.length ?? 0;
      const delay =
        room.state.turnPhase === "preRoll" ? AI_DELAY_MS : AI_DELAY_MS + hops * HOP_MS_PER_TILE + 320;
      room.aiTimer = setTimeout(() => {
        const acted = runAiTurn(room.state);
        if (acted) {
          this.broadcast(room);
          this.schedule(room);
        }
      }, delay);
    } else {
      room.turnTimer = setTimeout(() => {
        autoHumanTimeout(room.state);
        this.broadcast(room);
        this.schedule(room);
      }, TURN_TIMEOUT_MS);
    }
  }

  leave(room: Room, playerId: string) {
    const player = room.state.players.find((p) => p.id === playerId);
    if (!player) return;
    for (const [token, session] of [...room.sessions.entries()]) {
      if (session.playerId === playerId) {
        room.sessions.delete(token);
        this.tokenIndex.delete(token);
      }
    }
    for (const [socketId, pid] of [...room.sockets.entries()]) {
      if (pid === playerId) room.sockets.delete(socketId);
    }
    if (room.state.phase === "lobby") {
      room.state.players = room.state.players.filter((p) => p.id !== playerId);
      if (room.state.hostId === playerId) {
        const nextHost = room.state.players.find((p) => !p.isBot) ?? room.state.players[0];
        if (nextHost) {
          room.state.hostId = nextHost.id;
          nextHost.isHost = true;
        }
      }
      if (!room.state.players.some((p) => !p.isBot)) {
        this.rooms.delete(room.code);
      }
      return;
    }
    player.connected = false;
    player.isBot = true;
  }

  view(room: Room): GameState {
    return snapshot(room.state);
  }
}

function sanitizeName(name: string): string {
  const n = name.trim().slice(0, 12);
  return n || "无名富翁";
}

export type { Room };
