import Phaser from 'phaser';
import { FONT_DISPLAY, FONT_UI } from './fonts';

export const FUSION_COLORS = {
  bgDeep: 0x070b17,
  panelFill: 0x0d1426,
  panelAlt: 0x111a31,
  gold: 0xe8c77b,
  goldBright: 0xfef08a,
  cyan: 0x38f2d1,
  sky: 0x38bdf8,
  rose: 0xfb7185,
  violet: 0xc084fc,
  crimson: 0x7f1d1d,
  jade: 0x2dd4bf,
  slateStroke: 0x334155,
  textWhite: '#f8fafc',
  textGold: '#fef08a',
  textCyan: '#67e8f9',
  textMuted: '#94a3b8',
} as const;

export type FusionButtonVariant =
  | 'default'
  | 'crimson_gold'
  | 'gilded_gold'
  | 'steel_cyan'
  | 'ivory_outline';

export interface FusionButtonOptions {
  variant?: FusionButtonVariant;
  subLabel?: string;
  fillColor?: number;
  fillAlpha?: number;
  strokeColor?: number;
  strokeAlpha?: number;
  chamfer?: number;
  fontSize?: string;
  titleFont?: string;
  textColor?: string;
  subColor?: string;
  onClick?: () => void;
}

export interface FusionButtonHandle {
  container: Phaser.GameObjects.Container;
  setLabel: (text: string, subText?: string) => void;
  setAccent: (strokeColor: number, fillColor?: number) => void;
}

export interface OrnatePanelOptions {
  cut?: number;
  fillColor?: number;
  fillAlpha?: number;
  borderColor?: number;
  borderAlpha?: number;
  innerColor?: number;
  innerAlpha?: number;
  lineWidth?: number;
  topAccentBar?: boolean;
}

const VARIANT_PRESETS: Record<
  Exclude<FusionButtonVariant, 'default'>,
  {
    fillColor: number;
    fillAlpha: number;
    strokeColor: number;
    innerColor: number;
    textColor: string;
    subColor: string;
  }
> = {
  crimson_gold: {
    fillColor: 0x561326,
    fillAlpha: 0.96,
    strokeColor: 0xe8c77b,
    innerColor: 0xfef08a,
    textColor: '#fef3c7',
    subColor: '#fde68a',
  },
  gilded_gold: {
    fillColor: 0x2a2011,
    fillAlpha: 0.96,
    strokeColor: 0xfacc15,
    innerColor: 0xfef08a,
    textColor: '#fef08a',
    subColor: '#fde68a',
  },
  steel_cyan: {
    fillColor: 0x102033,
    fillAlpha: 0.94,
    strokeColor: 0x38f2d1,
    innerColor: 0x67e8f9,
    textColor: '#67e8f9',
    subColor: '#bae6fd',
  },
  ivory_outline: {
    fillColor: 0x0f172a,
    fillAlpha: 0.9,
    strokeColor: 0xcbd5e1,
    innerColor: 0x94a3b8,
    textColor: '#f8fafc',
    subColor: '#cbd5e1',
  },
};

export function drawChamferedRect(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  cut: number,
  fillColor?: number,
  fillAlpha = 0.9,
  strokeColor?: number,
  strokeAlpha = 0.95,
  lineWidth = 2
): void {
  const hw = w / 2;
  const hh = h / 2;
  const c = Math.min(cut, hw * 0.45, hh * 0.45);

  const pts = [
    new Phaser.Geom.Point(cx - hw + c, cy - hh),
    new Phaser.Geom.Point(cx + hw - c, cy - hh),
    new Phaser.Geom.Point(cx + hw, cy - hh + c),
    new Phaser.Geom.Point(cx + hw, cy + hh - c),
    new Phaser.Geom.Point(cx + hw - c, cy + hh),
    new Phaser.Geom.Point(cx - hw + c, cy + hh),
    new Phaser.Geom.Point(cx - hw, cy + hh - c),
    new Phaser.Geom.Point(cx - hw, cy - hh + c),
  ];

  if (fillColor !== undefined) {
    gfx.fillStyle(fillColor, fillAlpha);
    gfx.fillPoints(pts, true);
  }
  if (strokeColor !== undefined) {
    gfx.lineStyle(lineWidth, strokeColor, strokeAlpha);
    gfx.strokePoints(pts, true, true);
  }
}

export function drawOrnateFusionPanel(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts: OrnatePanelOptions = {}
): void {
  const cut = opts.cut ?? 16;
  const fillColor = opts.fillColor ?? FUSION_COLORS.panelFill;
  const fillAlpha = opts.fillAlpha ?? 0.92;
  const borderColor = opts.borderColor ?? FUSION_COLORS.gold;
  const borderAlpha = opts.borderAlpha ?? 0.88;
  const innerColor = opts.innerColor ?? FUSION_COLORS.cyan;
  const innerAlpha = opts.innerAlpha ?? 0.32;
  const lineWidth = opts.lineWidth ?? 2;

  drawChamferedRect(gfx, cx, cy, w, h, cut, fillColor, fillAlpha, borderColor, borderAlpha, lineWidth);
  drawChamferedRect(
    gfx,
    cx,
    cy,
    w - 10,
    h - 10,
    Math.max(4, cut - 4),
    undefined,
    0,
    innerColor,
    innerAlpha,
    1.1
  );

  // Top translucent highlight sheen
  const sheenCut = Math.max(4, cut - 3);
  gfx.fillStyle(0xffffff, 0.03);
  gfx.fillRect(cx - w / 2 + sheenCut, cy - h / 2 + 2, w - sheenCut * 2, Math.min(28, h * 0.14));

  // Corner celestial diamond rivets
  const insetX = w / 2 - cut * 0.45;
  const insetY = h / 2 - cut * 0.45;
  const corners = [
    { x: cx - insetX, y: cy - insetY },
    { x: cx + insetX, y: cy - insetY },
    { x: cx - insetX, y: cy + insetY },
    { x: cx + insetX, y: cy + insetY },
  ];
  for (const pt of corners) {
    gfx.fillStyle(borderColor, 0.9);
    gfx.fillPoints(
      [
        new Phaser.Geom.Point(pt.x, pt.y - 4),
        new Phaser.Geom.Point(pt.x + 4, pt.y),
        new Phaser.Geom.Point(pt.x, pt.y + 4),
        new Phaser.Geom.Point(pt.x - 4, pt.y),
      ],
      true
    );
  }

  if (opts.topAccentBar) {
    gfx.lineStyle(1.4, borderColor, 0.55);
    gfx.lineBetween(cx - w * 0.36, cy - h / 2 + 10, cx + w * 0.36, cy - h / 2 + 10);
  }
}

export function drawResonancePedestal(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  rx: number,
  accentColor: number
): void {
  const ry = rx * 0.25;
  gfx.fillStyle(0x030816, 0.58);
  gfx.fillEllipse(cx, cy + 4, rx * 2.15, ry * 2.3);

  gfx.fillStyle(accentColor, 0.14);
  gfx.fillEllipse(cx, cy, rx * 1.9, ry * 1.9);

  gfx.lineStyle(2.4, accentColor, 0.86);
  gfx.strokeEllipse(cx, cy, rx * 1.95, ry * 1.95);

  gfx.lineStyle(1.4, FUSION_COLORS.goldBright, 0.68);
  gfx.strokeEllipse(cx, cy, rx * 1.38, ry * 1.38);

  gfx.lineStyle(1.1, accentColor, 0.45);
  gfx.strokeEllipse(cx, cy - 2, rx * 0.78, ry * 0.78);

  // Four cardinal resonance ticks
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i;
    const x1 = cx + Math.cos(a) * rx * 0.72;
    const y1 = cy + Math.sin(a) * ry * 0.72;
    const x2 = cx + Math.cos(a) * rx * 1.05;
    const y2 = cy + Math.sin(a) * ry * 1.05;
    gfx.lineStyle(1.6, FUSION_COLORS.gold, 0.72);
    gfx.lineBetween(x1, y1, x2, y2);
  }
}

export function drawHologramLockedSilhouette(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  accentColor: number
): void {
  // Subtle scanlines
  gfx.fillStyle(accentColor, 0.06);
  for (let sy = cy - h * 0.44; sy < cy + h * 0.44; sy += 7) {
    gfx.fillRect(cx - w * 0.4, sy, w * 0.8, 2);
  }

  // Geometric figure wireframe
  gfx.lineStyle(1.5, accentColor, 0.34);
  gfx.strokeCircle(cx, cy - h * 0.19, w * 0.14);
  gfx.strokePoints(
    [
      new Phaser.Geom.Point(cx - w * 0.22, cy + h * 0.24),
      new Phaser.Geom.Point(cx - w * 0.14, cy - h * 0.02),
      new Phaser.Geom.Point(cx + w * 0.14, cy - h * 0.02),
      new Phaser.Geom.Point(cx + w * 0.22, cy + h * 0.24),
    ],
    false
  );

  // Central diamond lock crystal
  gfx.fillStyle(0x0b1426, 0.85);
  gfx.lineStyle(1.6, FUSION_COLORS.gold, 0.55);
  const lockPts = [
    new Phaser.Geom.Point(cx, cy - 12),
    new Phaser.Geom.Point(cx + 10, cy),
    new Phaser.Geom.Point(cx, cy + 12),
    new Phaser.Geom.Point(cx - 10, cy),
  ];
  gfx.fillPoints(lockPts, true);
  gfx.strokePoints(lockPts, true, true);
}

export function createFusionButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts: FusionButtonOptions = {}
): FusionButtonHandle {
  const container = scene.add.container(x, y);
  const preset =
    opts.variant && opts.variant !== 'default' ? VARIANT_PRESETS[opts.variant] : null;

  let fillColor = opts.fillColor ?? preset?.fillColor ?? FUSION_COLORS.panelAlt;
  const fillAlpha = opts.fillAlpha ?? preset?.fillAlpha ?? 0.94;
  let strokeColor = opts.strokeColor ?? preset?.strokeColor ?? FUSION_COLORS.gold;
  const innerColor = preset?.innerColor ?? FUSION_COLORS.cyan;
  const strokeAlpha = opts.strokeAlpha ?? 0.94;
  const chamfer = opts.chamfer ?? 12;

  const gfx = scene.add.graphics();
  const redraw = (hover: boolean) => {
    gfx.clear();
    const activeFill = hover ? Phaser.Display.Color.ValueToColor(fillColor).lighten(14).color : fillColor;
    drawChamferedRect(
      gfx,
      0,
      0,
      w,
      h,
      chamfer,
      activeFill,
      hover ? Math.min(1, fillAlpha + 0.05) : fillAlpha,
      strokeColor,
      hover ? 1 : strokeAlpha,
      hover ? 2.4 : 2
    );
    drawChamferedRect(
      gfx,
      0,
      0,
      w - 7,
      h - 7,
      Math.max(3, chamfer - 3),
      undefined,
      0,
      innerColor,
      hover ? 0.55 : 0.25,
      1
    );
    // Crisp top bevel sheen
    const cut = Math.max(4, chamfer - 2);
    gfx.fillStyle(0xffffff, hover ? 0.09 : 0.045);
    gfx.fillRect(-w / 2 + cut, -h / 2 + 3, w - cut * 2, Math.max(4, h * 0.16));
  };
  redraw(false);

  const hasSub = Boolean(opts.subLabel);
  const mainText = scene.add
    .text(0, hasSub ? -8 : 0, label, {
      fontFamily: opts.titleFont ?? FONT_UI,
      fontSize: opts.fontSize ?? '18px',
      fontStyle: 'bold',
      color: opts.textColor ?? preset?.textColor ?? FUSION_COLORS.textWhite,
    })
    .setOrigin(0.5);

  const subText = scene.add
    .text(0, 12, opts.subLabel ?? '', {
      fontFamily: FONT_UI,
      fontSize: '11px',
      color: opts.subColor ?? preset?.subColor ?? FUSION_COLORS.textMuted,
    })
    .setOrigin(0.5)
    .setVisible(hasSub);

  const hitZone = scene.add
    .zone(0, 0, w, h)
    .setInteractive({ useHandCursor: true });

  hitZone.on('pointerover', () => {
    redraw(true);
    scene.tweens.killTweensOf(container);
    scene.tweens.add({ targets: container, scale: 1.03, duration: 90, ease: 'Sine.easeOut' });
  });
  hitZone.on('pointerout', () => {
    redraw(false);
    scene.tweens.killTweensOf(container);
    scene.tweens.add({ targets: container, scale: 1, duration: 100, ease: 'Sine.easeOut' });
  });
  hitZone.on('pointerdown', (
    _p: Phaser.Input.Pointer,
    _lx: number,
    _ly: number,
    ev: Phaser.Types.Input.EventData
  ) => {
    ev.stopPropagation();
    scene.tweens.killTweensOf(container);
    container.setScale(0.96);
    scene.tweens.add({
      targets: container,
      scale: 1,
      duration: 120,
      ease: 'Back.easeOut',
      onComplete: () => {
        opts.onClick?.();
      },
    });
  });

  container.add([gfx, mainText, subText, hitZone]);

  return {
    container,
    setLabel: (text: string, sub?: string) => {
      mainText.setText(text);
      if (sub !== undefined) {
        subText.setText(sub).setVisible(sub.length > 0);
        mainText.setY(sub.length > 0 ? -8 : 0);
      }
    },
    setAccent: (nextStroke: number, nextFill?: number) => {
      strokeColor = nextStroke;
      if (nextFill !== undefined) fillColor = nextFill;
      redraw(false);
    },
  };
}

export function drawCosmicBackdrop(gfx: Phaser.GameObjects.Graphics, w: number, h: number): void {
  gfx.clear();
  gfx.fillStyle(FUSION_COLORS.bgDeep, 1);
  gfx.fillRect(0, 0, w, h);

  // Diagonal nebula glow shafts
  gfx.fillStyle(0x132242, 0.42);
  gfx.fillTriangle(w * 0.12, 0, w * 0.46, 0, w * 0.08, h);
  gfx.fillStyle(0x172554, 0.34);
  gfx.fillTriangle(w * 0.64, 0, w * 0.96, 0, w * 0.56, h);

  // Subtle starlight speckles
  for (let i = 0; i < 42; i++) {
    const sx = ((i * 197 + 43) % 1000) * 0.001 * w;
    const sy = ((i * 313 + 89) % 1000) * 0.001 * h * 0.72;
    const r = (i % 3) * 0.6 + 1.0;
    gfx.fillStyle(i % 3 === 0 ? FUSION_COLORS.goldBright : 0xe2e8f0, i % 4 === 0 ? 0.55 : 0.28);
    gfx.fillCircle(sx, sy, r);
  }

  // Horizon floor grid & Star-Rail orbital arc
  const horizonY = Math.round(h * 0.78);
  gfx.lineStyle(1.2, FUSION_COLORS.gold, 0.18);
  gfx.strokeEllipse(w * 0.5, horizonY + 12, w * 0.82, h * 0.36);

  gfx.lineStyle(1, FUSION_COLORS.cyan, 0.14);
  for (let r = -6; r <= 6; r++) {
    gfx.lineBetween(w * 0.5 + r * 42, horizonY, w * 0.5 + r * 140, h);
  }
  gfx.lineStyle(1.6, FUSION_COLORS.cyan, 0.24);
  gfx.lineBetween(0, horizonY, w, horizonY);
}

export function drawHexRadar(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  cx: number,
  cy: number,
  radius: number,
  scores: readonly number[],
  labels: readonly string[]
): void {
  const gfx = scene.add.graphics();
  container.add(gfx);

  const count = 6;
  const angles = Array.from({ length: count }, (_, i) => -Math.PI / 2 + (i * Math.PI * 2) / count);

  for (const frac of [0.35, 0.68, 1.0]) {
    const ringPts = angles.map(
      (a) => new Phaser.Geom.Point(cx + Math.cos(a) * radius * frac, cy + Math.sin(a) * radius * frac)
    );
    gfx.lineStyle(frac === 1 ? 1.5 : 1, 0x3b4e73, frac === 1 ? 0.85 : 0.45);
    gfx.strokePoints(ringPts, true, true);
  }

  for (const a of angles) {
    gfx.lineStyle(1, 0x2c3f63, 0.6);
    gfx.lineBetween(cx, cy, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
  }

  const statPts = angles.map((a, i) => {
    const v = Phaser.Math.Clamp((scores[i] ?? 50) / 100, 0.15, 1);
    return new Phaser.Geom.Point(cx + Math.cos(a) * radius * v, cy + Math.sin(a) * radius * v);
  });

  gfx.fillStyle(FUSION_COLORS.cyan, 0.24);
  gfx.fillPoints(statPts, true);
  gfx.lineStyle(2.4, FUSION_COLORS.gold, 0.96);
  gfx.strokePoints(statPts, true, true);

  for (const pt of statPts) {
    gfx.fillStyle(FUSION_COLORS.goldBright, 1);
    gfx.fillCircle(pt.x, pt.y, 3.6);
  }

  angles.forEach((a, i) => {
    const lx = cx + Math.cos(a) * (radius + 20);
    const ly = cy + Math.sin(a) * (radius + 17);
    const score = Math.round(scores[i] ?? 50);
    const txt = scene.add
      .text(lx, ly, `${labels[i] ?? ''} ${score}`, {
        fontFamily: FONT_DISPLAY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);
    container.add(txt);
  });
}
