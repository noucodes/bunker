"""Draw the chat emote stickers (original pixel art, ours to use) into public/office/emotes.png.

One 16x16 cell per emote, in a single row, in the order of EMOTES below (keep app/emotes.tsx in sync).
Faces share one round base; features are drawn on top as one-char-per-pixel grids ('.' = leave as is).
Run: python scripts/make_emotes.py [--preview out.png]
"""
import sys
from PIL import Image

PAL = {
    "o": (58, 58, 80),     # outline, same ink as the LimeZu art
    "Y": (250, 205, 70),   # face
    "y": (222, 160, 45),   # face shade
    "W": (245, 242, 235),
    "x": (35, 35, 42),
    "R": (215, 60, 60),
    "r": (160, 40, 45),
    "B": (90, 170, 235),   # tears / sweat
    "P": (240, 120, 150),  # tongue / cheeks
    "G": (130, 135, 145),
    "O": (245, 140, 40),   # flame
    "A": (255, 225, 90),
    "N": (120, 200, 120),  # sick green
    "n": (80, 150, 85),
}
S = 16


def face(base="Y", shade="y"):
    """Round face: filled circle, ink outline, shaded lower-right."""
    g = [["." for _ in range(S)] for _ in range(S)]
    for y in range(S):
        for x in range(S):
            d = (x - 7.5) ** 2 + (y - 7.5) ** 2
            if d <= 7.2 ** 2:
                g[y][x] = "o" if d > 6.2 ** 2 else (shade if x + y > 19 and d > 4.6 ** 2 else base)
    return g


def put(g, rows, at=(0, 0)):
    ox, oy = at
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != "." and 0 <= y + oy < S and 0 <= x + ox < S:
                g[y + oy][x + ox] = ch
    return g


def blank():
    return [["." for _ in range(S)] for _ in range(S)]


# features drawn over face(), rows start at y=4, x=2
LAUGH = put(face(), [
    "............",
    ".xx......xx.",
    "x..x....x..x",
    "B..........B",
    "B.xxxxxxxx.B",
    "..xWWWWWWx..",
    "..xrrRRrrx..",
    "...xrPPrx...",
    "....xxxx....",
], (2, 4))

COOL = put(face(), [
    "xxxxxxxxxxxx",
    "xxxxx..xxxxx",
    ".xWxx..xWxx.",
    "..xx....xx..",
    "............",
    "...x....x...",
    "....xxxx....",
], (2, 4))

ANGRY = put(face("R", "r"), [
    ".x........x.",
    "..xx....xx..",
    "...x....x...",
    "..xx....xx..",
    "............",
    "....xxxx....",
    "...x....x...",
], (2, 3))

CRY = put(face(), [
    "..x......x..",
    ".x........x.",
    "..xx....xx..",
    "..B......B..",
    "..B.xxxx.B..",
    "..Bx....xB..",
    "..B......B..",
], (2, 4))

SHOCK = put(face(), [
    "..WW....WW..",
    ".WxxW..WxxW.",
    ".WxxW..WxxW.",
    "..WW....WW..",
    ".....xx.....",
    "....x..x....",
    "....x..x....",
    ".....xx.....",
], (2, 3))

CHEEKY = put(face(), [
    "............",
    "..xx........",
    "..xx....xxx.",
    "............",
    ".P..xxxxx.P.",
    "......xPPx..",
    "......xPPx..",
    ".......xx...",
], (2, 4))

SWEAT = put(face(), [
    "..........BB",
    "..........BB",
    "..xx....xx..",
    "..xx....xx..",
    "............",
    "..xxxxxxxx..",
    "...x....x...",
    "....xxxx....",
], (2, 3))

SICK = put(face("N", "n"), [
    ".xxx....xxx.",
    "............",
    "..x......x..",
    "............",
    "...x.x.x.x..",
    "..x.x.x.x...",
], (2, 5))

THUMB = put(blank(), [
    "......oo........",
    ".....oYYo.......",
    ".....oYYo.......",
    "....oYYYo.......",
    "....oYYo........",
    "...oYYYoooooo...",
    "ooooYYYYYYYYYo..",
    "oBBoYYYYYoooo...",
    "oBBoYYYYYYYYYo..",
    "oBBoYYYYYoooo...",
    "oBBoYYYYYYYYo...",
    "oBBoYYYYYooo....",
    "oBBoyyyyyyyo....",
    "ooooooooooo.....",
], (0, 1))

FIRE = put(blank(), [
    "......o.........",
    ".....oRo........",
    ".....oRRo...o...",
    "....oRRRo..oRo..",
    "...oRRORRo.oRo..",
    "..oRRROORRoRRo..",
    "..oRROOOORRRRo..",
    ".oRROOAAOORRRo..",
    ".oRROAAAAOORRo..",
    ".oRROAAAAAORRo..",
    ".oRRROAAAOORRo..",
    "..oRROOOOORRo...",
    "...oRRRRRRRo....",
    "....ooooooo.....",
], (0, 1))

SKULL = put(blank(), [
    "....oooooooo....",
    "...oWWWWWWWWo...",
    "..oWWWWWWWWWWo..",
    "..oWWWWWWWWWWo..",
    "..oWxxxWWxxxWo..",
    "..oWxxxWWxxxWo..",
    "..oWxxWWWWxxWo..",
    "..oWWWWxxWWWWo..",
    "...oWWWWWWWWo...",
    "....oWxWxWxo....",
    "....oWWWWWWo....",
    ".....oooooo.....",
], (0, 2))

CROWN = put(blank(), [
    "..o.....o.....o.",
    ".oAo...oAo...oAo",
    ".oAo...oAo...oAo",
    ".oAAo.oAAAo.oAAo",
    ".oAAAoAAAAAoAAAo",
    ".oAAAAAAAAAAAAAo",
    ".oARAAAABAAAARAo",
    ".oAAAAAAAAAAAAAo",
    ".oyyyyyyyyyyyyyo",
    ".ooooooooooooooo",
], (0, 3))

EMOTES = [
    ("laugh", LAUGH), ("cool", COOL), ("angry", ANGRY), ("cry", CRY), ("shock", SHOCK), ("cheeky", CHEEKY),
    ("sweat", SWEAT), ("sick", SICK), ("thumbs", THUMB), ("fire", FIRE), ("skull", SKULL), ("crown", CROWN),
]


def main():
    sheet = Image.new("RGBA", (S * len(EMOTES), S), (0, 0, 0, 0))
    for i, (_, g) in enumerate(EMOTES):
        for y, row in enumerate(g):
            for x, ch in enumerate(row):
                if ch != ".":
                    sheet.putpixel((i * S + x, y), PAL[ch] + (255,))
    sheet.save("public/office/emotes.png")
    print("emotes:", [n for n, _ in EMOTES])
    if "--preview" in sys.argv:
        sheet.resize((sheet.width * 8, sheet.height * 8), Image.NEAREST).save(sys.argv[sys.argv.index("--preview") + 1])


if __name__ == "__main__":
    main()
