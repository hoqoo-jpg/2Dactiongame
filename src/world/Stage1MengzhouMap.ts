import Phaser from 'phaser';
import { getScreenSpaceViewport } from '../core/DisplayScale';

export type MengzhouBiomeTheme =
  | 'bamboo_bridge'
  | 'xuanfang_city'
  | 'wind_shaft'
  | 'tea_sanctuary'
  | 'mirror_corridor'
  | 'crimson_den'
  | 'aha_vault'
  | 'boss_tianluo';

interface BiomeVisualPreset {
  skyKey: string;
  midKey: string | null;
  midIsSinglePanorama: boolean;
  floorKey: string;
  showSunbeams: boolean;
  showArmillary: boolean;
  armillaryScale: number;
  showSkyLanterns: boolean;
  showBaguaMedallions: boolean;
  showStoneLanterns: boolean;
  fgKind: 'bamboo' | 'sakura' | 'none';
  mistRgbaTop: string;
  mistRgbaMid: string;
  mistRgbaBot: string;
  motePalette: [number, number, number];
}

const BIOME_PRESETS: Record<MengzhouBiomeTheme, BiomeVisualPreset> = {
  bamboo_bridge: {
    skyKey: 'stage1_sky_peaks',
    midKey: 'stage1_mid_bamboo_cliffs',
    midIsSinglePanorama: true,
    floorKey: 'stage1_terrace_floor',
    showSunbeams: true,
    showArmillary: false,
    armillaryScale: 0.62,
    showSkyLanterns: false,
    showBaguaMedallions: false,
    showStoneLanterns: true,
    fgKind: 'bamboo',
    mistRgbaTop: 'rgba(218, 240, 228, 0)',
    mistRgbaMid: 'rgba(206, 232, 218, 0.42)',
    mistRgbaBot: 'rgba(182, 214, 198, 0.82)',
    motePalette: [0xa7f3d0, 0xfef08a, 0x5eead4],
  },
  xuanfang_city: {
    skyKey: 'stage1_sky_peaks',
    midKey: 'stage1_xuanfang_city',
    midIsSinglePanorama: false,
    floorKey: 'stage1_terrace_floor',
    showSunbeams: true,
    showArmillary: true,
    armillaryScale: 0.66,
    showSkyLanterns: true,
    showBaguaMedallions: true,
    showStoneLanterns: true,
    fgKind: 'bamboo',
    mistRgbaTop: 'rgba(242, 226, 194, 0)',
    mistRgbaMid: 'rgba(232, 218, 188, 0.54)',
    mistRgbaBot: 'rgba(216, 206, 184, 0.84)',
    motePalette: [0xffd1e3, 0xfef08a, 0x5eead4],
  },
  wind_shaft: {
    skyKey: 'stage1_sky_peaks',
    midKey: 'stage1_mid_wind_shaft',
    midIsSinglePanorama: true,
    floorKey: 'stage1_terrace_floor',
    showSunbeams: true,
    showArmillary: false,
    armillaryScale: 0.64,
    showSkyLanterns: true,
    showBaguaMedallions: true,
    showStoneLanterns: false,
    fgKind: 'bamboo',
    mistRgbaTop: 'rgba(186, 242, 234, 0)',
    mistRgbaMid: 'rgba(153, 230, 218, 0.36)',
    mistRgbaBot: 'rgba(110, 196, 188, 0.68)',
    motePalette: [0x99f6e4, 0x5eead4, 0xfef08a],
  },
  tea_sanctuary: {
    skyKey: 'stage1_sky_starry_nebula',
    midKey: 'stage1_mid_mirror_corridor',
    midIsSinglePanorama: true,
    floorKey: 'stage1_terrace_floor',
    showSunbeams: false,
    showArmillary: false,
    armillaryScale: 0.6,
    showSkyLanterns: true,
    showBaguaMedallions: true,
    showStoneLanterns: true,
    fgKind: 'sakura',
    mistRgbaTop: 'rgba(38, 28, 68, 0)',
    mistRgbaMid: 'rgba(54, 42, 92, 0.34)',
    mistRgbaBot: 'rgba(30, 26, 58, 0.66)',
    motePalette: [0xffd1e3, 0xfef08a, 0xc4b5fd],
  },
  mirror_corridor: {
    skyKey: 'stage1_sky_starry_nebula',
    midKey: 'stage1_mid_mirror_corridor',
    midIsSinglePanorama: true,
    floorKey: 'stage1_terrace_floor',
    showSunbeams: false,
    showArmillary: true,
    armillaryScale: 0.6,
    showSkyLanterns: true,
    showBaguaMedallions: true,
    showStoneLanterns: true,
    fgKind: 'bamboo',
    mistRgbaTop: 'rgba(22, 38, 64, 0)',
    mistRgbaMid: 'rgba(26, 48, 78, 0.4)',
    mistRgbaBot: 'rgba(16, 32, 56, 0.72)',
    motePalette: [0x99f6e4, 0xbae6fd, 0xfef08a],
  },
  crimson_den: {
    skyKey: 'stage1_sky_thunder_storm',
    midKey: 'stage1_mid_crimson_den',
    midIsSinglePanorama: true,
    floorKey: 'stage1_floor_obsidian_astral',
    showSunbeams: false,
    showArmillary: false,
    armillaryScale: 0.7,
    showSkyLanterns: false,
    showBaguaMedallions: false,
    showStoneLanterns: false,
    fgKind: 'none',
    mistRgbaTop: 'rgba(48, 8, 18, 0)',
    mistRgbaMid: 'rgba(68, 12, 26, 0.38)',
    mistRgbaBot: 'rgba(28, 6, 14, 0.74)',
    motePalette: [0xf43f5e, 0xfb7185, 0xc084fc],
  },
  aha_vault: {
    skyKey: 'stage1_sky_starry_nebula',
    midKey: 'stage1_mid_aha_vault',
    midIsSinglePanorama: true,
    floorKey: 'stage1_floor_obsidian_astral',
    showSunbeams: false,
    showArmillary: false,
    armillaryScale: 0.66,
    showSkyLanterns: false,
    showBaguaMedallions: false,
    showStoneLanterns: false,
    fgKind: 'none',
    mistRgbaTop: 'rgba(58, 14, 68, 0)',
    mistRgbaMid: 'rgba(86, 20, 84, 0.34)',
    mistRgbaBot: 'rgba(36, 10, 48, 0.68)',
    motePalette: [0xfb7185, 0xfacc15, 0xe879f9],
  },
  boss_tianluo: {
    skyKey: 'stage1_sky_thunder_storm',
    midKey: null,
    midIsSinglePanorama: false,
    floorKey: 'stage1_floor_obsidian_astral',
    showSunbeams: false,
    showArmillary: true,
    armillaryScale: 1.16,
    showSkyLanterns: false,
    showBaguaMedallions: false,
    showStoneLanterns: false,
    fgKind: 'none',
    mistRgbaTop: 'rgba(24, 18, 32, 0)',
    mistRgbaMid: 'rgba(38, 24, 36, 0.36)',
    mistRgbaBot: 'rgba(16, 14, 24, 0.72)',
    motePalette: [0xfacc15, 0xff7a3d, 0x5eead4],
  },
};

export function resolveRoomBiomeTheme(roomId: string): MengzhouBiomeTheme {
  switch (roomId) {
    case 'r01_bridge':
      return 'bamboo_bridge';
    case 'r02_outer':
      return 'xuanfang_city';
    case 'r03_shaft':
      return 'wind_shaft';
    case 'r04_sanctuary':
      return 'tea_sanctuary';
    case 'r05_den':
      return 'crimson_den';
    case 'r06_corridor':
      return 'mirror_corridor';
    case 'r06b_aha_vault':
      return 'aha_vault';
    case 'r07_courtyard':
    case 'r08_boss':
      return 'boss_tianluo';
    default:
      return 'xuanfang_city';
  }
}

interface CloudWisp {
  gfx: Phaser.GameObjects.Graphics;
  baseX: number;
  baseY: number;
  speed: number;
  widthSpan: number;
}

interface SkyLantern {
  container: Phaser.GameObjects.Container;
  baseY: number;
  phase: number;
  bobAmp: number;
}

interface UpdraftPillar {
  x: number;
  baseRing: Phaser.GameObjects.Graphics;
  columnGfx: Phaser.GameObjects.Graphics;
  phase: number;
  lastBoostMs: number;
  boostFlashTimer: number;
}

interface AmbientMote {
  dot: Phaser.GameObjects.Arc;
  baseX: number;
  baseY: number;
  driftX: number;
  driftY: number;
  phase: number;
  baseAlpha: number;
}

export class Stage1MengzhouMap {
  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly worldWidth: number;
  private readonly biome: MengzhouBiomeTheme;
  private readonly preset: BiomeVisualPreset;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];

  private skyTile!: Phaser.GameObjects.TileSprite;
  private sunbeams: Phaser.GameObjects.Graphics | null = null;
  private armillary: Phaser.GameObjects.Image | null = null;
  private armillaryHalo: Phaser.GameObjects.Graphics | null = null;
  private armillaryBaseY = 230;
  private readonly clouds: CloudWisp[] = [];
  private readonly lanterns: SkyLantern[] = [];

  private medallionGfx: Phaser.GameObjects.Graphics | null = null;
  private readonly pillars: UpdraftPillar[] = [];
  private updraftsActive: boolean;

  private playerShadow!: Phaser.GameObjects.Image;
  private playerBounceGlow!: Phaser.GameObjects.Image;

  private bambooLeft: Phaser.GameObjects.Image | null = null;
  private bambooRight: Phaser.GameObjects.Image | null = null;
  private vignetteOverlay: Phaser.GameObjects.Image | null = null;
  private readonly motes: AmbientMote[] = [];
  private pillarRedrawAccumMs = 99;
  private duskMode = false;

  constructor(
    scene: Phaser.Scene,
    groundY: number,
    worldWidth = 2400,
    updraftXs: readonly number[] = [760, 1640],
    biome: MengzhouBiomeTheme = 'xuanfang_city',
    updraftsInitiallyActive = false
  ) {
    this.scene = scene;
    this.groundY = groundY;
    this.worldWidth = worldWidth;
    this.biome = biome;
    this.preset = BIOME_PRESETS[biome];
    this.updraftsActive = updraftsInitiallyActive;

    this.buildSkyAndSunbeams();
    this.buildArmillaryAndClouds();
    this.buildMidgroundHorizon();
    this.buildTerraceAndMedallions();
    this.buildUpdraftPillars(updraftXs);
    this.buildShadows();
    this.buildForegroundFoliage();
    this.buildAtmosphereAndVignette();

    this.scene.scale.on('resize', this.handleResize);
  }

  public setUpdraftsActive(active: boolean): void {
    if (this.updraftsActive === active) return;
    this.updraftsActive = active;
    this.pillarRedrawAccumMs = 99;
  }

  private handleResize = (_size: Phaser.Structs.Size): void => {
    const vp = getScreenSpaceViewport(this.scene);
    const viewW = Math.max(1280, vp.width);
    const viewH = Math.max(720, vp.height);

    if (this.skyTile) {
      this.skyTile.setPosition(vp.left - 16, vp.top - 4);
      const texKey = this.resolveSkyTextureKey();
      if (texKey !== '__WHITE') {
        this.skyTile.setSize(viewW + 32, 720).setScale(1, Math.max(1.02, (vp.height + 8) / 720));
      } else {
        this.skyTile.setSize(viewW + 32, viewH + 8);
      }
    }

    if (this.vignetteOverlay) {
      this.vignetteOverlay
        .setPosition(vp.centerX, vp.centerY)
        .setDisplaySize(vp.width + 8, vp.height + 8);
    }

    if (this.bambooLeft) {
      this.bambooLeft.y = vp.bottom + 14;
    }
    if (this.bambooRight) {
      this.bambooRight.x = vp.right + 18;
      this.bambooRight.y = vp.bottom + 14;
    }
    if (this.sunbeams) {
      this.redrawSunbeams(vp);
    }
  };

  private resolveSkyTextureKey(): string {
    if (this.scene.textures.exists(this.preset.skyKey)) return this.preset.skyKey;
    if (this.scene.textures.exists('stage1_sky_peaks')) return 'stage1_sky_peaks';
    return '__WHITE';
  }

  private redrawSunbeams(vp: { left: number; top: number; width: number; height: number }): void {
    if (!this.sunbeams) return;
    this.sunbeams.clear();
    const beams = [
      { x1: vp.left + vp.width * 0.62, w1: 120, x2: vp.left + vp.width * 0.28, w2: 260, a: 0.045 },
      { x1: vp.left + vp.width * 0.78, w1: 90, x2: vp.left + vp.width * 0.48, w2: 210, a: 0.055 },
      { x1: vp.left + vp.width * 0.92, w1: 70, x2: vp.left + vp.width * 0.72, w2: 180, a: 0.038 },
    ];
    for (const b of beams) {
      this.sunbeams.fillStyle(0xfef3c7, b.a);
      this.sunbeams.beginPath();
      this.sunbeams.moveTo(b.x1 - b.w1 * 0.5, vp.top - 20);
      this.sunbeams.lineTo(b.x1 + b.w1 * 0.5, vp.top - 20);
      this.sunbeams.lineTo(b.x2 + b.w2 * 0.5, vp.top + vp.height * 0.85);
      this.sunbeams.lineTo(b.x2 - b.w2 * 0.5, vp.top + vp.height * 0.85);
      this.sunbeams.closePath();
      this.sunbeams.fillPath();
    }
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  private buildSkyAndSunbeams(): void {
    const vp = getScreenSpaceViewport(this.scene);
    const viewW = Math.max(1280, vp.width);
    const viewH = Math.max(720, vp.height);
    const skyKey = this.resolveSkyTextureKey();

    if (skyKey !== '__WHITE') {
      this.skyTile = this.track(
        this.scene.add
          .tileSprite(vp.left - 16, vp.top - 4, viewW + 32, 720, skyKey)
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setScale(1, Math.max(1.02, (vp.height + 8) / 720))
          .setDepth(-30)
      );
    } else {
      this.skyTile = this.track(
        this.scene.add
          .tileSprite(vp.left - 16, vp.top - 4, viewW + 32, viewH + 8, '__WHITE')
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setTint(0x0b1d2e)
          .setDepth(-30)
      );
    }

    if (this.preset.showSunbeams) {
      this.sunbeams = this.track(
        this.scene.add
          .graphics()
          .setScrollFactor(0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-28)
      );
      this.redrawSunbeams(vp);
    }
  }

  private buildArmillaryAndClouds(): void {
    if (this.preset.showArmillary && this.scene.textures.exists('stage1_armillary')) {
      const isColossal = this.biome === 'boss_tianluo';
      this.armillaryBaseY = isColossal ? this.groundY - 298 : this.groundY - 392;
      const armX = isColossal ? Math.round(this.worldWidth * 0.5 * 0.18 + 640 * 0.82) : 1045;
      const scale = this.preset.armillaryScale;

      this.armillaryHalo = this.track(
        this.scene.add
          .graphics({ x: armX, y: this.armillaryBaseY })
          .setScrollFactor(0.18)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-25)
      );
      const r1 = Math.round(230 * scale);
      const r2 = Math.round(262 * scale);
      this.armillaryHalo.lineStyle(2.0, isColossal ? 0xff9a5a : 0xfde68a, 0.24);
      this.armillaryHalo.strokeCircle(0, 0, r1);
      this.armillaryHalo.lineStyle(1.4, isColossal ? 0xfacc15 : 0x2dd4bf, 0.22);
      this.armillaryHalo.strokeCircle(0, 0, r2);

      this.armillary = this.track(
        this.scene.add
          .image(armX, this.armillaryBaseY, 'stage1_armillary')
          .setScrollFactor(0.18)
          .setScale(scale)
          .setAlpha(isColossal ? 0.9 : 0.78)
          .setDepth(-24)
      );
    }

    const cloudCol =
      this.biome === 'crimson_den'
        ? 0xf43f5e
        : this.biome === 'aha_vault'
          ? 0xe879f9
          : this.biome === 'boss_tianluo'
            ? 0x94a3b8
            : 0xe2f7f5;
    const cloudAlpha =
      this.biome === 'crimson_den' || this.biome === 'boss_tianluo' ? 0.05 : 0.09;

    for (let i = 0; i < 5; i++) {
      const wSpan = 260 + (i % 3) * 90;
      const g = this.track(this.scene.add.graphics().setScrollFactor(0.22).setDepth(-21));
      g.fillStyle(cloudCol, cloudAlpha);
      g.fillEllipse(0, 0, wSpan, 40);
      const bx = i * 360;
      const by = this.groundY - 295 + (i % 3) * 52;
      g.setPosition(bx, by);
      this.clouds.push({
        gfx: g,
        baseX: bx,
        baseY: by,
        speed: 8 + (i % 3) * 4,
        widthSpan: 1960,
      });
    }
  }

  private buildMidgroundHorizon(): void {
    const midKey =
      this.preset.midKey && this.scene.textures.exists(this.preset.midKey)
        ? this.preset.midKey
        : null;

    if (midKey) {
      const isTallShaft = this.biome === 'wind_shaft';
      const horizonBottomY = isTallShaft
        ? this.groundY + 48
        : this.biome === 'aha_vault'
          ? this.groundY - 8
          : this.groundY + 34;

      if (this.preset.midIsSinglePanorama) {
        // Single 2240px continuous mirror-blended panorama Image:
        // spans [-356, +1996] in scrollFactor(0.26) space — ZERO overlapping edges = ZERO vertical cuts!
        const panoScale = isTallShaft ? 1.05 : 1.0;
        this.track(
          this.scene.add
            .image(820, horizonBottomY, midKey)
            .setOrigin(0.5, 1)
            .setScale(panoScale)
            .setScrollFactor(0.26)
            .setDepth(-18.1)
        );
      } else {
        const specs = [
          { x: 260, y: horizonBottomY, scaleX: 0.94, scaleY: 0.94, flip: false, depth: -18.2 },
          { x: 1060, y: horizonBottomY + 8, scaleX: 0.96, scaleY: 0.92, flip: true, depth: -18.0 },
          { x: 1860, y: horizonBottomY + 2, scaleX: 0.94, scaleY: 0.94, flip: false, depth: -18.2 },
        ];
        for (const sp of specs) {
          this.track(
            this.scene.add
              .image(sp.x, sp.y, midKey)
              .setOrigin(0.5, 1)
              .setScale(sp.scaleX, sp.scaleY)
              .setFlipX(sp.flip)
              .setScrollFactor(0.26)
              .setDepth(sp.depth)
          );
        }
      }
    }

    // Use a regular CLAMP_TO_EDGE Image (NOT TileSprite!) with 6px transparent top pad
    // so WebGL GL_REPEAT NEVER bleeds bottom opaque mist pixels onto the mid-screen y=336 top edge!
    const mistKey = `stage1_horizon_mist_${this.biome}_v4`;
    if (!this.scene.textures.exists(mistKey)) {
      const mTex = this.scene.textures.createCanvas(mistKey, 32, 248);
      if (mTex) {
        const mCtx = mTex.getContext();
        mCtx.clearRect(0, 0, 32, 248);
        const grad = mCtx.createLinearGradient(0, 8, 0, 244);
        grad.addColorStop(0, this.preset.mistRgbaTop);
        grad.addColorStop(0.48, this.preset.mistRgbaMid);
        grad.addColorStop(1, this.preset.mistRgbaBot);
        mCtx.fillStyle = grad;
        mCtx.fillRect(0, 8, 32, 240);
        mTex.refresh();
      }
    }
    if (this.scene.textures.exists(mistKey)) {
      this.track(
        this.scene.add
          .image(this.worldWidth * 0.5, this.groundY - 72, mistKey)
          .setDisplaySize(this.worldWidth + 1800, 248)
          .setScrollFactor(0.3)
          .setDepth(-16.8)
      );
    }

    if (this.preset.showSkyLanterns && this.scene.textures.exists('stage1_sky_lantern')) {
      const lanternPositions = [
        { x: 240, y: this.groundY - 260 },
        { x: 520, y: this.groundY - 215 },
        { x: 840, y: this.groundY - 275 },
        { x: 1160, y: this.groundY - 208 },
        { x: 1480, y: this.groundY - 265 },
        { x: 1780, y: this.groundY - 225 },
      ];
      lanternPositions.forEach((lp, idx) => {
        const container = this.track(
          this.scene.add.container(lp.x, lp.y).setScrollFactor(0.45).setDepth(-15)
        );
        const halo = this.scene.add
          .circle(0, 0, 16, 0xfb923c, 0.2)
          .setBlendMode(Phaser.BlendModes.ADD);
        const depthScale = 0.14 + (idx % 3) * 0.045;
        const img = this.scene.add
          .image(0, 0, 'stage1_sky_lantern')
          .setScale(depthScale)
          .setAlpha(0.7 + (idx % 3) * 0.08);
        container.add([halo, img]);

        this.lanterns.push({
          container,
          baseY: lp.y,
          phase: idx * 0.95,
          bobAmp: 4.5 + (idx % 3) * 1.8,
        });
      });
    }
  }

  private buildTerraceAndMedallions(): void {
    const floorKey = this.scene.textures.exists(this.preset.floorKey)
      ? this.preset.floorKey
      : this.scene.textures.exists('stage1_terrace_floor')
        ? 'stage1_terrace_floor'
        : '';

    if (floorKey) {
      // Render seamless 1024px Image segments side-by-side (CLAMP_TO_EDGE, 1 batched WebGL draw call)
      // so vertical GL_REPEAT NEVER creates a horizontal white seam line along the top balustrade/slab edge!
      const yOffset = floorKey === 'stage1_floor_obsidian_astral' ? -18 : -122;
      for (let fx = -240; fx < this.worldWidth + 240; fx += 1024) {
        this.track(
          this.scene.add
            .image(fx, this.groundY + yOffset, floorKey)
            .setOrigin(0, 0)
            .setDepth(-6)
        );
      }
    } else {
      this.track(
        this.scene.add
          .rectangle(this.worldWidth / 2, this.groundY + 75, this.worldWidth + 320, 150, 0x112432, 1)
          .setStrokeStyle(2, 0x2dd4bf, 0.5)
          .setDepth(-6)
      );
    }

    if (this.preset.showBaguaMedallions) {
      const centers: number[] = [];
      for (let mx = 480; mx <= this.worldWidth - 340; mx += 720) centers.push(mx);
      if (centers.length === 0) centers.push(Math.round(this.worldWidth * 0.5));
      if (this.scene.textures.exists('stage1_bagua_medallion')) {
        for (const cx of centers) {
          this.track(
            this.scene.add
              .image(cx, this.groundY + 14, 'stage1_bagua_medallion')
              .setDisplaySize(296, 132)
              .setAlpha(0.84)
              .setDepth(-5)
          );
        }
      } else {
        this.medallionGfx = this.track(this.scene.add.graphics().setDepth(-5));
        for (const cx of centers) {
          this.medallionGfx.lineStyle(2, 0x2dd4bf, 0.25);
          this.medallionGfx.strokeEllipse(cx, this.groundY + 12, 240, 68);
        }
      }
    }

    if (this.preset.showStoneLanterns && this.scene.textures.exists('stage1_stone_lantern')) {
      const stoneXs: number[] = [];
      for (let sx = 200; sx <= this.worldWidth - 180; sx += 540) stoneXs.push(sx);
      for (const sx of stoneXs) {
        this.track(
          this.scene.add
            .circle(sx, this.groundY - 96, 26, 0xfef08a, 0.16)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-5)
        );
        this.track(
          this.scene.add
            .image(sx, this.groundY - 36, 'stage1_stone_lantern')
            .setOrigin(0.5, 1)
            .setScale(0.46)
            .setAlpha(0.92)
            .setDepth(-5)
        );
      }
    }
  }

  private buildUpdraftPillars(pillarXs: readonly number[]): void {
    pillarXs.forEach((px, idx) => {
      const baseRing = this.track(
        this.scene.add
          .graphics({ x: px, y: this.groundY + 5 })
          .setDepth(-4)
          .setBlendMode(Phaser.BlendModes.ADD)
      );
      const columnGfx = this.track(
        this.scene.add
          .graphics({ x: px, y: this.groundY })
          .setDepth(13)
          .setBlendMode(Phaser.BlendModes.ADD)
      );

      this.pillars.push({
        x: px,
        baseRing,
        columnGfx,
        phase: idx * Math.PI,
        lastBoostMs: -9999,
        boostFlashTimer: 0,
      });
    });
  }

  private buildShadows(): void {
    const aoKey = 'stage_soft_contact_ao_v1';
    if (!this.scene.textures.exists(aoKey)) {
      const tex = this.scene.textures.createCanvas(aoKey, 160, 48);
      if (tex) {
        const ctx = tex.getContext();
        ctx.save();
        ctx.scale(1, 48 / 160);
        const grad = ctx.createRadialGradient(80, 80, 6, 80, 80, 76);
        grad.addColorStop(0, 'rgba(2, 6, 18, 0.78)');
        grad.addColorStop(0.45, 'rgba(4, 10, 24, 0.44)');
        grad.addColorStop(1, 'rgba(4, 10, 24, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(80, 80, 78, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        tex.refresh();
      }
    }

    const glowKey = 'stage_ground_bounce_glow_v1';
    if (!this.scene.textures.exists(glowKey)) {
      const tex = this.scene.textures.createCanvas(glowKey, 192, 56);
      if (tex) {
        const ctx = tex.getContext();
        ctx.save();
        ctx.scale(1, 56 / 192);
        const grad = ctx.createRadialGradient(96, 96, 4, 96, 96, 92);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
        grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(96, 96, 94, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        tex.refresh();
      }
    }

    this.playerShadow = this.track(
      this.scene.add.image(420, this.groundY + 5, aoKey).setDepth(2)
    );
    this.playerBounceGlow = this.track(
      this.scene.add
        .image(420, this.groundY + 4, glowKey)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0x38f2d1)
        .setAlpha(0.24)
        .setDepth(2.1)
    );
  }

  private buildForegroundFoliage(): void {
    if (this.preset.fgKind === 'none') return;
    const vp = getScreenSpaceViewport(this.scene);

    if (this.preset.fgKind === 'sakura' && this.scene.textures.exists('stage1_fg_sakura_left')) {
      this.bambooLeft = this.track(
        this.scene.add
          .image(vp.left - 16, vp.bottom + 14, 'stage1_fg_sakura_left')
          .setOrigin(0, 1)
          .setScrollFactor(0)
          .setScale(0.76)
          .setAlpha(0.84)
          .setDepth(34)
      );
      this.bambooRight = this.track(
        this.scene.add
          .image(vp.right + 16, vp.bottom + 14, 'stage1_fg_sakura_left')
          .setOrigin(1, 1)
          .setFlipX(true)
          .setScrollFactor(0)
          .setScale(0.74)
          .setAlpha(0.82)
          .setDepth(34)
      );
      return;
    }

    if (this.scene.textures.exists('stage1_fg_bamboo_left')) {
      this.bambooLeft = this.track(
        this.scene.add
          .image(vp.left - 18, vp.bottom + 14, 'stage1_fg_bamboo_left')
          .setOrigin(0, 1)
          .setScrollFactor(0)
          .setScale(0.95)
          .setAlpha(0.78)
          .setDepth(34)
      );
    }
    if (this.scene.textures.exists('stage1_fg_bamboo_right')) {
      this.bambooRight = this.track(
        this.scene.add
          .image(vp.right + 18, vp.bottom + 14, 'stage1_fg_bamboo_right')
          .setOrigin(1, 1)
          .setScrollFactor(0)
          .setScale(0.95)
          .setAlpha(0.76)
          .setDepth(34)
      );
    }
  }

  private buildAtmosphereAndVignette(): void {
    const vigKey = 'stage1_vignette_tex';
    if (!this.scene.textures.exists(vigKey)) {
      const cw = 512;
      const ch = 288;
      const canvasTex = this.scene.textures.createCanvas(vigKey, cw, ch);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        const rad = ctx.createRadialGradient(
          cw * 0.5,
          ch * 0.46,
          ch * 0.34,
          cw * 0.5,
          ch * 0.5,
          cw * 0.64
        );
        rad.addColorStop(0.0, 'rgba(4, 10, 18, 0)');
        rad.addColorStop(0.65, 'rgba(4, 10, 18, 0.08)');
        rad.addColorStop(1.0, 'rgba(3, 8, 16, 0.46)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, cw, ch);
        canvasTex.refresh();
      }
    }

    const vp = getScreenSpaceViewport(this.scene);
    if (this.scene.textures.exists(vigKey)) {
      this.vignetteOverlay = this.track(
        this.scene.add
          .image(vp.centerX, vp.centerY, vigKey)
          .setDisplaySize(vp.width + 8, vp.height + 8)
          .setScrollFactor(0)
          .setDepth(38)
      );
    }

    const [c0, c1, c2] = this.preset.motePalette;
    const isFallingPetals = this.biome === 'tea_sanctuary' || this.biome === 'bamboo_bridge';
    for (let i = 0; i < 22; i++) {
      const bx = Phaser.Math.Between(Math.round(vp.left), Math.round(vp.right));
      const by = Phaser.Math.Between(Math.round(vp.top + 30), Math.round(vp.bottom - 30));
      const col = i % 3 === 0 ? c0 : i % 3 === 1 ? c1 : c2;
      const isPetal = isFallingPetals && i % 3 === 0;
      const baseAlpha = isPetal
        ? Phaser.Math.FloatBetween(0.45, 0.72)
        : Phaser.Math.FloatBetween(0.24, 0.52);
      const dot = this.track(
        this.scene.add
          .circle(
            bx,
            by,
            isPetal ? Phaser.Math.FloatBetween(2.4, 3.8) : Phaser.Math.FloatBetween(1.6, 3.0),
            col,
            baseAlpha
          )
          .setScrollFactor(0)
          .setBlendMode(isPetal ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
          .setDepth(37)
      );
      if (isPetal) dot.setScale(1.4, 0.72);
      this.motes.push({
        dot,
        baseX: bx,
        baseY: by,
        driftX: isPetal ? Phaser.Math.FloatBetween(-22, -9) : Phaser.Math.FloatBetween(-10, 14),
        driftY: isPetal ? Phaser.Math.FloatBetween(12, 26) : Phaser.Math.FloatBetween(-24, -10),
        phase: Math.random() * Math.PI * 2,
        baseAlpha,
      });
    }
  }

  public setDuskMode(on: boolean, _durationMs = 900): void {
    if (this.duskMode === on) return;
    this.duskMode = on;
    if (this.sunbeams) {
      this.sunbeams.setVisible(!on && this.preset.showSunbeams);
    }
  }

  public update(
    now: number,
    delta: number,
    playerX: number,
    playerBottomY: number,
    playerBody: Phaser.Physics.Arcade.Body,
    onFloor: boolean,
    heroThemeColor = 0x38f2d1,
    auraBoost = false,
    isDashing = false
  ): void {
    const dt = delta / 1000;
    const cam = this.scene.cameras.main;
    const vp = getScreenSpaceViewport(this.scene);

    if (this.skyTile) {
      this.skyTile.tilePositionX = Math.max(0, cam.worldView.x) * 0.08;
    }

    if (this.armillary) {
      this.armillary.rotation += 0.00018 * delta;
      this.armillary.y = this.armillaryBaseY + Math.sin(now * 0.0011) * 8;
      if (this.armillaryHalo) {
        this.armillaryHalo.y = this.armillary.y;
        this.armillaryHalo.setAlpha(0.75 + Math.sin(now * 0.0018) * 0.25);
      }
    }
    if (this.sunbeams) {
      this.sunbeams.setAlpha(0.82 + Math.sin(now * 0.0013) * 0.18);
    }

    for (const c of this.clouds) {
      c.baseX += c.speed * dt;
      if (c.baseX > c.widthSpan) c.baseX = -260;
      c.gfx.x = c.baseX;
      c.gfx.y = c.baseY + Math.sin(now * 0.0008 + c.baseX * 0.01) * 5;
    }

    for (const l of this.lanterns) {
      l.container.y = l.baseY + Math.sin(now * 0.0015 + l.phase) * l.bobAmp;
      l.container.rotation = Math.sin(now * 0.0019 + l.phase) * 0.06;
    }

    this.pillarRedrawAccumMs += delta;
    const shouldRedrawPillars = this.pillarRedrawAccumMs >= 33;
    if (shouldRedrawPillars) this.pillarRedrawAccumMs = 0;

    for (const p of this.pillars) {
      p.boostFlashTimer = Math.max(0, p.boostFlashTimer - delta);

      if (!this.updraftsActive) {
        if (shouldRedrawPillars) {
          this.redrawDormantUpdraftRing(p, now);
        }
        continue;
      }

      const dx = Math.abs(playerX - p.x);
      const withinX = dx <= 42;
      const inColumn = playerBottomY <= this.groundY + 8 && playerBottomY >= this.groundY - 460;
      // Only trigger boost on an intentional upward jump (never during horizontal dash or falling!)
      const intentionalJumpAscending = !isDashing && !onFloor && playerBody.velocity.y < -85;
      const ready = now - p.lastBoostMs >= 1300;

      if (withinX && inColumn && intentionalJumpAscending && ready) {
        p.lastBoostMs = now;
        p.boostFlashTimer = 340;
        playerBody.setVelocityY(-685);
        this.spawnUpdraftBurst(p.x, playerBottomY);
        this.redrawUpdraftPillar(p, now, false);
        continue;
      }

      if (shouldRedrawPillars) {
        this.redrawUpdraftPillar(p, now, ready);
      }
    }

    const playerAlt = Math.max(0, this.groundY - playerBottomY);
    const pScale = Phaser.Math.Clamp(1 - playerAlt / 340, 0.42, 1.04);
    const pAlpha = Phaser.Math.Clamp(0.88 - playerAlt / 380, 0.2, 0.88);
    this.playerShadow
      .setPosition(playerX, this.groundY + 5)
      .setScale(pScale, pScale * 0.92)
      .setAlpha(pAlpha);

    const bouncePulse = 0.86 + 0.14 * Math.sin(now * 0.005);
    const baseBounceAlpha = auraBoost ? 0.42 : 0.2;
    const bounceAlpha =
      Phaser.Math.Clamp(baseBounceAlpha - playerAlt / 520, 0.05, baseBounceAlpha) * bouncePulse;
    this.playerBounceGlow
      .setPosition(playerX, this.groundY + 4)
      .setTint(heroThemeColor)
      .setScale(pScale * (auraBoost ? 1.28 : 1.0), pScale * 0.95)
      .setAlpha(bounceAlpha);

    const scrollNorm = Phaser.Math.Clamp(
      cam.worldView.x / Math.max(1, this.worldWidth - vp.width),
      0,
      1
    );
    if (this.bambooLeft) {
      this.bambooLeft.x = vp.left - 18 - scrollNorm * 36;
      this.bambooLeft.y = vp.bottom + 14;
      this.bambooLeft.rotation = Math.sin(now * 0.0014) * 0.022;
    }
    if (this.bambooRight) {
      this.bambooRight.x = vp.right + 18 + (1 - scrollNorm) * 36;
      this.bambooRight.y = vp.bottom + 14;
      this.bambooRight.rotation = Math.sin(now * 0.0016 + 1.4) * 0.024;
    }

    for (const m of this.motes) {
      m.baseX += m.driftX * dt;
      m.baseY += m.driftY * dt;
      if (m.baseY < vp.top + 10 && m.driftY < 0) {
        m.baseY = vp.bottom - 20;
        m.baseX = Phaser.Math.Between(Math.round(vp.left), Math.round(vp.right));
      } else if (m.baseY > vp.bottom + 12 && m.driftY > 0) {
        m.baseY = vp.top - 10;
        m.baseX = Phaser.Math.Between(Math.round(vp.left), Math.round(vp.right));
      }
      if (m.baseX < vp.left - 10) m.baseX = vp.right + 10;
      if (m.baseX > vp.right + 10) m.baseX = vp.left - 10;
      m.dot.setPosition(m.baseX + Math.sin(now * 0.002 + m.phase) * 6, m.baseY);
      m.dot.setAlpha(m.baseAlpha * (0.65 + 0.35 * Math.sin(now * 0.003 + m.phase)));
    }
  }

  private redrawDormantUpdraftRing(p: UpdraftPillar, now: number): void {
    const pulse = 0.65 + 0.35 * Math.sin(now * 0.0025 + p.phase);
    p.columnGfx.clear();
    p.baseRing.clear();
    p.baseRing.lineStyle(1.5, 0x5eead4, 0.16 * pulse);
    p.baseRing.strokeEllipse(0, 0, 82, 22);
  }

  private redrawUpdraftPillar(p: UpdraftPillar, now: number, ready: boolean): void {
    const flashRatio = p.boostFlashTimer / 340;
    const pulse = 0.78 + Math.sin(now * 0.004 + p.phase) * 0.22;
    const baseAlpha = ready ? 0.46 + flashRatio * 0.34 : 0.2;

    p.baseRing.clear();
    const outerR = 52 + flashRatio * 12;
    p.baseRing.fillStyle(0x2dd4bf, ready ? 0.1 + flashRatio * 0.12 : 0.04);
    p.baseRing.fillEllipse(0, 0, outerR * 1.9, outerR * 0.48);
    p.baseRing.lineStyle(2.2, 0x5eead4, baseAlpha);
    p.baseRing.strokeEllipse(0, 0, outerR * 1.95, outerR * 0.5);
    p.baseRing.lineStyle(1.6, 0xfef08a, baseAlpha * 0.8);
    p.baseRing.strokeEllipse(0, 0, 64, 18);

    // Clean flowing wind ribbons only (removed the boxy solid vertical column rectangles!)
    p.columnGfx.clear();
    const colAlpha = (ready ? 0.38 : 0.16) * pulse + flashRatio * 0.42;

    for (let i = 0; i < 5; i++) {
      const t = (now * 0.0012 + i / 5 + p.phase * 0.1) % 1;
      const ry = -t * 235;
      const rx = Math.sin(t * Math.PI * 3.2 + i * 1.25 + p.phase) * 26;
      const rxTop = Math.sin((t + 0.11) * Math.PI * 3.2 + i * 1.25 + p.phase) * 20;
      const segLen = 30 + Math.sin(t * Math.PI) * 28;
      const fade = Math.sin(t * Math.PI);
      const col = i === 0 ? 0xfef08a : i % 2 === 0 ? 0x99f6e4 : 0x2dd4bf;
      p.columnGfx.lineStyle(i % 2 === 0 ? 2.4 : 1.8, col, Math.min(0.88, colAlpha * 1.25 * fade));
      p.columnGfx.lineBetween(rx, ry, rxTop, ry - segLen);
    }
  }

  private spawnUpdraftBurst(x: number, y: number): void {
    const burst = this.scene.add
      .graphics({ x, y })
      .setDepth(16)
      .setBlendMode(Phaser.BlendModes.ADD);
    burst.lineStyle(2.8, 0x5eead4, 0.92);
    burst.strokeEllipse(0, 0, 82, 22);
    burst.lineStyle(1.8, 0xfef08a, 0.88);
    burst.strokeEllipse(0, 0, 54, 15);

    this.scene.tweens.add({
      targets: burst,
      y: y - 74,
      scaleX: 1.5,
      scaleY: 1.3,
      alpha: 0,
      duration: 320,
      ease: 'Cubic.easeOut',
      onComplete: () => burst.destroy(),
    });
  }

  public destroy(): void {
    this.scene.scale.off('resize', this.handleResize);
    for (const obj of this.objects) {
      if (obj && obj.scene) {
        obj.destroy();
      }
    }
    this.objects.length = 0;
    this.clouds.length = 0;
    this.lanterns.length = 0;
    this.pillars.length = 0;
    this.motes.length = 0;
  }
}
