import { addItem, createUser, image, move, play, punch, radio, redeem, table, snapshot, toggleReaction, toggleVote, updateLook, updateUser, voice } from "@/lib/db";

// One RPC-style endpoint: GET ?rev=N (poll) | GET ?image=ID | POST { action, ... }
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.has("image")) {
    const img = image(Number(q.get("image")));
    if (!img) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(img.bytes), {
      headers: { "content-type": img.mime, "cache-control": "public, max-age=31536000, immutable" },
    });
  }
  return run(() => snapshot(req.headers.get("x-token"), Number(q.get("rev") ?? 0)));
}

export async function POST(req: Request) {
  const token = req.headers.get("x-token");
  const body = await req.json().catch(() => ({}));
  return run(() => {
    switch (body.action) {
      case "join": return createUser(body);
      case "profile": return updateUser(token, body);
      case "send": return addItem(token, body);
      case "look": return updateLook(token, body);
      case "move": return move(token, body);
      case "punch": return punch(token, body);
      case "redeem": return redeem(token, body);
      case "arcade": return play(token, body);
      case "table": return table(token, body);
      case "radio": return radio(token, body);
      case "voice": return voice(token, body);
      case "vote": return toggleVote(token, body.id);
      case "react": return toggleReaction(token, body.id, body.emoji);
      default: throw new Error("Unknown action");
    }
  });
}

async function run(fn: () => unknown) {
  try {
    return Response.json((await fn()) ?? { ok: true });
  } catch (e) {
    const msg = (e as Error).message;
    return Response.json({ error: msg }, { status: msg === "Unknown user" ? 401 : 400 });
  }
}
