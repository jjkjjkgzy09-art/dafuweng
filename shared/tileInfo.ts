import { TILES, tileById } from "./board";
import {
  HOSPITAL_TURNS,
  JAIL_TURNS,
  LOTTERY_DRAW_EVERY,
  JAIL_BAIL,
  LOTTERY_MAX_TICKETS_PER_ROUND,
  LOTTERY_TICKET_PRICE,
  PARKING_FEE,
  SPORTS_BET_AMOUNT,
  PASS_START_SALARY,
  PASS_START_SALARY_BOOST_ROUND,
  PASS_START_SALARY_LATE_LARGE,
  PASS_START_SALARY_LATE_SMALL,
  START_LANDING_BONUS,
  STOCK_MARKET_UNLOCK_ROUND,
  TAX_TILE_MIN,
  TAX_TILE_RATE,
} from "./constants";
import { PROPERTY_TYPES, signatureOf } from "./properties";
import { RAIL_PRICE, railTollRuleText, railTransferRuleText } from "./rails";
import { SPORTS_RIVALRIES } from "./sports";
import type { TileDef, TileKind } from "./types";

const KIND_ICON: Record<TileKind, string> = {
  start: "🏁",
  city: "🏙️",
  rail: "🚄",
  chance: "🎁",
  swan: "⚡",
  stock: "📈",
  sports: "⚽",
  lottery: "🎟️",
  commerce: "💼",
  market: "🛒",
  tax: "🏛️",
  hospital: "🏥",
  jail: "⛓️",
  rest: "🅿️",
};

const KIND_CATEGORY: Record<TileKind, string> = {
  start: "起点",
  city: "城市地产",
  rail: "高铁枢纽",
  chance: "命运奇遇",
  swan: "全服大事件",
  stock: "A股交易所",
  sports: "体育彩票",
  lottery: "超级彩票站",
  commerce: "商业风云",
  market: "黑市道具店",
  tax: "税务局",
  hospital: "医院",
  jail: "监狱",
  rest: "收费停车区",
};

export function tileCategoryIcon(kind: TileKind): string {
  return KIND_ICON[kind] ?? "📍";
}

export function tileCategoryName(kind: TileKind): string {
  return KIND_CATEGORY[kind] ?? "格子";
}

export function tileRuleText(def: TileDef): string {
  switch (def.kind) {
    case "start":
      return `路过或停在起点都会领薪水。第 1～${PASS_START_SALARY_BOOST_ROUND - 1} 轮经过领取 ¥${PASS_START_SALARY.toLocaleString("zh-CN")}；第 ${PASS_START_SALARY_BOOST_ROUND} 轮起，开局 2～4 人领取 ¥${PASS_START_SALARY_LATE_SMALL.toLocaleString("zh-CN")}，开局 5～6 人领取 ¥${PASS_START_SALARY_LATE_LARGE.toLocaleString("zh-CN")}。中途有人破产也不改档。正好停在起点再额外领 ¥${START_LANDING_BONUS.toLocaleString("zh-CN")}。`;
    case "city": {
      const sig = signatureOf(def.name);
      const types = PROPERTY_TYPES.map((p) => `${p.icon}${p.name}`).join("、");
      return `空地可买下。买地后可选 ${types}。踩中别人的城要付过路费；只有回到自家同一块地才能升级。城市限定：${sig ? `${sig.icon}${sig.name} — ${sig.desc}` : "该城有独家招牌建筑。"}`;
    }
    case "rail":
      return `${def.name}是高铁枢纽。空枢纽可花 ¥${RAIL_PRICE.toLocaleString("zh-CN")} 买下。${railTollRuleText()}${railTransferRuleText()}`;
    case "commerce":
      return "踩中商业风云后，另掷一枚只用于抽事件的 1–6 骰：1–3 进入商业危机池，4–6 进入商业机遇池，再从当前可触发事件中均匀抽取。需要未抵押房产、夜市或可交易股票的事件，若你没有对应目标会重抽。持续效果会显示剩余时效，并在你的下回合开始前或一次性触发后清除。";
    case "chance":
      return "踩中命运奇遇会随机触发：摸到机会卡、捡到红包、破财、被送回起点领薪、连抽两张卡，或抽到装修优惠券（立即 +¥500，且下一次升级房产半价）。";
    case "swan":
      return "踩中⚡全服大事件会立刻抽出一张全服事件卡：楼市暴涨、严查豪门、股灾熔断、全民消费券、政策大礼包或黄金周出行潮。效果对全场生效。";
    case "stock":
      return `第 ${STOCK_MARKET_UNLOCK_ROUND} 轮起正式开市。开市后，任意玩家踩中「📈股市」格会立刻刷新全场行情，并开启全球同步交易。所有未破产玩家都可买卖股票、使用 3 倍杠杆，确认后才会继续回合。第 ${STOCK_MARKET_UNLOCK_ROUND} 轮前踩中股市格不会开市，平时打开股市只能查看价格、持仓与盈亏。`;
    case "sports":
      return `踩中⚽体彩会立刻开启全场同步竞猜。每位未破产玩家必须下注 ¥${SPORTS_BET_AMOUNT}，从 ${SPORTS_RIVALRIES.length} 组真实对决中抽出 1 场，选择其中一队。全员选定后 50/50 揭晓比分，猜中的玩家均分奖池；若无人猜中，全员退还本金。`;
    case "lottery":
      return `超级彩票站。逢第 3/6/9… 轮开放购买，每张 ¥${LOTTERY_TICKET_PRICE}，每人每轮最多 ${LOTTERY_MAX_TICKETS_PER_ROUND} 张，1~10 选号。3 轮后开 4 个中奖号，中奖率 40%。多张中奖均分奖池，无人中奖则奖池滚存。`;
    case "market":
      return "踩中黑市道具店会顺手摸到一张机会卡。只有本回合落地踩中黑市时，才能再花 ¥600 买 1 张；每次落地限购 1 张。站在黑市上开始回合、或停在其他格子时都不能买。机会卡要在自己掷骰前使用。";
    case "tax":
      return `踩中税务局要按现金的 ${Math.round(TAX_TILE_RATE * 100)}% 交税，最少 ¥${TAX_TILE_MIN.toLocaleString("zh-CN")}。现金紧可以去银行抵押或贷款。`;
    case "hospital":
      return `路过医院只是看看热闹。真正住院会在医院躺 ${HOSPITAL_TURNS} 回合，期间不能行动。地雷、全服大事件都可能把人送进医院。`;
    case "jail":
      return `路过监狱只是参观。入狱后掷出双数即可出狱；也可交 ¥${JAIL_BAIL} 保释金。最多摇 ${JAIL_TURNS} 次，期满按点数前进。`;
    case "rest":
      return `收费停车区。落地必须缴纳停车费 ¥${PARKING_FEE.toLocaleString("zh-CN")} 才能放行，没有免费停车。`;
    default:
      return "点开格子可查看规则。";
  }
}

export function starLabel(level: number): string {
  if (level >= 4) return "👑";
  if (level <= 0) return "";
  return "★".repeat(level);
}

export function buildingTypeIcon(kind: string | null | undefined): string {
  if (kind === "residential") return "🏰";
  if (kind === "resort") return "🏨";
  if (kind === "nightmarket") return "🎡";
  if (kind === "signature") return "⭐";
  return "";
}

export function cityTilesNamed(name: string): TileDef[] {
  return TILES.filter((t) => t.kind === "city" && t.name === name);
}

export function explainTile(id: number): { def: TileDef; icon: string; category: string; rule: string } {
  const def = tileById(id);
  return {
    def,
    icon: tileCategoryIcon(def.kind),
    category: tileCategoryName(def.kind),
    rule: tileRuleText(def),
  };
}
