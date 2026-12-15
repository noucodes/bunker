// Snake rules (single player, runs in the browser). Shared with lib/snake.test.ts.
export const S = 16; // board is S x S
export type P = { x: number; y: number };
export type Dir = "up" | "down" | "left" | "right";
export const DIRS: Record<Dir, P> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

export const start = (): P[] => [{ x: 6, y: 8 }, { x: 5, y: 8 }, { x: 4, y: 8 }]; // head first

/** Move one cell. Eating the apple grows the snake by one; hitting a wall or itself ends the game. */
export function step(snake: P[], d: Dir, apple: P | null) {
  const h = { x: snake[0].x + DIRS[d].x, y: snake[0].y + DIRS[d].y };
  const ate = !!apple && h.x === apple.x && h.y === apple.y;
  const body = ate ? snake : snake.slice(0, -1); // the tail moves out of the way unless we grow
  const dead = h.x < 0 || h.y < 0 || h.x >= S || h.y >= S || body.some((p) => p.x === h.x && p.y === h.y);
  return { snake: dead ? snake : [h, ...body], ate, dead };
}

/** A random free cell for the apple, or null if the snake fills the board. */
export function spawnApple(snake: P[], rnd = Math.random): P | null {
  const taken = new Set(snake.map((p) => p.y * S + p.x));
  const free = Array.from({ length: S * S }, (_, i) => i).filter((i) => !taken.has(i));
  if (!free.length) return null;
  const i = free[Math.floor(rnd() * free.length)];
  return { x: i % S, y: Math.floor(i / S) };
}

export const speed = (len: number) => Math.max(60, 170 - (len - 3) * 5); // ms per step
