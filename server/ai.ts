import { LOTTERY_TICKET_PRICE, MARKET_CARD_PRICE, lotterySalesOpen } from "../shared/constants";
import { TILES, activeTileIdsOf, isTileIdActive, nextActiveTileId, tileById } from "../shared/board";
import { discountedUpgradeCost } from "../shared/commerce";
import { computeCityToll } from "../shared/tolls";
import { buildCost, propertyCurrentValue } from "../shared/properties";
import { RAIL_PRICE, railTollForOwner, railUpgradeCost, tileAssetPrice } from "../shared/rails";
import type { CardId, GameState, PlayerState, PropertyKind } from "../shared/types";
import {
  actionBuy,
  actionBuyCard,
  actionCommerceSelect,
  canBuyBlackMarketCard,
  actionEndTurn,
  actionLottery,
  actionLotterySkip,
  actionRailTransfer,
  actionRoll,
  actionSkipBuild,
  actionSkipUpgrade,
  actionSportsPick,
  actionStock,
  actionStockConfirm,
  actionUpgrade,
  actionUseCard,
  advanceIfCurrentBankrupt,
  autoPickSportsBet,
  canTradeStocks,
  currentPlayer,
  isSportsBetOpen,
  isStockMarketOpen,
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
  if (cards.includes("bomb")) {
    const ids = activeTileIdsOf(state);
    let tileId = me.position;
    for (let i = 0; i < 5; i++) tileId = nextActiveTileId(ids, tileId, 1);
    if (isTileIdActive(state, tileId) && !state.tiles[tileId]!.trap && tryCard("bomb", { tileId })) return;
  }
  if (cards.includes("demolish")) {
    const target = TILES.find((t) => {
      const rt = state.tiles[t.id]!;
      return (
        isTileIdActive(state, t.id) &&
        (t.kind === "city" || t.kind === "rail") &&
        rt.ownerId &&
        rt.ownerId !== me.id &&
        rt.level >= 1
      );
    });
    if (target && tryCard("demolish", { tileId: target.id })) return;
  }
  if (cards.includes("forcebuy") && me.cash > 5000) {
    const target = TILES.find((t) => {
      const rt = state.tiles[t.id]!;
      const price =
        t.kind === "rail"
          ? tileAssetPrice(t.kind, t.price) + rt.level * 900
          : propertyCurrentValue(t.name, tileAssetPrice(t.kind, t.price), rt.level, rt.propertyType);
      return (
        isTileIdActive(state, t.id) &&
        (t.kind === "city" || t.kind === "rail") &&
        rt.ownerId &&
        rt.ownerId !== me.id &&
        me.cash > price + 2000
      );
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
  if (cards.includes("scapegoat") && rival && Math.random() < 0.35) {
    tryCard("scapegoat", { targetId: rival.id });
  }
}

function tryStockTrade(state: GameState, me: PlayerState) {
  if (!canTradeStocks(state, me.id)) return;
  const ranked = [...state.stocks].sort((a, b) => {
    const ap = a.prev ? (a.price - a.prev) / a.prev : 0;
    const bp = b.prev ? (b.price - b.prev) / b.prev : 0;
    return ap - bp;
  });
  const dip = ranked[0];
  const surge = ranked[ranked.length - 1];
  if (surge) {
    const held = me.stocks[surge.symbol];
    const pct = surge.prev ? (surge.price - surge.prev) / surge.prev : 0;
    if (held.shares > 0 && pct >= 0.04) {
      actionStock(state, me.id, surge.symbol, held.shares, "sell", false);
    }
    if (held.levShares > 0 && pct >= 0.06) {
      actionStock(state, me.id, surge.symbol, held.levShares, "sell", true);
    }
  }
  if (dip && me.cash > 2800) {
    const pct = dip.prev ? (dip.price - dip.prev) / dip.prev : 0;
    if (pct <= 0.02) {
      const qty = Math.max(1, Math.floor(Math.min(1200, me.cash - 2200) / dip.price));
      if (qty > 0) actionStock(state, me.id, dip.symbol, qty, "buy", me.cash > 7000 && Math.random() < 0.18);
    }
  }
}

function pickAiCommerceProperty(state: GameState, me: PlayerState, tileIds: number[]): number {
  const ranked = [...tileIds].sort((a, b) => computeCityToll(state, b, null, false).toll - computeCityToll(state, a, null, false).toll);
  return ranked[0] ?? tileIds[0]!;
}

function pickAiRailTransfer(state: GameState, me: PlayerState, destinations: number[]): number | null {
  const affordable = destinations.find((id) => {
    const rt = state.tiles[id]!;
    return !rt.ownerId && me.cash >= RAIL_PRICE + 2200;
  });
  if (affordable !== undefined) return affordable;
  const own = destinations.find((id) => state.tiles[id]!.ownerId === me.id);
  if (own !== undefined) return own;
  const safe = destinations.find((id) => {
    const rt = state.tiles[id]!;
    if (!rt.ownerId || rt.ownerId === me.id || rt.mortgaged) return true;
    return me.cash > railTollForOwner(state, rt.ownerId, id) + 2500;
  });
  if (safe !== undefined && Math.random() < 0.35) return safe;
  return null;
}

function tryUpgrade(state: GameState, me: PlayerState) {
  const tileId = me.position;
  const def = TILES[tileId];
  const rt = state.tiles[tileId];
  if (!def || !rt || rt.ownerId !== me.id || rt.mortgaged || rt.level >= 4) return;
  if (def.kind === "rail") {
    const cost = railUpgradeCost(rt.level);
    if (me.cash > cost + 2800) actionUpgrade(state, me.id, tileId);
    return;
  }
  if (def.kind !== "city") return;
  const kind = rt.propertyType ?? pickBuildType(state, me, tileId);
  const cost = discountedUpgradeCost(buildCost(rt.level + 1, kind, def.name), Boolean(me.commerce?.upgradeDiscount));
  if (me.cash > cost + 2800) {
    actionUpgrade(state, me.id, tileId, rt.level <= 0 ? kind : undefined);
  }
}

export function runAiSportsBet(state: GameState): boolean {
  if (!isSportsBetOpen(state) || state.sportsBet?.step !== "picking") return false;
  let acted = false;
  for (const me of state.players) {
    if (me.bankrupt) continue;
    if (!me.isBot && me.connected) continue;
    if (autoPickSportsBet(state, me.id)) acted = true;
    if (!isSportsBetOpen(state) || state.sportsBet?.step !== "picking") break;
  }
  return acted;
}

export function runAiStockMarket(state: GameState): boolean {
  if (!isStockMarketOpen(state) || state.stockMarket?.step !== "trading") return false;
  let acted = false;
  for (const me of state.players) {
    if (me.bankrupt) continue;
    if (!me.isBot && me.connected) continue;
    if (state.stockMarket.confirmations[me.id]) continue;
    tryStockTrade(state, me);
    if (actionStockConfirm(state, me.id) === null) acted = true;
    if (!isStockMarketOpen(state)) break;
  }
  return acted;
}

export function runAiTurn(state: GameState): boolean {
  const me = currentPlayer(state);
  if (!me || state.phase !== "playing") return false;
  if (me.bankrupt) return advanceIfCurrentBankrupt(state);
  if (isStockMarketOpen(state)) return runAiStockMarket(state);
  if (isSportsBetOpen(state)) return runAiSportsBet(state);
  if (!me.isBot && me.connected) return false;

  if (state.turnPhase === "preRoll") {
    tryUseCard(state, me);
    if (me.lotteryPromptedRound !== state.round) {
      const buyChance = me.cash > 6000 ? 0.62 : me.cash > 3500 ? 0.42 : 0.22;
      if (lotterySalesOpen(state.round) && me.cash >= LOTTERY_TICKET_PRICE && Math.random() < buyChance) actionLottery(state, me.id);
      else actionLotterySkip(state, me.id);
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

  if (state.turnPhase === "awaitRailTransfer" && state.pending?.type === "railTransfer") {
    const dest = pickAiRailTransfer(state, me, state.pending.destinations);
    actionRailTransfer(state, me.id, dest);
    return true;
  }

  if (state.turnPhase === "awaitCommerceSelect" && state.pending?.type === "commerceSelect") {
    const tileId = pickAiCommerceProperty(state, me, state.pending.tileIds);
    actionCommerceSelect(state, me.id, tileId);
    return true;
  }

  if (state.turnPhase === "awaitBuild" && state.pending?.type === "build") {
    const tileId = state.pending.tileId;
    const kind = pickBuildType(state, me, tileId);
    const cost = discountedUpgradeCost(buildCost(1, kind, tileById(tileId).name), Boolean(me.commerce?.upgradeDiscount));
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
    tryStockTrade(state, me);
    if (
      canBuyBlackMarketCard(state, me.id) &&
      me.cash > MARKET_CARD_PRICE + 4000 &&
      me.cards.length < 3 &&
      Math.random() < 0.3
    ) {
      actionBuyCard(state, me.id);
    }
    if (state.turnPhase === "postRoll") actionEndTurn(state, me.id);
    return true;
  }

  return false;
}

export function autoHumanTimeout(state: GameState): boolean {
  if (isStockMarketOpen(state) || isSportsBetOpen(state)) return false;
  const me = currentPlayer(state);
  if (!me) return false;
  if (me.bankrupt) return advanceIfCurrentBankrupt(state);
  if (me.isBot) return false;
  if (state.turnPhase === "awaitBuy") {
    actionBuy(state, me.id, false);
    return true;
  }
  if (state.turnPhase === "awaitRailTransfer") {
    actionRailTransfer(state, me.id, null);
    return true;
  }
  if (state.turnPhase === "awaitCommerceSelect" && state.pending?.type === "commerceSelect") {
    const tileId = pickAiCommerceProperty(state, me, state.pending.tileIds);
    actionCommerceSelect(state, me.id, tileId);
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
