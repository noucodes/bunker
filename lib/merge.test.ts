import assert from "node:assert/strict";
import { addTile, canMove, empty, move, slideRow } from "./merge.ts";

// slideRow: [2,2,4,0] left -> [4,4,0,0], scoring 4 (the new 4 doesn't merge again)
assert.deepEqual(slideRow([2, 2, 4, 0]), { row: [4, 4, 0, 0], score: 4 });
assert.deepEqual(slideRow([2, 2, 2, 2]).row, [4, 4, 0, 0]);

// move: same row on the board, and in the other direction
const g = empty();
[g[0], g[1], g[2]] = [2, 2, 4];
const l = move(g, "left");
assert.deepEqual(l.grid.slice(0, 4), [4, 4, 0, 0]);
assert.equal(l.score, 4);
assert.ok(l.moved);
assert.deepEqual(move(g, "right").grid.slice(0, 4), [0, 0, 4, 4]);

// no move when nothing changes
const packed = empty();
[packed[0], packed[1]] = [2, 4];
assert.ok(!move(packed, "left").moved);
assert.equal(move(packed, "left").score, 0);

// a full board with no equal neighbours is stuck; addTile fills a free cell
assert.ok(!canMove([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]));
assert.equal(addTile(empty()).filter(Boolean).length, 1);
console.log("merge ok");
