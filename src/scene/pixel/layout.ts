import { isCorner, SIDE_TILES } from "../../../shared/board";
import { BOARD_SIZE, PLAYER_COLORS as SHARED_PLAYER_COLORS } from "../../../shared/constants";

export const TILE = 64;
export const GRID = SIDE_TILES + 1;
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

const LAST = SIDE_TILES;

/** 2D top-down mapping of the 60-tile loop. Tile 0 sits at the bottom-right. */
export function tileRect(index: number): TileRect {
  const i = ((index % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  let col = 0;
  let row = 0;
  let side = 0;
  if (i <= LAST) {
    col = LAST - i;
    row = LAST;
    side = 0;
  } else if (i <= LAST * 2) {
    col = 0;
    row = LAST - (i - LAST);
    side = 1;
  } else if (i <= LAST * 3) {
    col = i - LAST * 2;
    row = 0;
    side = 2;
  } else {
    col = LAST;
    row = i - LAST * 3;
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
  if (col < 0 || row < 0 || col > LAST || row > LAST) return null;
  const onRim = col === 0 || row === 0 || col === LAST || row === LAST;
  if (!onRim) return null;
  if (row === LAST) return LAST - col;
  if (col === 0) return LAST + (LAST - row);
  if (row === 0) return LAST * 2 + col;
  return LAST * 3 + row;
}

export function pawnSlotOffset(slot: number): { x: number; y: number } {
  const ox = ((slot % 3) - 1) * 18;
  const oy = (Math.floor(slot / 3) - 0.5) * 14;
  return { x: ox, y: oy };
}
