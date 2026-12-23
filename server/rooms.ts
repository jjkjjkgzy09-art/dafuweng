import { randomBytes } from "node:crypto";
import { AVATARS, MAX_PLAYERS, ROOM_CODE_LEN } from "../shared/constants";
import {
  BOT_NICKNAMES,
  duplicateNicknameError,
  isNicknameTaken,
  nicknamesEqual,
  pickUniqueNickname,
  sanitizeNickname,
} from "../shared/nicknames";
import type { AvatarId, GameState } from "../shared/types";
import { AI_DELAY_MS, DICE_ANIMATION_MS, HOP_MS_PER_TILE, HOP_SETTLE_MS, TURN_TIMEOUT_MS } from "../shared/constants";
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
  actionSportsPick,
  debugLandOnSports,
  debugLandOnTile,
  debugPrepareRound,
  actionStock,
  actionStockConfirm,
  actionUpgrade,
  actionUseCard,
  advanceIfCurrentBankrupt,
  createLobbyState,
  currentPlayer,
  makePlayer,
  isSportsBetOpen,
  isStockMarketOpen,
  snapshot,
  startGame,
  timeoutSportsBet,
  timeoutStockMarket,
} from "./game";
import type { PropertyKind } from "../shared/types";
import { autoHumanTimeout, runAiSportsBet, runAiStockMarket, runAiTurn } from "./ai";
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

function roomNames(state: GameState, exceptId?: string): string[] {
  return state.players.filter((p) => p.id !== exceptId).map((p) => p.name);
}

function nicknameConflict(state: GameState, name: string, exceptId?: string): string | null {
  if (isNicknameTaken(name, roomNames(state, exceptId))) return duplicateNicknameError(name);
  return null;
}

function isOriginalHuman(player: { isBot: boolean }): boolean {
  return !player.isBot;
}

function needsAiControl(player: { isBot: boolean; connected: boolean }): boolean {
  return player.isBot || !player.connected;
}

function sessionForPlayer(room: Room, playerId: string): SeatSession | undefined {
  for (const session of room.sessions.values()) {
    if (session.playerId === playerId) return session;
  }
  return undefined;
}

function pushSystemLog(state: GameState, text: string) {
  state.log = [...state.log, { id: `sys_${Date.now()}_${state.log.length}`, text, at: Date.now() }];
}

export class RoomManager {
  rooms = new Map<string, Room>();
  tokenIndex = new Map<string, SeatSession>();
  broadcast: Broadcast = () => {};

  createRoom(name: string, avatar: AvatarId): { room: Room; session: SeatSession; error?: string } {
    let code = makeCode();
    while (this.rooms.has(code)) code = makeCode();
    const playerId = `p_${makeToken().slice(0, 10)}`;
    const state = createLobbyState(code, playerId);
    const player = makePlayer(playerId, sanitizeNickname(name), freeAvatar(state, avatar), 0, true, false);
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
    const clean = sanitizeNickname(name);
    if (room.state.phase === "playing") return this.rejoinPlaying(room, clean);
    if (room.state.phase !== "lobby") return { error: "对局已经开始，无法加入" };
    if (room.state.players.length >= MAX_PLAYERS) return { error: "房间已满" };
    const conflict = nicknameConflict(room.state, clean);
    if (conflict) return { error: conflict };
    const playerId = `p_${makeToken().slice(0, 10)}`;
    const seat = nextSeat(room.state);
    const player = makePlayer(playerId, clean, freeAvatar(room.state, avatar), seat, false, false);
    room.state.players.push(player);
    const session: SeatSession = { token: makeToken(), playerId, roomCode: room.code };
    room.sessions.set(session.token, session);
    this.tokenIndex.set(session.token, session);
    pushSystemLog(room.state, `${player.name} 加入了房间`);
    return { room, session };
  }

  private rejoinPlaying(room: Room, clean: string): { room?: Room; session?: SeatSession; error?: string } {
    const match = room.state.players.find((p) => isOriginalHuman(p) && nicknamesEqual(p.name, clean));
    if (match) {
      if (match.connected) return { error: "该昵称正在对局中，无法重复加入" };
      match.connected = true;
      match.isBot = false;
      let session = sessionForPlayer(room, match.id);
      if (!session) {
        session = { token: makeToken(), playerId: match.id, roomCode: room.code };
        room.sessions.set(session.token, session);
        this.tokenIndex.set(session.token, session);
      }
      pushSystemLog(room.state, `${match.name} 重新回到了对局`);
      return { room, session };
    }
    const reclaimable = room.state.players.filter((p) => isOriginalHuman(p) && !p.connected).map((p) => p.name);
    if (reclaimable.length) {
      return {
        error: `对局已开始，若你是中途退出的玩家，请用原昵称（${reclaimable.join("、")}）重新加入房间`,
      };
    }
    return { error: "对局已经开始，无法加入" };
  }

  reconnect(token: string): { room?: Room; session?: SeatSession; error?: string } {
    const session = this.tokenIndex.get(token);
    if (!session) return { error: "会话已失效" };
    const room = this.rooms.get(session.roomCode);
    if (!room) return { error: "房间已解散" };
    const player = room.state.players.find((p) => p.id === session.playerId);
    if (!player) return { error: "座位不存在" };
    player.connected = true;
    player.isBot = false;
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
    const preferred = BOT_NICKNAMES[seat] ?? `电脑${seat + 1}`;
    const name = pickUniqueNickname(preferred, roomNames(room.state));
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

  rename(room: Room, playerId: string, name: string): string | null {
    if (room.state.phase !== "lobby") return "对局开始后不能改昵称";
    const player = room.state.players.find((p) => p.id === playerId);
    if (!player || player.isBot) return "无法修改昵称";
    const clean = sanitizeNickname(name);
    const conflict = nicknameConflict(room.state, clean, playerId);
    if (conflict) return conflict;
    player.name = clean;
    return null;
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
      case "sportsPick":
        return actionSportsPick(s, playerId, payload.side === "B" ? "B" : "A");
      case "debugLandSports":
        return debugLandOnSports(s, playerId);
      case "debugPrepareRound":
        return debugPrepareRound(s, Number(payload.round));
      case "debugLandTile":
        return debugLandOnTile(s, playerId, Number(payload.tileId));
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
      case "rename":
        return this.rename(room, playerId, String(payload.name ?? ""));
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
    if (isSportsBetOpen(room.state)) {
      const botsPending = room.state.players.some(
        (p) => needsAiControl(p) && !p.bankrupt && room.state.sportsBet?.picks[p.id] !== "A" && room.state.sportsBet?.picks[p.id] !== "B",
      );
      if (botsPending && room.state.sportsBet?.step === "picking") {
        room.aiTimer = setTimeout(() => {
          const acted = runAiSportsBet(room.state);
          if (acted) this.broadcast(room);
          this.schedule(room);
        }, AI_DELAY_MS);
      }
      const timeoutAt =
        room.state.sportsBet?.step === "result"
          ? (room.state.sportsBet.resultUntil ?? Date.now())
          : (room.state.sportsBet?.timeoutAt ?? Date.now());
      const waitMs = Math.max(25, timeoutAt - Date.now());
      room.turnTimer = setTimeout(() => {
        if (timeoutSportsBet(room.state)) this.broadcast(room);
        this.schedule(room);
      }, waitMs);
      return;
    }
    if (isStockMarketOpen(room.state)) {
      const botsPending = room.state.players.some(
        (p) => needsAiControl(p) && !p.bankrupt && !room.state.stockMarket?.confirmations[p.id],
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
    if (cur.bankrupt) {
      if (advanceIfCurrentBankrupt(room.state)) this.broadcast(room);
      if (room.state.phase === "playing" && currentPlayer(room.state) && !currentPlayer(room.state)!.bankrupt) {
        this.schedule(room);
      }
      return;
    }
    const needsAi = needsAiControl(cur);
    if (needsAi) {
      const hops = room.state.lastMove?.path.length ?? 0;
      const presenting = Boolean(room.state.dice || hops);
      const presentationMs = presenting
        ? DICE_ANIMATION_MS + hops * HOP_MS_PER_TILE + HOP_SETTLE_MS + 320
        : 0;
      const delay =
        room.state.turnPhase === "preRoll" ? AI_DELAY_MS + presentationMs : AI_DELAY_MS + presentationMs;
      room.aiTimer = setTimeout(() => {
        const acted = runAiTurn(room.state);
        if (acted) this.broadcast(room);
        this.schedule(room);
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
    player.isBot = false;
  }

  view(room: Room): GameState {
    return snapshot(room.state);
  }
}

export type { Room };
