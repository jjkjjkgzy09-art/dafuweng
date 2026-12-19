import * as THREE from "three";

export const LABEL_FONT =
  '"WenQuanYi Micro Hei","Noto Sans SC","PingFang SC","Microsoft YaHei","Droid Sans Fallback",sans-serif';

export async function ensureLabelFont() {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`800 72px ${LABEL_FONT}`),
      document.fonts.load(`700 48px ${LABEL_FONT}`),
      document.fonts.ready,
    ]);
  } catch {
    // System fallback still paints Chinese on most phones.
  }
}

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  return { canvas, ctx };
}

function finish(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const chars = [...text];
  const lines: string[] = [];
  let line = "";
  for (const ch of chars) {
    const next = line + ch;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

export function makeTileTexture(opts: {
  title: string;
  price?: number;
  badge?: string;
  selected?: boolean;
  tint?: string;
  ownerColor?: string;
}) {
  const size = 1024;
  const { canvas, ctx } = makeCanvas(size, size);
  const tint = opts.tint ?? "#ff8fab";

  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = opts.selected ? "#fff3bf" : "#fffdf8";
  roundRect(ctx, 36, 36, 952, 952, 78);
  ctx.fill();

  ctx.lineWidth = 36;
  ctx.strokeStyle = opts.selected ? "#f59f00" : tint;
  ctx.stroke();

  if (opts.ownerColor) {
    ctx.fillStyle = opts.ownerColor;
    roundRect(ctx, 70, 70, 884, 54, 24);
    ctx.fill();
  }

  const titleSize = opts.title.length <= 2 ? 248 : opts.title.length <= 3 ? 196 : 148;
  ctx.fillStyle = "#1f141c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${titleSize}px ${LABEL_FONT}`;
  const lines = wrapText(ctx, opts.title, 860);
  const titleY = lines.length > 1 ? 300 : 340;
  lines.forEach((line, i) => {
    ctx.lineWidth = 10;
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.strokeText(line, 512, titleY + i * (titleSize + 8));
    ctx.fillText(line, 512, titleY + i * (titleSize + 8));
  });

  if (opts.price) {
    ctx.font = `800 108px ${LABEL_FONT}`;
    ctx.fillStyle = "#c2255c";
    ctx.fillText(`${opts.price}元`, 512, lines.length > 1 ? 620 : 560);
  }

  if (opts.badge) {
    ctx.font = `700 68px ${LABEL_FONT}`;
    ctx.fillStyle = "#9c36b5";
    const badge = opts.badge.length > 8 ? `${opts.badge.slice(0, 8)}…` : opts.badge;
    ctx.fillText(badge, 512, 760);
  }

  return finish(canvas);
}

export function makeNameTexture(name: string, color: string) {
  const { canvas, ctx } = makeCanvas(768, 220);
  ctx.clearRect(0, 0, 768, 220);
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  roundRect(ctx, 18, 36, 732, 148, 74);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.fillStyle = "#2b1d28";
  ctx.font = `800 72px ${LABEL_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = name.length > 8 ? `${name.slice(0, 8)}…` : name;
  ctx.fillText(label, 384, 112);
  return finish(canvas);
}

export function makeDieTexture(value: number) {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#fff5f5";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#c2255c";
  ctx.font = `800 150px ${LABEL_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(value), 128, 136);
  return finish(canvas);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Keep every tile name upright for the default overview camera. */
export function tileLabelYaw(_side: number) {
  return 0;
}
