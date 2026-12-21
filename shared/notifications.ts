import type { ActionEvent, SpecialFxKind } from "./types";

/** 普通提示 / toast */
export const TOAST_MS = 5000;
/** 玩家行动播报 */
export const BROADCAST_MS = 6000;
/** 机会卡抽出 / 使用提示 */
export const CHANCE_CARD_MS = 6000;
/** 其他行动类全屏提示（入狱、黑市、股市喜报） */
export const ACTION_OVERLAY_MS = 6000;
/** 彩票开奖 / 第 31 轮扩图仍可手动确认，但超时后必须自动关闭，避免挡住购票和掷骰。 */
export const BLOCKING_OVERLAY_AUTO_RELEASE_MS = 8000;

export const NOTICE_DURATIONS = {
  toast: TOAST_MS,
  broadcast: BROADCAST_MS,
  chanceCard: CHANCE_CARD_MS,
  actionOverlay: ACTION_OVERLAY_MS,
} as const;

export type NoticeSurface = "toast" | "broadcast" | "channel" | "overlay";
export type NoticeDismissMode = "auto" | "manual";

export interface NoticePolicy {
  surface: NoticeSurface;
  dismiss: NoticeDismissMode;
  durationMs: number | null;
}

export interface NoticeQueueItem {
  id: string;
}

/** Keep the live queue short so rapid AI turns cannot pile up stale banners. */
export const NOTICE_QUEUE_MAX = 4;

const TRIVIAL_TITLES = new Set([
  "踩中空地",
  "踩中空枢纽",
  "回到自家地",
  "放弃购买",
  "暂不盖楼",
  "暂不升级",
  "留在当前车站",
]);

export function isTrivialBroadcast(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "kind" | "eventName" | "amount" | "deltas"> | null | undefined,
): boolean {
  if (!action) return false;
  if (overlayFxOf(action)) return false;
  const title = String(action.title ?? "");
  const text = String(action.text ?? "");
  if (TRIVIAL_TITLES.has(title)) return true;
  if (title.includes("踩中空地") || title.includes("踩中空枢纽")) return true;
  if (text.includes("踩中空地") && text.includes("买下")) return true;
  if (text.includes("路过医院") || text.includes("只是看看热闹")) return true;
  if (text.includes("路过监狱") && text.includes("参观")) return true;
  if (text.includes("来到超级彩票站")) return true;
  if (action.kind === "land" && (text.includes("回到自己的") || text.includes("无需支付过路费"))) return true;
  return false;
}

export function shouldQueueNotice(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "kind" | "eventName" | "amount" | "deltas"> | null | undefined,
): boolean {
  if (!action) return false;
  return !isTrivialBroadcast(action);
}

export function capNoticeQueue<T extends NoticeQueueItem & { surface?: string }>(queue: T[], max = NOTICE_QUEUE_MAX): T[] {
  if (queue.length <= max) return queue;
  const overlays = queue.filter((item) => item.surface === "overlay");
  const broadcasts = queue.filter((item) => item.surface !== "overlay");
  const overlayKeep = overlays.slice(-max);
  const room = Math.max(0, max - overlayKeep.length);
  const broadcastKeep = room ? broadcasts.slice(-room) : [];
  const keep = new Set([...overlayKeep, ...broadcastKeep].map((item) => item.id));
  return queue.filter((item) => keep.has(item.id));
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
  if (isMapExpansionNotice(action)) return true;
  return isCommerceNotice(action);
}

export function isMapExpansionNotice(
  action: Pick<ActionEvent, "title" | "text" | "eventName"> | null | undefined,
): boolean {
  if (!action) return false;
  const blob = `${action.title ?? ""} ${action.text ?? ""} ${action.eventName ?? ""}`;
  return blob.includes("第 31 轮开启") && blob.includes("地图扩展至 42 格");
}

/** Lottery draws and map expansion can land on a buy/roll decision; never leave them blocking forever. */
export function shouldAutoReleaseBlockingOverlay(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "eventName"> | null | undefined,
): boolean {
  if (!action) return false;
  return action.fx === "lotteryDraw" || isMapExpansionNotice(action);
}

export function overlayFxOf(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "eventName">,
): SpecialFxKind | null {
  if (action.fx) return action.fx;
  if (isMapExpansionNotice(action)) return "commerceEvent";
  if (isCommerceNotice(action)) return "commerceEvent";
  return null;
}

/** Full-screen confirm overlays are reserved for major events only. */
export function isMajorEventOverlay(
  action: Pick<ActionEvent, "fx" | "title" | "text" | "eventName" | "kind"> | null | undefined,
): boolean {
  return requiresManualConfirm(action);
}

export function overlayDurationMs(fx: SpecialFxKind | null | undefined): number | null {
  if (fx === "globalEvent" || fx === "lotteryDraw" || fx === "commerceEvent") return null;
  if (fx === "cardDraw" || fx === "cardUse") return CHANCE_CARD_MS;
  if (fx) return ACTION_OVERLAY_MS;
  return BROADCAST_MS;
}

export function policyForAction(action: ActionEvent): NoticePolicy {
  if (requiresManualConfirm(action)) {
    return { surface: "overlay", dismiss: "manual", durationMs: null };
  }
  return { surface: "channel", dismiss: "auto", durationMs: BROADCAST_MS };
}

export function formatWorldChannelLine(
  action: Pick<ActionEvent, "title" | "text" | "deltas"> | null | undefined,
  players?: { id: string; name: string }[] | null,
): string {
  if (!action) return "";
  const title = String(action.title ?? "").trim();
  const text = String(action.text ?? "").trim();
  let line = text || title;
  if (title && text && text !== title && !text.startsWith(title) && !text.includes(title)) {
    line = `${title} · ${text}`;
  }
  if (action.deltas?.length && !cashDeltasAlreadyInText(text || title, action.deltas)) {
    const extra = action.deltas
      .map((delta) => {
        const who = players?.find((player) => player.id === delta.playerId);
        const sign = delta.amount > 0 ? "+" : "-";
        const reason = delta.reason ? ` ${delta.reason}` : "";
        const dest = delta.counterpartyName
          ? delta.amount > 0
            ? ` · 来自${delta.counterpartyName}`
            : ` → ${delta.counterpartyName}`
          : "";
        const detail = delta.detail ? ` · ${delta.detail}` : "";
        return `${who?.name ?? "?"} ${sign}¥${Math.abs(delta.amount).toLocaleString("zh-CN")}${reason}${detail}${dest}`;
      })
      .join(" · ");
    if (extra) line = `${line} ${extra}`.trim();
  } else if (action.deltas?.length) {
    const missingParty = action.deltas.some(
      (delta) => delta.counterpartyName && !(text || title).includes(delta.counterpartyName),
    );
    if (missingParty) {
      const extra = action.deltas
        .filter((delta) => delta.counterpartyName)
        .map((delta) =>
          delta.amount > 0 ? `来自${delta.counterpartyName}` : `付给${delta.counterpartyName}`,
        )
        .join(" · ");
      if (extra && !line.includes(extra)) line = `${line} ${extra}`.trim();
    }
  }
  return line.replace(/\s+/g, " ").trim();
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

function yuanAmountPattern(amount: number): RegExp {
  const n = Math.abs(Math.round(amount));
  const plain = String(n);
  const grouped = n.toLocaleString("zh-CN").replace(/,/g, ",?");
  return new RegExp(`¥\\s*(?:${grouped}|${plain})`);
}

/** True when the sentence already names every cash delta, so a second ±¥ line would repeat it. */
export function cashDeltasAlreadyInText(
  text: string | null | undefined,
  deltas: { amount: number }[] | null | undefined,
): boolean {
  if (!deltas?.length) return true;
  const blob = String(text ?? "");
  if (!blob.includes("¥")) return false;
  return deltas.every((delta) => yuanAmountPattern(delta.amount).test(blob));
}
