import type { StockState, StockSymbol } from "./types";

export const STOCK_DEFS: { symbol: StockSymbol; name: string; price: number }[] = [
  { symbol: "PANDA", name: "熊猫科技", price: 120 },
  { symbol: "HOTPOT", name: "火锅巨头", price: 88 },
  { symbol: "MILKTEA", name: "奶茶宇宙", price: 66 },
  { symbol: "SPACE", name: "航天新能源", price: 150 },
  { symbol: "GOLD", name: "黄金矿业", price: 100 },
];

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

export function emptyHoldings(): Record<StockSymbol, { shares: number; levShares: number; levDebt: number; levEntry: number }> {
  return {
    PANDA: { shares: 0, levShares: 0, levDebt: 0, levEntry: 0 },
    HOTPOT: { shares: 0, levShares: 0, levDebt: 0, levEntry: 0 },
    MILKTEA: { shares: 0, levShares: 0, levDebt: 0, levEntry: 0 },
    SPACE: { shares: 0, levShares: 0, levDebt: 0, levEntry: 0 },
    GOLD: { shares: 0, levShares: 0, levDebt: 0, levEntry: 0 },
  };
}
