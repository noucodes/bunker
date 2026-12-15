"use client";

// Mines: minesweeper at an arcade cabinet. Single player, all in the browser; best (fastest) win time is kept per browser.
import { useEffect, useRef, useState } from "react";
import { blank, H, lost, MINES, plant, reveal, W, won, type Cell } from "@/lib/mines";

const BEST = "bunker-mines-best";
type G = { cells: Cell[]; planted: boolean; secs: number; over: boolean; win: boolean; flagMode: boolean; cur: number; kb: boolean };
const fresh = (): G => ({ cells: blank(), planted: false, secs: 0, over: false, win: false, flagMode: false, cur: 40, kb: false });
const NUM = ["", "#4a86d8", "#45a66a", "#e5544a", "#8b7cf6", "#e69545", "#4fc1c1", "#f0b93c", "#ece4d2"];
const FRAME = "inset 0 0 0 1.5px rgba(255,255,255,.25)";

export function Mines({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const g = useRef<G>(fresh());
  const [, render] = useState(0);
  const [best, setBest] = useState(0);
  const draw = () => render((n) => n + 1);

  useEffect(() => {
    if (open && !ref.current?.open) (ref.current?.showModal(), (g.current = fresh()), setBest(Number(localStorage.getItem(BEST) ?? 0)), draw());
    if (!open) ref.current?.close();
  }, [open]);

  // timer: counts while a game is under way
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => {
      const s = g.current;
      if (s.planted && !s.over) (s.secs++, draw());
    }, 1000);
    return () => clearInterval(id);
  }, [open]);

  const dig = (i: number) => {
    const s = g.current;
    if (s.over) return;
    if (!s.planted) (s.cells = plant(i)), (s.planted = true); // first click is always safe
    if (s.cells[i].flag || s.cells[i].open) return;
    s.cells = reveal(s.cells, i);
    if (lost(s.cells)) s.over = true;
    else if (won(s.cells)) {
      Object.assign(s, { over: true, win: true });
      const b = Number(localStorage.getItem(BEST) ?? 0);
      if (!b || s.secs < b) localStorage.setItem(BEST, String(s.secs)), setBest(s.secs);
    }
    draw();
  };
  const flag = (i: number) => {
    const s = g.current;
    if (s.over || !s.planted || s.cells[i].open) return;
    s.cells = s.cells.map((c, j) => (j === i ? { ...c, flag: !c.flag } : c));
    draw();
  };
  const tap = (i: number) => (g.current.flagMode ? flag(i) : dig(i));

  const act = (k: string) => {
    const s = g.current;
    const x = s.cur % W, y = Math.floor(s.cur / W);
    s.kb = true;
    if (k === "left") s.cur = y * W + Math.max(0, x - 1);
    if (k === "right") s.cur = y * W + Math.min(W - 1, x + 1);
    if (k === "up") s.cur = Math.max(0, y - 1) * W + x;
    if (k === "down") s.cur = Math.min(H - 1, y + 1) * W + x;
    if (k === "dig") return dig(s.cur);
    if (k === "flag") return flag(s.cur);
    draw();
  };
  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => {
    if (!open) return;
    const KEYS: Record<string, string> = { arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down", " ": "dig", enter: "dig", f: "flag" };
    const down = (e: KeyboardEvent) => KEYS[e.key.toLowerCase()] && (e.preventDefault(), actRef.current(KEYS[e.key.toLowerCase()]));
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [open]);

  const s = g.current;
  const flags = s.cells.filter((c) => c.flag).length;
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
        <h2 className="font-semibold">💣 Arcade · Mines</h2>
        <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
      </div>
      {open && (
        <div className="space-y-3 p-5">
          <div className="flex gap-5 text-sm">
            <p><span className="block text-xs text-cream/50">Mines left</span><b>{MINES - flags}</b></p>
            <p><span className="block text-xs text-cream/50">Time</span>{s.secs}s</p>
            <p><span className="block text-xs text-cream/50">Your best</span>{best ? `${best}s` : "—"}</p>
          </div>
          <div className="relative grid select-none gap-px rounded-2xl bg-[#24223f] p-1.5" style={{ gridTemplateColumns: `repeat(${W}, 1fr)` }}>
            {s.cells.map((c, i) => {
              const showMine = c.mine && (c.open || (s.over && !s.win));
              const bg = c.open ? (c.mine ? "#e5544a" : "#2a274b") : "#8b7cf6";
              return (
                <button
                  key={i}
                  onClick={() => tap(i)}
                  onContextMenu={(e) => (e.preventDefault(), flag(i))}
                  aria-label={c.open ? (c.mine ? "mine" : `${c.n}`) : c.flag ? "flagged" : "hidden"}
                  className={`grid aspect-square place-items-center rounded-[3px] text-sm font-bold ${s.kb && s.cur === i ? "outline-2 outline-cream" : ""}`}
                  style={{ background: bg, boxShadow: c.open && !c.mine ? undefined : FRAME, color: NUM[c.n] }}
                >
                  {showMine ? "💣" : c.flag ? "🚩" : c.open && c.n ? c.n : ""}
                </button>
              );
            })}
            {s.over && (
              <div className="absolute inset-0 grid place-items-center rounded-lg bg-black/60 text-center">
                <div>
                  <p className="text-lg font-semibold">{s.win ? `Cleared in ${s.secs}s` : "Boom"}</p>
                  <button onClick={() => ((g.current = fresh()), draw())} className="mt-2 shrink-0 whitespace-nowrap rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white">Play again</button>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => ((s.flagMode = !s.flagMode), draw())}
              aria-pressed={s.flagMode}
              className={`shrink-0 whitespace-nowrap rounded-md border-[1.5px] px-3 py-1 text-sm ${s.flagMode ? "border-cream bg-cream/10" : "border-line hover:border-cream/60"}`}
            >
              🚩 Flag mode {s.flagMode ? "on" : "off"}
            </button>
            <p className="text-[11px] leading-snug text-cream/50">Right-click flags · arrows + Space dig, F flag</p>
          </div>
        </div>
      )}
    </dialog>
  );
}
