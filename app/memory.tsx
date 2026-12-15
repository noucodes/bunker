"use client";

// Memory: flip-two pair matching at an arcade cabinet. Single player, all in the browser;
// best (fewest moves) is kept per browser.
import { useEffect, useRef, useState } from "react";
import { COLS, deal, done, flip, FACES, hide, shown, type Mem } from "@/lib/memory";

const BEST = "bunker-memory-best";
type G = { m: Mem; cur: number; kb: boolean };
const fresh = (): G => ({ m: deal(), cur: 0, kb: false });

export function Memory({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const g = useRef<G>(fresh());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [, render] = useState(0);
  const [best, setBest] = useState(0);
  const draw = () => render((n) => n + 1);
  const restart = () => (clearTimeout(timer.current), (g.current = fresh()), draw());

  useEffect(() => {
    if (open && !ref.current?.open) (ref.current?.showModal(), restart(), setBest(Number(localStorage.getItem(BEST) ?? 0)));
    if (!open) ref.current?.close(), clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only reacts to opening/closing
  }, [open]);

  const turn = (i: number) => {
    const s = g.current;
    const before = s.m;
    s.m = flip(s.m, i);
    if (s.m === before) return;
    if (s.m.up.length === 2) timer.current = setTimeout(() => ((g.current.m = hide(g.current.m)), draw()), 700); // a miss turns back over
    if (done(s.m)) {
      const b = Number(localStorage.getItem(BEST) ?? 0);
      if (!b || s.m.moves < b) localStorage.setItem(BEST, String(s.m.moves)), setBest(s.m.moves);
    }
    draw();
  };

  const act = (k: string) => {
    const s = g.current;
    const x = s.cur % COLS, y = Math.floor(s.cur / COLS);
    s.kb = true;
    if (k === "left") s.cur = y * COLS + Math.max(0, x - 1);
    if (k === "right") s.cur = y * COLS + Math.min(COLS - 1, x + 1);
    if (k === "up") s.cur = Math.max(0, y - 1) * COLS + x;
    if (k === "down") s.cur = Math.min(COLS - 1, y + 1) * COLS + x;
    if (k === "flip") return turn(s.cur);
    draw();
  };
  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => {
    if (!open) return;
    const KEYS: Record<string, string> = { arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down", a: "left", d: "right", w: "up", s: "down", " ": "flip", enter: "flip" };
    const down = (e: KeyboardEvent) => KEYS[e.key.toLowerCase()] && (e.preventDefault(), actRef.current(KEYS[e.key.toLowerCase()]));
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [open]);

  const { m, cur, kb } = g.current;
  const miss = m.up.length === 2;
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
        <h2 className="font-semibold">🃏 Arcade · Memory</h2>
        <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
      </div>
      {open && (
        <div className="space-y-3 p-5">
          <div className="flex gap-5 text-sm">
            <p><span className="block text-xs text-cream/50">Moves</span><b>{m.moves}</b></p>
            <p><span className="block text-xs text-cream/50">Your best</span>{best || "—"}</p>
            <p className="ml-auto self-end text-[11px] leading-snug text-cream/50">Tap or arrows + Space</p>
          </div>
          <div className="relative grid select-none gap-1.5 rounded-2xl bg-[#24223f] p-1.5" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
            {m.cards.map((f, i) => {
              const up = shown(m, i);
              const bg = m.matched[i] ? "#45a66a" : up ? (miss ? "#e5544a" : "#4a86d8") : "#8b7cf6";
              return (
                <button
                  key={i}
                  onClick={() => turn(i)}
                  aria-label={up ? FACES[f] : "face-down card"}
                  className={`grid aspect-square place-items-center rounded-lg text-3xl ${kb && cur === i ? "outline-2 outline-cream" : ""}`}
                  style={{ background: bg, boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,.25)" }}
                >
                  {up ? FACES[f] : <span className="text-xl font-bold text-ink/40">?</span>}
                </button>
              );
            })}
            {done(m) && (
              <div className="absolute inset-0 grid place-items-center rounded-lg bg-black/60 text-center">
                <div>
                  <p className="text-lg font-semibold">Cleared in {m.moves} moves</p>
                  <button onClick={restart} className="mt-2 shrink-0 whitespace-nowrap rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white">Play again</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
