import type { CashDelta, CashFlowEvent } from "./types";

export function formatYuan(amount: number): string {
  return `¥${Math.abs(Math.round(amount)).toLocaleString("zh-CN")}`;
}

export function formatSignedYuan(amount: number): string {
  const sign = amount > 0 ? "+" : amount < 0 ? "-" : "";
  return `${sign}${formatYuan(amount)}`;
}

export function cashFlowDetail(flow: Pick<CashDelta, "reason" | "detail" | "counterpartyName" | "amount">): string {
  const reason = String(flow.reason ?? "").trim();
  const detail = String(flow.detail ?? "").trim();
  const who = String(flow.counterpartyName ?? "").trim();
  const bits = [reason, detail].filter(Boolean);
  let text = bits.join(" · ");
  if (who) {
    text = flow.amount >= 0 ? `${text}${text ? " · " : ""}来自${who}` : `${text}${text ? " " : ""}→ ${who}`;
  }
  return text;
}

export function formatCashFlowBadge(flow: Pick<CashDelta, "amount" | "reason" | "detail" | "counterpartyName">): string {
  const extra = cashFlowDetail(flow);
  return extra ? `${formatSignedYuan(flow.amount)} ${extra}` : formatSignedYuan(flow.amount);
}

export function formatCashFlowHistoryLine(
  flow: Pick<CashDelta, "playerId" | "amount" | "reason" | "detail" | "counterpartyName">,
  playerName?: string | null,
): string {
  const who = playerName?.trim() || "";
  const badge = formatCashFlowBadge(flow);
  return who ? `${who} ${badge}` : badge;
}

export function cashFlowFromDelta(
  delta: CashDelta,
  extras?: Partial<Pick<CashFlowEvent, "id" | "at">>,
): CashFlowEvent {
  return {
    id: extras?.id ?? `cf_${delta.playerId}_${delta.amount}_${delta.reason ?? ""}`,
    playerId: delta.playerId,
    delta: delta.amount,
    amount: delta.amount,
    reason: delta.reason ?? "资金变动",
    detail: delta.detail ?? null,
    counterpartyId: delta.counterpartyId ?? null,
    counterpartyName: delta.counterpartyName ?? null,
    tileId: delta.tileId,
    at: extras?.at ?? Date.now(),
  };
}

const CASH_TOKEN = /([+-]¥[\d,]+(?:\.\d+)?)/g;

export function splitCashTokens(text: string): { text: string; tone: "in" | "out" | null }[] {
  const src = String(text ?? "");
  const parts: { text: string; tone: "in" | "out" | null }[] = [];
  let last = 0;
  for (const match of src.matchAll(CASH_TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: src.slice(last, index), tone: null });
    const token = match[1] ?? match[0];
    parts.push({ text: token, tone: token.startsWith("+") ? "in" : "out" });
    last = index + token.length;
  }
  if (last < src.length) parts.push({ text: src.slice(last), tone: null });
  return parts.length ? parts : [{ text: src, tone: null }];
}
