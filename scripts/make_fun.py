"""Draw the arcade cabinet, radio and pets (original pixel art, ours to use) into public/office/fun.png.

Same format as make_xmas.py: one char = one pixel, '.' = transparent; animated sprites are two frames side by side.
Pets face right and have two walk frames (the game mirrors them for left).
Prints [x, y, w, h] of each sprite for app/office.tsx (SPRITE) and app/pets.ts.
Run: python scripts/make_fun.py [--preview out.png]
"""
import sys
from PIL import Image

PAL = {
    "o": (58, 58, 80),     # outline, same ink as the LimeZu art
    "K": (70, 60, 110),    # cabinet body
    "k": (100, 85, 150),   # cabinet highlight
    "S": (25, 35, 55),     # screen
    "s": (90, 220, 170),   # screen glow
    "R": (205, 60, 65),
    "r": (150, 40, 45),
    "Y": (245, 200, 70),
    "B": (80, 140, 210),
    "W": (245, 242, 235),
    "w": (200, 196, 205),
    "G": (120, 125, 135),  # grey
    "g": (85, 90, 100),
    "C": (232, 150, 70),   # ginger
    "c": (185, 105, 45),
    "D": (170, 120, 75),   # dog brown
    "d": (120, 80, 50),
    "P": (240, 140, 160),  # pink
    "A": (250, 200, 60),   # duck yellow
    "a": (240, 140, 40),   # beak orange
    "F": (90, 175, 90),    # frog green
    "f": (55, 125, 65),
    "H": (196, 140, 88),   # table top wood
    "T": (140, 92, 55),    # table rim / legs
    "n": (232, 210, 165),  # light square
    "m": (110, 75, 50),    # dark square
    "q": (45, 125, 75),    # card felt
    "v": (75, 55, 110),    # imposter felt
    "x": (35, 35, 42),     # black piece
}

CABINET = [
    [
        "..oooooooooooo..",
        ".oRRRRRRRRRRRRo.",
        ".oRYWYYWYYWYYRo.",
        ".oRRRRRRRRRRRRo.",
        ".oooooooooooooo.",
        ".okKKKKKKKKKKko.",
        ".okSSSSSSSSSSko.",
        ".okSsSSSSSSRSko.",
        ".okSSSSYSSSSSko.",
        ".okSSSSSSSSSSko.",
        ".okSSBSSSSsSSko.",
        ".okSSSSSSSSSSko.",
        ".okKKKKKKKKKKko.",
        "oooooooooooooooo",
        "okkRkkkkkkYkBkko",
        "okkokkkkkkkkkkko",
        "oooooooooooooooo",
        ".okKKKKKKKKKKko.",
        ".okKKKoooKKKKko.",
        ".okKKKoYoKKKKko.",
        ".okKKKoooKKKKko.",
        ".okKKKKKKKKKKko.",
        ".okKKKKKKKKKKko.",
        ".okKKKKKKKKKKko.",
        ".oooooooooooooo.",
    ],
    [
        "..oooooooooooo..",
        ".oRRRRRRRRRRRRo.",
        ".oRWYYWYYWYYWRo.",
        ".oRRRRRRRRRRRRo.",
        ".oooooooooooooo.",
        ".okKKKKKKKKKKko.",
        ".okSSSSSSSSSSko.",
        ".okSSSsSSSSSSko.",
        ".okSSSSSSYSRSko.",
        ".okSSSSSSSSSSko.",
        ".okSSSSBSSSSsko.",
        ".okSSSSSSSSSSko.",
        ".okKKKKKKKKKKko.",
        "oooooooooooooooo",
        "okkRkkkkkkYkBkko",
        "okkokkkkkkkkkkko",
        "oooooooooooooooo",
        ".okKKKKKKKKKKko.",
        ".okKKKoooKKKKko.",
        ".okKKKoYoKKKKko.",
        ".okKKKoooKKKKko.",
        ".okKKKKKKKKKKko.",
        ".okKKKKKKKKKKko.",
        ".okKKKKKKKKKKko.",
        ".oooooooooooooo.",
    ],
]

RADIO = [
    [
        "....oooooooooooo....",
        "....o..........o....",
        "oooooooooooooooooooo",
        "oRRRRRRRRRRRRRRRRRRo",
        "oRoooooRoooooRoooooo",
        "oRogggoRossYoRogggoo",
        "oRogwgoRoooooRogwgoo",
        "oRogggoRRWRYRRogggoo",
        "oRoooooRRRRRRRoooooo",
        "oooooooooooooooooooo",
    ],
    [
        "....oooooooooooo....",
        "....o..........o....",
        "oooooooooooooooooooo",
        "oRRRRRRRRRRRRRRRRRRo",
        "oRoooooRoooooRoooooo",
        "oRowwwoRosYsoRowwwoo",
        "oRowWwoRoooooRowWwoo",
        "oRowwwoRRWRYRRowwwoo",
        "oRoooooRRRRRRRoooooo",
        "oooooooooooooooooooo",
    ],
]

# Pets, 14x11, facing right. Frame 2 moves the legs.
def pet(body, legs_a, legs_b):
    return [body + legs_a, body + legs_b]

CAT = pet(
    [
        "..........o..o",
        ".o.......oCooC",
        "oCo......oCCCC",
        "oCo......oCCoC",
        ".oCo.....oCCCP",
        "..oCooooooCCCo",
        "...oCCCCCCCCo.",
        "...oCcCCcCCCo.",
        "...oCCCCCCCCo.",
    ],
    ["....oCo..oCo..", "....oo...oo..."],
    ["...oCo....oCo.", "...oo.....oo.."],
)
DOG = pet(
    [
        "..........ooo.",
        ".........oDDDo",
        "..o.....odDDoD",
        ".oDo....odDDDD",
        ".oDo.....oDDDo",
        "..oDooooooDDo.",
        "...oDDDDDDDDo.",
        "...oDDdDDDDDo.",
        "...oDDDDDDDDo.",
    ],
    ["....oDo..oDo..", "....oo...oo..."],
    ["...oDo....oDo.", "...oo.....oo.."],
)
BUNNY = pet(
    [
        ".........o.o..",
        "........oWoWo.",
        "........oWoWo.",
        "........oWWWo.",
        ".........oWoWo",
        "........oWWWPo",
        "..ooooooWWWWo.",
        ".oWoWWWWWWWo..",
        ".oWWWWWWWWWo..",
    ],
    ["..oWo...oWo...", "..oo....oo...."],
    ["...oWo.oWo....", "...oo..oo....."],
)
DUCK = pet(
    [
        "..............",
        "........ooo...",
        ".......oAAAo..",
        ".......oAoAaa.",
        ".......oAAAaa.",
        "..o.....oAAo..",
        ".oAooooooAAo..",
        ".oAAAAAAAAAo..",
        "..oAAAAAAAo...",
    ],
    ["....oa.oa.....", "....aa.aa....."],
    ["...oa...oa....", "...aa...aa...."],
)
FROG = pet(
    [
        "..............",
        "..............",
        "........oo.oo.",
        ".......oWooWo.",
        ".......oFFFFFo",
        "......oFFFFFFo",
        "....ooFFFFFRFo",
        "...oFFFFFFFFo.",
        "...ofFFFFFFfo.",
    ],
    ["...oFo...oFo..", "..oFFo..oFFo.."],
    ["..oFo.....oFo.", ".oFFo....oFFo."],
)

# Game tables, 32x20: rim, a 28x12 top drawn by a pattern function, then legs.
def table(top):
    rows = ["." + "o" * 30 + "."]
    for y in range(12):
        rows.append("oT" + "".join(top(x, y) for x in range(28)) + "To")
    rows += ["oT" + "T" * 28 + "To", "o" * 32]
    rows += ["..oTo" + "." * 22 + "oTo.."] * 3 + ["..ooo" + "." * 22 + "ooo.."]
    return [rows]

def board(x0, size, cell, fn, wood="H"):
    """A square board centred-ish on the top: fn(col, row, px, py) -> char, else wood."""
    def top(x, y):
        bx, by = x - x0, y
        if 0 <= bx < size and 0 <= by < size:
            return fn(bx // cell, by // cell, bx % cell, by % cell)
        return wood
    return top

def chess_sq(c, r, px, py):
    if (c, r) in ((0, 0), (3, 0)) and (px, py) == (1, 1): return "x"
    if (c, r) in ((1, 3), (2, 3)) and (px, py) == (1, 1): return "W"
    return "n" if (c + r) % 2 == 0 else "m"

def dama_sq(c, r, px, py):
    dark = (c + r) % 2 == 1
    if dark and r == 0 and (px, py) == (1, 1): return "R"
    if dark and r == 3 and (px, py) == (1, 1): return "W"
    return "x" if dark else "R" if False else "n"

def ttt_sq(c, r, px, py):
    if px == 3 or py == 3: return "o"
    if (c, r) in ((0, 0), (2, 2)) and px == py: return "R"
    if (c, r) == (1, 1) and (px in (0, 2) and py in (0, 2)): return "B"
    return "W"

SNAKE_COLS = "YRBGFP"
def snake_sq(c, r, px, py):
    if c == r and 1 <= c <= 4: return "F" if px == py else SNAKE_COLS[(c + r) % 6]
    if c + r == 5 and 1 <= c <= 4: return "r" if px == 1 else SNAKE_COLS[(c + r * 2) % 6]
    return "W" if (c + r) % 2 == 0 else "w"

def cards_top(x, y):
    if 2 <= y <= 9 and 8 <= x <= 12: return "o" if x in (8, 12) or y in (2, 9) else "R"
    if 3 <= y <= 10 and 15 <= x <= 19: return "o" if x in (15, 19) or y in (3, 10) else "Y"
    if y in (4, 5) and 22 <= x <= 25: return "B"
    return "q"

QMARK = [".ooo.", "o...o", "...o.", "..o..", ".....", "..o.."]
def imp_top(x, y):
    qx, qy = x - 11, y - 3
    if 0 <= qx < 5 and 0 <= qy < 6 and QMARK[qy][qx] == "o": return "W"
    if (x, y) in ((4, 5), (23, 6)): return "R"
    return "v"

TABLES = {
    "tChess": table(board(8, 12, 3, chess_sq)),
    "tDama": table(board(8, 12, 3, dama_sq)),
    "tTtt": table(board(8, 11, 4, ttt_sq)),
    "tSnakes": table(board(8, 12, 2, snake_sq)),
    "tCards": table(cards_top),
    "tImposter": table(imp_top),
}

SPRITES = {"cabinet": CABINET, "radio": RADIO, "cat": CAT, "dog": DOG, "bunny": BUNNY, "duck": DUCK, "frog": FROG, **TABLES}


def main():
    placed, x, y, row_h, W = {}, 0, 0, 0, 128
    for name, frames in SPRITES.items():
        h, w = len(frames[0]), len(frames[0][0])
        for f in frames:
            assert len(f) == h and all(len(r) == w for r in f), f"{name}: ragged rows {[len(r) for r in f]}"
        if x + w * len(frames) > W:
            x, y, row_h = 0, y + row_h, 0
        placed[name] = (x, y, w, h)
        x += w * len(frames)
        row_h = max(row_h, h)
    img = Image.new("RGBA", (W, y + row_h), (0, 0, 0, 0))
    for name, frames in SPRITES.items():
        px, py, w, _ = placed[name]
        for i, f in enumerate(frames):
            for ry, row in enumerate(f):
                for rx, ch in enumerate(row):
                    if ch != ".":
                        img.putpixel((px + i * w + rx, py + ry), PAL[ch] + (255,))
    img.save("public/office/fun.png")
    for name, (px, py, w, h) in placed.items():
        print(f"{name}: [{px}, {py}, {w}, {h}]")
    if "--preview" in sys.argv:
        img.resize((img.width * 8, img.height * 8), Image.NEAREST).save(sys.argv[sys.argv.index("--preview") + 1])


main()
