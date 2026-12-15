// Memory: pair-matching card rules (single player, runs in the browser). Shared with lib/memory.test.ts.
export const FACES = ["🍕", "🎧", "☕", "🌵", "🚀", "🎲", "🐱", "🌙"];
export const COLS = 4;
/** cards[i] is a face index; matched cards stay up; up holds the 0-2 cards turned this move */
export type Mem = { cards: number[]; matched: boolean[]; up: number[]; moves: number };

export function deal(rnd = Math.random): Mem {
  const cards = [...FACES.keys(), ...FACES.keys()];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return { cards, matched: cards.map(() => false), up: [], moves: 0 };
}

/** Turn card i. The second card of a move counts a move; a pair stays matched, a miss stays up until hide(). */
export function flip(m: Mem, i: number): Mem {
  if (m.matched[i] || m.up.includes(i) || m.up.length === 2) return m;
  const up = [...m.up, i];
  if (up.length < 2) return { ...m, up };
  const [a, b] = up;
  if (m.cards[a] !== m.cards[b]) return { ...m, up, moves: m.moves + 1 };
  const matched = [...m.matched];
  matched[a] = matched[b] = true;
  return { ...m, matched, up: [], moves: m.moves + 1 };
}

export const hide = (m: Mem): Mem => ({ ...m, up: [] });
export const shown = (m: Mem, i: number) => m.matched[i] || m.up.includes(i);
export const done = (m: Mem) => m.matched.every(Boolean);
