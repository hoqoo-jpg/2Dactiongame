#!/usr/bin/env python3
"""
Generate pixel-synced white-hair 曇體仙身 base atlas (sprite-sheet-immortal-alpha.png)
from Qingxiao's normal sprite-sheet-alpha.png using pure Pillow + colorsys (no numpy).

Targets ONLY sky-blue hair hues (194..252 deg) so the pale jade-cyan halo ribbon (< 190 deg),
dark teal dress, warm skin tones, gold accents, and dark lineart stay vibrant and intact.
"""

from __future__ import annotations

import colorsys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_ATLAS = ROOT / "public" / "assets" / "characters" / "qingxiao" / "sprite-sheet-alpha.png"
DST_ATLAS = ROOT / "public" / "assets" / "characters" / "qingxiao" / "sprite-sheet-immortal-alpha.png"


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 <= edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def convert_blue_hair_to_immortal_silver(src_path: Path, dst_path: Path) -> None:
    im = Image.open(src_path).convert("RGBA")
    w, h = im.size
    px = im.load()
    assert px is not None

    converted = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a <= 4:
                continue
            hue, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            hue_deg = hue * 360.0

            if hue_deg < 192.0 or hue_deg > 254.0 or sat < 0.16 or val < 0.25:
                continue

            # Soft hue/sat/val mask weights so transitions along bangs & dragon horns stay anti-aliased
            hue_w = _smoothstep(192.0, 200.0, hue_deg) * (1.0 - _smoothstep(244.0, 254.0, hue_deg))
            sat_w = _smoothstep(0.16, 0.24, sat)
            val_w = _smoothstep(0.25, 0.34, val)
            w_mix = hue_w * sat_w * val_w
            if w_mix <= 0.01:
                continue

            target_h = 212.0 / 360.0
            target_s = sat * 0.14
            target_v = min(1.0, val * 0.42 + 0.56)

            out_h = hue + (target_h - hue) * w_mix
            out_s = sat + (target_s - sat) * w_mix
            out_v = val + (target_v - val) * w_mix

            nr, ng, nb = colorsys.hsv_to_rgb(out_h, out_s, out_v)
            px[x, y] = (
                max(0, min(255, round(nr * 255.0))),
                max(0, min(255, round(ng * 255.0))),
                max(0, min(255, round(nb * 255.0))),
                a,
            )
            converted += 1

    im.save(dst_path, "PNG")
    print(f"Saved pixel-synced immortal sheet {dst_path} ({im.size}), recolored hair pixels: {converted}")


if __name__ == "__main__":
    convert_blue_hair_to_immortal_silver(SRC_ATLAS, DST_ATLAS)
