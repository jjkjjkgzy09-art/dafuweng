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
    id: "commercial",
    name: "网红商圈",
    icon: "🛍️",
    desc: "同区域多城或楼市暴涨时额外加成，但被查税卡打得更疼。",
    tag: "区域加成",
    costMult: 1.05,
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
    id: "workshop",
    name: "黑市作坊",
    icon: "🛠️",
    desc: "过路费偏低，但每隔一轮给主人塞一张免费机会卡。",
    tag: "免费发卡",
    costMult: 0.9,
  },
  {
    id: "nightmarket",
    name: "夜市游乐场",
    icon: "🎡",
    desc: "过路费随幸运骰剧烈波动，可能只要零头，也可能暴击清仓。",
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
  北京: { city: "北京", name: "皇家烤鸭四合院", icon: "🦆", desc: "宫廷烤鸭宴加收大餐费，满级更贵。", visual: "duck", costMult: 1.25 },
  天津: { city: "天津", name: "狗不理包子铺", icon: "🥟", desc: "包子连笼加成，过路客再付一笼点心钱。", visual: "baozi", costMult: 1.15 },
  保定: { city: "保定", name: "驴肉火烧总店", icon: "🥙", desc: "火烧出炉加收招牌费，并有机会打出香脆暴击小费。", visual: "shaobing", costMult: 1.18 },
  上海: { city: "上海", name: "外滩金融中心", icon: "🌃", desc: "按主人持股市值抽成，金融风暴时更狠。", visual: "finance", costMult: 1.3 },
  杭州: { city: "杭州", name: "西湖茶庄", icon: "🍵", desc: "龙井品茶费 + 直播带货抽成，游客越有钱茶越贵。", visual: "tea", costMult: 1.22 },
  南京: { city: "南京", name: "夫子庙秦淮画舫", icon: "🛶", desc: "夜游秦淮加收画舫票，停留观赏。", visual: "boat", costMult: 1.18 },
  苏州: { city: "苏州", name: "园林评弹茶楼", icon: "🏯", desc: "园林门票 + 评弹茶位费。", visual: "garden", costMult: 1.18 },
  深圳: { city: "深圳", name: "硬核科技大厦", icon: "🛰️", desc: "科技专利费，对手持股越多过路费越高。", visual: "tech", costMult: 1.28 },
  广州: { city: "广州", name: "老字号早茶楼", icon: "🫖", desc: "一盅两件早茶加收，周末气氛更旺。", visual: "dimsum", costMult: 1.2 },
  香港: { city: "香港", name: "维港超级商场", icon: "🛒", desc: "购物血拼，额外抽取对手现金的一小部分。", visual: "mall", costMult: 1.28 },
  澳门: { city: "澳门", name: "黄金娱乐场", icon: "🎲", desc: "高赌注过路费：双方掷骰，点数小的一方大出血。", visual: "casino", costMult: 1.3 },
  成都: { city: "成都", name: "火锅城", icon: "🌶️", desc: "麻辣暴击过路费；若同时拥有重庆火锅城，川渝连锁再加成。", visual: "hotpot", costMult: 1.22 },
  重庆: { city: "重庆", name: "火锅城", icon: "🔥", desc: "山城火锅暴击；与成都火锅城组成川渝连锁。", visual: "hotpot", costMult: 1.22 },
  哈尔滨: { city: "哈尔滨", name: "冰雪大世界", icon: "❄️", desc: "冰雕门票，对手可能被冻得下回合慢半拍。", visual: "ice", costMult: 1.2 },
  沈阳: { city: "沈阳", name: "鸡架烧烤城", icon: "🍗", desc: "烤鸡架夜宵加收，烟火气十足。", visual: "bbq", costMult: 1.16 },
  大连: { city: "大连", name: "海鲜烧烤城", icon: "🦞", desc: "海鲜大餐加价，并有机会收取暴击小费。", visual: "seafood", costMult: 1.22 },
  牡丹江: { city: "牡丹江", name: "雪乡温泉木屋", icon: "♨️", desc: "镜泊湖雪景温泉房费，对手留宿泡汤跳过回合。", visual: "hotspring", costMult: 1.22 },
  武汉: { city: "武汉", name: "热干面美食街", icon: "🍜", desc: "过早高峰加收热干面钱。", visual: "noodles", costMult: 1.18 },
  长沙: { city: "长沙", name: "奶茶连锁旗舰店", icon: "🧋", desc: "超高人气客流加成，等级越高排队越长。", visual: "milktea", costMult: 1.2 },
  郑州: { city: "郑州", name: "中原烩面馆", icon: "🍲", desc: "烩面管饱加收，中转旅客也逃不掉。", visual: "noodles", costMult: 1.15 },
  西安: { city: "西安", name: "大唐不夜城", icon: "🏮", desc: "不夜城夜游票，灯火越亮收费越高。", visual: "lantern", costMult: 1.24 },
  兰州: { city: "兰州", name: "牛肉面拉面馆", icon: "🥢", desc: "一清二白三红四绿，加收一碗面钱。", visual: "noodles", costMult: 1.14 },
  乌鲁木齐: { city: "乌鲁木齐", name: "大巴扎丝路市集", icon: "⛺", desc: "巴扎随机砍价，过路费在区间内跳动。", visual: "bazaar", costMult: 1.16 },
  厦门: { city: "厦门", name: "海风文艺民宿", icon: "🌊", desc: "海景民宿房费，有机会让对手多住一晚。", visual: "homestay", costMult: 1.18 },
  青岛: { city: "青岛", name: "精酿啤酒屋", icon: "🍺", desc: "啤酒屋小费暴击，干杯之后钱包变轻。", visual: "beer", costMult: 1.18 },
  台北: { city: "台北", name: "士林美食夜市", icon: "🧋", desc: "夜市小吃连吃，过路费随手气波动。", visual: "nightfood", costMult: 1.18 },
  昆明: { city: "昆明", name: "鲜花大观园", icon: "🌸", desc: "花市门票，春城花价随等级上涨。", visual: "flowers", costMult: 1.16 },
  三亚: { city: "三亚", name: "海景免税城", icon: "🏝️", desc: "免税血拼，额外抽取对手现金。", visual: "dutyfree", costMult: 1.24 },
  桂林: { city: "桂林", name: "桂林米粉老店", icon: "🍜", desc: "卤菜米粉加收过桥费，山水游客也逃不掉。", visual: "noodles", costMult: 1.16 },
  拉萨: { city: "拉萨", name: "雪域日光客栈", icon: "🏔️", desc: "日光客栈房费，对手晒太阳留宿一回合。", visual: "inn", costMult: 1.2 },
};

export const RESIDENTIAL_MULT = [0.2, 0.62, 1.28, 2.45, 4.6] as const;
export const COMMERCIAL_MULT = [0.18, 0.5, 1.05, 1.85, 3.15] as const;
export const RESORT_MULT = [0.22, 0.58, 1.15, 2.05, 3.5] as const;
export const WORKSHOP_MULT = [0.12, 0.28, 0.52, 0.88, 1.35] as const;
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

export const MUST_HAVE_CITIES = ["保定", "杭州", "大连", "牡丹江"] as const;
