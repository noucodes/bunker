"use client";

// Merge: 4x4 slide-and-merge number puzzle at an arcade cabinet. Single player, all in the browser;
// best score is kept per browser.
import { useEffect, useRef, useState } from "react";
import { addTile, canMove, color, empty, move, type Dir, type Grid } from "@/lib/merge";

const BEST = "bunker-merge-best";
type G = { grid: Grid; score: number; over: boolean };
const fresh = (): G => ({ grid: addTile(addTile(empty())), score: 0, over: false });

export function Merge({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const g = useRef<G>(fresh());
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [, render] = useState(0);
  const [best, setBest] = useState(0);
  const draw = () => render((n) => n + 1);

  useEffect(() => {
    if (open && !ref.current?.open) (ref.current?.showModal(), (g.current = fresh()), setBest(Number(localStorage.getItem(BEST) ?? 0)), draw());
    if (!open) ref.current?.close();
  }, [open]);

  const act = (d: Dir) => {
    const s = g.current;
    if (s.over) return;
    const r = move(s.grid, d);
    if (!r.moved) return;
    s.grid = addTile(r.grid);
    s.score += r.score;
    if (!canMove(s.grid)) {
      s.over = true;
      if (s.score > Number(localStorage.getItem(BEST) ?? 0)) localStorage.setItem(BEST, String(s.score)), setBest(s.score);
    }
    draw();
  };

  const actRef = useRef((d: Dir) => {});
  actRef.current = act;
  useEffect(() => {
    if (!open) return;
    const KEYS: Record<string, Dir> = { arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down", a: "left", d: "right", w: "up", s: "down" };
    const down = (e: KeyboardEvent) => KEYS[e.key.toLowerCase()] && (e.preventDefault(), actRef.current(KEYS[e.key.toLowerCase()]));
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [open]);

  // swipe on the board: the longer axis of the drag wins
  const endSwipe = (e: React.PointerEvent) => {
    const p = swipe.current;
    swipe.current = null;
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  const s = g.current;
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
        <h2 className="font-semibold">🔢 Arcade · Merge</h2>
        <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
      </div>
      {open && (
        <div className="space-y-3 p-5">
          <div className="flex gap-5 text-sm">
            <p><span className="block text-xs text-cream/50">Score</span><b>{s.score}</b></p>
            <p><span className="block text-xs text-cream/50">Your best</span>{Math.max(best, s.score)}</p>
            <p className="ml-auto self-end text-[11px] leading-snug text-cream/50">Arrows / WASD / swipe</p>
          </div>
          <div
            className="relative grid touch-none select-none grid-cols-4 gap-1.5 rounded-2xl bg-[#24223f] p-1.5"
            onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
            onPointerUp={endSwipe}
            onPointerCancel={() => (swipe.current = null)}
            role="img"
            aria-label={`Merge board, score ${s.score}`}
          >
            {s.grid.map((v, i) => (
              <div
                key={i}
                className={`grid aspect-square place-items-center rounded-lg font-bold text-ink ${v < 100 ? "text-2xl" : v < 1000 ? "text-xl" : "text-base"}`}
                style={{ background: v ? color(v) : "#2a274b", boxShadow: v ? "inset 0 0 0 1.5px rgba(255,255,255,.25)" : undefined }}
              >
                {v || ""}
              </div>
            ))}
            {s.over && (
              <div className="absolute inset-0 grid place-items-center rounded-lg bg-black/60 text-center">
                <div>
                  <p className="text-lg font-semibold">No moves left</p>
                  <p className="text-sm text-cream/70">Score {s.score}</p>
                  <button onClick={() => ((g.current = fresh()), draw())} className="mt-2 shrink-0 whitespace-nowrap rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white">Play again</button>
                </div>
              </div>
            )}
          </div>
          {/* touch controls */}
          <div className="grid grid-cols-4 gap-1">
            {([["←", "left"], ["↑", "up"], ["↓", "down"], ["→", "right"]] as const).map(([l, d]) => (
              <button key={d} onClick={() => act(d)} aria-label={d} className="rounded-md border-[1.5px] border-line py-1 hover:border-cream/60">{l}</button>
            ))}
          </div>
        </div>
      )}
    </dialog>
  );
}
