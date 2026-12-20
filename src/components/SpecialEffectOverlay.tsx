import { useEffect, useMemo, useRef, useState } from "react";
import { avatarEmojiOf, playerColorOf } from "../../shared/constants";
import { GLOBAL_EVENT_CARDS, globalEventById } from "../../shared/events";
import {
  NOTICE_DURATIONS,
  capNoticeQueue,
  cashDeltasAlreadyInText,
  enqueueUnique,
  isImmediateNotice,
  overlayFxOf,
  policyForAction,
  queueCountLabel,
  requiresManualConfirm,
  shouldQueueNotice,
} from "../../shared/notifications";
import type { ActionEvent, BannerState, ClientGameView, SpecialFxKind } from "../../shared/types";
import { sfx } from "../audio";

const SHUFFLE_MS = 1100;

export interface FxPreviewPayload {
  fx: SpecialFxKind;
  actorId?: string;
  actorName?: string;
  cardId?: ActionEvent["cardId"];
  cardName?: string;
  cardIcon?: string;
  cardDesc?: string;
  eventId?: string;
  eventName?: string;
  fxTitle?: string;
  fxText?: string;
  cardMode?: ActionEvent["cardMode"];
  winningNumbers?: number[];
  jackpot?: number;
  lotteryWinners?: ActionEvent["lotteryWinners"];
  lotteryRound?: number;
}

export interface BroadcastPreviewPayload {
  id?: string;
  title: string;
  text: string;
  actorId?: string;
  actorName?: string;
}

interface QueuedNotice {
  id: string;
  surface: "overlay" | "broadcast";
  dismiss: "auto" | "manual";
  durationMs: number | null;
  action: ActionEvent | null;
  banner: BannerState | null;
}

declare global {
  interface Window {
    __previewFx?: (payload: FxPreviewPayload) => void;
    __previewBroadcast?: (payload: BroadcastPreviewPayload) => void;
    __noticeDurations?: typeof NOTICE_DURATIONS;
  }
}

function seenStorageKey(roomCode: string) {
  return `dafuweng-fx-seen:${roomCode}`;
}

function bootStorageKey(roomCode: string) {
  return `dafuweng-fx-boot:${roomCode}`;
}

function loadSeen(roomCode: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(seenStorageKey(roomCode));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveSeen(roomCode: string, seen: Set<string>) {
  sessionStorage.setItem(seenStorageKey(roomCode), JSON.stringify([...seen].slice(-160)));
}

function noticeFromAction(action: ActionEvent): QueuedNotice {
  const policy = policyForAction(action);
  return {
    id: action.id,
    surface: policy.surface === "overlay" ? "overlay" : "broadcast",
    dismiss: policy.dismiss,
    durationMs: policy.durationMs,
    action,
    banner: null,
  };
}

function noticeFromBanner(banner: BannerState): QueuedNotice {
  return {
    id: banner.id,
    surface: "broadcast",
    dismiss: "auto",
    durationMs: NOTICE_DURATIONS.broadcast,
    action: null,
    banner,
  };
}

function previewToAction(payload: FxPreviewPayload, fallbackActor: { id: string; name: string }): ActionEvent {
  const fx = payload.fx;
  return {
    id: `preview_${fx}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kind: fx === "cardDraw" || fx === "cardUse" ? "card" : fx === "blackmarket" ? "land" : fx === "lotteryDraw" ? "lottery" : "event",
    actorId: payload.actorId ?? fallbackActor.id,
    actorName: payload.actorName ?? fallbackActor.name,
    targetId: null,
    targetName: null,
    tileId: null,
    tileName: null,
    cardId: payload.cardId ?? (fx === "cardDraw" ? "tax" : null),
    cardName: payload.cardName ?? (fx === "cardDraw" ? "查税卡" : null),
    cardIcon: payload.cardIcon ?? (fx === "cardDraw" ? "🧾" : null),
    cardDesc: payload.cardDesc ?? (fx === "cardDraw" ? "举报对手，强制其上交 25% 现金。" : null),
    amount: 0,
    title: payload.fxTitle ?? payload.eventName ?? "特效预览",
    text: payload.fxText ?? "",
    deltas: [],
    at: Date.now(),
    fx,
    fxTitle: payload.fxTitle ?? null,
    fxText: payload.fxText ?? null,
    eventId: payload.eventId ?? (fx === "globalEvent" ? "boom" : null),
    eventName: payload.eventName ?? (fx === "globalEvent" ? "楼市暴涨" : fx === "commerceEvent" ? "商业补贴" : null),
    winningNumbers: payload.winningNumbers ?? (fx === "lotteryDraw" ? [2, 4, 7, 9] : null),
    jackpot: payload.jackpot ?? (fx === "lotteryDraw" ? 3600 : null),
    lotteryWinners:
      payload.lotteryWinners ??
      (fx === "lotteryDraw" ? [{ id: "preview", name: payload.actorName ?? "暴富小能手", amount: 3600 }] : null),
    lotteryRound: payload.lotteryRound ?? (fx === "lotteryDraw" ? 2 : null),
    cardMode: payload.cardMode ?? (fx === "cardDraw" ? "draw" : fx === "cardUse" ? "use" : null),
    effects: null,
  };
}

function previewBroadcast(payload: BroadcastPreviewPayload, fallbackActor: { id: string; name: string }): ActionEvent {
  return {
    id: payload.id ?? `preview_broadcast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kind: "land",
    actorId: payload.actorId ?? fallbackActor.id,
    actorName: payload.actorName ?? fallbackActor.name,
    targetId: null,
    targetName: null,
    tileId: null,
    tileName: null,
    cardId: null,
    cardName: null,
    cardIcon: null,
    cardDesc: null,
    amount: 0,
    title: payload.title,
    text: payload.text,
    deltas: [],
    at: Date.now(),
    fx: null,
    fxTitle: null,
    fxText: null,
    eventId: null,
    eventName: null,
    winningNumbers: null,
    jackpot: null,
    lotteryWinners: null,
    lotteryRound: null,
    cardMode: null,
    effects: null,
  };
}

export function SpecialEffectOverlay({
  state,
  holdLandingFx = false,
  deferBroadcasts = false,
}: {
  state: ClientGameView;
  holdLandingFx?: boolean;
  deferBroadcasts?: boolean;
}) {
  const [queue, setQueue] = useState<QueuedNotice[]>([]);
  const [active, setActive] = useState<QueuedNotice | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [shuffleIndex, setShuffleIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());
  const roomRef = useRef(state.roomCode);
  const stateRef = useRef(state);
  const dismissTimer = useRef<number | null>(null);
  stateRef.current = state;

  const action = active?.action ?? null;
  const fx = action ? overlayFxOf(action) : null;
  const actor = useMemo(() => {
    if (!action) return null;
    return state.players.find((p) => p.id === action.actorId) ?? null;
  }, [action, state.players]);

  const tint = actor ? actor.color || playerColorOf(actor.seat) : "#e6b86a";
  const emoji = actor ? avatarEmojiOf(actor.avatar) : "🎲";
  const drawnEvent = globalEventById(action?.eventId) ?? GLOBAL_EVENT_CARDS[0]!;
  const shuffleCard = GLOBAL_EVENT_CARDS[shuffleIndex % GLOBAL_EVENT_CARDS.length]!;
  const isUse = fx === "cardUse" || action?.cardMode === "use";
  const lotteryNums = action?.winningNumbers?.length ? action.winningNumbers : [2, 4, 7, 9];
  const lotteryWinners = action?.lotteryWinners ?? [];
  const manual = Boolean(active && (active.dismiss === "manual" || (action && requiresManualConfirm(action))));
  const queueLabel = queueCountLabel(Boolean(active), queue.length);
  const blockingHint = Boolean(
    state.turnPhase === "awaitBuy" ||
      state.turnPhase === "awaitBuild" ||
      state.turnPhase === "awaitUpgrade" ||
      state.turnPhase === "awaitRailTransfer" ||
      state.turnPhase === "awaitCommerceSelect" ||
      state.turnPhase === "awaitStockMarket",
  );

  const finishActive = () => {
    setActive(null);
    setLeaving(false);
    setRevealed(false);
  };

  const dismiss = (force = false) => {
    if (!active || leaving) return;
    if (manual && !force && fx === "globalEvent" && !revealed) {
      setRevealed(true);
      return;
    }
    if (manual && !force) return;
    setLeaving(true);
    window.setTimeout(() => finishActive(), 180);
  };

  const confirmManual = () => dismiss(true);

  const clearBroadcastQueue = () => {
    if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    setQueue((q) => q.filter((item) => item.surface === "overlay"));
    if (active?.surface === "broadcast") {
      setActive(null);
      setLeaving(false);
    }
  };

  useEffect(() => {
    window.__noticeDurations = NOTICE_DURATIONS;
    window.__previewFx = (payload) => {
      const view = stateRef.current;
      const me = view.players.find((p) => p.id === view.youId) ?? view.players[0];
      const next = previewToAction(payload, { id: me?.id ?? "preview", name: me?.name ?? "暴富小能手" });
      setQueue((q) => capNoticeQueue(enqueueUnique(q, [noticeFromAction(next)], seenRef.current)));
    };
    window.__previewBroadcast = (payload) => {
      const view = stateRef.current;
      const me = view.players.find((p) => p.id === view.youId) ?? view.players[0];
      const next = previewBroadcast(payload, { id: me?.id ?? "preview", name: me?.name ?? "暴富小能手" });
      setQueue((q) => capNoticeQueue(enqueueUnique(q, [noticeFromAction(next)], seenRef.current)));
    };
    return () => {
      delete window.__previewFx;
      delete window.__previewBroadcast;
      delete window.__noticeDurations;
    };
  }, []);

  useEffect(() => {
    if (roomRef.current !== state.roomCode) {
      roomRef.current = state.roomCode;
      seenRef.current = new Set();
      setQueue([]);
      setActive(null);
    }
    const room = state.roomCode;
    const bootKey = bootStorageKey(room);
    const seen = seenRef.current.size ? seenRef.current : loadSeen(room);
    seenRef.current = seen;
    const feed = state.actionFeed ?? [];
    const booted = sessionStorage.getItem(bootKey) === "1";
    if (!booted) {
      for (const item of feed) seen.add(item.id);
      if (state.lastAction) seen.add(state.lastAction.id);
      if (state.banner) seen.add(state.banner.id);
      saveSeen(room, seen);
      sessionStorage.setItem(bootKey, "1");
      return;
    }
    const fresh: QueuedNotice[] = [];
    const consider = (item: ActionEvent) => {
      if (seen.has(item.id)) return;
      if (holdLandingFx && !isImmediateNotice(item)) return;
      seen.add(item.id);
      if (!shouldQueueNotice(item)) return;
      fresh.push(noticeFromAction(item));
    };
    for (const item of feed) consider(item);
    if (state.lastAction) consider(state.lastAction);
    if (state.banner && !seen.has(state.banner.id)) {
      if (!holdLandingFx) {
        seen.add(state.banner.id);
        if (!fresh.length) fresh.push(noticeFromBanner(state.banner));
      }
    } else if (state.banner && fresh.length) {
      seen.add(state.banner.id);
    }
    saveSeen(room, seen);
    if (fresh.length) setQueue((q) => capNoticeQueue(enqueueUnique(q, fresh, new Set(q.map((item) => item.id)))));
  }, [state.roomCode, state.actionFeed, state.lastAction, state.banner, holdLandingFx]);

  useEffect(() => {
    if (!deferBroadcasts || !active || active.surface !== "broadcast") return;
    if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    setQueue((q) => capNoticeQueue([active, ...q.filter((item) => item.id !== active.id)]));
    setActive(null);
    setLeaving(false);
  }, [deferBroadcasts, active]);

  useEffect(() => {
    if (active || queue.length === 0) return;
    const overlayIdx = deferBroadcasts ? queue.findIndex((item) => item.surface === "overlay") : 0;
    if (overlayIdx < 0) return;
    const next = queue[overlayIdx]!;
    setQueue((q) => q.filter((_, i) => i !== overlayIdx));
    setActive(next);
    setLeaving(false);
    const nextFx = next.action ? overlayFxOf(next.action) : null;
    setRevealed(nextFx !== "globalEvent");
    setShuffleIndex(0);
    if (nextFx === "cardDraw") sfx.card();
    if (nextFx === "cardUse") sfx.boom();
    if (nextFx === "stockHype") sfx.jackpot();
    if (nextFx === "blackmarket") sfx.market();
    if (nextFx === "jail") sfx.jail();
    if (nextFx === "globalEvent") sfx.event();
    if (nextFx === "lotteryDraw") sfx.jackpot();
    if (nextFx === "commerceEvent") sfx.event();
  }, [active, queue, deferBroadcasts]);

  useEffect(() => {
    if (!active) return;
    if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    if (deferBroadcasts && active.surface === "broadcast") return;
    if (active.dismiss === "manual" || active.durationMs == null) return;
    dismissTimer.current = window.setTimeout(() => dismiss(true), active.durationMs);
    return () => {
      if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    };
  }, [active?.id, deferBroadcasts]);

  useEffect(() => {
    if (!active?.action || overlayFxOf(active.action) !== "globalEvent") return;
    setRevealed(false);
    const tick = window.setInterval(() => {
      setShuffleIndex((i) => i + 1);
    }, 90);
    const lock = window.setTimeout(() => {
      window.clearInterval(tick);
      setRevealed(true);
      sfx.flash();
    }, SHUFFLE_MS);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(lock);
    };
  }, [active?.id, active?.action?.fx]);

  if (!active) return null;

  const confirmBar = (
    <div className="fx-confirm-bar" data-testid="notice-confirm-bar">
      {queueLabel ? (
        <span className="notice-queue-count" data-testid="notice-queue-count">
          {queueLabel}
        </span>
      ) : null}
      {manual ? (
        <>
          <button type="button" className="fx-confirm-btn" data-testid="fx-confirm" onClick={confirmManual}>
            知道了
          </button>
          <button type="button" className="fx-close-btn" data-testid="fx-close" onClick={confirmManual} aria-label="关闭">
            ✕
          </button>
        </>
      ) : (
        <small>{active.surface === "overlay" ? "点任意处跳过" : "点此关闭"}</small>
      )}
      {blockingHint ? (
        <small className="fx-decision-hint" data-testid="fx-decision-hint">
          关闭后即可继续当前决定
        </small>
      ) : null}
    </div>
  );

  if (active.surface === "broadcast") {
    if (deferBroadcasts) return null;
    const title = active.action?.title ?? active.banner?.title ?? "";
    const text = active.action?.text ?? active.banner?.text ?? "";
    const deltas = active.action?.deltas ?? [];
    const showDeltaLine = deltas.length > 0 && !cashDeltasAlreadyInText(text, deltas);
    const queuedBroadcasts = queue.filter((item) => item.surface === "broadcast").length;
    return (
      <div
        className={`live-broadcast notice-broadcast ${active.banner ? `tone-${active.banner.tone}` : ""} ${leaving ? "is-leaving" : ""}`}
        data-testid="live-broadcast"
        data-notice-surface="broadcast"
        data-notice-dismiss={active.dismiss}
        data-notice-duration={active.durationMs ?? ""}
        data-notice-id={active.id}
        onClick={() => dismiss(true)}
        role="status"
      >
        {queueLabel ? (
          <i className="notice-queue-count" data-testid="notice-queue-count">
            {queueLabel}
          </i>
        ) : null}
        <b>{title}</b>
        <span>{text}</span>
        {showDeltaLine ? (
          <small>
            {deltas
              .map((d) => {
                const who = state.players.find((p) => p.id === d.playerId);
                const sign = d.amount > 0 ? "+" : "-";
                return `${who ? avatarEmojiOf(who.avatar) : ""}${who?.name ?? "?"} ${sign}¥${Math.abs(d.amount).toLocaleString("zh-CN")}`;
              })
              .join(" · ")}
          </small>
        ) : null}
        <button
          type="button"
          className="notice-skip-btn"
          data-testid="broadcast-skip"
          aria-label="跳过这条播报"
          onClick={(event) => {
            event.stopPropagation();
            dismiss(true);
          }}
        >
          ✕
        </button>
        {queuedBroadcasts > 0 ? (
          <button
            type="button"
            className="notice-clear-btn"
            data-testid="broadcast-clear"
            onClick={(event) => {
              event.stopPropagation();
              clearBroadcastQueue();
            }}
          >
            清空
          </button>
        ) : null}
      </div>
    );
  }

  if (!action || !fx) return null;

  return (
    <div
      className={`fx-overlay fx-${fx} ${leaving ? "is-leaving" : ""} ${revealed ? "is-revealed" : "is-shuffling"} ${manual ? "is-manual" : "is-auto"}`}
      data-testid="special-fx-overlay"
      data-fx-kind={fx}
      data-fx-phase={fx === "globalEvent" ? (revealed ? "reveal" : "shuffle") : "show"}
      data-notice-surface="overlay"
      data-notice-dismiss={manual ? "manual" : "auto"}
      data-notice-duration={active.durationMs ?? ""}
      data-notice-id={active.id}
      onClick={() => {
        if (!manual) dismiss(true);
      }}
      role="presentation"
    >
      <div className="fx-flash" />
      {fx === "cardDraw" ? (
        <div className="fx-sparkles" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ ["--i" as string]: i }} />
          ))}
        </div>
      ) : null}

      {fx === "cardDraw" ? (
        <div className="fx-card-stage fx-card-draw-stage" data-testid="fx-card-draw">
          <div className="fx-top-badge fx-badge-gold" data-testid="fx-card-who">
            🎁 {action.actorName} 抽中机会卡！
          </div>
          <div className="fx-flip-card">
            <div className="fx-flip-inner">
              <div className="fx-card-face fx-card-back">🎁 幸运盲盒</div>
              <div className="fx-card-face fx-card-front">
                <div className="fx-card-who">
                  <i className="avatar-badge" style={{ background: tint, borderColor: tint }}>
                    {emoji}
                  </i>
                  <b>
                    {emoji} {action.actorName} 抽中了机会卡
                  </b>
                </div>
                <em>{action.cardIcon ?? "🃏"}</em>
                <strong>
                  {action.cardIcon ?? "🃏"} {action.cardName ?? "机会卡"}
                </strong>
                <p>{action.cardDesc ?? action.fxText ?? action.text}</p>
              </div>
            </div>
          </div>
          {confirmBar}
        </div>
      ) : null}

      {isUse && fx === "cardUse" ? (
        <div className="fx-card-stage fx-card-use-stage" data-testid="fx-card-use">
          <div className="fx-slash" aria-hidden="true" />
          <div className="fx-lightning" aria-hidden="true" />
          <div className="fx-top-badge fx-badge-strike" data-testid="fx-card-use-who">
            ⚔️ {action.actorName} 发动【{action.cardName ?? "机会卡"}】
          </div>
          <div className="fx-use-card">
            <div className="fx-lock-stamp" data-testid="fx-card-use-stamp">
              锁定打击
            </div>
            <em>{action.cardIcon ?? "⚔️"}</em>
            <strong>
              {action.cardIcon ?? "🃏"} {action.cardName ?? "机会卡"}
            </strong>
            <p className="fx-use-target" data-testid="fx-card-use-target">
              {action.fxText ?? action.text}
            </p>
          </div>
          {confirmBar}
        </div>
      ) : null}

      {fx === "stockHype" ? (
        <div className="fx-hype-stage" data-testid="fx-stock-hype">
          <div className="fx-top-badge fx-badge-gold">📈 股市大赚全球喜报</div>
          <b>{action.fxText ?? action.text}</b>
          {confirmBar}
        </div>
      ) : null}

      {fx === "blackmarket" ? (
        <div className="fx-market-stage" data-testid="fx-blackmarket">
          <div className="fx-scanlines" />
          <div className="fx-market-emblem">🕶️</div>
          <b>{action.fxTitle ?? "🕶️ 地下黑市 · 暗影交易开启"}</b>
          <div className="fx-who">
            <i className="avatar-badge" style={{ background: tint, borderColor: tint }}>
              {emoji}
            </i>
            <span>{action.actorName} 踏入黑市</span>
          </div>
          <p>{action.fxText ?? "暗影交易开启，可继续抽卡。"}</p>
          {confirmBar}
        </div>
      ) : null}

      {fx === "jail" ? (
        <div className="fx-jail-stage" data-testid="fx-jail-bars">
          <div className="fx-jail-bars" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} style={{ ["--i" as string]: i }} />
            ))}
          </div>
          <div className="fx-jail-stamp">
            <b>{action.fxTitle ?? "⛓️ 锒铛入狱！"}</b>
            <div className="fx-who">
              <i className="avatar-badge" style={{ background: tint, borderColor: tint }}>
                {emoji}
              </i>
              <span>{action.actorName}</span>
            </div>
            <p>需掷出双数出狱</p>
          </div>
          {confirmBar}
        </div>
      ) : null}

      {fx === "globalEvent" ? (
        <div className="fx-event-stage" data-testid="fx-global-event">
          <div className="fx-caution"><span>⚠️ 全服大事件触发！</span></div>
          {!revealed ? (
            <div className="fx-event-card is-cycling" data-testid="fx-global-shuffle">
              <em>{shuffleCard.icon}</em>
              <strong>{shuffleCard.name}</strong>
              <p>{shuffleCard.impact}</p>
              <small>命运洗牌中…</small>
            </div>
          ) : (
            <div className="fx-event-card is-locked" data-testid="fx-global-revealed">
              <div className="fx-burst" />
              <em>{drawnEvent.icon}</em>
              <strong>{action.eventName ?? drawnEvent.name}</strong>
              <p>{action.fxText ?? drawnEvent.impact}</p>
              {(action.effects ?? []).length ? (
                <ul className="fx-event-effects" data-testid="fx-event-effects">
                  {(action.effects ?? []).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
              <span>
                {action.actorName && action.actorId !== "system" ? `${action.actorName} 踩中⚡大事件` : "全服同步生效"}
              </span>
            </div>
          )}
          <div className="fx-caution"><span>⚠️ 全服大事件触发！</span></div>
          {revealed ? confirmBar : <small className="fx-skip-hint">命运揭晓后请确认</small>}
        </div>
      ) : null}

      {fx === "lotteryDraw" ? (
        <div className="fx-lottery-stage" data-testid="fx-lottery-draw">
          <b>{action.fxTitle ?? `🎟️ 第 ${action.lotteryRound ?? "?"} 轮彩票开奖`}</b>
          <div className="fx-lottery-balls" data-testid="fx-lottery-balls">
            {lotteryNums.map((n, i) => (
              <i key={`${n}-${i}`} style={{ ["--i" as string]: i }}>
                {n}
              </i>
            ))}
          </div>
          <p className="fx-lottery-jackpot">奖池 ¥{(action.jackpot ?? 0).toLocaleString("zh-CN")}</p>
          {lotteryWinners.length ? (
            <ul className="fx-lottery-winners" data-testid="fx-lottery-winners">
              {lotteryWinners.map((w) => (
                <li key={`${w.id}-${w.amount}`}>
                  {w.name} 抱走 ¥{w.amount.toLocaleString("zh-CN")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="fx-lottery-rollover" data-testid="fx-lottery-rollover">
              {action.fxText ?? `无人中奖，奖池滚存至 ¥${(action.jackpot ?? 0).toLocaleString("zh-CN")}`}
            </p>
          )}
          {confirmBar}
        </div>
      ) : null}

      {fx === "commerceEvent" ? (
        <div className="fx-commerce-stage" data-testid="fx-commerce-event">
          <div className="fx-top-badge fx-badge-gold">💼 商业风云</div>
          <strong>{action.fxTitle ?? action.title}</strong>
          <p>{action.fxText ?? action.text}</p>
          {confirmBar}
        </div>
      ) : null}
    </div>
  );
}
