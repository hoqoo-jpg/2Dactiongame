import Phaser from 'phaser';
import { FONT_UI } from './fonts';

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
  textGold: '#f3e4bc',
  textCyan: '#99f6e4',
  textMuted: '#cbd5e1',
} as const;

export type FusionButtonVariant =
  | 'default'
  | 'crimson_gold'
  | 'gilded_gold'
  | 'steel_cyan'
  | 'ivory_outline'
  | 'silver_glass'
  | 'radiant_gold';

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
  silver_glass: {
    fillColor: 0x3b4d66,
    fillAlpha: 0.92,
    strokeColor: 0xe2e8f0,
    innerColor: 0xf8fafc,
    textColor: '#ffffff',
    subColor: '#e2e8f0',
  },
  radiant_gold: {
    fillColor: 0x9e6f18,
    fillAlpha: 0.96,
    strokeColor: 0xfef08a,
    innerColor: 0xffffff,
    textColor: '#fffbeb',
    subColor: '#fef3c7',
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

export function drawSharedDualPedestal(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  rx: number,
  leftColor: number,
  rightColor: number
): void {
  const ry = rx * 0.22;

  gfx.fillStyle(0x030816, 0.56);
  gfx.fillEllipse(cx, cy + 8, rx * 2.16, ry * 2.35);

  gfx.fillStyle(leftColor, 0.14);
  gfx.fillEllipse(cx - rx * 0.36, cy, rx * 1.18, ry * 1.75);
  gfx.fillStyle(rightColor, 0.14);
  gfx.fillEllipse(cx + rx * 0.36, cy, rx * 1.18, ry * 1.75);

  gfx.lineStyle(2.4, FUSION_COLORS.cyan, 0.84);
  gfx.strokeEllipse(cx, cy, rx * 2.0, ry * 2.0);
  gfx.lineStyle(1.6, FUSION_COLORS.goldBright, 0.72);
  gfx.strokeEllipse(cx, cy, rx * 1.62, ry * 1.62);
  gfx.lineStyle(1.2, FUSION_COLORS.cyan, 0.45);
  gfx.strokeEllipse(cx, cy, rx * 1.12, ry * 1.12);

  gfx.lineStyle(1.6, leftColor, 0.72);
  gfx.strokeEllipse(cx - rx * 0.44, cy - 2, rx * 0.56, ry * 1.18);
  gfx.lineStyle(1.6, rightColor, 0.72);
  gfx.strokeEllipse(cx + rx * 0.44, cy - 2, rx * 0.56, ry * 1.18);

  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * (i + 0.5)) / 12;
    const tx = cx + Math.cos(a) * rx * 0.99;
    const ty = cy + Math.sin(a) * ry * 0.99;
    const tickH = i % 3 === 0 ? 7 : 4;
    gfx.lineStyle(1.4, i < 6 ? leftColor : rightColor, 0.75);
    gfx.lineBetween(tx, ty - tickH * 0.4, tx, ty + tickH * 0.6);
  }

  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i;
    const x1 = cx + Math.cos(a) * rx * 0.76;
    const y1 = cy + Math.sin(a) * ry * 0.76;
    const x2 = cx + Math.cos(a) * rx * 1.06;
    const y2 = cy + Math.sin(a) * ry * 1.06;
    gfx.lineStyle(1.6, FUSION_COLORS.gold, 0.78);
    gfx.lineBetween(x1, y1, x2, y2);
  }
}

export function drawHologramLockedSilhouette(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  accentColor: number,
  styleIdx = 0
): void {
  // Subtle hologram backing and horizontal scanlines
  gfx.fillStyle(accentColor, 0.06);
  gfx.fillRoundedRect(cx - w * 0.46, cy - h * 0.46, w * 0.92, h * 0.92, 8);
  for (let sy = cy - h * 0.44; sy < cy + h * 0.44; sy += 6) {
    gfx.fillRect(cx - w * 0.42, sy, w * 0.84, 1.5);
  }

  // Stylized anime bust + varied hair/collar silhouettes
  const variant = ((styleIdx % 4) + 4) % 4;
  const headY = cy - h * 0.17;
  const headR = w * 0.17;
  const shY = cy + h * 0.25;

  gfx.fillStyle(0x0d1b33, 0.82);
  gfx.lineStyle(1.6, accentColor, 0.56);

  // Torso / shoulder trapezoid
  const torsoPts =
    variant === 3
      ? [
          new Phaser.Geom.Point(cx - w * 0.3, shY),
          new Phaser.Geom.Point(cx - w * 0.24, cy - h * 0.01),
          new Phaser.Geom.Point(cx - w * 0.14, cy - h * 0.08),
          new Phaser.Geom.Point(cx + w * 0.14, cy - h * 0.08),
          new Phaser.Geom.Point(cx + w * 0.24, cy - h * 0.01),
          new Phaser.Geom.Point(cx + w * 0.3, shY),
        ]
      : [
          new Phaser.Geom.Point(cx - w * 0.29, shY),
          new Phaser.Geom.Point(cx - w * 0.21, cy + h * 0.01),
          new Phaser.Geom.Point(cx - w * 0.08, cy - h * 0.05),
          new Phaser.Geom.Point(cx + w * 0.08, cy - h * 0.05),
          new Phaser.Geom.Point(cx + w * 0.21, cy + h * 0.01),
          new Phaser.Geom.Point(cx + w * 0.29, shY),
        ];
  gfx.fillPoints(torsoPts, true);
  gfx.strokePoints(torsoPts, true, true);

  // Distinct hair silhouette behind & framing head
  if (variant === 0) {
    // Long flowing locks
    const hairPts = [
      new Phaser.Geom.Point(cx - w * 0.27, cy + h * 0.18),
      new Phaser.Geom.Point(cx - w * 0.22, headY - headR * 0.3),
      new Phaser.Geom.Point(cx, headY - headR * 1.25),
      new Phaser.Geom.Point(cx + w * 0.22, headY - headR * 0.3),
      new Phaser.Geom.Point(cx + w * 0.27, cy + h * 0.18),
    ];
    gfx.fillPoints(hairPts, true);
    gfx.strokePoints(hairPts, false);
  } else if (variant === 1) {
    // High side ponytail + trailing ribbon
    const tailPts = [
      new Phaser.Geom.Point(cx + headR * 0.65, headY - headR * 0.8),
      new Phaser.Geom.Point(cx + w * 0.31, headY - headR * 0.35),
      new Phaser.Geom.Point(cx + w * 0.34, cy + h * 0.14),
      new Phaser.Geom.Point(cx + w * 0.18, cy + h * 0.08),
    ];
    gfx.fillPoints(tailPts, true);
    gfx.strokePoints(tailPts, true, true);
  } else if (variant === 2) {
    // Spiky twin-tails / horned silhouette
    const leftWing = [
      new Phaser.Geom.Point(cx - headR * 0.6, headY - headR * 0.7),
      new Phaser.Geom.Point(cx - w * 0.32, headY - headR * 1.25),
      new Phaser.Geom.Point(cx - w * 0.29, cy + h * 0.08),
    ];
    const rightWing = [
      new Phaser.Geom.Point(cx + headR * 0.6, headY - headR * 0.7),
      new Phaser.Geom.Point(cx + w * 0.32, headY - headR * 1.25),
      new Phaser.Geom.Point(cx + w * 0.29, cy + h * 0.08),
    ];
    gfx.fillPoints(leftWing, true);
    gfx.fillPoints(rightWing, true);
    gfx.strokePoints(leftWing, false);
    gfx.strokePoints(rightWing, false);
  } else {
    // Asymmetric bob cut
    const bobPts = [
      new Phaser.Geom.Point(cx - w * 0.22, headY + headR * 0.9),
      new Phaser.Geom.Point(cx - w * 0.21, headY - headR * 0.8),
      new Phaser.Geom.Point(cx, headY - headR * 1.28),
      new Phaser.Geom.Point(cx + w * 0.24, headY - headR * 0.55),
      new Phaser.Geom.Point(cx + w * 0.19, headY + headR * 1.1),
    ];
    gfx.fillPoints(bobPts, true);
    gfx.strokePoints(bobPts, false);
  }

  gfx.fillCircle(cx, headY, headR);
  gfx.strokeCircle(cx, headY, headR);

  // Central white padlock icon with dark disk backing
  gfx.fillStyle(0x070d1b, 0.74);
  gfx.fillCircle(cx, cy + 4, 17);
  gfx.lineStyle(2.4, 0xf8fafc, 0.92);
  gfx.strokeCircle(cx, cy - 5, 6.5);
  gfx.fillStyle(0xf8fafc, 0.95);
  gfx.fillRoundedRect(cx - 10, cy - 2, 20, 16, 3);
  gfx.fillStyle(0x0b1426, 0.95);
  gfx.fillCircle(cx, cy + 4, 2.3);
  gfx.fillRect(cx - 1.1, cy + 4.5, 2.2, 4.8);

  // Subtle bottom HUD accent ticks
  gfx.fillStyle(accentColor, 0.65);
  gfx.fillRect(cx - 18, cy + h * 0.36, 10, 2);
  gfx.fillRect(cx + 8, cy + h * 0.36, 10, 2);
  gfx.fillStyle(FUSION_COLORS.gold, 0.85);
  gfx.fillRect(cx - 4, cy + h * 0.36, 8, 2);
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

  const useGoldPlate =
    opts.variant === 'radiant_gold' && scene.textures.exists('ui_frame_btn_gold');
  const useCyanPlate =
    opts.variant === 'steel_cyan' && w / Math.max(1, h) >= 2.2 && scene.textures.exists('ui_frame_plaque');

  const gfx = scene.add.graphics();
  let plateImg: Phaser.GameObjects.Image | null = null;
  if (useGoldPlate) {
    plateImg = scene.add
      .image(0, 0, 'ui_frame_btn_gold')
      .setDisplaySize(w + 14, h + 10);
  } else if (useCyanPlate) {
    plateImg = scene.add
      .image(0, 0, 'ui_frame_plaque')
      .setDisplaySize(w + 18, h + 10);
  }

  const redraw = (hover: boolean) => {
    if (plateImg) {
      if (!plateImg.scene) return;
      plateImg.setTint(hover ? 0xfff8e1 : 0xffffff);
      return;
    }
    if (!gfx.scene) return;
    gfx.clear();
    const activeFill = hover
      ? Phaser.Display.Color.IntegerToColor(fillColor).lighten(14).color
      : fillColor;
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
  const resolvedTextColor = useGoldPlate
    ? '#1f1608'
    : (opts.textColor ?? preset?.textColor ?? FUSION_COLORS.textWhite);
  const mainText = scene.add
    .text(0, hasSub ? -8 : 0, label, {
      fontFamily: opts.titleFont ?? FONT_UI,
      fontSize: opts.fontSize ?? '18px',
      fontStyle: 'bold',
      color: resolvedTextColor,
      stroke: useGoldPlate ? '#fff8dc' : undefined,
      strokeThickness: useGoldPlate ? 1.5 : 0,
    })
    .setOrigin(0.5);

  const subText = scene.add
    .text(0, 14, opts.subLabel ?? '', {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: useGoldPlate ? '#5c4318' : (opts.subColor ?? preset?.subColor ?? FUSION_COLORS.textMuted),
    })
    .setOrigin(0.5)
    .setVisible(hasSub);

  const hitZone = scene.add
    .zone(0, 0, w, h)
    .setInteractive({ useHandCursor: true });

  hitZone.on('pointerover', () => {
    redraw(true);
    if (container.scene) container.setScale(1.03);
  });
  hitZone.on('pointerout', () => {
    redraw(false);
    if (container.scene) container.setScale(1);
  });
  hitZone.on('pointerdown', (
    _p: Phaser.Input.Pointer,
    _lx: number,
    _ly: number,
    ev?: Phaser.Types.Input.EventData
  ) => {
    ev?.stopPropagation();
    redraw(true);
    if (container.scene) container.setScale(0.95);
    opts.onClick?.();
  });
  hitZone.on('pointerup', () => {
    redraw(false);
    if (container.scene) container.setScale(1);
  });

  if (plateImg) {
    gfx.destroy();
    container.add([plateImg, mainText, subText, hitZone]);
  } else {
    container.add([gfx, mainText, subText, hitZone]);
  }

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
    const lx = cx + Math.cos(a) * (radius + 32);
    const ly = cy + Math.sin(a) * (radius + 24);
    const score = Math.round(scores[i] ?? 50);
    const txt = scene.add
      .text(lx, ly, `${labels[i] ?? ''} ${score}`, {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f1f5f9',
      })
      .setOrigin(0.5);
    container.add(txt);
  });
}

export interface ObsidianNineSliceOptions {
  alpha?: number;
  tint?: number;
  showCrest?: boolean;
  fallbackCut?: number;
  fallbackBorderColor?: number;
}

export function createObsidianNineSlicePanel(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts: ObsidianNineSliceOptions = {}
): Phaser.GameObjects.Container {
  const container = scene.add.container(cx, cy);
  const alpha = opts.alpha ?? 0.96;

  if (scene.textures.exists('ui_panel_obsidian_9slice')) {
    const ns = scene.add
      .nineslice(0, 0, 'ui_panel_obsidian_9slice', undefined, w + 18, h + 16, 178, 178, 46, 46)
      .setAlpha(alpha);
    if (opts.tint !== undefined) {
      ns.setTint(opts.tint);
    }
    container.add(ns);

    if (opts.showCrest && scene.textures.exists('ui_panel_obsidian_crest')) {
      const crest = scene.add
        .image(0, -h / 2 - 4, 'ui_panel_obsidian_crest')
        .setDisplaySize(Math.min(220, w * 0.36), 44)
        .setAlpha(alpha);
      container.add(crest);
    }
    return container;
  }

  const g = scene.add.graphics();
  drawOrnateFusionPanel(g, 0, 0, w, h, {
    cut: opts.fallbackCut ?? 16,
    fillAlpha: alpha,
    borderColor: opts.fallbackBorderColor ?? FUSION_COLORS.gold,
  });
  container.add(g);
  return container;
}
