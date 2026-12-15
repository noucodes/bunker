import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const AVATARS = ["bunny", "cat", "ghost", "bear", "frog", "rice"] as const;
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

import { CHARACTERS, cleanOutfit, PETS, type Outfit } from "./outfits.ts";
import { COLS, drop, line, type Game } from "./arcade.ts";
import { STATIONS } from "./stations.ts";
import { GAMES, type Base } from "./games.ts";
import { clampToRing, COMBAT_MS, DEV_FIGHTERS, EMOTES, inRing, KO_MS, MAX_HP, PUNCH_BEHIND, PUNCH_COOLDOWN_MS, PUNCH_DAMAGE, PUNCH_REACH, PUNCH_WIDTH, RING_EXIT, SPECIAL_DAMAGE, SPECIAL_REACH } from "./ring.ts";

export type User = { id: string; name: string; avatar: string; char?: string; outfit?: Outfit; fighter?: string; pet?: string; wins?: number; won?: Record<string, number>; unlocked?: string[]; bio: string; tags: string[]; seen: number };
export type Item = {
  id: number;
  kind: "msg" | "post" | "idea" | "reply"; // idea = suggestion; reply = comment on a suggestion (parent = its id)
  userId: string;
  text: string;
  image: string | null; // mime type in storage (bytes live in data/images/<id>); "1"/null when sent to clients
  reactions: Record<string, string[]>; // emoji -> user ids
  at: number;
  votes?: string[]; // ideas only: user ids
  parent?: number; // replies only
};
type Track = { yt: string; title: string; by: string; dur?: number }; // dur: seconds, reported by the first browser that plays it
type Db = { rev: number; nextId: number; users: Record<string, User & { tokenHash: string }>; items: Item[]; radio?: { queue: Track[]; startedAt: number; station?: string } };

// ponytail: whole DB is one JSON file rewritten on every change. Fine for a group chat of tens of people;
// move to SQLite if the file passes a few MB or you run more than one server process.
const FILE = process.env.BUNKER_DB ?? path.join(process.cwd(), "data", "bunker.json");
const ONLINE_MS = 30_000;
const FEED_LIMIT = 200;
const IMAGES = path.join(path.dirname(FILE), "images");
const MAX_IMAGE = 14_000_000; // base64 chars, ~10MB file (GIFs are sent uncompressed)
const IMAGE_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export type Pos = { x: number; y: number; d: number; side: number; moving: boolean; sit: boolean; emote: string; t: number };
type Fighter = { hp: number; koUntil: number; punches: number; lastPunch: number; combatUntil: number };
const g = globalThis as unknown as { bunkerDb?: Db; bunkerV2?: boolean; bunkerPos?: Record<string, Pos>; bunkerFight?: Record<string, Fighter> };
// ponytail: office positions and boxing health live in memory only; a server restart resets them.
const positions = (g.bunkerPos ??= {});
const fighters = (g.bunkerFight ??= {});
const fighter = (id: string) => (fighters[id] ??= { hp: MAX_HP, koUntil: 0, punches: 0, lastPunch: 0, combatUntil: 0 });
function db(): Db {
  if (!g.bunkerDb) {
    g.bunkerDb = fs.existsSync(FILE)
      ? JSON.parse(fs.readFileSync(FILE, "utf8"))
      : { rev: 1, nextId: 1, users: {}, items: [] };
  }
  if (!g.bunkerV2) {
    g.bunkerV2 = true; // also covers a dev server that hot-reloaded with old data still in memory
    migrate(g.bunkerDb!);
  }
  return g.bunkerDb!;
}
function save(d: Db) {
  d.rev++;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(d));
  fs.renameSync(FILE + ".tmp", FILE); // atomic swap so a crash never leaves half a file
}

// Older data: images inlined as data URLs, and post "likes" instead of reactions.
function migrate(d: Db) {
  let changed = false;
  for (const i of d.items as (Item & { likes?: string[] })[]) {
    if (i.image?.startsWith("data:")) (i.image = writeImage(i.id, i.image)), (changed = true);
    if (i.likes) (i.reactions = i.likes.length ? { "❤️": i.likes } : {}), delete i.likes, (changed = true);
    i.reactions ??= {};
  }
  if (changed) save(d);
}
function writeImage(id: number, dataUrl: string) {
  const [, mime, b64] = dataUrl.match(/^data:([^;]+);base64,(.*)$/)!;
  fs.mkdirSync(IMAGES, { recursive: true });
  fs.writeFileSync(path.join(IMAGES, String(id)), Buffer.from(b64, "base64"));
  return mime;
}

const hash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
function str(v: unknown, max: number, field: string, required = false): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (required && !s) throw new Error(`${field} is required`);
  if (s.length > max) throw new Error(`${field} is too long (max ${max})`);
  return s;
}
function profile(input: Record<string, unknown>) {
  const avatar = String(input.avatar);
  if (!AVATARS.includes(avatar as (typeof AVATARS)[number])) throw new Error("Pick an avatar");
  const tags = Array.isArray(input.tags) ? input.tags : [];
  return {
    name: str(input.name, 24, "Name", true),
    avatar,
    bio: str(input.bio, 160, "About"),
    tags: tags.slice(0, 3).map((t) => str(t, 20, "Tag")).filter(Boolean),
  };
}

export function auth(token: unknown) {
  const h = hash(String(token ?? ""));
  const u = Object.values(db().users).find((u) => u.tokenHash === h);
  if (!u) throw new Error("Unknown user");
  u.seen = Date.now(); // ponytail: presence lives in memory only, not worth a disk write per poll
  return u;
}

export function createUser(input: Record<string, unknown>) {
  const d = db();
  const token = crypto.randomBytes(24).toString("base64url");
  const id = crypto.randomUUID();
  d.users[id] = { id, ...profile(input), seen: Date.now(), tokenHash: hash(token) };
  save(d);
  return { token, id };
}

export function updateUser(token: unknown, input: Record<string, unknown>) {
  Object.assign(auth(token), profile(input));
  save(db());
}

export function addItem(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  const kind = (["post", "idea", "reply"] as const).find((k) => k === input.kind) ?? "msg";
  const text = str(input.text, kind === "post" ? 4000 : 2000, "Text", kind === "idea" || kind === "reply");
  const dataUrl = input.image && (kind === "msg" || kind === "post") ? String(input.image) : null;
  const parent = Number(input.parent);
  if (kind === "reply" && db().items.find((i) => i.id === parent)?.kind !== "idea") throw new Error("Suggestion not found");
  if (dataUrl && (dataUrl.length > MAX_IMAGE || !IMAGE_RE.test(dataUrl))) throw new Error("Image must be a PNG/JPEG/WebP/GIF under 10MB");
  if (!text && !dataUrl) throw new Error("Nothing to send");
  const d = db();
  const id = d.nextId++;
  const image = dataUrl && writeImage(id, dataUrl);
  d.items.push({ id, kind, userId: u.id, text, image, reactions: {}, at: Date.now(), ...(kind === "idea" && { votes: [u.id] }), ...(kind === "reply" && { parent }) });
  save(d);
}

export function toggleVote(token: unknown, id: unknown) {
  const u = auth(token);
  const idea = db().items.find((i) => i.id === Number(id) && i.kind === "idea");
  if (!idea) throw new Error("Suggestion not found");
  const v = idea.votes ?? [];
  idea.votes = v.includes(u.id) ? v.filter((x) => x !== u.id) : [...v, u.id];
  save(db());
}

export function toggleReaction(token: unknown, id: unknown, emoji: unknown) {
  const u = auth(token);
  const e = String(emoji);
  if (!REACTIONS.includes(e)) throw new Error("Unknown reaction");
  const item = db().items.find((i) => i.id === Number(id));
  if (!item) throw new Error("Message not found");
  const who = item.reactions[e] ?? [];
  item.reactions[e] = who.includes(u.id) ? who.filter((x) => x !== u.id) : [...who, u.id];
  if (!item.reactions[e].length) delete item.reactions[e];
  save(db());
}

export function image(id: number) {
  const mime = db().items.find((i) => i.id === id)?.image;
  return mime ? { mime, bytes: fs.readFileSync(path.join(IMAGES, String(id))) } : null;
}

/** Office wardrobe: character + outfit, saved separately so profile edits never reset them. */
/**
 * Gift codes: data/gift-codes.json maps a code to the looks it unlocks, e.g. {"BNK-XXXX": ["knight", "samurai"]}.
 * Edited by hand; never sent to browsers. Codes are case-insensitive. 5 tries per 10 minutes per account.
 */
const tries = ((globalThis as unknown as { bunkerTries?: Record<string, number[]> }).bunkerTries ??= {});
export function redeem(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  const now = Date.now();
  const recent = (tries[u.id] ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= 5) throw new Error("Too many tries. Wait a few minutes.");
  tries[u.id] = [...recent, now];
  let codes: Record<string, string[]> = {};
  try {
    codes = JSON.parse(fs.readFileSync(path.join(path.dirname(FILE), "gift-codes.json"), "utf8"));
  } catch {}
  const code = String(input.code ?? "").trim().toUpperCase();
  const match = Object.entries(codes).find(([c]) => code && c.toUpperCase() === code);
  if (!match) throw new Error("That code doesn't work.");
  u.unlocked = [...new Set([...(u.unlocked ?? []), ...match[1].filter((f) => DEV_FIGHTERS.includes(f))])];
  save(db());
  return { unlocked: u.unlocked };
}
export function updateLook(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  if (!CHARACTERS.includes(String(input.char))) throw new Error("Pick a character");
  u.char = String(input.char);
  u.outfit = cleanOutfit(input.outfit);
  // unlocked looks only (gift codes); anything else (or "") goes back to normal
  if (u.unlocked?.includes(String(input.fighter))) u.fighter = String(input.fighter);
  else delete u.fighter;
  if (PETS.includes(String(input.pet)) && input.pet !== "none") u.pet = String(input.pet);
  else delete u.pet;
  save(db());
}

/** Office: where the caller's character stands. Coordinates are room pixels (see app/office.tsx). */
export function move(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  const num = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
  const f = fighter(u.id);
  const now = Date.now();
  if (f.koUntil > now) return; // knocked out: stay down
  const emote = EMOTES.includes(String(input.emote)) ? String(input.emote) : "";
  const d = num(input.d, 3);
  const side = d === 0 || d === 2 ? d : (positions[u.id]?.side ?? 0); // last left/right facing: what fighters show
  let at = { x: num(input.x, 2624), y: num(input.y, 300) }; // world: all the rooms side by side (= WORLD in app/office.tsx)
  const prev = positions[u.id];
  if (f.combatUntil > now && prev && inRing(prev) && !inRing(at)) at = clampToRing(at); // in combat: can't leave the ring
  positions[u.id] = { ...at, d, side, moving: input.moving === true, sit: input.sit === true, emote, t: now };
}

/**
 * Boxing: hit whoever is in the ring just in front of you. The server decides hits and damage,
 * using the positions it already has (they can lag a poll behind what each player sees).
 */
export function punch(token: unknown, input: Record<string, unknown> = {}) {
  const u = auth(token);
  if (input.x !== undefined) move(token, input); // the punch carries where you stand, so it can't race a separate move
  const p = positions[u.id];
  const me = fighter(u.id);
  const now = Date.now();
  if (!p || !inRing(p) || me.koUntil > now || now - me.lastPunch < PUNCH_COOLDOWN_MS) return { hits: [] };
  me.lastPunch = now;
  me.punches++;
  const fx = p.side === 2 ? -1 : 1; // fighters only face left/right, so punches go the way you're drawn
  const special = !!u.fighter && DEV_FIGHTERS.includes(u.fighter); // knight/samurai: longer reach, heavier hits
  const [reach, [lo, hi]] = special ? [SPECIAL_REACH, SPECIAL_DAMAGE] : [PUNCH_REACH, PUNCH_DAMAGE];
  const d = db();
  const hits: string[] = [];
  for (const [id, q] of Object.entries(positions)) {
    const them = d.users[id];
    if (id === u.id || !them || now - them.seen > ONLINE_MS || !inRing(q)) continue;
    const f = fighter(id);
    if (f.koUntil > now) continue;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const along = dx * fx;
    if (along < -PUNCH_BEHIND || along > reach || Math.abs(dy) > PUNCH_WIDTH) continue;
    f.hp = Math.max(0, f.hp - (lo + Math.floor(Math.random() * (hi - lo + 1))));
    hits.push(id);
    f.combatUntil = me.combatUntil = now + COMBAT_MS;
    if (f.hp === 0) {
      f.koUntil = now + KO_MS;
      f.combatUntil = me.combatUntil = 0; // fight's over: the winner can walk out
      q.emote = "";
      d.items.push({ id: d.nextId++, kind: "msg", userId: u.id, text: `🥊 K.O.! knocked out ${them.name}`, image: null, reactions: {}, at: now });
      save(d);
    }
  }
  return { hits };
}

/** A line from the house in the chat (game results, radio). */
function announce(d: Db, userId: string, text: string) {
  d.items.push({ id: d.nextId++, kind: "msg", userId, text, image: null, reactions: {}, at: Date.now() });
}

/**
 * Arcade: Connect Four between two members. Games live in memory (a restart ends them); wins are saved.
 * ops: new | join | drop (col) | leave | rematch
 */
const arcade = ((globalThis as unknown as { bunkerGames?: { next: number; games: Game[] } }).bunkerGames ??= { next: 1, games: [] });
const GAME_IDLE_MS = 15 * 60_000; // unfinished games nobody touched for this long are dropped
const GAME_SHOW_MS = 60_000; // finished games stay on screen this long
function tidyGames(now = Date.now()) {
  arcade.games = arcade.games.filter((g) => now - g.at < (g.winner === -1 ? GAME_IDLE_MS : GAME_SHOW_MS));
}
export function play(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  const d = db();
  const now = Date.now();
  tidyGames(now);
  const live = (g: Game) => g.winner === -1 && g.p.includes(u.id);
  const fresh = (p: Game["p"]): Game => ({ id: arcade.next++, p, board: Array(COLS * 6).fill(0), turn: 0, winner: -1, line: [], at: now });
  if (input.op === "new") {
    if (arcade.games.some(live)) throw new Error("Finish your current game first");
    arcade.games.push(fresh([u.id, null]));
    announce(d, u.id, "🕹️ wants a game of Connect Four. Find the arcade in the game room!");
    return save(d);
  }
  const g = arcade.games.find((x) => x.id === Number(input.id));
  if (!g) throw new Error("That game is over");
  const seat = g.p.indexOf(u.id);
  const finish = (winner: 0 | 1 | 2) => {
    g.winner = winner;
    g.at = now;
    if (winner === 2) return announce(d, u.id, `🕹️ Connect Four: ${d.users[g.p[0]]?.name} and ${d.users[g.p[1]!]?.name} drew`);
    const [w, l] = [g.p[winner]!, g.p[1 - winner]];
    d.users[w].wins = (d.users[w].wins ?? 0) + 1;
    announce(d, w, `🏆 beat ${l ? d.users[l]?.name : "nobody"} at Connect Four`);
  };
  switch (input.op) {
    case "join":
      if (g.p[1] || seat === 0) throw new Error("Can't join that game");
      if (arcade.games.some(live)) throw new Error("Finish your current game first");
      g.p[1] = u.id;
      g.at = now;
      return;
    case "drop": {
      if (g.winner !== -1 || !g.p[1]) throw new Error("Game isn't running");
      if (seat !== g.turn) throw new Error("Not your turn");
      const col = Number(input.col);
      if (!Number.isInteger(col) || col < 0 || col >= COLS) throw new Error("Bad column");
      const i = drop(g.board, col, seat + 1);
      if (i < 0) throw new Error("That column is full");
      g.at = now;
      const won = line(g.board, i);
      if (won) (g.line = won), finish(seat as 0 | 1);
      else if (g.board.every(Boolean)) finish(2);
      else return void (g.turn = (1 - seat) as 0 | 1);
      return save(d);
    }
    case "leave":
      if (seat < 0) return;
      if (g.winner === -1 && g.p[1]) {
        finish((1 - seat) as 0 | 1); // walking out of a running game is a forfeit
        save(d);
      }
      arcade.games = arcade.games.filter((x) => x !== g);
      return;
    case "rematch": {
      if (seat < 0 || g.winner === -1 || !g.p[1]) throw new Error("Can't rematch that");
      if (arcade.games.some(live)) throw new Error("Finish your current game first");
      arcade.games = arcade.games.filter((x) => x !== g);
      arcade.games.push(fresh([g.p[1 - seat]!, u.id])); // the other player moves first
      return;
    }
  }
  throw new Error("Unknown move");
}

/**
 * Game room tables (lib/games.ts): open a table, others join, the host starts, play, rematch.
 * Tables live in memory (a restart ends them); wins per game are saved on the user.
 * ops: create (game) | join | start | move (move) | leave | rematch
 */
type Table = { id: number; game: string; host: string; players: string[]; gone: string[]; state: Base | null; at: number; turnAt?: number; turnOf?: number };
/** Turn timer (card games): a turn left this long is played for them: draw, or take the stack. */
export const TURN_MS = 30_000;
const TIMED = new Set(["cards", "mercy"]);
const tableStore = ((globalThis as unknown as { bunkerTables?: { next: number; list: Table[] } }).bunkerTables ??= { next: 1, list: [] });
const TABLE_IDLE_MS = 30 * 60_000;
function tidyTables(now = Date.now()) {
  tableStore.list = tableStore.list.filter(
    (t) => t.gone.length < t.players.length && now - t.at < (t.state?.over ? GAME_SHOW_MS : TABLE_IDLE_MS),
  );
}
const seated = (t: Table, id: string) => t.players.includes(id) && !t.gone.includes(id);
/** Knocked out of a card game (No Mercy / Last Card `out` list): still watching, but free to play elsewhere. */
const knockedOut = (t: Table, id: string) => (t.state as { out?: unknown } | null)?.out instanceof Array && (t.state as unknown as { out: boolean[] }).out[t.players.indexOf(id)];
export function table(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  const d = db();
  const now = Date.now();
  tidyTables(now);
  timeouts(now);
  const busy = () => tableStore.list.some((t) => seated(t, u.id) && !t.state?.over && !knockedOut(t, u.id));
  const create = (game: string, players: string[]) => {
    const t: Table = { id: tableStore.next++, game, host: u.id, players, gone: [], state: null, at: now };
    tableStore.list.push(t);
    return t;
  };
  if (input.op === "create") {
    const def = GAMES[String(input.game)];
    if (!def) throw new Error("Unknown game");
    if (busy()) throw new Error("Finish or leave your current game first");
    create(String(input.game), [u.id]);
    announce(d, u.id, `${def.emoji} opened ${/^[aeiou]/i.test(def.name) ? "an" : "a"} ${def.name} table in the game room`);
    return save(d);
  }
  const t = tableStore.list.find((x) => x.id === Number(input.id));
  if (!t) throw new Error("That table is gone");
  const def = GAMES[t.game];
  const seat = t.players.indexOf(u.id);
  const finish = () => finishTable(d, t);
  t.at = now;
  switch (input.op) {
    case "join":
      if (t.state) throw new Error("That game already started");
      if (t.players.length >= def.max) throw new Error("That table is full");
      if (seat >= 0) return;
      if (busy()) throw new Error("Finish or leave your current game first");
      t.players.push(u.id);
      return;
    case "start":
      if (t.host !== u.id) throw new Error("Only the host can start");
      if (t.state) return;
      if (t.players.length < def.min) throw new Error(`Needs at least ${def.min} players`);
      t.state = def.init(t.players.length);
      return;
    case "move":
      if (!t.state || seat < 0 || t.gone.includes(u.id)) throw new Error("You're not playing at this table");
      {
        const was = (t.state as Base & { turn: number }).turn;
        def.move(t.state, seat, (input.move ?? {}) as Record<string, unknown>);
        if (seat === was) t.turnAt = now; // the player on turn acted: fresh clock, even if it's their turn again
      }
      if (t.state.over) finish();
      return;
    case "leave":
      if (seat < 0) return;
      if (!t.state) {
        t.players.splice(seat, 1);
        if (t.host === u.id && t.players.length) t.host = t.players[0];
        if (!t.players.length) tableStore.list = tableStore.list.filter((x) => x !== t);
        return;
      }
      {
        const st = t.state as Base & { turn: number; pending?: number };
        if (!st.over && TIMED.has(t.game) && st.turn === seat && (st.pending ?? 0) > 0) throw new Error("Take the stack first");
      }
      t.gone.push(u.id);
      if (!t.state.over && def.drop && t.players.length - t.gone.length >= 1 && t.players.length > 2) {
        // games that can carry on (card games): the leaver drops out, everyone else keeps playing
        def.drop(t.state, seat);
        if (t.state.over) finish();
        else (announce(d, u.id, `${def.emoji} left ${def.name}; the others play on`), save(d));
      } else if (!t.state.over) {
        // walking out ends the game: in a two-player game the other player wins
        Object.assign(t.state, { over: true, winners: t.players.length === 2 ? [1 - seat] : [] });
        if (t.players.length === 2) finish();
        else (announce(d, u.id, `${def.emoji} left ${def.name}, so the game ended`), save(d));
      }
      return;
    case "rematch": {
      if (seat < 0 || !t.state?.over) throw new Error("Can't rematch that");
      const back = t.players.filter((id) => !t.gone.includes(id));
      t.gone = [...t.players]; // the old table goes away
      const n = create(t.game, [u.id, ...back.filter((id) => id !== u.id)]);
      if (n.players.length >= def.min) n.state = def.init(n.players.length);
      return;
    }
  }
  throw new Error("Unknown move");
}
function finishTable(d: ReturnType<typeof db>, t: Table) {
  const def = GAMES[t.game];
  const winners = t.state!.winners.map((i) => t.players[i]);
  for (const id of winners) if (d.users[id]) d.users[id].won = { ...d.users[id].won, [t.game]: (d.users[id].won?.[t.game] ?? 0) + 1 };
  const names = winners.map((id) => d.users[id]?.name ?? "someone").join(", ");
  announce(d, winners[0] ?? t.host, winners.length ? `🏆 ${names} won ${def.name}` : `${def.emoji} ${def.name} ended in a draw`);
  save(d);
}
/** Run the turn timers: restart the clock when the turn moves on, and play out turns that ran past TURN_MS. */
function timeouts(now = Date.now()) {
  for (const t of tableStore.list) {
    const s = t.state as (Base & { turn: number }) | null;
    if (!s || s.over || !TIMED.has(t.game)) continue;
    if (t.turnOf !== s.turn || t.turnAt === undefined) Object.assign(t, { turnOf: s.turn, turnAt: now });
    if (now - t.turnAt! < TURN_MS) continue;
    const def = GAMES[t.game], who = s.turn;
    // "draw" takes a pending stack, or draws; No Mercy's draw-until-playable keeps the turn, so press it once more (draw 1 & pass)
    for (let k = 0; k < 2 && !s.over && s.turn === who; k++) {
      try {
        def.move(s, who, { op: "draw" });
      } catch {
        break;
      }
    }
    Object.assign(t, { turnOf: s.turn, turnAt: now, at: now });
    if (s.over) finishTable(db(), t);
  }
}
/** What one member may see of the tables: hidden cards / roles stay hidden. */
function tablesFor(me: string) {
  return tableStore.list.map((t) => {
    const seat = t.players.indexOf(me);
    const def = GAMES[t.game];
    const left = t.state && !t.state.over && TIMED.has(t.game) && t.turnAt !== undefined ? Math.max(0, Math.ceil((TURN_MS - (Date.now() - t.turnAt)) / 1000)) : null;
    return { id: t.id, game: t.game, host: t.host, players: t.players, gone: t.gone, started: !!t.state, left, state: t.state && (def.view ? def.view(t.state, seat) : t.state) };
  });
}

/**
 * Office radio: a shared YouTube queue. Everyone hears the same moment: clients seek to now - startedAt.
 * The first browser to load a song reports its length; from then on the server moves the queue on by the clock,
 * so one listener's broken player can't skip songs for everyone. When the queue is empty, the chosen
 * internet station (lib/stations.ts) plays.
 */
const GAP_MS = 1500; // breath between songs, and slack for slow listeners
const PLAY_ERROR_GRACE_MS = 10_000; // a song nobody could start within this long is dropped
/** Move past songs whose time is up. Returns true if anything changed. */
function advanceRadio(d: Db, now = Date.now()) {
  const r = d.radio;
  let changed = false;
  while (r?.queue[0]?.dur && now >= r.startedAt + r.queue[0].dur * 1000 + GAP_MS) {
    r.startedAt += r.queue[0].dur * 1000 + GAP_MS;
    r.queue.shift();
    changed = true;
  }
  if (changed && r && r.startedAt < now - 60_000) r.startedAt = now; // came back to a long-stale queue: start fresh
  return changed;
}
const YT_ID = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})|^([\w-]{11})$/;
export async function radio(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  const d = db();
  const r = (d.radio ??= { queue: [], startedAt: 0 });
  const now = Date.now();
  const next = () => (r.queue.shift(), (r.startedAt = now));
  advanceRadio(d, now);
  const head = r.queue[0];
  if (input.op === "add") {
    const m = String(input.url ?? "").trim().match(YT_ID);
    if (!m) throw new Error("Paste a YouTube link");
    const yt = m[1] ?? m[2];
    if (r.queue.length >= 30) throw new Error("The queue is full");
    if (r.queue.filter((t) => t.by === u.id).length >= 5) throw new Error("You have 5 songs queued already");
    if (r.queue.some((t) => t.yt === yt)) throw new Error("That song is already in the queue");
    // oEmbed checks the video exists and may be embedded, and gives the title
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${yt}`)}`, {
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (!res?.ok) throw new Error(res?.status === 401 || res?.status === 403 ? "That video can't be played outside YouTube" : "Couldn't find that video");
    const title = String(((await res.json()) as { title?: string }).title ?? "Untitled").slice(0, 100);
    if (!r.queue.length) r.startedAt = now;
    r.queue.push({ yt, title, by: u.id });
    announce(d, u.id, `📻 queued “${title}”`);
  } else if (input.op === "skip") {
    if (!r.queue.length) return;
    announce(d, u.id, `⏭️ skipped “${r.queue[0].title}”`);
    next();
  } else if (input.op === "ended") {
    return; // sent by pages loaded before the clock took over; harmless
  } else if (input.op === "dur") {
    // first report wins; only for the song that's playing
    const dur = Number(input.dur);
    if (!head || head.yt !== input.yt || head.dur || !(dur > 0 && dur < 4 * 3600)) return;
    head.dur = Math.round(dur);
  } else if (input.op === "error") {
    // only if nobody has managed to play it (no length reported) after a grace period
    if (!head || head.yt !== input.yt || head.dur || now - r.startedAt < PLAY_ERROR_GRACE_MS) return;
    announce(d, head.by, `📻 “${head.title}” can't be played here, moving on`);
    next();
  } else if (input.op === "station") {
    const st = STATIONS.find((x) => x.id === input.id);
    if ((st?.id ?? "") === (r.station ?? "")) return;
    if (st) r.station = st.id;
    else delete r.station;
    announce(d, u.id, st ? `📻 tuned the radio to ${st.name}` : "📻 turned the station off");
  } else throw new Error("Unknown radio action");
  save(d);
}

/**
 * Proximity voice: who has their mic on, and a small mailbox for WebRTC set-up messages (offer / answer / ICE).
 * The audio goes browser to browser; the server only hands these messages over on the next poll. Memory only.
 */
type Signal = { from: string; data: unknown };
const voiceStore = ((globalThis as unknown as { bunkerVoice?: { on: Record<string, number>; box: Record<string, Signal[]> } }).bunkerVoice ??= { on: {}, box: {} });
export function voice(token: unknown, input: Record<string, unknown>) {
  const u = auth(token);
  if (input.op === "on") voiceStore.on[u.id] = Date.now();
  else if (input.op === "off") delete voiceStore.on[u.id], delete voiceStore.box[u.id];
  else if (input.op === "signal") {
    const to = String(input.to);
    if (!voiceStore.on[u.id] || !voiceStore.on[to]) throw new Error("Voice is off");
    if (JSON.stringify(input.data ?? null).length > 20_000) throw new Error("Signal too big");
    const box = (voiceStore.box[to] ??= []);
    box.push({ from: u.id, data: input.data });
    if (box.length > 300) box.splice(0, box.length - 300); // a peer that stopped polling can't grow it forever
  } else throw new Error("Unknown voice action");
}

/** Full state only when something changed since `rev`; presence is always included. */
export function snapshot(token: unknown, rev: number) {
  const me = auth(token);
  const d = db();
  const now = Date.now();
  const online = Object.values(d.users).filter((u) => now - u.seen < ONLINE_MS).map((u) => u.id);
  const pos = Object.fromEntries(
    online.filter((id) => positions[id]).map((id) => {
      const p = positions[id];
      return [id, { x: p.x, y: p.y, d: p.d, side: p.side, sit: p.sit, emote: p.emote, moving: p.moving && now - p.t < 1500 }];
    }),
  );
  // boxing state for anyone in the ring or knocked out; health refills once you step outside
  const fight: Record<string, { hp: number; ko: boolean; punches: number; combat: boolean }> = {};
  for (const id of online) {
    const f = fighters[id];
    const p = positions[id];
    if (!f || !p) continue;
    if (f.koUntil && f.koUntil <= now) {
      // wake up outside the ropes
      Object.assign(f, { hp: MAX_HP, koUntil: 0 });
      Object.assign(p, { ...RING_EXIT, d: 3, moving: false, sit: false });
      pos[id] = { ...pos[id], ...RING_EXIT, d: 3, moving: false, sit: false };
    }
    if (!inRing(p) && f.hp < MAX_HP && !f.koUntil) f.hp = MAX_HP;
    if (inRing(p) || f.koUntil) fight[id] = { hp: f.hp, ko: f.koUntil > now, punches: f.punches, combat: f.combatUntil > now };
  }
  tidyGames(now);
  tidyTables(now);
  timeouts(now);
  const games = arcade.games;
  const tables = tablesFor(me.id);
  if (advanceRadio(d, now)) save(d);
  const voiceOn = online.filter((id) => voiceStore.on[id]);
  const signals = voiceStore.box[me.id] ?? [];
  delete voiceStore.box[me.id];
  if (rev === d.rev) return { me: me.id, rev, online, pos, fight, games, tables, now, voice: voiceOn, signals };
  return {
    me: me.id,
    rev: d.rev,
    online,
    pos,
    fight,
    games,
    tables,
    now, // server clock, so the radio can line up with startedAt
    voice: voiceOn,
    signals,
    radio: d.radio ?? { queue: [], startedAt: 0 },
    users: Object.values(d.users).map(({ tokenHash: _, ...u }) => u),
    // ponytail: suggestions + their comments are always sent in full; cap them too if they ever run into the thousands
    items: [...d.items.filter((i) => i.kind === "idea" || i.kind === "reply"), ...d.items.filter((i) => i.kind === "msg" || i.kind === "post").slice(-FEED_LIMIT)].map((i) => ({ ...i, image: i.image ? "1" : null })),
  };
}
