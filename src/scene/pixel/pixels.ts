export const PIXEL_FONT =
  '"WenQuanYi Micro Hei","Noto Sans SC","Noto Color Emoji","PingFang SC","Microsoft YaHei","Droid Sans Fallback",sans-serif';

export function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(w));
  canvas.height = Math.max(1, Math.floor(h));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

export function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x | 0, y | 0, w | 0, h | 0);
}

export function hash2(x: number, y: number, seed = 1): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rasterize a character-grid sprite. `.` and ` ` are transparent. */
export function rasterSprite(
  rows: string[],
  palette: Record<string, string>,
  scale = 1,
): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(0, ...rows.map((r) => r.length));
  const { canvas, ctx } = makeCanvas(w * scale, h * scale);
  for (let y = 0; y < h; y++) {
    const row = (rows[y] ?? "").padEnd(w, ".");
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? ".";
      if (ch === "." || ch === " ") continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas;
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: CanvasImageSource & { width: number; height: number },
  x: number,
  y: number,
  scale = 1,
) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(x), Math.round(y), sprite.width * scale, sprite.height * scale);
}

export function drawSpriteFit(
  ctx: CanvasRenderingContext2D,
  sprite: CanvasImageSource & { width: number; height: number },
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function outlineRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline: string,
) {
  px(ctx, x, y, w, h, outline);
  px(ctx, x + 1, y + 1, w - 2, h - 2, fill);
}

export function shadeRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  light: string,
  dark: string,
  outline = "#3b2414",
) {
  px(ctx, x, y, w, h, outline);
  px(ctx, x + 1, y + 1, w - 2, h - 2, fill);
  px(ctx, x + 1, y + 1, w - 2, 1, light);
  px(ctx, x + 1, y + 1, 1, h - 2, light);
  px(ctx, x + 1, y + h - 2, w - 2, 1, dark);
  px(ctx, x + w - 2, y + 1, 1, h - 2, dark);
}

export async function ensurePixelFont() {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`800 16px ${PIXEL_FONT}`),
      document.fonts.load(`700 12px ${PIXEL_FONT}`),
      document.fonts.load(`800 12px "Noto Color Emoji"`),
      document.fonts.ready,
    ]);
  } catch {
    // System fallback still paints Chinese on most phones.
  }
}

export function drawCrispText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: { size?: number; color?: string; align?: CanvasTextAlign; weight?: string; maxWidth?: number; stroke?: string; strokeWidth?: number } = {},
) {
  const size = opts.size ?? 11;
  ctx.font = `${opts.weight ?? "800"} ${size}px ${PIXEL_FONT}`;
  ctx.textAlign = opts.align ?? "center";
  ctx.textBaseline = "middle";
  if (opts.stroke) {
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.lineWidth = opts.strokeWidth ?? 3;
    ctx.strokeStyle = opts.stroke;
    if (opts.maxWidth) ctx.strokeText(text, x, y, opts.maxWidth);
    else ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = opts.color ?? "#3b2414";
  if (opts.maxWidth) ctx.fillText(text, x, y, opts.maxWidth);
  else ctx.fillText(text, x, y);
}
