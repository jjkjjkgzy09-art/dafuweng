import { RAIL_IDS, tileById } from "./board";
import type { GameState } from "./types";

export const RAIL_PRICE = 2200;
export const RAIL_TOLL_UNIT = 400;

export function railBasePrice(): number {
  return RAIL_PRICE;
}

export function tileAssetPrice(kind: string, price?: number): number {
  if (typeof price === "number") return price;
  if (kind === "rail") return RAIL_PRICE;
  return 0;
}

export function railActiveCount(state: GameState, ownerId: string): number {
  return RAIL_IDS.filter((id) => {
    const rt = state.tiles[id];
    return Boolean(rt && rt.ownerId === ownerId && !rt.mortgaged);
  }).length;
}

export function chainedRailToll(activeCount: number, travelBoost = false): number {
  const n = Math.max(0, activeCount);
  if (n <= 0) return 0;
  let toll = RAIL_TOLL_UNIT * n * n;
  if (travelBoost) toll *= 2;
  return toll;
}

export function railTollForOwner(state: GameState, ownerId: string): number {
  return chainedRailToll(railActiveCount(state, ownerId), state.event?.id === "travel");
}

export function currentRailToll(state: GameState, tileId: number): number {
  const def = tileById(tileId);
  const rt = state.tiles[tileId];
  if (def.kind !== "rail" || !rt?.ownerId || rt.mortgaged) return 0;
  return railTollForOwner(state, rt.ownerId);
}

export function railTollRuleText(): string {
  const one = chainedRailToll(1);
  const two = chainedRailToll(2);
  const three = chainedRailToll(3);
  return `过路费按对方未抵押高铁站数量连锁计算：1 座 ¥${one.toLocaleString("zh-CN")}，2 座 ¥${two.toLocaleString("zh-CN")}，3 座 ¥${three.toLocaleString("zh-CN")}。黄金周出行潮时翻倍。抵押中的车站不收过路费。`;
}

export function railTransferRuleText(): string {
  return "普通移动抵达高铁站并完成买站或过路费结算后，可选择留在当前车站，或乘坐高铁前往另外两座车站之一。每回合最多换乘 1 次；换乘直达目标站，不经过中间格、不领路过起点薪水，抵达后按目标站规则买站或收租，且不会再次弹出换乘。";
}

export function otherRailIds(fromTileId: number): number[] {
  return RAIL_IDS.filter((id) => id !== fromTileId);
}
