// Run with node --import tsx scripts/verify-tour.mjs
import assert from "node:assert/strict";
import { TILES, activeTileIdsForRound, advanceActiveTileId, PHASE2_CITY_IDS } from "../shared/board.ts";
import { createTourLayout, TILE, TILE_WIDTH, STEP_X, STEP_Y, WORLD_WIDTH, WORLD_HEIGHT } from "../src/scene/pixel/layout.ts";

const first = activeTileIdsForRound(30);
const all = activeTileIdsForRound(31);
assert.deepEqual(activeTileIdsForRound(1), first);
assert.deepEqual(activeTileIdsForRound(60), all);
assert.deepEqual(all.filter(id => !first.includes(id)), PHASE2_CITY_IDS);
assert.equal(advanceActiveTileId(first, 0, 2), 3);
assert.equal(advanceActiveTileId(all, 0, 2), 2);
assert.equal(advanceActiveTileId(first, 41, 1), 0);
assert.equal(advanceActiveTileId(all, 41, 1), 0);
for (const ids of [first, all]) {
  const layout = createTourLayout(ids);
  assert.equal(ids.length, ids === all ? 42 : 32);
  assert.equal(ids.filter(i => TILES[i].kind === "city").length, ids.length - 17);
  for (const [n,id] of ids.entries()) {
    const {x,y} = layout.tileCenter(id);
    const {x: left, y: top, w, h} = layout.tileRect(id);
    assert.deepEqual([w, h], [TILE_WIDTH, TILE]);
    assert(left >= 0 && top >= 0 && left + w <= WORLD_WIDTH && top + h <= WORLD_HEIGHT);
    assert.equal(layout.hitTile(left + 1, top + 1), id);
    assert.equal(layout.hitTile(left + w - 1, top + h - 1), id);
    assert(x >= TILE/2 && x <= WORLD_WIDTH-TILE/2 && y >= TILE/2 && y <= WORLD_HEIGHT-TILE/2);
    for(const dx of [-33,0,33]) for(const dy of [-33,0,33])
      assert.equal(layout.hitTile(x+dx,y+dy), id);
    const next = layout.tileCenter(ids[(n+1)%ids.length]);
    assert((Math.abs(next.x - x) === STEP_X && next.y === y) || (Math.abs(next.y - y) === STEP_Y && next.x === x));
    for(const j of ids.slice(n+1)) {
      const p = layout.tileCenter(j);
      assert(Math.max(Math.abs(p.x-x), Math.abs(p.y-y)) >= TILE);
    }
  }
  assert.equal(layout.hitTile(WORLD_WIDTH/2,WORLD_HEIGHT/2), null);
  for(const id of all) assert.equal(layout.has(id), ids.includes(id));
  console.log(ids.length, "tiles: spacing, hit targets, loop seam and active IDs OK");
}

assert.equal(createTourLayout(first).rows, 11);
assert.equal(createTourLayout(all).rows, 16);
console.log("Both phases preserve identical fixed plot dimensions and neighbor spacing.");
