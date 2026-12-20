import type { PlayerState, StockMarketState, StockState, StockSymbol } from "./types";

export const STOCK_DEFS: { symbol: StockSymbol; name: string; price: number }[] = [
  { symbol: "PANDA", name: "熊猫科技", price: 120 },
  { symbol: "HOTPOT", name: "火锅巨头", price: 88 },
  { symbol: "MILKTEA", name: "奶茶宇宙", price: 66 },
  { symbol: "SPACE", name: "航天新能源", price: 150 },
  { symbol: "GOLD", name: "黄金矿业", price: 100 },
];

export const MARKET_INDEX_BASE = 1000;
export const STOCK_HISTORY_LIMIT = 40;

export function initialStocks(): StockState[] {
  return STOCK_DEFS.map((s) => ({
    symbol: s.symbol,
    name: s.name,
    price: s.price,
    prev: s.price,
    history: [s.price],
    halted: false,
  }));
}

export function emptyHolding(): {
  shares: number;
  levShares: number;
  levDebt: number;
  levEntry: number;
  spotAvgCost: number;
  marginAvgCost: number;
} {
  return { shares: 0, levShares: 0, levDebt: 0, levEntry: 0, spotAvgCost: 0, marginAvgCost: 0 };
}

export function emptyHoldings(): Record<
  StockSymbol,
  { shares: number; levShares: number; levDebt: number; levEntry: number; spotAvgCost: number; marginAvgCost: number }
> {
  return {
    PANDA: emptyHolding(),
    HOTPOT: emptyHolding(),
    MILKTEA: emptyHolding(),
    SPACE: emptyHolding(),
    GOLD: emptyHolding(),
  };
}

export function marketIndexOf(stocks: { symbol: StockSymbol; price: number }[]): number {
  if (!stocks.length) return MARKET_INDEX_BASE;
  const avg =
    stocks.reduce((sum, s) => {
      const base = STOCK_DEFS.find((d) => d.symbol === s.symbol)?.price ?? s.price;
      return sum + s.price / Math.max(1, base);
    }, 0) / stocks.length;
  return Math.round(avg * MARKET_INDEX_BASE * 10) / 10;
}

export function initialMarketHistory(): number[] {
  return [MARKET_INDEX_BASE];
}

export function weightedAvg(oldQty: number, oldAvg: number, addQty: number, addPrice: number): number {
  const total = oldQty + addQty;
  if (total <= 0) return 0;
  return (oldQty * oldAvg + addQty * addPrice) / total;
}

export const STOCK_HYPE_SELL_PNL = 1500;
export const STOCK_HYPE_SELL_RATE = 0.35;
export const STOCK_HYPE_FLOAT_PNL = 2000;
export const STOCK_HYPE_FLOAT_RATE = 0.35;

export function holdingUnrealizedPnl(
  holding: { shares: number; levShares: number; levDebt: number; spotAvgCost: number; marginAvgCost: number },
  price: number,
): number {
  let pnl = 0;
  if (holding.shares > 0) pnl += holding.shares * (price - (holding.spotAvgCost || price));
  if (holding.levShares > 0) {
    const equity = Math.max(0, holding.levShares * price - holding.levDebt);
    const margin = holding.levShares * (holding.marginAvgCost || 0);
    pnl += equity - margin;
  }
  return Math.round(pnl);
}

export function playerUnrealizedPnl(
  stocks: { symbol: StockSymbol; price: number }[],
  holdings: Record<StockSymbol, { shares: number; levShares: number; levDebt: number; spotAvgCost: number; marginAvgCost: number }>,
): number {
  let pnl = 0;
  for (const s of stocks) pnl += holdingUnrealizedPnl(holdings[s.symbol], s.price);
  return Math.round(pnl);
}

export function playerStockNetPnl(
  realized: number,
  stocks: { symbol: StockSymbol; price: number }[],
  holdings: Record<StockSymbol, { shares: number; levShares: number; levDebt: number; spotAvgCost: number; marginAvgCost: number }>,
): number {
  return Math.round((realized || 0) + playerUnrealizedPnl(stocks, holdings));
}

export function pickStockGod(
  players: { id: string; bankrupt: boolean; stockNetPnl: number }[],
): { id: string; pnl: number } | null {
  const ranked = players
    .filter((p) => !p.bankrupt)
    .slice()
    .sort((a, b) => b.stockNetPnl - a.stockNetPnl);
  const top = ranked[0];
  if (!top || top.stockNetPnl <= 0) return null;
  const tied = ranked.filter((p) => p.stockNetPnl === top.stockNetPnl);
  if (tied.length !== 1) return { id: top.id, pnl: top.stockNetPnl };
  return { id: top.id, pnl: top.stockNetPnl };
}

export function isStockSellHype(realized: number, cost: number): boolean {
  if (realized <= 0) return false;
  const rate = cost > 0 ? realized / cost : 0;
  return realized >= STOCK_HYPE_SELL_PNL || rate >= STOCK_HYPE_SELL_RATE;
}

export function isStockFloatHype(unrealizedJump: number, priceRate: number): boolean {
  return unrealizedJump >= STOCK_HYPE_FLOAT_PNL && priceRate >= STOCK_HYPE_FLOAT_RATE;
}

export function formatStockHypeLine(playerName: string, stockName: string, pnl: number, rate: number, verb: string): string {
  const pct = Math.round(rate * 100);
  return `🏆 ${playerName} ${verb}【${stockName}】狂赚 +¥${Math.round(pnl).toLocaleString("zh-CN")} (+${pct}%)！`;
}

export function stockMarketEligiblePlayers<T extends { id: string; bankrupt: boolean }>(players: T[]): T[] {
  return players.filter((p) => !p.bankrupt);
}

export function stockMarketConfirmProgress(
  market: StockMarketState | null | undefined,
  players: { id: string; bankrupt: boolean }[],
): { confirmed: number; total: number; waitingIds: string[] } {
  const eligible = stockMarketEligiblePlayers(players);
  if (!market) return { confirmed: 0, total: eligible.length, waitingIds: eligible.map((p) => p.id) };
  const waitingIds = eligible.filter((p) => !market.confirmations[p.id]).map((p) => p.id);
  return { confirmed: eligible.length - waitingIds.length, total: eligible.length, waitingIds };
}

export function isStockMarketTrading(market: StockMarketState | null | undefined): boolean {
  return Boolean(market && market.step === "trading");
}

export function playerConfirmedStockMarket(
  market: StockMarketState | null | undefined,
  player: Pick<PlayerState, "id" | "bankrupt"> | null | undefined,
): boolean {
  if (!market || !player || player.bankrupt) return false;
  return Boolean(market.confirmations[player.id]);
}
