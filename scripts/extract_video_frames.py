#!/usr/bin/env python3
"""
Gemini 10s MP4 / GIF Video -> Sprite Sheet Frame Extractor & QA Tool.

Workflow:
  1) Contact sheet mode (inspect whole clip at low fps to find action windows):
     python3 scripts/extract_video_frames.py contact \
       --video path/to/clip.mp4 \
       --out-dir /tmp/video_work \
       --fps 4

  2) Zoomed inspection mode (check true cycle period T of cyclic moves like `run`):
     python3 scripts/extract_video_frames.py zoom \
       --video path/to/clip.mp4 \
       --out-dir /tmp/video_work \
       --start 70 --end 128 --step 2

  3) Extract mode (chroma-key, MP4 hair-gap cleanup, unified scale anchored to ref frame,
     QA grid with y=232 / x=198 guides, animated preview GIFs, optional atlas splice):
     python3 scripts/extract_video_frames.py extract \
       --config path/to/extract_spec.json \
       --out-dir /tmp/video_qa

Example extract_spec.json:
{
  "video": "path/to/clip.mp4",
  "key": "green",
  "ref_frame": 0,
  "target_height": 206,
  "cell_w": 384,
  "cell_h": 256,
  "feet_y": 232,
  "target_cx": 198,
  "states": {
    "idle": { "frames": [0, 12, 24, 36], "durations_ms": [300, 240, 240, 300], "anchor": "ground" },
    "run":  { "frames": [96, 98, 101, 103, 106, 108, 111, 113], "durations_ms": 75, "anchor": "ground" },
    "jump": { "frames": [154, 166, 174, 184], "durations_ms": [140, 220, 180, 160], "anchor": "air" },
    "dash": { "frames": [198, 206, 216, 228], "durations_ms": [80, 110, 110, 110], "anchor": "ground" }
  }
}

Dependencies:
  - ffmpeg / ffprobe on PATH
  - Python Pillow (PIL) only (no numpy / cv2 required)
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from splice_banana_strip import chroma_key_green, chroma_key_magenta


def ensure_24fps_frames(video_path: Path, cache_dir: Path) -> list[Path]:
    """Decode all frames of a video into PNGs once and reuse cached frames."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    existing = sorted(cache_dir.glob("v_*.png"))
    if existing:
        return existing
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(video_path),
            str(cache_dir / "v_%04d.png"),
        ],
        check=True,
    )
    return sorted(cache_dir.glob("v_*.png"))


def clean_mp4_chroma(raw_im: Image.Image, key_color: str) -> Image.Image:
    """
    Reuse project chroma-keyer + clear H.264 MP4 compressed dark chroma bleed
    trapped inside narrow hair wisps / weapon crevices.
    """
    if key_color == "magenta":
        rgba = chroma_key_magenta(raw_im)
        w, h = rgba.size
        px = rgba.load()
        assert px is not None
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                mdom = min(r, b) - g
                if min(r, b) > 70 and mdom > 22 and abs(r - b) < 85:
                    px[x, y] = (0, 0, 0, 0)
                elif mdom > 8 and min(r, b) > 48:
                    cap = max(g + 2, int(min(r, b) - mdom * 0.85))
                    px[x, y] = (min(r, cap), g, min(b, cap), a)
        return rgba

    rgba = chroma_key_green(raw_im)
    w, h = rgba.size
    px = rgba.load()
    assert px is not None
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            gdom = g - max(r, b)
            # Clear dark olive-green pixels blended between dark hair strands by H.264
            if g > 65 and gdom > 20 and r < 140 and b < 140:
                px[x, y] = (0, 0, 0, 0)
            elif gdom > 10 and g > 48:
                new_g = min(g, max(r, b) + 3)
                px[x, y] = (r, new_g, b, a)
    return rgba


def get_core_cx(im: Image.Image) -> float:
    """Horizontal center of dense torso/head alpha columns (ignores thin trailing sword/hair)."""
    w, h = im.size
    alpha_band = im.split()[3]
    px = alpha_band.load()
    assert px is not None
    col_counts = [sum(1 for y in range(h) if px[x, y] > 128) for x in range(w)]
    max_c = max(col_counts) if col_counts else 1
    thr = max(1, int(max_c * 0.35))
    num = sum(x * c for x, c in enumerate(col_counts) if c >= thr)
    den = sum(c for c in col_counts if c >= thr)
    return (num / den) if den else (w / 2.0)


def make_checker(w: int, h: int, tile: int = 16) -> Image.Image:
    bg = Image.new("RGBA", (w, h), (26, 32, 44, 255))
    draw = ImageDraw.Draw(bg)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if ((x // tile) + (y // tile)) % 2 == 0:
                draw.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(38, 46, 62, 255))
    return bg


def cmd_contact(args: argparse.Namespace) -> None:
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir = out_dir / f"frames_{args.fps}fps"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    for old in tmp_dir.glob("f_*.png"):
        old.unlink()

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(args.video),
            "-vf",
            f"fps={args.fps}",
            str(tmp_dir / "f_%03d.png"),
        ],
        check=True,
    )
    frames = sorted(tmp_dir.glob("f_*.png"))
    if not frames:
        raise RuntimeError(f"No frames extracted from {args.video}")

    cols = args.cols
    rows = (len(frames) + cols - 1) // cols
    tw, th = 240, 135
    sheet = Image.new("RGB", (cols * tw, rows * th), (20, 20, 20))
    draw = ImageDraw.Draw(sheet)

    for i, path in enumerate(frames):
        im = Image.open(path).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
        x = (i % cols) * tw
        y = (i // cols) * th
        sheet.paste(im, (x, y))
        t = i / float(args.fps)
        draw.rectangle([x + 2, y + 2, x + 94, y + 19], fill=(0, 0, 0))
        draw.text((x + 6, y + 4), f"#{i:02d} {t:.2f}s", fill=(255, 230, 80))

    out_path = out_dir / f"contact_sheet_{args.fps}fps.png"
    sheet.save(out_path)
    print(f"Saved {out_path} ({len(frames)} frames)")


def cmd_zoom(args: argparse.Namespace) -> None:
    out_dir = Path(args.out_dir)
    cache_dir = out_dir / "frames_all"
    frames = ensure_24fps_frames(Path(args.video), cache_dir)
    end = min(args.end, len(frames) - 1)
    idxs = list(range(args.start, end + 1, args.step))
    if not idxs:
        raise RuntimeError("Empty frame range for zoom sheet.")

    crop_box = tuple(int(v) for v in args.crop.split(",")) if args.crop else None
    cols = args.cols
    rows = (len(idxs) + cols - 1) // cols
    tw, th = 220, 150
    sheet = Image.new("RGB", (cols * tw, rows * th), (20, 20, 20))
    draw = ImageDraw.Draw(sheet)

    for i, vidx in enumerate(idxs):
        im = Image.open(frames[vidx]).convert("RGB")
        if crop_box is not None:
            im = im.crop(crop_box)
        tile = im.resize((tw, th), Image.Resampling.LANCZOS)
        x = (i % cols) * tw
        y = (i // cols) * th
        sheet.paste(tile, (x, y))
        draw.rectangle([x + 2, y + 2, x + 68, y + 18], fill=(0, 0, 0))
        draw.text((x + 6, y + 4), f"v{vidx:03d}", fill=(255, 230, 80))

    out_path = out_dir / f"zoom_{args.start}_{end}_s{args.step}.png"
    sheet.save(out_path)
    print(f"Saved {out_path} ({len(idxs)} frames)")


def cmd_extract(args: argparse.Namespace) -> None:
    spec_path = Path(args.config)
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    video_path = Path(spec["video"])
    key_color = spec.get("key", "green")
    ref_idx = int(spec.get("ref_frame", 0))
    target_h = int(spec.get("target_height", 206))
    cw = int(spec.get("cell_w", 384))
    ch = int(spec.get("cell_h", 256))
    feet_y = int(spec.get("feet_y", 232))
    target_cx = int(spec.get("target_cx", 198))
    states: dict = spec["states"]

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = out_dir / "frames_all"
    frames = ensure_24fps_frames(video_path, cache_dir)

    ref_rgba = clean_mp4_chroma(Image.open(frames[ref_idx]), key_color)
    ref_bb = ref_rgba.getbbox()
    if ref_bb is None:
        raise RuntimeError(f"Reference frame {ref_idx} is empty after chroma-key.")
    ref_h = max(1, ref_bb[3] - ref_bb[1])
    ref_feet_y = ref_bb[3]
    scale = target_h / ref_h
    print(f"Ref v{ref_idx:03d}: bbox={ref_bb}, h={ref_h}, feet_y={ref_feet_y}, scale={scale:.4f}")

    max_cols = max(len(cfg["frames"]) for cfg in states.values())
    qa_sheet = Image.new("RGBA", (max_cols * cw, len(states) * ch), (22, 27, 38, 255))
    qa_draw = ImageDraw.Draw(qa_sheet)
    checker = make_checker(cw, ch)

    cells_out_dir = out_dir / "cells"
    cells_out_dir.mkdir(parents=True, exist_ok=True)

    for row, (state, cfg) in enumerate(states.items()):
        idxs: list[int] = [int(i) for i in cfg["frames"]]
        anchor = cfg.get("anchor", "ground")
        raw_dur = cfg.get("durations_ms", 95)
        durations = raw_dur if isinstance(raw_dur, list) else [int(raw_dur)] * len(idxs)
        if len(durations) != len(idxs):
            raise ValueError(f"[{state}] durations_ms length must match frames length")

        gif_frames: list[Image.Image] = []
        strip = Image.new("RGBA", (len(idxs) * cw, ch), (0, 0, 0, 0))

        for col, vidx in enumerate(idxs):
            rgba = clean_mp4_chroma(Image.open(frames[vidx]), key_color)
            bb = rgba.getbbox()
            if bb is None:
                raise RuntimeError(f"[{state}] Frame v{vidx:03d} is empty after chroma-key.")
            crop = rgba.crop(bb)
            nw = max(1, round(crop.width * scale))
            nh = max(1, round(crop.height * scale))
            resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)

            ox = max(4, min(cw - nw - 4, round(target_cx - get_core_cx(crop) * scale)))
            if anchor == "air":
                dy_raw = bb[3] - ref_feet_y
                oy = max(4, min(ch - nh - 2, round(feet_y + dy_raw * scale - nh)))
            else:
                oy = max(4, feet_y - nh)

            cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
            cell.paste(resized, (ox, oy), resized)
            strip.paste(cell, (col * cw, 0))

            x0, y0 = col * cw, row * ch
            qa_sheet.alpha_composite(checker, (x0, y0))
            qa_sheet.alpha_composite(cell, (x0, y0))
            qa_draw.line([(x0, y0 + feet_y), (x0 + cw, y0 + feet_y)], fill=(255, 70, 70, 180))
            qa_draw.line([(x0 + target_cx, y0), (x0 + target_cx, y0 + ch)], fill=(70, 170, 255, 140))
            qa_draw.rectangle([x0 + 4, y0 + 4, x0 + 132, y0 + 22], fill=(0, 0, 0, 200))
            qa_draw.text((x0 + 8, y0 + 7), f"{state} F{col} (v{vidx:03d})", fill=(255, 230, 80, 255))

            gf = Image.new("RGBA", (cw, ch), (18, 22, 34, 255))
            gf.alpha_composite(cell, (0, 0))
            gd = ImageDraw.Draw(gf)
            gd.line([(0, feet_y), (cw, feet_y)], fill=(255, 80, 80, 120))
            gd.text((8, 6), f"{state} F{col}", fill=(255, 230, 80, 255))
            gif_frames.append(gf.convert("RGB"))

        strip_path = cells_out_dir / f"{state}_strip.png"
        strip.save(strip_path)

        gif_path = out_dir / f"{state}.gif"
        gif_frames[0].save(
            gif_path,
            save_all=True,
            append_images=gif_frames[1:],
            duration=durations,
            loop=0,
        )
        print(f"[{state}] saved {strip_path} + {gif_path} ({len(idxs)} frames)")

    qa_path = out_dir / "qa_grid.png"
    qa_sheet.save(qa_path)
    print(f"Saved {qa_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Video/GIF frame extractor for 2Dactiongame sprites.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_contact = sub.add_parser("contact", help="Generate low-fps numbered contact sheet.")
    p_contact.add_argument("--video", required=True)
    p_contact.add_argument("--out-dir", required=True)
    p_contact.add_argument("--fps", type=int, default=4)
    p_contact.add_argument("--cols", type=int, default=8)
    p_contact.set_defaults(func=cmd_contact)

    p_zoom = sub.add_parser("zoom", help="Generate zoomed contact sheet for a frame window.")
    p_zoom.add_argument("--video", required=True)
    p_zoom.add_argument("--out-dir", required=True)
    p_zoom.add_argument("--start", type=int, required=True)
    p_zoom.add_argument("--end", type=int, required=True)
    p_zoom.add_argument("--step", type=int, default=2)
    p_zoom.add_argument("--cols", type=int, default=6)
    p_zoom.add_argument("--crop", default="", help="Optional x1,y1,x2,y2 crop box.")
    p_zoom.set_defaults(func=cmd_zoom)

    p_extract = sub.add_parser("extract", help="Extract selected frames, clean chroma, align, and preview.")
    p_extract.add_argument("--config", required=True, help="JSON spec describing video & state frames.")
    p_extract.add_argument("--out-dir", required=True)
    p_extract.set_defaults(func=cmd_extract)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
