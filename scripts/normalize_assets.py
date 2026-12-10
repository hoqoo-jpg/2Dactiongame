#!/usr/bin/env python3
"""
Normalize Nano Banana raw VFX & Cut-in assets into Phaser-ready assets:
- input/vfx/strips/*.{png,jpg,jpeg,webp}  -> public/assets/vfx/{stem}.png (1024x256, 4x 256x256, pure #000000 bg)
- input/vfx/singles/*.{png,jpg,jpeg,webp} -> public/assets/vfx/{stem}.png (pure #000000 bg, max side 1024px, preserves aspect)
- input/cutins/*.{png,jpg,jpeg,webp}      -> public/assets/cutins/{stem}.png (1280x360 banner crop)
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def clamp_black(img: Image.Image, threshold: int = 14) -> Image.Image:
    lut = [0 if i < threshold else i for i in range(256)]
    return img.point(lut * 3)


def normalize_vfx_strip(src_path: Path, dst_path: Path) -> None:
    src = clamp_black(Image.open(src_path).convert("RGB"))
    vw, vh = src.size

    out = Image.new("RGB", (1024, 256), (0, 0, 0))
    col_w = vw / 4.0
    for i in range(4):
        cell = src.crop((round(i * col_w), 0, round((i + 1) * col_w), vh))
        cell.thumbnail((248, 248), Image.Resampling.LANCZOS)
        ox = (256 - cell.width) // 2
        oy = (256 - cell.height) // 2
        out.paste(cell, (i * 256 + ox, oy))

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst_path)
    print(f"[VFX STRIP] {src_path} ({vw}x{vh}) -> {dst_path} (1024x256)")


def normalize_vfx_single(src_path: Path, dst_path: Path) -> None:
    src = clamp_black(Image.open(src_path).convert("RGB"))
    bbox = src.getbbox()
    if bbox:
        pad = 12
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(src.width, bbox[2] + pad)
        y1 = min(src.height, bbox[3] + pad)
        src = src.crop((x0, y0, x1, y1))

    # Fit cleanly within reasonable GPU texture dimensions while preserving orientation
    if src.width > src.height * 1.6:
        src.thumbnail((512, 256), Image.Resampling.LANCZOS)
    elif src.height > src.width * 1.4:
        src.thumbnail((512, 1024), Image.Resampling.LANCZOS)
    else:
        src.thumbnail((512, 512), Image.Resampling.LANCZOS)

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    src.save(dst_path)
    print(f"[VFX SINGLE] {src_path} -> {dst_path} ({src.width}x{src.height})")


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
