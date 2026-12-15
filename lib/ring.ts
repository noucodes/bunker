// Boxing ring + emotes, shared by the server (rules, damage) and the client (drawing, keys).
// Coordinates are world art pixels: the gym room starts at x 400, right of the office
// (see app/office.tsx: the 176x128 ring sprite sits at x 436, y 44).
export const RING = { x0: 444, y0: 58, x1: 603, y1: 162 }; // where a boxer's feet can be
export const RING_EXIT = { x: 524, y: 190 }; // where you wake up after a K.O.
export const inRing = (p: { x: number; y: number }) => p.x >= RING.x0 && p.x <= RING.x1 && p.y >= RING.y0 && p.y <= RING.y1;

export const MAX_HP = 100;
export const KO_MS = 4000;
export const COMBAT_MS = 6000; // after landing or taking a hit you can't leave the ring for this long
/** Keep a point inside the ring (used while in combat). */
export const clampToRing = (p: { x: number; y: number }) => ({
  x: Math.min(RING.x1, Math.max(RING.x0, p.x)),
  y: Math.min(RING.y1, Math.max(RING.y0, p.y)),
});
export const PUNCH_COOLDOWN_MS = 350;
export const PUNCH_REACH = 28; // art px in front of you (a bit behind counts too, for overlapping boxers)
export const PUNCH_BEHIND = 4;
export const PUNCH_WIDTH = 12; // art px above/below your line
export const PUNCH_DAMAGE = [8, 14]; // random in range
// Gift-code looks hit farther and harder (sword reach).
export const SPECIAL_REACH = 38;
export const SPECIAL_DAMAGE = [12, 20];

export const EMOTES = ["dance"];
// Special looks. Everyone is a teddy bear in the ring (red or blue); a gift code (data/gift-codes.json) unlocks these.
export const DEV_FIGHTERS = ["knight", "samurai"];
/** Facing vectors for d = right, up, left, down */
export const FACING = [
  [1, 0],
  [0, -1],
  [-1, 0],
  [0, 1],
];
