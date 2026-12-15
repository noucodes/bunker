// Run: npm test  (uses a throwaway DB folder)
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bunker-test-"));
process.env.BUNKER_DB = path.join(dir, "bunker.json");

// Old-format data: inline data-URL image + post likes. Must be migrated on load.
fs.writeFileSync(
  process.env.BUNKER_DB,
  JSON.stringify({
    rev: 1, nextId: 2, users: {},
    items: [{ id: 1, kind: "post", userId: "x", text: "old", image: "data:image/png;base64,AAAA", likes: ["x"], at: 1 }],
  }),
);
const db = await import("./db.ts");

const a = db.createUser({ name: "  Bek ", avatar: "bunny", bio: "hi", tags: ["Ops", "", "x", "y"] });
const b = db.createUser({ name: "April", avatar: "cat" });
assert.throws(() => db.createUser({ name: "", avatar: "cat" }), /Name/);
assert.throws(() => db.createUser({ name: "Z", avatar: "dragon" }), /avatar/);
assert.throws(() => db.auth("nope"), /Unknown/);

// migration
assert.deepEqual(db.image(1), { mime: "image/png", bytes: Buffer.from("AAAA", "base64") });
const stored = JSON.parse(fs.readFileSync(process.env.BUNKER_DB, "utf8")).items[0];
assert.equal(stored.image, "image/png", "data URL moved out of the JSON file");
assert.deepEqual(stored.reactions, { "❤️": ["x"] }, "likes became heart reactions");
assert.ok(!("likes" in stored));

db.addItem(a.token, { kind: "msg", text: "hello" }); // id 2
db.addItem(b.token, { kind: "post", text: "launch", image: "data:image/gif;base64,R0lG" }); // id 3
db.addItem(a.token, { kind: "msg", image: "data:image/jpeg;base64,BBBB" }); // id 4, photo-only
assert.throws(() => db.addItem(a.token, { kind: "msg", text: "   " }), /Nothing/);
assert.throws(() => db.addItem(a.token, { kind: "post", image: "javascript:alert(1)" }), /Image/);
assert.equal(db.image(3)!.mime, "image/gif");
assert.equal(db.image(2), null);

// reactions: toggle on/off, any item kind, only known emoji
db.toggleReaction(a.token, 2, "😂");
db.toggleReaction(b.token, 2, "😂");
db.toggleReaction(a.token, 2, "😂"); // undo
db.toggleReaction(a.token, 3, "🔥");
db.toggleReaction(a.token, 3, "🔥"); // undo -> key removed
assert.throws(() => db.toggleReaction(a.token, 2, "<script>"), /Unknown reaction/);
assert.throws(() => db.toggleReaction(a.token, 999, "👍"), /not found/);

const s = db.snapshot(a.token, 0) as any;
assert.equal(s.me, a.id);
assert.equal(s.users.length, 2);
assert.equal(s.users[0].name, "Bek");
assert.deepEqual(s.users[0].tags, ["Ops", "x"], "max 3 tags, empties dropped");
assert.ok(!("tokenHash" in s.users[0]), "token hash never leaves the server");
const byId = Object.fromEntries(s.items.map((i: any) => [i.id, i]));
assert.deepEqual(byId[2].reactions, { "😂": [b.id] });
assert.deepEqual(byId[3].reactions, {});
assert.equal(byId[3].image, "1", "image bytes not inlined in snapshot");
const { now: _now, ...light } = db.snapshot(a.token, s.rev) as any;
assert.deepEqual(light, { me: a.id, rev: s.rev, online: [a.id, b.id], pos: {}, fight: {}, games: [], tables: [], voice: [], signals: [] }, "unchanged rev -> presence only");
db.updateLook(a.token, { char: "bob", outfit: { hat: "santa", shirt: "red", pants: "<img>", shoes: "gold", extra: 1 } });
assert.throws(() => db.updateLook(a.token, { char: "../x" }), /character/);
db.updateUser(a.token, { name: "Bek", avatar: "bunny" }); // profile edit must not reset the look
const bek = (db.snapshot(a.token, 0) as any).users.find((u: any) => u.id === a.id);
assert.deepEqual(bek.outfit, { hat: "santa", shirt: "red", pants: "original", shoes: "gold", hair: "original", skin: "original" }, "unknown outfit values dropped");
assert.equal(bek.char, "bob");
db.move(a.token, { x: 50.6, y: -9, d: 9, moving: true });
const before = s.rev;
assert.deepEqual(db.snapshot(b.token, before).pos, { [a.id]: { x: 51, y: 0, d: 3, side: 0, sit: false, emote: "", moving: true } }, "clamped, and moves don't bump rev");

// boxing: a (facing right) punches b standing just in front, inside the ring
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
db.move(a.token, { x: 500, y: 120, d: 0, emote: "dance" });
db.move(b.token, { x: 512, y: 122, d: 2, emote: "<script>" });
let p = db.snapshot(a.token, 0) as any;
assert.equal(p.pos[a.id].emote, "dance");
assert.equal(p.pos[b.id].emote, "", "unknown emote dropped");
assert.deepEqual(db.punch(a.token).hits, [b.id]);
assert.deepEqual(db.punch(a.token).hits, [], "cooldown");
assert.deepEqual(db.punch(b.token).hits, [a.id], "b faces a, can hit back");
db.move(b.token, { x: 512, y: 122, d: 1 }); // b walks up: b still faces left (side view), a still hits b
let hp = (db.snapshot(a.token, 0) as any).fight[b.id].hp;
assert.equal((db.snapshot(a.token, 0) as any).fight[b.id].combat, true);
db.move(b.token, { x: 100, y: 100, d: 2 }); // try to run off
assert.deepEqual([(db.snapshot(a.token, 0) as any).pos[b.id].x, (db.snapshot(a.token, 0) as any).pos[b.id].y], [444, 100], "in combat: kept inside the ropes");
db.move(b.token, { x: 512, y: 122, d: 1 });
assert.ok(hp <= 92 && hp >= 86, `one hit = 8-14 damage, got ${100 - hp}`);
db.move(b.token, { x: 512, y: 106, d: 1 }); // 14px off the punch line -> miss
await sleep(360);
assert.deepEqual(db.punch(a.token).hits, [], "out of the punch width");
db.move(b.token, { x: 512, y: 122, d: 1 });
for (let i = 0; i < 20; i++) { await sleep(360); db.punch(a.token); }
p = db.snapshot(a.token, 0) as any;
assert.equal(p.fight[b.id].ko, true, "knocked out");
assert.ok(p.items.at(-1).text.includes("K.O."), "K.O. announced in chat");
db.move(b.token, { x: 100, y: 100, d: 3 });
assert.equal((db.snapshot(a.token, 0) as any).pos[b.id].x, 512, "can't walk while knocked out");
db.move(a.token, { x: 100, y: 100, d: 3 }); // a leaves the ring
assert.equal((db.snapshot(a.token, 0) as any).fight[a.id], undefined, "outside the ring: no fight state, health refilled");

// punches go the way the fighter is drawn (last left/right), even after walking up/down.
// (top of the ring, away from b, who may still be lying knocked out below)
const c = db.createUser({ name: "Jo", avatar: "cat" });
const e = db.createUser({ name: "Sam", avatar: "cat" });
db.move(e.token, { x: 500, y: 72, d: 0 });
db.move(e.token, { x: 500, y: 70, d: 1 }); // walked up: still drawn facing right
db.move(c.token, { x: 520, y: 70, d: 2 });
assert.deepEqual(db.punch(e.token).hits, [c.id], "up-facing punch still lands to the right");
await sleep(360);
assert.deepEqual(db.punch(e.token, { x: 530, y: 70, d: 2 }).hits, [c.id], "punch carries its own position");
await sleep(360);
assert.deepEqual(db.punch(e.token, { x: 490, y: 70, d: 2 }).hits, [], "facing away");

// gift codes unlock special looks
db.updateLook(b.token, { char: "bob", fighter: "knight" });
assert.equal((db.snapshot(b.token, 0) as any).users.find((u: any) => u.id === b.id).fighter, undefined, "locked look refused");
assert.throws(() => db.redeem(b.token, { code: "nope" }), /doesn't work/, "no codes file");
fs.writeFileSync(path.join(dir, "gift-codes.json"), JSON.stringify({ "BNK-TEST": ["knight", "dragon"] }));
assert.throws(() => db.redeem(b.token, { code: "BNK-WRONG" }), /doesn't work/);
assert.throws(() => db.redeem(b.token, { code: "" }), /doesn't work/);
assert.deepEqual(db.redeem(b.token, { code: " bnk-test " }).unlocked, ["knight"], "case/space-insensitive, unknown looks ignored");
db.updateLook(b.token, { char: "bob", fighter: "knight" });
let bu = (db.snapshot(b.token, 0) as any).users.find((u: any) => u.id === b.id);
assert.equal(bu.fighter, "knight");
db.updateLook(b.token, { char: "bob", fighter: "samurai" });
assert.equal((db.snapshot(b.token, 0) as any).users.find((u: any) => u.id === b.id).fighter, undefined, "not unlocked by this code");
// knight: longer reach (38 vs 28) and heavier hits (12-20)
const k = db.createUser({ name: "Kai", avatar: "bunny" }); // fresh, not knocked out
db.redeem(k.token, { code: "BNK-TEST" });
db.updateLook(k.token, { char: "bob", fighter: "knight" });
db.move(k.token, { x: 450, y: 150, d: 0 });
const t = db.createUser({ name: "Tara", avatar: "cat" });
db.move(t.token, { x: 485, y: 150, d: 2 }); // 35px away: out of a normal punch, inside a sword's reach
await sleep(400);
const before2 = (db.snapshot(t.token, 0) as any).fight[t.id]?.hp ?? 100;
assert.deepEqual(db.punch(k.token).hits, [t.id], "knight reaches 35px");
const dmg = before2 - (db.snapshot(t.token, 0) as any).fight[t.id].hp;
assert.ok(dmg >= 12 && dmg <= 20, `knight damage 12-20, got ${dmg}`);
assert.throws(() => db.redeem(b.token, { code: "x" }), /doesn.t work/); // 5th try
assert.throws(() => db.redeem(b.token, { code: "BNK-TEST" }), /Too many/, "5 tries per 10 minutes");
db.updateLook(b.token, { char: "bob", fighter: "dragon" });
bu = (db.snapshot(b.token, 0) as any).users.find((u: any) => u.id === b.id);
assert.equal(bu.fighter, undefined, "unknown fighter dropped");
// suggestions: author auto-votes, votes toggle, comments only attach to suggestions
assert.throws(() => db.addItem(a.token, { kind: "idea", text: " " }), /required/);
db.addItem(a.token, { kind: "idea", text: "movie night" });
let idea = (db.snapshot(a.token, 0) as any).items.find((i: any) => i.kind === "idea");
assert.deepEqual(idea.votes, [a.id]);
db.toggleVote(b.token, idea.id);
db.toggleVote(a.token, idea.id);
idea = (db.snapshot(a.token, 0) as any).items.find((i: any) => i.id === idea.id);
assert.deepEqual(idea.votes, [b.id]);
db.addItem(b.token, { kind: "reply", parent: idea.id, text: "fridays?" });
assert.throws(() => db.addItem(b.token, { kind: "reply", parent: 1, text: "x" }), /Suggestion not found/);
assert.throws(() => db.toggleVote(b.token, 1), /Suggestion not found/);
// arcade: Connect Four, a column win, turns enforced, win counted
db.play(a.token, { op: "new" });
assert.throws(() => db.play(a.token, { op: "new" }), /Finish/);
let game = (db.snapshot(a.token, 0) as any).games[0];
db.play(b.token, { op: "join", id: game.id });
assert.throws(() => db.play(b.token, { op: "drop", id: game.id, col: 0 }), /Not your turn/);
for (let k = 0; k < 3; k++) {
  db.play(a.token, { op: "drop", id: game.id, col: 3 });
  db.play(b.token, { op: "drop", id: game.id, col: 4 });
}
db.play(a.token, { op: "drop", id: game.id, col: 3 });
game = (db.snapshot(a.token, 0) as any).games[0];
assert.equal(game.winner, 0);
assert.equal(game.line.length, 4);
assert.equal((db.snapshot(a.token, 0) as any).users.find((u: any) => u.id === a.id).wins, 1);
db.play(b.token, { op: "rematch", id: game.id });
game = (db.snapshot(a.token, 0) as any).games[0];
assert.deepEqual(game.p, [a.id, b.id]);
db.play(b.token, { op: "leave", id: game.id }); // running game: walking out forfeits
assert.equal((db.snapshot(a.token, 0) as any).users.find((u: any) => u.id === a.id).wins, 2);

// pets
db.updateLook(a.token, { char: "bob", pet: "frog" });
db.updateLook(b.token, { char: "bob", pet: "dragon" });
const us = (db.snapshot(a.token, 0) as any).users;
assert.equal(us.find((u: any) => u.id === a.id).pet, "frog");
assert.equal(us.find((u: any) => u.id === b.id).pet, undefined);

// radio: bad links rejected before any network call; "ended" only advances the current song
await assert.rejects(db.radio(a.token, { op: "add", url: "https://example.com" }), /YouTube link/);
// turn timer (card games): a turn left past TURN_MS is played for them (draw 1), and the clock restarts
const realNow = Date.now;
let clock = realNow();
Date.now = () => clock;
db.table(a.token, { op: "create", game: "cards" });
const tid = (db.snapshot(a.token, 0) as any).tables.at(-1).id;
db.table(b.token, { op: "join", id: tid });
db.table(a.token, { op: "start", id: tid });
const tv = () => (db.snapshot(a.token, 0) as any).tables.find((t: any) => t.id === tid);
const late = tv().state.turn;
assert.equal(tv().left, 30, "fresh turn shows the full clock");
clock += 10_000;
assert.equal(tv().left, 20);
assert.equal(tv().state.turn, late, "not timed out yet");
clock += db.TURN_MS;
const t1 = tv();
assert.equal(t1.state.turn, 1 - late, "timed-out turn passes on");
assert.equal(t1.state.counts[late], 8, "timed-out player drew one");
assert.equal(t1.left, 30, "clock restarts for the next player");
// a draw stack on you: you can't leave until you take it
const live = (globalThis as any).bunkerTables.list.find((t: any) => t.id === tid);
const onMe = live.state.turn, stuckTok = [a, b][onMe].token;
live.state.pending = 4;
assert.throws(() => db.table(stuckTok, { op: "leave", id: tid }), /Take the stack/);
db.table(stuckTok, { op: "move", id: tid, move: { op: "draw" } });
assert.equal(live.state.pending, 0);
db.table(stuckTok, { op: "leave", id: tid }); // stack taken: free to go
Date.now = realNow;

fs.rmSync(dir, { recursive: true });
console.log("db ok");
