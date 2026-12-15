"""Build clothing masks for the office characters so the app can recolour outfits at runtime.

For each <char>_{idle,run,sit,sitf}.png writes <char>_<kind>_mask.png (same size):
  R = region (0 none, 1 shirt, 2 pants, 3 shoes, 4 hair, 5 skin), G = shade (lightness relative to the region's base colour, x128).
Rules are colour + row band (rows inside the 32px frame) because some characters reuse colours across parts.
Run: python scripts/make_masks.py [--preview out.png]
"""
import sys, colorsys
from PIL import Image

DIR = "public/office"
SHIRT, PANTS, SHOES, HAIR, SKIN = 1, 2, 3, 4, 5
KINDS = ("idle", "run", "sit", "sitf")  # sit = side view, 32px frames; sitf = front 3/4 view
# (region, colours, first_row, last_row) — first matching rule wins
RULES = {
    "adam": [
        (SHOES, ["805e8e", "6c5981"], 29, 31),
        (SHIRT, ["805e8e", "9f74a8", "6c5981"], 19, 28),
        (PANTS, ["5d6043", "687253", "5f694a"], 26, 30),
        (HAIR, ["687253", "5d6043", "5f694a", "959d58"], 0, 20),
        (SKIN, ["ffcbb0", "f6ae9f", "f69784", "ffb893"], 0, 31),
    ],
    "alex": [
        (SHOES, ["5a444a"], 29, 31),
        (SHIRT, ["a2394b", "ae4a52", "6f494d", "8b8bab", "9da3b7", "5a444a"], 21, 28),
        (PANTS, ["787d93", "8091a5"], 26, 30),
        (HAIR, ["8d7051", "957350", "8a6552", "ba8d5e"], 0, 25),
        (SKIN, ["ffcbb0", "f6ae9f", "e19b9b", "ffb893"], 0, 31),
    ],
    "amelia": [
        (SHOES, ["ab4a36"], 29, 31),
        (SHIRT, ["a85377", "b95d72"], 21, 27),
        (PANTS, ["c78c59", "b35e3f"], 26, 30),
        (HAIR, ["8a6552", "957350", "ba8d5e", "8d7051"], 0, 28),
        (SKIN, ["bf8b78", "b57972", "a77a67"], 0, 31),
    ],
    "bob": [
        (SHOES, ["6c6e85"], 30, 31),
        (SHIRT, ["c2b8d5", "d8d0e0"], 21, 28),
        (PANTS, ["6c6e85", "565972"], 27, 29),
        (SHIRT, ["6c6e85"], 22, 26),  # eyes share this colour at rows 19-21
        (HAIR, ["5d585f", "555157", "716b6e"], 0, 22),
        (SKIN, ["ffcbb0", "f6ae9f", "e19b9b", "ffb893"], 0, 31),
    ],
}

def light(rgb):
    return colorsys.rgb_to_hls(*(c / 255 for c in rgb))[1]

def build(char, kind):
    im = Image.open(f"{DIR}/{char}_{kind}.png").convert("RGBA")
    mask = Image.new("RGBA", im.size, (0, 0, 0, 0))
    hits = {SHIRT: {}, PANTS: {}, SHOES: {}, HAIR: {}, SKIN: {}}
    px = im.load()
    assign = {}
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a: continue
            hexc = "%02x%02x%02x" % (r, g, b)
            for region, cols, y0, y1 in RULES[char]:
                if hexc in cols and y0 <= y % 32 <= y1:
                    assign[x, y] = (region, (r, g, b))
                    hits[region][(r, g, b)] = hits[region].get((r, g, b), 0) + 1
                    break
    base = {reg: light(max(c, key=c.get)) for reg, c in hits.items() if c}
    m = mask.load()
    for (x, y), (region, rgb) in assign.items():
        m[x, y] = (region, max(1, min(255, round(light(rgb) / base[region] * 128))), 0, 255)
    mask.save(f"{DIR}/{char}_{kind}_mask.png")
    return im, mask

if __name__ == "__main__":
    tint = {SHIRT: (230, 60, 60), PANTS: (60, 120, 230), SHOES: (250, 210, 40), HAIR: (60, 220, 90), SKIN: (240, 90, 240)}
    sheets = []
    for c in RULES:
        for k in KINDS:
            im, mask = build(c, k)
            out = im.copy(); o = out.load(); mk = mask.load()
            for y in range(im.height):
                for x in range(im.width):
                    if mk[x, y][3]:
                        f = mk[x, y][1] / 128
                        o[x, y] = tuple(min(255, int(v * f)) for v in tint[mk[x, y][0]]) + (255,)
            sheets.append(out)
    if "--preview" in sys.argv:
        S = 3
        prev = Image.new("RGBA", (384 * S, 32 * S * len(sheets)), (90, 90, 90, 255))
        for i, s in enumerate(sheets):
            prev.alpha_composite(s.resize((s.width * S, 32 * S), Image.NEAREST), (0, i * 32 * S))
        prev.save(sys.argv[sys.argv.index("--preview") + 1])
    print("masks written")
