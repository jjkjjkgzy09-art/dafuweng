import type { StockState, StockSymbol } from "./types";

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
