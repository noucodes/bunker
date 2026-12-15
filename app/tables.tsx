"use client";

// Game room: one dialog per game. Lobby (open a table / join) -> waiting room (host starts) -> the board.
import { useEffect, useRef, useState } from "react";
import { CharFace, charFor } from "./office";
import type { Outfit } from "@/lib/outfits";
import { Emote, emoteOf } from "./emotes";
import { Chess, type Square } from "chess.js";
import { cardVal, damaLegal, GAMES, isKing, JUMPS, MERCY_OUT, mercyPlayable, playable, side, type DamaS, type ImpS, type SnakeS, type TTT } from "@/lib/games";

type U = { id: string; name: string; avatar?: string; char?: string; outfit?: Outfit; wins?: number; won?: Record<string, number> };
type Call = (body: Record<string, unknown>) => Promise<unknown>;
type S = { turn: number; over: boolean; winners: number[] } & Record<string, unknown>;
export type TableView = { id: number; game: string; host: string; players: string[]; gone: string[]; started: boolean; left?: number | null; state: S | null };

export const SEAT_COLORS = ["#e5544a", "#4a86d8", "#f0b93c", "#45a66a", "#dc77a2", "#b07be0", "#e69545", "#4fc1c1", "#a0a0a0", "#ffffff", "#8fd14f", "#f08080"];
const btn = "shrink-0 whitespace-nowrap rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white disabled:opacity-40";
const ghost = "rounded-lg border-[1.5px] border-line px-4 py-2 text-sm hover:border-cream/60 disabled:opacity-40";

/** The table this member sits at for a game (running or just finished), if any. */
export const myTable = (tables: TableView[], me: string, game?: string) =>
  tables.filter((t) => (!game || t.game === game) && t.players.includes(me) && !t.gone.includes(me)).sort((a, b) => Number(done(a, me)) - Number(done(b, me)))[0];
/** Over, or I'm knocked out: a table I'm only watching, so a live one wins. */
const done = (t: TableView, me: string) => !!t.state?.over || !!(t.state?.out as boolean[] | undefined)?.[t.players.indexOf(me)];
/** Waiting on me? (my turn, or an imposter vote I haven't cast) */
export function needsMe(t: TableView, me: string) {
  const s = t.state, seat = t.players.indexOf(me);
  if (!s || s.over || seat < 0 || t.gone.includes(me)) return false;
  return s.turn === seat || (s.turn === -1 && (s.votes as (number | null)[])?.[seat] === null);
}

/** Leaderboard on the game room wall: top 5 per game, Connect Four (arcade, `wins`) included. */
export function Leaderboard({ open, onClose, me, users }: { open: boolean; onClose: () => void; me: string; users: Record<string, U> }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open) ref.current?.close();
  }, [open]);
  const all = Object.values(users);
  const wins = (u: U, g: string) => (g === "c4" ? u.wins ?? 0 : u.won?.[g] ?? 0);
  const boards = [...Object.entries(GAMES).map(([id, d]) => ({ id, title: `${d.emoji} ${d.name}` })), { id: "c4", title: "🕹️ Connect Four" }];
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
        <h2 className="font-semibold">🏆 Leaderboard</h2>
        <button onClick={() => ref.current?.close()} aria-label="Close" className="text-cream/60 hover:text-cream">✕</button>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        {boards.map((b) => {
          const top = all.filter((u) => wins(u, b.id) > 0).sort((x, y) => wins(y, b.id) - wins(x, b.id)).slice(0, 5);
          return (
            <section key={b.id} className="rounded-xl border-[1.5px] border-line p-3">
              <h3 className="mb-1.5 text-sm font-semibold">{b.title}</h3>
              {top.length ? (
                <ol className="space-y-0.5 text-sm">
                  {top.map((u, i) => (
                    <li key={u.id} className="flex justify-between">
                      <span><span className="font-mono text-cream/45">{i + 1}.</span> {u.id === me ? "You" : u.name}</span>
                      <span className="font-mono">{wins(u, b.id)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-cream/45">No wins yet.</p>
              )}
            </section>
          );
        })}
      </div>
    </dialog>
  );
}

/** A draw stack is on you: you can't walk out of it (mirrors the server rule in lib/db.ts). */
const stuck = (t: TableView, s: S | null | undefined, seat: number) => !!s && !s.over && s.turn === seat && Number(s.pending) > 0 && ["cards", "mercy"].includes(t.game);

export function GameDialog({ game, onClose, onSwitch, tables, me, users, call, chat, bubbles }: { game: string | null; onClose: () => void; onSwitch?: (game: string) => void; tables: TableView[]; me: string; users: Record<string, U>; call: Call; chat?: React.ReactNode; bubbles?: Record<string, string> }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (game && !ref.current?.open) ref.current?.showModal();
    if (!game) ref.current?.close();
  }, [game]);
  const def = game ? GAMES[game] : null;
  const act = (body: Record<string, unknown>) => call({ action: "table", ...body }).catch(() => {});
  const name = (id?: string) => (id === me ? "You" : (id && users[id]?.name) || "someone");
  const t = game ? myTable(tables, me, game) : undefined;
  const open = tables.filter((x) => x.game === game && !x.started && !x.players.includes(me));
  const running = tables.filter((x) => x.game === game && x.started && !x.state?.over).length;
  const best = game ? Object.values(users).filter((u) => u.won?.[game]).sort((a, b) => b.won![game] - a.won![game]).slice(0, 5) : [];
  const s = t?.state;
  const seat = t ? t.players.indexOf(me) : -1;

  let status = "";
  if (t && s) {
    if (s.over) status = s.winners.length === 0 ? "It's a draw." : s.winners.includes(seat) ? "You win! 🏆" : `${s.winners.map((i) => name(t.players[i])).join(", ")} won.`;
    else if (s.turn === -1) status = needsMe(t, me) ? "Your vote" : "Waiting for votes…";
    else status = (s.turn === seat ? "Your turn" : `${name(t.players[s.turn])}'s turn`) + (t.left != null ? ` · ${t.left}s` : "");
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className={`m-auto max-h-[calc(100dvh-2rem)] ${game === "mercy" ? "w-[min(66rem,calc(100%-2rem))]" : "w-[min(56rem,calc(100%-2rem))]"} overflow-y-auto rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream`}
    >
      {def && game && (
        <>
          <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
            <h2 className="font-semibold">{def.emoji} {def.name}</h2>
            {onSwitch && (game === "cards" || game === "mercy") && (
              <div className="ml-auto mr-3 flex rounded-lg border-[1.5px] border-line p-0.5 text-xs" role="group" aria-label="Card game mode">
                {(["cards", "mercy"] as const).map((g) => (
                  <button key={g} onClick={() => onSwitch(g)} aria-pressed={game === g} className={`rounded-md px-2.5 py-1 ${game === g ? "bg-cream font-semibold text-ink" : "text-cream/60 hover:text-cream"}`}>
                    {GAMES[g].emoji} {g === "cards" ? "Classic" : "No Mercy"}
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
          </div>
          {/* chat (and for No Mercy the how-to-play guide) sits beside the game, below it on narrow screens */}
          <div className="grid items-start gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            {!t ? (
              <>
                <p className="text-sm text-cream/60">{def.blurb} {def.min === def.max ? `${def.min} players.` : `${def.min}–${def.max} players.`}</p>
                <button onClick={() => act({ op: "create", game })} className={`${btn} w-full`}>Open a table</button>
                <div>
                  <h3 className="mb-1.5 font-mono text-[11px] tracking-widest text-cream/45 uppercase">Tables waiting for players</h3>
                  {open.length === 0 && <p className="text-sm text-cream/45">None yet. Open one and it&apos;s announced in chat.</p>}
                  {open.map((x) => (
                    <div key={x.id} className="flex items-center justify-between py-1 text-sm">
                      <span>{name(x.host)}&apos;s table <span className="text-cream/45">· {x.players.length}/{def.max}</span></span>
                      <button onClick={() => act({ op: "join", id: x.id })} disabled={x.players.length >= def.max} className={`${ghost} py-1`}>Join</button>
                    </div>
                  ))}
                  {running > 0 && <p className="mt-1 text-xs text-cream/40">{running} game{running > 1 ? "s" : ""} being played right now.</p>}
                </div>
              </>
            ) : !s ? (
              <>
                <h3 className="font-mono text-[11px] tracking-widest text-cream/45 uppercase">At the table · {t.players.length}/{def.max}</h3>
                <ul className="flex flex-wrap gap-2 text-sm">
                  {t.players.map((id) => (
                    <li key={id} className="flex items-center gap-2 rounded-2xl bg-[#24223f] py-1.5 pr-3 pl-1.5">
                      <Face id={id} users={users} size={38} /> {name(id)} {id === t.host && <span className="text-xs text-cream/45">host</span>}
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-cream/55">
                  {t.players.length < def.min ? `Waiting for ${def.min - t.players.length} more player${def.min - t.players.length > 1 ? "s" : ""}…` : t.host === me ? "Ready when you are." : `Waiting for ${name(t.host)} to start.`}
                </p>
                <div className="flex justify-end gap-2">
                  <button onClick={() => act({ op: "leave", id: t.id })} className={ghost}>Leave</button>
                  {t.host === me && <button onClick={() => act({ op: "start", id: t.id })} disabled={t.players.length < def.min} className={btn}>Start</button>}
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
<span role="status" className={`font-semibold ${needsMe(t, me) || (s.over && s.winners.includes(seat)) ? "text-cream" : "text-cream/60"}`}>{status}</span>
                </div>
                <Board game={game} s={s} seat={seat} t={t} name={name} users={users} bubbles={bubbles} move={(m) => act({ op: "move", id: t.id, move: m })} />
                <div className="flex justify-end gap-2">
                  {s.over && <button onClick={() => act({ op: "rematch", id: t.id })} className={btn}>Rematch</button>}
                  <button onClick={() => act({ op: "leave", id: t.id })} disabled={stuck(t, s, seat)} title={stuck(t, s, seat) ? "Take the stack first" : undefined} className={ghost}>{stuck(t, s, seat) ? `Take the +${s!.pending} first` : s.over ? "Leave table" : t.players.length === 2 ? "Give up" : def.drop ? "Leave game" : "Leave (ends the game)"}</button>
                </div>
              </>
            )}
            {best.length > 0 && (
              <div>
                <h3 className="mb-1.5 font-mono text-[11px] tracking-widest text-cream/45 uppercase">Most wins</h3>
                <ol className="space-y-0.5 text-sm">
                  {best.map((u, i) => (
                    <li key={u.id} className="flex justify-between">
                      <span><span className="font-mono text-cream/45">{i + 1}.</span> {name(u.id)}</span>
                      <span className="font-mono">{u.won![game]}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
          {/* fixed-height side column: chat fills it, the No Mercy guide takes at most ~35% and scrolls on its own */}
          <div className="flex h-[min(38rem,calc(100dvh-9rem))] min-w-0 flex-col gap-4 lg:sticky lg:top-0">
            {chat && <section aria-label="Chat" className="flex min-h-48 flex-1 flex-col overflow-hidden rounded-xl border-[1.5px] border-line">{chat}</section>}
            {game === "mercy" && <MercyManual />}
          </div>
          </div>
        </>
      )}
    </dialog>
  );
}

type BoardProps = { game: string; s: S; seat: number; t: TableView; name: (id?: string) => string; move: (m: Record<string, unknown>) => void; users?: Record<string, U>; bubbles?: Record<string, string> };
function Board(p: BoardProps) {
  switch (p.game) {
    case "ttt": return <TttBoard {...p} />;
    case "chess": return <ChessBoard {...p} />;
    case "dama": return <DamaBoard {...p} />;
    case "snakes": return <SnakesBoard {...p} />;
    case "cards": return <CardsBoard {...p} />;
    case "mercy": return <CardsBoard {...p} mercy />;
    case "imposter": return <ImposterBoard {...p} />;
  }
  return null;
}

/* ---------- shared look (same as Last Card): indigo table, flat colours, sprite seats ---------- */

const FELT = "rounded-3xl bg-[#24223f] p-3 shadow-[0_24px_48px_rgba(0,0,0,.45),inset_0_0_0_1px_rgba(255,255,255,.07)]";
const RED = "#e5544a", YELLOW = "#f0b93c", GREEN = "#45a66a", BLUE = "#4a86d8", ACCENT = "#8b7cf6", INK = "#1c1b2e";
const TXT = "︎"; // keeps ♟ ♚ etc. as text glyphs, not emoji

const FACE_Y = 17; // art pixel row of the middle of the head in a 16x32 character frame
/** Round sprite face with the turn ring (and turn timer when the game has one). */
export function Face({ id, users, turn, left, dim, size = 56 }: { id: string; users?: Record<string, U>; turn?: boolean; left?: number | null; dim?: boolean; size?: number }) {
  const zoom = Math.max(2, Math.round(size / 14));
  const ring = turn && left != null ? `conic-gradient(${left <= 10 ? "#ef5b5b" : ACCENT} ${(left / TURN_SECONDS) * 360}deg, rgba(255,255,255,.08) 0)` : turn ? ACCENT : "rgba(255,255,255,.08)";
  return (
    <span
      role={turn && left != null ? "timer" : undefined}
      aria-label={turn && left != null ? `${left} seconds left` : undefined}
      className={`relative grid shrink-0 place-items-center rounded-full ${dim ? "opacity-40 grayscale" : ""} ${turn ? "shadow-[0_0_24px_rgba(139,124,246,.45)]" : ""}`}
      style={{ background: ring, width: size, height: size }}
    >
      <span className="relative overflow-hidden rounded-full bg-[#1c1b2e]" style={{ width: size - 6, height: size - 6 }}>
        {/* their office sprite (char + outfit), zoomed so the head fills the circle; whole-number scale keeps the pixels crisp */}
        <span className="absolute left-1/2 -translate-x-1/2" style={{ top: (size - 6) / 2 - FACE_Y * zoom }}><CharFace char={charFor(users?.[id] ?? { id, name: "" })} outfit={users?.[id]?.outfit} scale={zoom} /></span>
      </span>
      {turn && left != null && <span className={`absolute -right-1 -bottom-1 min-w-5 rounded-full px-1 text-center text-[10px] leading-4 font-semibold text-white ${left <= 10 ? "bg-[#ef5b5b]" : "bg-[#8b7cf6]"}`}>{left}</span>}
    </span>
  );
}
/** What someone just said in chat, as a sticker or a speech bubble. */
const Said = ({ said, className = "" }: { said: string; className?: string }) =>
  emoteOf(said) ? (
    <Emote key={said} name={emoteOf(said)!} size={44} className={`card-in drop-shadow-lg ${className}`} />
  ) : (
    <div key={said} className={`card-in w-max max-w-36 rounded-xl rounded-bl-sm bg-white px-2 py-1 text-xs font-medium break-words text-[#1c1b2e] shadow-lg ${className}`}>{said}</div>
  );
const Pill = ({ children, className }: { children: React.ReactNode; className: string }) => <span className={`rounded-full px-1.5 text-[9px] leading-4 font-semibold tracking-wider ${className}`}>{children}</span>;

/** One player beside a board: face, name, a line about them, and whose move it is. */
function PlayerBar({ t, s, i, seat, name, users, bubbles, sub, compact }: BoardProps & { i: number; sub?: React.ReactNode; compact?: boolean }) {
  const id = t.players[i], turn = !s.over && s.turn === i, won = s.over && s.winners.includes(i), said = bubbles?.[id];
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Face id={id} users={users} turn={turn} left={turn ? t.left : null} dim={t.gone.includes(id)} size={46} />
      <div className="min-w-0">
        <div className={`flex items-center gap-1.5 truncate text-sm font-semibold ${turn ? "text-white" : "text-white/70"}`}>
          {name(id)} {won && <Pill className="bg-[#f0b93c] text-[#1c1b2e]">WINNER</Pill>}
        </div>
        {sub && <div className="text-[11px] text-white/45">{sub}</div>}
      </div>
      {said && <Said said={said} className="relative" />}
      {turn && !compact && <span className="ml-auto shrink-0 rounded-full bg-[#8b7cf6] px-2.5 py-0.5 text-[11px] font-semibold text-white">{i === seat ? "Your move" : "Thinking…"}</span>}
    </div>
  );
}
/** Two-player board: them on top, the board on the table, you underneath. */
function Duel(p: BoardProps & { sub: (i: number) => React.ReactNode; children: React.ReactNode }) {
  const me = Math.max(p.seat, 0);
  return (
    <div className="mx-auto w-full max-w-[25rem] space-y-3">
      <PlayerBar {...p} i={1 - me} sub={p.sub(1 - me)} />
      <div className={FELT}>{p.children}</div>
      <PlayerBar {...p} i={me} sub={p.sub(me)} />
    </div>
  );
}

/* ---------- tic-tac-toe ---------- */

const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const MARK = ["", "✕", "○"], MARK_COLOR = ["", RED, BLUE];
/** X and O drawn the same size and weight (the text glyphs don't match). */
const Mark = ({ v, className = "" }: { v: number; className?: string }) => (
  <svg viewBox="0 0 10 10" className={`size-[55%] ${className}`} fill="none" stroke={MARK_COLOR[v]} strokeWidth="1.6" strokeLinecap="round" aria-hidden>
    {v === 1 ? <path d="M2 2 8 8M8 2 2 8" /> : <circle cx="5" cy="5" r="3.2" />}
  </svg>
);
function TttBoard(p: BoardProps) {
  const st = p.s as unknown as TTT;
  const mine = !st.over && st.turn === p.seat;
  const win = TTT_LINES.find((l) => st.board[l[0]] && l.every((i) => st.board[i] === st.board[l[0]])) ?? [];
  return (
    <Duel {...p} sub={(i) => <span className="inline-flex items-center gap-1"><Mark v={i + 1} className="!size-3" /> plays {i ? "O" : "X"}</span>}>
      <div className="grid grid-cols-3 gap-2">
        {st.board.map((v, i) => (
          <button
            key={i}
            disabled={!mine || !!v}
            onClick={() => p.move({ i })}
            aria-label={`Square ${i + 1}${v ? ` ${MARK[v]}` : ""}`}
            className={`group grid aspect-square place-items-center rounded-2xl shadow-[inset_0_-4px_0_rgba(0,0,0,.25)] transition-colors enabled:hover:bg-[#3a3666] ${win.includes(i) ? "bg-[#4a4580]" : "bg-[#312e57]"}`}
          >
            {v ? <Mark v={v} className="card-in" /> : mine && <Mark v={p.seat + 1} className="opacity-0 group-hover:opacity-25" />}
          </button>
        ))}
      </div>
    </Duel>
  );
}

/* ---------- chess ---------- */

const GLYPH: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const LIGHT = "#e4e1f6", DARK = "#7d76c2"; // board squares, shared with dama
const PIECE_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function ChessBoard(p: BoardProps) {
  const { s, seat, move } = p;
  const fen = s.fen as string;
  const last = (s.last as string[]) ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const c = new Chess(fen);
  const color = seat === 1 ? "b" : "w";
  const mine = !s.over && s.turn === seat;
  const legal = sel ? c.moves({ square: sel as Square, verbose: true }) : [];
  const targets = legal.map((m) => m.to as string);
  // castling: clicking the rook works too (king side = h-file rook, queen side = a-file rook)
  const castleVia = (sq: string) => legal.find((m) => m.to[1] === sq[1] && ((m.flags.includes("k") && sq[0] === "h") || (m.flags.includes("q") && sq[0] === "a")));
  const rows = c.board(); // rank 8 first
  const order = seat === 1 ? [...rows].reverse().map((r) => [...r].reverse()) : rows; // your pieces at the bottom
  // material each side has taken, for the line under each name
  const left = { w: 0, b: 0 };
  for (const cell of rows.flat()) if (cell) left[cell.color] += PIECE_VAL[cell.type];
  const sub = (i: number) => {
    const lead = i === 0 ? left.w - left.b : left.b - left.w;
    return <>{i === 0 ? "White" : "Black"}{lead > 0 && <span className="ml-1.5 text-white/70">+{lead}</span>}{c.inCheck() && !s.over && s.turn === i && <span className="ml-1.5 font-semibold text-[#ef5b5b]">check</span>}</>;
  };
  return (
    <Duel {...p} sub={sub}>
      <div className="grid aspect-square grid-cols-8 overflow-hidden rounded-2xl">
        {order.flat().map((cell, k) => {
          const r = Math.floor(k / 8), f = k % 8;
          const file = seat === 1 ? 7 - f : f, rank = seat === 1 ? r + 1 : 8 - r;
          const name = "abcdefgh"[file] + rank;
          const dark = (file + rank) % 2 === 1; // a1 is dark
          const castle = castleVia(name);
          const isTarget = targets.includes(name) || !!castle;
          return (
            <button
              key={name}
              aria-label={`${name}${cell ? ` ${cell.color === "w" ? "white" : "black"} ${cell.type}` : ""}`}
              onClick={() => {
                if (!mine) return;
                if (sel && isTarget) return setSel(null), move({ from: sel, to: castle?.to ?? name });
                setSel(cell?.color === color ? name : null);
              }}
              className="relative grid aspect-square place-items-center text-[min(7vw,2.2rem)] leading-none"
              style={{ background: dark ? DARK : LIGHT }}
            >
              {(sel === name || last.includes(name)) && <span className="absolute inset-0" style={{ background: sel === name ? "rgba(240,185,60,.75)" : "rgba(240,185,60,.38)" }} />}
              {f === 0 && <span className="absolute top-0.5 left-1 text-[9px] font-semibold" style={{ color: dark ? LIGHT : DARK }}>{rank}</span>}
              {r === 7 && <span className="absolute right-1 bottom-0 text-[9px] font-semibold" style={{ color: dark ? LIGHT : DARK }}>{"abcdefgh"[file]}</span>}
              {cell && (
                <span className="relative" style={{ color: cell.color === "w" ? "#fff" : INK, textShadow: cell.color === "w" ? `0 2px 0 ${INK}, 0 0 2px ${INK}, 0 0 1px ${INK}` : "0 2px 0 rgba(0,0,0,.25), 0 0 1px rgba(255,255,255,.6)" }}>
                  {GLYPH[cell.type] + TXT}
                </span>
              )}
              {isTarget && <span className={`absolute rounded-full ${cell ? "inset-1 border-4 border-[#1c1b2e]/35" : "size-3 bg-[#1c1b2e]/35"}`} />}
            </button>
          );
        })}
      </div>
    </Duel>
  );
}

/* ---------- dama ---------- */

function DamaBoard(p: BoardProps) {
  const { seat, move } = p;
  const st = p.s as unknown as DamaS;
  const [sel, setSel] = useState<number | null>(null);
  const mine = !st.over && st.turn === seat;
  const legal = mine ? damaLegal(st, seat) : {};
  const from = st.chain >= 0 ? st.chain : sel;
  const targets = from !== null && legal[from] ? legal[from].map((h) => h.to) : [];
  const cells = Array.from({ length: 64 }, (_, k) => (seat === 1 ? 63 - k : k)); // your side at the bottom
  const count = (sd: number) => st.board.filter((v) => v > 0 && side(v) === sd).length;
  const mustJump = mine && Object.values(legal).some((h) => h[0]?.cap >= 0);
  return (
    <Duel {...p} sub={(i) => <>{i === 0 ? "Red" : "White"} · {count(i)} pieces{mustJump && i === seat && <span className="ml-1.5 font-semibold text-[#f0b93c]">{st.chain >= 0 ? "keep jumping" : "must capture"}</span>}</>}>
      <div className="grid aspect-square grid-cols-8 overflow-hidden rounded-2xl">
        {cells.map((i) => {
          const v = st.board[i];
          const dark = ((i >> 3) + (i & 7)) % 2 === 1;
          const canMove = i in legal;
          const red = side(v) === 0;
          return (
            <button
              key={i}
              disabled={!dark}
              aria-label={`square ${i}`}
              onClick={() => {
                if (from !== null && targets.includes(i)) return setSel(null), move({ from, to: i });
                setSel(canMove ? i : null);
              }}
              className="relative grid aspect-square place-items-center"
              style={{ background: dark ? DARK : LIGHT }}
            >
              {(from === i || (st.last?.includes(i) && dark)) && <span className="absolute inset-0" style={{ background: from === i ? "rgba(240,185,60,.75)" : "rgba(240,185,60,.35)" }} />}
              {v > 0 && (
                <span
                  className={`relative grid size-[68%] place-items-center rounded-full text-base font-bold transition-transform ${canMove && st.chain < 0 ? "outline-2 outline-offset-2 outline-white/70" : ""} ${from === i ? "-translate-y-0.5" : ""}`}
                  style={{ background: red ? RED : "#f4f2fc", color: red ? "#fff" : INK, boxShadow: `0 3px 0 ${red ? "#9c3029" : "#4b4590"}, inset 0 0 0 3px rgba(255,255,255,.22), inset 0 0 0 5px ${red ? "#c9463d" : "#dcd8ef"}` }}
                >
                  {isKing(v) ? "♛" + TXT : ""}
                </span>
              )}
              {targets.includes(i) && <span className="absolute size-3 rounded-full bg-white/70 shadow" />}
            </button>
          );
        })}
      </div>
    </Duel>
  );
}

/* ---------- snakes & ladders ---------- */

/** Square n (1-100) -> column / row on screen (row 0 at the top), snaking left-right. */
function cellXY(n: number) {
  const r = Math.floor((n - 1) / 10), c = (n - 1) % 10;
  return { col: r % 2 === 0 ? c : 9 - c, row: 9 - r };
}
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function SnakesBoard(p: BoardProps) {
  const { seat, t, name, move } = p;
  const st = p.s as unknown as SnakeS;
  const mine = !st.over && st.turn === seat;
  const center = (n: number) => { const { col, row } = cellXY(n); return [col * 10 + 5, row * 10 + 5]; };
  return (
    <div className="mx-auto w-full max-w-[25rem] space-y-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {t.players.map((_, i) => <PlayerBar key={i} {...p} i={i} compact sub={<span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: SEAT_COLORS[i] }} />{st.pos[i] ? `square ${st.pos[i]}` : "not on the board yet"}</span>} />)}
      </div>
      <div className={FELT}>
        <div className="relative aspect-square overflow-hidden rounded-2xl">
          <div className="grid size-full grid-cols-10">
            {Array.from({ length: 100 }, (_, k) => {
              const row = Math.floor(k / 10), col = k % 10;
              const r = 9 - row, n = r * 10 + (r % 2 === 0 ? col : 9 - col) + 1;
              return (
                <div key={n} className="relative text-[8px] leading-none font-semibold text-white/30" style={{ background: n === 100 ? "#5a4a1f" : (row + col) % 2 ? "#2a274b" : "#332f5c" }}>
                  <span className="absolute top-0.5 left-0.5">{n === 100 ? "🏁" : n}</span>
                </div>
              );
            })}
          </div>
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
            {Object.entries(JUMPS).map(([a, b]) => {
              const [x1, y1] = center(Number(a)), [x2, y2] = center(b);
              if (b > Number(a)) {
                // ladder: two rails and rungs
                const len = Math.hypot(x2 - x1, y2 - y1), nx = ((y1 - y2) / len) * 2.2, ny = ((x2 - x1) / len) * 2.2;
                const rungs = Math.max(2, Math.round(len / 5));
                return (
                  <g key={a} stroke={GREEN} strokeWidth="1" strokeLinecap="round">
                    <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} />
                    <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} />
                    {Array.from({ length: rungs }, (_, k) => {
                      const f = (k + 0.5) / rungs, x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f;
                      return <line key={k} x1={x + nx} y1={y + ny} x2={x - nx} y2={y - ny} strokeWidth="0.8" />;
                    })}
                  </g>
                );
              }
              // snake: a fat curve with a head
              const d = `M${x1} ${y1} Q${(x1 + x2) / 2 + 9} ${(y1 + y2) / 2 - 4} ${x2} ${y2}`;
              return (
                <g key={a} fill="none" strokeLinecap="round">
                  <path d={d} stroke="#9c3029" strokeWidth="3.4" />
                  <path d={d} stroke={RED} strokeWidth="2.4" />
                  <path d={d} stroke="#f07a70" strokeWidth="0.7" strokeDasharray="1.2 2" />
                  <circle cx={x1} cy={y1} r="2.4" fill={RED} stroke="#9c3029" strokeWidth="0.6" />
                  <circle cx={x1 - 0.8} cy={y1 - 0.6} r="0.45" fill="#fff" />
                  <circle cx={x1 + 0.8} cy={y1 - 0.6} r="0.45" fill="#fff" />
                </g>
              );
            })}
            {st.pos.map((n, i) => {
              if (!n) return null;
              const [x, y] = center(n);
              return <circle key={i} cx={x + (i % 2) * 3.4 - 1.7} cy={y + (i > 1 ? 3.4 : 0) - 1.7} r="2.7" fill={SEAT_COLORS[i]} stroke="#fff" strokeWidth="0.7" style={{ transition: "cx .4s, cy .4s" }} />;
            })}
          </svg>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {/* the last roll, as a die */}
        <span className="grid size-12 shrink-0 grid-cols-3 grid-rows-3 place-items-center rounded-xl bg-white p-1.5 shadow-[0_4px_0_#a9a3c9]" aria-label={st.last ? `Rolled ${st.last.roll}` : "No roll yet"}>
          {Array.from({ length: 9 }, (_, k) => <i key={k} className={`size-2 rounded-full ${st.last && PIPS[st.last.roll].includes(k) ? "bg-[#1c1b2e]" : ""}`} />)}
        </span>
        <span className="min-w-0 flex-1 text-sm text-white/60">
          {st.last
            ? `${name(t.players[st.last.seat])} rolled ${st.last.roll}: ${st.last.from || "start"} → ${st.last.to}${JUMPS[st.last.from + st.last.roll] ? (st.last.to > st.last.from + st.last.roll ? " 🪜 ladder!" : " 🐍 snake!") : st.last.to === st.last.from ? " (need an exact roll)" : ""}`
            : "Everyone starts off the board."}
        </span>
        <button onClick={() => move({})} disabled={!mine} className={btn}>Roll</button>
      </div>
    </div>
  );
}

/* ---------- Last Card ---------- */

const CARD_BG: Record<string, string> = { r: "#e5544a", y: "#f0b93c", g: "#45a66a", b: "#4a86d8" };
const COLOR_NAME: Record<string, string> = { r: "red", y: "yellow", g: "green", b: "blue" };
const WILD_NAME: Record<string, string> = { W: "wild", W4: "wild draw four", WR4: "wild reverse draw four", W6: "wild draw six", W10: "wild draw ten", WC: "colour roulette" };
const VAL_NAME: Record<string, string> = { S: "skip", R: "reverse", "+": "draw two", "+2": "draw two", "+4": "draw four", A: "skip everyone", D: "discard all" };
/* Flat, minimal cards: solid colour, thin inner frame, big centre mark and a small corner index. */
const FACE: Record<string, string> = { S: "⊘", R: "⇄", "+": "+2", A: "»", D: "ALL", W: "", W4: "+4", WR4: "⇄+4", W6: "+6", W10: "+10", WC: "?" };
const face = (c: string) => FACE[cardVal(c)] ?? cardVal(c);
const WILD_RING = "conic-gradient(#e5544a 0 25%, #f0b93c 0 50%, #45a66a 0 75%, #4a86d8 0)";
function Card({ c, onClick, disabled, small, className = "", style }: { c: string; onClick?: () => void; disabled?: boolean; small?: boolean; className?: string; style?: React.CSSProperties }) {
  const wild = c[0] === "W", f = face(c);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={wild ? WILD_NAME[c] : `${COLOR_NAME[c[0]]} ${VAL_NAME[cardVal(c)] ?? cardVal(c)}`}
      className={`${className.includes("absolute") ? "" : "relative"} grid shrink-0 place-items-center overflow-hidden rounded-[10px] font-semibold text-white shadow-[0_4px_12px_rgba(0,0,0,.35)] transition-transform duration-150 disabled:cursor-default ${small ? "h-[60px] w-[42px]" : "h-20 w-14"} ${className}`}
      style={{ background: wild ? "#232136" : CARD_BG[c[0]], ...style }}
    >
      <span className="absolute inset-[3px] rounded-[7px] border border-white/25" />
      {wild && <span className={`absolute rounded-full ${f ? "top-[16%] size-[40%]" : "size-[58%]"}`} style={{ background: WILD_RING }} />}
      {f && <span className={`relative leading-none ${wild ? "mt-[55%] text-xs" : f.length > 1 ? (small ? "text-sm" : "text-lg") : small ? "text-xl" : "text-[26px]"}`}>{f}</span>}
      {!wild && <span className="absolute top-[5px] left-[6px] text-[8px] leading-none text-white/80">{f}</span>}
    </button>
  );
}
/** Face-down card: indigo with a faint diagonal weave. */
const CardBack = ({ className = "", style }: { className?: string; style?: React.CSSProperties }) => (
  <span className={`block rounded-[10px] bg-[#3a3566] bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.05)_0_3px,transparent_3px_7px)] shadow-[0_4px_12px_rgba(0,0,0,.35)] ring-1 ring-white/15 ${className}`} style={style} />
);
const TURN_SECONDS = 30; // keep in step with TURN_MS in lib/db.ts
const TILT = [-9, 6, -3, 11, -6, 3]; // fixed tilts for the cards under the top one, so the pile doesn't jitter
function CardsBoard({ s, seat, t, name, move, mercy, users, bubbles }: BoardProps & { mercy?: boolean }) {
  const hand = s.hand as string[], top = s.top as string, under = (s.under as string[]) ?? [], color = s.color as string, counts = s.counts as number[];
  const pending = (s.pending as number) ?? 0, uncalled = (s.uncalled as number) ?? -1, played = s.played as number;
  const lastDraw = (s.lastDraw as number) ?? 0, out = (s.out as boolean[]) ?? [];
  const mine = !s.over && s.turn === seat;
  const [wild, setWild] = useState<number | null>(null);
  const [swap, setSwap] = useState<number | null>(null); // No Mercy: a 7 or 0 waiting for the player to choose swap / no swap
  const [call, setCall] = useState(false);
  const play = (m: Record<string, unknown>) => (move({ ...m, call: call || undefined }), setWild(null), setSwap(null), setCall(false));
  const canPlay = (c: string) => (mercy ? mercyPlayable(c, top, color, pending, lastDraw) : playable(c, top, color, pending));
  // keys that survive other cards leaving the hand, so only new cards animate in
  const seen: Record<string, number> = {};
  const keyed = hand.map((c) => `${c}#${(seen[c] = (seen[c] ?? 0) + 1)}`);
  const [main, ...notes] = ((s.last as string) || "").split("|");
  const [who, what, extra, extra2] = main.split(":");
  const nm = (i: string | number) => name(t.players[+i]);
  const lastText = [
    !who ? "" : what === "drew" ? `${nm(who)} drew ${extra}` : what === "call" ? `${nm(who)}: "Last card!"` : what === "caught" ? `${nm(who)} caught ${nm(extra)}: +2`
      : !mercy ? "" : cardVal(what) === "7" && extra ? `${nm(who)} swapped hands with ${nm(extra)}` : cardVal(what) === "0" && extra === "all" ? `${nm(who)} passed every hand along`
      : cardVal(what) === "D" && +extra ? `${nm(who)} dumped ${extra} more ${COLOR_NAME[what[0]]}` : what === "WC" ? `🎯 ${nm(extra)} drew ${extra2} looking for ${COLOR_NAME[color]}`
      : cardVal(what) === "A" ? `${nm(who)} skipped everyone` : "",
    ...notes.map((n) => `💀 ${nm(n.split(":")[1])} hit ${MERCY_OUT} cards and is out`),
  ].filter(Boolean).join(" · ");
  return (
    <div className="space-y-4">
      {/* minimal poker table: a flat indigo racetrack, everyone seated round it, you at the bottom */}
      <div className="relative mx-auto mt-10 aspect-[16/10] w-full max-w-[44rem]">
        <div className="absolute inset-[12%_8%] rounded-full bg-[#24223f] shadow-[0_24px_48px_rgba(0,0,0,.45),inset_0_0_0_1px_rgba(255,255,255,.07)]">
          <div className="absolute inset-[6%] rounded-full border border-white/[.07] bg-[radial-gradient(ellipse_at_center,#312e57,#24223f_75%)]" />
          <div className="absolute inset-0 flex items-center justify-center gap-5">
            <button
              disabled={!mine}
              onClick={() => play({ op: "draw" })}
              className="group text-center text-[11px] text-white/50 disabled:cursor-default"
              aria-label={pending ? `Take ${pending} cards` : "Draw a card"}
            >
              <span className="relative block h-20 w-14 group-enabled:group-hover:-translate-y-1">
                {[2, 1, 0].map((k) => (
                  <CardBack key={k} className="absolute inset-0" style={{ transform: `translate(${k * 2}px, ${-k * 2}px)` }} />
                ))}
              </span>
              <span className="mt-1.5 block">{s.deck as number} left</span>
            </button>
            <div className="text-center text-[11px] text-white/60">
              <span className="relative block h-20 w-14">
                {under.map((c, k) => (
                  <Card key={`u${played - 1 - under.length + k}`} c={c} disabled className="absolute inset-0" style={{ transform: `rotate(${TILT[(played - 1 - under.length + k) % TILT.length]}deg)` }} />
                ))}
                <Card key={`t${played}`} c={top} disabled className="card-in absolute inset-0" style={{ "--r": `${TILT[(played - 1) % TILT.length]}deg`, transform: `rotate(var(--r))` } as React.CSSProperties} />
              </span>
              <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-black/25 px-2 py-0.5">
                <i className="size-2 rounded-full" style={{ background: CARD_BG[color] }} /> {COLOR_NAME[color]} {(s.dir as number) === 1 ? "↻" : "↺"}
              </span>
            </div>
          </div>
          {pending > 0 && !s.over && (
            <div key={pending} className="card-in absolute top-[16%] right-[20%] rounded-full bg-[#e5544a] px-2.5 py-0.5 text-sm font-semibold text-white shadow-lg">+{pending}</div>
          )}
          {lastText && <div className="absolute bottom-[10%] left-1/2 max-w-[75%] -translate-x-1/2 truncate text-[11px] whitespace-nowrap text-white/45">{lastText}</div>}
        </div>
        {counts.map((n, i) => {
          // seat i sits at an angle around the table; start from me (bottom) and go round
          const k = (i - Math.max(seat, 0) + counts.length) % counts.length, a = Math.PI / 2 + (k * 2 * Math.PI) / counts.length;
          const id = t.players[i], turn = s.turn === i && !s.over, said = bubbles?.[id];
          const won = s.over && (s.winners as number[]).includes(i), danger = mercy && n >= MERCY_OUT - 5;
          const badge = out[i] ? ["OUT", "bg-white/10 text-white/50"] : won ? ["WINNER", "bg-[#f0b93c] text-[#1c1b2e]"] : n === 1 && uncalled !== i ? ["LAST CARD", "bg-[#8b7cf6] text-white"] : null;
          return (
            <div key={id} className="absolute flex w-28 -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" style={{ left: `${50 + 46 * Math.cos(a)}%`, top: `${50 + 44 * Math.sin(a)}%` }}>
              {said && <Said said={said} className="absolute bottom-full mb-1" />}
              <Face id={id} users={users} turn={turn} left={turn ? t.left : null} dim={out[i]} />
              <span className={`mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] ${turn ? "bg-white font-semibold text-[#1c1b2e]" : "bg-[#1c1b2e]/90 text-white/80"}`}>
                <span className={`truncate ${out[i] ? "line-through" : ""}`}>{name(id)}</span>
                {!out[i] && <span className={danger ? "font-semibold text-[#ef5b5b]" : turn ? "text-[#1c1b2e]/50" : "text-white/40"}>{n}</span>}
              </span>
              {badge && <Pill className={`mt-1 ${badge[1]}`}>{badge[0]}</Pill>}
            </div>
          );
        })}
      </div>
      {uncalled >= 0 && !s.over && (
        <div className="flex justify-center">
          {uncalled === seat ? (
            <button onClick={() => move({ op: "call" })} className={`${btn} animate-pulse`}>🔔 Last card! (quick, before you're caught)</button>
          ) : (
            <button onClick={() => move({ op: "catch" })} className={`${btn} animate-pulse`}>🚨 Catch {name(t.players[uncalled])}! They didn't call it</button>
          )}
        </div>
      )}
      {wild !== null && (
        <div className="flex items-center justify-center gap-2" role="group" aria-label="Pick a colour">
          <span className="text-sm">Pick a colour:</span>
          {Object.keys(CARD_BG).map((c) => (
            <button key={c} onClick={() => play({ i: wild, color: c })} aria-label={COLOR_NAME[c]} className="size-8 rounded-full border-2 border-white transition-transform hover:scale-110" style={{ background: CARD_BG[c] }} />
          ))}
          <button onClick={() => setWild(null)} className="text-sm text-cream/60">cancel</button>
        </div>
      )}
      {swap !== null && (
        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Swap hands or not">
          {cardVal(hand[swap]) === "0" ? (
            <button onClick={() => play({ i: swap })} className={`${ghost} py-1`}>Pass every hand along</button>
          ) : (
            <>
              <span className="text-sm">Swap hands with:</span>
              {counts.map((n, j) => j !== seat && !out[j] && (
                <button key={j} onClick={() => play({ i: swap, target: j })} className={`${ghost} py-1`}>{name(t.players[j])} · {n}</button>
              ))}
            </>
          )}
          <button onClick={() => play({ i: swap, plain: true })} className={`${ghost} py-1`}>Don&apos;t swap</button>
          <button onClick={() => setSwap(null)} className="text-sm text-cream/60">cancel</button>
        </div>
      )}
      {mercy && out[seat] && <p className="rounded-lg bg-red-900/50 px-3 py-2 text-center text-sm">💀 You hit {MERCY_OUT} cards and you&apos;re out. Watch the rest fight it out, or go play something else.</p>}
      <div>
        <h3 className="mb-1.5 font-mono text-[11px] tracking-widest text-cream/45 uppercase">Your hand · {hand.length}{mercy ? ` · out at ${MERCY_OUT}` : ""}</h3>
        <div className="flex flex-wrap gap-1.5">
          {hand.map((c, i) => {
            const ok = mine && canPlay(c);
            return (
              <Card
                key={keyed[i]}
                c={c}
                small
                disabled={!ok}
                onClick={() => (c[0] === "W" ? (setSwap(null), setWild(i)) : mercy && (cardVal(c) === "7" || cardVal(c) === "0") ? (setWild(null), setSwap(i)) : play({ i }))}
                className={`card-deal ${ok ? "ring-2 ring-cream/80 hover:-translate-y-2" : mine ? "opacity-50" : ""}`}
              />
            );
          })}
        </div>
      </div>
      {mine && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {pending > 0 && <span className="text-sm text-cream/70">{mercy ? "Stack any + card, or" : `Stack a ${cardVal(top) === "+" ? "+2 or +4" : "+4"}, or`}</span>}
          <button onClick={() => play({ op: "draw" })} className={pending ? btn : ghost}>
            {pending ? `Take ${pending} cards` : mercy && !hand.some(canPlay) ? "Draw until you can play" : mercy ? "Draw 1 & pass" : "Draw a card"}
          </button>
          {hand.length === 2 && (
            <button onClick={() => setCall(!call)} aria-pressed={call} className={call ? btn : ghost}>
              🔔 {call ? "Calling last card" : "Call last card"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** No Mercy rules in plain words: every card with what it does. */
const MERCY_CARDS: [card: string, what: string][] = [
  ["g5", "Number card. Play it on the same colour or the same number."],
  ["b0", "0: you can make everyone pass their whole hand to the next player, or just play it as a number."],
  ["y7", "7: you can swap your hand with any player you pick (the fewest cards is best!), or just play it as a number."],
  ["rS", "Skip: the next player misses their turn."],
  ["gR", "Reverse: play goes the other way."],
  ["bA", "Skip everyone: all other players miss a turn, so you go again."],
  ["yD", "Discard all: also put down every other card of this colour from your hand."],
  ["r+2", "+2: the next player picks up 2 cards (unless they stack a + card)."],
  ["g+4", "+4: the next player picks up 4 cards (unless they stack a + card)."],
  ["WR4", "Wild reverse +4: pick a colour, play turns around, and the new next player picks up 4."],
  ["W6", "Wild +6: pick a colour, the next player picks up 6."],
  ["W10", "Wild +10: pick a colour, the next player picks up 10."],
  ["WC", "Colour roulette: pick a colour. The next player keeps drawing until they get that colour, then misses their turn."],
];
function MercyManual() {
  // native <details> does the minimizing; the choice is remembered on this device
  const [open] = useState(() => localStorage.getItem("mercyManual") !== "closed");
  return (
    <details
      open={open}
      onToggle={(e) => localStorage.setItem("mercyManual", e.currentTarget.open ? "open" : "closed")}
      className="group max-h-[35%] shrink-0 overflow-y-auto rounded-xl border-[1.5px] border-line px-4 py-3 text-sm"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
        📖 How to play No Mercy
        <span className="text-xs font-normal text-cream/50 group-open:hidden">show ▸</span>
        <span className="hidden text-xs font-normal text-cream/50 group-open:inline">hide ▾</span>
      </summary>
      <div className="mt-3 space-y-4">
        <ul className="list-disc space-y-1 pl-5 text-cream/80">
          <li><b>Goal:</b> be the first to get rid of all your cards, or the last player still in.</li>
          <li><b>Your turn:</b> play one card that matches the top card&apos;s colour or symbol. Wild cards go on anything.</li>
          <li><b>Can&apos;t play?</b> You keep drawing until you get a card you can play.</li>
          <li><b>Saving a card?</b> You can draw even when you could play: you take 1 card and your turn ends. Handy for keeping a +6 or +10 for later.</li>
          <li><b>Stacking:</b> when someone plays a + card on you, you can put any + card on top. The total adds up and moves on. Whoever can&apos;t (or won&apos;t) add one picks up the whole lot and misses their turn.</li>
          <li><b>Mercy rule:</b> hold {MERCY_OUT} cards or more and you&apos;re out.</li>
          <li><b>Last card:</b> when you&apos;re down to 2 cards, press 🔔 before playing. Forget, and anyone can catch you: you pick up 2.</li>
        </ul>
        <div>
          <h4 className="mb-2 font-mono text-[11px] tracking-widest text-cream/45 uppercase">The cards</h4>
          <ul className="space-y-2">
            {MERCY_CARDS.map(([c, what]) => (
              <li key={c} className="flex items-center gap-3">
                <Card c={c} small disabled />
                <span className="text-cream/80">{what}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg bg-ink px-3 py-2 text-cream/80">
          <b>Why play a 0 or a 7?</b> They change whose cards are whose. Holding lots of cards? Play a <b>7</b> and take the smallest hand at the table. Someone about to win? A <b>0</b> takes their last cards away and passes them on, and a <b>7</b> can grab them for yourself.
        </div>
      </div>
    </details>
  );
}

/* ---------- Imposter ---------- */

function ImposterBoard(p: BoardProps) {
  const { seat, t, name, move, users, bubbles } = p;
  const st = p.s as unknown as ImpS;
  const [text, setText] = useState("");
  const amImp = st.imp === seat;
  const submit = (m: Record<string, unknown>) => (move(m), setText(""));
  const voting = st.phase === "vote" && seat >= 0;
  const input = "w-full rounded-xl border-[1.5px] border-white/10 bg-[#1c1b2e] px-3 py-2 text-sm outline-none focus:border-[#8b7cf6]";
  return (
    <div className="space-y-4">
      {/* the secret: a big card in the middle of the table */}
      <div className={`${FELT} grid place-items-center py-6`}>
        <div className={`card-in w-full max-w-72 rounded-2xl px-5 py-4 text-center shadow-[0_6px_0_rgba(0,0,0,.3)] ${amImp && !st.over ? "bg-[#e5544a]" : "bg-[#f4f2fc] text-[#1c1b2e]"}`}>
          <div className={`text-[10px] font-semibold tracking-[.2em] uppercase ${amImp && !st.over ? "text-white/70" : "text-[#1c1b2e]/50"}`}>{st.cat}</div>
          {st.over ? (
            <>
              <div className="mt-1 text-2xl font-bold">{st.word}</div>
              <div className="mt-1 text-sm">The imposter was <b>{name(t.players[st.imp])}</b></div>
            </>
          ) : amImp ? (
            <>
              <div className="mt-1 text-2xl font-bold">You&apos;re the imposter 🕵️</div>
              <div className="mt-1 text-sm text-white/80">Blend in. Work out the word from the clues.</div>
            </>
          ) : (
            <>
              <div className="mt-1 text-2xl font-bold">{st.word}</div>
              <div className="mt-1 text-sm text-[#1c1b2e]/60">Give a clue that proves you know it, without giving it away.</div>
            </>
          )}
        </div>
      </div>
      {voting && <h3 className="text-center text-sm font-semibold">Who is the imposter? Talk it over in chat, then tap someone to vote.</h3>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {t.players.map((id, i) => {
          const turn = st.phase === "clues" && !st.over && st.turn === i, picked = st.votes[seat] === i, said = bubbles?.[id];
          const canVote = voting && i !== seat;
          return (
            <button
              key={id}
              disabled={!canVote}
              onClick={() => move({ vote: i })}
              aria-pressed={canVote ? picked : undefined}
              className={`relative flex min-w-0 items-center gap-2.5 rounded-2xl p-2.5 text-left transition-colors ${picked ? "bg-[#8b7cf6]/35 ring-2 ring-[#8b7cf6]" : "bg-[#24223f]"} enabled:hover:bg-[#312e57] disabled:cursor-default`}
            >
              {said && <Said said={said} className="absolute bottom-full left-6 mb-1" />}
              <Face id={id} users={users} turn={turn} size={42} dim={t.gone.includes(id)} />
              <span className="min-w-0">
                <span className="flex items-center gap-1 truncate text-sm font-semibold">
                  {name(id)}
                  {st.over && i === st.imp && <Pill className="bg-[#e5544a] text-white">IMP</Pill>}
                </span>
                <span className={`block truncate text-xs ${st.clues[i] ? "text-white" : "text-white/40"}`}>
                  {st.clues[i] ? `“${st.clues[i]}”` : turn ? "thinking…" : "—"}
                </span>
                {st.phase === "vote" && st.votes[i] !== null && <span className="block text-[10px] text-white/45">voted ✓</span>}
                {st.over && <span className="block truncate text-[10px] text-white/45">voted {st.votes[i] !== null && st.votes[i]! >= 0 ? name(t.players[st.votes[i]!]) : "—"}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {voting && st.votes[seat] !== null && <p className="text-center text-xs text-white/50">Vote cast. You can change it until everyone has voted.</p>}
      {st.phase === "clues" && st.turn === seat && (
        <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), submit({ clue: text }))}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={30} autoFocus placeholder="Your clue (one word is best)" aria-label="Your clue" className={input} />
          <button className={btn} disabled={!text.trim()}>Give clue</button>
        </form>
      )}
      {st.phase === "guess" && (
        amImp ? (
          <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), submit({ guess: text }))}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={30} autoFocus placeholder="You were caught! Guess the word to win" aria-label="Your guess" className={input} />
            <button className={btn} disabled={!text.trim()}>Guess</button>
          </form>
        ) : (
          <p className="text-center text-sm text-white/70">Caught! {name(t.players[st.out])} gets one guess at the word…</p>
        )
      )}
      {st.over && st.guess && <p className="text-center text-sm text-white/60">The imposter guessed “{st.guess}”.</p>}
      {st.over && st.out === -1 && <p className="text-center text-sm text-white/60">The vote was a tie, so the imposter got away.</p>}
    </div>
  );
}
