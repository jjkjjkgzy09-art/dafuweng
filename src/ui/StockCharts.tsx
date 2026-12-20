import { MARKET_INDEX_BASE } from "../../shared/stocks";

function pathFrom(values: number[], w: number, h: number, pad = 4): { line: string; area: string; last: { x: number; y: number } } {
  const pts = values.length ? values : [MARKET_INDEX_BASE];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const coords = pts.map((v, i) => {
    const x = pad + (pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * (w - pad * 2));
    const y = pad + (1 - (v - min) / span) * (h - pad * 2);
    return { x, y };
  });
  const line = coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${coords[coords.length - 1]!.x.toFixed(1)},${h - pad} L${coords[0]!.x.toFixed(1)},${h - pad} Z`;
  return { line, area, last: coords[coords.length - 1]! };
}

function baselineY(values: number[], baseline: number, h: number, pad = 4): number {
  const pts = values.length ? values : [baseline];
  const min = Math.min(...pts, baseline);
  const max = Math.max(...pts, baseline);
  const span = Math.max(1, max - min);
  return pad + (1 - (baseline - min) / span) * (h - pad * 2);
}

export function MarketIndexChart({ history }: { history: number[] }) {
  const series = history.length ? history : [MARKET_INDEX_BASE];
  const current = series[series.length - 1] ?? MARKET_INDEX_BASE;
  const prev = series[series.length - 2] ?? MARKET_INDEX_BASE;
  const vsPrev = prev ? ((current - prev) / prev) * 100 : 0;
  const vsOpen = ((current - MARKET_INDEX_BASE) / MARKET_INDEX_BASE) * 100;
  const upPrev = vsPrev >= 0;
  const upOpen = vsOpen >= 0;
  const w = 320;
  const h = 92;
  const { line, area, last } = pathFrom(series, w, h);
  const baseY = baselineY(series, MARKET_INDEX_BASE, h);
  return (
    <div className="market-index-card" data-testid="market-index-card">
      <div className="market-index-head">
        <b>大盘综合指数</b>
        <strong className={upOpen ? "up" : "down"}>{current.toFixed(1)}</strong>
      </div>
      <div className="market-index-chgs">
        <span className={upPrev ? "up" : "down"}>
          较上次 {vsPrev > 0 ? "+" : ""}
          {vsPrev.toFixed(1)}%
        </span>
        <span className={upOpen ? "up" : "down"}>
          较开局 {vsOpen > 0 ? "+" : ""}
          {vsOpen.toFixed(1)}%
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="market-index-svg" role="img" aria-label="大盘综合指数走势">
        <defs>
          <linearGradient id="marketFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={upOpen ? "#c44536" : "#2f6e38"} stopOpacity="0.28" />
            <stop offset="100%" stopColor={upOpen ? "#c44536" : "#2f6e38"} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1="4" x2={w - 4} y1={baseY} y2={baseY} stroke="#8d5524" strokeDasharray="4 4" strokeWidth="1" />
        <text x="8" y={Math.max(12, baseY - 4)} fontSize="9" fill="#8d5524">
          1000
        </text>
        <path d={area} fill="url(#marketFill)" />
        <path d={line} fill="none" stroke={upOpen ? "#c44536" : "#2f6e38"} strokeWidth="2.2" />
        <circle cx={last.x} cy={last.y} r="3.4" fill={upOpen ? "#c44536" : "#2f6e38"} />
      </svg>
    </div>
  );
}

export function StockSparkline({ history, up }: { history: number[]; up: boolean }) {
  const series = history.length ? history : [0];
  const w = 88;
  const h = 28;
  const { line, last } = pathFrom(series, w, h, 2);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="stock-sparkline" aria-hidden="true">
      <path d={line} fill="none" stroke={up ? "#c44536" : "#2f6e38"} strokeWidth="1.8" />
      <circle cx={last.x} cy={last.y} r="2.2" fill={up ? "#c44536" : "#2f6e38"} />
    </svg>
  );
}

export function formatYuanPnl(pnl: number): string {
  const sign = pnl > 0 ? "+" : pnl < 0 ? "-" : "";
  return `${sign}¥${Math.abs(Math.round(pnl)).toLocaleString("zh-CN")}`;
}

export function pnlPct(pnl: number, cost: number): number {
  if (!cost) return 0;
  return (pnl / cost) * 100;
}
