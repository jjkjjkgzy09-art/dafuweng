import type { TileDef, TileKind } from "../../../shared/types";
import { hash2, px } from "./pixels";

export const CREAM = "#f6ead0";
export const CREAM_LT = "#fff6e4";
export const CREAM_DK = "#e2cc9e";
export const STONE_SPECK = "#d8c49a";
export const TILE_OUT = "#6b3e26";
export const TILE_OUT_DK = "#4a2a16";
export const WOOD = "#8a4e24";
export const WOOD_DK = "#5a3018";
export const WOOD_LT = "#d4b07a";
export const WOOD_MID = "#a86a34";

const SPECIAL_FILL: Partial<Record<TileKind, string>> = {
  start: "#f8dce2",
  jail: "#e4dfd4",
  rest: "#dcefe6",
  hospital: "#f6ddd8",
  stock: "#f6e0d6",
  sports: "#d8f3dc",
  chance: "#f8efc8",
  swan: "#eadcc4",
  market: "#e6d8c6",
  tax: "#f4d6ce",
  lottery: "#f8ebbe",
  commerce: "#f6e4c4",
  rail: "#eadff4",
};

export function stoneFillOf(def: TileDef, selected: boolean): string {
  if (selected) return "#f3d7a0";
  return SPECIAL_FILL[def.kind] ?? CREAM;
}

export function drawPixelShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = "rgba(48, 28, 14, 0.28)";
  ctx.fillRect((x + 2) | 0, (y + 2) | 0, w | 0, h | 0);
}

export function drawChamferRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline: string,
) {
  px(ctx, x + 1, y, w - 2, h, outline);
  px(ctx, x, y + 1, w, h - 2, outline);
  px(ctx, x + 2, y + 1, w - 4, h - 2, fill);
  px(ctx, x + 1, y + 2, w - 2, h - 4, fill);
}

export function drawStoneTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  for (let i = 0; i < 7; i++) {
    const n = hash2(seed, i, 17);
    const sx = x + 4 + Math.floor(n * (w - 10));
    const sy = y + 5 + Math.floor(hash2(i, seed, 19) * (h - 12));
    px(ctx, sx, sy, 2, 1, n > 0.5 ? CREAM_LT : STONE_SPECK);
  }
}

export function drawCreamTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  selected: boolean,
  seed: number,
) {
  drawPixelShadow(ctx, x, y, w, h);
  const outline = selected ? "#c9842a" : TILE_OUT;
  drawChamferRect(ctx, x, y, w, h, fill, outline);
  px(ctx, x + 2, y + 2, w - 4, 1, CREAM_LT);
  px(ctx, x + 2, y + 2, 1, h - 4, CREAM_LT);
  px(ctx, x + 2, y + h - 3, w - 4, 1, CREAM_DK);
  px(ctx, x + w - 3, y + 2, 1, h - 4, CREAM_DK);
  drawStoneTexture(ctx, x, y, w, h, seed);
  if (selected) {
    px(ctx, x + 1, y + 1, w - 2, 1, "#f6d36a");
    px(ctx, x + 1, y + h - 2, w - 2, 1, "#c9842a");
  }
}

export function drawRegionBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  side: number,
  color: string,
) {
  if (side === 0) {
    px(ctx, x + 4, y + 3, w - 8, 6, TILE_OUT_DK);
    px(ctx, x + 5, y + 4, w - 10, 4, color);
    px(ctx, x + 5, y + 4, w - 10, 1, CREAM_LT);
  } else if (side === 2) {
    px(ctx, x + 4, y + h - 9, w - 8, 6, TILE_OUT_DK);
    px(ctx, x + 5, y + h - 8, w - 10, 4, color);
    px(ctx, x + 5, y + h - 8, w - 10, 1, CREAM_LT);
  } else if (side === 1) {
    px(ctx, x + w - 9, y + 4, 6, h - 8, TILE_OUT_DK);
    px(ctx, x + w - 8, y + 5, 4, h - 10, color);
    px(ctx, x + w - 8, y + 5, 1, h - 10, CREAM_LT);
  } else {
    px(ctx, x + 3, y + 4, 6, h - 8, TILE_OUT_DK);
    px(ctx, x + 4, y + 5, 4, h - 10, color);
    px(ctx, x + 4, y + 5, 1, h - 10, CREAM_LT);
  }
}

export function drawOwnerWash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
  ctx.globalAlpha = 1;
  px(ctx, x + 2, y + 2, w - 4, 3, color);
  px(ctx, x + 2, y + h - 5, w - 4, 3, color);
  px(ctx, x + 2, y + 2, 3, h - 4, color);
  px(ctx, x + w - 5, y + 2, 3, h - 4, color);
}

export function drawMortgageHatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 3, y + 3, w - 6, h - 6);
  ctx.clip();
  ctx.strokeStyle = "rgba(59, 36, 20, 0.45)";
  ctx.lineWidth = 2;
  for (let i = -h; i < w + h; i += 7) {
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i + h, y + h);
    ctx.stroke();
  }
  ctx.restore();
  px(ctx, x + 10, y + h / 2 - 6, w - 20, 12, "#6b241c");
  px(ctx, x + 11, y + h / 2 - 5, w - 22, 10, "#c44536");
}

export function drawBoardWoodFrame(ctx: CanvasRenderingContext2D, board: number) {
  px(ctx, -18, -18, board + 36, board + 36, "#3b2414");
  px(ctx, -14, -14, board + 28, board + 28, WOOD_DK);
  px(ctx, -10, -10, board + 20, board + 20, WOOD);
  px(ctx, -6, -6, board + 12, board + 12, WOOD_MID);
  px(ctx, -3, -3, board + 6, board + 6, WOOD_LT);
  px(ctx, 0, 0, board, board, "#6a8a4c");

  px(ctx, -14, -14, board + 28, 3, WOOD_LT);
  px(ctx, -14, -14, 3, board + 28, WOOD_LT);
  px(ctx, -14, board + 11, board + 28, 3, "#4a2814");
  px(ctx, board + 11, -14, 3, board + 28, "#4a2814");

  for (let i = -8; i < board + 8; i += 18) {
    px(ctx, i, -12, 8, 2, WOOD_LT);
    px(ctx, i, board + 9, 8, 2, WOOD_MID);
    px(ctx, -12, i, 2, 8, WOOD_LT);
    px(ctx, board + 9, i, 2, 8, WOOD_MID);
  }

  const corners: [number, number][] = [
    [-16, -16],
    [board + 4, -16],
    [-16, board + 4],
    [board + 4, board + 4],
  ];
  for (const [cx, cy] of corners) {
    px(ctx, cx, cy, 12, 12, "#3b2414");
    px(ctx, cx + 2, cy + 2, 8, 8, WOOD);
    px(ctx, cx + 3, cy + 3, 3, 2, WOOD_LT);
  }
}
