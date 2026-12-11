#!/usr/bin/env python3
"""
Reusable Nano Banana 3 green-screen sprite strip processor & atlas splicer.
Converts a 1-row N-frame #00FF00 green-screen strip into clean RGBA 384x256 frames
with edge despill, auto-valley splitting, height normalization, feet-baseline alignment
(y = 232), horizontal centering (x = 198), and splices directly into an existing
character/enemy atlas + aseprite.json.

Usage:
  python3 scripts/splice_banana_strip.py \
    --strip path/to/strip.jpg \
    --atlas-dir public/assets/characters/qingxiao \
    --state atk3 \
    --frames 4
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path
from PIL import Image


def chroma_key_green(img: Image.Image) -> Image.Image:
    """Remove #00FF00 chroma-key green with soft edge feathering + green despill."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    # Step 1: Build background mask via flood-fill from image borders on strong green pixels
    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)

    def is_strong_green(r: int, g: int, b: int) -> bool:
        return g > 140 and (g - max(r, b)) > 48

    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_strong_green(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_strong_green(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        bg_mask[cy * w + cx] = 1
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    r, g, b, _ = px[nx, ny]
                    if is_strong_green(r, g, b):
                        visited[nidx] = 1
                        q.append((nx, ny))

    # Also clear enclosed interior green holes (e.g., between legs / ribbons)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg_mask[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            r, g, b, a = px[x, y]
            green_dom = g - max(r, b)
            if g > 155 and green_dom > 62:
                px[x, y] = (0, 0, 0, 0)
                bg_mask[idx] = 1

    # Step 2: 2-pass edge feathering & green despill around newly transparent pixels
    for _ in range(2):
        to_clean: list[tuple[int, int, tuple[int, int, int, int]]] = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                # Check if adjacent to transparent pixel
                near_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        near_bg = True
                        break
                if not near_bg:
                    continue
                green_dom = g - max(r, b)
                if green_dom > 28 and g > 110:
                    to_clean.append((x, y, (0, 0, 0, 0)))
                elif green_dom > 6:
                    # Despill: clamp G to max(R, B) + 4 so cyan/blue edges stay clean
                    new_g = min(g, max(r, b) + 4)
                    new_a = max(0, min(255, int(a * (1.0 - max(0, green_dom - 10) / 40.0))))
                    to_clean.append((x, y, (r, new_g, b, new_a)))
        for x, y, val in to_clean:
            px[x, y] = val

    return rgba


def split_strip_into_poses(rgba: Image.Image, num_frames: int) -> list[Image.Image]:
    """Find N poses by locating vertical low-density valleys between characters."""
    w, h = rgba.size
    alpha = rgba.getchannel("A")
    apx = alpha.load()
    assert apx is not None

    col_counts = [0] * w
    for x in range(w):
        cnt = 0
        for y in range(h):
            if apx[x, y] > 20:
                cnt += 1
        col_counts[x] = cnt

    # Find (num_frames - 1) split points near expected boundaries
    cuts = [0]
    for k in range(1, num_frames):
        expected = round(w * k / num_frames)
        search_r = max(24, w // (num_frames * 3))
        lo = max(cuts[-1] + 10, expected - search_r)
        hi = min(w - 10, expected + search_r)
        best_x = min(range(lo, hi + 1), key=lambda x: (col_counts[x], abs(x - expected)))
        cuts.append(best_x)
    cuts.append(w)

    poses: list[Image.Image] = []
    for i in range(num_frames):
        sub = rgba.crop((cuts[i], 0, cuts[i + 1], h))
        bbox = sub.getbbox()
        if bbox:
            poses.append(sub.crop(bbox))
        else:
            poses.append(Image.new("RGBA", (1, 1), (0, 0, 0, 0)))
    return poses


def splice_strip(
    strip_path: Path,
    atlas_dir: Path,
    state_name: str,
    num_frames: int,
    target_height: int = 206,
    feet_y: int = 232,
) -> None:
    atlas_img_path = atlas_dir / "sprite-sheet-alpha.png"
    ase_path = atlas_dir / "aseprite.json"

    atlas_img = Image.open(atlas_img_path).convert("RGBA")
    ase = json.loads(ase_path.read_text(encoding="utf-8"))
    frames = ase["frames"]
    tags = {t["name"]: t for t in ase["meta"]["frameTags"]}

    if state_name not in tags:
        # Append a new 256px-tall row to the bottom of the atlas & register frames/tag in aseprite.json
        cw, ch = frames[0]["frame"]["w"], frames[0]["frame"]["h"]
        new_y = atlas_img.height
        expanded = Image.new("RGBA", (atlas_img.width, atlas_img.height + ch), (0, 0, 0, 0))
        expanded.paste(atlas_img, (0, 0))
        atlas_img = expanded
        ase["meta"]["size"]["h"] = atlas_img.height

        dst_start = len(frames)
        for k in range(num_frames):
            idx = dst_start + k
            frames.append({
                "filename": str(idx),
                "frame": {"x": k * cw, "y": new_y, "w": cw, "h": ch},
                "rotated": False,
                "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": cw, "h": ch},
                "sourceSize": {"w": cw, "h": ch},
                "duration": 80,
            })
        tag = {
            "name": state_name,
            "from": dst_start,
            "to": dst_start + num_frames - 1,
            "direction": "forward",
        }
        ase["meta"]["frameTags"].append(tag)
        tags[state_name] = tag
        dst_max_count = num_frames
        print(f"Appended new row for '{state_name}' at y={new_y} (slots {dst_start}..{dst_start + num_frames - 1})")
    else:
        tag = tags[state_name]
        dst_start = tag["from"]
        dst_max_count = tag["to"] - tag["from"] + 1

    # Measure idle target center_x
    target_cx = 198.0
    if "idle" in tags:
        it = tags["idle"]
        cxs = []
        for fi in range(it["from"], it["to"] + 1):
            fr = frames[fi]["frame"]
            c = atlas_img.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
            b = c.getbbox()
            if b:
                cxs.append((b[0] + b[2]) / 2.0)
        if cxs:
            target_cx = sum(cxs) / len(cxs)

    raw_strip = Image.open(strip_path)
    keyed = chroma_key_green(raw_strip)
    poses = split_strip_into_poses(keyed, num_frames)

    # Use a single uniform scale factor across all frames in this strip so relative heights
    # (e.g., jumping/levitating vs grounded) stay natural while matching target_height!
    median_h = sorted(p.height for p in poses)[len(poses) // 2]
    base_scale = target_height / max(1, median_h)

    n = min(num_frames, dst_max_count)
    for k in range(n):
        pose = poses[k]
        dfr = frames[dst_start + k]["frame"]
        cw, ch = dfr["w"], dfr["h"]

        # Clamp scale if pose is unusually tall or wide so nothing ever clips outside 384x256
        max_h = feet_y - 16
        max_w = cw - 32
        s = min(base_scale, max_h / max(1, pose.height), max_w / max(1, pose.width))
        nw = max(1, round(pose.width * s))
        nh = max(1, round(pose.height * s))
        resized = pose.resize((nw, nh), Image.Resampling.LANCZOS)

        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        ox = max(8, min(cw - nw - 8, round(target_cx - nw / 2.0)))
        oy = max(8, feet_y - nh)
        cell.paste(resized, (ox, oy), resized)

        atlas_img.paste(cell, (dfr["x"], dfr["y"]))
        print(f"[{state_name}] frame #{k} -> slot f{dst_start + k}: {pose.width}x{pose.height} -> {nw}x{nh} at ({ox},{oy})")

    # Clear unused trailing cells & update aseprite.json frameTag range if Banana strip has fewer frames
    if num_frames < dst_max_count:
        for k in range(num_frames, dst_max_count):
            dfr = frames[dst_start + k]["frame"]
            blank = Image.new("RGBA", (dfr["w"], dfr["h"]), (0, 0, 0, 0))
            atlas_img.paste(blank, (dfr["x"], dfr["y"]))
            print(f"[{state_name}] cleared unused trailing slot f{dst_start + k}")
        tag["to"] = dst_start + num_frames - 1
        print(f"Updated aseprite.json tag '{state_name}' range to {tag['from']}..{tag['to']}")

    atlas_img.save(atlas_img_path)
    ase_path.write_text(json.dumps(ase, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--strip", required=True, type=Path)
    parser.add_argument("--atlas-dir", required=True, type=Path)
    parser.add_argument("--state", required=True)
    parser.add_argument("--frames", type=int, default=4)
    parser.add_argument("--target-height", type=int, default=206)
    args = parser.parse_args()

    splice_strip(args.strip, args.atlas_dir, args.state, args.frames, args.target_height)


if __name__ == "__main__":
    main()
