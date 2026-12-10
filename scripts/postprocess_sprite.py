#!/usr/bin/env python3
"""
Post-process sprite-gen output:
1. Measure frame heights & horizontal center_x per animation tag (QA report + contact sheet).
2. Optionally horizontally align each frame's center_x to match the idle anchor (or frame center).
3. Optionally splice newly generated state rows into an existing character/enemy atlas.
"""

from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path
from PIL import Image, ImageDraw


def load_frames_and_tags(run_dir: Path) -> tuple[Path, list[dict], list[dict], dict | None]:
    img_path = run_dir / "sprite-sheet-alpha.png"
    ase_path = run_dir / "exports" / "aseprite.json"
    if ase_path.exists():
        ase = json.loads(ase_path.read_text(encoding="utf-8"))
        return img_path, ase["frames"], ase["meta"]["frameTags"], ase

    man_path = run_dir / "manifest.json"
    man = json.loads(man_path.read_text(encoding="utf-8"))
    rows = man["frame_layout"]["rows"]
    frames: list[dict] = []
    tags: list[dict] = []
    idx = 0
    for name, cells in rows.items():
        start = idx
        for c in cells:
            frames.append({"filename": str(idx), "frame": c, "duration": 100})
            idx += 1
        tags.append({"name": name, "from": start, "to": idx - 1, "direction": "forward"})
    return img_path, frames, tags, None


def center_frames(img: Image.Image, frames: list[dict], tags: list[dict]) -> list[str]:
    logs: list[str] = []
    # Determine target center_x from idle tag if present, else cell width / 2
    default_cx = frames[0]["frame"]["w"] / 2.0 if frames else 192.0
    target_cx = default_cx

    for t in tags:
        if t["name"] == "idle":
            cxs = []
            for i in range(t["from"], t["to"] + 1):
                fr = frames[i]["frame"]
                crop = img.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
                bbox = crop.getbbox()
                if bbox:
                    cxs.append((bbox[0] + bbox[2]) / 2.0)
            if cxs:
                target_cx = sum(cxs) / len(cxs)
            break

    logs.append(f"Target center_x = {target_cx:.1f}")

    for t in tags:
        # Center locomotion/attack rows to eliminate horizontal jitter
        for i in range(t["from"], t["to"] + 1):
            fr = frames[i]["frame"]
            x0, y0, w, h = fr["x"], fr["y"], fr["w"], fr["h"]
            crop = img.crop((x0, y0, x0 + w, y0 + h))
            bbox = crop.getbbox()
            if not bbox:
                continue
            cx = (bbox[0] + bbox[2]) / 2.0
            dx = round(target_cx - cx)
            # Clamp shift so pixels never clip outside cell bounds
            dx = max(-bbox[0], min(w - bbox[2], dx))
            if dx != 0:
                aligned = Image.new("RGBA", (w, h), (0, 0, 0, 0))
                aligned.paste(crop, (dx, 0), crop)
                img.paste(aligned, (x0, y0))
                logs.append(f"  [{t['name']}] f{i}: shifted dx={dx:+d} (cx {cx:.1f} -> {cx + dx:.1f})")
    return logs


def build_qa_report(img: Image.Image, frames: list[dict], tags: list[dict], out_dir: Path) -> None:
    lines = ["=== Sprite-Gen QA Report ==="]
    max_cols = max((t["to"] - t["from"] + 1 for t in tags), default=1)
    cell_w = frames[0]["frame"]["w"] if frames else 384
    cell_h = frames[0]["frame"]["h"] if frames else 256

    thumb_w = min(cell_w, 240)
    thumb_h = round(cell_h * thumb_w / cell_w)
    sheet = Image.new("RGBA", (thumb_w * max_cols, thumb_h * len(tags)), (20, 24, 38, 255))
    draw = ImageDraw.Draw(sheet)

    for row_idx, t in enumerate(tags):
        heights = []
        cxs = []
        for col_idx, fi in enumerate(range(t["from"], t["to"] + 1)):
            fr = frames[fi]["frame"]
            crop = img.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
            bbox = crop.getbbox()
            if bbox:
                heights.append(bbox[3] - bbox[1])
                cxs.append(round((bbox[0] + bbox[2]) / 2.0, 1))
            thumb = crop.resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
            ox, oy = col_idx * thumb_w, row_idx * thumb_h
            sheet.paste(thumb, (ox, oy), thumb)
            draw.rectangle([ox, oy, ox + thumb_w - 1, oy + thumb_h - 1], outline=(80, 100, 140, 255), width=1)
            draw.text((ox + 6, oy + 4), f"{t['name']} #{col_idx}", fill=(255, 224, 102, 255))

        avg_h = sum(heights) / len(heights) if heights else 0.0
        spread_x = (max(cxs) - min(cxs)) if cxs else 0.0
        lines.append(
            f"{t['name']:10s} frames={len(heights)} avg_h={avg_h:.1f} heights={heights} cx_spread={spread_x:.1f}"
        )

    (out_dir / "qa-report.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    sheet.save(out_dir / "qa-contact-sheet.png")
    print("\n".join(lines))


def splice_into_existing(run_dir: Path, dst_dir: Path, auto_center: bool) -> None:
    src_img_path, src_frames, src_tags, _ = load_frames_and_tags(run_dir)
    dst_img_path = dst_dir / "sprite-sheet-alpha.png"
    dst_ase_path = dst_dir / "aseprite.json"

    if not dst_img_path.exists() or not dst_ase_path.exists():
        raise SystemExit(f"Cannot splice: existing atlas not found in {dst_dir}")

    src_img = Image.open(src_img_path).convert("RGBA")
    dst_img = Image.open(dst_img_path).convert("RGBA")
    dst_ase = json.loads(dst_ase_path.read_text(encoding="utf-8"))
    dst_frames = dst_ase["frames"]
    dst_tags = {t["name"]: t for t in dst_ase["meta"]["frameTags"]}

    # Measure idle center_x on destination atlas for seamless alignment
    target_cx = dst_frames[0]["frame"]["w"] / 2.0
    if "idle" in dst_tags:
        it = dst_tags["idle"]
        cxs = []
        for fi in range(it["from"], it["to"] + 1):
            fr = dst_frames[fi]["frame"]
            crop = dst_img.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
            bbox = crop.getbbox()
            if bbox:
                cxs.append((bbox[0] + bbox[2]) / 2.0)
        if cxs:
            target_cx = sum(cxs) / len(cxs)

    for st in src_tags:
        name = st["name"]
        if name not in dst_tags:
            print(f"Skipping '{name}': tag not present in destination atlas")
            continue
        dt = dst_tags[name]
        src_count = st["to"] - st["from"] + 1
        dst_count = dt["to"] - dt["from"] + 1
        n = min(src_count, dst_count)

        for k in range(n):
            sfr = src_frames[st["from"] + k]["frame"]
            dfr = dst_frames[dt["from"] + k]["frame"]
            crop = src_img.crop((sfr["x"], sfr["y"], sfr["x"] + sfr["w"], sfr["y"] + sfr["h"]))
            if crop.size != (dfr["w"], dfr["h"]):
                crop = crop.resize((dfr["w"], dfr["h"]), Image.Resampling.LANCZOS)

            if auto_center:
                bbox = crop.getbbox()
                if bbox:
                    cx = (bbox[0] + bbox[2]) / 2.0
                    dx = round(target_cx - cx)
                    dx = max(-bbox[0], min(dfr["w"] - bbox[2], dx))
                    aligned = Image.new("RGBA", (dfr["w"], dfr["h"]), (0, 0, 0, 0))
                    aligned.paste(crop, (dx, 0), crop)
                    crop = aligned

            dst_img.paste(crop, (dfr["x"], dfr["y"]))
        print(f"Spliced {n} frames of '{name}' into {dst_img_path}")

    dst_img.save(dst_img_path)


def install_full_atlas(run_dir: Path, dst_dir: Path) -> None:
    dst_dir.mkdir(parents=True, exist_ok=True)
    copies = [
        (run_dir / "sprite-sheet-alpha.png", dst_dir / "sprite-sheet-alpha.png"),
        (run_dir / "sprite-sheet-alpha.report.json", dst_dir / "sprite-sheet-alpha.report.json"),
        (run_dir / "manifest.json", dst_dir / "manifest.json"),
        (run_dir / "sprite-request.json", dst_dir / "sprite-request.json"),
        (run_dir / "exports" / "aseprite.json", dst_dir / "aseprite.json"),
    ]
    for src, dst in copies:
        if src.exists():
            shutil.copy2(src, dst)
            print(f"Installed {dst}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--run-dir", required=True, type=Path)
    parser.add_argument("--auto-center", action="store_true")
    parser.add_argument("--install-dir", type=Path, default=None)
    parser.add_argument("--splice", action="store_true")
    args = parser.parse_args()

    img_path, frames, tags, _ = load_frames_and_tags(args.run_dir)
    img = Image.open(img_path).convert("RGBA")

    if args.auto_center and not args.splice:
        logs = center_frames(img, frames, tags)
        img.save(img_path)
        print("\n".join(logs))

    build_qa_report(img, frames, tags, args.run_dir)

    if args.install_dir:
        if args.splice:
            splice_into_existing(args.run_dir, args.install_dir, args.auto_center)
        else:
            install_full_atlas(args.run_dir, args.install_dir)


if __name__ == "__main__":
    main()
