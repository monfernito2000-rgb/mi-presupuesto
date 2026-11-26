"""Genera los íconos PNG de la app. Uso: python3 tools/make_icons.py (necesita Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

ACCENT = (10, 116, 128)
LIGHT = (237, 242, 241)
WHITE = (255, 255, 255)
GOOD = (98, 192, 138)
OUT = Path(__file__).resolve().parent.parent / "icons"


def draw_mark(d: ImageDraw.ImageDraw, size: int, scale: float) -> None:
    """Billetera simple con una barra de progreso: cabe en la zona segura si scale <= 0.6."""
    s = size * scale
    ox = (size - s) / 2
    oy = (size - s * 0.78) / 2
    w, h = s, s * 0.78
    r = s * 0.12
    # cuerpo de la billetera
    d.rounded_rectangle([ox, oy + h * 0.12, ox + w, oy + h], radius=r, fill=WHITE)
    # solapa
    d.rounded_rectangle([ox + w * 0.06, oy, ox + w * 0.8, oy + h * 0.3], radius=r * 0.7, fill=LIGHT)
    d.rounded_rectangle([ox, oy + h * 0.12, ox + w, oy + h], radius=r, fill=WHITE)
    # bolsillo con botón
    d.rounded_rectangle([ox + w * 0.62, oy + h * 0.42, ox + w * 1.0, oy + h * 0.72], radius=r * 0.6, fill=LIGHT)
    cx, cy, cr = ox + w * 0.75, oy + h * 0.57, s * 0.045
    d.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=ACCENT)
    # barra de progreso
    bx0, by0, bx1, by1 = ox + w * 0.1, oy + h * 0.8, ox + w * 0.54, oy + h * 0.89
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=(by1 - by0) / 2, fill=LIGHT)
    d.rounded_rectangle([bx0, by0, bx0 + (bx1 - bx0) * 0.6, by1], radius=(by1 - by0) / 2, fill=GOOD)


def make(size: int, maskable: bool) -> Image.Image:
    big = size * 4  # dibuja en grande y reduce para bordes suaves
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, big, big], fill=ACCENT)
        draw_mark(d, big, 0.5)
    else:
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=big * 0.22, fill=ACCENT)
        draw_mark(d, big, 0.62)
    return img.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make(192, False).save(OUT / "icon-192.png")
    make(512, False).save(OUT / "icon-512.png")
    make(512, True).save(OUT / "icon-maskable-512.png")
    print("Íconos listos en", OUT)
