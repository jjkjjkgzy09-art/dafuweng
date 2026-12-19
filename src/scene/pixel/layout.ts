import { isCorner } from "../../../shared/board";
import { PLAYER_COLORS as SHARED_PLAYER_COLORS } from "../../../shared/constants";

export const TILE = 64;
export const GRID = 13;
export const BOARD = TILE * GRID;
export const INTERIOR = TILE * (GRID - 2);
export const PLAYER_COLORS = [...SHARED_PLAYER_COLORS];

export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
  side: number;
  corner: boolean;
}

/** 2D top-down mapping of the existing 48-tile loop. Tile 0 sits at the bottom-right. */
export function tileRect(index: number): TileRect {
  const i = ((index % 48) + 48) % 48;
  let col = 0;
  let row = 0;
  let side = 0;
  if (i <= 12) {
    col = 12 - i;
    row = 12;
    side = 0;
  } else if (i <= 24) {
    col = 0;
    row = 12 - (i - 12);
    side = 1;
  } else if (i <= 36) {
    col = i - 24;
    row = 0;
    side = 2;
  } else {
    col = 12;
    row = i - 36;
    side = 3;
  }
  return {
    x: col * TILE,
    y: row * TILE,
    w: TILE,
    h: TILE,
    side,
    corner: isCorner(i),
  };
}

export function tileCenter(index: number): { x: number; y: number } {
  const r = tileRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function hitTile(wx: number, wy: number): number | null {
  if (wx < 0 || wy < 0 || wx >= BOARD || wy >= BOARD) return null;
  const col = Math.floor(wx / TILE);
  const row = Math.floor(wy / TILE);
  if (col < 0 || row < 0 || col > 12 || row > 12) return null;
  const onRim = col === 0 || row === 0 || col === 12 || row === 12;
  if (!onRim) return null;
  if (row === 12) return 12 - col;
  if (col === 0) return 12 + (12 - row);
  if (row === 0) return 24 + col;
  return 36 + row;
}

export function pawnSlotOffset(slot: number): { x: number; y: number } {
  const ox = ((slot % 3) - 1) * 18;
  const oy = (Math.floor(slot / 3) - 0.5) * 14;
  return { x: ox, y: oy };
}
