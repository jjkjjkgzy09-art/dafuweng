// Run with node --import tsx scripts/verify-tour.mjs
import assert from "node:assert/strict";
import { TILES } from "../shared/board.ts";
import { createTourLayout, TILE, WORLD_WIDTH, WORLD_HEIGHT } from "../src/scene/pixel/layout.ts";

const lateSample = new Set(TILES.filter(t => t.kind === "city")
  .sort((a,b) => b.price - a.price || a.id - b.id).slice(0, 15).map(t => t.id));
const all = TILES.map(t => t.id);
for (const ids of [all.filter(i => !lateSample.has(i)), all]) {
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
