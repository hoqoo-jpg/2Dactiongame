import Phaser from 'phaser';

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
  slateStroke: 0x334155,
  textWhite: '#f8fafc',
  textGold: '#fef08a',
  textCyan: '#67e8f9',
  textMuted: '#94a3b8',
} as const;

export interface FusionButtonOptions {
  subLabel?: string;
  fillColor?: number;
  fillAlpha?: number;
  strokeColor?: number;
  strokeAlpha?: number;
  chamfer?: number;
  fontSize?: string;
  textColor?: string;
  subColor?: string;
  onClick?: () => void;
}

export interface FusionButtonHandle {
  container: Phaser.GameObjects.Container;
  setLabel: (text: string, subText?: string) => void;
  setAccent: (strokeColor: number, fillColor?: number) => void;
}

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
  const c = Math.min(cut, hw * 0.4, hh * 0.4);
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
    gfx.strokePoints(pts, true);
  }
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
  let fillColor = opts.fillColor ?? FUSION_COLORS.panelAlt;
  const fillAlpha = opts.fillAlpha ?? 0.94;
  let strokeColor = opts.strokeColor ?? FUSION_COLORS.gold;
  const strokeAlpha = opts.strokeAlpha ?? 0.92;
  const chamfer = opts.chamfer ?? 12;

  const gfx = scene.add.graphics();
  const redraw = (hover = false) => {
    gfx.clear();
    drawChamferedRect(
      gfx,
      0,
      0,
      w,
      h,
      chamfer,
      hover ? strokeColor : fillColor,
      hover ? 0.25 : fillAlpha,
      strokeColor,
      strokeAlpha,
      hover ? 2.6 : 2
    );
  };
  redraw(false);

  const labelY = opts.subLabel ? -9 : 0;
  const labelText = scene.add
    .text(0, labelY, label, {
      fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
      fontSize: opts.fontSize ?? '17px',
      fontStyle: 'bold',
      color: opts.textColor ?? FUSION_COLORS.textWhite,
    })
    .setOrigin(0.5);

  const items: Phaser.GameObjects.GameObject[] = [gfx, labelText];
  let subText: Phaser.GameObjects.Text | null = null;
  if (opts.subLabel !== undefined) {
    subText = scene.add
      .text(0, 14, opts.subLabel, {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '11px',
        color: opts.subColor ?? '#cbd5e1',
      })
      .setOrigin(0.5);
    items.push(subText);
  }

  const hitZone = scene.add
    .zone(0, 0, w, h)
    .setInteractive({ useHandCursor: true });
  items.push(hitZone);
  container.add(items);

  hitZone.on('pointerover', () => redraw(true));
  hitZone.on('pointerout', () => {
    container.setScale(1);
    redraw(false);
  });
  hitZone.on('pointerdown', (
    _p: Phaser.Input.Pointer,
    _lx: number,
    _ly: number,
    ev?: Phaser.Types.Input.EventData
  ) => {
    ev?.stopPropagation();
    container.setScale(0.95);
    redraw(true);
    opts.onClick?.();
  });
  hitZone.on('pointerup', () => {
    container.setScale(1);
    redraw(false);
  });

  return {
    container,
    setLabel: (newText: string, newSub?: string) => {
      labelText.setText(newText);
      if (subText && newSub !== undefined) subText.setText(newSub);
    },
    setAccent: (newStroke: number, newFill?: number) => {
      strokeColor = newStroke;
      if (newFill !== undefined) fillColor = newFill;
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
    const r = i % 5 === 0 ? 2 : 1.1;
    gfx.fillStyle(i % 3 === 0 ? FUSION_COLORS.goldBright : 0xe2e8f0, i % 4 === 0 ? 0.55 : 0.28);
    gfx.fillCircle(sx, sy, r);
  }

  // Astrolabe hairlines upper-right
  const ax = w * 0.88;
  const ay = h * 0.14;
  gfx.lineStyle(1.2, FUSION_COLORS.gold, 0.16);
  gfx.strokeCircle(ax, ay, 130);
  gfx.strokeCircle(ax, ay, 210);
  gfx.lineStyle(1, FUSION_COLORS.cyan, 0.14);
  gfx.strokeCircle(ax, ay, 168);

  // Subtle resonance horizon waveform along lower edge
  gfx.lineStyle(1.6, FUSION_COLORS.cyan, 0.22);
  gfx.beginPath();
  for (let x = 0; x <= w; x += 24) {
    const y = h * 0.88 + Math.sin(x * 0.014) * 10 + Math.cos(x * 0.031) * 5;
    if (x === 0) gfx.moveTo(x, y);
    else gfx.lineTo(x, y);
  }
  gfx.strokePath();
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

  // Concentric hex rings
  for (const ratio of [0.34, 0.67, 1.0]) {
    const ringPts = angles.map(
      (a) => new Phaser.Geom.Point(cx + Math.cos(a) * radius * ratio, cy + Math.sin(a) * radius * ratio)
    );
    gfx.lineStyle(ratio === 1 ? 1.6 : 1, 0x64748b, ratio === 1 ? 0.55 : 0.32);
    gfx.strokePoints(ringPts, true);
  }

  // Radial spokes
  gfx.lineStyle(1, 0x64748b, 0.35);
  for (const a of angles) {
    gfx.lineBetween(cx, cy, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
  }

  // Filled data polygon
  const valPts = angles.map((a, idx) => {
    const ratio = Phaser.Math.Clamp((scores[idx] ?? 50) / 100, 0.16, 1);
    return new Phaser.Geom.Point(cx + Math.cos(a) * radius * ratio, cy + Math.sin(a) * radius * ratio);
  });
  gfx.fillStyle(FUSION_COLORS.cyan, 0.26);
  gfx.fillPoints(valPts, true);
  gfx.lineStyle(2.4, FUSION_COLORS.gold, 0.96);
  gfx.strokePoints(valPts, true);

  for (const pt of valPts) {
    gfx.fillStyle(FUSION_COLORS.goldBright, 1);
    gfx.fillCircle(pt.x, pt.y, 4);
  }

  // Axis labels
  for (let i = 0; i < count; i++) {
    const a = angles[i];
    const lx = cx + Math.cos(a) * (radius + 22);
    const ly = cy + Math.sin(a) * (radius + 20);
    const label = scene.add
      .text(lx, ly, labels[i] ?? '', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);
    container.add(label);
  }
}
