"""Génère les icônes et l'écran de démarrage Android de Blokko.

Usage : python3 scripts/android_assets.py   (après `npx cap add android`)
Couleurs modifiables ci-dessous.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"

BG_TOP, BG_BOTTOM = (42, 52, 120), (12, 16, 48)
BLOCKS = [(255, 93, 108), (255, 182, 39), (47, 180, 255), (61, 220, 132)]


def gradient(size):
    img = Image.new("RGBA", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / max(1, size - 1)
        d.line([(0, y), (size, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(BG_TOP, BG_BOTTOM)) + (255,))
    return img


def draw_blocks(img, box):
    """Dessine les 4 blocs en relief dans la zone box = (x0, y0, taille)."""
    x0, y0, s = box
    d = ImageDraw.Draw(img)
    gap = s * 0.08
    b = (s - gap) / 2
    r = b * 0.2
    for i, col in enumerate(BLOCKS):
        x = x0 + (i % 2) * (b + gap)
        y = y0 + (i // 2) * (b + gap)
        d.rounded_rectangle([x, y, x + b, y + b], radius=r, fill=col + (255,))
        hl = tuple(min(255, int(c + (255 - c) * 0.35)) for c in col) + (255,)
        d.rounded_rectangle([x + b * 0.12, y + b * 0.06, x + b * 0.88, y + b * 0.16], radius=b * 0.05, fill=hl)
        sh = tuple(int(c * 0.75) for c in col) + (255,)
        d.rounded_rectangle([x + b * 0.06, y + b * 0.86, x + b * 0.94, y + b * 0.94], radius=b * 0.04, fill=sh)


def mask(size, round_):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    if round_:
        d.ellipse([0, 0, size - 1, size - 1], fill=255)
    else:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.22, fill=255)
    return m


def legacy_icon(size, round_):
    big = size * 4
    img = gradient(big)
    draw_blocks(img, (big * 0.2, big * 0.2, big * 0.6))
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask(big, round_))
    return out.resize((size, size), Image.LANCZOS)


def foreground(size):
    big = size * 4
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    # zone sûre des icônes adaptatives : 66/108 du canevas
    s = big * 0.42
    draw_blocks(img, ((big - s) / 2, (big - s) / 2, s))
    return img.resize((size, size), Image.LANCZOS)


def splash(w, h):
    img = gradient(max(w, h)).resize((w, h))
    s = min(w, h) * 0.28
    draw_blocks(img, ((w - s) / 2, (h - s) / 2, s))
    return img.convert("RGB")


def main():
    legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for dpi, px in legacy.items():
        folder = RES / f"mipmap-{dpi}"
        legacy_icon(px, False).save(folder / "ic_launcher.png")
        legacy_icon(px, True).save(folder / "ic_launcher_round.png")
        foreground(int(px * 108 / 48)).save(folder / "ic_launcher_foreground.png")
    (RES / "values/ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        '    <color name="ic_launcher_background">#1B2350</color>\n</resources>\n'
    )
    for f in RES.glob("drawable*/splash.png"):
        w, h = Image.open(f).size
        splash(w, h).save(f)
    print("Icônes et écrans de démarrage générés.")


if __name__ == "__main__":
    main()
