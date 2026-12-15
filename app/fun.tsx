"use client";

// Arcade (Connect Four), office radio (shared YouTube queue) and pets.
// Sprites: public/office/fun.png, drawn by scripts/make_fun.py (coordinates printed by that script).
import { useEffect, useRef, useState } from "react";
import { COLS, type Game } from "@/lib/arcade";
import { STATIONS } from "@/lib/stations";
import type { Outfit } from "@/lib/outfits";
import { Face } from "./tables";

type U = { id: string; name: string; wins?: number; char?: string; outfit?: Outfit };
type Call = (body: Record<string, unknown>) => Promise<unknown>;
export type RadioState = { queue: { yt: string; title: string; by: string; dur?: number }[]; startedAt: number; station?: string };

/* ---------- pets ---------- */

const PET_AT: Record<string, [number, number]> = { cat: [72, 0], dog: [100, 0], bunny: [0, 25], duck: [28, 25], frog: [56, 25] };
const PW = 14;
const PH = 11;

/** One pet frame, for pickers. */
export function PetIcon({ kind, scale = 2 }: { kind: string; scale?: number }) {
  const at = PET_AT[kind];
  if (!at) return <div style={{ width: PW * scale, height: PH * scale }} className="grid place-items-center text-xs text-cream/50">none</div>;
  return (
    <div
      className="pixel"
      style={{ width: PW * scale, height: PH * scale, background: `url(/office/fun.png) -${at[0] * scale}px -${at[1] * scale}px / ${128 * scale}px auto` }}
      aria-hidden
    />
  );
}

/** A pet trotting behind its owner (room coordinates). The CSS transition is what makes it lag behind. */
export function Pet({ kind, owner }: { kind: string; owner: { x: number; y: number; d: number; moving?: boolean; sit?: boolean } }) {
  const side = useRef(0);
  if (owner.d === 0 || owner.d === 2) side.current = owner.d;
  const at = PET_AT[kind];
  if (!at) return null;
  const left = side.current === 2;
  const x = owner.x + (owner.sit ? 11 : left ? 11 : -11);
  const y = owner.y + 1;
  const frame = (f: number) => `-${at[0] + f * PW}px -${at[1]}px`;
  return (
    <div
      className={`absolute ${owner.moving ? "twinkle" : ""}`}
      style={
        {
          left: x - PW / 2,
          top: y - PH,
          width: PW,
          height: PH,
          zIndex: Math.round(y),
          background: `url(/office/fun.png) ${frame(0)}`,
          "--f0": frame(0),
          "--f1": frame(1),
          animationDuration: "0.3s",
          transform: left ? "scaleX(-1)" : undefined,
          transition: "left 0.5s ease-out, top 0.5s ease-out",
        } as React.CSSProperties
      }
    />
  );
}

/* ---------- arcade ---------- */

const PIECE = ["", "#e5544a", "#f0b93c"]; // first player red, second yellow

export function Arcade({ open, onClose, games, me, users, call }: { open: boolean; onClose: () => void; games: Game[]; me: string; users: Record<string, U>; call: Call }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open) ref.current?.close();
  }, [open]);
  const act = (body: Record<string, unknown>) => call({ action: "arcade", ...body }).catch(() => {});
  const mine = games.find((g) => g.p.includes(me));
  const openGames = games.filter((g) => !g.p[1] && g.p[0] !== me);
  const name = (id: string | null) => (id === me ? "You" : (id && users[id]?.name) || "someone");
  const board = Object.values(users).filter((u) => u.wins).sort((a, b) => b.wins! - a.wins!).slice(0, 5);

  let status = "";
  if (mine) {
    const seat = mine.p.indexOf(me);
    if (!mine.p[1]) status = "Waiting for someone to join…";
    else if (mine.winner === 2) status = "Draw!";
    else if (mine.winner !== -1) status = mine.winner === seat ? "You win! 🏆" : `${name(mine.p[mine.winner])} wins`;
    else status = mine.turn === seat ? "Your turn" : `${name(mine.p[mine.turn])}'s turn`;
  }
  const myTurn = !!mine?.p[1] && mine.winner === -1 && mine.p[mine.turn] === me;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-line px-5 py-3">
        <h2 className="font-semibold">🕹️ Arcade · Connect Four</h2>
        <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
      </div>
      {open && (
        <div className="space-y-4 p-5">
          {mine ? (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  {[0, 1].map((k) => (
                    <span key={k} className="flex items-center gap-1.5">
                      {k === 1 && <span className="mr-1 text-cream/40">vs</span>}
                      {mine.p[k] ? <Face id={mine.p[k]!} users={users} turn={!!mine.p[1] && mine.winner === -1 && mine.turn === k} size={36} /> : <span className="grid size-9 place-items-center rounded-full bg-[#24223f] text-cream/40">?</span>}
                      <span className="flex items-center gap-1"><i className="inline-block size-2.5 rounded-full" style={{ background: PIECE[k + 1] }} />{mine.p[k] ? name(mine.p[k]) : "…"}</span>
                    </span>
                  ))}
                </span>
                <span role="status" className={`font-semibold ${myTurn ? "text-cream" : "text-cream/60"}`}>{status}</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5 rounded-3xl bg-[#24223f] p-3 shadow-[0_24px_48px_rgba(0,0,0,.45),inset_0_0_0_1px_rgba(255,255,255,.07)]" role="grid" aria-label="Connect Four board">
                {mine.board.map((v, i) => (
                  <button
                    key={i}
                    disabled={!myTurn}
                    onClick={() => act({ op: "drop", id: mine.id, col: i % COLS })}
                    aria-label={`Column ${(i % COLS) + 1}`}
                    className={`aspect-square rounded-full border-2 ${mine.line.includes(i) ? "border-white" : "border-transparent"} enabled:hover:brightness-125`}
                    style={{ background: PIECE[v] || "#1c1b2e", boxShadow: v ? "inset 0 -3px 0 rgba(0,0,0,.25), inset 0 0 0 3px rgba(255,255,255,.2)" : "inset 0 3px 0 rgba(0,0,0,.35)" }}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-2">
                {mine.winner !== -1 && mine.p[1] && <button onClick={() => act({ op: "rematch", id: mine.id })} className="rounded-lg bg-cream px-4 py-2 text-sm font-semibold text-ink">Rematch</button>}
                <button onClick={() => act({ op: "leave", id: mine.id })} className="rounded-lg border-[1.5px] border-line px-4 py-2 text-sm hover:border-cream/60">
                  {mine.winner === -1 && mine.p[1] ? "Give up" : "Leave"}
                </button>
              </div>
            </>
          ) : (
            <>
              <button onClick={() => act({ op: "new" })} className="w-full rounded-lg bg-cream px-4 py-2 font-semibold text-ink hover:bg-white">Start a game</button>
              <div>
                <h3 className="mb-1.5 text-xs font-medium text-cream/60">Waiting for a player</h3>
                {openGames.length === 0 && <p className="text-sm text-cream/45">Nobody yet. Start one and they&apos;ll see it in chat.</p>}
                {openGames.map((g) => (
                  <div key={g.id} className="flex items-center justify-between py-1 text-sm">
                    {name(g.p[0])}
                    <button onClick={() => act({ op: "join", id: g.id })} className="rounded-lg border-[1.5px] border-line px-3 py-1 hover:border-cream/60">Play</button>
                  </div>
                ))}
              </div>
            </>
          )}
          {board.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-xs font-medium text-cream/60">Most wins</h3>
              <ol className="space-y-0.5 text-sm">
                {board.map((u, i) => (
                  <li key={u.id} className="flex justify-between">
                    <span><span className="font-mono text-cream/45">{i + 1}.</span> {name(u.id)}</span>
                    <span className="font-mono">{u.wins}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

/* ---------- radio ---------- */

type YTPlayer = { loadVideoById(o: { videoId: string; startSeconds: number }): void; playVideo(): void; getPlayerState(): number; getDuration(): number; stopVideo(): void; setVolume(v: number): void; destroy(): void };
type YTApi = { Player: new (el: HTMLElement, o: object) => YTPlayer };
declare global {
  interface Window { YT?: YTApi; onYouTubeIframeAPIReady?: () => void }
}
function loadYT(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return new Promise((ok) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => (prev?.(), ok(window.YT!));
    if (document.getElementById("yt-api")) return;
    const s = document.createElement("script");
    s.id = "yt-api";
    s.src = "https://www.youtube.com/iframe_api";
    document.head.append(s);
  });
}

/**
 * Header button + drop-down panel. Stays mounted in every view so the music keeps going.
 * On for everyone by default (each person can mute it for themselves, remembered per browser).
 * Browsers only allow sound after someone has clicked or pressed a key on the page, so playback starts
 * on the first interaction (usually already done: joining, walking around).
 * Queued YouTube songs come first; with an empty queue the chosen internet station plays (plain <audio>).
 */
export function Radio({ radio, skew, users, call, open, setOpen }: { radio: RadioState; skew: number; users: Record<string, U>; call: Call; open: boolean; setOpen: (v: boolean) => void }) {
  const [on, setOn] = useState(() => localStorage.getItem("bunker-radio") !== "off");
  const [armed, setArmed] = useState(() => !!navigator.userActivation?.hasBeenActive);
  const toggle = () => {
    localStorage.setItem("bunker-radio", on ? "off" : "on");
    setOn(!on);
  };
  const [vol, setVol] = useState(60);
  const [url, setUrl] = useState("");
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const cur = radio.queue[0];
  const key = cur ? `${cur.yt}@${radio.startedAt}` : "";
  const live = useRef({ cur, key, startedAt: radio.startedAt, skew, vol });
  live.current = { cur, key, startedAt: radio.startedAt, skew, vol };
  const playing = useRef("");
  const station = STATIONS.find((x) => x.id === radio.station);
  const audio = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(""); // key of a song this browser couldn't play
  const wantStation = on && armed && !cur && !!station;
  const wantRef = useRef(wantStation);
  wantRef.current = wantStation;

  const sync = () => {
    const p = player.current;
    const l = live.current;
    if (!p || playing.current === l.key) return;
    playing.current = l.key;
    if (l.cur) p.loadVideoById({ videoId: l.cur.yt, startSeconds: Math.max(0, (Date.now() + l.skew - l.startedAt) / 1000) });
    else p.stopVideo();
  };
  // The server moves the queue on by the clock once it knows a song's length; we only report what we see.
  const reported = useRef("");
  const report = (op: "dur" | "error") => {
    const { cur: c, key: k } = live.current;
    if (!c) return;
    if (op === "error") setFailed(k);
    if (op === "dur") {
      const dur = player.current?.getDuration() ?? 0;
      if (c.dur || reported.current === k || !(dur > 0)) return;
      reported.current = k;
      call({ action: "radio", op, yt: c.yt, dur }).catch(() => {});
    } else call({ action: "radio", op, yt: c.yt }).catch(() => {});
  };

  // First click or key press anywhere: now we may play sound. Later ones nudge a player the browser held back.
  useEffect(() => {
    if (!on) return;
    const go = () => {
      setArmed(true);
      const p = player.current;
      if (p && live.current.cur && p.getPlayerState() !== 1) p.playVideo();
      if (wantRef.current && audio.current?.paused) audio.current.play().catch(() => {});
    };
    addEventListener("pointerdown", go);
    addEventListener("keydown", go);
    return () => {
      removeEventListener("pointerdown", go);
      removeEventListener("keydown", go);
    };
  }, [on]);

  useEffect(() => {
    if (!on || !armed) return;
    let dead = false;
    loadYT().then((YT) => {
      if (dead || !host.current) return;
      const el = document.createElement("div");
      host.current.append(el);
      playing.current = "";
      player.current = new YT.Player(el, {
        width: 256,
        height: 144,
        // ponytail: plain youtube.com, not youtube-nocookie.com: some work networks / blockers refuse the nocookie host
        // ("Video unavailable"). Costs YouTube cookies in members' browsers.
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: () => (player.current?.setVolume(live.current.vol), sync()),
          onStateChange: () => report("dur"),
          onError: () => report("error"), // the server drops it only if nobody at all can play it
        },
      });
    });
    return () => {
      dead = true;
      player.current?.destroy();
      player.current = null;
      if (host.current) host.current.innerHTML = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- player is built once per tune-in; live values come from refs
  }, [on, armed]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sync reads refs
  useEffect(sync, [key]);
  useEffect(() => {
    player.current?.setVolume(vol); // YT methods return the player: keep it out of the effect's return value
    if (audio.current) audio.current.volume = vol / 100;
  }, [vol]);
  // Station: play while wanted; otherwise drop the stream so it stops downloading.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (wantStation && station) {
      if (a.src !== station.url) a.src = station.url;
      a.volume = live.current.vol / 100;
      a.play().catch(() => {});
    } else if (a.getAttribute("src")) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
  }, [wantStation, station]);
  // A live stream that drops (network blip, server restart): try again in a few seconds.
  const retry = () =>
    setTimeout(() => {
      const a = audio.current;
      if (a && wantRef.current) (a.load(), a.play().catch(() => {}));
    }, 4000);

  const by = (id: string) => users[id]?.name ?? "someone";
  // ticks once a second while the panel shows a song, for the progress bar
  const [, tick] = useState(0);
  useEffect(() => {
    if (!open || !cur) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [open, cur]);
  const elapsed = cur ? Math.max(0, (Date.now() + skew - radio.startedAt) / 1000) : 0;
  const audible = on && armed && (cur ? failed !== key : !!station);
  const label = !cur && !station ? "Radio" : !on ? "Radio muted" : !armed ? "Click anywhere to listen" : cur ? cur.title : station!.name;
  const heading = "mb-2 font-mono text-[11px] tracking-widest text-cream/45 uppercase";

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Office radio: ${label}`}
        className={`flex max-w-56 shrink-0 items-center gap-2 rounded-lg border-[1.5px] px-2 py-1.5 text-sm md:px-3 ${audible ? "border-cream/70" : "border-line"} hover:border-cream/60`}
      >
        {audible ? <Eq /> : <span aria-hidden>{on ? "📻" : "🔇"}</span>}
        <span className="hidden truncate md:inline">{label}</span>
      </button>
      <audio ref={audio} onError={retry} onEnded={retry} preload="none" />
      <div
        aria-hidden={!open}
        className={`${open ? "" : "pointer-events-none invisible"} absolute top-full right-0 z-50 mt-2 max-h-[calc(100dvh-6rem)] w-[min(22rem,calc(100vw-2rem))] divide-y-[1.5px] divide-line overflow-y-auto rounded-2xl border-[1.5px] border-line bg-panel shadow-xl`}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="font-semibold">Office radio</h2>
          <button onClick={() => setOpen(false)} aria-label="Close radio" className="text-xl leading-none text-cream/60 hover:text-cream">×</button>
        </div>

        {/* 1. what everyone is hearing */}
        <section className="space-y-2 px-4 py-3" aria-label="Now playing">
          <h3 className={heading}>{cur ? "Now playing" : station ? "On air" : "Off air"}</h3>
          <div ref={host} className={`${on && armed && cur ? "" : "h-0"} overflow-hidden rounded-lg [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:w-full`} />
          {cur ? (
            <>
              <p className="font-semibold wrap-anywhere">{cur.title}</p>
              <p className="text-xs text-cream/50">queued by {by(cur.by)}</p>
              {cur.dur ? (
                <div className="flex items-center gap-2 font-mono text-[11px] text-cream/50">
                  <span>{fmt(Math.min(elapsed, cur.dur))}</span>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-cream/15">
                    <div className="h-full bg-cream" style={{ width: `${Math.min(100, (elapsed / cur.dur) * 100)}%` }} />
                  </div>
                  <span>{fmt(cur.dur)}</span>
                </div>
              ) : null}
              {failed === key && <p className="text-xs text-red-300">Your browser can&apos;t play this one. Others may still hear it.</p>}
              <button onClick={() => call({ action: "radio", op: "skip" }).catch(() => {})} className="rounded-lg border-[1.5px] border-line px-3 py-1 text-sm hover:border-cream/60">
                Skip song ⏭
              </button>
            </>
          ) : station ? (
            <>
              <p className="font-semibold">{station.name}</p>
              <p className="text-xs text-cream/50">Live station. Plays until someone queues a song.</p>
            </>
          ) : (
            <p className="text-sm text-cream/50">Silence. Add a song below, or pick a station.</p>
          )}
          {on && !armed && (cur || station) && <p className="text-xs text-cream/70">Your browser needs one click on the page before it can play sound.</p>}
        </section>

        {/* 2. just for me */}
        <section className="flex items-center gap-3 px-4 py-3" aria-label="Your sound">
          <button
            onClick={toggle}
            aria-pressed={!on}
            title={on ? "Mute the radio for you only" : "Unmute"}
            className="grid size-8 shrink-0 place-items-center rounded-lg border-[1.5px] border-line hover:border-cream/60 aria-pressed:border-cream aria-pressed:bg-cream aria-pressed:text-ink"
          >
            <span aria-hidden>{on ? "🔊" : "🔇"}</span>
            <span className="sr-only">{on ? "Mute for me" : "Unmute"}</span>
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={vol}
            disabled={!on}
            onChange={(e) => setVol(Number(e.target.value))}
            aria-label="Your volume"
            className="min-w-0 flex-1 accent-cream disabled:opacity-40"
          />
          <span className="w-16 shrink-0 text-right text-xs text-cream/50">{on ? "only you" : "muted"}</span>
        </section>

        {/* 3. add to the queue */}
        <section className="px-4 py-3" aria-label="Add a song">
          <h3 className={heading}>Add a song</h3>
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const u = url;
              setUrl("");
              await call({ action: "radio", op: "add", url: u }).catch(() => setUrl(u));
            }}
          >
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Paste a YouTube link" aria-label="YouTube link" className="w-full rounded-lg border-[1.5px] border-line bg-transparent px-3 py-1.5 text-sm outline-none placeholder:text-cream/35 focus:border-cream/70" />
            <button className="rounded-lg bg-cream px-3 text-sm font-semibold text-ink hover:bg-white disabled:opacity-40" disabled={!url.trim()}>Add</button>
          </form>
          <p className="mt-1.5 text-[11px] text-cream/40">Up to 5 songs each. Official music videos sometimes refuse to play outside YouTube; a lyric or audio upload usually works.</p>
        </section>

        {/* 4. queue */}
        <section className="px-4 py-3" aria-label="Up next">
          <h3 className={heading}>Up next · {Math.max(0, radio.queue.length - 1)}</h3>
          {radio.queue.length > 1 ? (
            <ol className="space-y-1.5 text-sm">
              {radio.queue.slice(1).map((t, i) => (
                <li key={`${t.yt}${i}`} className="flex items-baseline gap-2">
                  <span className="w-4 shrink-0 font-mono text-xs text-cream/40">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate" title={t.title}>{t.title}</span>
                  <span className="shrink-0 text-xs text-cream/40">{by(t.by)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-cream/45">{station ? `Nothing queued: ${station.name} plays after this.` : "Nothing queued."}</p>
          )}
        </section>

        {/* 5. fallback station */}
        <section className="px-4 py-3" aria-label="Station">
          <label className={`${heading} block`} htmlFor="radio-station">When the queue runs out</label>
          <select
            id="radio-station"
            value={radio.station ?? ""}
            onChange={(e) => call({ action: "radio", op: "station", id: e.target.value }).catch(() => {})}
            className="block w-full rounded-lg border-[1.5px] border-line bg-ink px-2 py-1.5 text-sm text-cream"
          >
            <option value="">Silence</option>
            {STATIONS.map((x) => (
              <option key={x.id} value={x.id}>Play {x.name}</option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-cream/40">Changes it for everyone.</p>
        </section>
      </div>
    </div>
  );
}

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** Three bouncing bars: the radio is actually playing for you. */
function Eq() {
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="eq w-[3px] rounded-sm bg-cream" style={{ animationDelay: `${i * -0.25}s` }} />
      ))}
    </span>
  );
}
