"""Build clean transparent bust portraits and full stands for UI scenes using Pillow."""

from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets" / "ui" / "portraits"

SOURCES = [
    ("qingxiao", ROOT / "input" / "characters" / "qingxiao" / "base-source.png", True),
    ("huohua", ROOT / "input" / "characters" / "huohua" / "base-source.png", True),
    ("chisa", ROOT / "input" / "characters" / "chisa" / "base-source.png", False),
    ("silverwolf_999", ROOT / "input" / "characters" / "silverwolf_999" / "base-source.png", False),
]


def remove_exterior_background(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    pix = rgba.load()
    assert pix is not None

    # Sample exterior corners to detect backdrop color (magenta / green / legacy white)
    corners = [pix[0, 0], pix[w - 1, 0], pix[0, h - 1], pix[w - 1, h - 1]]
    opaque_corners = [c for c in corners if c[3] > 20]
    if not opaque_corners:
        return rgba

    avg_r = sum(c[0] for c in opaque_corners) // len(opaque_corners)
    avg_g = sum(c[1] for c in opaque_corners) // len(opaque_corners)
    avg_b = sum(c[2] for c in opaque_corners) // len(opaque_corners)

    is_magenta_key = avg_r > 180 and avg_b > 180 and avg_g < 100
    is_green_key = avg_g > 180 and avg_r < 110 and avg_b < 110

    if is_magenta_key:
        def is_magenta_bg(r: int, g: int, b: int, a: int) -> bool:
            if a == 0:
                return True
            return r > 165 and b > 165 and g < 135 and (min(r, b) - g) > 45

        for y in range(h):
            for x in range(w):
                r, g, b, a = pix[x, y]
                if is_magenta_bg(r, g, b, a):
                    pix[x, y] = (0, 0, 0, 0)

        # 2-pass magenta edge despill & feather
        for _ in range(2):
            updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
            for y in range(1, h - 1):
                for x in range(1, w - 1):
                    r, g, b, a = pix[x, y]
                    if a == 0:
                        continue
                    touches_bg = (
                        pix[x - 1, y][3] == 0
                        or pix[x + 1, y][3] == 0
                        or pix[x, y - 1][3] == 0
                        or pix[x, y + 1][3] == 0
                    )
                    if not touches_bg:
                        continue
                    excess = min(r, b) - g
                    if excess > 14:
                        nr = min(r, g + 10)
                        nb = min(b, g + 10)
                        scale = max(0.2, 1.0 - max(0, excess - 16) / 68.0)
                        updates.append((x, y, (nr, g, nb, int(a * scale))))
            for x, y, col in updates:
                pix[x, y] = col
        return rgba

    if is_green_key:
        def is_green_bg(r: int, g: int, b: int, a: int) -> bool:
            if a == 0:
                return True
            return g > 160 and r < 135 and b < 135 and (g - max(r, b)) > 45

        for y in range(h):
            for x in range(w):
                r, g, b, a = pix[x, y]
                if is_green_bg(r, g, b, a):
                    pix[x, y] = (0, 0, 0, 0)

        # 2-pass green edge despill & feather
        for _ in range(2):
            updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
            for y in range(1, h - 1):
                for x in range(1, w - 1):
                    r, g, b, a = pix[x, y]
                    if a == 0:
                        continue
                    touches_bg = (
                        pix[x - 1, y][3] == 0
                        or pix[x + 1, y][3] == 0
                        or pix[x, y - 1][3] == 0
                        or pix[x, y + 1][3] == 0
                    )
                    if not touches_bg:
                        continue
                    excess = g - max(r, b)
                    if excess > 14:
                        ng = min(g, max(r, b) + 10)
                        scale = max(0.2, 1.0 - max(0, excess - 16) / 68.0)
                        updates.append((x, y, (r, ng, b, int(a * scale))))
            for x, y, col in updates:
                pix[x, y] = col
        return rgba

    # Legacy white / light-gray backdrop path
    def is_bg_color(r: int, g: int, b: int, a: int) -> bool:
        if a == 0:
            return True
        return abs(r - avg_r) <= 32 and abs(g - avg_g) <= 32 and abs(b - avg_b) <= 32

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = pix[x, y]
            if is_bg_color(r, g, b, a):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(1, h - 1):
        for x in (0, w - 1):
            r, g, b, a = pix[x, y]
            if is_bg_color(r, g, b, a):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        pix[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, a = pix[nx, ny]
                    if is_bg_color(r, g, b, a):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Clear enclosed flat pure-white background holes down to >=18px (hair gaps, ribbons, sleeves)
    # while protecting painted white clothes, dragon horns, shoes, and eye catchlights.
    hole_vis = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if hole_vis[idx]:
                continue
            r, g, b, a = pix[x, y]
            if a > 20 and r >= 247 and g >= 247 and b >= 247 and (max(r, g, b) - min(r, g, b)) <= 6:
                comp: list[tuple[int, int]] = []
                hq: deque[tuple[int, int]] = deque([(x, y)])
                hole_vis[idx] = 1
                p251_cnt = 0
                p253_cnt = 0
                while hq:
                    cx, cy = hq.popleft()
                    comp.append((cx, cy))
                    cr, cg, cb, _ = pix[cx, cy]
                    cmin = min(cr, cg, cb)
                    if cmin >= 251:
                        p251_cnt += 1
                    if cmin >= 253:
                        p253_cnt += 1
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            nidx = ny * w + nx
                            if not hole_vis[nidx]:
                                nr, ng, nb, na = pix[nx, ny]
                                if na > 20 and nr >= 247 and ng >= 247 and nb >= 247 and (max(nr, ng, nb) - min(nr, ng, nb)) <= 6:
                                    hole_vis[nidx] = 1
                                    hq.append((nx, ny))
                n_comp = len(comp)
                if n_comp < 18:
                    continue
                p251 = p251_cnt / n_comp
                p253 = p253_cnt / n_comp
                is_ultra_pure_hole = n_comp >= 120 and (p253 >= 0.72 or p251 >= 0.90)
                is_hair_gap_hole = False
                if not is_ultra_pure_hole and p251 >= 0.71 and p253 >= 0.38:
                    comp_set = set(comp)
                    ring_total = 0
                    ring_dark = 0
                    for cx, cy in comp:
                        for oy in range(-4, 5):
                            ny = cy + oy
                            if not (0 <= ny < h):
                                continue
                            for ox in range(-4, 5):
                                if ox == 0 and oy == 0:
                                    continue
                                nx = cx + ox
                                if 0 <= nx < w and (nx, ny) not in comp_set:
                                    rr, rg, rb, ra = pix[nx, ny]
                                    if ra > 20:
                                        ring_total += 1
                                        if (rr + rg + rb) < 495:  # luma < 165
                                            ring_dark += 1
                    if ring_total > 0 and (ring_dark / ring_total) >= 0.32:
                        is_hair_gap_hole = True
                if is_ultra_pure_hole or is_hair_gap_hole:
                    for hx, hy in comp:
                        pix[hx, hy] = (0, 0, 0, 0)

    # 2-pass anti-halo defringe + subtle RGB color decontamination on edge pixels
    pass1_updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = pix[x, y]
            if a == 0:
                continue
            touches_bg = (
                pix[x - 1, y][3] == 0
                or pix[x + 1, y][3] == 0
                or pix[x, y - 1][3] == 0
                or pix[x, y + 1][3] == 0
            )
            if touches_bg:
                diff = max(abs(r - avg_r), abs(g - avg_g), abs(b - avg_b))
                if diff < 60:
                    scale = max(0.0, (diff - 20) / 40.0)
                    new_a = int(a * scale)
                    nr, ng, nb = r, g, b
                    if 0 < new_a < 235:
                        nb_r = 0
                        nb_g = 0
                        nb_b = 0
                        nb_cnt = 0
                        for oy in (-1, 0, 1):
                            for ox in (-1, 0, 1):
                                if ox == 0 and oy == 0:
                                    continue
                                cr, cg, cb, ca = pix[x + ox, y + oy]
                                if ca > 180 and max(abs(cr - avg_r), abs(cg - avg_g), abs(cb - avg_b)) >= 55:
                                    nb_r += cr
                                    nb_g += cg
                                    nb_b += cb
                                    nb_cnt += 1
                        if nb_cnt > 0:
                            mr = nb_r // nb_cnt
                            mg = nb_g // nb_cnt
                            mb = nb_b // nb_cnt
                            nr = int(r * 0.45 + mr * 0.55)
                            ng = int(g * 0.45 + mg * 0.55)
                            nb = int(b * 0.45 + mb * 0.55)
                    pass1_updates.append((x, y, (nr, ng, nb, new_a)))
    for x, y, col in pass1_updates:
        pix[x, y] = col

    # Pass 2: attenuate residual pale rim pixels touching semi-transparent holes/edges
    pass2_updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = pix[x, y]
            if a == 0:
                continue
            touches_soft_bg = (
                pix[x - 1, y][3] < 64
                or pix[x + 1, y][3] < 64
                or pix[x, y - 1][3] < 64
                or pix[x, y + 1][3] < 64
            )
            if touches_soft_bg:
                diff = max(abs(r - avg_r), abs(g - avg_g), abs(b - avg_b))
                if diff < 38:
                    pass2_updates.append((x, y, (r, g, b, int(a * 0.55))))
    for x, y, col in pass2_updates:
        pix[x, y] = col

    return rgba


def alpha_bbox(img: Image.Image, thresh: int = 16) -> tuple[int, int, int, int]:
    alpha = img.getchannel("A")
    mask = alpha.point(lambda p: 255 if p >= thresh else 0)
    bbox = mask.getbbox()
    return bbox if bbox else (0, 0, img.width, img.height)


def make_stand(clean: Image.Image, size: int = 384) -> Image.Image:
    bbox = alpha_bbox(clean)
    cropped = clean.crop(bbox)
    cw, ch = cropped.size
    max_dim = size - 24
    scale = min(max_dim / cw, max_dim / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = (size - nw) // 2
    py = size - 14 - nh
    canvas.paste(resized, (px, max(8, py)), resized)
    return canvas


def make_bust(clean: Image.Image, size: int = 512) -> Image.Image:
    x0, y0, x1, y1 = alpha_bbox(clean)
    bh = y1 - y0
    # Focus tightly on head + shoulders (upper 50% height) centered on facial skin median X,
    # preventing wide outstretched weapons/ribbons from shrinking the face!
    head_y1 = min(y1, y0 + int(bh * 0.40))
    pix = clean.load()
    skin_xs: list[int] = []
    for yy in range(y0, head_y1):
        for xx in range(x0, x1):
            r, g, b, a = pix[xx, yy]
            if a > 120 and r > 185 and g > 145 and (r - b) >= 12 and (r - g) >= 8:
                skin_xs.append(xx)
    if len(skin_xs) > 50:
        skin_xs.sort()
        face_cx = skin_xs[len(skin_xs) // 2]
    else:
        face_cx = (x0 + x1) // 2

    crop_side = int(bh * 0.50)
    cy_top = max(0, y0 - int(bh * 0.025))
    cy_bot = min(clean.height, cy_top + crop_side)
    cx_left = max(0, face_cx - crop_side // 2)
    cx_right = min(clean.width, cx_left + crop_side)
    if cx_right - cx_left < crop_side:
        cx_left = max(0, cx_right - crop_side)

    close_crop = clean.crop((cx_left, cy_top, cx_right, cy_bot))
    return close_crop.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for char_id, src_path, need_stand in SOURCES:
        if not src_path.exists():
            raise FileNotFoundError(f"Missing source art: {src_path}")
        raw = Image.open(src_path)
        clean = remove_exterior_background(raw)
        bust = make_bust(clean, 512)
        bust_path = OUT_DIR / f"{char_id}_bust.png"
        bust.save(bust_path, "PNG")
        print(f"Saved {bust_path} ({bust.size})")
        if need_stand:
            stand = make_stand(clean, 384)
            stand_path = OUT_DIR / f"{char_id}_stand.png"
            stand.save(stand_path, "PNG")
            print(f"Saved {stand_path} ({stand.size})")


if __name__ == "__main__":
    main()
