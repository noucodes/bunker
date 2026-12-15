"use client";

// Pixel office. Art: LimeZu "Modern Interiors" FREE version — non-commercial use only
// (public/office/LICENSE-LimeZu-ModernInteriors-Free.txt). Buy the full pack before any commercial use.
import { Emote, emoteOf } from "./emotes";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { CHARACTERS as CHARS, COLORS, DEFAULT_OUTFIT, HATS, PETS, type Outfit } from "@/lib/outfits";
import { clampToRing, COMBAT_MS, FACING, inRing, PUNCH_COOLDOWN_MS, RING_EXIT } from "@/lib/ring";
import { FIGHTERS } from "./fighters";
import { outfitSheet, type Kind } from "./outfit";
import { Pet, PetIcon } from "./fun";
import { GAMES } from "@/lib/games";

export type Pos = { x: number; y: number; d: number; side?: number; moving?: boolean; sit?: boolean; emote?: string };
export type Fight = { hp: number; ko: boolean; punches: number; combat?: boolean };
type Who = { id: string; name: string; char?: string; outfit?: Outfit; fighter?: string; pet?: string; unlocked?: string[] };
type FighterName = keyof typeof FIGHTERS;
type Anim = "idle" | "walk" | "punch" | "hurt" | "dead";
// In the ring everyone boxes as a teddy bear (red or blue, stable per person); devs can pick another fighter.
const fighterFor = (u: Who): FighterName =>
  u.fighter && u.fighter in FIGHTERS ? (u.fighter as FighterName) : [...u.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 2 ? "teddyBlue" : "teddy";
const ANIM_TIME: Record<Anim, [string, string]> = { idle: ["1s", "infinite"], walk: ["0.7s", "infinite"], punch: ["0.26s", "1"], hurt: ["0.26s", "1"], dead: ["0.8s", "1"] };

/** A boxer: 64x40 cell, feet on the bottom edge. Remounts per animation so one-shot animations restart. */
function Fighter({ name, anim, left, frame }: { name: FighterName; anim: Anim; left?: boolean; frame?: number }) {
  const f = FIGHTERS[name];
  const anims = f.anims as Partial<Record<Anim, number>>;
  const use: Anim = anims[anim] ? anim : "hurt"; // no death animation: fall over in the hurt pose
  const n = anims[use]!;
  const flip = (left ? -1 : 1) !== f.faces;
  return (
    <div
      key={use}
      className={frame === undefined ? "fighter" : ""}
      style={
        {
          width: 64,
          height: 40,
          background: `url(/office/fighters/${name}_${use}.png) ${frame === undefined ? 0 : -frame * 64}px 0 / ${n * 64}px 40px`,
          "--n": n,
          "--dur": ANIM_TIME[use][0],
          "--count": ANIM_TIME[use][1],
          transform: `${flip ? "scaleX(-1)" : ""} ${use !== anim ? "translateY(12px) rotate(-90deg)" : ""}`,
        } as React.CSSProperties
      }
    />
  );
}

const T = 16;
const W = 22 * T; // room size in art pixels; the server clamps positions to 1100x300
const H = 13 * T;
const WALL = 2 * T;
const SPEED = 70; // art px per second
const SPAWN: Pos = { x: 176, y: 46, d: 3 }; // just below the door
// The gym is a second room, right of the office. Walk out of the office's right edge (between DOOR.y0 and
// DOOR.y1) to get there; only the room you're in is shown.
const GYM_X = 400;
const GW = 14 * T;
const DOOR = { y0: 104, y1: 148 };
// The game room sits right of the gym in world coordinates, but you reach it through a doorway in the office's
// BOTTOM edge, and come in through the door in its top wall. (Keeps the office, gym and saved positions where they were.)
const GAME_X = GYM_X + GW + 48;
const GAMEW = 22 * T;
const ROOMS = [{ x0: 0, w: W }, { x0: GYM_X, w: GW }, { x0: GAME_X, w: GAMEW }];
const WORLD = GAME_X + GAMEW;
const roomOf = (x: number) => ROOMS.findLast((r) => x >= r.x0) ?? ROOMS[0];
export const roomName = (x = 0) => (x >= GAME_X ? "Game room" : x >= GYM_X ? "Gym" : "Office"); // page header
// Doorways: walk out of a room's right edge (`end`) and come in at another room's left edge (`next`), and back.
const LINKS = [{ end: W, next: GYM_X }];
const downDoor = (x: number) => x > 152 && x < 200; // office bottom edge → game room
const upDoor = (x: number) => x > GAME_X + 164 && x < GAME_X + 188; // game room top door → office
const DIR = { right: 0, up: 1, left: 2, down: 3 };

// [sheet, x, y, w, h, frames] — i = public/office/interiors.png (LimeZu, 16px),
// x = public/office/xmas.png, g = public/office/gym.png (our own art, scripts/make_xmas.py, make_gym.py).
// frames=2 twinkles between side-by-side frames.
const SHEET = { i: "interiors", x: "xmas", g: "gym", f: "fun" };
type Sprite = readonly [sheet: keyof typeof SHEET, x: number, y: number, w: number, h: number, frames?: number];
const SPRITE = {
  window: ["i", 147, 391, 25, 20],
  windowGray: ["i", 13, 423, 38, 25],
  door: ["i", 176, 387, 32, 28],
  worldMap: ["i", 160, 1065, 32, 19],
  paintingLake: ["i", 130, 362, 28, 13],
  rugRed: ["i", 114, 244, 60, 40],
  rugMuted: ["i", 48, 674, 48, 28],
  bookshelf: ["i", 80, 224, 32, 32],
  fireplace: ["i", 144, 1376, 32, 40],
  armchair: ["i", 177, 1304, 14, 15],
  plantBig: ["i", 167, 713, 18, 31],
  plantSmall: ["i", 193, 722, 14, 23],
  palm: ["i", 213, 704, 23, 31],
  sofaRed: ["i", 128, 288, 48, 26],
  coffeeTable: ["i", 117, 216, 38, 21],
  lampBlue: ["i", 192, 856, 15, 33],
  deskRow: ["i", 16, 577, 64, 23],
  deskBook: ["i", 82, 583, 28, 25],
  chairTeal: ["i", 1, 572, 14, 23],
  chairL: ["i", 98, 342, 13, 25],
  chairR: ["i", 113, 342, 13, 25],
  stool: ["i", 97, 209, 14, 14],
  drawers: ["i", 52, 885, 25, 21],
  globe: ["i", 209, 577, 13, 21],
  vase: ["i", 1, 1068, 15, 16],
  tree: ["x", 0, 0, 32, 28, 2],
  garland: ["x", 64, 0, 16, 5, 2],
  wreath: ["x", 96, 0, 16, 16],
  stocking: ["x", 112, 0, 8, 11],
  cane: ["x", 120, 0, 6, 12],
  presentRed: ["x", 64, 16, 12, 10],
  presentGreen: ["x", 76, 16, 10, 8],
  presentBlue: ["x", 86, 16, 14, 7],
  cabinet: ["f", 0, 0, 16, 25, 2],
  radio: ["f", 32, 0, 20, 10, 2],
  ringBack: ["g", 0, 0, 176, 128],
  ringFront: ["g", 0, 128, 176, 18],
  tChess: ["f", 84, 25, 32, 19],
  tDama: ["f", 0, 44, 32, 19],
  tTtt: ["f", 32, 44, 32, 19],
  tSnakes: ["f", 64, 44, 32, 19],
  tCards: ["f", 96, 44, 32, 19],
  tImposter: ["f", 0, 63, 32, 19],
} satisfies Record<string, Sprite>;

// Game room tables: sprite, top-left, and which game it opens (lib/games.ts).
const GAME_TABLES = [
  { s: "tChess", game: "chess", x: GAME_X + 40, y: 68 },
  { s: "tDama", game: "dama", x: GAME_X + 160, y: 68 },
  { s: "tTtt", game: "ttt", x: GAME_X + 280, y: 68 },
  { s: "tCards", game: "cards", x: GAME_X + 40, y: 150 },
  { s: "tSnakes", game: "snakes", x: GAME_X + 160, y: 150 },
  { s: "tImposter", game: "imposter", x: GAME_X + 280, y: 150 },
] as const;

// flat = hung on the wall or lying on the floor: never blocks, drawn under people. Later entries draw on top.
// z: draw-order override. seats: where a sitter's feet go, relative to the sprite, and which way they face
// (0 right, 2 left, 3 front). Facings match the pack's sitting poses; there is no "sitting, back to us" pose.
type Thing = { s: keyof typeof SPRITE; x: number; y: number; flat?: boolean; z?: number; seats?: [dx: number, dy: number, d: number][] };
const ROOM: Thing[] = [
  // wall
  { s: "window", x: 24, y: 8, flat: true },
  { s: "worldMap", x: 64, y: 7, flat: true },
  { s: "door", x: 160, y: 4, flat: true },
  { s: "wreath", x: 162, y: 6, flat: true },
  { s: "paintingLake", x: 214, y: 10, flat: true },
  { s: "windowGray", x: 254, y: 5, flat: true },
  ...Array.from({ length: W / T }, (_, i): Thing => ({ s: "garland", x: i * T, y: 0, flat: true })),
  // floor
  { s: "rugRed", x: 20, y: 100, flat: true },
  { s: "rugMuted", x: 248, y: 148, flat: true },
  { s: "fireplace", x: 108, y: 4 },
  { s: "stocking", x: 112, y: 20, flat: true, z: 45 }, // hung on the fireplace, so drawn just in front of it
  { s: "stocking", x: 122, y: 21, flat: true, z: 45 },
  { s: "stocking", x: 132, y: 20, flat: true, z: 45 },
  { s: "armchair", x: 92, y: 40, seats: [[7, 14, 3]] },
  { s: "armchair", x: 144, y: 40, seats: [[7, 14, 3]] },
  { s: "plantSmall", x: 196, y: 30 },
  { s: "bookshelf", x: 296, y: 22 },
  { s: "palm", x: 328, y: 26 },
  { s: "plantBig", x: 4, y: 28 },
  { s: "sofaRed", x: 26, y: 78, seats: [[13, 23, 3], [25, 23, 3], [40, 23, 3]] },
  { s: "coffeeTable", x: 31, y: 114 },
  { s: "lampBlue", x: 80, y: 70 },
  { s: "tree", x: 104, y: 74 },
  { s: "presentRed", x: 98, y: 96 },
  { s: "presentBlue", x: 124, y: 99 },
  { s: "presentGreen", x: 113, y: 101 },
  { s: "cane", x: 140, y: 92 },
  // desk chairs sit behind the desks so people face the room while working
  { s: "chairTeal", x: 207, y: 44, seats: [[7, 21, 3]] },
  { s: "chairTeal", x: 241, y: 44, seats: [[7, 21, 3]] },
  { s: "deskRow", x: 200, y: 60 },
  { s: "deskBook", x: 300, y: 70 },
  { s: "globe", x: 278, y: 64 },
  { s: "coffeeTable", x: 140, y: 150 },
  { s: "chairL", x: 124, y: 144, seats: [[7, 22, 0]] },
  { s: "chairR", x: 180, y: 144, seats: [[6, 22, 2]] },
  { s: "presentGreen", x: 154, y: 147 },
  { s: "stool", x: 258, y: 158, seats: [[7, 13, 3]] },
  { s: "stool", x: 282, y: 160, seats: [[7, 13, 3]] },
  { s: "drawers", x: 6, y: 180 },
  { s: "vase", x: 34, y: 186 },
  { s: "radio", x: 9, y: 173, flat: true, z: 202 }, // on the drawers: E or click to open the radio
  { s: "plantBig", x: 328, y: 172 },
  { s: "rugMuted", x: 152, y: 186, flat: true }, // doormat: walk down off the edge to the game room
  // gym (boxing rules in lib/ring.ts)
  { s: "window", x: GYM_X + 24, y: 8, flat: true },
  { s: "windowGray", x: GYM_X + 150, y: 5, flat: true },
  ...Array.from({ length: GW / T }, (_, i): Thing => ({ s: "garland", x: GYM_X + i * T, y: 0, flat: true })),
  { s: "ringBack", x: GYM_X + 36, y: 44, flat: true },
  { s: "ringFront", x: GYM_X + 36, y: 154, flat: true, z: 172 }, // front ropes: boxers inside stand behind them
  { s: "plantBig", x: GYM_X + 4, y: 28 },
  { s: "plantSmall", x: GYM_X + GW - 20, y: 180 },
  // game room: a table per game (E or click to play), chairs either side
  { s: "window", x: GAME_X + 24, y: 8, flat: true },
  { s: "paintingLake", x: GAME_X + 64, y: 10, flat: true },
  { s: "door", x: GAME_X + 160, y: 4, flat: true }, // back up to the office
  { s: "windowGray", x: GAME_X + 280, y: 5, flat: true },
  ...Array.from({ length: GAMEW / T }, (_, i): Thing => ({ s: "garland", x: GAME_X + i * T, y: 0, flat: true })),
  { s: "rugRed", x: GAME_X + 146, y: 96, flat: true },
  { s: "plantBig", x: GAME_X + 4, y: 28 },
  { s: "palm", x: GAME_X + GAMEW - 26, y: 26 },
  { s: "plantSmall", x: GAME_X + GAMEW - 20, y: 180 },
  { s: "bookshelf", x: GAME_X + 110, y: 22 },
  { s: "cabinet", x: GAME_X + 222, y: 15 }, // Connect Four arcade: E or click to play
  { s: "cabinet", x: GAME_X + 92, y: 15 }, // Blocks arcade
  ...GAME_TABLES.flatMap(({ s, x, y }): Thing[] => [
    { s: "chairL", x: x - 15, y: y - 8, seats: [[7, 22, 0]] },
    { s, x, y },
    { s: "chairR", x: x + 34, y: y - 8, seats: [[6, 22, 2]] },
  ]),
];
// window glass, for the snow outside
const GLASS = [
  { x: 26, y: 10, w: 21, h: 14 },
  { x: 256, y: 7, w: 34, h: 18 },
  { x: GYM_X + 26, y: 10, w: 21, h: 14 },
  { x: GYM_X + 152, y: 7, w: 34, h: 18 },
  { x: GAME_X + 26, y: 10, w: 21, h: 14 },
  { x: GAME_X + 282, y: 7, w: 34, h: 18 },
];

// Feet can't enter the lower part of solid furniture, the wall, or leave the room.
const SOLID = ROOM.filter((r) => !r.flat).map((r) => {
  const [, , , w, h] = SPRITE[r.s];
  const top = r.y + Math.floor(h * 0.55);
  return { x0: r.x, x1: r.x + w, y0: top, y1: r.y + h };
});
export function free(x: number, y: number) {
  if (y < WALL + 10 && !(upDoor(x) && y >= WALL)) return false;
  if (y > H - 3 && !(downDoor(x) && y <= H)) return false;
  const door = y > DOOR.y0 && y < DOOR.y1; // the doorways between the rooms
  const inside = ROOMS.some((r) => x >= r.x0 + 6 && x <= r.x0 + r.w - 6);
  if (!inside && !(door && LINKS.some((l) => (x > l.end - 6 && x <= l.end) || (x >= l.next && x < l.next + 6)))) return false;
  return !SOLID.some((b) => x > b.x0 - 3 && x < b.x1 + 3 && y > b.y0 && y < b.y1 + 2);
}

type Seat = { x: number; y: number; d: number; box: { x0: number; y0: number; x1: number; y1: number } };
const SEATS: Seat[] = ROOM.flatMap((r) => {
  const [, , , w, h] = SPRITE[r.s];
  return (r.seats ?? []).map(([dx, dy, d]) => ({ x: r.x + dx, y: r.y + dy, d, box: { x0: r.x, y0: r.y, x1: r.x + w, y1: r.y + h } }));
});
const SIT_REACH = 24; // how close you must be to sit down
// Things you use with E (or a click): where you stand to use them, and the box you can click.
const GADGETS = [
  { use: "arcade" as string, at: { x: GAME_X + 230, y: 46 }, box: { x0: GAME_X + 222, y0: 15, x1: GAME_X + 238, y1: 40 } },
  { use: "blocks", at: { x: GAME_X + 100, y: 46 }, box: { x0: GAME_X + 92, y0: 15, x1: GAME_X + 108, y1: 40 } },
  { use: "radio" as const, at: { x: 19, y: 188 }, box: { x0: 9, y0: 173, x1: 29, y1: 183 } },
];
const USE_REACH = 28;
GADGETS.push({ use: "leaderboard", at: { x: GAME_X + 259, y: 46 }, box: { x0: GAME_X + 242, y0: 6, x1: GAME_X + 276, y1: 28 } });
for (const t of GAME_TABLES) GADGETS.push({ use: t.game, at: { x: t.x + 16, y: t.y + 26 }, box: { x0: t.x, y0: t.y, x1: t.x + 32, y1: t.y + 19 } });
const SEATED_Z = 6; // sitters draw just above their chair, still under a desk in front of it
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** A free spot next to a seat, for standing back up. */
function standSpot(s: { x: number; y: number }) {
  for (const [dx, dy] of [[0, 10], [0, 16], [12, 4], [-12, 4], [0, 24], [18, 10], [-18, 10], [0, -10]])
    if (free(s.x + dx, s.y + dy)) return { x: s.x + dx, y: s.y + dy };
  return SPAWN;
}

// Chosen character, or a stable fallback for profiles made before the picker existed.
export const charFor = (u: Who) => u.char ?? CHARS[[...u.id].reduce((a, c) => a + c.charCodeAt(0), 0) % CHARS.length];

/** Sheet URL for a character in an outfit (plain sheet until the dressed one is ready). */
function useSheet(char: string, kind: Kind, outfit: Outfit = DEFAULT_OUTFIT) {
  const plain = `/office/${char}_${kind}.png`;
  const [url, setUrl] = useState(plain);
  const key = JSON.stringify([char, kind, outfit]);
  useEffect(() => {
    let live = true;
    outfitSheet(char, kind, outfit).then((u) => live && setUrl(u));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key covers char/kind/outfit
  }, [key]);
  return url;
}

/** Front-facing idle frame in an outfit, for the wardrobe. `scale` = px per art pixel. */
export function CharFace({ char, outfit, scale = 2 }: { char: string; outfit?: Outfit; scale?: number }) {
  const url = useSheet(char, "idle", outfit);
  return (
    <div
      className="pixel"
      style={{ width: 16 * scale, height: 32 * scale, background: `url(${url}) -${288 * scale}px 0 / ${384 * scale}px ${32 * scale}px` }}
      aria-hidden
    />
  );
}

function Person({ who, p, isMe, bubble, fight, punching, hurt, mic }: { who: Who; p: Pos; isMe: boolean; bubble?: string; fight?: Fight; punching?: boolean; hurt?: boolean; mic?: "on" | "talking" }) {
  const char = charFor(who);
  const idle = useSheet(char, "idle", who.outfit);
  const run = useSheet(char, "run", who.outfit);
  const side = useSheet(char, "sit", who.outfit);
  const front = useSheet(char, "sitf", who.outfit);
  // pick the sheet: sitting side-on (32px frames, mirrored for left), sitting front, walking, standing
  const look =
    p.sit && (p.d === 0 || p.d === 2)
      ? { url: side, fw: 32, d: 0, flip: p.d === 2 }
      : p.sit && p.d === 3
        ? { url: front, fw: 16, d: 0, flip: false }
        : { url: p.moving ? run : idle, fw: 16, d: p.d, flip: false };
  // dancing: spin through the four facings (the pack has no dance animation)
  const ko = !!fight?.ko;
  const ringed = inRing(p) || ko;
  // In the ring you're a fighter, not your office character. Devs who picked Knight/Samurai are that everywhere.
  const boxer = ringed || !!who.fighter;
  const lastSide = useRef(0);
  // fighters only face left/right: the server tracks the last side for others, we track our own
  if (p.d === 0 || p.d === 2) lastSide.current = p.d;
  else if (p.side !== undefined) lastSide.current = p.side;
  const anim: Anim = ko ? "dead" : hurt ? "hurt" : punching ? "punch" : p.moving ? "walk" : "idle";
  const dancing = p.emote === "dance" && !p.sit && !p.moving && !ko && !ringed;
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!dancing) return;
    const t = setInterval(() => setBeat((b) => b + 1), 230);
    return () => clearInterval(t);
  }, [dancing]);
  const d = dancing ? [3, 0, 1, 2][beat % 4] : look.d;
  const [lx, ly] = punching && !ko ? FACING[p.d].map((v) => v * 3) : [0, 0]; // lunge forward
  const icon = ko && !boxer ? "💫" : dancing ? "🎵" : "";
  return (
    <div
      className="absolute"
      style={{
        left: p.x - (boxer ? 32 : look.fw / 2),
        top: p.y - (boxer ? 38 : 30),
        width: boxer ? 64 : look.fw,
        zIndex: Math.round(p.y) + (p.sit ? SEATED_Z : 0),
        transition: isMe ? undefined : "left 0.25s linear, top 0.25s linear", // = office poll interval
      }}
    >
      {bubble && emoteOf(bubble) ? (
        <Emote key={bubble} name={emoteOf(bubble)!} size={16} className="card-in absolute bottom-[calc(100%+9px)] left-1/2 -ml-2" />
      ) : bubble && (
        <div className="absolute bottom-[calc(100%+9px)] left-1/2 w-max max-w-[90px] -translate-x-1/2 rounded-[3px] bg-cream px-[3px] py-[1.5px] text-[5px] leading-[1.25] font-medium wrap-anywhere text-ink">
          {bubble}
        </div>
      )}
      <div
        className={`absolute bottom-[calc(100%+1px)] left-1/2 -translate-x-1/2 rounded-[2px] px-[2px] text-[4.5px] leading-[1.4] font-semibold whitespace-nowrap ${
          isMe ? "bg-cream text-ink" : "bg-ink/80 text-cream"
        } ${mic === "talking" ? "outline outline-1 outline-green-400" : ""}`}
      >
        {mic ? "🎙" : ""}{who.name}
      </div>
      {icon && (
        <div className={`emote absolute text-[7px] leading-none ${boxer ? "top-[6px] left-[40px]" : "-top-[2px] left-[calc(100%-3px)]"}`} aria-label={ko ? "knocked out" : "dancing"}>
          {icon}
        </div>
      )}
      {boxer ? (
        <div className={dancing ? "dance" : ""} style={{ filter: hurt ? "brightness(1.4) sepia(1) saturate(6) hue-rotate(-40deg)" : undefined }}>
          <Fighter key={anim} name={fighterFor(who)} anim={anim} left={dancing ? beat % 2 === 1 : lastSide.current === 2} />
        </div>
      ) : (
      <div className={dancing ? "dance" : ""}>
        <div
          className="char"
          style={
            {
              "--d": d,
              "--fw": `${look.fw}px`,
              backgroundImage: `url(${look.url})`,
              animationDuration: p.moving ? "0.6s" : "1.2s",
              animationPlayState: ko ? "paused" : undefined,
              transform: `translate(${lx}px, ${ly}px) ${look.flip ? "scaleX(-1)" : ""} ${ko ? "translateY(10px) rotate(-90deg)" : ""}`,
              filter: hurt ? "brightness(1.4) sepia(1) saturate(6) hue-rotate(-40deg)" : undefined,
            } as React.CSSProperties
          }
        />
      </div>
      )}
      {fight && (
        <div className="absolute top-[calc(100%+1px)] left-1/2 h-[2px] w-[16px] -translate-x-1/2 bg-ink" title={`${fight.hp} HP`}>
          <div className="h-full" style={{ width: `${fight.hp}%`, background: fight.hp > 50 ? "#5ec46a" : fight.hp > 25 ? "#e5c04a" : "#e0564c" }} />
        </div>
      )}
    </div>
  );
}

/** Gift code box (G in the office). The server checks the code and limits guesses. */
function Redeem({ onRedeem, onDone }: { onRedeem: (code: string) => Promise<unknown>; onDone: (openWardrobe: boolean) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="space-y-3 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const r = (await onRedeem(code)) as { unlocked: string[] };
          setMsg({ ok: true, text: `Unlocked: ${r.unlocked.join(", ")}. Pick it in the Wardrobe.` });
        } catch (err) {
          setMsg({ ok: false, text: (err as Error).message || "That code doesn't work." });
        }
        setBusy(false);
      }}
    >
      <input
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="BNK-XXXX-XXXX"
        aria-label="Gift code"
        autoComplete="off"
        spellCheck={false}
        maxLength={40}
        className="w-full rounded-lg border-[1.5px] border-line bg-ink px-3 py-2 font-mono text-sm tracking-wider text-cream uppercase"
      />
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-green-300" : "text-red-300"}`}>
          {msg.text}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {msg?.ok ? (
          <button type="button" onClick={() => onDone(true)} className="rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white">
            Open wardrobe
          </button>
        ) : (
          <>
            <button type="button" onClick={() => onDone(false)} className="rounded-lg border-[1.5px] border-line px-4 py-2 text-sm">
              Cancel
            </button>
            <button className="rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white disabled:opacity-40" disabled={busy || !code.trim()}>
              Redeem
            </button>
          </>
        )}
      </div>
    </form>
  );
}

/** Character + outfit picker. Lives in the office (Wardrobe button). */
function Wardrobe({ who, onSave, onClose }: { who: Who; onSave: (look: { char: string; outfit: Outfit; fighter?: string; pet?: string }) => Promise<unknown>; onClose: () => void }) {
  const [char, setChar] = useState(charFor(who));
  const [outfit, setOutfit] = useState<Outfit>(who.outfit ?? DEFAULT_OUTFIT);
  const [fighter, setFighter] = useState(who.fighter ?? "");
  const [pet, setPet] = useState(who.pet ?? "none");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSave({ char, outfit, fighter, pet })
          .then(onClose)
          .catch(() => {});
        setBusy(false);
      }}
    >
      <div className="flex gap-5">
        <div className="grid shrink-0 place-items-center rounded-xl bg-ink px-5 py-3">
          <CharFace char={char} outfit={outfit} scale={4} />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-cream/70">Character</legend>
            <div className="flex flex-wrap gap-1.5">
              {CHARS.map((c) => (
                <label key={c} className="cursor-pointer rounded-lg border-[1.5px] border-line bg-ink px-1.5 pt-0.5 has-checked:border-cream has-focus-visible:outline-2">
                  <input type="radio" name="char" checked={char === c} onChange={() => setChar(c)} className="sr-only" aria-label={c} />
                  <CharFace char={c} outfit={outfit} />
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-xs font-medium text-cream/70">
            Headwear
            <select
              value={outfit.hat}
              onChange={(e) => setOutfit({ ...outfit, hat: e.target.value })}
              className="mt-1 block w-full rounded-lg border-[1.5px] border-line bg-ink px-2 py-1.5 text-sm text-cream capitalize"
            >
              {HATS.map((h) => (
                <option key={h} value={h}>
                  {h === "santa" ? "Santa hat" : h}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {(["shirt", "pants", "shoes"] as const).map((part) => (
        <div key={part} role="radiogroup" aria-label={part === "shoes" ? "Boots" : part}>
          <div className="mb-1 text-xs font-medium text-cream/70 capitalize">{part === "shoes" ? "Boots" : part}</div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(COLORS).map(([name, hex]) => (
              <label key={name} title={name} className="cursor-pointer rounded-full outline-offset-1 has-checked:outline-2 has-checked:outline-cream has-focus-visible:outline-2">
                <input type="radio" name={part} checked={outfit[part] === name} onChange={() => setOutfit({ ...outfit, [part]: name })} className="sr-only" aria-label={`${part} ${name}`} />
                <span
                  className="block size-6 rounded-full border-[1.5px] border-line"
                  style={{ background: hex || "repeating-linear-gradient(45deg, #555 0 3px, #888 3px 6px)" }}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <div role="radiogroup" aria-label="Pet">
        <div className="mb-1 text-xs font-medium text-cream/70">Pet <span className="text-cream/45">(follows you around)</span></div>
        <div className="flex flex-wrap gap-1.5">
          {PETS.map((k) => (
            <label key={k} title={k} className="grid h-10 w-12 cursor-pointer place-items-center rounded-lg border-[1.5px] border-line bg-ink has-checked:border-cream has-focus-visible:outline-2">
              <input type="radio" name="pet" checked={pet === k} onChange={() => setPet(k)} className="sr-only" aria-label={k} />
              <PetIcon kind={k} />
            </label>
          ))}
        </div>
      </div>
      {!!who.unlocked?.length && (
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-cream/70">
            Special look <span className="text-cream/45">(unlocked with a code · everywhere, not just the ring)</span>
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {[["", "Normal"], ...who.unlocked.map((f) => [f, f[0].toUpperCase() + f.slice(1)])].map(([f, label]) => (
              <label key={f} className="cursor-pointer rounded-lg border-[1.5px] border-line bg-ink px-1 pb-1 text-center text-[11px] has-checked:border-cream has-focus-visible:outline-2">
                <input type="radio" name="fighter" checked={fighter === f} onChange={() => setFighter(f)} className="sr-only" />
                <div className="pixel origin-top-left scale-150" style={{ width: 64, height: 40, marginBottom: 20, marginRight: 32 }}>
                  {f ? <Fighter name={f as FighterName} anim="idle" frame={0} /> : <div className="pl-6 pt-1"><CharFace char={char} outfit={outfit} scale={1} /></div>}
                </div>
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="rounded-lg border-[1.5px] border-line px-4 py-2 text-sm">
          Cancel
        </button>
        <button className="rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white disabled:opacity-40" disabled={busy}>
          Wear it
        </button>
      </div>
    </form>
  );
}

export function Office({
  me,
  people,
  pos,
  bubbles,
  fight,
  onMove,
  onPunch,
  onRedeem,
  onLook,
  onArcade,
  onRadio,
  onGame,
  voice,
  toolbar,
}: {
  me: string;
  people: Who[];
  pos: Record<string, Pos>;
  bubbles: Record<string, string>;
  fight: Record<string, Fight>;
  onMove: (p: Pos) => void;
  onPunch: (p: Pos) => Promise<{ hits?: string[] } | null>;
  onRedeem: (code: string) => Promise<unknown>;
  onLook: (look: { char: string; outfit: Outfit; fighter?: string; pet?: string }) => Promise<unknown>;
  onArcade: () => void;
  onRadio: () => void;
  onGame: (game: string) => void;
  /** proximity voice: who has their mic on, who is speaking right now */
  voice?: { on: string[]; talking: Set<string> };
  /** extra buttons for the top-right toolbar (the voice control) */
  toolbar?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLCanvasElement>(null);
  const wardrobe = useRef<HTMLDialogElement>(null);
  const [dressing, setDressing] = useState(false);
  const redeemBox = useRef<HTMLDialogElement>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [scale, setScale] = useState(2);
  const [mine, setMine] = useState<Pos>(() => (pos[me] && (pos[me].sit || free(pos[me].x, pos[me].y)) ? pos[me] : SPAWN));
  const keys = useRef(new Set<string>());
  const target = useRef<{ x: number; y: number } | null>(null);
  const pending = useRef<Seat | null>(null); // walking over to sit here
  const sitNow = useRef<"toggle" | Seat | null>(null); // asked to sit/stand on the next tick
  const emoteNow = useRef<string | null>(null); // asked to start/stop an emote on the next tick
  const punchNow = useRef(false);
  const onPunchRef = useRef(onPunch);
  onPunchRef.current = onPunch;
  const myKo = !!fight[me]?.ko;
  const koRef = useRef(myKo);
  koRef.current = myKo;
  // In combat (landed or took a hit recently): can't leave the ring. Server-enforced; tracked here too so it's instant.
  const combatUntil = useRef(0);
  if (fight[me]?.combat) combatUntil.current = Math.max(combatUntil.current, Date.now() + 300);
  const [locked, setLocked] = useState(false);
  const cur = useRef(mine);
  const others = useRef(pos);
  others.current = pos;
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const gadgetFns = useRef((use: string) => (use === "arcade" ? onArcade() : use === "radio" ? onRadio() : onGame(use)));
  gadgetFns.current = (use: string) => (use === "arcade" ? onArcade() : use === "radio" ? onRadio() : onGame(use));
  const self = people.find((u) => u.id === me);
  const room = roomOf(mine.x);

  // Punch / hit flashes, worked out from the punch counts and health in each poll.
  const [punching, setPunching] = useState<Set<string>>(new Set());
  const [hurt, setHurt] = useState<Set<string>>(new Set());
  const pulse = (set: typeof setPunching, id: string) => {
    set((s) => new Set(s).add(id));
    setTimeout(() => set((s) => (s.delete(id), new Set(s))), 260);
  };
  const lastFight = useRef(fight);
  useEffect(() => {
    for (const [id, f] of Object.entries(fight)) {
      const was = lastFight.current[id];
      if (was && f.punches > was.punches && id !== me) pulse(setPunching, id);
      if (was && f.hp < was.hp) {
        pulse(setHurt, id);
        if (id === me) combatUntil.current = Date.now() + COMBAT_MS;
      }
    }
    lastFight.current = fight;
  }, [fight, me]);

  // Woke up after a K.O.: the server put us outside the ring.
  const wasKo = useRef(myKo);
  useEffect(() => {
    if (wasKo.current && !myKo) {
      const p = { ...RING_EXIT, d: 3, sit: false, moving: false };
      cur.current = p;
      setMine(p);
      onMoveRef.current(p);
    }
    wasKo.current = myKo;
  }, [myKo]);

  // First visit: open the wardrobe so people pick a look.
  useEffect(() => {
    if (self && !self.char) setDressing(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);
  useEffect(() => {
    if (redeeming && !redeemBox.current?.open) redeemBox.current?.showModal();
    if (!redeeming) redeemBox.current?.close();
  }, [redeeming]);
  useEffect(() => {
    if (dressing && !wardrobe.current?.open) wardrobe.current?.showModal();
    if (!dressing) wardrobe.current?.close();
  }, [dressing]);

  // Static floor + wall, drawn once.
  useEffect(() => {
    const img = new Image();
    img.src = "/office/room.png";
    img.onload = () => {
      const c = bg.current?.getContext("2d");
      if (!c) return;
      for (let ty = 0; ty < H / T; ty++)
        for (let tx = 0; tx < WORLD / T; tx++) {
          const wall = ty < WALL / T;
          const sx = wall ? (tx % 3) * T : 176 + (tx % 3) * T; // wood wall / plain grey floor
          const sy = wall ? 208 + ty * T : 176 + (ty % 2) * T;
          c.drawImage(img, sx, sy, T, T, tx * T, ty * T, T, T);
        }
    };
  }, []);

  // Fit the room to the panel; half-step scales keep pixels reasonably even.
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setScale(Math.max(1, Math.floor(Math.min(el.clientWidth / W, el.clientHeight / H) * 2) / 2)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keyboard, click-to-walk and sitting.
  useEffect(() => {
    const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? "") || !!document.querySelector("dialog[open]");
    const down = (e: KeyboardEvent) => {
      if (typing()) return;
      if (e.key.toLowerCase() === "e") {
        sitNow.current = "toggle";
        return;
      }
      if (e.key.toLowerCase() === "f" || e.key === " ") {
        e.preventDefault();
        punchNow.current = true;
        return;
      }
      if (e.key.toLowerCase() === "g") {
        e.preventDefault(); // don't type the g into the code box
        keys.current.clear();
        setRedeeming(true);
        return;
      }
      if (e.key.toLowerCase() === "q") {
        emoteNow.current = "dance";
        return;
      }
      if (!/^(Arrow|[wasd]$)/i.test(e.key)) return;
      e.preventDefault();
      target.current = null;
      pending.current = null;
      keys.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);

    const taken = (s: Seat) => Object.entries(others.current).some(([id, o]) => id !== me && o.sit && dist(o, s) < 3);
    let raf = 0;
    let last = performance.now();
    let sent = 0;
    let wasMoving = false;
    let lastPunch = 0;
    let lockedNow = false;
    let side = 0; // last left/right facing, what our fighter shows
    const send = (p: Pos) => onMoveRef.current({ ...p, x: Math.round(p.x), y: Math.round(p.y) });
    const set = (p: Pos) => {
      cur.current = p;
      setMine(p);
    };
    const sit = (s: Seat) => {
      pending.current = null;
      target.current = null;
      set({ x: s.x, y: s.y, d: s.d, sit: true, moving: false });
      send(cur.current);
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = keys.current;
      let p = cur.current;
      if (koRef.current) {
        // knocked out: lie still until the server wakes us up
        k.clear();
        target.current = pending.current = null;
        sitNow.current = emoteNow.current = null;
        punchNow.current = false;
        raf = requestAnimationFrame(tick);
        return;
      }

      // Q / Dance button: start dancing, or stop
      const emote = emoteNow.current;
      emoteNow.current = null;
      if (emote) {
        set({ ...p, emote: p.emote === emote ? "" : emote });
        send(cur.current);
        p = cur.current;
      }
      // F / Space in the ring: throw a punch (the server decides who it hits)
      if (punchNow.current) {
        punchNow.current = false;
        if (inRing(p) && !p.sit && now - lastPunch > PUNCH_COOLDOWN_MS) {
          lastPunch = now;
          // the punch carries our position + facing (no race with a separate move); flash whoever it hit right away
          onPunchRef.current({ ...p, x: Math.round(p.x), y: Math.round(p.y), d: side }).then((r) => {
            r?.hits?.forEach((id) => pulse(setHurt, id));
            if (r?.hits?.length) combatUntil.current = Date.now() + COMBAT_MS;
          });
          pulse(setPunching, me);
        }
      }

      // E: stand up, or sit on the nearest free seat in reach
      const ask = sitNow.current;
      sitNow.current = null;
      const gadget = ask === "toggle" && !p.sit ? GADGETS.find((g) => dist(p, g.at) < USE_REACH) : undefined;
      if (gadget) {
        k.clear();
        gadgetFns.current(gadget.use);
      } else if (ask === "toggle" && p.sit) {
        set({ ...standSpot(p), d: 3, sit: false, moving: false });
        send(cur.current);
      } else if (ask) {
        const s = ask === "toggle" ? SEATS.filter((s) => !taken(s) && dist(p, s) < SIT_REACH).sort((a, b) => dist(p, a) - dist(p, b))[0] : ask;
        if (s && !taken(s)) sit(s);
      }
      p = cur.current;

      let dx = (k.has("arrowright") || k.has("d") ? 1 : 0) - (k.has("arrowleft") || k.has("a") ? 1 : 0);
      let dy = (k.has("arrowdown") || k.has("s") ? 1 : 0) - (k.has("arrowup") || k.has("w") ? 1 : 0);
      if (!dx && !dy && target.current) {
        const tx = target.current.x - p.x;
        const ty = target.current.y - p.y;
        if (Math.hypot(tx, ty) < 2) target.current = null;
        else [dx, dy] = [tx, ty];
      }
      const len = Math.hypot(dx, dy);
      // moving while seated: get up first
      if (len && p.sit) {
        set({ ...standSpot(p), d: p.d, sit: false, moving: false });
        p = cur.current;
      }
      let moving = false;
      if (len) {
        const step = SPEED * dt;
        const nx = p.x + (dx / len) * step;
        const ny = p.y + (dy / len) * step;
        const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIR.right : DIR.left) : dy > 0 ? DIR.down : DIR.up;
        const next = { x: free(nx, p.y) ? nx : p.x, y: free(p.x, ny) ? ny : p.y, d, sit: false }; // slide along walls
        if (inRing(p) && !inRing(next) && Date.now() < combatUntil.current) Object.assign(next, clampToRing(next)); // in combat: stay in
        moving = next.x !== p.x || next.y !== p.y;
        if (!moving) target.current = null; // walked into something
        // through a doorway: hop to the next room
        for (const l of LINKS) {
          if (next.x > l.end - 4 && next.x <= l.end) next.x = l.next + 12;
          else if (next.x >= l.next && next.x < l.next + 4) next.x = l.end - 12;
          else continue;
          break;
        }
        if (downDoor(next.x) && next.y > H - 2) Object.assign(next, { x: GAME_X + 176, y: WALL + 16 });
        else if (upDoor(next.x) && next.y < WALL + 6) Object.assign(next, { x: 176, y: H - 16 });
        if (roomOf(next.x).x0 !== roomOf(p.x).x0) target.current = pending.current = null;
        set({ ...next, moving });
      } else if (p.moving) {
        set({ ...p, moving: false });
      }
      // walking over to a chair: sit once close enough (or once we bump into it)
      const want = pending.current;
      if (want && (dist(cur.current, want) < SIT_REACH * 0.7 || (!target.current && dist(cur.current, want) < SIT_REACH + 8))) sit(want);
      else if (want && !target.current) pending.current = null;

      if ((moving && now - sent > 150) || (!moving && wasMoving)) {
        sent = now;
        send({ ...cur.current, moving });
      }
      wasMoving = moving;
      const isLocked = inRing(cur.current) && Date.now() < combatUntil.current;
      if (isLocked !== lockedNow) setLocked((lockedNow = isLocked));
      if (cur.current.d === 0 || cur.current.d === 2) side = cur.current.d;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    send({ ...cur.current, moving: false }); // announce where we spawned
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", blur);
    };
  }, [me]);

  return (
    <div ref={box} className="relative grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-ink p-3">
      <div
        className="relative shrink-0 cursor-pointer overflow-hidden rounded-sm border-[1.5px] border-line"
        style={{ width: room.w * scale, height: H * scale }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const at = { x: (e.clientX - r.left) / scale + room.x0, y: (e.clientY - r.top) / scale };
          const gadget = GADGETS.find((g) => at.x >= g.box.x0 && at.x <= g.box.x1 && at.y >= g.box.y0 && at.y <= g.box.y1);
          if (gadget) {
            keys.current.clear();
            return gadgetFns.current(gadget.use);
          }
          // clicked a chair? walk over and sit; anywhere else: walk there
          const seat = SEATS.filter((s) => at.x >= s.box.x0 && at.x <= s.box.x1 && at.y >= s.box.y0 && at.y <= s.box.y1).sort((a, b) => dist(at, a) - dist(at, b))[0];
          if (seat && dist(cur.current, seat) < SIT_REACH) sitNow.current = seat;
          else if (seat) {
            pending.current = seat;
            target.current = { x: seat.x, y: seat.y + 8 };
          } else {
            pending.current = null;
            target.current = at;
          }
        }}
        role="application"
        aria-label="Office room. Arrow keys or WASD to walk, E to sit or use the arcade and radio, Q to dance, F or Space to punch in the boxing ring, slash to chat. Click to walk or click a chair to sit."
      >
        <div className="pixel absolute top-0 left-0 origin-top-left" style={{ width: WORLD, height: H, transform: `scale(${scale}) translateX(${-room.x0}px)` }}>
          <canvas ref={bg} width={WORLD} height={H} className="absolute inset-0" />
          <div className="absolute z-[1] font-mono text-[6px] font-bold text-ink/50" style={{ left: W - 30, top: DOOR.y0 - 8 }}>GYM →</div>
          <div className="absolute z-[1] font-mono text-[6px] font-bold text-ink/50" style={{ left: GYM_X + 4, top: DOOR.y0 - 8 }}>← OFFICE</div>
          <div className="absolute font-mono text-[6px] leading-none font-bold text-ink/60" style={{ left: 162, top: H - 12, zIndex: 3 }}>GAMES ↓</div>
          {[...GAME_TABLES.map((t) => ({ x: t.x + 16, y: t.y + 20, name: GAMES[t.game].name })), { x: GAME_X + 230, y: 41, name: "Connect Four" }, { x: GAME_X + 100, y: 41, name: "Blocks" }].map((l) => (
            // painted on the floor: above the floor and rugs, under furniture and people
            <div key={l.name} className="absolute -translate-x-1/2 rounded-sm bg-ink/10 px-0.5 font-mono text-[5px] leading-[7px] font-bold whitespace-nowrap text-ink/60" style={{ left: l.x, top: l.y + 3, zIndex: 2 }}>
              {l.name}
            </div>
          ))}
          {/* leaderboard on the wall: E or click opens it */}
          <div className="absolute grid place-items-center rounded-[1px] border-2 border-[#7a5230] bg-[#2f4a3a] font-mono text-[5px] leading-none font-bold text-cream" style={{ left: GAME_X + 242, top: 6, width: 34, height: 22, zIndex: 1 }}>
            <span className="text-[8px]">🏆</span>WINS
          </div>
          <div className="absolute z-[1] font-mono text-[6px] font-bold text-ink/50" style={{ left: GAME_X + 162, top: 33 }}>↑ OFFICE</div>
          {ROOM.map((r, i) => {
            const [sheet, sx, sy, w, h, frames] = SPRITE[r.s] as Sprite;
            const at = (f: number) => `-${sx + f * w}px -${sy}px`;
            return (
              <div
                key={i}
                className={`absolute ${frames ? "twinkle" : ""}`}
                style={
                  {
                    left: r.x,
                    top: r.y,
                    width: w,
                    height: h,
                    zIndex: r.z ?? (r.flat ? 1 : r.y + h),
                    background: `url(/office/${SHEET[sheet]}.png) ${at(0)}`,
                    "--f0": at(0),
                    "--f1": at(1),
                    animationDelay: `${(i % 3) * -0.4}s`,
                  } as React.CSSProperties
                }
              />
            );
          })}
          {GLASS.map((g, i) => (
            <div key={`snow${i}`} className="snow absolute" style={{ left: g.x, top: g.y, width: g.w, height: g.h, zIndex: 2 }} />
          ))}
          {people.map((u) => {
            const isMe = u.id === me;
            const p = isMe ? mine : pos[u.id];
            return p ? (
              <Fragment key={u.id}>
              {u.pet && <Pet kind={u.pet} owner={p} />}
              <Person key={u.id} who={u} p={p} isMe={isMe} bubble={bubbles[u.id]} fight={fight[u.id]} punching={punching.has(u.id)} hurt={hurt.has(u.id)} mic={voice?.talking.has(u.id) ? "talking" : voice?.on.includes(u.id) ? "on" : undefined} />
              </Fragment>
            ) : null;
          })}
        </div>
      </div>

      <div className="absolute top-3 right-3 flex gap-2">
        {toolbar}
        <button
          onClick={(ev) => {
            emoteNow.current = "dance";
            ev.currentTarget.blur(); // so Space punches instead of pressing this again
          }}
          aria-pressed={mine.emote === "dance"}
          title="Dance (Q)"
          className="rounded-lg border-[1.5px] border-line bg-panel/90 px-3 py-1.5 text-sm font-semibold hover:border-cream/60 aria-pressed:border-cream aria-pressed:bg-cream aria-pressed:text-ink"
        >
          Dance
        </button>
        <button
          onClick={() => setDressing(true)}
          className="rounded-lg border-[1.5px] border-line bg-panel/90 px-3 py-1.5 text-sm font-semibold hover:border-cream/60"
        >
          Wardrobe
        </button>
      </div>
      {locked && !myKo && (
        <p role="status" className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 rounded-lg bg-red-900/85 px-3 py-1 text-xs font-semibold text-cream">
          In combat: you can&apos;t leave the ring yet
        </p>
      )}
      <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 font-mono text-[11px] text-cream/45">
        arrows / WASD walk · E sit or use (arcade, radio) · Q dance · F or Space to punch in the ring · / chat
      </p>

      <dialog
        ref={wardrobe}
        onClose={() => setDressing(false)}
        onClick={(e) => e.target === wardrobe.current && wardrobe.current.close()}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
      >
        <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
          <h2 className="font-semibold">Wardrobe</h2>
          <span className="font-mono text-[11px] text-cream/45">dress your digital self</span>
        </div>
        {dressing && self && <Wardrobe who={self} onSave={onLook} onClose={() => setDressing(false)} />}
      </dialog>

      <dialog
        ref={redeemBox}
        onClose={() => setRedeeming(false)}
        onClick={(e) => e.target === redeemBox.current && redeemBox.current.close()}
        className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
      >
        <div className="border-b-[1.5px] border-line px-5 py-3">
          <h2 className="font-semibold">Redeem a code</h2>
        </div>
        {redeeming && (
          <Redeem
            onRedeem={onRedeem}
            onDone={(open) => {
              setRedeeming(false);
              if (open) setDressing(true);
            }}
          />
        )}
      </dialog>
    </div>
  );
}
