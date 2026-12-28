#!/usr/bin/env python3
"""Generate PWA icons for Text Personal."""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "public" / "icons"
SLATE = (11, 15, 23, 255)  # #0b0f17
BUBBLE = (241, 245, 249, 255)  # #f1f5f9
ACCENT = (37, 99, 235, 255)  # #2563eb
ACCENT_BRIGHT = (59, 130, 246, 255)  # #3b82f6


def draw_icon(size: int, maskable: bool = False) -> Image.Image:
    scale = 8
    s = size * scale
    img = Image.new("RGBA", (s, s), SLATE)
    draw = ImageDraw.Draw(img)

    inset = int(s * (0.22 if maskable else 0.16))
    bubble_top = int(s * (0.22 if maskable else 0.18))
    bubble_bottom = int(s * (0.68 if maskable else 0.70))
    radius = int(s * 0.12)
    draw.rounded_rectangle(
        [inset, bubble_top, s - inset, bubble_bottom],
        radius=radius,
        fill=BUBBLE,
    )

    tail_x = inset + int(s * 0.16)
    tail_y = bubble_bottom - scale
    tail = [
        (tail_x, tail_y),
        (tail_x + int(s * 0.10), tail_y),
        (tail_x + int(s * 0.01), tail_y + int(s * 0.13)),
    ]
    draw.polygon(tail, fill=BUBBLE)

    line_left = inset + int(s * 0.12)
    line_right = s - inset - int(s * 0.12)
    mid_right = line_left + int((line_right - line_left) * 0.62)
    thickness = max(scale * 2, int(s * 0.035))
    y1 = bubble_top + int((bubble_bottom - bubble_top) * 0.34)
    y2 = bubble_top + int((bubble_bottom - bubble_top) * 0.58)
    draw.rounded_rectangle(
        [line_left, y1, line_right, y1 + thickness],
        radius=thickness // 2,
        fill=ACCENT,
    )
    draw.rounded_rectangle(
        [line_left, y2, mid_right, y2 + thickness],
        radius=thickness // 2,
        fill=(*ACCENT_BRIGHT[:3], 220),
    )
    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    draw_icon(180).save(OUT / "icon-180.png", "PNG")
    draw_icon(180).save(OUT / "apple-touch-icon.png", "PNG")
    draw_icon(192).save(OUT / "icon-192.png", "PNG")
    draw_icon(512, maskable=True).save(OUT / "icon-512.png", "PNG")
    print(f"Wrote icons to {OUT}")


if __name__ == "__main__":
    main()
