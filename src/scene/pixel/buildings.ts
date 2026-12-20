import type { PropertyKind, SignatureVisual } from "../../../shared/types";
import { getBuildingImage, getFlagImage, getPropertyBadge } from "./assets";
import { makeCanvas, px, shadeRect } from "./pixels";

const OUT = "#3b2414";

function windows(ctx: CanvasRenderingContext2D, x: number, y: number, cols: number, rows: number, color = "#7ec8e8") {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      px(ctx, x + c * 5, y + r * 5, 3, 3, OUT);
      px(ctx, x + c * 5 + 1, y + r * 5 + 1, 1, 1, color);
    }
  }
}

function roof(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color: string, dark: string) {
  px(ctx, x, y + 3, w, 3, OUT);
  px(ctx, x + 1, y + 4, w - 2, 2, color);
  px(ctx, x + 2, y + 2, w - 4, 2, color);
  px(ctx, x + 4, y, w - 8, 2, color);
  px(ctx, x + 1, y + 5, w - 2, 1, dark);
}

export function makeBuildingSprite(
  kind: PropertyKind,
  level: number,
  ownerColor: string,
  visual?: SignatureVisual,
): HTMLCanvasElement {
  const lv = Math.max(1, Math.min(4, level));
  const { canvas, ctx } = makeCanvas(32, 32);
  const h = 10 + lv * 3;

  if (kind === "residential") {
    shadeRect(ctx, 6, 30 - h, 20, h, "#f3e0b8", "#fff4d6", "#d2b48a");
    roof(ctx, 4, 26 - h, 24, "#d4a017", "#a67c12");
    windows(ctx, 10, 32 - h, 3, Math.min(3, lv));
    px(ctx, 14, 26, 4, 6, "#8a5a32");
    if (lv >= 3) {
      px(ctx, 4, 28 - h, 3, 8, "#f3e0b8");
      px(ctx, 25, 28 - h, 3, 8, "#f3e0b8");
    }
    if (lv >= 4) {
      px(ctx, 14, 22 - h, 4, 4, "#f6d36a");
      px(ctx, 15, 21 - h, 2, 2, "#fff4d6");
    }
  } else if (kind === "resort") {
    shadeRect(ctx, 6, 30 - h, 20, h, "#cfe8f7", "#e8f6ff", "#8eb8d4");
    roof(ctx, 4, 26 - h, 24, "#3d8ec4", "#2a6a96");
    windows(ctx, 10, 32 - h, 3, Math.min(3, lv));
    px(ctx, 8, 28, 16, 3, "#4aa3d8");
    px(ctx, 9, 29, 14, 1, "#7ec8e8");
    if (lv >= 3) px(ctx, 14, 24 - h, 4, 3, "#f6d36a");
    if (lv >= 4) {
      px(ctx, 3, 26, 4, 5, "#5aaa45");
      px(ctx, 25, 26, 4, 5, "#5aaa45");
    }
  } else if (kind === "nightmarket") {
    shadeRect(ctx, 6, 22, 20, 10, "#f3e0b8", "#fff4d6", "#d2b48a");
    px(ctx, 4, 18, 24, 4, OUT);
    px(ctx, 5, 19, 22, 2, "#e23b3b");
    px(ctx, 8, 20, 3, 2, "#fff4d6");
    px(ctx, 14, 20, 3, 2, "#fff4d6");
    px(ctx, 20, 20, 3, 2, "#fff4d6");
    if (lv >= 2) {
      px(ctx, 14, 8, 4, 12, OUT);
      px(ctx, 15, 9, 2, 10, "#8a5a32");
      px(ctx, 8, 6, 16, 4, "#f0c14a");
    }
    if (lv >= 3) {
      px(ctx, 6, 10, 4, 4, "#e85d8a");
      px(ctx, 22, 10, 4, 4, "#7ec8e8");
    }
    if (lv >= 4) {
      px(ctx, 13, 3, 6, 4, "#f6d36a");
      px(ctx, 4, 14, 3, 5, "#e23b3b");
      px(ctx, 25, 14, 3, 5, "#e23b3b");
    }
  } else {
    drawSignature(ctx, visual ?? "tea", lv, h);
  }

  px(ctx, 2, 30, 28, 2, ownerColor);
  px(ctx, 2, 30, 28, 1, OUT);
  for (let i = 0; i < lv; i++) {
    px(ctx, 3 + i * 4, 1, 3, 3, "#f6d36a");
    px(ctx, 4 + i * 4, 2, 1, 1, "#fff4d6");
  }
  return canvas;
}

function drawSignature(ctx: CanvasRenderingContext2D, visual: SignatureVisual, lv: number, h: number) {
  const warm = "#f3e0b8";
  shadeRect(ctx, 6, 30 - h, 20, h, warm, "#fff4d6", "#d2b48a");
  if (visual === "duck" || visual === "garden" || visual === "inn" || visual === "homestay") {
    roof(ctx, 4, 26 - h, 24, "#c44536", "#8a2a22");
  } else if (visual === "finance" || visual === "tech" || visual === "mall" || visual === "dutyfree") {
    px(ctx, 4, 28 - h, 24, 4, OUT);
    px(ctx, 5, 29 - h, 22, 2, "#3d8ec4");
  } else if (visual === "hotpot" || visual === "bbq" || visual === "seafood" || visual === "noodles") {
    roof(ctx, 4, 26 - h, 24, "#e07a2f", "#a85418");
  } else if (visual === "tea" || visual === "dimsum" || visual === "baozi" || visual === "shaobing") {
    roof(ctx, 4, 26 - h, 24, "#3d8c3a", "#2a6428");
  } else if (visual === "lantern" || visual === "nightfood" || visual === "bazaar") {
    px(ctx, 4, 26 - h, 24, 4, OUT);
    px(ctx, 5, 27 - h, 22, 2, "#e23b3b");
  } else if (visual === "ice" || visual === "hotspring") {
    roof(ctx, 4, 26 - h, 24, "#d8eef8", "#8eb8d4");
  } else if (visual === "casino" || visual === "beer") {
    roof(ctx, 4, 26 - h, 24, "#d4a017", "#a67c12");
  } else if (visual === "flowers") {
    roof(ctx, 4, 26 - h, 24, "#e89ab0", "#c46a82");
  } else if (visual === "boat") {
    px(ctx, 3, 24, 26, 6, OUT);
    px(ctx, 4, 25, 24, 4, "#8a5a32");
    px(ctx, 6, 22, 20, 3, "#c44536");
  } else {
    roof(ctx, 4, 26 - h, 24, "#c44536", "#8a2a22");
  }
  windows(ctx, 10, 32 - h, 3, Math.min(3, lv), visual === "ice" ? "#e8f6ff" : "#7ec8e8");
  px(ctx, 14, 26, 4, 6, "#8a5a32");
  if (lv >= 2) px(ctx, 24, 22 - h, 3, 6, "#e23b3b");
  if (lv >= 3) px(ctx, 5, 22 - h, 3, 6, "#e23b3b");
  if (lv >= 4) {
    px(ctx, 14, 21 - h, 4, 4, "#f6d36a");
    px(ctx, 8, 18 - h, 3, 3, "#e23b3b");
    px(ctx, 21, 18 - h, 3, 3, "#e23b3b");
  }
}

const cache = new Map<string, HTMLCanvasElement>();

export function getBuildingSprite(
  kind: PropertyKind,
  level: number,
  ownerColor: string,
  visual?: SignatureVisual,
): HTMLCanvasElement | HTMLImageElement {
  const png = getBuildingImage(level, kind);
  if (png) return png;
  const key = `${kind}-${level}-${ownerColor}-${visual ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sprite = makeBuildingSprite(kind, level, ownerColor, visual);
  cache.set(key, sprite);
  return sprite;
}

export function getOwnedPlotSprite(): HTMLCanvasElement | HTMLImageElement {
  const png = getBuildingImage(0);
  if (png) return png;
  const { canvas, ctx } = makeCanvas(32, 24);
  px(ctx, 2, 16, 28, 6, "#c9b48a");
  px(ctx, 4, 10, 24, 8, "#7dce6a");
  px(ctx, 14, 4, 2, 12, OUT);
  px(ctx, 16, 4, 8, 5, "#e85d4c");
  return canvas;
}

export function getTypeBadgeSprite(kind: PropertyKind | null | undefined): HTMLImageElement | null {
  return getPropertyBadge(kind);
}

const flagCache = new Map<string, HTMLCanvasElement>();

function parseHex(color: string): { r: number; g: number; b: number } {
  const raw = color.replace("#", "");
  const n = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  return {
    r: Number.parseInt(n.slice(0, 2), 16) || 0,
    g: Number.parseInt(n.slice(2, 4), 16) || 0,
    b: Number.parseInt(n.slice(4, 6), 16) || 0,
  };
}

function tintFlagCloth(src: HTMLImageElement, ownerColor: string): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const tint = parseHex(ownerColor);
  for (let i = 0; i < data.data.length; i += 4) {
    const a = data.data[i + 3]!;
    if (a < 16) continue;
    const r = data.data[i]!;
    const g = data.data[i + 1]!;
    const b = data.data[i + 2]!;
    const y = Math.floor(i / 4 / canvas.width);
    const pink = r > 150 && b > 90 && g < 190 && r > g + 20;
    if (!pink || y > canvas.height * 0.62) continue;
    const lum = (0.3 * r + 0.59 * g + 0.11 * b) / 210;
    data.data[i] = Math.max(0, Math.min(255, Math.round(tint.r * lum)));
    data.data[i + 1] = Math.max(0, Math.min(255, Math.round(tint.g * lum)));
    data.data[i + 2] = Math.max(0, Math.min(255, Math.round(tint.b * lum)));
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

export function makeFlagSprite(level: number, ownerColor: string): HTMLCanvasElement {
  const key = `${level}-${ownerColor}-png`;
  const hit = flagCache.get(key);
  if (hit) return hit;
  const png = getFlagImage();
  if (png) {
    const tinted = tintFlagCloth(png, ownerColor);
    flagCache.set(key, tinted);
    return tinted;
  }
  const { canvas, ctx } = makeCanvas(16, 20);
  px(ctx, 3, 2, 2, 16, OUT);
  px(ctx, 4, 3, 1, 14, "#8a5a32");
  px(ctx, 5, 3, 8, 6, OUT);
  px(ctx, 6, 4, 6, 4, ownerColor);
  if (level > 0) px(ctx, 7, 5, 2, 2, "#f6d36a");
  flagCache.set(key, canvas);
  return canvas;
}
