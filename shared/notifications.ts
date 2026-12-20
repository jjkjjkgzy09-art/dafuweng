import type { ActionEvent, SpecialFxKind } from "./types";

/** 普通提示 / toast */
export const TOAST_MS = 5000;
/** 玩家行动播报 */
export const BROADCAST_MS = 6000;
/** 机会卡抽出 / 使用提示 */
export const CHANCE_CARD_MS = 6000;
/** 其他行动类全屏提示（入狱、黑市、股市喜报） */
export const ACTION_OVERLAY_MS = 6000;

export const NOTICE_DURATIONS = {
  toast: TOAST_MS,
  broadcast: BROADCAST_MS,
  chanceCard: CHANCE_CARD_MS,
  actionOverlay: ACTION_OVERLAY_MS,
} as const;

export type NoticeSurface = "toast" | "broadcast" | "overlay";
export type NoticeDismissMode = "auto" | "manual";

export interface NoticePolicy {
  surface: NoticeSurface;
  dismiss: NoticeDismissMode;
  durationMs: number | null;
}

export interface NoticeQueueItem {
  id: string;
}

const COMMERCE_MARKERS = ["商业风云", "帅哥秘书的谗言", "网红探店"];

export function isCommerceNotice(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "eventName"> | null | undefined,
): boolean {
  if (!action) return false;
  if (action.fx === "commerceEvent") return true;
  const blob = `${action.title ?? ""} ${action.text ?? ""} ${action.eventName ?? ""}`;
  return COMMERCE_MARKERS.some((marker) => blob.includes(marker));
}

export function requiresManualConfirm(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "eventName" | "kind"> | null | undefined,
): boolean {
  if (!action) return false;
  if (action.fx === "globalEvent" || action.fx === "lotteryDraw" || action.fx === "commerceEvent") return true;
  return isCommerceNotice(action);
}

export function overlayFxOf(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "eventName">,
): SpecialFxKind | null {
  if (action.fx) return action.fx;
  if (isCommerceNotice(action)) return "commerceEvent";
  return null;
}

export function overlayDurationMs(fx: SpecialFxKind | null | undefined): number | null {
  if (fx === "globalEvent" || fx === "lotteryDraw" || fx === "commerceEvent") return null;
  if (fx === "cardDraw" || fx === "cardUse") return CHANCE_CARD_MS;
  if (fx) return ACTION_OVERLAY_MS;
  return BROADCAST_MS;
}

export function policyForAction(action: ActionEvent): NoticePolicy {
  const fx = overlayFxOf(action);
  if (fx) {
    const durationMs = overlayDurationMs(fx);
    return {
      surface: "overlay",
      dismiss: durationMs === null || requiresManualConfirm(action) ? "manual" : "auto",
      durationMs: requiresManualConfirm(action) ? null : durationMs,
    };
  }
  return { surface: "broadcast", dismiss: "auto", durationMs: BROADCAST_MS };
}

export function policyForToast(): NoticePolicy {
  return { surface: "toast", dismiss: "auto", durationMs: TOAST_MS };
}

export function enqueueUnique<T extends NoticeQueueItem>(queue: T[], incoming: T[], seen: Set<string>): T[] {
  const next = [...queue];
  for (const item of incoming) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    next.push(item);
  }
  return next;
}

export function dequeueHead<T>(queue: T[]): { head: T | null; rest: T[] } {
  if (!queue.length) return { head: null, rest: [] };
  return { head: queue[0]!, rest: queue.slice(1) };
}

/** 有后续未读通知时显示 `1/3` 这种进度；仅一条时不显示。 */
export function queueCountLabel(hasActive: boolean, queuedCount: number): string | null {
  const total = (hasActive ? 1 : 0) + Math.max(0, queuedCount);
  if (total <= 1) return null;
  return `1/${total}`;
}

export function isImmediateNotice(action: Pick<ActionEvent, "fx" | "cardMode">): boolean {
  return action.fx === "cardUse" || action.cardMode === "use" || action.fx === "lotteryDraw";
}
