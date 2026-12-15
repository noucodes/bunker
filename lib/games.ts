// Game-room table games. Rules run on the server (moves are checked there); the client imports the same
// helpers to draw boards and highlight legal moves. Every state has turn / over / winners (seat numbers).
import { Chess, type Square } from "chess.js";

export type Base = { turn: number; over: boolean; winners: number[] }; // turn -1: everyone acts (imposter vote)
type M = Record<string, unknown>;
type Def<S extends Base> = {
  name: string; emoji: string; min: number; max: number; blurb: string; init(n: number): S; move(s: S, seat: number, m: M): void; view?(s: S, seat: number): unknown;
  /** Optional: a player walks out mid-game but the rest play on (otherwise leaving ends the game). */
  drop?(s: S, seat: number): void;
};

function need(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg);
}
function myTurn(s: Base, seat: number) {
  need(!s.over, "The game is over");
  need(s.turn === seat, "Not your turn");
}
const int = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  need(Number.isInteger(n) && n >= lo && n <= hi, "Bad move");
  return n;
};
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const fresh = (): Base => ({ turn: 0, over: false, winners: [] });

/* ---------- tic-tac-toe ---------- */

export type TTT = Base & { board: number[] };
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const ttt: Def<TTT> = {
  name: "Tic-tac-toe", emoji: "❌", min: 2, max: 2, blurb: "Three in a row wins.",
  init: () => ({ ...fresh(), board: Array(9).fill(0) }),
  move(s, seat, m) {
    myTurn(s, seat);
    const i = int(m.i, 0, 8);
    need(!s.board[i], "Taken");
    s.board[i] = seat + 1;
    if (LINES.some((l) => l.every((k) => s.board[k] === seat + 1))) Object.assign(s, { over: true, winners: [seat] });
    else if (s.board.every(Boolean)) s.over = true;
    else s.turn = 1 - seat;
  },
};

/* ---------- chess (rules: chess.js) ---------- */

export type ChessS = Base & { fen: string; last: string[] };
const chess: Def<ChessS> = {
  name: "Chess", emoji: "♟️", min: 2, max: 2, blurb: "First player is white. Pawns always promote to a queen.",
  init: () => ({ ...fresh(), fen: new Chess().fen(), last: [] }),
  move(s, seat, m) {
    myTurn(s, seat);
    const c = new Chess(s.fen);
    try {
      // ponytail: always a queen on promotion; add a picker if anyone ever wants a knight
      c.move({ from: String(m.from) as Square, to: String(m.to) as Square, promotion: "q" });
    } catch {
      throw new Error("That move isn't allowed");
    }
    s.fen = c.fen();
    s.last = [String(m.from), String(m.to)];
    if (c.isCheckmate()) Object.assign(s, { over: true, winners: [seat] });
    else if (c.isDraw() || c.isStalemate()) s.over = true;
    else s.turn = c.turn() === "w" ? 0 : 1;
  },
};

/* ---------- dama (Filipino checkers) ---------- */
// 8x8, dark squares. Men step forward diagonally, capture forwards and backwards. Capturing is compulsory and
// keeps going with the same piece. A man reaching the far row becomes a "dama": a flying king (any distance).
// board: 0 empty, 1 = first player's man, 2 = their dama, 3 / 4 = second player's. First player starts at the bottom.

export type DamaS = Base & { board: number[]; chain: number; last: number[] };
type Hop = { to: number; cap: number };
const D4 = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const sq = (r: number, c: number) => (r < 0 || r > 7 || c < 0 || c > 7 ? -1 : r * 8 + c);
export const side = (p: number) => (p === 1 || p === 2 ? 0 : p === 3 || p === 4 ? 1 : -1);
export const isKing = (p: number) => p === 2 || p === 4;
function caps(b: number[], i: number): Hop[] {
  const p = b[i], me = side(p), out: Hop[] = [], r = i >> 3, c = i & 7;
  for (const [dr, dc] of D4) {
    if (isKing(p)) {
      let k = 1;
      while (sq(r + dr * k, c + dc * k) >= 0 && !b[sq(r + dr * k, c + dc * k)]) k++;
      const j = sq(r + dr * k, c + dc * k);
      if (j < 0 || side(b[j]) !== 1 - me) continue;
      for (let l = k + 1; ; l++) {
        const t = sq(r + dr * l, c + dc * l);
        if (t < 0 || b[t]) break;
        out.push({ to: t, cap: j });
      }
    } else {
      const j = sq(r + dr, c + dc), t = sq(r + 2 * dr, c + 2 * dc);
      if (j >= 0 && t >= 0 && side(b[j]) === 1 - me && !b[t]) out.push({ to: t, cap: j });
    }
  }
  return out;
}
function steps(b: number[], i: number): Hop[] {
  const p = b[i], out: Hop[] = [], r = i >> 3, c = i & 7, fwd = side(p) === 0 ? -1 : 1;
  for (const [dr, dc] of D4) {
    if (!isKing(p) && dr !== fwd) continue;
    for (let k = 1; ; k++) {
      const t = sq(r + dr * k, c + dc * k);
      if (t < 0 || b[t]) break;
      out.push({ to: t, cap: -1 });
      if (!isKing(p)) break;
    }
  }
  return out;
}
/** Legal moves for a seat: from-square -> hops. Captures only, if any capture exists. */
export function damaLegal(s: DamaS, seat: number): Record<number, Hop[]> {
  if (s.chain >= 0) return { [s.chain]: caps(s.board, s.chain) };
  const mine = s.board.flatMap((p, i) => (side(p) === seat ? [i] : []));
  const c = Object.fromEntries(mine.map((i) => [i, caps(s.board, i)]).filter(([, h]) => (h as Hop[]).length));
  if (Object.keys(c).length) return c;
  return Object.fromEntries(mine.map((i) => [i, steps(s.board, i)]).filter(([, h]) => (h as Hop[]).length));
}
const dama: Def<DamaS> = {
  name: "Dama", emoji: "⛀", min: 2, max: 2, blurb: "Filipino checkers. Capturing is compulsory; damas fly.",
  init: () => ({
    ...fresh(),
    chain: -1,
    last: [],
    board: Array.from({ length: 64 }, (_, i) => ((i >> 3) + (i & 7)) % 2 === 1 ? ((i >> 3) < 3 ? 3 : (i >> 3) > 4 ? 1 : 0) : 0),
  }),
  move(s, seat, m) {
    myTurn(s, seat);
    const from = int(m.from, 0, 63), to = int(m.to, 0, 63);
    const hop = damaLegal(s, seat)[from]?.find((h) => h.to === to);
    need(hop, damaLegal(s, seat)[from] === undefined && Object.values(damaLegal(s, seat)).some((h) => h[0]?.cap >= 0) ? "You must capture" : "That move isn't allowed");
    const b = s.board;
    b[to] = b[from];
    b[from] = 0;
    if (hop.cap >= 0) b[hop.cap] = 0;
    let promoted = false;
    if (!isKing(b[to]) && (to >> 3) === (seat === 0 ? 0 : 7)) (b[to] += 1), (promoted = true);
    s.last = [from, to];
    if (hop.cap >= 0 && !promoted && caps(b, to).length) {
      s.chain = to; // keep jumping with the same piece
      return;
    }
    s.chain = -1;
    s.turn = 1 - seat;
    if (!Object.keys(damaLegal(s, s.turn)).length) Object.assign(s, { over: true, winners: [seat] }); // no pieces or no moves
  },
};

/* ---------- snakes & ladders ---------- */

/** square -> where you end up. Up = ladder, down = snake. */
export const JUMPS: Record<number, number> = {
  3: 22, 8: 30, 28: 55, 36: 44, 58: 77, 71: 92, 80: 99,
  17: 4, 52: 29, 57: 40, 62: 18, 88: 68, 95: 51, 97: 79,
};
export type SnakeS = Base & { pos: number[]; last: { seat: number; roll: number; from: number; to: number } | null };
const snakes: Def<SnakeS> = {
  name: "Snakes & Ladders", emoji: "🎲", min: 2, max: 4, blurb: "Roll and race to 100. Exact roll needed to finish.",
  init: (n) => ({ ...fresh(), pos: Array(n).fill(0), last: null }),
  move(s, seat) {
    myTurn(s, seat);
    const roll = 1 + Math.floor(Math.random() * 6);
    const from = s.pos[seat];
    const to = from + roll > 100 ? from : (JUMPS[from + roll] ?? from + roll);
    s.pos[seat] = to;
    s.last = { seat, roll, from, to };
    if (to === 100) Object.assign(s, { over: true, winners: [seat] });
    else s.turn = (seat + 1) % s.pos.length;
  },
};

/* ---------- Last Card (Uno-style colour matching) ---------- */
// Cards: colour r/y/g/b + 0-9, S (skip), R (reverse), + (draw two); wilds "W" and "W4" (draw four).
// House rules: no passing (drawing a card ends your turn); draw cards stack (+2 on +2, +4 on +2 or +4), and
// the player who can't or won't stack takes the lot and loses their turn; play down to one card without calling
// "Last card!" and anyone can catch you before the next player moves: you draw 2.

export type CardS = Base & { deck: string[]; pile: string[]; hands: string[][]; dir: 1 | -1; color: string; last: string; pending: number; uncalled: number; out?: boolean[] };
export const COLORS = ["r", "y", "g", "b"];
export const cardVal = (c: string) => (c[0] === "W" ? c : c.slice(1));
/** Can card c go on top? While a draw stack is pending only a stacking card can. */
export const playable = (c: string, top: string, color: string, pending = 0) =>
  pending > 0 ? c === "W4" || (cardVal(c) === "+" && cardVal(top) === "+") : c[0] === "W" || c[0] === color || (top[0] !== "W" && cardVal(c) === cardVal(top));
// more than 6 players: two decks shuffled together, so 12 hands of 7 still leave a draw pile
function newDeck(n = 2) {
  const d: string[] = [];
  for (let k = 0; k < (n > 6 ? 2 : 1); k++) {
    for (const c of COLORS) {
      d.push(c + "0");
      for (const v of "123456789SR+") d.push(c + v, c + v);
    }
    for (let i = 0; i < 4; i++) d.push("W", "W4");
  }
  return shuffle(d);
}
function drawCards(s: CardS, seat: number, k: number) {
  for (let i = 0; i < k; i++) {
    if (!s.deck.length) {
      const top = s.pile.pop()!;
      s.deck = shuffle(s.pile);
      s.pile = [top];
    }
    const c = s.deck.pop();
    if (c) s.hands[seat].push(c);
  }
}
/** Move the turn on k seats in the current direction, skipping anyone who is out. */
const step = (s: CardS, k: number) => {
  const n = s.hands.length;
  for (let i = 0; i < k; i++) do s.turn = (((s.turn + s.dir) % n) + n) % n; while (s.out?.[s.turn]);
};
const alive = (s: CardS) => s.hands.map((_, i) => i).filter((i) => !s.out?.[i]);
/** Take a seat out of the game (walked out, or knocked out by the mercy rule); their cards go under the deck. */
function knockOut(s: CardS, seat: number) {
  s.out ??= Array(s.hands.length).fill(false);
  s.out[seat] = true;
  s.deck.unshift(...shuffle(s.hands[seat]));
  s.hands[seat] = [];
  if (s.uncalled === seat) s.uncalled = -1;
  const left = alive(s);
  if (left.length === 1) return void Object.assign(s, { over: true, winners: left });
  if (s.turn === seat) step(s, 1);
}
/** Call "last card" yourself, or catch whoever forgot. Returns true if the move was one of those. */
function callOrCatch(s: CardS, seat: number, m: M) {
  if (m.op === "call") {
    need(s.uncalled === seat, "Nothing to call");
    s.uncalled = -1;
    s.last = `${seat}:call`;
    return true;
  }
  if (m.op === "catch") {
    need(s.uncalled >= 0 && s.uncalled !== seat && !s.out?.[seat], "Nobody to catch");
    const who = s.uncalled;
    drawCards(s, who, 2);
    s.last = `${seat}:caught:${who}`;
    s.uncalled = -1;
    return who;
  }
  return false;
}
const cards: Def<CardS> = {
  name: "Last Card", emoji: "🃏", min: 2, max: 12, blurb: "Match the colour or the symbol. +2 and +4 stack. Call \"Last card!\" when you're down to one.",
  init(n) {
    const deck = newDeck(n);
    const hands = Array.from({ length: n }, () => deck.splice(-7));
    let top = deck.pop()!;
    while (!/^[rygb]\d$/.test(top)) deck.unshift(top), (top = deck.pop()!); // start on a number card
    return { ...fresh(), deck, pile: [top], hands, dir: 1, color: top[0], last: "", pending: 0, uncalled: -1, out: Array(n).fill(false) };
  },
  move(s, seat, m) {
    need(!s.over, "The game is over");
    s.pending ??= 0; // tables started before stacking existed
    s.uncalled ??= -1;
    // out of turn: call it yourself, or catch whoever forgot
    if (callOrCatch(s, seat, m) !== false) return;
    myTurn(s, seat);
    s.uncalled = -1; // the next player moved: too late to catch
    const hand = s.hands[seat];
    if (m.op === "draw") {
      // take the whole stack, or one card; either way your turn ends
      const k = s.pending || 1;
      drawCards(s, seat, k);
      s.last = `${seat}:drew:${k}`;
      s.pending = 0;
      return step(s, 1);
    }
    const i = int(m.i, 0, hand.length - 1);
    const card = hand[i];
    need(playable(card, s.pile.at(-1)!, s.color, s.pending), s.pending ? "Stack a draw card or take the cards" : "That card doesn't match");
    if (card[0] === "W") need(COLORS.includes(String(m.color)), "Pick a colour");
    hand.splice(i, 1);
    s.pile.push(card);
    s.color = card[0] === "W" ? String(m.color) : card[0];
    s.last = `${seat}:${card}`;
    if (!hand.length) return void Object.assign(s, { over: true, winners: [seat] });
    if (hand.length === 1 && !m.call) s.uncalled = seat;
    const v = cardVal(card);
    if (v === "S") step(s, 2);
    else if (v === "R") (s.dir = s.dir === 1 ? -1 : 1), step(s, alive(s).length === 2 ? 2 : 1); // two players: reverse = skip
    else if (v === "+") (s.pending += 2), step(s, 1);
    else if (v === "W4") (s.pending += 4), step(s, 1);
    else step(s, 1);
  },
  // only your own hand; everyone else's is a count
  view: (s, seat) => ({
    turn: s.turn, over: s.over, winners: s.winners, top: s.pile.at(-1), under: s.pile.slice(-4, -1), played: s.pile.length, color: s.color, dir: s.dir,
    last: s.last, pending: s.pending, uncalled: s.uncalled, deck: s.deck.length, counts: s.hands.map((h) => h.length), hand: s.hands[seat] ?? [], out: s.out ?? [],
  }),
  drop: knockOut,
};

/* ---------- No Mercy (brutal Last Card variant) ---------- */
// Colour cards: 0-9, S skip, R reverse, A skip everyone (you go again), D discard every card of that colour,
// +2 and +4. Wilds: WR4 reverse +4, W6 +6, W10 +10, WC colour roulette (next player draws until they hit the
// colour you name, and loses their turn). Any draw card stacks on any other (+2 on +10 too); whoever
// won't stack takes the lot and loses their turn. Can't play? Draw until you can. 0: every hand passes to the
// next player. 7: swap hands with anyone. Both are optional: send plain:true to play it as a plain number. Mercy rule: hold 25+ cards and you're out. Last one standing or first
// to empty their hand wins.

export type MercyS = CardS & { out: boolean[]; lastDraw: number };
export const MERCY_OUT = 25;
export const drawOf = (c: string) => ({ "+2": 2, "+4": 4, WR4: 4, W6: 6, W10: 10 })[cardVal(c)] ?? 0;
export const mercyPlayable = (c: string, top: string, color: string, pending = 0, _lastDraw = 0) =>
  pending > 0 ? drawOf(c) > 0 : c[0] === "W" || c[0] === color || (top[0] !== "W" && cardVal(c) === cardVal(top));
function mercyDeck(n: number) {
  const d: string[] = [];
  for (let k = 0; k < (n > 6 ? 2 : 1); k++) {
    for (const c of COLORS) for (const v of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "S", "R", "A", "D", "+2", "+4"]) d.push(c + v, c + v);
    for (let i = 0; i < 4; i++) d.push("WR4", "W6", "W10", "WC");
  }
  return shuffle(d);
}
/** Mercy rule: too many cards and you're out. Returns true if they were knocked out. */
function mercyCheck(s: MercyS, seat: number) {
  if (s.out[seat] || s.hands[seat].length < MERCY_OUT) return false;
  s.last += `|out:${seat}`;
  knockOut(s, seat);
  return true;
}
const mercy: Def<MercyS> = {
  name: "No Mercy", emoji: "💀", min: 2, max: 12,
  blurb: "Last Card with no mercy: +6 and +10 cards, stacking, hand swaps, colour roulette. Hold 25 cards and you're out.",
  init(n) {
    const deck = mercyDeck(n);
    const hands = Array.from({ length: n }, () => deck.splice(-7));
    let top = deck.pop()!;
    while (!/^[rygb]\d$/.test(top)) deck.unshift(top), (top = deck.pop()!);
    return { ...fresh(), deck, pile: [top], hands, dir: 1, color: top[0], last: "", pending: 0, uncalled: -1, out: Array(n).fill(false), lastDraw: 0 };
  },
  move(s, seat, m) {
    need(!s.over, "The game is over");
    need(!s.out[seat], "You're out of this game");
    const caught = callOrCatch(s, seat, m);
    if (caught !== false) return void (typeof caught === "number" && mercyCheck(s, caught));
    myTurn(s, seat);
    s.uncalled = -1;
    const hand = s.hands[seat];
    if (m.op === "draw") {
      if (s.pending) {
        const k = s.pending;
        drawCards(s, seat, k);
        Object.assign(s, { pending: 0, lastDraw: 0, last: `${seat}:drew:${k}` });
        if (!mercyCheck(s, seat)) step(s, 1);
        return;
      }
      // draw until something can be played; you then play it (or anything else that fits)
      // holding a playable card (e.g. saving a W10)? you may still draw: take 1 and your turn ends
      if (hand.some((c) => mercyPlayable(c, s.pile.at(-1)!, s.color))) {
        drawCards(s, seat, 1);
        s.last = `${seat}:drew:1`;
        if (!mercyCheck(s, seat)) step(s, 1);
        return;
      }
      let k = 0;
      while (k < 200 && !hand.some((c) => mercyPlayable(c, s.pile.at(-1)!, s.color))) {
        const before = hand.length;
        drawCards(s, seat, 1);
        if (hand.length === before) break; // deck and pile both empty
        k++;
      }
      s.last = `${seat}:drew:${k}`;
      if (mercyCheck(s, seat)) return;
      if (!hand.some((c) => mercyPlayable(c, s.pile.at(-1)!, s.color))) step(s, 1); // nothing left to draw: pass
      return;
    }
    const i = int(m.i, 0, hand.length - 1);
    const card = hand[i], v = cardVal(card);
    need(mercyPlayable(card, s.pile.at(-1)!, s.color, s.pending, s.lastDraw), s.pending ? "Stack any + card, or take the cards" : "That card doesn't match");
    if (card[0] === "W") need(COLORS.includes(String(m.color)), "Pick a colour");
    const special = (v === "7" || v === "0") && !m.plain; // the player chooses whether a 7/0 swaps
    const target = v === "7" && special ? int(m.target, 0, s.hands.length - 1) : -1;
    if (v === "7" && special) need(target !== seat && !s.out[target], "Pick someone to swap with");
    hand.splice(i, 1);
    s.pile.push(card);
    s.color = card[0] === "W" ? String(m.color) : card[0];
    s.last = `${seat}:${card}`;
    if (v === "D") {
      // every other card of that colour goes down too, under the D so it stays on top
      const gone = hand.filter((c) => c[0] === card[0]);
      s.hands[seat] = hand.filter((c) => c[0] !== card[0]);
      s.pile.splice(-1, 0, ...gone);
      s.last += `:${gone.length}`;
    }
    if (!s.hands[seat].length) return void Object.assign(s, { over: true, winners: [seat] });
    if (s.hands[seat].length === 1 && !m.call) s.uncalled = seat;
    const dv = drawOf(card);
    if (dv) {
      s.pending += dv;
      s.lastDraw = dv;
      if (v === "WR4") s.dir = s.dir === 1 ? -1 : 1;
      return step(s, 1);
    }
    if (v === "S") return step(s, 2);
    if (v === "A") return; // skip everyone: your turn again
    if (v === "R") return (s.dir = s.dir === 1 ? -1 : 1), step(s, alive(s).length === 2 ? 2 : 1);
    if (v === "0" && special) {
      // every hand moves one seat along in the direction of play
      const order: number[] = [];
      let k = seat;
      do order.push(k), (k = (((k + s.dir) % s.hands.length) + s.hands.length) % s.hands.length); while (k !== seat);
      const seats = order.filter((j) => !s.out[j]), old = seats.map((j) => s.hands[j]);
      seats.forEach((j, n) => (s.hands[seats[(n + 1) % seats.length]] = old[n]));
      s.uncalled = -1;
      s.last += ":all";
      return step(s, 1);
    }
    if (v === "7" && special) {
      [s.hands[seat], s.hands[target]] = [s.hands[target], s.hands[seat]];
      s.uncalled = -1;
      s.last += `:${target}`;
      return step(s, 1);
    }
    if (v === "WC") {
      step(s, 1);
      const victim = s.turn, vh = s.hands[victim];
      let k = 0;
      while (k < 200) {
        const before = vh.length;
        drawCards(s, victim, 1);
        if (vh.length === before) break;
        k++;
        if (vh.at(-1)![0] === s.color) break;
      }
      s.last += `:${victim}:${k}`;
      if (!mercyCheck(s, victim)) step(s, 1); // the victim loses their turn
      return;
    }
    step(s, 1);
  },
  view: (s, seat) => ({
    turn: s.turn, over: s.over, winners: s.winners, top: s.pile.at(-1), under: s.pile.slice(-4, -1), played: s.pile.length, color: s.color, dir: s.dir,
    last: s.last, pending: s.pending, lastDraw: s.lastDraw, uncalled: s.uncalled, deck: s.deck.length, counts: s.hands.map((h) => h.length), hand: s.hands[seat] ?? [], out: s.out,
  }),
  drop: knockOut,
};

/* ---------- Imposter (party word game) ---------- */
// Everyone but the imposter sees the secret word. One clue each, then a vote. Catch the imposter and the crew wins,
// unless the imposter then guesses the word.

const WORDS: Record<string, string[]> = {
  Food: ["adobo", "sinigang", "lechon", "halo-halo", "pizza", "sushi", "burger", "lumpia", "pancit", "taho", "ramen", "balut"],
  Animals: ["cat", "dog", "carabao", "eagle", "shark", "frog", "monkey", "penguin", "snake", "horse", "chicken", "tarsier"],
  Places: ["beach", "mall", "church", "airport", "school", "hospital", "jeepney", "market", "cinema", "gym", "library", "farm"],
  Jobs: ["doctor", "teacher", "pilot", "chef", "nurse", "police", "farmer", "driver", "singer", "programmer", "barber", "fisherman"],
  Office: ["printer", "stapler", "meeting", "deadline", "coffee", "laptop", "boss", "email", "payday", "overtime", "keyboard", "whiteboard"],
  Sports: ["basketball", "boxing", "volleyball", "chess", "swimming", "badminton", "football", "billiards", "tennis", "running", "bowling", "sipa"],
  Things: ["umbrella", "phone", "fan", "mirror", "candle", "guitar", "bicycle", "pillow", "wallet", "slippers", "karaoke", "aircon"],
};
export type ImpS = Base & { phase: "clues" | "vote" | "guess" | "done"; cat: string; word: string; imp: number; clues: (string | null)[]; votes: (number | null)[]; out: number; guess: string };
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
const imposter: Def<ImpS> = {
  name: "Imposter", emoji: "🕵️", min: 3, max: 10, blurb: "One of you doesn't know the word. Give a clue, then vote out the imposter.",
  init(n) {
    const cat = pick(Object.keys(WORDS));
    const start = Math.floor(Math.random() * n);
    return { ...fresh(), turn: start, phase: "clues", cat, word: pick(WORDS[cat]), imp: Math.floor(Math.random() * n), clues: Array(n).fill(null), votes: Array(n).fill(null), out: -1, guess: "" };
  },
  move(s, seat, m) {
    need(!s.over, "The game is over");
    const n = s.clues.length;
    if (s.phase === "clues") {
      myTurn(s, seat);
      const clue = String(m.clue ?? "").trim().slice(0, 30);
      need(clue, "Type a clue");
      need(seat === s.imp || !norm(clue).includes(norm(s.word)), "Don't say the word!");
      s.clues[seat] = clue;
      s.turn = (seat + 1) % n;
      if (s.clues.every((c) => c !== null)) Object.assign(s, { phase: "vote", turn: -1 });
    } else if (s.phase === "vote") {
      const target = int(m.vote, 0, n - 1);
      need(target !== seat, "You can't vote for yourself");
      s.votes[seat] = target;
      if (s.votes.some((v) => v === null)) return;
      const tally = Array(n).fill(0);
      for (const v of s.votes) tally[v!]++;
      const top = tally.flatMap((c, i) => (c === Math.max(...tally) ? [i] : []));
      if (top.length > 1 || top[0] !== s.imp) return void Object.assign(s, { phase: "done", over: true, winners: [s.imp], out: top.length > 1 ? -1 : top[0] });
      Object.assign(s, { phase: "guess", turn: s.imp, out: s.imp }); // caught: one last chance
    } else if (s.phase === "guess") {
      myTurn(s, seat);
      s.guess = String(m.guess ?? "").trim().slice(0, 30);
      need(s.guess, "Type your guess");
      const right = norm(s.guess) === norm(s.word);
      Object.assign(s, { phase: "done", over: true, winners: right ? [s.imp] : s.clues.map((_, i) => i).filter((i) => i !== s.imp) });
    }
  },
  // the imposter never sees the word; nobody sees who the imposter is or who voted for whom until the end
  view: (s, seat) => ({
    ...s,
    word: s.over || (seat >= 0 && seat !== s.imp) ? s.word : null,
    imp: s.over || seat === s.imp ? s.imp : -1,
    votes: s.over ? s.votes : s.votes.map((v) => (v === null ? null : -1)),
  }),
};

export const GAMES = { chess, dama, cards, mercy, snakes, ttt, imposter } as Record<string, Def<Base>>;
export type GameId = "chess" | "dama" | "cards" | "mercy" | "snakes" | "ttt" | "imposter";
