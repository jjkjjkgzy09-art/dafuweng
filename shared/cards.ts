import type { CardId } from "./types";

export interface CardDef {
  id: CardId;
  name: string;
  desc: string;
  icon: string;
  needsTarget: boolean;
  needsTile: boolean;
  needsDice: boolean;
}

export const CARDS: Record<CardId, CardDef> = {
  roadblock: {
    id: "roadblock",
    name: "路障卡",
    desc: "在前方格子放置路障，经过者强制停步。",
    icon: "🚧",
    needsTarget: false,
    needsTile: true,
    needsDice: false,
  },
  bomb: {
    id: "bomb",
    name: "地雷/炸弹卡",
    desc: "埋雷！踩中炸进医院 2 回合，并爆出金币。",
    icon: "💣",
    needsTarget: false,
    needsTile: true,
    needsDice: false,
  },
  equalize: {
    id: "equalize",
    name: "均贫卡",
    desc: "选中对手或全场，强行平分现金。首富瞬间破防！",
    icon: "⚖️",
    needsTarget: true,
    needsTile: false,
    needsDice: false,
  },
  forcebuy: {
    id: "forcebuy",
    name: "征地卡",
    desc: "按当前地块总价值强制收购对手城市（地价 + 各级建筑造价），建筑原样过户。",
    icon: "🏠",
    needsTarget: false,
    needsTile: true,
    needsDice: false,
  },
  demolish: {
    id: "demolish",
    name: "拆迁卡",
    desc: "直接炸掉对手一座高楼，建筑降一级。",
    icon: "💥",
    needsTarget: false,
    needsTile: true,
    needsDice: false,
  },
  tax: {
    id: "tax",
    name: "查税卡",
    desc: "举报对手，强制其上交 25% 现金。",
    icon: "🧾",
    needsTarget: true,
    needsTile: false,
    needsDice: false,
  },
  remote: {
    id: "remote",
    name: "遥控骰子",
    desc: "自选 1–6 点，精准落点！",
    icon: "🎲",
    needsTarget: false,
    needsTile: false,
    needsDice: true,
  },
  stay: {
    id: "stay",
    name: "停留卡",
    desc: "让目标下回合原地再触发一次当前格。",
    icon: "📌",
    needsTarget: true,
    needsTile: false,
    needsDice: false,
  },
  scapegoat: {
    id: "scapegoat",
    name: "嫁祸卡",
    desc: "指定一名对手。你下一次本应住院的效果转嫁给该对手，使用一次后消失。金钱损失仍由你自己承担。",
    icon: "🐐",
    needsTarget: true,
    needsTile: false,
    needsDice: false,
  },
};

export function cardIconOf(cardId: CardId | null | undefined): string | null {
  if (!cardId) return null;
  return CARDS[cardId]?.icon ?? "🃏";
}

export function cardDescOf(cardId: CardId | null | undefined): string | null {
  if (!cardId) return null;
  return CARDS[cardId]?.desc ?? null;
}

export const CARD_IDS = Object.keys(CARDS) as CardId[];

export function randomCard(): CardId {
  return CARD_IDS[Math.floor(Math.random() * CARD_IDS.length)]!;
}
