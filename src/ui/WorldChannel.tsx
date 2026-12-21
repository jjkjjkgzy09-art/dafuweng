import { useEffect, useMemo, useState } from "react";
import { formatWorldChannelLine, shouldQueueNotice } from "../../shared/notifications";
import type { ActionEvent, BannerState, ClientGameView } from "../../shared/types";
import { CashText } from "./CashText";

export const WORLD_CHANNEL_PREVIEW_EVENT = "dafuweng-world-preview";

export interface WorldChannelPreviewDetail {
  id?: string;
  title: string;
  text: string;
}

interface WorldLine {
  id: string;
  text: string;
}

declare global {
  interface Window {
    __previewBroadcast?: (payload: WorldChannelPreviewDetail) => void;
  }
}

function lineFromAction(action: ActionEvent, players: ClientGameView["players"]): WorldLine {
  const cardBit = action.cardName ? `${action.cardIcon ?? ""} ${action.cardName}`.trim() : "";
  const text = formatWorldChannelLine(action, players);
  if (cardBit && text && !text.includes(action.cardName ?? "")) {
    return { id: action.id, text: `${text} · ${cardBit}` };
  }
  return { id: action.id, text: text || cardBit };
}

function lineFromBanner(banner: BannerState): WorldLine {
  const title = String(banner.title ?? "").trim();
  const text = String(banner.text ?? "").trim();
  const line = title && text && !text.includes(title) ? `${title} · ${text}` : text || title;
  return { id: banner.id, text: line };
}

export function previewWorldChannel(detail: WorldChannelPreviewDetail) {
  window.dispatchEvent(new CustomEvent(WORLD_CHANNEL_PREVIEW_EVENT, { detail }));
}

export function WorldChannel({
  state,
  onOpenHistory,
}: {
  state: ClientGameView;
  onOpenHistory: () => void;
}) {
  const [previews, setPreviews] = useState<WorldLine[]>([]);

  useEffect(() => {
    const pushPreview = (payload: WorldChannelPreviewDetail) => {
      const title = String(payload.title ?? "").trim();
      const text = String(payload.text ?? "").trim();
      const line = title && text && !text.includes(title) ? `${title} · ${text}` : text || title;
      const id = payload.id ?? `preview_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setPreviews((cur) => [...cur.filter((item) => item.id !== id), { id, text: line }].slice(-6));
    };
    const onPreview = (event: Event) => {
      pushPreview((event as CustomEvent<WorldChannelPreviewDetail>).detail ?? { title: "", text: "" });
    };
    window.__previewBroadcast = (payload) => pushPreview(payload);
    window.addEventListener(WORLD_CHANNEL_PREVIEW_EVENT, onPreview);
    return () => {
      window.removeEventListener(WORLD_CHANNEL_PREVIEW_EVENT, onPreview);
      delete window.__previewBroadcast;
    };
  }, []);

  const lines = useMemo(() => {
    const feed = (state.actionFeed ?? []).filter((action) => shouldQueueNotice(action)).map((action) => lineFromAction(action, state.players));
    const seen = new Set(feed.map((item) => item.id));
    if (state.lastAction && shouldQueueNotice(state.lastAction) && !seen.has(state.lastAction.id)) {
      feed.push(lineFromAction(state.lastAction, state.players));
      seen.add(state.lastAction.id);
    }
    if (state.banner && !seen.has(state.banner.id)) {
      const banner = lineFromBanner(state.banner);
      // The server can send the same announcement as a banner and an action.
      if (feed.at(-1)?.text !== banner.text) feed.push(banner);
    }
    for (const preview of previews) {
      if (!seen.has(preview.id)) feed.push(preview);
    }
    return feed.filter((item) => item.text).slice(-3);
  }, [state.actionFeed, state.lastAction, state.banner, state.players, previews]);

  return (
    <button
      type="button"
      className="world-channel"
      data-testid="world-channel"
      aria-label="世界频道，点此打开操作历史"
      onClick={onOpenHistory}
    >
      <span className="world-channel-heading"><span className="world-channel-tag">实时播报</span><span className="world-channel-history">历史 ›</span></span>
      <span className="world-channel-lines">
        {lines.length === 0 ? (
          <span className="world-channel-line is-empty" data-testid="world-channel-line">
            世界频道 · 点此查看操作历史
          </span>
        ) : (
          lines.map((line, index) => {
            const rank = lines.length - index;
            return (
              <span
                key={line.id}
                className={`world-channel-line rank-${rank}`}
                data-testid="world-channel-line"
                data-world-rank={rank}
              >
                <CashText text={line.text} />
              </span>
            );
          })
        )}
      </span>
    </button>
  );
}
