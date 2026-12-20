import { MAX_BUILDING_LEVEL } from "./constants";
import { RAIL_IDS, tileById } from "./board";
import type { GameState } from "./types";

export const RAIL_PRICE = 2200;
export const RAIL_TOLL_UNIT = 400;
export const RAIL_UPGRADE_COSTS = [0, 900, 1500, 2300, 3400] as const;
export const RAIL_TICKET_FEES = [200, 400, 800, 1400, 2200] as const;

export function railBasePrice(): number {
  return RAIL_PRICE;
}

export function tileAssetPrice(kind: string, price?: number): number {
  if (typeof price === "number") return price;
  if (kind === "rail") return RAIL_PRICE;
  return 0;
}

export function railUpgradeCost(fromLevel: number): number {
  const next = Math.max(0, Math.min(MAX_BUILDING_LEVEL, Math.floor(fromLevel) + 1));
  return RAIL_UPGRADE_COSTS[next] ?? RAIL_UPGRADE_COSTS[MAX_BUILDING_LEVEL]!;
}

export function railTicketFee(level: number): number {
  const lv = Math.max(0, Math.min(MAX_BUILDING_LEVEL, Math.floor(level)));
  return RAIL_TICKET_FEES[lv] ?? RAIL_TICKET_FEES[0]!;
}

export function railCurrentValue(level: number): number {
  let value = RAIL_PRICE;
  const lv = Math.max(0, Math.min(MAX_BUILDING_LEVEL, Math.floor(level)));
  for (let i = 1; i <= lv; i++) value += RAIL_UPGRADE_COSTS[i] ?? 0;
  return value;
}

export function railActiveCount(state: GameState, ownerId: string): number {
  return RAIL_IDS.filter((id) => {
    const rt = state.tiles[id];
    return Boolean(rt && rt.ownerId === ownerId && !rt.mortgaged);
  }).length;
}

export function chainedRailToll(activeCount: number, travelBoost = false, ticketFee: number = RAIL_TICKET_FEES[1]): number {
  const n = Math.max(0, activeCount);
  if (n <= 0) return 0;
  let toll = ticketFee * n;
  if (travelBoost) toll *= 2;
  return toll;
}

export function railTollForOwner(state: GameState, ownerId: string, tileId?: number): number {
  const count = railActiveCount(state, ownerId);
  if (count <= 0) return 0;
  const level = tileId !== undefined ? (state.tiles[tileId]?.level ?? 0) : 1;
  return chainedRailToll(count, state.event?.id === "travel", railTicketFee(level));
}

export function currentRailToll(state: GameState, tileId: number): number {
  const def = tileById(tileId);
  const rt = state.tiles[tileId];
  if (def.kind !== "rail" || !rt?.ownerId || rt.mortgaged) return 0;
  return railTollForOwner(state, rt.ownerId, tileId);
}

export function railTollRuleText(): string {
  const fees = [1, 2, 3, 4].map((lv) => `Lv${lv} ¥${railTicketFee(lv).toLocaleString("zh-CN")}`).join("，");
  const costs = [1, 2, 3, 4].map((lv) => `Lv${lv} ¥${(RAIL_UPGRADE_COSTS[lv] ?? 0).toLocaleString("zh-CN")}`).join("，");
  return `车票按本站等级收取：${fees}。若对方同时拥有两座未抵押高铁站，车票再按站数相乘。升级费用：${costs}。黄金周出行潮时翻倍。抵押中的车站不收过路费。回到自家车站且未满 Lv4 时可升级。`;
}

export function railTransferRuleText(): string {
  return "普通移动抵达高铁站并完成买站、升级或过路费结算后，可选择留在当前车站，或乘坐高铁前往另一座车站。每回合最多换乘 1 次；换乘直达目标站，不经过中间格、不领路过起点薪水，抵达后按目标站规则买站、升级或收租，且不会再次弹出换乘。";
}

export function otherRailIds(fromTileId: number): number[] {
  return RAIL_IDS.filter((id) => id !== fromTileId);
}
