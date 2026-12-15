"""Draw the boxing ring (original pixel art, ours to use) into public/office/gym.png.

Two sprites, stacked vertically in the sheet:
  back  (176x128): apron, mat, back + side ropes and back posts — drawn flat, under people
  front (176x18): front posts + ropes — depth-sorted, so people inside the ring stand behind them
Prints [x, y, w, h] for app/office.tsx. Run: python scripts/make_gym.py [--preview out.png]
"""
import sys
from PIL import Image, ImageDraw

O = (58, 58, 80)          # outline ink
MAT = (156, 192, 221)
MAT_D = (126, 162, 196)
WHITE = (240, 236, 228)
NAVY = (44, 62, 102)
POST = (150, 154, 165)
ROPES = [(200, 55, 60), (240, 236, 228), (70, 120, 200)]
W, H = 176, 128


def post(d, x, y, h):
    d.rectangle([x, y, x + 4, y + h], fill=POST, outline=O)
    d.rectangle([x, y, x + 4, y + 2], fill=ROPES[0], outline=O)  # red cap


def main():
    sheet = Image.new("RGBA", (W, H + 18), (0, 0, 0, 0))
    d = ImageDraw.Draw(sheet)
    # back sprite --------------------------------------------------------
    d.rectangle([1, H - 8, W - 2, H - 1], fill=NAVY, outline=O)         # apron skirt
    d.line([2, H - 7, W - 3, H - 7], fill=WHITE)
    d.rectangle([3, 8, W - 4, H - 8], fill=MAT, outline=O)              # mat
    for y in range(12, H - 10, 6):                                      # canvas texture
        d.line([5, y, W - 6, y], fill=MAT_D)
    d.rectangle([6, 11, W - 7, H - 11], outline=WHITE)                  # painted edge
    d.ellipse([W // 2 - 22, H // 2 - 16, W // 2 + 22, H // 2 + 12], outline=WHITE)  # centre circle
    d.text((W // 2 - 9, H // 2 - 8), "BNK", fill=MAT_D)                 # centre logo
    for i, c in enumerate(ROPES):                                       # back ropes
        d.line([5, 3 + i * 3, W - 6, 3 + i * 3], fill=c)
    for i, c in enumerate(ROPES):                                       # side ropes
        d.line([3 + i, 12, 3 + i, H - 16], fill=c)
        d.line([W - 6 + i, 12, W - 6 + i, H - 16], fill=c)
    post(d, 1, 0, 12)
    post(d, W - 6, 0, 12)
    # front sprite (y offset H) -------------------------------------------
    fy = H
    for i, c in enumerate(ROPES):
        d.line([5, fy + 3 + i * 3, W - 6, fy + 3 + i * 3], fill=c)
    post(d, 1, fy, 16)
    post(d, W - 6, fy, 16)
    sheet.save("public/office/gym.png")
    print(f"  ringBack: [0, 0, {W}, {H}],\n  ringFront: [0, {H}, {W}, 18],")
    if "--preview" in sys.argv:
        bg = Image.new("RGBA", sheet.size, (150, 150, 155, 255))
        bg.alpha_composite(sheet)
        # also show front laid over back where it will sit in the room (front.y = back.y + H - 18)
        comp = Image.new("RGBA", (W, H + 4), (150, 150, 155, 255))
        comp.alpha_composite(sheet.crop((0, 0, W, H)))
        comp.alpha_composite(sheet.crop((0, H, W, H + 18)), (0, H - 18))
        out = Image.new("RGBA", (W * 2 + 8, H + 18), (90, 90, 90, 255))
        out.alpha_composite(bg, (0, 0))
        out.alpha_composite(comp, (W + 8, 0))
        out.resize((out.width * 5, out.height * 5), Image.NEAREST).save(sys.argv[sys.argv.index("--preview") + 1])


if __name__ == "__main__":
    main()
