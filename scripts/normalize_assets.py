#!/usr/bin/env python3
"""
Normalize Nano Banana raw VFX & Cut-in assets into Phaser-ready assets:
- input/vfx/*.{png,jpg,jpeg,webp}    -> public/assets/vfx/{stem}.png (1024x256, 4x 256x256, pure #000000 bg)
- input/cutins/*.{png,jpg,jpeg,webp} -> public/assets/cutins/{stem}.png (1280x360 banner crop)
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def normalize_vfx(src_path: Path, dst_path: Path) -> None:
    src = Image.open(src_path).convert("RGB")
    vw, vh = src.size

    # Clamp dark JPEG compression noise (< 14) to pure black #000000 for clean ADD blending
    lut = [0 if i < 14 else i for i in range(256)]
    clean = src.point(lut * 3)

    out = Image.new("RGB", (1024, 256), (0, 0, 0))
    col_w = vw / 4.0
    for i in range(4):
        cell = clean.crop((round(i * col_w), 0, round((i + 1) * col_w), vh))
        cell.thumbnail((248, 248), Image.Resampling.LANCZOS)
        ox = (256 - cell.width) // 2
        oy = (256 - cell.height) // 2
        out.paste(cell, (i * 256 + ox, oy))

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst_path)
    print(f"[VFX] {src_path} ({vw}x{vh}) -> {dst_path} (1024x256)")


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
    vfx_in = root / "input" / "vfx"
    cutin_in = root / "input" / "cutins"

    if vfx_in.exists():
        for p in sorted(vfx_in.iterdir()):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                normalize_vfx(p, root / "public" / "assets" / "vfx" / f"{p.stem}.png")

    if cutin_in.exists():
        for p in sorted(cutin_in.iterdir()):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                normalize_cutin(p, root / "public" / "assets" / "cutins" / f"{p.stem}.png")


if __name__ == "__main__":
    main()
