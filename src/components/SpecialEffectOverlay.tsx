import { useEffect, useMemo, useRef, useState } from "react";
import { avatarEmojiOf, playerColorOf } from "../../shared/constants";
import { GLOBAL_EVENT_CARDS, globalEventById } from "../../shared/events";
import type { ActionEvent, ClientGameView, SpecialFxKind } from "../../shared/types";
import { sfx } from "../audio";

const FX_MS: Record<SpecialFxKind, number> = {
  cardDraw: 2400,
  cardUse: 2600,
  blackmarket: 2400,
  jail: 2500,
  globalEvent: 4400,
  lotteryDraw: 3600,
  stockHype: 2800,
};

function isImmediateFx(action: ActionEvent): boolean {
  return action.fx === "cardUse" || action.cardMode === "use" || action.fx === "lotteryDraw";
}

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

declare global {
  interface Window {
    __previewFx?: (payload: FxPreviewPayload) => void;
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
  sessionStorage.setItem(seenStorageKey(roomCode), JSON.stringify([...seen].slice(-80)));
}

function isFxAction(action: ActionEvent): action is ActionEvent & { fx: SpecialFxKind } {
  return Boolean(action.fx);
}

function previewToAction(payload: FxPreviewPayload, fallbackActor: { id: string; name: string }): ActionEvent {
  return {
    id: `preview_${payload.fx}_${Date.now()}`,
    kind: payload.fx === "cardDraw" || payload.fx === "cardUse" ? "card" : payload.fx === "blackmarket" ? "land" : payload.fx === "lotteryDraw" ? "lottery" : "event",
    actorId: payload.actorId ?? fallbackActor.id,
    actorName: payload.actorName ?? fallbackActor.name,
    targetId: null,
    targetName: null,
    tileId: null,
    tileName: null,
    cardId: payload.cardId ?? (payload.fx === "cardDraw" ? "tax" : null),
    cardName: payload.cardName ?? (payload.fx === "cardDraw" ? "查税卡" : null),
    cardIcon: payload.cardIcon ?? (payload.fx === "cardDraw" ? "🧾" : null),
    cardDesc: payload.cardDesc ?? (payload.fx === "cardDraw" ? "举报对手，强制其上交 25% 现金。" : null),
    amount: 0,
    title: payload.fxTitle ?? payload.eventName ?? "特效预览",
    text: payload.fxText ?? "",
    deltas: [],
    at: Date.now(),
    fx: payload.fx,
    fxTitle: payload.fxTitle ?? null,
    fxText: payload.fxText ?? null,
    eventId: payload.eventId ?? (payload.fx === "globalEvent" ? "boom" : null),
    eventName: payload.eventName ?? (payload.fx === "globalEvent" ? "楼市暴涨" : null),
    winningNumbers: payload.winningNumbers ?? (payload.fx === "lotteryDraw" ? [2, 4, 7, 9] : null),
    jackpot: payload.jackpot ?? (payload.fx === "lotteryDraw" ? 3600 : null),
    lotteryWinners:
      payload.lotteryWinners ??
      (payload.fx === "lotteryDraw" ? [{ id: "preview", name: payload.actorName ?? "暴富小能手", amount: 3600 }] : null),
    lotteryRound: payload.lotteryRound ?? (payload.fx === "lotteryDraw" ? 2 : null),
    cardMode: payload.cardMode ?? (payload.fx === "cardDraw" ? "draw" : payload.fx === "cardUse" ? "use" : null),
    effects: null,
  };
}

export function SpecialEffectOverlay({ state, holdLandingFx = false }: { state: ClientGameView; holdLandingFx?: boolean }) {
  const [queue, setQueue] = useState<ActionEvent[]>([]);
  const [active, setActive] = useState<ActionEvent | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [shuffleIndex, setShuffleIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());
  const roomRef = useRef(state.roomCode);
  const stateRef = useRef(state);
  const dismissTimer = useRef<number | null>(null);
  stateRef.current = state;

  const actor = useMemo(() => {
    if (!active) return null;
    return state.players.find((p) => p.id === active.actorId) ?? null;
  }, [active, state.players]);

  const tint = actor ? actor.color || playerColorOf(actor.seat) : "#e6b86a";
  const emoji = actor ? avatarEmojiOf(actor.avatar) : "🎲";
  const drawnEvent = globalEventById(active?.eventId) ?? GLOBAL_EVENT_CARDS[0]!;
  const shuffleCard = GLOBAL_EVENT_CARDS[shuffleIndex % GLOBAL_EVENT_CARDS.length]!;
  const isUse = active?.fx === "cardUse" || active?.cardMode === "use";
  const lotteryNums = active?.winningNumbers?.length ? active.winningNumbers : [2, 4, 7, 9];
  const lotteryWinners = active?.lotteryWinners ?? [];

  const dismiss = () => {
    if (!active || leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      setActive(null);
      setLeaving(false);
      setRevealed(false);
    }, 180);
  };

  useEffect(() => {
    window.__previewFx = (payload) => {
      const view = stateRef.current;
      const me = view.players.find((p) => p.id === view.youId) ?? view.players[0];
      const action = previewToAction(payload, { id: me?.id ?? "preview", name: me?.name ?? "暴富小能手" });
      setQueue((q) => [...q, action]);
    };
    return () => {
      delete window.__previewFx;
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
      for (const action of feed) seen.add(action.id);
      if (state.lastAction) seen.add(state.lastAction.id);
      saveSeen(room, seen);
      sessionStorage.setItem(bootKey, "1");
      return;
    }
    const fresh: ActionEvent[] = [];
    for (const action of feed) {
      if (seen.has(action.id)) continue;
      if (isFxAction(action) && holdLandingFx && !isImmediateFx(action)) continue;
      seen.add(action.id);
      if (isFxAction(action)) fresh.push(action);
    }
    if (state.lastAction && !seen.has(state.lastAction.id)) {
      if (!(isFxAction(state.lastAction) && holdLandingFx && !isImmediateFx(state.lastAction))) {
        seen.add(state.lastAction.id);
        if (isFxAction(state.lastAction)) fresh.push(state.lastAction);
      }
    }
    saveSeen(room, seen);
    if (fresh.length) setQueue((q) => [...q, ...fresh]);
  }, [state.roomCode, state.actionFeed, state.lastAction, holdLandingFx]);

  useEffect(() => {
    if (active || queue.length === 0) return;
    const next = queue[0]!;
    setQueue((q) => q.slice(1));
    setActive(next);
    setLeaving(false);
    setRevealed(next.fx !== "globalEvent");
    setShuffleIndex(0);
    if (next.fx === "cardDraw") sfx.card();
    if (next.fx === "cardUse") sfx.boom();
    if (next.fx === "stockHype") sfx.jackpot();
    if (next.fx === "blackmarket") sfx.market();
    if (next.fx === "jail") sfx.jail();
    if (next.fx === "globalEvent") sfx.event();
    if (next.fx === "lotteryDraw") sfx.jackpot();
  }, [active, queue]);

  useEffect(() => {
    if (!active) return;
    if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    dismissTimer.current = window.setTimeout(() => dismiss(), FX_MS[active.fx ?? "cardDraw"]);
    return () => {
      if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    };
  }, [active?.id]);

  useEffect(() => {
    if (!active || active.fx !== "globalEvent") return;
    setRevealed(false);
    const started = Date.now();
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
      void started;
    };
  }, [active?.id, active?.fx]);

  if (!active?.fx) return null;

  return (
    <div
      className={`fx-overlay fx-${active.fx} ${leaving ? "is-leaving" : ""} ${revealed ? "is-revealed" : "is-shuffling"}`}
      data-testid="special-fx-overlay"
      data-fx-kind={active.fx}
      data-fx-phase={active.fx === "globalEvent" ? (revealed ? "reveal" : "shuffle") : "show"}
      onClick={dismiss}
      role="presentation"
    >
      <div className="fx-flash" />
      {active.fx === "cardDraw" ? (
        <div className="fx-sparkles" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ ["--i" as string]: i }} />
          ))}
        </div>
      ) : null}

      {active.fx === "cardDraw" ? (
        <div className="fx-card-stage fx-card-draw-stage" data-testid="fx-card-draw">
          <div className="fx-top-badge fx-badge-gold" data-testid="fx-card-who">
            🎁 {active.actorName} 抽中机会卡！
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
                    {emoji} {active.actorName} 抽中了机会卡
                  </b>
                </div>
                <em>{active.cardIcon ?? "🃏"}</em>
                <strong>
                  {active.cardIcon ?? "🃏"} {active.cardName ?? "机会卡"}
                </strong>
                <p>{active.cardDesc ?? active.fxText ?? active.text}</p>
              </div>
            </div>
          </div>
          <small>点任意处跳过</small>
        </div>
      ) : null}

      {isUse && active.fx === "cardUse" ? (
        <div className="fx-card-stage fx-card-use-stage" data-testid="fx-card-use">
          <div className="fx-slash" aria-hidden="true" />
          <div className="fx-lightning" aria-hidden="true" />
          <div className="fx-top-badge fx-badge-strike" data-testid="fx-card-use-who">
            ⚔️ {active.actorName} 发动【{active.cardName ?? "机会卡"}】
          </div>
          <div className="fx-use-card">
            <div className="fx-lock-stamp" data-testid="fx-card-use-stamp">
              锁定打击
            </div>
            <em>{active.cardIcon ?? "⚔️"}</em>
            <strong>
              {active.cardIcon ?? "🃏"} {active.cardName ?? "机会卡"}
            </strong>
            <p className="fx-use-target" data-testid="fx-card-use-target">
              {active.fxText ?? active.text}
            </p>
          </div>
          <small>点任意处跳过</small>
        </div>
      ) : null}

      {active.fx === "stockHype" ? (
        <div className="fx-hype-stage" data-testid="fx-stock-hype">
          <div className="fx-top-badge fx-badge-gold">📈 股市大赚全球喜报</div>
          <b>{active.fxText ?? active.text}</b>
          <small>点任意处跳过</small>
        </div>
      ) : null}

      {active.fx === "blackmarket" ? (
        <div className="fx-market-stage" data-testid="fx-blackmarket">
          <div className="fx-scanlines" />
          <div className="fx-market-emblem">🕶️</div>
          <b>{active.fxTitle ?? "🕶️ 地下黑市 · 暗影交易开启"}</b>
          <div className="fx-who">
            <i className="avatar-badge" style={{ background: tint, borderColor: tint }}>
              {emoji}
            </i>
            <span>{active.actorName} 踏入黑市</span>
          </div>
          <p>{active.fxText ?? "暗影交易开启，可继续抽卡。"}</p>
          <small>点任意处跳过</small>
        </div>
      ) : null}

      {active.fx === "jail" ? (
        <div className="fx-jail-stage" data-testid="fx-jail-bars">
          <div className="fx-jail-bars" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} style={{ ["--i" as string]: i }} />
            ))}
          </div>
          <div className="fx-jail-stamp">
            <b>{active.fxTitle ?? "⛓️ 锒铛入狱！"}</b>
            <div className="fx-who">
              <i className="avatar-badge" style={{ background: tint, borderColor: tint }}>
                {emoji}
              </i>
              <span>{active.actorName}</span>
            </div>
            <p>需掷出双数出狱</p>
          </div>
          <small>点任意处跳过</small>
        </div>
      ) : null}

      {active.fx === "globalEvent" ? (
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
              <strong>{active.eventName ?? drawnEvent.name}</strong>
              <p>{active.fxText ?? drawnEvent.impact}</p>
              {(active.effects ?? []).length ? (
                <ul className="fx-event-effects" data-testid="fx-event-effects">
                  {(active.effects ?? []).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
              <span>
                {active.actorName && active.actorId !== "system" ? `${active.actorName} 踩中⚡大事件` : "全服同步生效"}
              </span>
            </div>
          )}
          <div className="fx-caution"><span>⚠️ 全服大事件触发！</span></div>
          <small className="fx-skip-hint">点任意处跳过</small>
        </div>
      ) : null}

      {active.fx === "lotteryDraw" ? (
        <div className="fx-lottery-stage" data-testid="fx-lottery-draw">
          <b>{active.fxTitle ?? `🎟️ 第 ${active.lotteryRound ?? "?"} 轮彩票开奖`}</b>
          <div className="fx-lottery-balls" data-testid="fx-lottery-balls">
            {lotteryNums.map((n, i) => (
              <i key={`${n}-${i}`} style={{ ["--i" as string]: i }}>
                {n}
              </i>
            ))}
          </div>
          <p className="fx-lottery-jackpot">奖池 ¥{(active.jackpot ?? 0).toLocaleString("zh-CN")}</p>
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
              {active.fxText ?? `无人中奖，奖池滚存至 ¥${(active.jackpot ?? 0).toLocaleString("zh-CN")}`}
            </p>
          )}
          <small>点任意处跳过</small>
        </div>
      ) : null}
    </div>
  );
}
