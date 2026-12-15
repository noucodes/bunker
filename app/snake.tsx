"use client";

// Snake at an arcade cabinet. Single player, all in the browser; best score (apples eaten) is kept per browser.
import { useEffect, useRef, useState } from "react";
import { OPPOSITE, S, spawnApple, speed, start, step, type Dir, type P } from "@/lib/snake";

const BEST = "bunker-snake-best";
type G = { snake: P[]; dir: Dir; want: Dir; apple: P | null; score: number; started: boolean; over: boolean; paused: boolean };
const fresh = (): G => {
  const snake = start();
  return { snake, dir: "right", want: "right", apple: spawnApple(snake), score: 0, started: false, over: false, paused: false };
};

export function Snake({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const g = useRef<G>(fresh());
  const [, render] = useState(0);
  const [best, setBest] = useState(0);
  const draw = () => render((n) => n + 1);

  useEffect(() => {
    if (open && !ref.current?.open) (ref.current?.showModal(), (g.current = fresh()), setBest(Number(localStorage.getItem(BEST) ?? 0)), draw());
    if (!open) ref.current?.close();
  }, [open]);

  const end = (s: G) => {
    s.over = true;
    if (s.score > Number(localStorage.getItem(BEST) ?? 0)) localStorage.setItem(BEST, String(s.score)), setBest(s.score);
  };

  const tick = () => {
    const s = g.current;
    if (!s.started || s.over || s.paused) return;
    s.dir = s.want;
    const r = step(s.snake, s.dir, s.apple);
    if (r.dead) end(s);
    else {
      s.snake = r.snake;
      if (r.ate) (s.score++, (s.apple = spawnApple(s.snake)));
      if (!s.apple) end(s); // filled the board
    }
    draw();
  };
  const tickRef = useRef(tick);
  tickRef.current = tick;

  const len = g.current.snake.length;
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => tickRef.current(), speed(len));
    return () => clearInterval(id);
  }, [open, len]);

  // turn, but never straight back into the neck (checked against the last direction actually moved)
  const act = (k: Dir | "p") => {
    const s = g.current;
    if (k === "p") return s.started && !s.over && ((s.paused = !s.paused), draw());
    if (s.over || s.paused || k === OPPOSITE[s.dir]) return;
    s.want = k;
    if (!s.started) (s.started = true), draw();
  };
  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => {
    if (!open) return;
    const KEYS: Record<string, Dir | "p"> = { arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down", a: "left", d: "right", w: "up", s: "down", p: "p", " ": "p" };
    const down = (e: KeyboardEvent) => KEYS[e.key.toLowerCase()] && (e.preventDefault(), actRef.current(KEYS[e.key.toLowerCase()]));
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [open]);

  const s = g.current;
  const body = new Map(s.snake.map((p, k) => [p.y * S + p.x, k]));
  const appleAt = s.apple ? s.apple.y * S + s.apple.x : -1;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
        <h2 className="font-semibold">🐍 Arcade · Snake</h2>
        <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
      </div>
      {open && (
        <div className="space-y-3 p-5">
          <div className="flex gap-5 text-sm">
            <p><span className="block text-xs text-cream/50">Score</span><b>{s.score}</b></p>
            <p><span className="block text-xs text-cream/50">Your best</span>{Math.max(best, s.score)}</p>
            <p className="ml-auto self-end text-[11px] leading-snug text-cream/50">Arrows / WASD · P pause</p>
          </div>
          <div className="relative grid gap-px rounded-2xl bg-[#24223f] p-1.5" style={{ gridTemplateColumns: `repeat(${S}, 1fr)` }} role="img" aria-label={`Snake board, score ${s.score}`}>
            {Array.from({ length: S * S }, (_, i) => {
              const k = body.get(i);
              const bg = k === 0 ? "#4fc1c1" : k !== undefined ? "#45a66a" : i === appleAt ? "#e5544a" : "#2a274b";
              return <i key={i} className={`aspect-square ${i === appleAt ? "rounded-full" : "rounded-[2px]"}`} style={{ background: bg, boxShadow: bg !== "#2a274b" ? "inset 0 0 0 1.5px rgba(255,255,255,.25)" : undefined }} />;
            })}
            {(s.over || s.paused || !s.started) && (
              <div className="absolute inset-0 grid place-items-center rounded-lg bg-black/60 text-center">
                <div>
                  <p className="text-lg font-semibold">{s.over ? "Game over" : s.paused ? "Paused" : "Press an arrow to start"}</p>
                  {s.over && <button onClick={() => ((g.current = fresh()), draw())} className="mt-2 shrink-0 whitespace-nowrap rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink hover:bg-white">Play again</button>}
                </div>
              </div>
            )}
          </div>
          {/* touch controls */}
          <div className="mx-auto grid w-40 grid-cols-3 gap-1">
            {([["", ""], ["↑", "up"], ["⏸", "p"], ["←", "left"], ["↓", "down"], ["→", "right"]] as const).map(([l, k], i) =>
              k ? <button key={k} onClick={() => act(k)} aria-label={k} className="rounded-md border-[1.5px] border-line py-1 hover:border-cream/60">{l}</button> : <span key={i} />,
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
