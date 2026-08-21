from PIL import Image, ImageDraw
from pathlib import Path

OUT = Path('/home/ubuntu/webdev-static-assets/find-your-voice-icons')
OUT.mkdir(parents=True, exist_ok=True)

NAVY = '#1E3A8A'
BLUE = '#2563EB'
AMBER = '#F59E0B'
PAPER = '#F8FAFC'

def draw_icon(size: int, path: Path):
    scale = 4
    s = size * scale
    image = Image.new('RGBA', (s, s), PAPER)
    draw = ImageDraw.Draw(image)

    def pt(x, y):
        return (round(x * s), round(y * s))

    # Abstract A in two deliberate, soft-edged editorial strokes.
    stroke = max(1, round(0.105 * s))
    draw.line([pt(0.235, 0.735), pt(0.485, 0.225)], fill=NAVY, width=stroke, joint='curve')
    draw.line([pt(0.485, 0.225), pt(0.690, 0.735)], fill=NAVY, width=stroke, joint='curve')
    draw.line([pt(0.330, 0.545), pt(0.632, 0.545)], fill=NAVY, width=max(1, round(0.075 * s)))

    # A slim electric-blue AI conversation thread on the right edge of the mark.
    draw.rounded_rectangle([pt(0.727, 0.300), pt(0.787, 0.705)], radius=round(0.030*s), fill=BLUE)

    # A small warm amber four-point sparkle.
    cx, cy = pt(0.377, 0.335)
    r1 = round(0.050 * s)
    r2 = round(0.018 * s)
    draw.polygon([
        (cx, cy-r1), (cx+r2, cy-r2), (cx+r1, cy), (cx+r2, cy+r2),
        (cx, cy+r1), (cx-r2, cy+r2), (cx-r1, cy), (cx-r2, cy-r2),
    ], fill=AMBER)

    image.resize((size, size), Image.Resampling.LANCZOS).save(path, format='PNG', optimize=True)

for px in (180, 192, 512):
    draw_icon(px, OUT / f'find-your-voice-icon-{px}.png')

# Keep a traditional multi-size favicon alongside the PNG assets.
base = Image.open(OUT / 'find-your-voice-icon-512.png')
base.save(OUT / 'favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)])
