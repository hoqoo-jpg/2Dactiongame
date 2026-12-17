#!/usr/bin/env python3
"""
Normalize Nano Banana raw VFX & Cut-in assets into Phaser-ready true RGBA assets:
- input/vfx/strips/*.{png,jpg,jpeg,webp}  -> public/assets/vfx/{stem}.png (1024x256, 4x 256x256, true RGBA)
- input/vfx/singles/*.{png,jpg,jpeg,webp} -> public/assets/vfx/{stem}.png (true RGBA, max side 1024px)
- input/cutins/*.{png,jpg,jpeg,webp}      -> public/assets/cutins/{stem}.png (1280x360 banner crop)
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
from PIL import Image

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def black_bg_to_rgba(img: Image.Image, solid_prop: bool = False) -> Image.Image:
    if img.mode == "RGBA":
        extrema = img.getextrema()
        if extrema and len(extrema) == 4 and extrema[3][0] < 16:
            return img

    rgb = img.convert("RGB")
    w, h = rgb.size
    src = rgb.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dst = out.load()
    assert src is not None and dst is not None

    if solid_prop:
        visited = bytearray(w * h)
        q: deque[tuple[int, int]] = deque()
        for x in range(w):
            for y in (0, h - 1):
                if max(src[x, y]) <= 10 and not visited[y * w + x]:
                    visited[y * w + x] = 1
                    q.append((x, y))
        for y in range(1, h - 1):
            for x in (0, w - 1):
                if max(src[x, y]) <= 10 and not visited[y * w + x]:
                    visited[y * w + x] = 1
                    q.append((x, y))
        while q:
            cx, cy = q.popleft()
            for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx]:
                    if max(src[nx, ny]) <= 10:
                        visited[ny * w + nx] = 1
                        q.append((nx, ny))
        for y in range(h):
            for x in range(w):
                r, g, b = src[x, y]
                if visited[y * w + x]:
                    mc = max(r, g, b)
                    if mc > 12:
                        a = min(1.0, (mc - 12) / 28.0) * 0.65
                        inv = 1.0 / max(0.05, a)
                        dst[x, y] = (min(255, round(r * inv)), min(255, round(g * inv)), min(255, round(b * inv)), round(a * 255))
                else:
                    dst[x, y] = (r, g, b, 255)
        return out

    for y in range(h):
        for x in range(w):
            r, g, b = src[x, y]
            mc = max(r, g, b)
            if mc <= 12:
                continue
            eff = mc + (mc - min(r, g, b)) * 0.45
            t = max(0.0, min(1.0, (eff - 10.0) / 48.0))
            a = t * t * (3.0 - 2.0 * t)
            boost = min(2.4, 1.0 / max(0.18, a))
            dst[x, y] = (
                min(255, round(r * boost)),
                min(255, round(g * boost)),
                min(255, round(b * boost)),
                round(a * 255),
            )
    return out


def normalize_vfx_strip(src_path: Path, dst_path: Path) -> None:
    src = black_bg_to_rgba(Image.open(src_path), solid_prop=False)
    vw, vh = src.size

    out = Image.new("RGBA", (1024, 256), (0, 0, 0, 0))
    col_w = vw / 4.0
    for i in range(4):
        cell = src.crop((round(i * col_w), 0, round((i + 1) * col_w), vh))
        cell.thumbnail((248, 248), Image.Resampling.LANCZOS)
        ox = (256 - cell.width) // 2
        oy = (256 - cell.height) // 2
        out.paste(cell, (i * 256 + ox, oy), cell)

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst_path)
    print(f"[VFX STRIP RGBA] {src_path} ({vw}x{vh}) -> {dst_path} (1024x256)")


def normalize_vfx_single(src_path: Path, dst_path: Path) -> None:
    is_prop = any(k in src_path.stem.lower() for k in ("box", "card", "sword", "projectile", "prop"))
    src = black_bg_to_rgba(Image.open(src_path), solid_prop=is_prop)
    bbox = src.getbbox()
    if bbox:
        pad = 12
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(src.width, bbox[2] + pad)
        y1 = min(src.height, bbox[3] + pad)
        src = src.crop((x0, y0, x1, y1))

    if src.width > src.height * 1.6:
        src.thumbnail((512, 256), Image.Resampling.LANCZOS)
    elif src.height > src.width * 1.4:
        src.thumbnail((512, 1024), Image.Resampling.LANCZOS)
    else:
        src.thumbnail((512, 512), Image.Resampling.LANCZOS)

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    src.save(dst_path)
    print(f"[VFX SINGLE RGBA] {src_path} -> {dst_path} ({src.width}x{src.height})")


def normalize_cutin(src_path: Path, dst_path: Path) -> None:
    src = Image.open(src_path).convert("RGB")
    cw, ch = src.size
    resized_h = max(360, round(ch * 1280 / cw))
    resized = src.resize((1280, resized_h), Image.Resampling.LANCZOS)
    top = max(0, min(resized_h - 360, int(resized_h * 0.14)))
    crop = resized.crop((0, top, 1280, top + 360))

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    crop.save(dst_path)
    print(f"[CUTIN] {src_path} ({cw}x{ch}) -> {dst_path} (1280x360, top={top})")


def main() -> None:
    root = Path(".")
    strips_in = root / "input" / "vfx" / "strips"
    singles_in = root / "input" / "vfx" / "singles"
    cutin_in = root / "input" / "cutins"

    if strips_in.exists():
        for p in sorted(strips_in.iterdir()):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                normalize_vfx_strip(p, root / "public" / "assets" / "vfx" / f"{p.stem}.png")

    if singles_in.exists():
        for p in sorted(singles_in.iterdir()):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                normalize_vfx_single(p, root / "public" / "assets" / "vfx" / f"{p.stem}.png")

    if cutin_in.exists():
        for p in sorted(cutin_in.iterdir()):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                normalize_cutin(p, root / "public" / "assets" / "cutins" / f"{p.stem}.png")


if __name__ == "__main__":
    main()
