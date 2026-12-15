import assert from "node:assert/strict";
import { deal, done, flip, hide, shown, type Mem } from "./memory.ts";

// deal: 16 cards, every face exactly twice
const d = deal();
assert.equal(d.cards.length, 16);
assert.ok([...Array(8).keys()].every((f) => d.cards.filter((c) => c === f).length === 2));

const m: Mem = { cards: [0, 0, 1, 1], matched: [false, false, false, false], up: [], moves: 0 };

// matching two equal cards keeps them revealed
const hit = hide(flip(flip(m, 0), 1));
assert.ok(shown(hit, 0) && shown(hit, 1));
assert.equal(hit.moves, 1);

// a mismatch shows both until hidden, then neither stays revealed
const miss = flip(flip(m, 0), 2);
assert.ok(shown(miss, 0) && shown(miss, 2));
assert.equal(flip(miss, 3), miss, "no third card while two are up");
const back = hide(miss);
assert.ok(!shown(back, 0) && !shown(back, 2));
assert.equal(back.moves, 1);

// the same card twice isn't a move; clearing every pair finishes
assert.equal(flip(flip(m, 0), 0).moves, 0);
assert.ok(done(flip(flip(hit, 2), 3)));
console.log("memory ok");
