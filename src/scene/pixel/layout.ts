import { isCorner, SIDE_TILES } from "../../../shared/board";
import { BOARD_SIZE, PLAYER_COLORS as SHARED_PLAYER_COLORS } from "../../../shared/constants";

export const TILE = 80;
export const GRID = SIDE_TILES + 1;
// Retain legacy constants for the unused courtyard renderer.
export const BOARD = 64 * GRID;
export const INTERIOR = 64 * (GRID - 2);
export const WORLD_WIDTH = 1696;
export const WORLD_HEIGHT = 2384;
export const PLAYER_COLORS = [...SHARED_PLAYER_COLORS];

export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
  side: number;
  corner: boolean;
}

// Visual anchors only; these anchors trace one lap in the original direction.
// A single non-intersecting clockwise circuit, with no branching paths.
const ROUTE_SOURCE: ReadonlyArray<readonly [number, number]> = [
  [1010,1540],[945,1586],[873,1623],[797,1647],[717,1656],
  [637,1657],[557,1651],[478,1638],[402,1612],[331,1574],
  [269,1524],[218,1462],[179,1392],[152,1316],[148,1237],
  [200,1179],[272,1143],[340,1102],[378,1032],[387,953],
  [354,881],[287,839],[216,802],[153,752],[122,679],
  [111,599],[116,519],[145,445],[205,393],[273,350],
  [330,295],[351,218],[382,146],[455,114],[535,101],
  [615,98],[695,106],[773,124],[847,153],[918,191],
  [986,234],[1049,284],[1101,344],[1124,420],[1112,499],
  [1079,572],[1016,621],[945,659],[889,713],[882,793],
  [904,870],[944,939],[1005,991],[1070,1038],[1124,1097],
  [1142,1174],[1138,1254],[1122,1333],[1101,1410],[1065,1482],
];
export const ROUTE = ROUTE_SOURCE.map(([x,y]) => ({
  x: Math.round(x * 1.35 + 24),
  y: Math.round(y * 1.35 + 24),
}));

// A display slot is never a game ID. Distribute only playable tiles along the
// original circuit. Keep their IDs when the board expands, including at the seam.
export function createTourLayout(ids: readonly number[] = Array.from({ length: BOARD_SIZE }, (_, i) => i)) {
  if (!ids.length || ids[0] !== 0 || new Set(ids).size !== ids.length ||
      ids.some(id => !Number.isInteger(id) || id < 0 || id >= BOARD_SIZE)) {
    throw new Error("Invalid active board sequence");
  }
  const centers = new Map<number, { x: number; y: number }>();
  ids.forEach((id, n) => {
    const t = n * ROUTE.length / ids.length;
    const slot = Math.floor(t), f = t - slot;
    const a = ROUTE[slot]!, b = ROUTE[(slot+1) % ROUTE.length]!;
    centers.set(id, {x: Math.round(a.x + (b.x-a.x)*f), y: Math.round(a.y + (b.y-a.y)*f)});
  });
  const tileCenter = (id: number) => centers.get(id) ?? centers.get(0)!;
  const tileRect = (id: number): TileRect => {
    const c = tileCenter(id);
    return { x:c.x-TILE/2, y:c.y-TILE/2, w:TILE, h:TILE, side:0, corner:isCorner(id) };
  };
  const hitTile = (wx:number, wy:number) => {
    let hit: number | null = null, distance = Infinity;
    for (const [i,c] of centers) {
      const dx = Math.abs(wx-c.x), dy = Math.abs(wy-c.y);
      if (dx > TILE/2 + 9 || dy > TILE/2 + 9) continue;
      const d = dx*dx + dy*dy;
      if (d < distance) { hit = i; distance = d; }
    }
    return hit;
  };
  return {ids, tileCenter, tileRect, hitTile, has: (id:number) => centers.has(id)};
}
export type TourLayout = ReturnType<typeof createTourLayout>;
export const fullTour = createTourLayout();
export const {tileCenter, tileRect, hitTile} = fullTour;

export function pawnSlotOffset(slot: number): { x: number; y: number } {
  return { x: ((slot % 3) - 1) * 18, y: (Math.floor(slot / 3) - 0.5) * 14 };
}
