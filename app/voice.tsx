"use client";

// Proximity voice chat. Each pair of nearby people with voice on gets a direct WebRTC audio link; the server
// only relays the set-up messages (lib/db.ts voice()). Volume follows distance; other rooms are never heard.
import { useCallback, useEffect, useRef, useState } from "react";
import { roomName } from "./office";

type Pos = { x: number; y: number };
type Data = { t: "offer" | "answer" | "ice" | "bye"; sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit };
export type Signal = { from: string; data: Data };
type Post = (body: Record<string, unknown>) => Promise<unknown>;
type Peer = { pc: RTCPeerConnection; audio: HTMLAudioElement; level?: AnalyserNode; since: number; pend: RTCIceCandidateInit[] };

/** page.tsx hands every poll's signals here. */
export const voiceInbox: { fn?: (list: Signal[]) => void } = {};

const NEAR = 120; // world px (~7 tiles): start a call
const FAR = 160; // hang up past this; volume fades to 0 here
const LOUD = 30; // full volume this close
// ponytail: STUN only. People behind strict NATs (some mobile networks) won't connect; add a TURN server if that bites.
const ICE: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

export const voiceSupported = () => typeof window !== "undefined" && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
const rms = (an: AnalyserNode) => {
  const buf = new Uint8Array(an.fftSize);
  an.getByteTimeDomainData(buf);
  let sum = 0;
  for (const v of buf) sum += ((v - 128) / 128) ** 2;
  return Math.sqrt(sum / buf.length);
};

export function useVoice({ me, pos, voiceIds, post }: { me: string; pos: Record<string, Pos>; voiceIds: string[]; post: Post }) {
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [err, setErr] = useState("");
  const [talking, setTalking] = useState<Set<string>>(new Set());
  const [linked, setLinked] = useState<string[]>([]);
  const local = useRef<MediaStream | null>(null);
  const localLevel = useRef<AnalyserNode | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const tried = useRef(new Map<string, number>()); // last call attempt per person, so failures retry slowly
  const postRef = useRef(post); // page.tsx makes a new post() each render; don't let that re-run effects
  postRef.current = post;
  const say = (op: string) => void postRef.current({ action: "voice", op }).catch(() => {});

  const send = useCallback((to: string, data: Data) => void postRef.current({ action: "voice", op: "signal", to, data }).catch(() => {}), []);
  const sync = () => setLinked([...peers.current.keys()]);

  const close = useCallback((id: string, tell = true) => {
    const p = peers.current.get(id);
    if (!p) return;
    p.pc.close();
    p.audio.srcObject = null;
    peers.current.delete(id);
    if (tell) send(id, { t: "bye" });
    sync();
  }, [send]);

  const open = useCallback((id: string, initiator: boolean) => {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio();
    audio.autoplay = true;
    const peer: Peer = { pc, audio, since: Date.now(), pend: [] };
    peers.current.set(id, peer);
    tried.current.set(id, Date.now());
    for (const t of local.current!.getTracks()) pc.addTrack(t, local.current!);
    pc.onicecandidate = (e) => e.candidate && send(id, { t: "ice", c: e.candidate.toJSON() });
    pc.ontrack = (e) => {
      audio.srcObject = e.streams[0];
      audio.play().catch(() => {});
      if (ctx.current) {
        const an = ctx.current.createAnalyser();
        an.fftSize = 512;
        ctx.current.createMediaStreamSource(e.streams[0]).connect(an); // meter only; the <audio> plays it
        peer.level = an;
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") close(id, false);
    };
    if (initiator)
      pc.createOffer()
        .then((o) => pc.setLocalDescription(o))
        .then(() => send(id, { t: "offer", sdp: pc.localDescription!.toJSON() }))
        .catch(() => close(id));
    sync();
    return peer;
  }, [send, close]);

  // incoming set-up messages
  useEffect(() => {
    const flush = async (p: Peer) => {
      for (const c of p.pend.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
    };
    voiceInbox.fn = async (list) => {
      if (!local.current) return;
      for (const { from, data } of list) {
        let p = peers.current.get(from);
        try {
          if (data.t === "bye") close(from, false);
          else if (data.t === "offer" && data.sdp) {
            if (p) close(from, false);
            p = open(from, false);
            await p.pc.setRemoteDescription(data.sdp);
            await p.pc.setLocalDescription(await p.pc.createAnswer());
            send(from, { t: "answer", sdp: p.pc.localDescription!.toJSON() });
            await flush(p);
          } else if (data.t === "answer" && p && data.sdp) {
            await p.pc.setRemoteDescription(data.sdp);
            await flush(p);
          } else if (data.t === "ice" && p && data.c) {
            // ICE can overtake the offer/answer (separate requests): hold it until the description is in
            if (p.pc.remoteDescription) await p.pc.addIceCandidate(data.c).catch(() => {});
            else p.pend.push(data.c);
          }
        } catch {
          close(from);
        }
      }
    };
    return () => void (voiceInbox.fn = undefined);
  }, [open, close, send]);

  // who's in range: call, hang up, set volumes
  useEffect(() => {
    if (!on) return;
    const mine = pos[me];
    const now = Date.now();
    for (const id of voiceIds) {
      if (id === me) continue;
      const p = pos[id];
      const d = mine && p && roomName(p.x) === roomName(mine.x) ? Math.hypot(p.x - mine.x, p.y - mine.y) : Infinity;
      const peer = peers.current.get(id);
      // the person with the smaller id rings, so two people never call each other at once
      if (!peer && d < NEAR && me < id && now - (tried.current.get(id) ?? 0) > 8000) open(id, true);
      else if (peer && d > FAR) close(id);
      else if (peer && peer.pc.connectionState !== "connected" && now - peer.since > 15000) close(id); // stuck: retry later
      else if (peer) peer.audio.volume = Math.max(0, Math.min(1, (FAR - d) / (FAR - LOUD)));
    }
    for (const id of [...peers.current.keys()]) if (!voiceIds.includes(id)) close(id, false);
  }, [on, pos, voiceIds, me, open, close]);

  // speaking lights
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      const now = new Set<string>();
      if (localLevel.current && !muted && rms(localLevel.current) > 0.04) now.add(me);
      for (const [id, p] of peers.current) if (p.level && rms(p.level) > 0.04) now.add(id);
      setTalking((old) => ([...now].sort().join() === [...old].sort().join() ? old : now));
    }, 150);
    return () => clearInterval(t);
  }, [on, muted, me]);

  const stop = useCallback(() => {
    for (const id of [...peers.current.keys()]) close(id);
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    void ctx.current?.close();
    ctx.current = null;
    setOn(false);
    setTalking(new Set());
    say("off");
  }, [close]);

  const start = useCallback(async () => {
    if (!voiceSupported()) return setErr("Voice needs a secure link (https://…) to bunker. Ask the host to set it up.");
    try {
      local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return setErr("Microphone blocked. Allow it for this site (the icon in the address bar) and try again.");
    }
    ctx.current = new AudioContext();
    localLevel.current = ctx.current.createAnalyser();
    localLevel.current.fftSize = 512;
    ctx.current.createMediaStreamSource(local.current).connect(localLevel.current);
    setMuted(false);
    setErr("");
    setOn(true);
    say("on");
  }, []);

  const toggleMute = () => {
    const next = !muted;
    local.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  // a reload leaves the server thinking our mic is on: clear that, and hang up when the page goes away
  useEffect(() => {
    say("off");
    const bye = () => stopRef.current();
    addEventListener("pagehide", bye);
    return () => removeEventListener("pagehide", bye);
  }, []);
  const stopRef = useRef(stop);
  stopRef.current = stop;

  return { on, muted, err, talking, linked, start, stop, toggleMute, clearErr: () => setErr("") };
}

export type Voice = ReturnType<typeof useVoice>;

/** The office toolbar button: turn voice on/off, mute, see how many people you can hear. */
export function VoiceControl({ v }: { v: Voice }) {
  const base = "rounded-lg border-[1.5px] border-line bg-panel/90 px-3 py-1.5 text-sm font-semibold hover:border-cream/60";
  return (
    <div className="relative flex gap-2">
      {v.on && (
        <button onClick={v.toggleMute} aria-pressed={v.muted} title={v.muted ? "Unmute" : "Mute"} className={`${base} aria-pressed:border-red-400 aria-pressed:text-red-300`}>
          {v.muted ? "🔇" : "🔈"}
        </button>
      )}
      <button
        onClick={() => (v.on ? v.stop() : v.start())}
        aria-pressed={v.on}
        title="Talk to people near you. Walk closer to hear them louder."
        className={`${base} aria-pressed:border-green-400 aria-pressed:text-green-300`}
      >
        🎤 {v.on ? `Voice on · ${v.linked.length} nearby` : "Voice"}
      </button>
      {v.err && (
        <p role="alert" onClick={v.clearErr} className="absolute top-full right-0 mt-2 w-64 cursor-pointer rounded-lg bg-red-900/90 px-3 py-2 text-xs text-cream">
          {v.err}
        </p>
      )}
    </div>
  );
}
