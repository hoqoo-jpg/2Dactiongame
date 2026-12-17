import Phaser from 'phaser';

type MattingMode = 'solid_prop' | 'luminous_fx';

interface VfxNormalizeRule {
  key: string;
  mode: MattingMode;
  borderFeatherPx?: number;
}

const HUOHUA_VFX_RULES: readonly VfxNormalizeRule[] = [
  { key: 'vfx_huohua_gift_box', mode: 'solid_prop' },
  { key: 'vfx_huohua_poker_card', mode: 'solid_prop' },
  { key: 'vfx_huohua_projectile', mode: 'solid_prop' },
  { key: 'vfx_huohua_clap_wave', mode: 'luminous_fx' },
  { key: 'vfx_huohua_firework_blast', mode: 'luminous_fx' },
  { key: 'vfx_huohua_giant_firework', mode: 'luminous_fx', borderFeatherPx: 18 },
  { key: 'vfx_huohua_slash', mode: 'luminous_fx' },
  { key: 'vfx_huohua_stream_ring', mode: 'luminous_fx', borderFeatherPx: 10 },
];

const processedKeys = new Set<string>();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hasOpaqueBlackCorners(data: Uint8ClampedArray, w: number, h: number): boolean {
  const coords = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let opaqueDarkCount = 0;
  for (const [x, y] of coords) {
    const idx = (y * w + x) * 4;
    const maxRgb = Math.max(data[idx], data[idx + 1], data[idx + 2]);
    const a = data[idx + 3];
    if (a >= 250 && maxRgb <= 24) {
      opaqueDarkCount += 1;
    }
  }
  return opaqueDarkCount >= 3;
}

function matteSolidProp(data: Uint8ClampedArray, w: number, h: number): void {
  const total = w * h;
  const exterior = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const BG_HARD_MAX = 10;

  const tryPush = (x: number, y: number) => {
    const p = y * w + x;
    if (exterior[p]) return;
    const idx = p * 4;
    const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
    if (maxC <= BG_HARD_MAX) {
      exterior[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) tryPush(x - 1, y);
    if (x < w - 1) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y < h - 1) tryPush(x, y + 1);
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const idx = p * 4;
      if (exterior[p]) {
        const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
        if (maxC <= 12) {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        } else {
          const a = smoothstep(12, BG_HARD_MAX + 6, maxC) * 0.65;
          const invA = a > 0.02 ? 1 / a : 0;
          data[idx] = Math.min(255, Math.round(data[idx] * invA));
          data[idx + 1] = Math.min(255, Math.round(data[idx + 1] * invA));
          data[idx + 2] = Math.min(255, Math.round(data[idx + 2] * invA));
          data[idx + 3] = Math.round(a * 255);
        }
        continue;
      }

      let touchesExterior = false;
      for (let dy = -1; dy <= 1 && !touchesExterior; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx >= 0 && nx < w && exterior[ny * w + nx]) {
            touchesExterior = true;
            break;
          }
        }
      }

      if (touchesExterior) {
        const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
        if (maxC < 96) {
          const a = Math.max(0.25, smoothstep(16, 96, maxC));
          const boost = Math.min(1.85, 1 / a);
          data[idx] = Math.min(255, Math.round(data[idx] * boost));
          data[idx + 1] = Math.min(255, Math.round(data[idx + 1] * boost));
          data[idx + 2] = Math.min(255, Math.round(data[idx + 2] * boost));
          data[idx + 3] = Math.round(a * 255);
        }
      }
    }
  }
}

function matteLuminousFx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  borderFeatherPx = 0
): void {
  for (let y = 0; y < h; y++) {
    let featherY = 1;
    if (borderFeatherPx > 0) {
      const distY = Math.min(y, h - 1 - y);
      if (distY < borderFeatherPx) {
        featherY = smoothstep(0, borderFeatherPx, distY);
      }
    }
    for (let x = 0; x < w; x++) {
      let feather = featherY;
      if (borderFeatherPx > 0) {
        const distX = Math.min(x, w - 1 - x);
        if (distX < borderFeatherPx) {
          feather *= smoothstep(0, borderFeatherPx, distX);
        }
      }

      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);

      if (maxC <= 10 || feather <= 0.001) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }

      const minC = Math.min(r, g, b);
      const eff = maxC + (maxC - minC) * 0.45;
      const rawAlpha = smoothstep(10, 58, eff) * feather;
      const unpremult = rawAlpha < 0.95 ? Math.min(2.2, 1 / Math.max(0.22, rawAlpha)) : 1;
      data[idx] = Math.min(255, Math.round(r * unpremult));
      data[idx + 1] = Math.min(255, Math.round(g * unpremult));
      data[idx + 2] = Math.min(255, Math.round(b * unpremult));
      data[idx + 3] = Math.round(rawAlpha * 255);
    }
  }
}

export function normalizeLoadedVfxTextures(scene: Phaser.Scene): void {
  const texMgr = scene.textures;

  for (const rule of HUOHUA_VFX_RULES) {
    if (processedKeys.has(rule.key) || !texMgr.exists(rule.key)) continue;

    const tex = texMgr.get(rule.key);
    const srcImg = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | null;
    if (!srcImg || !srcImg.width || !srcImg.height) continue;

    const w = srcImg.width;
    const h = srcImg.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;

    ctx.drawImage(srcImg, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);

    if (!hasOpaqueBlackCorners(imgData.data, w, h)) {
      processedKeys.add(rule.key);
      continue;
    }

    if (rule.mode === 'solid_prop') {
      matteSolidProp(imgData.data, w, h);
    } else {
      matteLuminousFx(imgData.data, w, h, rule.borderFeatherPx ?? 0);
    }
    ctx.putImageData(imgData, 0, 0);

    const savedFrames: Array<{ name: string; x: number; y: number; w: number; h: number }> = [];
    for (const frameName of tex.getFrameNames()) {
      const f = tex.get(frameName);
      if (f && frameName !== '__BASE') {
        savedFrames.push({ name: frameName, x: f.cutX, y: f.cutY, w: f.cutWidth, h: f.cutHeight });
      }
    }

    texMgr.remove(rule.key);
    const newTex = texMgr.addCanvas(rule.key, canvas);
    if (newTex && savedFrames.length > 0) {
      for (const sf of savedFrames) {
        newTex.add(sf.name, 0, sf.x, sf.y, sf.w, sf.h);
      }
    }

    processedKeys.add(rule.key);
  }
}
