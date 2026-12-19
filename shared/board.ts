import type { RegionId, TileDef } from "./types";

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
  haibin: { name: "海滨东南", color: "#38d9a9", cities: ["厦门", "青岛", "台北"] },
  xinan: { name: "西南旅游", color: "#f783ac", cities: ["昆明", "三亚", "桂林", "拉萨"] },
};

const CITY_PRICE: Record<string, number> = {
  北京: 3800,
  天津: 2200,
  保定: 1700,
  上海: 4000,
  杭州: 2800,
  南京: 2600,
  苏州: 2400,
  深圳: 3900,
  广州: 3400,
  香港: 4200,
  澳门: 3000,
  成都: 2700,
  重庆: 2500,
  哈尔滨: 1800,
  沈阳: 1900,
  大连: 2100,
  牡丹江: 1650,
  武汉: 2600,
  长沙: 2200,
  郑州: 2000,
  西安: 2300,
  兰州: 1500,
  乌鲁木齐: 1700,
  厦门: 2400,
  青岛: 2300,
  台北: 2800,
  昆明: 1900,
  三亚: 2600,
  桂林: 1900,
  拉萨: 1700,
};

function city(id: number, name: string, region: RegionId): TileDef {
  return {
    id,
    name,
    short: name,
    kind: "city",
    region,
    price: CITY_PRICE[name],
    color: REGIONS[region].color,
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

export const TILES: TileDef[] = [
  special(0, "起点", "🏁起点", "start", "#ff8fab"),
  city(1, "北京", "jingjinji"),
  special(2, "命运奇遇", "🎁奇遇", "chance", "#fcc419"),
  city(3, "天津", "jingjinji"),
  special(4, "北京南站", "🚄京南", "rail", "#845ef7"),
  city(5, "保定", "jingjinji"),
  special(6, "黑市道具店", "🛒黑市", "market", "#495057"),
  city(7, "哈尔滨", "dongbei"),
  city(8, "沈阳", "dongbei"),
  city(9, "大连", "dongbei"),
  special(10, "全服大事件", "⚡大事件", "swan", "#212529"),
  city(11, "青岛", "haibin"),
  special(12, "监狱", "⛓️监狱", "jail", "#868e96"),
  city(13, "厦门", "haibin"),
  special(14, "A股交易所", "📈A股", "stock", "#fa5252"),
  city(15, "牡丹江", "dongbei"),
  city(16, "台北", "haibin"),
  special(17, "上海虹桥站", "🚄虹桥", "rail", "#845ef7"),
  city(18, "上海", "yangtze"),
  city(19, "杭州", "yangtze"),
  city(20, "南京", "yangtze"),
  city(21, "苏州", "yangtze"),
  special(22, "命运奇遇", "🎁奇遇", "chance", "#fcc419"),
  special(23, "税务局", "🏛️税务", "tax", "#e03131"),
  special(24, "收费停车区", "🅿️停车区", "rest", "#20c997"),
  city(25, "深圳", "gba"),
  city(26, "广州", "gba"),
  special(27, "广州南站", "🚄广南", "rail", "#845ef7"),
  city(28, "香港", "gba"),
  city(29, "澳门", "gba"),
  special(30, "超级彩票站", "🎟️彩票", "lottery", "#fab005"),
  city(31, "武汉", "huazhong"),
  city(32, "长沙", "huazhong"),
  city(33, "郑州", "huazhong"),
  special(34, "全服大事件", "⚡大事件", "swan", "#212529"),
  city(35, "西安", "xibei"),
  special(36, "医院", "🏥医院", "hospital", "#ff6b6b"),
  city(37, "兰州", "xibei"),
  city(38, "乌鲁木齐", "xibei"),
  special(39, "成都东站", "🚄成东", "rail", "#845ef7"),
  city(40, "成都", "chuanyu"),
  city(41, "重庆", "chuanyu"),
  special(42, "黑市道具店", "🛒黑市", "market", "#495057"),
  city(43, "昆明", "xinan"),
  city(44, "桂林", "xinan"),
  city(45, "拉萨", "xinan"),
  city(46, "三亚", "xinan"),
  special(47, "命运奇遇", "🎁奇遇", "chance", "#fcc419"),
];

export function tileBoardLabel(def: TileDef): string {
  if (def.kind === "city") return def.name;
  return def.short;
}

export const RAIL_IDS = TILES.filter((t) => t.kind === "rail").map((t) => t.id);

export function tileById(id: number): TileDef {
  return TILES[id]!;
}

export function regionTiles(region: RegionId): TileDef[] {
  return TILES.filter((t) => t.region === region);
}

/** 外圈半宽：略收紧，方便竖屏一次看清更多格子。 */
export const BOARD_HALF = 5.35;

/** 棋盘外圈坐标，棋盘中心为原点。 */
export function tileWorldPosition(index: number): { x: number; z: number; side: number } {
  const i = ((index % 48) + 48) % 48;
  const half = BOARD_HALF;
  if (i <= 12) {
    return { x: half - i, z: half, side: 0 };
  }
  if (i <= 24) {
    return { x: -half, z: half - (i - 12), side: 1 };
  }
  if (i <= 36) {
    return { x: -half + (i - 24), z: -half, side: 2 };
  }
  return { x: half, z: -half + (i - 36), side: 3 };
}

export function isCorner(index: number): boolean {
  return index === 0 || index === 12 || index === 24 || index === 36;
}
