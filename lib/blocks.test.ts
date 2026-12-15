import assert from "node:assert/strict";
import { BH, BW, empty, fits, lock, rotate, spawn } from "./blocks.ts";

// rotate: the I piece goes vertical, four times round is back where it started
const i = spawn(0);
assert.deepEqual(rotate(i.m).map((r) => r.filter(Boolean).length), [1, 1, 1, 1]);
assert.deepEqual(rotate(rotate(rotate(rotate(i.m)))), i.m);

// fits: walls, floor, other blocks
const b = empty();
assert.ok(fits(b, i));
assert.ok(!fits(b, { ...i, x: -1 }));
assert.ok(!fits(b, { ...i, x: BW - 3 }));
assert.ok(!fits(b, { ...i, y: BH - 1 }));
b[1 * BW + 4] = 3;
assert.ok(!fits(b, i), "blocked by a placed block");

// lock: a full bottom row clears and everything above drops one
const full = empty();
for (let x = 0; x < BW - 4; x++) full[(BH - 1) * BW + x] = 1;
full[(BH - 2) * BW] = 2; // a block above it
const r = lock(full, { ...spawn(0), x: BW - 4, y: BH - 2 }); // I lies flat in row 1 of its box
assert.equal(r.lines, 1);
assert.equal(r.board[(BH - 1) * BW], 2, "block above dropped into the bottom row");
assert.equal(r.board.filter(Boolean).length, 1);
console.log("blocks ok");
