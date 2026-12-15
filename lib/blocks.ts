// Blocks: falling-block puzzle rules (single player, runs in the browser). Shared with lib/blocks.test.ts.
export const BW = 10;
export const BH = 20;
/** board[y * BW + x]: 0 empty, 1-7 piece colour */
export type Board = number[];
export type Piece = { m: number[][]; x: number; y: number };

const SHAPES = [
  ["....", "XXXX", "....", "...."],
  ["XX", "XX"],
  [".X.", "XXX", "..."],
  [".XX", "XX.", "..."],
  ["XX.", ".XX", "..."],
  ["X..", "XXX", "..."],
  ["..X", "XXX", "..."],
];
export const COLORS = ["", "#4fc1c1", "#e5c04a", "#b07be0", "#5ec46a", "#e0564c", "#5b9bd5", "#e69545"];

export const empty = (): Board => Array(BW * BH).fill(0);
export function spawn(kind: number): Piece {
  const m = SHAPES[kind].map((r) => [...r].map((c) => (c === "X" ? kind + 1 : 0)));
  return { m, x: Math.floor((BW - m[0].length) / 2), y: 0 };
}
export const rotate = (m: number[][]) => m[0].map((_, i) => m.map((r) => r[i]).reverse()); // clockwise

export function fits(b: Board, p: Piece) {
  return p.m.every((row, dy) =>
    row.every((v, dx) => {
      if (!v) return true;
      const x = p.x + dx, y = p.y + dy;
      return x >= 0 && x < BW && y < BH && (y < 0 || !b[y * BW + x]);
    }),
  );
}

/** Lock the piece into the board and clear full rows. */
export function lock(b: Board, p: Piece) {
  const next = [...b];
  p.m.forEach((row, dy) => row.forEach((v, dx) => v && p.y + dy >= 0 && (next[(p.y + dy) * BW + p.x + dx] = v)));
  const rows: number[][] = [];
  for (let y = 0; y < BH; y++) rows.push(next.slice(y * BW, y * BW + BW));
  const kept = rows.filter((r) => r.some((v) => !v));
  const lines = BH - kept.length;
  return { board: [...Array(lines * BW).fill(0), ...kept.flat()], lines };
}

export const POINTS = [0, 100, 300, 500, 800]; // × level
export const level = (lines: number) => 1 + Math.floor(lines / 10);
export const speed = (lines: number) => Math.max(80, 800 - (level(lines) - 1) * 70); // ms per row
