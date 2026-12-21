import { isCorner, SIDE_TILES } from "../../../shared/board";
import { BOARD_SIZE, PLAYER_COLORS as SHARED_PLAYER_COLORS } from "../../../shared/constants";

// Fixed-size rectangular plots and a single clockwise circuit. The second
// phase extends the circuit by five rows; neither plot size nor fit scale changes.
export const TILE = 88;
export const TILE_WIDTH = 108;
export const COLS = 7;
export const STEP_X = 116;
export const STEP_Y = 96;
export const MAX_ROWS = (BOARD_SIZE - 2 * COLS + 4) / 2;
export const WORLD_WIDTH = COLS * STEP_X;
export const WORLD_HEIGHT = MAX_ROWS * STEP_Y;
export const GRID = SIDE_TILES + 1;
export const BOARD = 64 * GRID;
export const INTERIOR = 64 * (GRID - 2);
export const PLAYER_COLORS = [...SHARED_PLAYER_COLORS];

export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
  side: number;
  corner: boolean;
}

function circuit(rows: number) {
  const top = (WORLD_HEIGHT - rows * STEP_Y) / 2;
  const result: { x: number; y: number }[] = [];
  const add = (col: number, row: number) => result.push({
    x: col * STEP_X + STEP_X / 2,
    y: top + row * STEP_Y + STEP_Y / 2,
  });
  for (let col = COLS - 1; col >= 0; col--) add(col, rows - 1);
  for (let row = rows - 2; row >= 0; row--) add(0, row);
  for (let col = 1; col < COLS; col++) add(col, 0);
  for (let row = 1; row < rows - 1; row++) add(COLS - 1, row);
  return result;
}
export const ROUTE = circuit(MAX_ROWS);

export function createTourLayout(ids: readonly number[] = Array.from({ length: BOARD_SIZE }, (_, i) => i)) {
  const rows = (ids.length - 2 * COLS + 4) / 2;
  if (ids[0] !== 0 || !Number.isInteger(rows) || rows < 2 || rows > MAX_ROWS ||
      new Set(ids).size !== ids.length || ids.some(id => !Number.isInteger(id) || id < 0 || id >= BOARD_SIZE)) {
    throw new Error("Invalid active board sequence");
  }
  const centers = new Map<number, { x: number; y: number }>();
  const route = circuit(rows);
  ids.forEach((id, n) => centers.set(id, route[n]!));
  const tileCenter = (id: number) => centers.get(id) ?? centers.get(0)!;
  const tileRect = (id: number): TileRect => {
    const c = tileCenter(id);
    return { x: c.x - TILE_WIDTH / 2, y: c.y - TILE / 2, w: TILE_WIDTH, h: TILE, side: 0, corner: isCorner(id) };
  };
  const hitTile = (wx: number, wy: number) => {
    let hit: number | null = null, distance = Infinity;
    for (const [i, c] of centers) {
      const dx = Math.abs(wx-c.x), dy = Math.abs(wy-c.y);
      if (dx > STEP_X / 2 || dy > STEP_Y / 2) continue;
      const d = dx*dx + dy*dy;
      if (d < distance) { hit = i; distance = d; }
    }
    return hit;
  };
  const top = (WORLD_HEIGHT - rows * STEP_Y) / 2;
  const inner = { x: STEP_X + 8, y: top + STEP_Y + 8, w: WORLD_WIDTH - 2 * STEP_X - 16, h: (rows - 2) * STEP_Y - 16 };
  return { ids, rows, inner, tileCenter, tileRect, hitTile, has: (id: number) => centers.has(id) };
}

export type TourLayout = ReturnType<typeof createTourLayout>;
export const fullTour = createTourLayout();
export const {tileCenter, tileRect, hitTile} = fullTour;

export function pawnSlotOffset(slot: number): { x: number; y: number } {
  return { x: ((slot % 3) - 1) * 18, y: (Math.floor(slot / 3) - 0.5) * 14 };
}
