// Connect Four rules, shared by the server (moves, wins) and the client (drawing the board).
export const COLS = 7;
export const ROWS = 6;
/** board[row * COLS + col]: 0 empty, 1 first player, 2 second player. Row 0 is the top. */
export type Game = { id: number; p: [string, string | null]; board: number[]; turn: 0 | 1; winner: -1 | 0 | 1 | 2; line: number[]; at: number };
// winner: -1 still playing, 0/1 that player won, 2 draw. line: the four winning cells.

/** Drop a piece in a column; returns the cell it landed in, or -1 if the column is full. */
export function drop(board: number[], col: number, piece: number) {
  for (let r = ROWS - 1; r >= 0; r--) {
    const i = r * COLS + col;
    if (!board[i]) return (board[i] = piece), i;
  }
  return -1;
}

/** The four-in-a-row through cell i, if there is one. */
export function line(board: number[], i: number) {
  const piece = board[i];
  const [r0, c0] = [Math.floor(i / COLS), i % COLS];
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [i];
    for (const s of [1, -1])
      for (let k = 1; k < 4; k++) {
        const [r, c] = [r0 + dr * k * s, c0 + dc * k * s];
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS || board[r * COLS + c] !== piece) break;
        cells.push(r * COLS + c);
      }
    if (cells.length >= 4) return cells;
  }
  return null;
}
