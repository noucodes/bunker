"use client";

// Blocks: falling-block puzzle at the second arcade cabinet. Single player, all in the browser;
// best score is kept per browser. ponytail: no server leaderboard, add one to lib/db.ts if people want to compete.
import { useEffect, useRef, useState } from "react";
import { BH, BW, COLORS, empty, fits, level, lock, POINTS, rotate, spawn, speed, type Board, type Piece } from "@/lib/blocks";

const BEST = "bunker-blocks-best";
const rand = () => Math.floor(Math.random() * 7);
type G = { board: Board; p: Piece; next: number; score: number; lines: number; over: boolean; paused: boolean };
const fresh = (): G => ({ board: empty(), p: spawn(rand()), next: rand(), score: 0, lines: 0, over: false, paused: false });

export function Blocks({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const g = useRef<G>(fresh());
  const [, render] = useState(0);
  const [best, setBest] = useState(0);
  const draw = () => render((n) => n + 1);

  useEffect(() => {
    if (open && !ref.current?.open) (ref.current?.showModal(), (g.current = fresh()), setBest(Number(localStorage.getItem(BEST) ?? 0)), draw());
    if (!open) ref.current?.close();
  }, [open]);

  // one step down; lands the piece when it can't move
  const fall = () => {
    const s = g.current;
    if (s.over || s.paused) return;
    const down = { ...s.p, y: s.p.y + 1 };
    if (fits(s.board, down)) s.p = down;
    else {
      const { board, lines } = lock(s.board, s.p);
      s.score += POINTS[lines] * level(s.lines);
      Object.assign(s, { board, lines: s.lines + lines, p: spawn(s.next), next: rand() });
      if (!fits(s.board, s.p)) {
        s.over = true;
        if (s.score > Number(localStorage.getItem(BEST) ?? 0)) localStorage.setItem(BEST, String(s.score)), setBest(s.score);
      }
    }
    draw();
  };

  const lines = g.current.lines;
  useEffect(() => {
    if (!open) return;
    const id = setInterval(fall, speed(lines));
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- speed only changes with the level
  }, [open, lines]);

  const actRef = useRef((k: string) => {});
  useEffect(() => {
    if (!open) return;
    const KEYS: Record<string, string> = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "down", ArrowUp: "rotate", x: "rotate", " ": "drop", p: "p" };
    const down = (e: KeyboardEvent) => KEYS[e.key] && (e.preventDefault(), actRef.current(KEYS[e.key]));
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [open]);

  const act = (k: string) => {
    const s = g.current;
    if (k === "p") return (s.paused = !s.paused), draw();
    if (s.over || s.paused) return;
    const tryMove = (p: Piece) => fits(s.board, p) && ((s.p = p), true);
    if (k === "left") tryMove({ ...s.p, x: s.p.x - 1 });
    if (k === "right") tryMove({ ...s.p, x: s.p.x + 1 });
    if (k === "down") return fall();
    if (k === "rotate") {
      const m = rotate(s.p.m);
      [0, -1, 1, -2, 2].some((dx) => tryMove({ ...s.p, m, x: s.p.x + dx })); // nudge off walls
    }
    if (k === "drop") {
      while (fits(s.board, { ...s.p, y: s.p.y + 1 })) s.p = { ...s.p, y: s.p.y + 1 };
      return fall();
    }
    draw();
  };
  actRef.current = act;

  const s = g.current;
  // the board with the falling piece and its landing shadow drawn in
  const cells = [...s.board];
  let ghost = s.p;
  while (fits(s.board, { ...ghost, y: ghost.y + 1 })) ghost = { ...ghost, y: ghost.y + 1 };
  const shadow = new Set<number>();
  const paint = (p: Piece, f: (i: number, v: number) => void) => p.m.forEach((r, dy) => r.forEach((v, dx) => v && p.y + dy >= 0 && f((p.y + dy) * BW + p.x + dx, v)));
  if (!s.over) paint(ghost, (i) => shadow.add(i)), paint(s.p, (i, v) => (cells[i] = v));
  const nextM = spawn(s.next).m;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
        <h2 className="font-semibold">🧱 Arcade · Blocks</h2>
        <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
      </div>
      {open && (
        <div className="flex gap-4 p-5">
          <div className="relative grid flex-1 gap-px rounded-2xl bg-[#24223f] p-1.5" style={{ gridTemplateColumns: `repeat(${BW}, 1fr)` }} role="img" aria-label={`Blocks board, score ${s.score}`}>
            {cells.map((v, i) => (
              <i key={i} className="aspect-square rounded-[2px]" style={{ background: v ? COLORS[v] : shadow.has(i) ? "rgba(255,255,255,.12)" : "#2a274b", boxShadow: v ? "inset 0 0 0 1.5px rgba(255,255,255,.25)" : undefined }} />
            ))}
            {(s.over || s.paused) && (
              <div className="absolute inset-0 grid place-items-center rounded-lg bg-black/60 text-center">
                <div>
                  <p className="text-lg font-semibold">{s.over ? "Game over" : "Paused"}</p>
                  {s.over && <button onClick={() => ((g.current = fresh()), draw())} className="mt-2 rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink">Play again</button>}
                </div>
              </div>
            )}
          </div>
          <div className="w-24 space-y-3 text-sm">
            <div>
              <p className="text-xs text-cream/50">Next</p>
              <div className="mt-1 grid w-fit gap-px" style={{ gridTemplateColumns: `repeat(${nextM[0].length}, 12px)` }}>
                {nextM.flat().map((v, i) => <i key={i} className="size-3 rounded-[2px]" style={{ background: v ? COLORS[v] : "transparent" }} />)}
              </div>
            </div>
            <p><span className="block text-xs text-cream/50">Score</span><b>{s.score}</b></p>
            <p><span className="block text-xs text-cream/50">Lines · level</span>{s.lines} · {level(s.lines)}</p>
            <p><span className="block text-xs text-cream/50">Your best</span>{Math.max(best, s.score)}</p>
            <p className="text-[11px] leading-snug text-cream/50">← → move · ↑ rotate · ↓ down · Space drop · P pause</p>
            {/* touch controls */}
            <div className="grid grid-cols-3 gap-1">
              {[["↺", "rotate"], ["⤓", "drop"], ["⏸", "p"], ["←", "left"], ["↓", "down"], ["→", "right"]].map(([l, k]) => (
                <button key={k} onClick={() => act(k)} aria-label={k} className="rounded-md border-[1.5px] border-line py-1 hover:border-cream/60">{l}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
