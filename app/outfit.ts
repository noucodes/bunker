"use client";

// Builds a character sprite sheet wearing an outfit: recolours shirt/pants/shoes using the masks from
// scripts/make_masks.py, then draws a hat on every frame (found by locating the top of the head).
import { COLORS, HAIR, SKIN, type Outfit } from "@/lib/outfits";

// Hats: 16 columns wide, drawn centred on the head; bottom row overlaps the hair by OVERLAP px.
// side = facing right (mirrored for left); front is also used from behind.
const HAT_PAL: Record<string, string> = {
  o: "#3a3a50", R: "#c8373c", r: "#93283a", W: "#f0ece4", w: "#c9c4cf", B: "#4f86c6", b: "#365f96",
  K: "#2b2b33", k: "#45454f", Y: "#f0c33c", y: "#b8892a", N: "#8a5a3a", n: "#6a432b", C: "#5aa0e0",
};
const OVERLAP = 3;
const HAT_ART: Record<string, { front: string[]; side: string[] }> = {
  santa: {
    front: ["..........oWWo..", ".........ooWWo..", "........oRRoo...", "......ooRRRRo...", ".....oRRRRRRro..", "....oRRRRRRRRro.", "..oWWWWWWWWWWWo.", "..owwwwwwwwwwwo."],
    side: ["..oWWo..........", "..oWWoo.........", "...ooRRo........", "...oRRRRoo......", "..oRRRRRRRo.....", ".oRRRRRRRRRo....", ".oWWWWWWWWWWWo..", ".owwwwwwwwwwwo.."],
  },
  beanie: {
    front: [".......oo.......", "......oWWo......", "....ooBBBBoo....", "...oBBBBBBBBo...", "..oBBBBBBBBBBo..", "..oWWWWWWWWWWo..", "..owwwwwwwwwwo.."],
    side: [".....oo.........", "....oWWo........", "...ooBBBBoo.....", "..oBBBBBBBBBo...", ".oBBBBBBBBBBBo..", ".oWWWWWWWWWWWo..", ".owwwwwwwwwwwo.."],
  },
  cap: {
    front: ["....oooooooo....", "...oRRRRRRRRo...", "..oRRRWWRRRRRo..", "..oRRRRRRRRRRo..", "..orrrrrrrrrro..", "..oooooooooooo.."],
    side: ["...oooooooo.....", "..oRRRRRRRRo....", ".oRRRRRWWRRRo...", ".oRRRRRRRRRRoooo", ".orrrrrrrrrrrrro", ".oooooooooooooo."],
  },
  antlers: {
    front: ["..n.n......n.n..", "..nNn......nNn..", "...nN......Nn...", "...nNn....nNn...", "....nN....Nn....", "....nN....Nn...."],
    side: ["....n.n.........", "....nNn.........", ".....nN.........", ".....nNn........", "......nN........", "......nN........"],
  },
  crown: {
    front: ["...Y...Y...Y....", "..oYo.oYo.oYo...", "..oYYoYYYoYYo...", "..oYCYYYYYCYo...", "..oyyyyyyyyyo...", "..ooooooooooo..."],
    side: ["....Y...Y...Y...", "...oYo.oYo.oYo..", "...oYYoYYYoYYo..", "...oYYYYCYYYYo..", "...oyyyyyyyyyo..", "...ooooooooooo.."],
  },
};

export type Kind = "idle" | "run" | "sit" | "sitf";
const FH = 32;
// sit = side view facing right (32px frames, mirrored in CSS for left); sitf = front 3/4 view; others: right/up/left/down
const frameW = (k: Kind) => (k === "sit" ? 32 : 16);
const facingOf = (k: Kind, fr: number) => (k === "sit" ? 0 : k === "sitf" ? 3 : Math.floor(fr / 6));
const cache = new Map<string, Promise<string>>();
const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => fail(new Error(`Couldn't load ${src}`));
    i.src = src;
  });
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Sprite-sheet URL for a character in an outfit. Cached per combination. */
export function outfitSheet(char: string, kind: Kind, o: Outfit): Promise<string> {
  const key = `${char}|${kind}|${o.hat}|${o.shirt}|${o.pants}|${o.shoes}|${o.hair}|${o.skin}`;
  if (!cache.has(key)) cache.set(key, build(char, kind, o).catch(() => `/office/${char}_${kind}.png`));
  return cache.get(key)!;
}

async function build(char: string, kind: Kind, o: Outfit) {
  const F = frameW(kind);
  const [base, mask] = await Promise.all([load(`/office/${char}_${kind}.png`), load(`/office/${char}_${kind}_mask.png`)]);
  const c = document.createElement("canvas");
  c.width = base.width;
  c.height = base.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(mask, 0, 0);
  const m = ctx.getImageData(0, 0, c.width, c.height).data;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(base, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const px = img.data;

  // 1. recolour clothes, hair and skin: region in R, shade in G (x128)
  const target = [null, COLORS[o.shirt], COLORS[o.pants], COLORS[o.shoes], HAIR[o.hair ?? ""], SKIN[o.skin ?? ""]].map((h) => (h ? rgb(h) : null));
  for (let i = 0; i < px.length; i += 4) {
    const t = m[i + 3] ? target[m[i]] : null;
    if (!t) continue;
    const f = m[i + 1] / 128;
    px[i] = Math.min(255, t[0] * f);
    px[i + 1] = Math.min(255, t[1] * f);
    px[i + 2] = Math.min(255, t[2] * f);
  }

  // 2. hat on each frame: 6 frames per facing, facings right/up/left/down
  const art = HAT_ART[o.hat];
  if (art) {
    for (let fr = 0; fr < base.width / F; fr++) {
      const facing = facingOf(kind, fr);
      const ox = fr * F;
      let top = -1;
      let minX = F;
      let maxX = -1;
      for (let y = 0; y < FH && top < 0; y++)
        for (let x = 0; x < F; x++) if (px[(y * c.width + ox + x) * 4 + 3]) top = y;
      if (top < 0) continue;
      for (let y = top; y < top + 4; y++)
        for (let x = 0; x < F; x++)
          if (px[(y * c.width + ox + x) * 4 + 3]) [minX, maxX] = [Math.min(minX, x), Math.max(maxX, x)];
      const rows = facing === 0 || facing === 2 ? art.side : art.front;
      const mirror = facing === 2;
      const shift = Math.round((minX + maxX) / 2 - 7.5); // centre the 16-wide hat on the head
      const y0 = top + OVERLAP - rows.length;
      rows.forEach((row, ry) =>
        [...row].forEach((ch, rx) => {
          if (ch === ".") return;
          const x = (mirror ? 15 - rx : rx) + shift;
          const y = y0 + ry;
          if (x < 0 || x >= F || y < 0 || y >= FH) return;
          const [r, g, b] = rgb(HAT_PAL[ch]);
          px.set([r, g, b, 255], (y * c.width + ox + x) * 4);
        }),
      );
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
