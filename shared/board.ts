import type { GameState, RegionId, TileDef } from "./types";
import { BOARD_SIZE, STAGE_TWO_UNLOCK_ROUND } from "./constants";

export const REGIONS: Record<
  RegionId,
  { name: string; color: string; cities: string[] }
> = {
  jingjinji: { name: "京津冀", color: "#ff6b6b", cities: ["北京", "天津", "保定"] },
  yangtze: { name: "长三角", color: "#4dabf7", cities: ["上海", "杭州", "南京", "苏州"] },
  gba: { name: "大湾区", color: "#ffd43b", cities: ["深圳", "广州", "香港", "澳门"] },
  chuanyu: { name: "川渝", color: "#ff922b", cities: ["成都", "重庆"] },
  dongbei: { name: "东北", color: "#74c0fc", cities: ["哈尔滨", "沈阳", "大连", "牡丹江"] },
  huazhong: { name: "华中", color: "#69db7c", cities: ["武汉", "长沙", "郑州"] },
  xibei: { name: "西北", color: "#da77f2", cities: ["西安", "兰州", "乌鲁木齐"] },
  haibin: { name: "海滨东南", color: "#38d9a9", cities: ["厦门", "青岛", "台北", "威海"] },
  xinan: { name: "西南旅游", color: "#f783ac", cities: ["昆明", "三亚", "桂林", "拉萨"] },
  overseas: { name: "海外名城", color: "#5c7cfa", cities: ["多伦多", "东京", "纽约", "墨尔本"] },
};

const CITY_PRICE: Record<string, number> = {
  北京: 5000,
  天津: 2200,
  保定: 1700,
  上海: 5400,
  杭州: 2800,
  南京: 2600,
  苏州: 2400,
  深圳: 5200,
  广州: 4600,
  香港: 5800,
  澳门: 4400,
  成都: 4000,
  重庆: 3600,
  哈尔滨: 1800,
  沈阳: 1900,
  大连: 2100,
  牡丹江: 1650,
  威海: 2000,
  武汉: 3800,
  长沙: 2200,
  郑州: 2000,
  西安: 2300,
  兰州: 1500,
  乌鲁木齐: 1700,
  厦门: 2400,
  青岛: 2300,
  台北: 4200,
  昆明: 1900,
  三亚: 3800,
  桂林: 1900,
  拉萨: 1700,
  多伦多: 5200,
  东京: 5600,
  纽约: 6000,
  墨尔本: 5000,
};

function city(id: number, name: string, region: RegionId, unlockRound = 1): TileDef {
  return {
    id,
    name,
    short: name,
    kind: "city",
    region,
    price: CITY_PRICE[name],
    color: REGIONS[region].color,
    unlockRound,
  };
}

function special(
  id: number,
  name: string,
  short: string,
  kind: TileDef["kind"],
  color: string,
): TileDef {
  return { id, name, short, kind, color };
}

function stock(id: number): TileDef {
  return special(id, "股市", "📈股市", "stock", "#fa5252");
}

function rail(id: number, name: string, short: string): TileDef {
  return { id, name, short, kind: "rail", color: "#845ef7", price: 2200 };
}

function commerce(id: number): TileDef {
  return special(id, "商业风云", "💼风云", "commerce", "#e67700");
}

export const TILES: TileDef[] = [
  special(0, "起点", "🏁起点", "start", "#ff8fab"),
  city(1, "北京", "jingjinji", STAGE_TWO_UNLOCK_ROUND),
  special(2, "命运奇遇", "🎁奇遇", "chance", "#fcc419"),
  city(3, "天津", "jingjinji"),
  rail(4, "北京南站", "🚄京南"),
  city(5, "保定", "jingjinji"),
  stock(6),
  city(7, "哈尔滨", "dongbei"),
  special(8, "黑市道具店", "🛒黑市", "market", "#495057"),
  city(9, "沈阳", "dongbei"),
  city(10, "大连", "dongbei"),
  special(11, "全服大事件", "⚡大事件", "swan", "#212529"),
  city(12, "威海", "haibin"),
  city(13, "青岛", "haibin"),
  city(14, "厦门", "haibin"),
  special(15, "监狱", "⛓️监狱", "jail", "#868e96"),
  commerce(16),
  city(17, "牡丹江", "dongbei"),
  rail(18, "上海虹桥站", "🚄虹桥"),
  city(19, "台北", "haibin", STAGE_TWO_UNLOCK_ROUND),
  city(20, "上海", "yangtze", STAGE_TWO_UNLOCK_ROUND),
  special(21, "命运奇遇", "🎁奇遇", "chance", "#fcc419"),
  city(22, "杭州", "yangtze"),
  city(23, "南京", "yangtze"),
  special(24, "税务局", "🏛️税务", "tax", "#e03131"),
  city(25, "苏州", "yangtze"),
  stock(26),
  city(27, "多伦多", "overseas", STAGE_TWO_UNLOCK_ROUND),
  commerce(28),
  city(29, "东京", "overseas", STAGE_TWO_UNLOCK_ROUND),
  special(30, "收费停车区", "🅿️停车区", "rest", "#20c997"),
  city(31, "纽约", "overseas", STAGE_TWO_UNLOCK_ROUND),
  rail(32, "广州南站", "🚄广南"),
  city(33, "墨尔本", "overseas", STAGE_TWO_UNLOCK_ROUND),
  city(34, "深圳", "gba", STAGE_TWO_UNLOCK_ROUND),
  city(35, "广州", "gba", STAGE_TWO_UNLOCK_ROUND),
  commerce(36),
  city(37, "香港", "gba", STAGE_TWO_UNLOCK_ROUND),
  special(38, "黑市道具店", "🛒黑市", "market", "#495057"),
  city(39, "澳门", "gba", STAGE_TWO_UNLOCK_ROUND),
  city(40, "武汉", "huazhong", STAGE_TWO_UNLOCK_ROUND),
  commerce(41),
  city(42, "长沙", "huazhong"),
  city(43, "郑州", "huazhong"),
  special(44, "全服大事件", "⚡大事件", "swan", "#212529"),
  special(45, "医院", "🏥医院", "hospital", "#ff6b6b"),
  stock(46),
  city(47, "西安", "xibei"),
  commerce(48),
  city(49, "兰州", "xibei"),
  city(50, "乌鲁木齐", "xibei"),
  special(51, "命运奇遇", "🎁奇遇", "chance", "#fcc419"),
  city(52, "成都", "chuanyu", STAGE_TWO_UNLOCK_ROUND),
  city(53, "重庆", "chuanyu", STAGE_TWO_UNLOCK_ROUND),
  commerce(54),
  city(55, "昆明", "xinan"),
  stock(56),
  city(57, "桂林", "xinan"),
  city(58, "拉萨", "xinan"),
  city(59, "三亚", "xinan", STAGE_TWO_UNLOCK_ROUND),
];

export function tileBoardLabel(def: TileDef): string {
  if (def.kind === "city") return def.name;
  return def.short;
}

export const RAIL_IDS = TILES.filter((t) => t.kind === "rail").map((t) => t.id);

export const STOCK_TILE_IDS = TILES.filter((t) => t.kind === "stock").map((t) => t.id);

export function tileById(id: number): TileDef {
  return TILES[id]!;
}

export function regionTiles(region: RegionId): TileDef[] {
  return TILES.filter((t) => t.region === region);
}

export const SIDE_TILES = BOARD_SIZE / 4;
export const CORNER_TILES = [0, SIDE_TILES, SIDE_TILES * 2, SIDE_TILES * 3] as const;

/** 外圈半宽：略收紧，方便竖屏一次看清更多格子。 */
export const BOARD_HALF = 6.35;

/** 棋盘外圈坐标，棋盘中心为原点。 */
export function tileWorldPosition(index: number): { x: number; z: number; side: number } {
  const i = ((index % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  const half = BOARD_HALF;
  const side = SIDE_TILES;
  if (i <= side) {
    return { x: half - (i * (half * 2)) / side, z: half, side: 0 };
  }
  if (i <= side * 2) {
    return { x: -half, z: half - ((i - side) * (half * 2)) / side, side: 1 };
  }
  if (i <= side * 3) {
    return { x: -half + ((i - side * 2) * (half * 2)) / side, z: -half, side: 2 };
  }
  return { x: half, z: -half + ((i - side * 3) * (half * 2)) / side, side: 3 };
}

export function isCorner(index: number): boolean {
  const i = ((index % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  return i % SIDE_TILES === 0;
}

export function isStockTile(index: number): boolean {
  return tileById(index).kind === "stock";
}

/** 非城市、非四角的特殊事件格：奇遇 / 大事件 / 股市 / 黑市 / 税务 / 商业风云 / 高铁。 */
export function isSpecialEventTile(index: number): boolean {
  const def = tileById(index);
  return def.kind !== "city" && !isCorner(index);
}

export function cityTileByName(name: string): TileDef | undefined {
  return TILES.find((t) => t.kind === "city" && t.name === name);
}

export const PHASE2_CITY_IDS = TILES.filter((t) => t.kind === "city" && (t.unlockRound ?? 1) >= STAGE_TWO_UNLOCK_ROUND).map(
  (t) => t.id,
);

export const PHASE1_CITY_IDS = TILES.filter((t) => t.kind === "city" && (t.unlockRound ?? 1) < STAGE_TWO_UNLOCK_ROUND).map(
  (t) => t.id,
);

export function tileUnlockRound(tile: TileDef): number {
  return tile.unlockRound ?? 1;
}

export function isTileActiveInRound(tile: TileDef, round: number): boolean {
  return round >= tileUnlockRound(tile);
}

export function mapPhaseForRound(round: number): 1 | 2 {
  return round >= STAGE_TWO_UNLOCK_ROUND ? 2 : 1;
}

export function activeTileIdsForRound(round: number): number[] {
  return TILES.filter((t) => isTileActiveInRound(t, round)).map((t) => t.id);
}

export function activeTileIdsOf(state: Pick<GameState, "round"> & { activeTileIds?: number[] | null }): number[] {
  const expected = activeTileIdsForRound(state.round);
  if (Array.isArray(state.activeTileIds) && state.activeTileIds.length === expected.length) return state.activeTileIds;
  return expected;
}

export function isTileIdActive(
  state: Pick<GameState, "round"> & { activeTileIds?: number[] | null },
  tileId: number,
): boolean {
  return activeTileIdsOf(state).includes(tileId);
}

export function nextActiveTileId(activeTileIds: number[], pos: number, dir: 1 | -1 = 1): number {
  if (!activeTileIds.length) return pos;
  let idx = activeTileIds.indexOf(pos);
  if (idx < 0) {
    const wrapped = activeTileIds.findIndex((id) => id > pos);
    idx = wrapped >= 0 ? wrapped : 0;
    if (dir < 0) idx = (idx - 1 + activeTileIds.length) % activeTileIds.length;
    return activeTileIds[idx]!;
  }
  const n = activeTileIds.length;
  return activeTileIds[(idx + dir + n) % n]!;
}

export function advanceActiveTileId(activeTileIds: number[], pos: number, steps: number): number {
  let cur = pos;
  const dir: 1 | -1 = steps >= 0 ? 1 : -1;
  for (let i = 0; i < Math.abs(steps); i++) cur = nextActiveTileId(activeTileIds, cur, dir);
  return cur;
}

export function activeForwardDistance(activeTileIds: number[], from: number, to: number): number {
  const a = activeTileIds.indexOf(from);
  const b = activeTileIds.indexOf(to);
  if (a < 0 || b < 0) return -1;
  return (b - a + activeTileIds.length) % activeTileIds.length;
}

export function syncMapPhase(state: GameState): void {
  state.mapPhase = mapPhaseForRound(state.round);
  state.activeTileIds = activeTileIdsForRound(state.round);
}
