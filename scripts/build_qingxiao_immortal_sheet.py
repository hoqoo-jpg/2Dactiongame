#!/usr/bin/env python3
"""
Generate pixel-synced white-hair 曇體仙身 atlas (sprite-sheet-immortal-alpha.png)
from Qingxiao's normal sprite-sheet-alpha.png using pure Pillow + colorsys + bisect (no numpy).

Automatically samples HSV (H, S, V) quantile curves from native white-hair Row 9 (skill2)
and Row 10 (ult) of sprite-sheet-immortal-alpha.png and matches:
  1) Sky-blue hair band (192..254 deg) -> native silver-white hair shading & tint
  2) Teal/jade dress & ribbon band (158..192 deg) -> native deeper jade-teal shading contrast
while preserving warm skin tones, gold accents, dark ink lineart, and untouched native Rows 9 & 10.
"""

from __future__ import annotations

from bisect import bisect_left
import colorsys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_ATLAS = ROOT / "public" / "assets" / "characters" / "qingxiao" / "sprite-sheet-alpha.png"
DST_ATLAS = ROOT / "public" / "assets" / "characters" / "qingxiao" / "sprite-sheet-immortal-alpha.png"

ROW_H = 256
NATIVE_SKILL2_Y0 = 9 * ROW_H   # 2304
NATIVE_ULT_Y0 = 10 * ROW_H     # 2560
NATIVE_ULT_Y1 = 11 * ROW_H     # 2816


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 <= edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def _is_native_row(y: int) -> bool:
    return NATIVE_SKILL2_Y0 <= y < NATIVE_ULT_Y1


def _build_cdf_lut(src_vals: list[float], dst_vals: list[float], bins: int = 256) -> list[float]:
    if not src_vals or not dst_vals:
        return [i / bins for i in range(bins + 1)]
    src_sorted = sorted(src_vals)
    dst_sorted = sorted(dst_vals)
    ns = len(src_sorted)
    nd = len(dst_sorted)
    lut: list[float] = []
    for i in range(bins + 1):
        x = i / bins
        pos = bisect_left(src_sorted, x)
        q = pos / max(1, ns - 1) if ns > 1 else 0.5
        q = max(0.0, min(1.0, q))
        d_pos = q * (nd - 1)
        lo = int(d_pos)
        hi = min(nd - 1, lo + 1)
        frac = d_pos - lo
        lut.append(dst_sorted[lo] * (1.0 - frac) + dst_sorted[hi] * frac)
    return lut


def _eval_lut(lut: list[float], x: float) -> float:
    bins = len(lut) - 1
    f = max(0.0, min(float(bins), x * bins))
    lo = int(f)
    hi = min(bins, lo + 1)
    frac = f - lo
    return lut[lo] * (1.0 - frac) + lut[hi] * frac


def _sample_stats(im: Image.Image, y_start: int, y_end: int) -> dict[str, tuple[float, float, float, int]]:
    w, h = im.size
    px = im.load()
    assert px is not None
    hair_vals: list[tuple[float, float, float]] = []
    teal_vals: list[tuple[float, float, float]] = []
    for y in range(max(0, y_start), min(h, y_end)):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a <= 120:
                continue
            hue, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            hue_deg = hue * 360.0
            if 192.0 <= hue_deg <= 254.0 and sat >= 0.04 and val >= 0.30:
                hair_vals.append((hue_deg, sat, val))
            elif 158.0 <= hue_deg < 192.0 and sat >= 0.20 and val >= 0.22:
                teal_vals.append((hue_deg, sat, val))

    def _avg(arr: list[tuple[float, float, float]]) -> tuple[float, float, float, int]:
        if not arr:
            return (0.0, 0.0, 0.0, 0)
        n = len(arr)
        return (
            sum(v[0] for v in arr) / n,
            sum(v[1] for v in arr) / n,
            sum(v[2] for v in arr) / n,
            n,
        )

    return {"hair": _avg(hair_vals), "teal": _avg(teal_vals)}


def convert_with_quantile_transfer(src_path: Path, dst_path: Path) -> None:
    if not src_path.exists():
        raise FileNotFoundError(f"Missing source atlas: {src_path}")
    if not dst_path.exists():
        raise FileNotFoundError(
            f"Missing native white-hair reference atlas (Rows 9-10 required): {dst_path}"
        )

    src_im = Image.open(src_path).convert("RGBA")
    dst_ref = Image.open(dst_path).convert("RGBA")
    w, h = src_im.size
    if dst_ref.size != (w, h):
        raise ValueError(f"Atlas size mismatch: src={src_im.size}, dst={dst_ref.size}")

    # Preserve untouched native Row 9 (skill2) and Row 10 (ult)
    native_row9 = dst_ref.crop((0, NATIVE_SKILL2_Y0, w, NATIVE_ULT_Y0))
    native_row10 = dst_ref.crop((0, NATIVE_ULT_Y0, w, NATIVE_ULT_Y1))

    src_px = src_im.load()
    ref_px = dst_ref.load()
    assert src_px is not None and ref_px is not None

    # 1. Sample native silver-white hair & teal dress/ribbon distributions from Rows 9 & 10
    dst_hair_h: list[float] = []
    dst_hair_s: list[float] = []
    dst_hair_v: list[float] = []
    dst_teal_s: list[float] = []
    dst_teal_v: list[float] = []

    for y in range(NATIVE_SKILL2_Y0, NATIVE_ULT_Y1):
        for x in range(w):
            r, g, b, a = ref_px[x, y]
            if a <= 120:
                continue
            hue, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            hue_deg = hue * 360.0
            if 192.0 <= hue_deg <= 254.0 and 0.03 <= sat <= 0.30 and val >= 0.48:
                dst_hair_h.append(hue_deg)
                dst_hair_s.append(sat)
                dst_hair_v.append(val)
            elif 158.0 <= hue_deg < 194.0 and sat >= 0.20 and val >= 0.22:
                dst_teal_s.append(sat)
                dst_teal_v.append(val)

    # 2. Sample source distributions from Rows 0-8 & 11
    src_hair_s: list[float] = []
    src_hair_v: list[float] = []
    src_teal_s: list[float] = []
    src_teal_v: list[float] = []

    for y in range(h):
        if _is_native_row(y):
            continue
        for x in range(w):
            r, g, b, a = src_px[x, y]
            if a <= 120:
                continue
            hue, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            hue_deg = hue * 360.0
            if 192.0 <= hue_deg <= 254.0 and sat >= 0.16 and val >= 0.25:
                src_hair_s.append(sat)
                src_hair_v.append(val)
            elif 158.0 <= hue_deg < 194.0 and sat >= 0.20 and val >= 0.22:
                src_teal_s.append(sat)
                src_teal_v.append(val)

    if not dst_hair_s or not src_hair_s:
        raise RuntimeError("Insufficient hair samples in native Rows 9-10 or source atlas.")

    dst_hair_h_sorted = sorted(dst_hair_h)
    target_hair_h_deg = dst_hair_h_sorted[len(dst_hair_h_sorted) // 2]
    target_hair_h = target_hair_h_deg / 360.0

    hair_s_lut = _build_cdf_lut(src_hair_s, dst_hair_s)
    hair_v_lut = _build_cdf_lut(src_hair_v, dst_hair_v)
    teal_s_lut = _build_cdf_lut(src_teal_s, dst_teal_s)
    teal_v_lut = _build_cdf_lut(src_teal_v, dst_teal_v)

    print(
        f"Native Row 9-10 targets: hair H={target_hair_h_deg:.1f}deg "
        f"S={sum(dst_hair_s)/len(dst_hair_s):.3f} V={sum(dst_hair_v)/len(dst_hair_v):.3f} ({len(dst_hair_s)} px), "
        f"teal S={sum(dst_teal_s)/len(dst_teal_s):.3f} V={sum(dst_teal_v)/len(dst_teal_v):.3f} ({len(dst_teal_s)} px)"
    )

    # 3. Transfer Rows 0-8 & 11 onto native immortal distributions
    out_im = src_im.copy()
    out_px = out_im.load()
    assert out_px is not None

    hair_converted = 0
    teal_converted = 0
    for y in range(h):
        if _is_native_row(y):
            continue
        for x in range(w):
            r, g, b, a = out_px[x, y]
            if a <= 4:
                continue
            hue, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            hue_deg = hue * 360.0

            # Band A: Sky-blue hair -> Native silver-white hair (192..254 deg)
            if 192.0 <= hue_deg <= 254.0 and sat >= 0.16 and val >= 0.25:
                hue_w = _smoothstep(192.0, 200.0, hue_deg) * (1.0 - _smoothstep(244.0, 254.0, hue_deg))
                sat_w = _smoothstep(0.16, 0.24, sat)
                val_w = _smoothstep(0.25, 0.34, val)
                w_mix = hue_w * sat_w * val_w
                if w_mix <= 0.01:
                    continue

                target_s = _eval_lut(hair_s_lut, sat)
                target_v = _eval_lut(hair_v_lut, val)
                final_h = hue + (target_hair_h - hue) * w_mix
                final_s = sat + (target_s - sat) * w_mix
                final_v = val + (target_v - val) * w_mix

                nr, ng, nb = colorsys.hsv_to_rgb(final_h, final_s, final_v)
                out_px[x, y] = (
                    max(0, min(255, round(nr * 255.0))),
                    max(0, min(255, round(ng * 255.0))),
                    max(0, min(255, round(nb * 255.0))),
                    a,
                )
                hair_converted += 1

            # Band B: Teal/jade dress & ribbon shading contrast transfer (158..194 deg)
            elif 158.0 <= hue_deg <= 194.0 and sat >= 0.20 and val >= 0.22:
                hue_w = _smoothstep(158.0, 165.0, hue_deg) * (1.0 - _smoothstep(188.0, 194.0, hue_deg))
                sat_w = _smoothstep(0.20, 0.28, sat)
                val_w = _smoothstep(0.22, 0.32, val)
                w_mix = hue_w * sat_w * val_w * 0.85
                if w_mix <= 0.01:
                    continue

                target_s = _eval_lut(teal_s_lut, sat)
                target_v = _eval_lut(teal_v_lut, val)
                final_s = sat + (target_s - sat) * w_mix
                final_v = val + (target_v - val) * w_mix

                nr, ng, nb = colorsys.hsv_to_rgb(hue, final_s, final_v)
                out_px[x, y] = (
                    max(0, min(255, round(nr * 255.0))),
                    max(0, min(255, round(ng * 255.0))),
                    max(0, min(255, round(nb * 255.0))),
                    a,
                )
                teal_converted += 1

    # 4. Splice preserved native Rows 9 & 10 cleanly
    out_im.paste(native_row9, (0, NATIVE_SKILL2_Y0))
    out_im.paste(native_row10, (0, NATIVE_ULT_Y0))
    out_im.save(dst_path, "PNG")

    print(
        f"Saved quantile-matched immortal sheet {dst_path} ({out_im.size}); "
        f"hair px={hair_converted}, teal px={teal_converted}"
    )

    # Quantitative verification comparing transferred rows against native Rows 9 & 10
    row0 = _sample_stats(out_im, 0, ROW_H)
    row4 = _sample_stats(out_im, 4 * ROW_H, 5 * ROW_H)
    nat = _sample_stats(out_im, NATIVE_SKILL2_Y0, NATIVE_ULT_Y1)
    for label, stats in [("Row 0 (idle)", row0), ("Row 4 (atk1)", row4), ("Rows 9-10 (native)", nat)]:
        hh, hs, hv, hc = stats["hair"]
        th, ts, tv, tc = stats["teal"]
        print(
            f"  {label:18s} | Hair(H={hh:5.1f} S={hs:.3f} V={hv:.3f} n={hc}) "
            f"| Teal(H={th:5.1f} S={ts:.3f} V={tv:.3f} n={tc})"
        )


if __name__ == "__main__":
    convert_with_quantile_transfer(SRC_ATLAS, DST_ATLAS)

