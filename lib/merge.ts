// Merge: 4x4 slide-and-merge number puzzle rules (single player, runs in the browser). Shared with lib/merge.test.ts.
export const N = 4;
/** grid[y * N + x]: 0 empty, else the tile value */
export type Grid = number[];
export type Dir = "left" | "right" | "up" | "down";

export const empty = (): Grid => Array(N * N).fill(0);

/** Slide one line towards index 0, merging equal neighbours once. */
export function slideRow(row: number[]) {
  const v = row.filter(Boolean);
  const out: number[] = [];
  let score = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === v[i + 1]) out.push(v[i] * 2), (score += v[i] * 2), i++;
    else out.push(v[i]);
  }
  while (out.length < N) out.push(0);
  return { row: out, score };
}

// the grid indices of line i, ordered in the direction tiles slide
const line = (i: number, d: Dir) =>
  Array.from({ length: N }, (_, k) => (d === "left" ? i * N + k : d === "right" ? i * N + N - 1 - k : d === "up" ? k * N + i : (N - 1 - k) * N + i));

export function move(g: Grid, d: Dir) {
  const next = [...g];
  let score = 0;
  for (let i = 0; i < N; i++) {
    const idx = line(i, d);
    const r = slideRow(idx.map((j) => g[j]));
    idx.forEach((j, k) => (next[j] = r.row[k]));
    score += r.score;
  }
  return { grid: next, score, moved: next.some((v, i) => v !== g[i]) };
}

/** Drop a 2 (90%) or 4 on a random empty cell. */
export function addTile(g: Grid, rnd = Math.random): Grid {
  const free = g.flatMap((v, i) => (v ? [] : [i]));
  if (!free.length) return g;
  const next = [...g];
  next[free[Math.floor(rnd() * free.length)]] = rnd() < 0.9 ? 2 : 4;
  return next;
}

export const canMove = (g: Grid) => (["left", "right", "up", "down"] as Dir[]).some((d) => move(g, d).moved);

// tile colour by value: 2 blue, 4 teal, 8 green, 16 yellow, 32 orange, 64 red, 128 purple, then round again
const PAL = ["#4a86d8", "#4fc1c1", "#45a66a", "#f0b93c", "#e69545", "#e5544a", "#8b7cf6"];
export const color = (v: number) => PAL[(Math.log2(v) - 1) % PAL.length];
