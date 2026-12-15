// Mines: minesweeper rules (single player, runs in the browser). Shared with lib/mines.test.ts.
export const W = 9;
export const H = 9;
export const MINES = 10;
export type Cell = { mine: boolean; n: number; open: boolean; flag: boolean };

export const blank = (): Cell[] => Array.from({ length: W * H }, () => ({ mine: false, n: 0, open: false, flag: false }));

export function neighbours(i: number) {
  const x = i % W, y = Math.floor(i / W), out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) out.push(ny * W + nx);
    }
  return out;
}

/** Lay mines after the first click, never on that cell or next to it, so the first click opens an area. */
export function plant(safe: number, rnd = Math.random, mines = MINES): Cell[] {
  const keep = new Set([safe, ...neighbours(safe)]);
  const spots = Array.from({ length: W * H }, (_, i) => i).filter((i) => !keep.has(i));
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const cells = blank();
  spots.slice(0, mines).forEach((i) => (cells[i].mine = true));
  cells.forEach((c, i) => (c.n = neighbours(i).filter((j) => cells[j].mine).length));
  return cells;
}

/** Open a cell; zeros flood out to their neighbours. Returns a new board. */
export function reveal(cells: Cell[], i: number): Cell[] {
  const next = cells.map((c) => ({ ...c }));
  const todo = [i];
  while (todo.length) {
    const j = todo.pop()!;
    const c = next[j];
    if (c.open || c.flag) continue;
    c.open = true;
    if (!c.mine && !c.n) todo.push(...neighbours(j));
  }
  return next;
}

export const lost = (cells: Cell[]) => cells.some((c) => c.mine && c.open);
export const won = (cells: Cell[]) => cells.every((c) => c.mine || c.open);
