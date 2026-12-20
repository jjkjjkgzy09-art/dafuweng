import { TILES, isTileIdActive, tileById } from "./board";
import { isStockMarketUnlocked } from "./constants";
import type { GameState, PlayerState, StockSymbol, TileRuntime } from "./types";

export type CommercePool = "crisis" | "opportunity";

export type CommerceEventId =
  | "influencer"
  | "subsidy"
  | "celebrity"
  | "renovation"
  | "taxrefund"
  | "regulars"
  | "secretary"
  | "badreview"
  | "leak"
  | "accounting"
  | "prcrisis"
  | "sucker";

export interface CommerceEventDef {
  id: CommerceEventId;
  name: string;
  pool: CommercePool;
  desc: string;
  needsActiveProperty?: boolean;
  needsNightmarket?: boolean;
  needsTradableStock?: boolean;
  needsPropertyPick?: boolean;
}

export interface PropertyTollMod {
  tileId: number;
  mult: number;
  eventId: CommerceEventId;
  name: string;
}

export interface PlayerCommerceBuffs {
  upgradeDiscount: boolean;
  nextRentReceiveBonus: boolean;
  nextRentPayPenalty: boolean;
  nightmarketBoost: boolean;
  pendingForcedSell: boolean;
  propertyTollMods: PropertyTollMod[];
}

export interface TradableHolding {
  symbol: StockSymbol;
  name: string;
  leverage: boolean;
  shares: number;
  price: number;
  marketValue: number;
}

export const COMMERCE_CASH_CAP = 1200;
export const COMMERCE_SUBSIDY = 800;
export const COMMERCE_LEAK_FEE = 600;
export const COMMERCE_PR_FEE = 800;
export const COMMERCE_INFLUENCER_MULT = 1.25;
export const COMMERCE_CELEBRITY_MULT = 1.2;
export const COMMERCE_BADREVIEW_MULT = 0.75;
export const COMMERCE_REGULARS_MULT = 1.3;
export const COMMERCE_SUCKER_MULT = 1.2;
export const COMMERCE_UPGRADE_DISCOUNT = 0.5;
export const COMMERCE_FORCED_SELL_RATIO = 0.05;

export const COMMERCE_EVENTS: CommerceEventDef[] = [
  {
    id: "influencer",
    name: "网红探店",
    pool: "opportunity",
    desc: "选择 1 处自己未抵押的房产，过路费 +25%，持续到你的下回合开始前。",
    needsActiveProperty: true,
    needsPropertyPick: true,
  },
  {
    id: "subsidy",
    name: "商业补贴",
    pool: "opportunity",
    desc: "立即获得 ¥800 现金。",
  },
  {
    id: "celebrity",
    name: "明星代言",
    pool: "opportunity",
    desc: "你所有未抵押的夜市游乐场过路费 +20%，持续到你的下回合开始前。",
    needsNightmarket: true,
  },
  {
    id: "renovation",
    name: "装修优惠",
    pool: "opportunity",
    desc: "下一次成功升级房产半价，使用后消耗。",
  },
  {
    id: "taxrefund",
    name: "意外退税",
    pool: "opportunity",
    desc: "获得当前现金的 5%，最多 ¥1,200。",
  },
  {
    id: "regulars",
    name: "老客户回馈",
    pool: "opportunity",
    desc: "下一次实际收到的房产过路费 +30%，触发后消耗。",
  },
  {
    id: "secretary",
    name: "帅哥秘书的谗言",
    pool: "crisis",
    desc: "下一次任意玩家踩中股市并更新行情后、自由交易开始前，强制卖出你市值最高的可交易持仓的 5%（至少 1 股）。",
    needsTradableStock: true,
  },
  {
    id: "badreview",
    name: "网络差评风波",
    pool: "crisis",
    desc: "随机 1 处你未抵押的房产过路费 -25%，持续到你的下回合开始前。",
    needsActiveProperty: true,
  },
  {
    id: "leak",
    name: "商铺漏水",
    pool: "crisis",
    desc: "支付 ¥600 维修费。",
  },
  {
    id: "accounting",
    name: "财务核算失误",
    pool: "crisis",
    desc: "损失当前现金的 5%，最多 ¥1,200。",
  },
  {
    id: "prcrisis",
    name: "公关危机",
    pool: "crisis",
    desc: "支付 ¥800 公关费。",
  },
  {
    id: "sucker",
    name: "冤大头客户",
    pool: "crisis",
    desc: "下一次实际支付的房产过路费 +20%，触发后消耗。",
  },
];

export const COMMERCE_EVENT_BY_ID: Record<CommerceEventId, CommerceEventDef> = Object.fromEntries(
  COMMERCE_EVENTS.map((ev) => [ev.id, ev]),
) as Record<CommerceEventId, CommerceEventDef>;

export function emptyCommerceBuffs(): PlayerCommerceBuffs {
  return {
    upgradeDiscount: false,
    nextRentReceiveBonus: false,
    nextRentPayPenalty: false,
    nightmarketBoost: false,
    pendingForcedSell: false,
    propertyTollMods: [],
  };
}

export function commercePoolOfDie(die: number): CommercePool {
  return die <= 3 ? "crisis" : "opportunity";
}

export function cashPercentDelta(cash: number): number {
  return Math.min(COMMERCE_CASH_CAP, Math.round(Math.max(0, cash) * 0.05));
}

export function forcedSellShares(shares: number): number {
  if (shares <= 0) return 0;
  return Math.min(shares, Math.max(1, Math.ceil(shares * COMMERCE_FORCED_SELL_RATIO)));
}

export function discountedUpgradeCost(cost: number, hasDiscount: boolean): number {
  if (!hasDiscount) return cost;
  return Math.max(0, Math.round(cost * COMMERCE_UPGRADE_DISCOUNT));
}

export function isActiveProperty(rt: TileRuntime | undefined, playerId: string): boolean {
  if (!rt || rt.ownerId !== playerId || rt.mortgaged) return false;
  return tileById(rt.id).kind === "city";
}

export function activePropertiesOf(state: GameState, playerId: string): TileRuntime[] {
  return TILES.filter(
    (t) => t.kind === "city" && isTileIdActive(state, t.id) && isActiveProperty(state.tiles[t.id], playerId),
  ).map((t) => state.tiles[t.id]!);
}

export function activeNightmarketsOf(state: GameState, playerId: string): TileRuntime[] {
  return activePropertiesOf(state, playerId).filter((rt) => rt.propertyType === "nightmarket" && rt.level > 0);
}

export function listTradableHoldings(state: GameState, player: PlayerState): TradableHolding[] {
  const holdings: TradableHolding[] = [];
  for (const stock of state.stocks) {
    const h = player.stocks[stock.symbol];
    if (!h) continue;
    if (h.shares > 0) {
      holdings.push({
        symbol: stock.symbol,
        name: stock.name,
        leverage: false,
        shares: h.shares,
        price: stock.price,
        marketValue: h.shares * stock.price,
      });
    }
    if (h.levShares > 0) {
      holdings.push({
        symbol: stock.symbol,
        name: stock.name,
        leverage: true,
        shares: h.levShares,
        price: stock.price,
        marketValue: h.levShares * stock.price,
      });
    }
  }
  return holdings.sort((a, b) => {
    if (b.marketValue !== a.marketValue) return b.marketValue - a.marketValue;
    if (a.symbol !== b.symbol) return a.symbol.localeCompare(b.symbol);
    return Number(a.leverage) - Number(b.leverage);
  });
}

export function hasTradableStock(state: GameState, player: PlayerState): boolean {
  return listTradableHoldings(state, player).length > 0;
}

export function isCommerceEventEligible(state: GameState, player: PlayerState, ev: CommerceEventDef): boolean {
  if (ev.needsActiveProperty && activePropertiesOf(state, player.id).length === 0) return false;
  if (ev.needsNightmarket && activeNightmarketsOf(state, player.id).length === 0) return false;
  if (ev.needsTradableStock && !hasTradableStock(state, player)) return false;
  if (ev.id === "secretary" && !isStockMarketUnlocked(state.round)) return false;
  return true;
}

export function eligibleCommerceEvents(state: GameState, player: PlayerState, pool: CommercePool): CommerceEventDef[] {
  return COMMERCE_EVENTS.filter((ev) => ev.pool === pool && isCommerceEventEligible(state, player, ev));
}

export function commerceEventsOfPool(pool: CommercePool): CommerceEventDef[] {
  return COMMERCE_EVENTS.filter((ev) => ev.pool === pool);
}

export interface CommerceTollAdjust {
  toll: number;
  notes: string[];
  consumeReceiveBonus: boolean;
  consumePayPenalty: boolean;
}

export function applyCommerceTollAdjustments(
  state: GameState,
  tileId: number,
  visitor: PlayerState | null,
  baseToll: number,
): CommerceTollAdjust {
  const notes: string[] = [];
  let toll = baseToll;
  const rt = state.tiles[tileId];
  const owner = rt?.ownerId ? state.players.find((p) => p.id === rt.ownerId) : undefined;
  let consumeReceiveBonus = false;
  let consumePayPenalty = false;
  if (!rt || !owner || toll <= 0) {
    return { toll, notes, consumeReceiveBonus, consumePayPenalty };
  }

  const tileMod = owner.commerce?.propertyTollMods.find((mod) => mod.tileId === tileId);
  if (tileMod) {
    toll = Math.round(toll * tileMod.mult);
    notes.push(`${tileMod.name} ×${tileMod.mult}`);
  }

  if (owner.commerce?.nightmarketBoost && rt.propertyType === "nightmarket" && !rt.mortgaged) {
    toll = Math.round(toll * COMMERCE_CELEBRITY_MULT);
    notes.push("明星代言 ×1.2");
  }

  if (owner.commerce?.nextRentReceiveBonus) {
    toll = Math.round(toll * COMMERCE_REGULARS_MULT);
    notes.push("老客户回馈 ×1.3");
    consumeReceiveBonus = true;
  }

  if (visitor?.commerce?.nextRentPayPenalty) {
    toll = Math.round(toll * COMMERCE_SUCKER_MULT);
    notes.push("冤大头客户 ×1.2");
    consumePayPenalty = true;
  }

  return { toll: Math.max(0, Math.round(toll)), notes, consumeReceiveBonus, consumePayPenalty };
}

export function commerceBuffBadges(player: PlayerState): string[] {
  const buffs = player.commerce ?? emptyCommerceBuffs();
  const badges: string[] = [];
  if (player.scapegoatTargetId) {
    badges.push(`🐐 嫁祸待命 · 下次住院转给指定对手`);
  }
  for (const mod of buffs.propertyTollMods) {
    const tile = tileById(mod.tileId);
    const pct = Math.round((mod.mult - 1) * 100);
    const sign = pct > 0 ? `+${pct}%` : `${pct}%`;
    badges.push(`💼 ${mod.name} · ${tile.name} 过路费 ${sign}（下回合开始前）`);
  }
  if (buffs.nightmarketBoost) badges.push("💼 明星代言 · 夜市过路费 +20%（下回合开始前）");
  if (buffs.upgradeDiscount) badges.push("💼 装修优惠 · 下次升级半价（待使用）");
  if (buffs.nextRentReceiveBonus) badges.push("💼 老客户回馈 · 下次收到过路费 +30%（待触发）");
  if (buffs.nextRentPayPenalty) badges.push("💼 冤大头客户 · 下次支付过路费 +20%（待触发）");
  if (buffs.pendingForcedSell) badges.push("💼 帅哥秘书的谗言 · 下次股市开盘前强制卖出（待触发）");
  return badges;
}

export function clearTurnScopedCommerceBuffs(player: PlayerState): string[] {
  const buffs = player.commerce ?? emptyCommerceBuffs();
  const cleared: string[] = [];
  if (buffs.propertyTollMods.length) {
    cleared.push(...buffs.propertyTollMods.map((mod) => mod.name));
    buffs.propertyTollMods = [];
  }
  if (buffs.nightmarketBoost) {
    cleared.push("明星代言");
    buffs.nightmarketBoost = false;
  }
  player.commerce = buffs;
  return cleared;
}
