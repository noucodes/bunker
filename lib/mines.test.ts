import assert from "node:assert/strict";
import { blank, H, MINES, neighbours, plant, reveal, W, won } from "./mines.ts";

// first-click safety: whatever the randomness, the clicked cell and its neighbours are mine-free
for (const safe of [0, 40, W * H - 1]) {
  for (let k = 0; k < 20; k++) {
    const b = plant(safe);
    assert.equal(b.filter((c) => c.mine).length, MINES);
    assert.ok([safe, ...neighbours(safe)].every((i) => !b[i].mine));
    assert.equal(b[safe].n, 0);
  }
}

// flood reveal: one mine in the bottom-right corner; clicking the top-left zero opens every other cell
const b = blank();
b[W * H - 1].mine = true;
for (const j of neighbours(W * H - 1)) b[j].n = 1;
const r = reveal(b, 0);
assert.equal(r.filter((c) => c.open).length, W * H - 1);
assert.ok(!r[W * H - 1].open);
assert.ok(won(r));
assert.ok(!b[0].open, "reveal doesn't touch the old board");

// a numbered cell opens only itself; flagged cells stay shut
assert.equal(reveal(b, W * H - 2).filter((c) => c.open).length, 1);
b[1].flag = true;
assert.ok(!reveal(b, 0)[1].open);
console.log("mines ok");
