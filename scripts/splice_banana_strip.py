#!/usr/bin/env python3
"""
Reusable Nano Banana 3 sprite strip / 2x2 grid processor & atlas splicer.
Converts a #00FF00 green-screen or #FF00FF magenta-screen sprite sheet (1xN horizontal strip,
3:2 2x2 four-panel grid, or multiple 1x2 strips combined via --strips) into clean RGBA 384x256 frames
with edge despill, 2D 0-1 BFS valley splitting, overlap guard, height normalization,
feet-baseline alignment (y = 232), horizontal centering (x = 198), and splices directly
into an existing character/enemy atlas + aseprite.json.

Usage:
  # 3:2 2x2 grid (primary 4-frame mode)
  python3 scripts/splice_banana_strip.py \
    --strip path/to/grid_2x2.png \
    --atlas-dir public/assets/characters/chisa \
    --state idle --frames 4 --layout 2x2 --strict-no-overlap

  # Two 16:9 1x2 ultra-wide strips concatenated with unified height scale
  python3 scripts/splice_banana_strip.py \
    --strips path/to/saw_blitz_a.png path/to/saw_blitz_b.png \
    --atlas-dir public/assets/characters/chisa \
    --state saw_blitz --frames 4 --layout 1xN --strict-no-overlap
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw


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


class OverlapError(RuntimeError):
    """Raised when --strict-no-overlap detects fewer separated components than target frames."""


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
        sumy = 0
        while q:
            cx, cy = q.popleft()
            cpts.append((cx, cy))
            sumx += cx
            sumy += cy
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
                "cy": sumy / len(cpts),
            }
        )
    return comps


def _reattach_cut_pixels(
    cut_pts: list[tuple[int, int]], large_subs: list[dict]
) -> None:
    if not cut_pts or not large_subs:
        return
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
        sc["cy"] = sum(p[1] for p in sc["pts"]) / sc["cnt"]


def _split_component_vertical_bfs(
    target: dict, w: int, h: int, expected: int, lo: int, hi: int
) -> list[dict]:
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
        _reattach_cut_pixels(cut_pts, large_subs)
        return sub_comps

    col_counts: dict[int, int] = {}
    for px_x, _ in target["pts"]:
        if lo <= px_x <= hi:
            col_counts[px_x] = col_counts.get(px_x, 0) + 1
    best_x = min(range(lo, hi + 1), key=lambda x: (col_counts.get(x, 0), abs(x - expected)))
    left_pts = [p for p in target["pts"] if p[0] < best_x]
    right_pts = [p for p in target["pts"] if p[0] >= best_x]
    return _extract_components(left_pts, w, h) + _extract_components(right_pts, w, h)


def _split_component_horizontal_bfs(
    target: dict, w: int, h: int, expected_y: int, lo_y: int, hi_y: int
) -> list[dict]:
    target_set = set(target["pts"])
    band_h = hi_y - lo_y + 1
    opaque = bytearray(w * band_h)
    for px_x, px_y in target["pts"]:
        if lo_y <= px_y <= hi_y:
            opaque[(px_y - lo_y) * w + px_x] = 1

    INF = 10**9
    total = w * band_h
    dist = [INF] * total
    parent = [-1] * total
    dq: deque[int] = deque()
    seeds_y = sorted(range(lo_y, hi_y + 1), key=lambda sy: abs(sy - expected_y))
    for want_cost in (0, 1):
        for sy in seeds_y:
            idx = (sy - lo_y) * w
            if opaque[idx] == want_cost:
                dist[idx] = want_cost
                dq.append(idx)

    best_end = -1
    while dq:
        u = dq.popleft()
        du = dist[u]
        ux = u % w
        if ux == w - 1:
            best_end = u
            break
        uy = u // w
        # Strict 4-connected seam from left to right prevents 8-connected diagonal bridges
        if ux + 1 < w:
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
            v = u - w
            w_cost = opaque[v]
            nc = du + w_cost
            if nc < dist[v]:
                dist[v] = nc
                parent[v] = u
                if w_cost == 0:
                    dq.appendleft(v)
                else:
                    dq.append(v)
        if uy + 1 < band_h:
            v = u + w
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

    sub_comps: list[dict] = []
    cut_pts: list[tuple[int, int]] = []
    if best_end != -1:
        seam_pts: list[tuple[int, int]] = []
        cur = best_end
        while cur != -1:
            seam_pts.append((cur % w, lo_y + (cur // w)))
            cur = parent[cur]
        cut_pts = [p for p in seam_pts if p in target_set]
        cut_set = set(cut_pts)
        remaining_pts = [p for p in target["pts"] if p not in cut_set]
        sub_comps = _extract_components(remaining_pts, w, h)

    large_subs = [sc for sc in sub_comps if sc["cnt"] >= 2500]
    if len(large_subs) >= 2:
        _reattach_cut_pixels(cut_pts, large_subs)
        return sub_comps

    row_counts: dict[int, int] = {}
    for _, px_y in target["pts"]:
        if lo_y <= px_y <= hi_y:
            row_counts[px_y] = row_counts.get(px_y, 0) + 1
    best_y = min(range(lo_y, hi_y + 1), key=lambda y: (row_counts.get(y, 0), abs(y - expected_y)))
    top_pts = [p for p in target["pts"] if p[1] < best_y]
    bot_pts = [p for p in target["pts"] if p[1] >= best_y]
    return _extract_components(top_pts, w, h) + _extract_components(bot_pts, w, h)


def _identify_merged_components(
    large: list[dict], num_frames: int, w: int, h: int, layout: str
) -> list[dict]:
    if len(large) <= 1:
        return list(large)
    min_w = min(c["maxx"] - c["minx"] + 1 for c in large)
    min_h = min(c["maxy"] - c["miny"] + 1 for c in large)
    scored: list[tuple[float, dict]] = []
    for c in large:
        cw = c["maxx"] - c["minx"] + 1
        ch = c["maxy"] - c["miny"] + 1
        ratio = max(cw / max(1.0, min_w), ch / max(1.0, min_h))
        if layout == "2x2":
            ratio = max(ratio, cw / max(1.0, w / 2.0), ch / max(1.0, h / 2.0))
        scored.append((ratio, c))
    oversized = [c for ratio, c in scored if ratio >= 1.32]
    if oversized:
        return oversized
    scored.sort(key=lambda item: item[0], reverse=True)
    need = max(1, min(len(large), num_frames - len(large)))
    return [c for _, c in scored[:need]]


def _save_overlap_preview(
    rgba: Image.Image,
    large: list[dict],
    suspected: list[dict],
    preview_path: Path,
) -> None:
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    bg = Image.new("RGBA", rgba.size, (11, 18, 36, 255))
    bg.paste(rgba, (0, 0), rgba)
    draw = ImageDraw.Draw(bg)
    suspected_ids = {id(c) for c in suspected}
    for c in large:
        is_bad = id(c) in suspected_ids
        color = (255, 34, 68, 255) if is_bad else (56, 189, 248, 200)
        width = 4 if is_bad else 2
        draw.rectangle([c["minx"], c["miny"], c["maxx"], c["maxy"]], outline=color, width=width)
    bg.save(preview_path)


def split_strip_into_poses(
    rgba: Image.Image,
    num_frames: int,
    layout: str = "auto",
    source_label: str = "",
    overlap_preview: Path | None = None,
    strict_no_overlap: bool = False,
) -> list[Image.Image]:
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
                sumy = 0
                while q:
                    cx, cy = q.popleft()
                    cpts.append((cx, cy))
                    sumx += cx
                    sumy += cy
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
                        "cy": sumy / len(cpts),
                    }
                )

    comps.sort(key=lambda c: c["cnt"], reverse=True)
    large = [c for c in comps if c["cnt"] >= 2500]
    small = [c for c in comps if c["cnt"] < 2500]

    # Fallback if strip resolution is very small
    while len(large) < min(num_frames, len(comps)) and small and len(large) == 0:
        large.append(small.pop(0))

    if len(large) < num_frames and large:
        suspected = _identify_merged_components(large, num_frames, w, h, layout)
        bbox_desc = ", ".join(
            f"x=[{c['minx']}..{c['maxx']}] y=[{c['miny']}..{c['maxy']}]"
            for c in suspected
        )
        label = source_label or "<in-memory>"
        print(
            f"[OVERLAP WARNING] {label}: found only {len(large)} separated pose(s) for "
            f"{num_frames} target frame(s); merged bbox={bbox_desc}"
        )
        if overlap_preview is not None:
            _save_overlap_preview(rgba, large, suspected, overlap_preview)
            print(f"[OVERLAP PREVIEW] Saved diagnostic PNG -> {overlap_preview}")
        if strict_no_overlap:
            raise OverlapError(
                f"{label} has overlapping poses ({len(large)} component(s) < {num_frames} frames): {bbox_desc}"
            )

    # Split kissing poses only within the widest/tallest merged component
    while len(large) < num_frames and large:
        if layout == "2x2":
            target = max(
                large,
                key=lambda c: max(
                    (c["maxx"] - c["minx"] + 1) / max(1.0, w / 2.0),
                    (c["maxy"] - c["miny"] + 1) / max(1.0, h / 2.0),
                ),
            )
        else:
            target = max(large, key=lambda c: c["maxx"] - c["minx"])
        large.remove(target)

        tw = max(1, target["maxx"] - target["minx"] + 1)
        th = max(1, target["maxy"] - target["miny"] + 1)
        split_horizontal = (
            layout in ("2x2", "auto")
            and th > tw * 1.15
            and th > h * 0.55
        )

        if split_horizontal:
            span_y = th
            others_h = [c["maxy"] - c["miny"] + 1 for c in large]
            est_single_h = min(others_h) if others_h else span_y / max(2, 2 if layout == "2x2" else num_frames - len(large))
            my = max(2, round(span_y / max(1.0, est_single_h)))
            expected_y = target["miny"] + round(span_y / my)
            search_ry = max(16, round(span_y / (my * 3)))
            lo_y = max(target["miny"] + 8, expected_y - search_ry)
            hi_y = min(target["maxy"] - 8, expected_y + search_ry)
            if lo_y >= hi_y:
                lo_y, hi_y = target["miny"] + span_y // 3, target["miny"] + (2 * span_y) // 3
            sub_comps = _split_component_horizontal_bfs(target, w, h, expected_y, lo_y, hi_y)
        else:
            span = tw
            others = [c["maxx"] - c["minx"] + 1 for c in large]
            est_single = min(others) if others else span / max(2, num_frames - len(large))
            m = max(2, round(span / max(1.0, est_single)))
            expected = target["minx"] + round(span / m)
            search_r = max(16, round(span / (m * 3)))
            lo = max(target["minx"] + 8, expected - search_r)
            hi = min(target["maxx"] - 8, expected + search_r)
            if lo >= hi:
                lo, hi = target["minx"] + span // 3, target["minx"] + (2 * span) // 3
            sub_comps = _split_component_vertical_bfs(target, w, h, expected, lo, hi)

        sub_comps.sort(key=lambda c: c["cnt"], reverse=True)
        for sc in sub_comps:
            if sc["cnt"] >= 2500:
                large.append(sc)
            else:
                small.append(sc)

    # Sort final main poses left-to-right (1xN) or TL, TR, BL, BR (2x2); limit to num_frames if extra large island existed
    if len(large) > num_frames:
        large.sort(key=lambda c: c["cnt"], reverse=True)
        small.extend(large[num_frames:])
        large = large[:num_frames]

    use_2x2 = (
        (layout == "2x2" and len(large) == 4)
        or (
            layout == "auto"
            and len(large) == 4
            and (max(c["cy"] for c in large) - min(c["cy"] for c in large)) > h * 0.25
        )
    )
    if use_2x2:
        large.sort(key=lambda c: c["cy"])
        top_row = sorted(large[:2], key=lambda c: c["cx"])
        bot_row = sorted(large[2:], key=lambda c: c["cx"])
        large = top_row + bot_row
    else:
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
    strip_paths: Path | list[Path],
    atlas_dir: Path,
    state_name: str,
    num_frames: int,
    target_height: int = 206,
    feet_y: int = 232,
    key_color: str = "green",
    atlas_filename: str = "sprite-sheet-alpha.png",
    layout: str = "auto",
    strict_no_overlap: bool = False,
    overlap_preview: Path | None = None,
) -> None:
    paths = [strip_paths] if isinstance(strip_paths, Path) else list(strip_paths)
    if not paths:
        raise ValueError("At least one strip path must be provided.")
    if len(paths) > 1 and num_frames % len(paths) != 0:
        raise ValueError(
            f"--frames ({num_frames}) must be evenly divisible by number of --strips ({len(paths)})."
        )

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

    per_strip = num_frames // len(paths)
    poses: list[Image.Image] = []
    for idx, sp in enumerate(paths):
        raw_strip = Image.open(sp)
        keyed = chroma_key_magenta(raw_strip) if key_color == "magenta" else chroma_key_green(raw_strip)
        part_preview = overlap_preview
        if overlap_preview is not None and len(paths) > 1:
            part_preview = overlap_preview.with_name(
                f"{overlap_preview.stem}_part{idx + 1}{overlap_preview.suffix}"
            )
        poses.extend(
            split_strip_into_poses(
                keyed,
                per_strip,
                layout=layout,
                source_label=str(sp),
                overlap_preview=part_preview,
                strict_no_overlap=strict_no_overlap,
            )
        )

    # P2 Torso-locked height normalization: exclude thin overhead raised weapon tips when measuring character height
    def estimate_pose_body_height(pose_img: Image.Image) -> int:
        pw, ph = pose_img.size
        if pw <= 1 or ph <= 1:
            return ph
        ppx = pose_img.load()
        assert ppx is not None
        row_counts = [sum(1 for x in range(pw) if ppx[x, y][3] > 24) for y in range(ph)]
        non_zero = sorted(c for c in row_counts if c > 0)
        if not non_zero:
            return ph
        p65 = non_zero[min(len(non_zero) - 1, int(len(non_zero) * 0.65))]
        head_thresh = max(18, int(p65 * 0.34))
        for y in range(ph):
            win = row_counts[y : min(ph, y + 4)]
            if win and (sum(win) / len(win)) >= head_thresh:
                return max(1, ph - y)
        return ph

    body_heights = sorted(estimate_pose_body_height(p) for p in poses)
    median_body_h = body_heights[len(body_heights) // 2]
    target_body_h = round(target_height * 0.91)
    base_scale = target_body_h / max(1, median_body_h)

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
    parser.add_argument("--strip", type=Path, help="Single input sprite sheet path")
    parser.add_argument(
        "--strips",
        nargs="+",
        type=Path,
        help="Multiple strip paths concatenated in order (e.g. two 1x2 strips -> 4 frames)",
    )
    parser.add_argument("--atlas-dir", required=True, type=Path)
    parser.add_argument("--state", required=True)
    parser.add_argument("--frames", type=int, default=4)
    parser.add_argument("--target-height", type=int, default=206)
    parser.add_argument("--key", choices=["green", "magenta"], default="green")
    parser.add_argument("--atlas-file", default="sprite-sheet-alpha.png")
    parser.add_argument("--layout", choices=["auto", "1xN", "2x2"], default="auto")
    parser.add_argument(
        "--strict-no-overlap",
        action="store_true",
        help="Abort with exit code 2 if poses touch/merge instead of force-splitting seams.",
    )
    parser.add_argument(
        "--overlap-preview",
        type=Path,
        default=None,
        help="Optional output PNG highlighting merged/overlapping components in red boxes.",
    )
    args = parser.parse_args()

    if args.strips:
        strip_paths: list[Path] = list(args.strips)
    elif args.strip:
        strip_paths = [args.strip]
    else:
        parser.error("Either --strip or --strips must be specified.")

    try:
        splice_strip(
            strip_paths,
            args.atlas_dir,
            args.state,
            args.frames,
            args.target_height,
            key_color=args.key,
            atlas_filename=args.atlas_file,
            layout=args.layout,
            strict_no_overlap=args.strict_no_overlap,
            overlap_preview=args.overlap_preview,
        )
    except OverlapError as exc:
        print(f"ERROR: {exc}")
        raise SystemExit(2)


if __name__ == "__main__":
    main()
