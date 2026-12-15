// node --experimental-strip-types lib/games.test.ts
import assert from "node:assert/strict";
import { GAMES, damaLegal, JUMPS, MERCY_OUT, type MercyS, type CardS, type ChessS, type DamaS, type ImpS, type SnakeS, type TTT } from "./games.ts";

// tic-tac-toe: turns, win
{
  const g = GAMES.ttt, s = g.init(2) as TTT;
  for (const [seat, i] of [[0, 0], [1, 3], [0, 1], [1, 4]]) g.move(s, seat, { i });
  assert.throws(() => g.move(s, 1, { i: 8 }), /Not your turn/);
  g.move(s, 0, { i: 2 });
  assert.deepEqual([s.over, s.winners], [true, [0]]);
}

// chess: fool's mate, illegal move rejected
{
  const g = GAMES.chess, s = g.init(2) as ChessS;
  assert.throws(() => g.move(s, 0, { from: "e2", to: "e5" }), /isn't allowed/);
  g.move(s, 0, { from: "f2", to: "f3" });
  g.move(s, 1, { from: "e7", to: "e5" });
  g.move(s, 0, { from: "g2", to: "g4" });
  g.move(s, 1, { from: "d8", to: "h4" });
  assert.deepEqual([s.over, s.winners], [true, [1]]);
}

// dama: forced capture, multi-jump, flying dama
{
  const g = GAMES.dama;
  const s = g.init(2) as DamaS;
  assert.equal(s.board.filter((p) => p === 1).length, 12);
  assert.equal(s.board.filter((p) => p === 3).length, 12);
  const at = (r: number, c: number) => r * 8 + c;
  // custom position: white man at (5,0), black men at (4,1) and (2,3), empty landings -> must double-jump
  s.board = Array(64).fill(0);
  s.board[at(5, 0)] = 1;
  s.board[at(4, 1)] = 3;
  s.board[at(2, 3)] = 3;
  s.board[at(7, 6)] = 1; // another white piece that could step
  s.board[at(0, 7)] = 3; // black keeps a piece so the game goes on
  assert.deepEqual(Object.keys(damaLegal(s, 0)), [String(at(5, 0))], "capture is compulsory");
  g.move(s, 0, { from: at(5, 0), to: at(3, 2) });
  assert.equal(s.turn, 0, "same player keeps jumping");
  assert.throws(() => g.move(s, 0, { from: at(7, 6), to: at(6, 5) }));
  g.move(s, 0, { from: at(3, 2), to: at(1, 4) });
  assert.equal(s.turn, 1);
  assert.equal(s.board.filter((p) => p === 3).length, 1);
  // flying dama captures from a distance
  s.board = Array(64).fill(0);
  s.board[at(7, 0)] = 2;
  s.board[at(3, 4)] = 3;
  s.board[at(0, 1)] = 3;
  Object.assign(s, { turn: 0, chain: -1 });
  assert.ok(damaLegal(s, 0)[at(7, 0)].some((h) => h.to === at(1, 6) && h.cap === at(3, 4)));
  // man reaching the far row is crowned
  s.board = Array(64).fill(0);
  s.board[at(1, 2)] = 1;
  s.board[at(6, 1)] = 3;
  Object.assign(s, { turn: 0, chain: -1 });
  g.move(s, 0, { from: at(1, 2), to: at(0, 1) });
  assert.equal(s.board[at(0, 1)], 2);
}

// snakes & ladders: moves, jumps land where the table says, exact finish
{
  const g = GAMES.snakes, s = g.init(3) as SnakeS;
  for (let k = 0; k < 300 && !s.over; k++) g.move(s, s.turn, {});
  assert.ok(s.over && s.pos[s.winners[0]] === 100);
  for (const to of s.pos) assert.ok(!(to in JUMPS), "nobody rests on a snake or ladder start");
}

// Last Card: deal, hidden hands, matching, no pass, stacking, last-card call
{
  const g = GAMES.cards, s = g.init(3) as CardS;
  assert.equal(s.hands.every((h) => h.length === 7), true);
  assert.equal(s.deck.length + s.pile.length + 21, 108);
  const v = g.view!(s, 1) as { hand: string[]; counts: number[] };
  assert.deepEqual([v.hand, v.counts], [s.hands[1], [7, 7, 7]]);
  assert.ok(!("hands" in v), "other hands never leave the server");
  s.pile = ["r5"];
  s.color = "r";
  s.hands[0] = ["b7", "b5", "W4", "g2", "r1"];
  s.hands[1] = ["y4", "W4", "b+"];
  s.hands[2] = ["g7", "g8", "g9"];
  assert.throws(() => g.move(s, 0, { i: 0 }), /doesn't match/);
  assert.throws(() => g.move(s, 0, { i: 2 }), /colour/);
  assert.throws(() => g.move(s, 0, { op: "pass" }), /Bad move/, "no passing");
  g.move(s, 0, { i: 2, color: "g" }); // +4 on seat 1, who may stack
  assert.deepEqual([s.color, s.pending, s.turn], ["g", 4, 1]);
  assert.throws(() => g.move(s, 1, { i: 2 }), /Stack/, "+2 doesn't stack on +4");
  g.move(s, 1, { i: 1, color: "b" }); // stacks +4: seat 2 now faces 8
  assert.deepEqual([s.pending, s.turn, s.uncalled], [8, 2, -1]);
  g.move(s, 2, { op: "draw" }); // takes all 8, turn ends
  assert.deepEqual([s.hands[2].length, s.pending, s.turn], [11, 0, 0]);
  g.move(s, 0, { op: "draw" }); // plain draw: 1 card, turn ends
  assert.deepEqual([s.hands[0].length, s.turn], [5, 1]);
  g.move(s, 1, { i: 1 }); // b+ down to one card, no call
  assert.deepEqual([s.uncalled, s.pending], [1, 2]);
  assert.throws(() => g.move(s, 1, { op: "catch" }), /Nobody/, "can't catch yourself");
  g.move(s, 0, { op: "catch" }); // out of turn
  assert.deepEqual([s.hands[1].length, s.uncalled], [3, -1]);
  s.hands[2] = ["b+", "g1"];
  g.move(s, 2, { i: 0, call: true }); // stack +2, called
  assert.deepEqual([s.pending, s.uncalled, s.turn], [4, -1, 0]);
  s.hands[0] = ["W4"];
  g.move(s, 0, { i: 0, color: "r" });
  assert.deepEqual([s.over, s.winners], [true, [0]]);
}

// Last Card: 12 players get two decks; a player who walks out is skipped and the rest play on
{
  const g = GAMES.cards, s = g.init(12) as CardS;
  assert.equal(s.deck.length + s.pile.length + 84, 216);
  s.turn = 3;
  g.drop!(s, 3);
  assert.deepEqual([s.out![3], s.hands[3].length, s.turn, s.over], [true, 0, 4, false]);
  const two = g.init(3) as CardS;
  g.drop!(two, 1);
  g.drop!(two, 2);
  assert.deepEqual([two.over, two.winners], [true, [0]], "last one left wins");
}

// No Mercy: stacking by value, draw until playable, 0 rotates hands, 7 swaps, discard-all, roulette, mercy rule
{
  const g = GAMES.mercy, s = g.init(4) as MercyS;
  assert.equal(s.deck.length + s.pile.length + 28, 144);
  assert.equal(g.init(12).hasOwnProperty("deck") && (g.init(12) as MercyS).deck.length + 1 + 84, 288);
  const reset = (hands: string[][], top = "r5") => Object.assign(s, { hands, pile: [top], color: top[0], turn: 0, dir: 1, pending: 0, lastDraw: 0, uncalled: -1, out: [false, false, false, false], over: false, winners: [] });
  // stacking: +4 then a +2 is refused, +6 accepted, then the next player takes 10
  reset([["W10", "r+4", "g1"], ["y+2", "W6", "b3"], ["g7", "g8"], ["b1", "b2"]]);
  g.move(s, 0, { i: 1 });
  assert.deepEqual([s.pending, s.lastDraw, s.turn], [4, 4, 1]);
  assert.throws(() => g.move(s, 1, { i: 2 }), /Stack any \+/, "only + cards while a stack is pending");
  g.move(s, 1, { i: 0 }); // +2 on +4 is fine
  assert.deepEqual([s.pending, s.turn], [6, 2]);
  g.move(s, 2, { op: "draw" });
  assert.deepEqual([s.hands[2].length, s.pending, s.turn], [8, 0, 3]);
  // draw until playable keeps your turn
  reset([["g1"], ["b2"], ["y3"], ["y4"]]);
  s.deck = ["r9", "y1", "y2"]; // drawn from the end: y2, y1, r9
  g.move(s, 0, { op: "draw" });
  assert.deepEqual([s.hands[0], s.turn], [["g1", "y2", "y1", "r9"], 0]);
  s.deck = ["b7"];
  g.move(s, 0, { op: "draw" }); // can play but chooses to draw: 1 card, turn passes
  assert.deepEqual([s.hands[0].length, s.turn], [5, 1]);
  // 0 rotates every hand one seat along
  reset([["r0", "g1"], ["b1"], ["b2", "b3"], ["y9"]]);
  g.move(s, 0, { i: 0, call: true });
  assert.deepEqual(s.hands, [["y9"], ["g1"], ["b1"], ["b2", "b3"]]);
  // 7 swaps with the chosen player
  reset([["r7", "g1", "g2"], ["b1"], ["b2", "b3"], ["y9"]]);
  assert.throws(() => g.move(s, 0, { i: 0, target: 0 }), /swap/);
  g.move(s, 0, { i: 0, target: 2, call: true });
  assert.deepEqual([s.hands[0], s.hands[2], s.turn], [["b2", "b3"], ["g1", "g2"], 1]);
  // 7 and 0 are optional: plain:true plays them as numbers, hands stay put
  reset([["r7", "r0", "g1"], ["b1"], ["b2", "b3"], ["y9"]]);
  g.move(s, 0, { i: 0, plain: true });
  assert.deepEqual([s.hands[0], s.hands[2], s.turn], [["r0", "g1"], ["b2", "b3"], 1]);
  reset([["r0", "g1", "g2"], ["b1"], ["b2", "b3"], ["y9"]]);
  g.move(s, 0, { i: 0, plain: true });
  assert.deepEqual([s.hands[0], s.hands[1], s.turn], [["g1", "g2"], ["b1"], 1]);
  // discard-all: the D and every other red card go down
  reset([["rD", "r1", "r2", "g3", "g4"], ["b1"], ["b2"], ["y9"]]);
  g.move(s, 0, { i: 0 });
  assert.deepEqual([s.hands[0], s.pile.at(-1), s.pile.length], [["g3", "g4"], "rD", 4]);
  // skip everyone: same player again
  reset([["rA", "g1", "g2"], ["b1"], ["b2"], ["y9"]]);
  g.move(s, 0, { i: 0 });
  assert.equal(s.turn, 0);
  // colour roulette: next player draws until green and loses their turn
  reset([["WC", "g1", "g2"], ["b1"], ["b2"], ["y9"]]);
  s.deck = ["g5", "b7", "y8"];
  g.move(s, 0, { i: 0, color: "g" });
  assert.deepEqual([s.hands[1], s.turn], [["b1", "y8", "b7", "g5"], 2]);
  // mercy rule: taking a big stack past 25 knocks you out
  reset([["W10", "g1"], Array(20).fill("b1"), ["b2", "b3"], ["y9", "y8"]]);
  s.deck = Array(40).fill("y1");
  g.move(s, 0, { i: 0, color: "g" });
  g.move(s, 1, { op: "draw" });
  assert.deepEqual([s.out[1], s.hands[1].length, s.turn], [true, 0, 2]);
  assert.ok(MERCY_OUT === 25);
  // knock-outs down to one player: they win
  g.drop!(s, 2);
  g.drop!(s, 3);
  assert.deepEqual([s.over, s.winners], [true, [0]]);
  // hidden hands
  const v = g.view!(g.init(3), 0) as { hand: string[] };
  assert.ok(!("hands" in v) && v.hand.length === 7);
}

// Imposter: clues in turn, secret word hidden, vote, guess
{
  const g = GAMES.imposter, s = g.init(4) as ImpS;
  Object.assign(s, { imp: 2, turn: 0, word: "adobo", cat: "Food" });
  assert.equal((g.view!(s, 2) as ImpS).word, null, "imposter doesn't see the word");
  assert.equal((g.view!(s, 0) as ImpS).imp, -1, "crew doesn't see the imposter");
  assert.throws(() => g.move(s, 0, { clue: "Adobo!" }), /Don't say/);
  for (const seat of [0, 1, 2, 3]) g.move(s, seat, { clue: `clue${seat}` });
  assert.equal(s.phase, "vote");
  assert.throws(() => g.move(s, 1, { vote: 1 }), /yourself/);
  for (const seat of [0, 1, 3]) g.move(s, seat, { vote: 2 });
  assert.deepEqual((g.view!(s, 0) as ImpS).votes, [-1, -1, null, -1], "votes stay secret");
  g.move(s, 2, { vote: 0 });
  assert.equal(s.phase, "guess");
  g.move(s, 2, { guess: "sinigang" });
  assert.deepEqual([s.over, s.winners], [true, [0, 1, 3]]);
  // tie: imposter survives
  const t = g.init(4) as ImpS;
  Object.assign(t, { phase: "vote", turn: -1, imp: 0 });
  for (const [seat, vote] of [[0, 1], [1, 2], [2, 1], [3, 2]]) g.move(t, seat, { vote });
  assert.deepEqual(t.winners, [0]);
}
console.log("games ok");
