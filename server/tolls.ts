import { regionTiles, tileById } from "../shared/board";
import {
  COMMERCIAL_MULT,
  LAND_MULT,
  NIGHT_MULT,
  RESIDENTIAL_MULT,
  RESORT_MULT,
  SIGNATURE_MULT,
  WORKSHOP_MULT,
  signatureOf,
} from "../shared/properties";
import type { GameState, PlayerState, PropertyKind } from "../shared/types";

function ownsRegion(state: GameState, ownerId: string, region: NonNullable<ReturnType<typeof tileById>["region"]>): boolean {
  return regionTiles(region).every((t) => {
    const rt = state.tiles[t.id]!;
    return rt.ownerId === ownerId && !rt.mortgaged;
  });
}

function regionOwnedCount(state: GameState, ownerId: string, region: NonNullable<ReturnType<typeof tileById>["region"]>): number {
  return regionTiles(region).filter((t) => state.tiles[t.id]!.ownerId === ownerId && !state.tiles[t.id]!.mortgaged).length;
}

function stockValue(state: GameState, p: PlayerState): number {
  let v = 0;
  for (const s of state.stocks) {
    const h = p.stocks[s.symbol];
    v += h.shares * s.price + Math.max(0, h.levShares * s.price - h.levDebt);
  }
  return v;
}

function hasSignature(state: GameState, ownerId: string, city: string): boolean {
  return state.tiles.some((rt, id) => {
    const def = tileById(id);
    return def.name === city && rt.ownerId === ownerId && rt.propertyType === "signature" && !rt.mortgaged;
  });
}

export interface TollResult {
  toll: number;
  note: string;
  skipTurn: boolean;
}

export function computeCityToll(state: GameState, tileId: number, visitor: PlayerState | null, rollFx = true): TollResult {
  const def = tileById(tileId);
  const rt = state.tiles[tileId]!;
  if (!def.price || !rt.ownerId || rt.mortgaged) return { toll: 0, note: "", skipTurn: false };
  const owner = state.players.find((p) => p.id === rt.ownerId);
  const kind: PropertyKind | null = rt.level > 0 ? rt.propertyType : null;
  let mult = LAND_MULT;
  if (kind === "residential") mult = RESIDENTIAL_MULT[rt.level]!;
  else if (kind === "commercial") mult = COMMERCIAL_MULT[rt.level]!;
  else if (kind === "resort") mult = RESORT_MULT[rt.level]!;
  else if (kind === "workshop") mult = WORKSHOP_MULT[rt.level]!;
  else if (kind === "nightmarket") mult = NIGHT_MULT[rt.level]!;
  else if (kind === "signature") mult = SIGNATURE_MULT[rt.level]!;
  else if (rt.level > 0) mult = RESIDENTIAL_MULT[rt.level]!;

  let toll = Math.round(def.price * mult);
  const notes: string[] = [];
  let skipTurn = false;

  if (def.region && ownsRegion(state, rt.ownerId, def.region)) {
    toll *= 2;
    notes.push("区域垄断翻倍");
  }
  if (rt.level >= 4) {
    toll = Math.round(toll * state.landmarkTollMult);
    if (state.landmarkTollMult > 1) notes.push("楼市暴涨");
  }

  if (kind === "residential" && rt.level >= 4) {
    toll = Math.round(toll * 1.25);
    notes.push("顶奢豪宅满级加价");
  }

  if (kind === "commercial" && def.region) {
    const extra = Math.max(0, regionOwnedCount(state, rt.ownerId, def.region) - 1);
    if (extra > 0) {
      toll = Math.round(toll * (1 + extra * 0.22));
      notes.push(`网红商圈连锁+${extra}`);
    }
    if (state.event?.id === "boom") {
      toll = Math.round(toll * 1.5);
      notes.push("商圈吃到楼市红利");
    }
  }

  if (kind === "resort" && rt.level >= 1) {
    skipTurn = true;
    notes.push("度假酒店留宿");
  }

  if (kind === "nightmarket" && rollFx) {
    const lucky = 1 + Math.floor(Math.random() * 6);
    const factor = lucky === 6 ? 2.8 : lucky === 1 ? 0.25 : 0.45 + lucky * 0.28;
    toll = Math.max(50, Math.round(toll * factor));
    notes.push(lucky === 6 ? "夜市暴击!" : `夜市幸运骰 ${lucky}`);
  }

  if (kind === "signature") {
    const sig = signatureOf(def.name);
    notes.push(sig?.name ?? "城市限定");
    switch (def.name) {
      case "北京":
        toll += 600 + rt.level * 250;
        break;
      case "天津":
        toll += 280 + rt.level * 120;
        break;
      case "保定": {
        toll += 320 + rt.level * 140;
        if (rollFx && Math.random() < 0.35) {
          toll = Math.round(toll * 1.6);
          notes.push("驴肉火烧香脆暴击");
        }
        break;
      }
      case "上海":
        if (owner) toll += Math.round(stockValue(state, owner) * 0.04);
        break;
      case "杭州":
        toll += 400 + rt.level * 160;
        if (visitor) toll += Math.round(visitor.cash * 0.03);
        notes.push("西湖茶庄直播抽成");
        break;
      case "南京":
        toll += 360 + rt.level * 140;
        break;
      case "苏州":
        toll += 340 + rt.level * 130;
        break;
      case "深圳":
        if (visitor) toll += Math.round(stockValue(state, visitor) * 0.06);
        break;
      case "广州":
        toll += 420 + rt.level * 150;
        break;
      case "香港":
        if (visitor) toll += Math.round(visitor.cash * 0.05);
        break;
      case "澳门": {
        if (rollFx) {
          const a = 1 + Math.floor(Math.random() * 6);
          const b = 1 + Math.floor(Math.random() * 6);
          if (b < a) {
            toll = Math.round(toll * 2.1);
            notes.push(`娱乐场对赌 ${a}:${b} 客输`);
          } else {
            toll = Math.round(toll * 0.55);
            notes.push(`娱乐场对赌 ${a}:${b} 客赢`);
          }
        }
        break;
      }
      case "成都":
      case "重庆": {
        if (rollFx && Math.random() < 0.4) {
          toll = Math.round(toll * 1.7);
          notes.push("火锅麻辣暴击");
        }
        if (hasSignature(state, rt.ownerId, "成都") && hasSignature(state, rt.ownerId, "重庆")) {
          toll = Math.round(toll * 1.4);
          notes.push("川渝火锅连锁");
        }
        break;
      }
      case "哈尔滨":
        toll += 500 + rt.level * 180;
        if (rt.level >= 2) skipTurn = Math.random() < 0.4;
        break;
      case "沈阳":
        toll += 300 + rt.level * 130;
        break;
      case "大连": {
        toll += 480 + rt.level * 170;
        notes.push("海鲜大餐加价");
        if (rollFx && Math.random() < 0.4) {
          toll += 600 + rt.level * 200;
          notes.push("海鲜烧烤暴击小费");
        }
        break;
      }
      case "牡丹江":
        toll += 380 + rt.level * 160;
        skipTurn = true;
        notes.push("雪乡温泉留宿");
        break;
      case "武汉":
        toll += 360 + rt.level * 140;
        break;
      case "长沙":
        toll = Math.round(toll * (1.15 + rt.level * 0.08));
        notes.push("奶茶人气客流");
        break;
      case "郑州":
        toll += 300 + rt.level * 120;
        break;
      case "西安":
        toll += 520 + rt.level * 180;
        break;
      case "兰州":
        toll += 260 + rt.level * 110;
        break;
      case "乌鲁木齐":
        if (rollFx) toll += 200 + Math.floor(Math.random() * 700);
        break;
      case "厦门":
        toll += 340 + rt.level * 140;
        if (rollFx && Math.random() < 0.35) skipTurn = true;
        break;
      case "青岛":
        if (rollFx && Math.random() < 0.4) {
          toll = Math.round(toll * 1.65);
          notes.push("精酿干杯暴击");
        } else toll += 280;
        break;
      case "台北":
        if (rollFx) {
          const lucky = 1 + Math.floor(Math.random() * 6);
          toll = Math.round(toll * (0.6 + lucky * 0.2));
          notes.push(`士林夜市手气 ${lucky}`);
        }
        break;
      case "昆明":
        toll += 300 + rt.level * 130;
        break;
      case "三亚":
        if (visitor) toll += Math.round(visitor.cash * 0.06);
        notes.push("免税血拼");
        break;
      case "桂林":
        toll += 280 + rt.level * 120;
        notes.push("桂林米粉加料");
        break;
      case "拉萨":
        toll += 400 + rt.level * 150;
        skipTurn = true;
        notes.push("日光客栈留宿");
        break;
      default:
        toll += 200;
    }
  }

  return { toll: Math.max(0, Math.round(toll)), note: notes.join(" · "), skipTurn };
}

export function commercialTaxRate(state: GameState, playerId: string): number {
  const n = state.tiles.filter((t) => t.ownerId === playerId && t.propertyType === "commercial" && t.level > 0).length;
  return Math.min(0.45, 0.25 + n * 0.05);
}
