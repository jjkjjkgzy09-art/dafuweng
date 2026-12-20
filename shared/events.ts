export interface GlobalEventCard {
  id: string;
  name: string;
  icon: string;
  text: string;
  impact: string;
  rounds: number;
}

export const GLOBAL_EVENT_CARDS: GlobalEventCard[] = [
  {
    id: "boom",
    name: "楼市暴涨",
    icon: "📈",
    text: "地标过路费翻倍！踩一次可能直接破产。",
    impact: "楼市暴涨！全服过路费临时翻倍",
    rounds: 2,
  },
  {
    id: "richtax",
    name: "严查豪门",
    icon: "💎",
    text: "首富立刻补税 30% 现金！",
    impact: "严查豪门！首富立刻补税 30% 现金",
    rounds: 0,
  },
  {
    id: "crash",
    name: "股灾熔断",
    icon: "📉",
    text: "全市场暴跌，杠杆玩家小心爆仓！",
    impact: "股灾熔断！全市场暴跌，杠杆玩家小心爆仓",
    rounds: 1,
  },
  {
    id: "coupon",
    name: "全民消费券",
    icon: "🧧",
    text: "每位玩家领取 1,200 元消费券。",
    impact: "全员派发红包 +¥1,200",
    rounds: 0,
  },
  {
    id: "policy",
    name: "政策大礼包",
    icon: "🎁",
    text: "每位玩家随机获得一张道具卡。",
    impact: "政策大礼包！每位玩家随机获得一张机会卡",
    rounds: 0,
  },
  {
    id: "travel",
    name: "黄金周出行潮",
    icon: "🚄",
    text: "高铁枢纽过路费本轮翻倍。",
    impact: "黄金周出行潮！高铁枢纽过路费本轮翻倍",
    rounds: 1,
  },
];

export function globalEventById(id: string | null | undefined): GlobalEventCard | undefined {
  if (!id) return undefined;
  return GLOBAL_EVENT_CARDS.find((ev) => ev.id === id);
}
