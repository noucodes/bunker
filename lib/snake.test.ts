import assert from "node:assert/strict";
import { S, spawnApple, speed, start, step } from "./snake.ts";

// a plain step moves the head, keeps the length
const s = start();
const r = step(s, "right", null);
assert.ok(!r.dead && !r.ate);
assert.deepEqual(r.snake[0], { x: 7, y: 8 });
assert.equal(r.snake.length, 3);

// eating grows by one
const e = step(s, "right", { x: 7, y: 8 });
assert.ok(e.ate && !e.dead);
assert.equal(e.snake.length, 4);

// wall ends the game
assert.ok(step([{ x: S - 1, y: 0 }], "right", null).dead);
assert.ok(step([{ x: 0, y: 0 }], "up", null).dead);

// running into its own body ends the game (a 5-long snake turning back on itself)
const coil = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }, { x: 6, y: 4 }];
assert.ok(step(coil, "right", null).dead);
// but following its own tail is fine, as the tail moves away
assert.ok(!step([{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }], "right", null).dead);

// apple lands on a free cell; speeds up as it grows
const a = spawnApple(s)!;
assert.ok(!s.some((p) => p.x === a.x && p.y === a.y));
assert.ok(speed(10) < speed(3));
console.log("snake ok");
