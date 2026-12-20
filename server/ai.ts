import { MARKET_CARD_PRICE, lotterySalesOpen } from "../shared/constants";
import { TILES, tileById } from "../shared/board";
import { buildCost } from "../shared/properties";
import type { CardId, GameState, PlayerState, PropertyKind } from "../shared/types";
import {
  actionBuy,
  actionBuyCard,
  actionEndTurn,
  actionLottery,
  actionLotterySkip,
  actionRoll,
  actionSkipBuild,
  actionSkipUpgrade,
  actionStock,
  actionUpgrade,
  actionUseCard,
  currentPlayer,
} from "./game";

const TYPE_CYCLE: PropertyKind[] = ["signature", "residential", "resort", "nightmarket"];

function richestRival(state: GameState, me: PlayerState): PlayerState | undefined {
  return [...state.players]
    .filter((p) => !p.bankrupt && p.id !== me.id)
    .sort((a, b) => b.cash - a.cash)[0];
}

function pickBuildType(state: GameState, me: PlayerState, tileId: number): PropertyKind {
  const city = tileById(tileId).name;
  const owned = state.tiles.filter((t) => t.ownerId === me.id && t.level > 0);
  const used = new Set(owned.map((t) => t.propertyType));
  if (!used.has("signature") || Math.random() < 0.45) return "signature";
  const unused = TYPE_CYCLE.filter((k) => k !== "signature" && !used.has(k));
  if (unused.length) return unused[me.seat % unused.length]!;
  if (city === "成都" || city === "重庆" || city === "大连" || city === "保定" || city === "杭州" || city === "牡丹江") {
    return "signature";
  }
  return TYPE_CYCLE[(me.seat + tileId) % TYPE_CYCLE.length]!;
}

function tryUseCard(state: GameState, me: PlayerState) {
  if (state.turnPhase !== "preRoll" || me.cards.length === 0) return;
  const cards = [...me.cards];
  const rival = richestRival(state, me);

  const tryCard = (card: CardId, opts: Parameters<typeof actionUseCard>[3]) => {
    if (!me.cards.includes(card)) return false;
    return actionUseCard(state, me.id, card, opts) === null;
  };

  if (cards.includes("equalize") && rival && rival.cash > me.cash + 2500) {
    if (tryCard("equalize", { targetId: rival.id })) return;
  }
  if (cards.includes("tax") && rival && rival.cash > 4000) {
    if (tryCard("tax", { targetId: rival.id })) return;
  }
  if (cards.includes("roadblock")) {
    const tileId = (me.position + 3) % 48;
    if (!state.tiles[tileId]!.trap && tryCard("roadblock", { tileId })) return;
  }
  if (cards.includes("bomb")) {
    const tileId = (me.position + 5) % 48;
    if (!state.tiles[tileId]!.trap && tryCard("bomb", { tileId })) return;
  }
  if (cards.includes("demolish")) {
    const target = TILES.find((t) => {
      const rt = state.tiles[t.id]!;
      return rt.ownerId && rt.ownerId !== me.id && rt.level >= 2;
    });
    if (target && tryCard("demolish", { tileId: target.id })) return;
  }
  if (cards.includes("forcebuy") && me.cash > 5000) {
    const target = TILES.find((t) => {
      const rt = state.tiles[t.id]!;
      const price = t.price ?? 2200;
      return (t.kind === "city" || t.kind === "rail") && rt.ownerId && rt.ownerId !== me.id && me.cash > price + 2000;
    });
    if (target && tryCard("forcebuy", { tileId: target.id })) return;
  }
  if (cards.includes("stay") && rival) {
    const tile = state.tiles[rival.position]!;
    if (tile.ownerId === me.id && tile.level >= 2 && tryCard("stay", { targetId: rival.id })) return;
  }
  if (cards.includes("remote")) {
    if (tryCard("remote", { dice: 1 + Math.floor(Math.random() * 6) })) return;
  }
  if (cards.includes("scapegoat") && Math.random() < 0.35) {
    tryCard("scapegoat", {});
  }
}

function tryUpgrade(state: GameState, me: PlayerState) {
  const tileId = me.position;
  const def = TILES[tileId];
  const rt = state.tiles[tileId];
  if (!def || def.kind !== "city" || !rt || rt.ownerId !== me.id || rt.mortgaged || rt.level >= 4) return;
  const kind = rt.propertyType ?? pickBuildType(state, me, tileId);
  const cost = buildCost(rt.level + 1, kind, def.name);
  if (me.cash > cost + 2800) {
    actionUpgrade(state, me.id, tileId, rt.level <= 0 ? kind : undefined);
  }
}

export function runAiTurn(state: GameState): boolean {
  const me = currentPlayer(state);
  if (!me || state.phase !== "playing") return false;
  if (!me.isBot && me.connected) return false;

  if (state.turnPhase === "preRoll") {
    tryUseCard(state, me);
    if (me.lotteryPromptedRound !== state.round) {
      const buyChance = me.cash > 6000 ? 0.62 : me.cash > 3500 ? 0.42 : 0.22;
      if (lotterySalesOpen(state.round) && me.cash >= 200 && Math.random() < buyChance) actionLottery(state, me.id);
      else actionLotterySkip(state, me.id);
    }
    if (me.cash > MARKET_CARD_PRICE + 4000 && me.cards.length < 2 && Math.random() < 0.3) {
      actionBuyCard(state, me.id);
    }
    if (me.cash > 5000 && Math.random() < 0.3) {
      const s = state.stocks[Math.floor(Math.random() * state.stocks.length)]!;
      const qty = Math.max(1, Math.floor(800 / s.price));
      actionStock(state, me.id, s.symbol, qty, "buy", Math.random() < 0.2);
    }
    actionRoll(state, me.id);
    return true;
  }

  if (state.turnPhase === "awaitBuy" && state.pending?.type === "buy") {
    const price = state.pending.price;
    const accept = me.cash >= price + 2200;
    actionBuy(state, me.id, accept);
    return true;
  }

  if (state.turnPhase === "awaitBuild" && state.pending?.type === "build") {
    const tileId = state.pending.tileId;
    const kind = pickBuildType(state, me, tileId);
    const cost = buildCost(1, kind, tileById(tileId).name);
    if (!state.upgradedThisTurn && me.cash >= cost + 1800) actionUpgrade(state, me.id, tileId, kind);
    else actionSkipBuild(state, me.id);
    return true;
  }

  if (state.turnPhase === "awaitUpgrade" && state.pending?.type === "upgrade") {
    const tileId = state.pending.tileId;
    const cost = state.pending.cost;
    if (!state.upgradedThisTurn && me.cash >= cost + 1800) actionUpgrade(state, me.id, tileId);
    else actionSkipUpgrade(state, me.id);
    return true;
  }

  if (state.turnPhase === "postRoll") {
    if (!state.upgradedThisTurn) tryUpgrade(state, me);
    actionEndTurn(state, me.id);
    return true;
  }

  return false;
}

export function autoHumanTimeout(state: GameState): boolean {
  const me = currentPlayer(state);
  if (!me || me.isBot) return false;
  if (state.turnPhase === "awaitBuy") {
    actionBuy(state, me.id, false);
    return true;
  }
  if (state.turnPhase === "awaitBuild") {
    actionSkipBuild(state, me.id);
    return true;
  }
  if (state.turnPhase === "awaitUpgrade") {
    actionSkipUpgrade(state, me.id);
    return true;
  }
  if (state.turnPhase === "preRoll") {
    if (me.lotteryPromptedRound !== state.round) actionLotterySkip(state, me.id);
    actionRoll(state, me.id);
    return true;
  }
  if (state.turnPhase === "postRoll") {
    actionEndTurn(state, me.id);
    return true;
  }
  return false;
}
