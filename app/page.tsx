"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar, Logo } from "./avatars";
import { Office, roomName, type Fight, type Pos } from "./office";
import { Arcade, Radio, type RadioState } from "./fun";
import { Blocks } from "./blocks";
import { Emote, EMOTES, emoteOf, emoteText, QUICK } from "./emotes";
import { GameDialog, Leaderboard, needsMe, type TableView } from "./tables";
import { useVoice, VoiceControl, voiceInbox } from "./voice";
import { GAMES } from "@/lib/games";
import type { Game } from "@/lib/arcade";
import type { Outfit } from "@/lib/outfits";

type User = { id: string; name: string; avatar: string; char?: string; outfit?: Outfit; fighter?: string; pet?: string; wins?: number; won?: Record<string, number>; unlocked?: string[]; bio: string; tags: string[] };
type Item = { id: number; kind: "msg" | "post" | "idea" | "reply"; userId: string; text: string; image: string | null; reactions: Record<string, string[]>; at: number; votes?: string[]; parent?: number };
type State = { me: string; rev: number; online: string[]; voice?: string[]; pos: Record<string, Pos>; fight?: Record<string, Fight>; games: Game[]; tables: TableView[]; skew: number; radio: RadioState; users: User[]; items: Item[] };
type View = "chat" | "office" | "posts" | "ideas";
type Profile = Pick<User, "name" | "avatar" | "bio" | "tags">;

const AVATARS = ["bunny", "cat", "ghost", "bear", "frog", "rice"]; // keep in sync with lib/db.ts
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"]; // keep in sync with lib/db.ts
const TOKEN_KEY = "bunker-token";
// ponytail: polling. 4x a second in the office (people move), 1s elsewhere; swap for SSE/WebSocket if the room gets busy.
const POLL_MS = 1000;
export const OFFICE_POLL_MS = 250;
const TAGLINE = "our digital selves, somewhere we can chill.";

const btn = "rounded-lg bg-cream px-4 py-2 font-semibold text-ink transition hover:bg-white disabled:opacity-40";
const field = "w-full rounded-lg border-[1.5px] border-line bg-transparent px-3 py-2 outline-none placeholder:text-cream/35 focus:border-cream/70";

export default function Home() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [s, setS] = useState<State | null>(null);
  const [err, setErr] = useState("");
  const rev = useRef(0);

  useEffect(() => setToken(localStorage.getItem(TOKEN_KEY)), []);
  useEffect(() => {
    if (!err) return;
    const t = setTimeout(() => setErr(""), 4000);
    return () => clearTimeout(t);
  }, [err]);

  const refresh = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`/api?rev=${rev.current}`, { headers: { "x-token": token } }).catch(() => null);
    if (res?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      setToken(null);
      return;
    }
    if (!res?.ok) return;
    const d = await res.json();
    if (d.signals?.length) voiceInbox.fn?.(d.signals);
    rev.current = d.rev;
    const skew = d.now - Date.now(); // server clock minus ours, for the radio
    setS((prev) => (d.users ? { ...d, skew } : prev && { ...prev, online: d.online, voice: d.voice, pos: d.pos, fight: d.fight, games: d.games, tables: d.tables, skew }));
  }, [token]);

  // One request at a time (no overlapping polls arriving out of order), faster while the office is open and visible.
  const fast = useRef(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let live = true;
    const loop = async () => {
      await refresh();
      if (live) t = setTimeout(loop, fast.current && !document.hidden ? OFFICE_POLL_MS : POLL_MS);
    };
    loop();
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [refresh]);

  // Office walking and punching: fire-and-forget, results come back with the next poll.
  const post = (body: Record<string, unknown>) =>
    fetch("/api", {
      method: "POST",
      headers: { "content-type": "application/json", "x-token": token ?? "" },
      body: JSON.stringify(body),
    })
      .then((r) => r.json())
      .catch(() => null);

  const call = async (body: Record<string, unknown>) => {
    const res = await fetch("/api", {
      method: "POST",
      headers: { "content-type": "application/json", "x-token": token ?? "" },
      body: JSON.stringify(body),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error ?? "Something went wrong");
      throw new Error(d.error);
    }
    rev.current = 0; // force a full refresh
    refresh();
    return d;
  };

  if (token === undefined) return null;
  return (
    <>
      {!token ? (
        <Join
          onJoin={async (p) => {
            const { token } = await call({ action: "join", ...p });
            localStorage.setItem(TOKEN_KEY, token);
            setToken(token);
          }}
        />
      ) : s ? (
        <Room s={s} call={call} post={post} setFast={(on) => {
          fast.current = on;
        }} />
      ) : (
        <div className="grid h-dvh place-items-center font-mono text-sm text-cream/50">opening the bunker…</div>
      )}
      {err && (
        <div role="alert" className="fixed bottom-5 left-1/2 -translate-x-1/2 rounded-lg bg-cream px-4 py-2 text-sm font-medium text-ink shadow-lg">
          {err}
        </div>
      )}
    </>
  );
}

/* ---------- onboarding ---------- */

function Join({ onJoin }: { onJoin: (p: Profile) => Promise<void> }) {
  return (
    <main className="halftone grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm rounded-2xl border-[1.5px] border-line bg-panel p-7">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={64} />
          <h1 className="mt-2 text-4xl font-bold tracking-tight">bunker</h1>
          <p className="mt-1 font-mono text-xs tracking-[0.25em] text-cream/50 uppercase">group chat</p>
          <p className="mt-4 text-sm text-cream/70"><span className="block font-mono text-cream/90">{TAGLINE}</span>Pick a name and a face. No email, no password.</p>
        </div>
        <ProfileForm submitLabel="Enter the bunker" onSubmit={onJoin} />
      </div>
    </main>
  );
}

function ProfileForm({ initial, submitLabel, onSubmit }: { initial?: User; submitLabel: string; onSubmit: (p: Profile) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [avatar, setAvatar] = useState(initial?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [tags, setTags] = useState(initial?.tags.join(", ") ?? "");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const t = tags.split(",").map((x) => x.trim()).filter(Boolean);
        await onSubmit({ name, avatar, bio, tags: t }).catch(() => {});
        setBusy(false);
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Avatar</legend>
        <div className="flex flex-wrap gap-2">
          {AVATARS.map((a) => (
            <label key={a} className="cursor-pointer rounded-[30%] outline-offset-2 has-checked:outline-2 has-checked:outline-cream has-focus-visible:outline-2">
              <input type="radio" name="avatar" value={a} checked={avatar === a} onChange={() => setAvatar(a)} className="sr-only" aria-label={a} />
              <Avatar kind={a} size={44} />
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-medium">
        Name
        <input className={`${field} mt-1`} value={name} onChange={(e) => setName(e.target.value)} maxLength={24} required placeholder="Anonymous Otter" />
      </label>
      <label className="block text-sm font-medium">
        About <span className="font-normal text-cream/40">(optional)</span>
        <textarea className={`${field} mt-1 resize-none`} rows={2} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} placeholder="Say something about yourself" />
      </label>
      <label className="block text-sm font-medium">
        Tags <span className="font-normal text-cream/40">(comma separated, up to 3)</span>
        <input className={`${field} mt-1`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="night owl, coffee, memes" />
      </label>
      <button className={`${btn} w-full`} disabled={busy || !name.trim()}>
        {submitLabel}
      </button>
    </form>
  );
}

/* ---------- room ---------- */

type Call = (body: Record<string, unknown>) => Promise<unknown>;

function Room({ s, call, post, setFast }: { s: State; call: Call; post: (body: Record<string, unknown>) => Promise<unknown>; setFast: (on: boolean) => void }) {
  const [view, setView] = useState<View>("office");
  const voiceChat = useVoice({ me: s.me, pos: s.pos, voiceIds: s.voice ?? [], post });
  useEffect(() => {
    setFast(view === "office");
  }, [view, setFast]);
  const [profile, setProfile] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [arcadeOpen, setArcadeOpen] = useState(false);
  const [radioOpen, setRadioOpen] = useState(false);
  const [tableGame, setTableGame] = useState<string | null>(null);
  const [board, setBoard] = useState(false);
  const [blocks, setBlocks] = useState(false);
  const waiting = s.tables.find((t) => needsMe(t, s.me));
  // Left sidebar (rooms + members). Remembered per browser; Room only renders client-side, so localStorage is safe here.
  const [navOpen, setNavOpen] = useState(() => localStorage.getItem("bunker-nav") !== "closed");
  const toggleNav = () => {
    localStorage.setItem("bunker-nav", navOpen ? "closed" : "open");
    setNavOpen(!navOpen);
  };
  const users = Object.fromEntries(s.users.map((u) => [u.id, u]));
  const online = new Set(s.online);
  const me = users[s.me];
  const posts = s.items.filter((i) => i.kind === "post");
  const feed = s.items.filter((i) => i.kind === "msg" || i.kind === "post");
  const ideas = s.items.filter((i) => i.kind === "idea");
  const members = [...s.users].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)) || a.name.localeCompare(b.name));
  const ctx = { users, online, me: s.me, call, openProfile: setProfile, openPosts: () => setView("posts") };

  // "/" jumps to the message box from anywhere (opening the office chat panel if hidden); Esc in the box goes back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? "") || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setChatOpen(true);
      if (view === "posts" || view === "ideas") setView("chat");
      requestAnimationFrame(() => document.getElementById("chat-input")?.focus());
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [view]);

  const tab = (v: View, label: React.ReactNode) => (
    <button
      onClick={() => setView(v)}
      aria-current={view === v}
      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-cream/70 hover:bg-cream/5 aria-[current=true]:bg-cream aria-[current=true]:text-ink"
    >
      {label}
    </button>
  );

  return (
    <div className={`grid h-dvh ${navOpen ? "md:grid-cols-[260px_minmax(0,1fr)]" : ""}`}>
      <aside id="bunker-nav" className={`hidden min-h-0 flex-col border-r-[1.5px] border-line bg-panel ${navOpen ? "md:flex" : ""}`}>
        <div className="flex items-center gap-2 px-5 py-5">
          <Logo />
          <span className="text-2xl font-bold tracking-tight">bunker</span>
        </div>
        <nav className="space-y-1 px-3">
          {tab("chat", <><span className="font-mono">#</span> lounge</>)}
          {tab("office", <><span className="font-mono">⌂</span> office</>)}
          {tab("posts", <><span className="font-mono">▤</span> posts <span className="ml-auto font-mono text-xs opacity-60">{posts.length}</span></>)}
          {tab("ideas", <><span className="font-mono">✦</span> suggestions <span className="ml-auto font-mono text-xs opacity-60">{ideas.length}</span></>)}
        </nav>
        <h2 className="mt-6 px-5 pb-2 font-mono text-xs tracking-widest text-cream/45 uppercase">Members · {s.users.length}</h2>
        <ul className="min-h-0 flex-1 overflow-y-auto px-3">
          {members.map((u) => (
            <li key={u.id}>
              <button onClick={() => setProfile(u.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-cream/5">
                <Avatar kind={u.avatar} size={30} online={online.has(u.id)} />
                <span className={`truncate text-sm ${online.has(u.id) ? "" : "text-cream/45"}`}>
                  {u.name}
                  {u.id === s.me && <span className="text-cream/40"> (you)</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button onClick={() => setProfile(s.me)} className="flex items-center gap-3 border-t-[1.5px] border-line px-5 py-3 text-left hover:bg-cream/5">
          <Avatar kind={me.avatar} size={34} online />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{me.name}</span>
            <span className="block text-xs text-cream/45">Edit profile</span>
          </span>
        </button>
      </aside>

      <main className="flex min-h-0 flex-col">
        <header className="flex items-center gap-3 border-b-[1.5px] border-line px-5 py-3.5">
          <button
            onClick={toggleNav}
            aria-expanded={navOpen}
            aria-controls="bunker-nav"
            aria-label={navOpen ? "Hide sidebar" : "Show sidebar"}
            title={navOpen ? "Hide sidebar" : "Show sidebar"}
            className="hidden size-9 shrink-0 place-items-center rounded-lg border-[1.5px] border-line text-cream/70 hover:border-cream/60 hover:text-cream md:grid"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16" />
              {navOpen ? <path d="M15.5 10l-2 2 2 2" strokeLinecap="round" /> : <path d="M13.5 10l2 2-2 2" strokeLinecap="round" />}
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold">{view === "chat" ? <><span className="font-mono">#</span> lounge</> : view === "office" ? roomName(s.pos[s.me]?.x) : view === "ideas" ? "Suggestions" : "Posts"}</h1>
            <p className="text-xs text-cream/50">
              {view === "office" && <>{TAGLINE} · </>}
              {s.users.length} members · {online.size} online
            </p>
          </div>
          <Radio radio={s.radio} skew={s.skew} users={users} call={call} open={radioOpen} setOpen={setRadioOpen} />
          {view === "office" && (
            <button onClick={() => setChatOpen(!chatOpen)} aria-pressed={chatOpen} className="rounded-lg border-[1.5px] border-line px-3 py-1.5 text-sm hover:border-cream/60">
              {chatOpen ? "Hide chat" : "Show chat"}
            </button>
          )}
          <div className={`flex gap-1 ${navOpen ? "md:hidden" : ""}`}>
            <select value={view} onChange={(e) => setView(e.target.value as View)} aria-label="View" className="rounded-lg border-[1.5px] border-line bg-ink px-2 py-1.5 text-sm">
              <option value="chat">Chat</option>
              <option value="office">Office</option>
              <option value="posts">Posts</option>
              <option value="ideas">Suggestions</option>
            </select>
            <button onClick={() => setProfile(s.me)} aria-label="Your profile">
              <Avatar kind={me.avatar} size={34} />
            </button>
          </div>
        </header>
        {view === "chat" && <Chat items={feed} {...ctx} />}
        {view === "posts" && <Posts posts={posts} {...ctx} />}
        {view === "ideas" && <Suggestions items={s.items} {...ctx} />}
        {view === "office" && (
          <div className="flex min-h-0 flex-1">
            <Office
              me={s.me}
              people={s.users.filter((u) => online.has(u.id) || u.id === s.me)}
              pos={s.pos}
              bubbles={bubbles(s.items)}
              fight={s.fight ?? {}}
              onMove={(p) => void post({ action: "move", ...p })}
              onPunch={(p) => post({ action: "punch", ...p }) as Promise<{ hits?: string[] } | null>}
              onRedeem={(code) => call({ action: "redeem", code })}
              onLook={(look) => call({ action: "look", ...look })}
              onArcade={() => setArcadeOpen(true)}
              onRadio={() => setRadioOpen(true)}
              onGame={(g) => (g === "leaderboard" ? setBoard(true) : g === "blocks" ? setBlocks(true) : setTableGame(g))}
              voice={{ on: s.voice ?? [], talking: voiceChat.talking }}
              toolbar={<VoiceControl v={voiceChat} />}
            />
            {chatOpen && (
              <aside className="flex w-[min(22rem,40%)] shrink-0 flex-col border-l-[1.5px] border-line" aria-label="Chat">
                <Chat items={feed} {...ctx} />
              </aside>
            )}
          </div>
        )}
      </main>

      <Arcade open={arcadeOpen} onClose={() => setArcadeOpen(false)} games={s.games} me={s.me} users={users} call={call} />
      {!arcadeOpen && myTurn(s.games, s.me) && (
        <button onClick={() => setArcadeOpen(true)} className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full bg-cream px-4 py-2 text-sm font-semibold text-ink shadow-lg">
          🕹️ Your move in Connect Four
        </button>
      )}
      <Blocks open={blocks} onClose={() => setBlocks(false)} />
      <Leaderboard open={board} onClose={() => setBoard(false)} me={s.me} users={users} />
      <GameDialog game={tableGame} onClose={() => setTableGame(null)} onSwitch={setTableGame} tables={s.tables} me={s.me} users={users} call={call} chat={<Chat items={feed} {...ctx} emotes />} bubbles={bubbles(s.items)} />
      {!tableGame && waiting && (
        <button onClick={() => setTableGame(waiting.game)} className="fixed bottom-36 left-1/2 z-40 -translate-x-1/2 rounded-full bg-cream px-4 py-2 text-sm font-semibold text-ink shadow-lg">
          {GAMES[waiting.game].emoji} Your move in {GAMES[waiting.game].name}
        </button>
      )}
      <ProfileDialog user={profile ? users[profile] : null} isMe={profile === s.me} online={!!profile && online.has(profile)} call={call} onClose={() => setProfile(null)} />
    </div>
  );
}

type Ctx = { users: Record<string, User>; online: Set<string>; me: string; call: Call; openProfile: (id: string) => void; openPosts: () => void };

/* ---------- chat ---------- */

function Chat({ items, users, me, call, openProfile, openPosts, online, emotes }: Ctx & { items: Item[]; emotes?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [quick, setQuick] = useState(false); // game window: the sticker + quick-chat panel
  const say = (text: string) => (setQuick(false), call({ action: "send", kind: "msg", text }).catch(() => {}));
  const last = items.at(-1)?.id;

  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);

  return (
    <>
      <div ref={box} className="halftone min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-6 md:px-6">
        {items.length === 0 && <p className="mt-20 text-center text-sm text-cream/45">It&apos;s quiet in here. Say hi. <span className="block font-mono text-xs">{TAGLINE}</span></p>}
        {items.map((i) => {
          const u = users[i.userId];
          const mine = i.userId === me;
          return (
            <div key={i.id} className={`group flex gap-3 ${mine ? "flex-row-reverse" : ""}`}>
              <button onClick={() => openProfile(i.userId)} aria-label={`${u?.name} profile`} className="self-start">
                <Avatar kind={u?.avatar ?? "bunny"} online={online.has(i.userId)} />
              </button>
              <div className={`flex min-w-0 max-w-[75%] flex-col ${mine ? "items-end" : "items-start"}`}>
                <div className="mb-1 flex items-baseline gap-2 text-sm">
                  <span className="font-semibold">{mine ? "You" : u?.name}</span>
                  <time className="text-xs text-cream/45">{when(i.at)}</time>
                </div>
                {i.kind === "msg" ? (
                  <>
                    {i.image && (
                      <a href={`/api?image=${i.id}`} target="_blank" rel="noreferrer" className="mb-1 block">
                        <img
                          src={`/api?image=${i.id}`}
                          alt={`Photo from ${u?.name}`}
                          onLoad={() => i.id === last && box.current?.scrollTo(0, box.current.scrollHeight)}
                          className="max-h-72 max-w-full rounded-2xl border-[1.5px] border-line object-cover"
                        />
                      </a>
                    )}
                    {emoteOf(i.text) ? (
                      <Emote name={emoteOf(i.text)!} size={56} className="card-in" />
                    ) : i.text && (
                      <p className={`rounded-2xl bg-cream px-3.5 py-2 text-[15px] font-medium wrap-anywhere whitespace-pre-wrap text-ink ${mine ? "rounded-tr-sm" : "rounded-tl-sm"}`}>
                        {i.text}
                      </p>
                    )}
                  </>
                ) : (
                  <button onClick={openPosts} className="w-72 max-w-full overflow-hidden rounded-xl border-[1.5px] border-line bg-panel text-left hover:border-cream/60">
                    <span className="block px-3 pt-2 font-mono text-[11px] tracking-widest text-cream/45 uppercase">shared a post</span>
                    {i.text && <span className="line-clamp-3 px-3 pt-1 pb-2 text-sm wrap-anywhere whitespace-pre-wrap">{i.text}</span>}
                    {i.image && <img src={`/api?image=${i.id}`} alt="" className="max-h-48 w-full object-cover" />}
                  </button>
                )}
                <Reactions item={i} me={me} users={users} call={call} />
              </div>
            </div>
          );
        })}
      </div>
      {emotes && quick && (
        <div className="space-y-2 border-t-[1.5px] border-line px-3 pt-2">
          <div className="grid grid-cols-6 gap-1" role="group" aria-label="Stickers">
            {EMOTES.map((e) => (
              <button key={e} type="button" onClick={() => say(emoteText(e))} title={e} className="grid place-items-center rounded-lg p-1 transition-transform hover:scale-110 hover:bg-cream/10">
                <Emote name={e} size={32} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Quick chat">
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => say(q)} className="rounded-full border-[1.5px] border-line px-2 py-0.5 text-xs whitespace-nowrap hover:border-cream/60">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
      {image && (
        <div className="flex items-center gap-3 border-t-[1.5px] border-line px-4 pt-3">
          <img src={image} alt="Photo to send" className="h-16 rounded-lg object-cover" />
          <button type="button" onClick={() => setImage(null)} className="text-sm text-cream/60 hover:text-cream">
            Remove
          </button>
        </div>
      )}
      <form
        className={`flex gap-2 p-3 md:p-4 ${image || (emotes && quick) ? "" : "border-t-[1.5px] border-line"}`}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() && !image) return;
          const [t, img] = [text, image];
          setText("");
          setImage(null);
          await call({ action: "send", kind: "msg", text: t, image: img }).catch(() => (setText(t), setImage(img)));
        }}
      >
        {emotes && (
          <button type="button" onClick={() => setQuick(!quick)} aria-pressed={quick} aria-label="Stickers and quick chat" title="Stickers and quick chat" className={`grid shrink-0 place-items-center rounded-lg border-[1.5px] px-1.5 ${quick ? "border-cream bg-cream/10" : "border-line hover:border-cream/60"}`}>
            <Emote name="laugh" size={24} />
          </button>
        )}
        <label className="grid shrink-0 cursor-pointer place-items-center rounded-lg border-[1.5px] border-line px-2.5 hover:border-cream/60 has-focus-visible:outline-2" title="Add photo">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="9" cy="10" r="1.5" />
            <path d="M21 16l-5-5-9 8" />
          </svg>
          <input type="file" accept="image/*" className="sr-only" aria-label="Add photo" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) setImage(await shrink(f).catch((e) => (alert(e.message), null)));
          }} />
        </label>
        <input
          className={field}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={async (e) => {
            const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/"));
            if (f) setImage(await shrink(f).catch((e) => (alert(e.message), null)));
          }}
          maxLength={2000}
          id="chat-input"
          onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
          placeholder="Message #lounge… ( / to focus, Esc to leave)"
          aria-label="Message"
        />
        <button className={`${btn} px-3`} disabled={!text.trim() && !image} aria-label="Send">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M3 11l18-8-8 18-2-8z" />
          </svg>
        </button>
      </form>
    </>
  );
}

/* ---------- posts ---------- */

function Posts({ posts, users, me, call, openProfile }: Ctx & { posts: Item[] }) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="halftone min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <div className="mx-auto max-w-xl space-y-5">
        <form
          className="rounded-2xl border-[1.5px] border-line bg-panel p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await call({ action: "send", kind: "post", text, image })
              .then(() => (setText(""), setImage(null)))
              .catch(() => {});
            setBusy(false);
          }}
        >
          <textarea
            className="w-full resize-none bg-transparent text-[15px] outline-none placeholder:text-cream/35"
            rows={3}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What's happening in the bunker?"
            aria-label="Post text"
          />
          {image && (
            <div className="relative mt-2">
              <img src={image} alt="Attachment preview" className="max-h-72 w-full rounded-lg object-cover" />
              <button type="button" onClick={() => setImage(null)} className="absolute top-2 right-2 rounded-md bg-ink/80 px-2 py-0.5 text-sm">
                Remove
              </button>
            </div>
          )}
          <div className="mt-3 flex items-center justify-between">
            <label className="cursor-pointer rounded-lg border-[1.5px] border-line px-3 py-1.5 text-sm hover:border-cream/60 has-focus-visible:outline-2">
              Add photo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) setImage(await shrink(f).catch((e) => (alert(e.message), null)));
                }}
              />
            </label>
            <button className={btn} disabled={busy || (!text.trim() && !image)}>
              Post
            </button>
          </div>
        </form>

        {posts.length === 0 && <p className="pt-10 text-center text-sm text-cream/45">No posts yet. Be the first.</p>}
        {[...posts].reverse().map((p) => {
          const u = users[p.userId];
          return (
            <article key={p.id} className="overflow-hidden rounded-2xl border-[1.5px] border-line bg-panel">
              <header className="flex items-center gap-3 px-4 pt-4">
                <button onClick={() => openProfile(p.userId)} aria-label={`${u?.name} profile`}>
                  <Avatar kind={u?.avatar ?? "bunny"} />
                </button>
                <div>
                  <div className="font-semibold">{u?.name}</div>
                  <time className="text-xs text-cream/45">{when(p.at)}</time>
                </div>
              </header>
              {p.text && <p className="px-4 pt-3 text-[15px] wrap-anywhere whitespace-pre-wrap">{p.text}</p>}
              {p.image && <img src={`/api?image=${p.id}`} alt="" className="mt-3 max-h-[32rem] w-full object-cover" />}
              <div className="group px-4 pt-1 pb-3">
                <Reactions item={p} me={me} users={users} call={call} always />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- suggestions ---------- */

// Members suggest things, vote (one vote each, toggle) and talk each one through. Most votes on top.
function Suggestions({ items, users, me, call, openProfile }: Ctx & { items: Item[] }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const ideas = items.filter((i) => i.kind === "idea").sort((a, b) => (b.votes?.length ?? 0) - (a.votes?.length ?? 0) || b.at - a.at);

  return (
    <div className="halftone min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <div className="mx-auto max-w-xl space-y-4">
        <form
          className="flex gap-2 rounded-2xl border-[1.5px] border-line bg-panel p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await call({ action: "send", kind: "idea", text }).then(() => setText("")).catch(() => {});
            setBusy(false);
          }}
        >
          <input className={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="What should the bunker have or do?" aria-label="Your suggestion" />
          <button className={btn} disabled={busy || !text.trim()}>Suggest</button>
        </form>

        {ideas.length === 0 && <p className="pt-10 text-center text-sm text-cream/45">No suggestions yet. Got an idea?</p>}
        {ideas.map((idea, rank) => {
          const u = users[idea.userId];
          const votes = idea.votes ?? [];
          const voted = votes.includes(me);
          const replies = items.filter((r) => r.kind === "reply" && r.parent === idea.id);
          return (
            <article key={idea.id} className="rounded-2xl border-[1.5px] border-line bg-panel p-4">
              <div className="flex gap-3">
                <button
                  onClick={() => call({ action: "vote", id: idea.id }).catch(() => {})}
                  aria-pressed={voted}
                  aria-label={`${voted ? "Remove vote" : "Vote"} (${votes.length})`}
                  title={votes.map((id) => (id === me ? "You" : users[id]?.name ?? "someone")).join(", ")}
                  className={`flex w-12 shrink-0 flex-col items-center self-start rounded-lg border-[1.5px] py-1.5 ${voted ? "border-cream bg-cream text-ink" : "border-line hover:border-cream/60"}`}
                >
                  <span aria-hidden>▲</span>
                  <span className="font-mono text-sm font-bold">{votes.length}</span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] wrap-anywhere whitespace-pre-wrap">{idea.text}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs text-cream/50">
                    {rank === 0 && votes.length > 1 && <span className="font-mono text-cream/80">#1</span>}
                    <button onClick={() => openProfile(idea.userId)} className="hover:text-cream">{u?.name}</button>
                    <time>{when(idea.at)}</time>
                    <button onClick={() => setOpen(open === idea.id ? null : idea.id)} aria-expanded={open === idea.id} className="hover:text-cream">
                      💬 {replies.length} {replies.length === 1 ? "comment" : "comments"}
                    </button>
                  </div>
                </div>
              </div>
              {open === idea.id && <Replies idea={idea.id} replies={replies} users={users} call={call} openProfile={openProfile} />}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Replies({ idea, replies, users, call, openProfile }: { idea: number; replies: Item[]; users: Record<string, User>; call: Call; openProfile: (id: string) => void }) {
  const [text, setText] = useState("");
  return (
    <div className="mt-3 space-y-2 border-t-[1.5px] border-line pt-3">
      {replies.map((r) => (
        <div key={r.id} className="flex gap-2 text-sm">
          <button onClick={() => openProfile(r.userId)} aria-label={`${users[r.userId]?.name} profile`} className="self-start">
            <Avatar kind={users[r.userId]?.avatar ?? "bunny"} size={24} />
          </button>
          <p className="min-w-0 wrap-anywhere whitespace-pre-wrap">
            <span className="font-semibold">{users[r.userId]?.name}</span> <span className="text-cream/80">{r.text}</span>{" "}
            <time className="text-xs text-cream/40">{when(r.at)}</time>
          </p>
        </div>
      ))}
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const t = text;
          setText("");
          await call({ action: "send", kind: "reply", parent: idea, text: t }).catch(() => setText(t));
        }}
      >
        <input className={`${field} py-1.5 text-sm`} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Add a comment…" aria-label="Comment" />
        <button className={`${btn} py-1.5 text-sm`} disabled={!text.trim()}>Send</button>
      </form>
    </div>
  );
}

/* ---------- reactions ---------- */

// Chips for existing reactions + a "+" that opens the emoji row. `always` keeps "+" visible (posts);
// in chat it only appears on hover, except on touch screens where there is no hover.
function Reactions({ item, me, users, call, always }: { item: Item; me: string; users: Record<string, User>; call: Call; always?: boolean }) {
  const [open, setOpen] = useState(false);
  const react = (emoji: string) => (setOpen(false), call({ action: "react", id: item.id, emoji }).catch(() => {}));
  const used = REACTIONS.filter((e) => item.reactions[e]?.length);
  const chip = "inline-flex h-7 items-center gap-1 rounded-full border-[1.5px] px-2 text-sm";

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {used.map((e) => {
        const who = item.reactions[e];
        const mine = who.includes(me);
        return (
          <button
            key={e}
            onClick={() => react(e)}
            aria-pressed={mine}
            title={who.map((id) => (id === me ? "You" : users[id]?.name ?? "someone")).join(", ")}
            className={`${chip} ${mine ? "border-cream bg-cream/15" : "border-line hover:border-cream/60"}`}
          >
            {e} <span className="text-xs font-semibold">{who.length}</span>
          </button>
        );
      })}
      {open ? (
        <div className="flex items-center gap-0.5 rounded-full border-[1.5px] border-line bg-panel px-1" role="group" aria-label="Pick a reaction">
          {REACTIONS.map((e) => (
            <button key={e} onClick={() => react(e)} aria-label={`React ${e}`} className="grid size-8 place-items-center rounded-full text-lg transition hover:scale-125">
              {e}
            </button>
          ))}
          <button onClick={() => setOpen(false)} aria-label="Close reactions" className="px-1.5 text-cream/50 hover:text-cream">×</button>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          aria-label="Add reaction"
          className={`${chip} border-line text-cream/60 hover:border-cream/60 hover:text-cream focus-visible:opacity-100 ${
            always || used.length ? "" : "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
          }`}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="12" r="8" />
            <path d="M8 14q3 3 6 0M8.5 9.5h.01M13.5 9.5h.01M20 3v4M18 5h4" />
          </svg>
        </button>
      )}
    </div>
  );
}

/* ---------- profile ---------- */

function ProfileDialog({ user, isMe, online, call, onClose }: { user: User | null; isMe: boolean; online: boolean; call: Call; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (user && !ref.current?.open) ref.current?.showModal();
    if (!user) {
      ref.current?.close();
      setEditing(false);
    }
  }, [user]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border-[1.5px] border-line bg-panel p-0 text-cream"
    >
      {user && (
        <>
          <div className="flex items-center justify-between border-b-[1.5px] border-line px-4 py-2.5">
            <h2 className="font-semibold">Profile</h2>
            <button onClick={() => ref.current?.close()} aria-label="Close" className="text-xl leading-none text-cream/60 hover:text-cream">
              ×
            </button>
          </div>
          {editing ? (
            <div className="p-5">
              <ProfileForm
                initial={user}
                submitLabel="Save"
                onSubmit={async (p) => {
                  await call({ action: "profile", ...p });
                  setEditing(false);
                }}
              />
            </div>
          ) : (
            <>
              <div className="halftone h-20 border-b-[1.5px] border-line" />
              <div className="px-5 pb-5">
                <div className="-mt-10 flex items-end gap-4">
                  <Avatar kind={user.avatar} size={84} online={online} />
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="truncate text-xl font-bold">{user.name}</div>
                    <div className="text-sm text-cream/55">{online ? "Online" : "Offline"}</div>
                  </div>
                  {isMe && (
                    <button onClick={() => setEditing(true)} className="mb-1 rounded-lg border-[1.5px] border-line px-3 py-1 text-sm hover:border-cream/60">
                      Edit
                    </button>
                  )}
                </div>
                {user.tags.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {user.tags.map((t) => (
                      <span key={t} className="rounded-lg border-[1.5px] border-line px-2.5 py-1 text-sm">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                <h3 className="mt-5 mb-1.5 font-semibold">About</h3>
                <p className="rounded-lg border-[1.5px] border-line px-3 py-2.5 text-sm wrap-anywhere whitespace-pre-wrap text-cream/80">{user.bio || "Nothing here yet."}</p>
              </div>
            </>
          )}
        </>
      )}
    </dialog>
  );
}

/* ---------- utils ---------- */

const myTurn = (games: Game[], me: string) => games.some((g) => g.winner === -1 && g.p[1] && g.p[g.turn] === me);

// Latest chat line per person from the last 6s, shown as a speech bubble in the office and at card tables.
function bubbles(items: Item[]) {
  const out: Record<string, string> = {};
  const since = Date.now() - 6000;
  for (const i of items) if (i.kind === "msg" && i.at > since) out[i.userId] = i.text ? (i.text.length > 60 ? i.text.slice(0, 60) + "…" : i.text) : "📷";
  return out;
}

function when(at: number) {
  const d = new Date(at);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`;
}

async function shrink(file: File): Promise<string> {
  // GIFs go up untouched: redrawing on a canvas would keep only the first frame.
  if (file.type === "image/gif") {
    if (file.size > 10_000_000) throw new Error("That GIF is over 10MB. Try a smaller one.");
    return new Promise((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as string);
      r.onerror = () => fail(new Error("Couldn't read that GIF"));
      r.readAsDataURL(file);
    });
  }
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}
