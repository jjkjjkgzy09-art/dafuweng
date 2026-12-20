import type { PropertyKind, SignatureVisual } from "./types";

export interface PropertyTypeDef {
  id: PropertyKind;
  name: string;
  icon: string;
  desc: string;
  tag: string;
  costMult: number;
}

export interface SignatureDef {
  city: string;
  name: string;
  icon: string;
  desc: string;
  visual: SignatureVisual;
  costMult: number;
}

export const PROPERTY_TYPES: PropertyTypeDef[] = [
  {
    id: "residential",
    name: "顶奢豪宅",
    icon: "🏰",
    desc: "过路费最稳且最高。满级豪宅可一口价把对手送去破产。",
    tag: "高租稳收",
    costMult: 1.15,
  },
  {
    id: "resort",
    name: "度假酒店",
    icon: "🏨",
    desc: "高额房费，并强制踩中的对手留宿，跳过 1 回合。",
    tag: "高租留宿",
    costMult: 1.1,
  },
  {
    id: "nightmarket",
    name: "夜市游乐场",
    icon: "🎡",
    desc: "幸运骰 1～6。16.7% 概率触发夜市暴击，过路费直接 ×2.8 倍；掷出 1 则 ×0.25；其余 ×(0.45+点数×0.28)。各等级暴击倍率相同。",
    tag: "租金波动",
    costMult: 1,
  },
  {
    id: "signature",
    name: "城市限定",
    icon: "⭐",
    desc: "只能建在对应城市的独家招牌建筑，带本地特色加成。",
    tag: "城市限定",
    costMult: 1.2,
  },
];

export const SIGNATURES: Record<string, SignatureDef> = {
  北京: { city: "北京", name: "皇家烤鸭四合院", icon: "🦆", desc: "固定加收 ¥600 + 每级 ¥250 烤鸭宴费", visual: "duck", costMult: 1.25 },
  天津: { city: "天津", name: "狗不理包子铺", icon: "🥟", desc: "加收 ¥280 + 每级 ¥120 包子点心费", visual: "baozi", costMult: 1.15 },
  保定: { city: "保定", name: "驴肉火烧总店", icon: "🥙", desc: "加收 ¥320 + 每级 ¥140；35% 概率触发 1.6 倍香脆暴击", visual: "shaobing", costMult: 1.18 },
  上海: { city: "上海", name: "外滩金融中心", icon: "🌃", desc: "额外加收房主当前持股市值的 4%", visual: "finance", costMult: 1.3 },
  杭州: { city: "杭州", name: "西湖茶庄", icon: "🍵", desc: "加收 ¥400 + 每级 ¥160，并额外抽走对手现金的 3%", visual: "tea", costMult: 1.22 },
  南京: { city: "南京", name: "夫子庙秦淮画舫", icon: "🛶", desc: "加收 ¥360 + 每级 ¥140 画舫票", visual: "boat", costMult: 1.18 },
  苏州: { city: "苏州", name: "园林评弹茶楼", icon: "🏯", desc: "加收 ¥340 + 每级 ¥130 园林评弹费", visual: "garden", costMult: 1.18 },
  深圳: { city: "深圳", name: "硬核科技大厦", icon: "🛰️", desc: "额外加收对手当前持股市值的 6%", visual: "tech", costMult: 1.28 },
  广州: { city: "广州", name: "老字号早茶楼", icon: "🫖", desc: "加收 ¥420 + 每级 ¥150 早茶费", visual: "dimsum", costMult: 1.2 },
  香港: { city: "香港", name: "维港超级商场", icon: "🛒", desc: "额外抽走对手现金的 5%", visual: "mall", costMult: 1.28 },
  澳门: { city: "澳门", name: "黄金娱乐场", icon: "🎲", desc: "双方掷骰对赌：对手点数小收 2.1 倍过路费，否则仅收 0.55 倍", visual: "casino", costMult: 1.3 },
  成都: { city: "成都", name: "火锅城", icon: "🌶️", desc: "40% 概率 1.7 倍麻辣暴击；同时拥有成渝两家再 ×1.4 倍", visual: "hotpot", costMult: 1.22 },
  重庆: { city: "重庆", name: "火锅城", icon: "🔥", desc: "40% 概率 1.7 倍麻辣暴击；同时拥有成渝两家再 ×1.4 倍", visual: "hotpot", costMult: 1.22 },
  哈尔滨: { city: "哈尔滨", name: "冰雪大世界", icon: "❄️", desc: "加收 ¥500 + 每级 ¥180；Lv2 起 40% 概率冻住对手跳过 1 回合", visual: "ice", costMult: 1.2 },
  沈阳: { city: "沈阳", name: "鸡架烧烤城", icon: "🍗", desc: "加收 ¥300 + 每级 ¥130 鸡架烧烤费", visual: "bbq", costMult: 1.16 },
  大连: { city: "大连", name: "海鲜烧烤城", icon: "🦞", desc: "加收 ¥480 + 每级 ¥170；40% 概率再追加 ¥600 + 每级 ¥200 小费", visual: "seafood", costMult: 1.22 },
  牡丹江: { city: "牡丹江", name: "雪乡温泉木屋", icon: "♨️", desc: "加收 ¥380 + 每级 ¥160，并强制对手留宿跳过 1 回合", visual: "hotspring", costMult: 1.22 },
  武汉: { city: "武汉", name: "热干面美食街", icon: "🍜", desc: "加收 ¥360 + 每级 ¥140 热干面过早费", visual: "noodles", costMult: 1.18 },
  长沙: { city: "长沙", name: "奶茶连锁旗舰店", icon: "🧋", desc: "过路费 ×(1.15 + 等级×0.08) 人气客流加成", visual: "milktea", costMult: 1.2 },
  郑州: { city: "郑州", name: "中原烩面馆", icon: "🍲", desc: "加收 ¥300 + 每级 ¥120 烩面管饱费", visual: "noodles", costMult: 1.15 },
  西安: { city: "西安", name: "大唐不夜城", icon: "🏮", desc: "加收 ¥520 + 每级 ¥180 不夜城夜游票", visual: "lantern", costMult: 1.24 },
  兰州: { city: "兰州", name: "牛肉面拉面馆", icon: "🥢", desc: "加收 ¥260 + 每级 ¥110 牛肉面钱", visual: "noodles", costMult: 1.14 },
  乌鲁木齐: { city: "乌鲁木齐", name: "大巴扎丝路市集", icon: "⛺", desc: "额外随机加收 ¥200～¥899 巴扎砍价费", visual: "bazaar", costMult: 1.16 },
  厦门: { city: "厦门", name: "海风文艺民宿", icon: "🌊", desc: "加收 ¥340 + 每级 ¥140；35% 概率留宿跳过 1 回合", visual: "homestay", costMult: 1.18 },
  青岛: { city: "青岛", name: "精酿啤酒屋", icon: "🍺", desc: "40% 概率 1.65 倍干杯暴击，否则加收 ¥280", visual: "beer", costMult: 1.18 },
  台北: { city: "台北", name: "士林美食夜市", icon: "🧋", desc: "幸运骰 1～6，过路费 ×(0.6 + 点数×0.2)，即 0.8～1.8 倍", visual: "nightfood", costMult: 1.18 },
  昆明: { city: "昆明", name: "鲜花大观园", icon: "🌸", desc: "加收 ¥300 + 每级 ¥130 花市门票", visual: "flowers", costMult: 1.16 },
  三亚: { city: "三亚", name: "海景免税城", icon: "🏝️", desc: "额外抽走对手现金的 6%", visual: "dutyfree", costMult: 1.24 },
  桂林: { city: "桂林", name: "桂林米粉老店", icon: "🍜", desc: "加收 ¥280 + 每级 ¥120 卤菜米粉加料费", visual: "noodles", costMult: 1.16 },
  拉萨: { city: "拉萨", name: "雪域日光客栈", icon: "🏔️", desc: "加收 ¥400 + 每级 ¥150，并强制对手留宿跳过 1 回合", visual: "inn", costMult: 1.2 },
  威海: { city: "威海", name: "刘公岛海景渔港", icon: "⚓", desc: "加收 ¥420 + 每级 ¥160；35% 概率触发 1.5 倍海鲜大餐暴击", visual: "seafood", costMult: 1.2 },
  多伦多: { city: "多伦多", name: "CN塔观景餐厅", icon: "🗼", desc: "加收 ¥480 + 每级 ¥180，并额外抽走对手现金的 3%", visual: "finance", costMult: 1.24 },
  东京: { city: "东京", name: "银座旗舰百货", icon: "🛍️", desc: "加收 ¥560 + 每级 ¥220；额外加收对手当前持股市值的 4%", visual: "mall", costMult: 1.26 },
  纽约: { city: "纽约", name: "华尔街金融大厦", icon: "🏦", desc: "加收 ¥620 + 每级 ¥240；额外加收房主当前持股市值的 5%", visual: "finance", costMult: 1.28 },
  墨尔本: { city: "墨尔本", name: "大洋路海景酒庄", icon: "🍷", desc: "加收 ¥460 + 每级 ¥170；40% 概率触发 1.6 倍庄园品鉴暴击", visual: "beer", costMult: 1.22 },
};

export const RESIDENTIAL_MULT = [0.2, 0.62, 1.28, 2.45, 4.6] as const;
export const RESORT_MULT = [0.22, 0.58, 1.15, 2.05, 3.5] as const;
export const NIGHT_MULT = [0.16, 0.42, 0.82, 1.45, 2.5] as const;
export const SIGNATURE_MULT = [0.2, 0.55, 1.12, 2.0, 3.4] as const;
export const LAND_MULT = 0.18;

export function signatureOf(city: string): SignatureDef | undefined {
  return SIGNATURES[city];
}

export function propertyLabel(kind: PropertyKind | null, city: string, level: number): string {
  if (!kind || level <= 0) return "空地地契";
  if (kind === "signature") return signatureOf(city)?.name ?? "城市限定";
  return PROPERTY_TYPES.find((p) => p.id === kind)?.name ?? kind;
}

export function buildCost(levelAfter: number, kind: PropertyKind, city: string): number {
  const base = [0, 800, 1400, 2200, 3200][levelAfter] ?? 3200;
  if (kind === "signature") return Math.round(base * (signatureOf(city)?.costMult ?? 1.2));
  const def = PROPERTY_TYPES.find((p) => p.id === kind);
  return Math.round(base * (def?.costMult ?? 1));
}

export function propertyCurrentValue(
  city: string,
  basePrice: number,
  level: number,
  kind: PropertyKind | null,
): number {
  let value = basePrice;
  if (level > 0 && kind) {
    for (let lv = 1; lv <= level; lv++) value += buildCost(lv, kind, city);
  }
  return value;
}

export const MUST_HAVE_CITIES = ["保定", "杭州", "大连", "牡丹江", "威海", "多伦多", "东京", "纽约", "墨尔本"] as const;
