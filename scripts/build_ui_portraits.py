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

    # Sample exterior corners to see if image has solid white/light-gray backdrop
    corners = [pix[0, 0], pix[w - 1, 0], pix[0, h - 1], pix[w - 1, h - 1]]
    opaque_corners = [c for c in corners if c[3] > 20]
    if not opaque_corners:
        return rgba

    avg_r = sum(c[0] for c in opaque_corners) // len(opaque_corners)
    avg_g = sum(c[1] for c in opaque_corners) // len(opaque_corners)
    avg_b = sum(c[2] for c in opaque_corners) // len(opaque_corners)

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

    # Clear enclosed flat pure-white background holes (e.g. inside halo ribbons / hair loops)
    # without harming shaded white garments or white hair highlights.
    hole_vis = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if hole_vis[idx]:
                continue
            r, g, b, a = pix[x, y]
            if a > 20 and r >= 249 and g >= 249 and b >= 249 and (max(r, g, b) - min(r, g, b)) <= 5:
                comp: list[tuple[int, int]] = []
                hq: deque[tuple[int, int]] = deque([(x, y)])
                hole_vis[idx] = 1
                pure_cnt = 0
                while hq:
                    cx, cy = hq.popleft()
                    comp.append((cx, cy))
                    cr, cg, cb, _ = pix[cx, cy]
                    if cr >= 253 and cg >= 253 and cb >= 253:
                        pure_cnt += 1
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            nidx = ny * w + nx
                            if not hole_vis[nidx]:
                                nr, ng, nb, na = pix[nx, ny]
                                if na > 20 and nr >= 249 and ng >= 249 and nb >= 249 and (max(nr, ng, nb) - min(nr, ng, nb)) <= 5:
                                    hole_vis[nidx] = 1
                                    hq.append((nx, ny))
                if len(comp) >= 140 and (pure_cnt / len(comp)) >= 0.75:
                    for hx, hy in comp:
                        pix[hx, hy] = (0, 0, 0, 0)

    # 1-pass subtle anti-halo defringe on edge pixels touching cleared exterior or holes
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
                if diff < 56:
                    scale = max(0.0, (diff - 18) / 38.0)
                    pix[x, y] = (r, g, b, int(a * scale))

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


def make_bust(clean: Image.Image, size: int = 256) -> Image.Image:
    x0, y0, x1, y1 = alpha_bbox(clean)
    bw = x1 - x0
    bh = y1 - y0
    cut_y1 = min(y1, y0 + max(int(bh * 0.56), int(bw * 0.62)))
    upper_raw = clean.crop((x0, y0, x1, cut_y1))
    ux0, uy0, ux1, uy1 = alpha_bbox(upper_raw)
    tight = upper_raw.crop((ux0, uy0, ux1, uy1))
    tw, th = tight.size
    max_w = size - 16
    max_h = size - 16
    scale = min(max_w / tw, max_h / th)
    nw = max(1, int(round(tw * scale)))
    nh = max(1, int(round(th * scale)))
    resized = tight.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = (size - nw) // 2
    py = (size - nh) // 2
    canvas.paste(resized, (px, max(4, py)), resized)
    return canvas


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for char_id, src_path, need_stand in SOURCES:
        if not src_path.exists():
            raise FileNotFoundError(f"Missing source art: {src_path}")
        raw = Image.open(src_path)
        clean = remove_exterior_background(raw)
        bust = make_bust(clean, 256)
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
