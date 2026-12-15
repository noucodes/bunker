"""Draw the office's Christmas decorations (original pixel art, ours to use) into public/office/xmas.png.

Each sprite is a list of strings; one char = one pixel, '.' = transparent. Animated sprites have two frames
placed side by side. Prints the [x, y, w, h] of each sprite for app/office.tsx.
Run: python scripts/make_xmas.py [--preview out.png]
"""
import sys
from PIL import Image

PAL = {
    "o": (58, 58, 80),     # outline, same ink as the LimeZu art
    "G": (46, 110, 72),    # tree green
    "g": (70, 145, 90),    # tree highlight
    "D": (32, 80, 55),     # tree shadow
    "t": (110, 72, 50),    # trunk
    "R": (200, 55, 60),    # red
    "r": (150, 35, 45),    # dark red
    "Y": (245, 200, 70),   # gold
    "y": (200, 150, 40),   # dark gold
    "W": (240, 236, 228),  # white
    "w": (200, 196, 205),  # white shade
    "B": (80, 140, 210),   # blue
    "b": (50, 95, 160),    # dark blue
    "P": (225, 120, 170),  # pink light
    "L": (120, 220, 150),  # green light
    "p": (180, 110, 60),   # pot
}

TREE = [
    "...............YY...............",
    "..............YYYY..............",
    "...............YY...............",
    "..............oGGo..............",
    ".............oGgGGo.............",
    "............oGgG1GGo............",
    "...........oGgGGGGGDo...........",
    "..........oGGGG2GGGDDo..........",
    ".........ooGGGGGGGGDDoo.........",
    "...........oGgGGGG3GDo..........",
    "..........oGgGG4GGGGDDo.........",
    ".........oGgGGGGGGG1GGDo........",
    "........oGgGG2GGGGGGGGDDo.......",
    ".......oGGGGGGGGG3GGGGGDDo......",
    "......ooGGGGGGGGGGGGGGGGDDoo....",
    "..........oGgGGGGG4GGGDo........",
    ".........oGgGG1GGGGGGGGDo.......",
    "........oGgGGGGGGG2GGGGDDo......",
    ".......oGgGGG3GGGGGGGGGGDDo.....",
    "......oGgGGGGGGGGGGG4GGGGDDo....",
    ".....oGGGGG4GGGGGGGGGGGGGGDDo...",
    "....oGGGGGGGGGG1GGGGGG3GGGGDDo..",
    "....ooooooooooooooooooooooooooo.",
    "..............otto..............",
    "..............otto..............",
    "............oppppppo............",
    "............oppppppo............",
    ".............oooooo.............",
]
# Light slots 1-4 swap colours between frames so the tree twinkles.
LIGHTS = [{"1": "R", "2": "Y", "3": "B", "4": "P"}, {"1": "Y", "2": "P", "3": "L", "4": "R"}]

PRESENT_RED = [
    "....YY.YY...",
    ".....YYY....",
    "ooooooYoooo.",
    "oRRRRRYRRRo.",
    "oRRRRRYRRRo.",
    "oYYYYYYYYYo.",
    "orrrrrYrrro.",
    "orrrrrYrrro.",
    "orrrrrYrrro.",
    "ooooooooooo.",
]
PRESENT_GREEN = [
    "...RR.RR..",
    "....RRR...",
    "ooooRoooo.",
    "oGGGRGGGo.",
    "oRRRRRRRo.",
    "oDDDRDDDo.",
    "oDDDRDDDo.",
    "ooooooooo.",
]
PRESENT_BLUE = [
    "......WW.WW...",
    ".......WWW....",
    "ooooooooWooooo",
    "oBBBBBBBWBBBBo",
    "obbbbbbbWbbbbo",
    "obbbbbbbWbbbbo",
    "oooooooooooooo",
]
WREATH = [
    ".....oooooo.....",
    "...ooGGgGGGoo...",
    "..oGGRGGGGgGGo..",
    ".oGgGGGooGGRGGo.",
    ".oGGGoo..ooGGGo.",
    "oGRGo......oGgGo",
    "oGGo........oGGo",
    "oGgo........oRGo",
    "oGGo........oGGo",
    "oGRGo......oGGGo",
    ".oGGGoo..ooGgGo.",
    ".oGgGRRooRRGGGo.",
    "..oGGRRRRRRGGo..",
    "...ooGRrrRGoo...",
    ".....oRo.oRo....",
    "......o...o.....",
]
STOCKING = [
    "oooooo..",
    "oWWWWo..",
    "owwwwo..",
    "oRRRRo..",
    "oRRRRo..",
    "oRRRRo..",
    "oRRRRo..",
    "oRRRRRoo",
    "orRRRRRo",
    "orrRRRRo",
    ".oooooo.",
]
CANE = [
    ".oooo.",
    "oRWWRo",
    "oWo.Wo",
    "oRo.Ro",
    "oWo...",
    "oRo...",
    "oWo...",
    "oRo...",
    "oWo...",
    "oRo...",
    "oWo...",
    ".o....",
]
GARLAND = [  # 16px tile, repeats along the top of the wall
    "GgGGDGGGgGGDGGGg",
    "DG1GGDGgG2GGDGgG",
    ".DGGD..DGGGD.DG.",
    "..o.....o....o..",
    "..1.....2....3..",
]
GARLAND_LIGHTS = [{"1": "R", "2": "Y", "3": "B"}, {"1": "Y", "2": "B", "3": "R"}]


def paint(img, rows, ox, oy, swap=None):
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            ch = (swap or {}).get(ch, ch)
            if ch != ".":
                img.putpixel((ox + x, oy + y), PAL[ch] + (255,))


def main():
    sheet = Image.new("RGBA", (128, 64), (0, 0, 0, 0))
    out = {}

    def put(name, rows, x, y, frames=None):
        w, h = max(len(r) for r in rows), len(rows)
        for i, swap in enumerate(frames or [None]):
            paint(sheet, rows, x + i * w, y, swap)
        out[name] = [x, y, w, h]

    put("tree", TREE, 0, 0, LIGHTS)                # 2 frames, 64x28
    put("garland", GARLAND, 64, 0, GARLAND_LIGHTS)  # 2 frames, 32x5
    put("wreath", WREATH, 96, 0)
    put("stocking", STOCKING, 112, 0)
    put("cane", CANE, 120, 0)
    put("presentRed", PRESENT_RED, 64, 16)
    put("presentGreen", PRESENT_GREEN, 76, 16)
    put("presentBlue", PRESENT_BLUE, 86, 16)
    sheet.save("public/office/xmas.png")
    for k, v in out.items():
        print(f"  {k}: {v},")
    if "--preview" in sys.argv:
        bg = Image.new("RGBA", sheet.size, (150, 150, 155, 255))
        bg.alpha_composite(sheet)
        bg.resize((sheet.width * 6, sheet.height * 6), Image.NEAREST).save(sys.argv[sys.argv.index("--preview") + 1])


if __name__ == "__main__":
    main()
