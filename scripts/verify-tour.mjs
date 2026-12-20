// Run with node --import tsx scripts/verify-tour.mjs
import assert from "node:assert/strict";
import { TILES, activeTileIdsForRound, advanceActiveTileId, PHASE2_CITY_IDS } from "../shared/board.ts";
import { createTourLayout, TILE, WORLD_WIDTH, WORLD_HEIGHT } from "../src/scene/pixel/layout.ts";

const first = activeTileIdsForRound(50);
const all = activeTileIdsForRound(51);
assert.deepEqual(activeTileIdsForRound(1), first);
assert.deepEqual(activeTileIdsForRound(100), all);
assert.deepEqual(all.filter(id => !first.includes(id)), PHASE2_CITY_IDS);
assert.equal(advanceActiveTileId(first, 0, 2), 3);
assert.equal(advanceActiveTileId(all, 0, 2), 2);
assert.equal(advanceActiveTileId(first, 58, 1), 0);
assert.equal(advanceActiveTileId(all, 58, 1), 59);
for (const ids of [first, all]) {
  const layout = createTourLayout(ids);
  assert.equal(ids.length, ids === all ? 60 : 45);
  assert.equal(ids.filter(i => TILES[i].kind === "city").length, ids.length - 25);
  for (const [n,id] of ids.entries()) {
    const {x,y} = layout.tileCenter(id);
    assert(x >= TILE/2 && x <= WORLD_WIDTH-TILE/2 && y >= TILE/2 && y <= WORLD_HEIGHT-TILE/2);
    for(const dx of [-33,0,33]) for(const dy of [-33,0,33])
      assert.equal(layout.hitTile(x+dx,y+dy), id);
    const next = layout.tileCenter(ids[(n+1)%ids.length]);
    assert(Math.hypot(next.x-x,next.y-y) < 154);
    for(const j of ids.slice(n+1)) {
      const p = layout.tileCenter(j);
      assert(Math.max(Math.abs(p.x-x), Math.abs(p.y-y)) >= TILE);
    }
  }
  assert.equal(layout.hitTile(WORLD_WIDTH/2,WORLD_HEIGHT/2), null);
  for(const id of all) assert.equal(layout.has(id), ids.includes(id));
  console.log(ids.length, "tiles: spacing, hit targets, loop seam and active IDs OK");
}
