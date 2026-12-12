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


def chroma_key_magenta(img: Image.Image) -> Image.Image:
    """Remove #FF00FF chroma-key magenta cleanly while preserving cyan/jade ribbons and white garments."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)

    def is_strong_magenta(r: int, g: int, b: int) -> bool:
        return r > 135 and b > 135 and (min(r, b) - g) > 42 and abs(r - b) < 95

    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_strong_magenta(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_strong_magenta(r, g, b):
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
                    if is_strong_magenta(r, g, b):
                        visited[nidx] = 1
                        q.append((nx, ny))

    # Clear enclosed interior magenta holes (inside halo ribbon loops, between legs/arms)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg_mask[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            r, g, b, _ = px[x, y]
            if r > 145 and b > 145 and (min(r, b) - g) > 52 and abs(r - b) < 85:
                px[x, y] = (0, 0, 0, 0)
                bg_mask[idx] = 1

    # 3-pass edge feathering & magenta despill around transparent boundaries
    for _ in range(3):
        to_clean: list[tuple[int, int, tuple[int, int, int, int]]] = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                near_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        near_bg = True
                        break
                if not near_bg:
                    continue
                mag_dom = min(r, b) - g
                if mag_dom > 22 and min(r, b) > 105 and abs(r - b) < 105:
                    to_clean.append((x, y, (0, 0, 0, 0)))
                elif mag_dom > 4:
                    cap = max(g + 2, int(min(r, b) - mag_dom * 0.92))
                    new_r = min(r, cap)
                    new_b = min(b, max(cap, g + 8) if b > r else cap)
                    new_a = max(0, min(255, int(a * (1.0 - max(0, mag_dom - 6) / 36.0))))
                    to_clean.append((x, y, (new_r, g, new_b, new_a)))
        for x, y, val in to_clean:
            px[x, y] = val

    return rgba


def _extract_components(
    pts_iter: list[tuple[int, int]], w: int, h: int
) -> list[dict]:
    """Run 8-connected component clustering on an explicit pixel coordinate list."""
    active = set(pts_iter)
    visited: set[tuple[int, int]] = set()
    comps: list[dict] = []
    for start in pts_iter:
        if start in visited:
            continue
        q: deque[tuple[int, int]] = deque([start])
        visited.add(start)
        cpts: list[tuple[int, int]] = []
        minx = maxx = start[0]
        miny = maxy = start[1]
        sumx = 0
        while q:
            cx, cy = q.popleft()
            cpts.append((cx, cy))
            sumx += cx
            if cx < minx:
                minx = cx
            if cx > maxx:
                maxx = cx
            if cy < miny:
                miny = cy
            if cy > maxy:
                maxy = cy
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w and 0 <= ny < h:
                        np = (nx, ny)
                        if np in active and np not in visited:
                            visited.add(np)
                            q.append(np)
        comps.append(
            {
                "pts": cpts,
                "cnt": len(cpts),
                "minx": minx,
                "miny": miny,
                "maxx": maxx,
                "maxy": maxy,
                "cx": sumx / len(cpts),
            }
        )
    return comps


def split_strip_into_poses(rgba: Image.Image, num_frames: int) -> list[Image.Image]:
    """Segment N poses via 2D connected components so overhanging weapons/hair are never sliced."""
    w, h = rgba.size
    src_px = rgba.load()
    assert src_px is not None

    # Full-image fast BFS over alpha > 15
    visited = bytearray(w * h)
    comps: list[dict] = []
    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            if not visited[idx] and src_px[x, y][3] > 15:
                q: deque[tuple[int, int]] = deque([(x, y)])
                visited[idx] = 1
                cpts: list[tuple[int, int]] = []
                minx = maxx = x
                miny = maxy = y
                sumx = 0
                while q:
                    cx, cy = q.popleft()
                    cpts.append((cx, cy))
                    sumx += cx
                    if cx < minx:
                        minx = cx
                    if cx > maxx:
                        maxx = cx
                    if cy < miny:
                        miny = cy
                    if cy > maxy:
                        maxy = cy
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            if dx == 0 and dy == 0:
                                continue
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h:
                                nidx = ny * w + nx
                                if not visited[nidx] and src_px[nx, ny][3] > 15:
                                    visited[nidx] = 1
                                    q.append((nx, ny))
                comps.append(
                    {
                        "pts": cpts,
                        "cnt": len(cpts),
                        "minx": minx,
                        "miny": miny,
                        "maxx": maxx,
                        "maxy": maxy,
                        "cx": sumx / len(cpts),
                    }
                )

    comps.sort(key=lambda c: c["cnt"], reverse=True)
    large = [c for c in comps if c["cnt"] >= 2500]
    small = [c for c in comps if c["cnt"] < 2500]

    # Fallback if strip resolution is very small
    while len(large) < min(num_frames, len(comps)) and small and len(large) == 0:
        large.append(small.pop(0))

    # Split kissing poses only within the widest merged component
    while len(large) < num_frames and large:
        target = max(large, key=lambda c: c["maxx"] - c["minx"])
        large.remove(target)
        span = max(1, target["maxx"] - target["minx"] + 1)
        others = [c["maxx"] - c["minx"] + 1 for c in large]
        est_single = min(others) if others else span / max(2, num_frames - len(large))
        m = max(2, round(span / max(1.0, est_single)))
        expected = target["minx"] + round(span / m)
        search_r = max(16, round(span / (m * 3)))
        lo = max(target["minx"] + 8, expected - search_r)
        hi = min(target["maxx"] - 8, expected + search_r)
        if lo >= hi:
            lo, hi = target["minx"] + span // 3, target["minx"] + (2 * span) // 3

        target_set = set(target["pts"])
        band_w = hi - lo + 1
        opaque = bytearray(band_w * h)
        for px_x, px_y in target["pts"]:
            if lo <= px_x <= hi:
                opaque[px_y * band_w + (px_x - lo)] = 1

        INF = 10**9
        total = band_w * h
        dist = [INF] * total
        parent = [-1] * total
        dq: deque[int] = deque()
        seeds = sorted(range(lo, hi + 1), key=lambda sx: abs(sx - expected))
        for want_cost in (0, 1):
            for sx in seeds:
                lx = sx - lo
                if opaque[lx] == want_cost:
                    dist[lx] = want_cost
                    dq.append(lx)

        best_end = -1
        while dq:
            u = dq.popleft()
            du = dist[u]
            uy = u // band_w
            if uy == h - 1:
                best_end = u
                break
            ux = u - uy * band_w
            # Strict 4-connected seam separates 8-connected components without diagonal leaks
            if uy + 1 < h:
                v = u + band_w
                w_cost = opaque[v]
                nc = du + w_cost
                if nc < dist[v]:
                    dist[v] = nc
                    parent[v] = u
                    if w_cost == 0:
                        dq.appendleft(v)
                    else:
                        dq.append(v)
            if ux > 0:
                v = u - 1
                w_cost = opaque[v]
                nc = du + w_cost
                if nc < dist[v]:
                    dist[v] = nc
                    parent[v] = u
                    if w_cost == 0:
                        dq.appendleft(v)
                    else:
                        dq.append(v)
            if ux + 1 < band_w:
                v = u + 1
                w_cost = opaque[v]
                nc = du + w_cost
                if nc < dist[v]:
                    dist[v] = nc
                    parent[v] = u
                    if w_cost == 0:
                        dq.appendleft(v)
                    else:
                        dq.append(v)
            if uy > 0:
                v = u - band_w
                w_cost = opaque[v]
                nc = du + w_cost
                if nc < dist[v]:
                    dist[v] = nc
                    parent[v] = u
                    if w_cost == 0:
                        dq.appendleft(v)
                    else:
                        dq.append(v)

        sub_comps: list[dict] = []
        cut_pts: list[tuple[int, int]] = []
        if best_end != -1:
            seam_pts: list[tuple[int, int]] = []
            cur = best_end
            while cur != -1:
                seam_pts.append((lo + (cur % band_w), cur // band_w))
                cur = parent[cur]
            cut_pts = [p for p in seam_pts if p in target_set]
            cut_set = set(cut_pts)
            remaining_pts = [p for p in target["pts"] if p not in cut_set]
            sub_comps = _extract_components(remaining_pts, w, h)

        large_subs = [sc for sc in sub_comps if sc["cnt"] >= 2500]
        if len(large_subs) >= 2:
            if cut_pts:
                # Re-attach removed bridge pixels to the nearest large sub-component
                samples: list[tuple[dict, list[tuple[int, int]]]] = []
                for sc in large_subs:
                    step = max(1, len(sc["pts"]) // 800)
                    samples.append((sc, sc["pts"][::step]))
                for px_x, px_y in cut_pts:
                    best_sc = min(
                        samples,
                        key=lambda item: min((px_x - sx) ** 2 + (px_y - sy) ** 2 for sx, sy in item[1]),
                    )[0]
                    best_sc["pts"].append((px_x, px_y))
                for sc in large_subs:
                    sc["cnt"] = len(sc["pts"])
                    sc["minx"] = min(p[0] for p in sc["pts"])
                    sc["maxx"] = max(p[0] for p in sc["pts"])
                    sc["miny"] = min(p[1] for p in sc["pts"])
                    sc["maxy"] = max(p[1] for p in sc["pts"])
                    sc["cx"] = sum(p[0] for p in sc["pts"]) / sc["cnt"]
        else:
            col_counts: dict[int, int] = {}
            for px_x, _ in target["pts"]:
                if lo <= px_x <= hi:
                    col_counts[px_x] = col_counts.get(px_x, 0) + 1
            best_x = min(range(lo, hi + 1), key=lambda x: (col_counts.get(x, 0), abs(x - expected)))
            left_pts = [p for p in target["pts"] if p[0] < best_x]
            right_pts = [p for p in target["pts"] if p[0] >= best_x]
            sub_comps = _extract_components(left_pts, w, h) + _extract_components(right_pts, w, h)

        sub_comps.sort(key=lambda c: c["cnt"], reverse=True)
        for sc in sub_comps:
            if sc["cnt"] >= 2500:
                large.append(sc)
            else:
                small.append(sc)

    # Sort final main poses left-to-right; limit to num_frames if extra large island existed
    if len(large) > num_frames:
        large.sort(key=lambda c: c["cnt"], reverse=True)
        small.extend(large[num_frames:])
        large = large[:num_frames]

    large.sort(key=lambda c: c["cx"])
    pose_sets: list[set[tuple[int, int]]] = [set(c["pts"]) for c in large]

    # Sample body pixels to attach detached accessories (e.g. tassels/petals) to their true owner
    body_samples = [
        c["pts"][:: max(1, len(c["pts"]) // 400)] for c in large
    ]
    for sc in small:
        if not body_samples:
            continue
        sc_pts = sc["pts"][:: max(1, len(sc["pts"]) // 40)]
        best_idx = 0
        best_d2 = float("inf")
        for bi, b_samp in enumerate(body_samples):
            for sx, sy in sc_pts:
                for bx, by in b_samp:
                    d2 = (sx - bx) * (sx - bx) + (sy - by) * (sy - by)
                    if d2 < best_d2:
                        best_d2 = d2
                        best_idx = bi
        pose_sets[best_idx].update(sc["pts"])

    # Assign 1px anti-alias halo pixels adjacent to a pose without bleeding between neighbors
    owner_map: dict[tuple[int, int], int] = {}
    for pi, pset in enumerate(pose_sets):
        for pt in pset:
            owner_map[pt] = pi

    halo_additions: list[list[tuple[int, int]]] = [[] for _ in pose_sets]
    for pi, pset in enumerate(pose_sets):
        for cx, cy in pset:
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = cx + dx, cy + dy
                np = (nx, ny)
                if 0 <= nx < w and 0 <= ny < h and np not in owner_map and src_px[nx, ny][3] > 0:
                    owner_map[np] = pi
                    halo_additions[pi].append(np)
    for pi, adds in enumerate(halo_additions):
        pose_sets[pi].update(adds)

    poses: list[Image.Image] = []
    for pset in pose_sets:
        if not pset:
            poses.append(Image.new("RGBA", (1, 1), (0, 0, 0, 0)))
            continue
        minx = min(x for x, _ in pset)
        miny = min(y for _, y in pset)
        maxx = max(x for x, _ in pset)
        maxy = max(y for _, y in pset)
        out = Image.new("RGBA", (maxx - minx + 1, maxy - miny + 1), (0, 0, 0, 0))
        opx = out.load()
        assert opx is not None
        for x, y in pset:
            opx[x - minx, y - miny] = src_px[x, y]
        poses.append(out)

    while len(poses) < num_frames:
        poses.append(Image.new("RGBA", (1, 1), (0, 0, 0, 0)))
    return poses


def splice_strip(
    strip_path: Path,
    atlas_dir: Path,
    state_name: str,
    num_frames: int,
    target_height: int = 206,
    feet_y: int = 232,
    key_color: str = "green",
    atlas_filename: str = "sprite-sheet-alpha.png",
) -> None:
    atlas_img_path = atlas_dir / atlas_filename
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
    keyed = chroma_key_magenta(raw_strip) if key_color == "magenta" else chroma_key_green(raw_strip)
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
    parser.add_argument("--key", choices=["green", "magenta"], default="green")
    parser.add_argument("--atlas-file", default="sprite-sheet-alpha.png")
    args = parser.parse_args()

    splice_strip(
        args.strip,
        args.atlas_dir,
        args.state,
        args.frames,
        args.target_height,
        key_color=args.key,
        atlas_filename=args.atlas_file,
    )


if __name__ == "__main__":
    main()
