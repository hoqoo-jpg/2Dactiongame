import Phaser from 'phaser';
import { getScreenSpaceViewport } from '../core/DisplayScale';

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
  private readonly objects: Phaser.GameObjects.GameObject[] = [];

  private skyTile!: Phaser.GameObjects.TileSprite;
  private sunbeams!: Phaser.GameObjects.Graphics;
  private armillary: Phaser.GameObjects.Image | null = null;
  private armillaryHalo!: Phaser.GameObjects.Graphics;
  private armillaryBaseY = 230;
  private readonly clouds: CloudWisp[] = [];
  private readonly lanterns: SkyLantern[] = [];

  private medallionGfx!: Phaser.GameObjects.Graphics;
  private readonly pillars: UpdraftPillar[] = [];

  private playerShadow!: Phaser.GameObjects.Image;
  private playerBounceGlow!: Phaser.GameObjects.Image;

  private bambooLeft: Phaser.GameObjects.Image | null = null;
  private bambooRight: Phaser.GameObjects.Image | null = null;
  private vignetteOverlay: Phaser.GameObjects.Image | null = null;
  private readonly motes: AmbientMote[] = [];
  private pillarRedrawAccumMs = 99;

  // B 路線金紅黃昏裂隙 sky mood
  private readonly duskTintTargets: Array<{
    obj: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite;
    duskTint: number;
  }> = [];
  private duskOverlay: Phaser.GameObjects.Rectangle | null = null;
  private duskMode = false;

  constructor(
    scene: Phaser.Scene,
    groundY: number,
    worldWidth = 2400,
    updraftXs: readonly number[] = [760, 1640]
  ) {
    this.scene = scene;
    this.groundY = groundY;
    this.worldWidth = worldWidth;

    this.buildSkyAndSunbeams();
    this.buildArmillaryAndClouds();
    this.buildXuanfangHorizon();
    this.buildTerraceAndMedallions();
    this.buildUpdraftPillars(updraftXs);
    this.buildShadows();
    this.buildForegroundBamboo();
    this.buildAtmosphereAndVignette();

    this.scene.scale.on('resize', this.handleResize);
  }

  private handleResize = (_size: Phaser.Structs.Size): void => {
    const vp = getScreenSpaceViewport(this.scene);
    const viewW = Math.max(1280, vp.width);
    const viewH = Math.max(720, vp.height);

    if (this.skyTile) {
      this.skyTile.setPosition(vp.left - 16, vp.top);
      if (this.scene.textures.exists('stage1_sky_peaks')) {
        this.skyTile.setSize(viewW + 32, 720).setScale(1, Math.max(1, vp.height / 720));
      } else {
        this.skyTile.setSize(viewW + 32, viewH);
      }
    }

    if (this.vignetteOverlay) {
      this.vignetteOverlay
        .setPosition(vp.centerX, vp.centerY)
        .setDisplaySize(vp.width + 8, vp.height + 8);
    }

    if (this.duskOverlay) {
      this.duskOverlay
        .setPosition(vp.centerX, vp.centerY)
        .setSize(vp.width + 80, vp.height + 80);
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

  private redrawSunbeams(vp: { left: number; top: number; width: number; height: number }): void {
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

    if (this.scene.textures.exists('stage1_sky_peaks')) {
      this.skyTile = this.track(
        this.scene.add
          .tileSprite(vp.left - 16, vp.top, viewW + 32, 720, 'stage1_sky_peaks')
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setScale(1, Math.max(1, vp.height / 720))
          .setDepth(-30)
      );
      this.duskTintTargets.push({ obj: this.skyTile, duskTint: 0xff9f78 });
    } else {
      this.skyTile = this.track(
        this.scene.add
          .tileSprite(vp.left - 16, vp.top, viewW + 32, viewH, '__WHITE')
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setTint(0x0b1d2e)
          .setDepth(-30)
      );
    }

    this.sunbeams = this.track(
      this.scene.add.graphics().setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(-28)
    );
    this.redrawSunbeams(vp);
  }

  private buildArmillaryAndClouds(): void {
    this.armillaryBaseY = this.groundY - 392;
    const armX = 1045;

    this.armillaryHalo = this.track(
      this.scene.add
        .graphics({ x: armX, y: this.armillaryBaseY })
        .setScrollFactor(0.2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-25)
    );
    this.armillaryHalo.lineStyle(2, 0xfde68a, 0.24);
    this.armillaryHalo.strokeCircle(0, 0, 152);
    this.armillaryHalo.lineStyle(1.4, 0x2dd4bf, 0.28);
    this.armillaryHalo.strokeCircle(0, 0, 174);

    if (this.scene.textures.exists('stage1_armillary')) {
      this.armillary = this.track(
        this.scene.add
          .image(armX, this.armillaryBaseY, 'stage1_armillary')
          .setScrollFactor(0.18)
          .setScale(0.66)
          .setAlpha(0.78)
          .setDepth(-24)
      );
      this.duskTintTargets.push({ obj: this.armillary, duskTint: 0xffc9a0 });
    }

    // Drifting mist & cloud wisps between far mountains and Xuanfang spires
    for (let i = 0; i < 7; i++) {
      const wSpan = 260 + (i % 3) * 90;
      const g = this.track(
        this.scene.add.graphics().setScrollFactor(0.24).setDepth(-21)
      );
      g.fillStyle(0xe2f7f5, 0.11);
      g.fillEllipse(0, 0, wSpan, 44);
      g.fillStyle(0xfef3c7, 0.07);
      g.fillEllipse(-wSpan * 0.22, -8, wSpan * 0.6, 30);
      g.fillEllipse(wSpan * 0.24, 6, wSpan * 0.55, 26);

      const bx = i * 280;
      const by = this.groundY - 295 + (i % 3) * 52;
      g.setPosition(bx, by);
      this.clouds.push({
        gfx: g,
        baseX: bx,
        baseY: by,
        speed: 9 + (i % 3) * 4.5,
        widthSpan: 1960,
      });
    }
  }

  private buildXuanfangHorizon(): void {
    const horizonBottomY = this.groundY + 36;
    if (this.scene.textures.exists('stage1_xuanfang_city')) {
      const specs = [
        { x: 260, y: horizonBottomY, scaleX: 0.94, scaleY: 0.94, flip: false, depth: -18.2 },
        { x: 1060, y: horizonBottomY + 8, scaleX: 0.96, scaleY: 0.92, flip: true, depth: -18.0 },
        { x: 1860, y: horizonBottomY + 2, scaleX: 0.94, scaleY: 0.94, flip: false, depth: -18.2 },
      ];
      for (const sp of specs) {
        const city = this.track(
          this.scene.add
            .image(sp.x, sp.y, 'stage1_xuanfang_city')
            .setOrigin(0.5, 1)
            .setScale(sp.scaleX, sp.scaleY)
            .setFlipX(sp.flip)
            .setScrollFactor(0.26)
            .setDepth(sp.depth)
        );
        this.duskTintTargets.push({ obj: city, duskTint: 0xd99a82 });
      }
    }

    const mistKey = 'stage1_horizon_mist_v2';
    if (!this.scene.textures.exists(mistKey)) {
      const mTex = this.scene.textures.createCanvas(mistKey, 64, 240);
      if (mTex) {
        const mCtx = mTex.getContext();
        const grad = mCtx.createLinearGradient(0, 0, 0, 240);
        grad.addColorStop(0, 'rgba(242, 226, 194, 0)');
        grad.addColorStop(0.38, 'rgba(242, 226, 194, 0.45)');
        grad.addColorStop(0.68, 'rgba(232, 218, 188, 0.82)');
        grad.addColorStop(1, 'rgba(216, 206, 184, 0.92)');
        mCtx.fillStyle = grad;
        mCtx.fillRect(0, 0, 64, 240);
        mTex.refresh();
      }
    }
    if (this.scene.textures.exists(mistKey)) {
      const mistBand = this.track(
        this.scene.add
          .tileSprite(this.worldWidth / 2, this.groundY - 76, this.worldWidth + 1200, 240, mistKey)
          .setScrollFactor(0.3)
          .setDepth(-16.8)
      );
      this.duskTintTargets.push({ obj: mistBand, duskTint: 0xffab76 });
    }

    // Swaying warm sky lanterns floating over Xuanfang mist valley
    const lanternPositions = [
      { x: 240, y: this.groundY - 260 },
      { x: 460, y: this.groundY - 215 },
      { x: 740, y: this.groundY - 275 },
      { x: 1020, y: this.groundY - 205 },
      { x: 1290, y: this.groundY - 268 },
      { x: 1540, y: this.groundY - 220 },
      { x: 1790, y: this.groundY - 255 },
    ];
    const usePaintedLantern = this.scene.textures.exists('stage1_sky_lantern');
    lanternPositions.forEach((lp, idx) => {
      const container = this.track(
        this.scene.add
          .container(lp.x, lp.y)
          .setScrollFactor(0.45)
          .setDepth(-15)
      );
      const halo = this.scene.add.circle(0, 0, 16, 0xfb923c, 0.2).setBlendMode(Phaser.BlendModes.ADD);
      if (usePaintedLantern) {
        const depthScale = 0.14 + (idx % 3) * 0.045;
        const img = this.scene.add
          .image(0, 0, 'stage1_sky_lantern')
          .setScale(depthScale)
          .setAlpha(0.68 + (idx % 3) * 0.08);
        container.add([halo, img]);
      } else {
        const body = this.scene.add.graphics();
        body.fillStyle(0xdc2626, 0.9);
        body.fillRoundedRect(-5, -8, 10, 14, 3);
        body.fillStyle(0xfef08a, 0.95);
        body.fillRect(-2.5, -5, 5, 7);
        body.lineStyle(1.4, 0xfacc15, 0.9);
        body.lineBetween(-6, -8, 6, -8);
        body.lineBetween(-4, 6, 4, 6);
        body.lineStyle(1, 0xfef08a, 0.7);
        body.lineBetween(0, 6, 0, 13);
        container.add([halo, body]);
      }

      this.lanterns.push({
        container,
        baseY: lp.y,
        phase: idx * 0.95,
        bobAmp: 4.5 + (idx % 3) * 1.8,
      });
    });
  }

  private buildTerraceAndMedallions(): void {
    const padW = this.worldWidth + 160;
    if (this.scene.textures.exists('stage1_terrace_floor')) {
      const terrace = this.track(
        this.scene.add
          .tileSprite(-80, this.groundY - 122, padW, 300, 'stage1_terrace_floor')
          .setOrigin(0, 0)
          .setDepth(-6)
      );
      this.duskTintTargets.push({ obj: terrace, duskTint: 0xf2c6b0 });
    } else {
      this.track(
        this.scene.add
          .rectangle(this.worldWidth / 2, this.groundY + 75, padW, 150, 0x112432, 1)
          .setStrokeStyle(2, 0x2dd4bf, 0.5)
          .setDepth(-6)
      );
    }

    // Engraved Xuanfang Taiji-Bagua stone courtyard medallions
    const centers: number[] = [];
    for (let mx = 480; mx <= this.worldWidth - 340; mx += 720) centers.push(mx);
    if (centers.length === 0) centers.push(Math.round(this.worldWidth * 0.5));
    if (this.scene.textures.exists('stage1_bagua_medallion')) {
      for (const cx of centers) {
        this.track(
          this.scene.add
            .image(cx, this.groundY + 14, 'stage1_bagua_medallion')
            .setDisplaySize(296, 132)
            .setAlpha(0.86)
            .setDepth(-5)
        );
      }
    } else {
      this.medallionGfx = this.track(this.scene.add.graphics().setDepth(-5));
      for (const cx of centers) {
        const cy = this.groundY + 12;
        this.medallionGfx.lineStyle(2.2, 0x2dd4bf, 0.28);
        this.medallionGfx.strokeEllipse(cx, cy, 132 * 2, 132 * 0.56);
        this.medallionGfx.lineStyle(1.8, 0xfacc15, 0.24);
        this.medallionGfx.strokeEllipse(cx, cy, 108 * 2, 108 * 0.56);
        this.medallionGfx.lineStyle(1.3, 0x5eead4, 0.22);
        this.medallionGfx.strokeEllipse(cx, cy, 62 * 2, 62 * 0.56);
      }
    }

    // Carved Mengzhou stone terrace lanterns lining the courtyard balustrade
    if (this.scene.textures.exists('stage1_stone_lantern')) {
      const stoneXs: number[] = [];
      for (let sx = 180; sx <= this.worldWidth - 160; sx += 510) stoneXs.push(sx);
      for (const sx of stoneXs) {
        this.track(
          this.scene.add
            .circle(sx, this.groundY - 96, 26, 0xfef08a, 0.16)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-5)
        );
        this.track(
          this.scene.add
            .image(sx, this.groundY - 40, 'stage1_stone_lantern')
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
          .graphics({ x: px, y: this.groundY + 6 })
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

  private buildForegroundBamboo(): void {
    const vp = getScreenSpaceViewport(this.scene);

    const useSakura = this.scene.textures.exists('stage1_fg_sakura_left');
    if (useSakura) {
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

    // Pre-baked vignette CanvasTexture (zero runtime gradient cost)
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

        const topMist = ctx.createLinearGradient(0, 0, 0, ch * 0.25);
        topMist.addColorStop(0, 'rgba(45, 212, 191, 0.06)');
        topMist.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = topMist;
        ctx.fillRect(0, 0, cw, ch * 0.25);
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

    // Drifting golden, jade, and pale-pink sakura petals/motes
    for (let i = 0; i < 24; i++) {
      const bx = Phaser.Math.Between(Math.round(vp.left), Math.round(vp.right));
      const by = Phaser.Math.Between(Math.round(vp.top + 30), Math.round(vp.bottom - 30));
      const isSakura = i % 3 === 0;
      const isGold = i % 3 === 1;
      const baseAlpha = isSakura
        ? Phaser.Math.FloatBetween(0.45, 0.72)
        : Phaser.Math.FloatBetween(0.24, 0.52);
      const dot = this.track(
        this.scene.add
          .circle(
            bx,
            by,
            isSakura ? Phaser.Math.FloatBetween(2.4, 3.8) : Phaser.Math.FloatBetween(1.6, 3.0),
            isSakura ? 0xffd1e3 : isGold ? 0xfef08a : 0x5eead4,
            baseAlpha
          )
          .setScrollFactor(0)
          .setBlendMode(isSakura ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
          .setDepth(37)
      );
      if (isSakura) dot.setScale(1.4, 0.72);
      this.motes.push({
        dot,
        baseX: bx,
        baseY: by,
        driftX: isSakura ? Phaser.Math.FloatBetween(-24, -10) : Phaser.Math.FloatBetween(-10, 14),
        driftY: isSakura ? Phaser.Math.FloatBetween(14, 28) : Phaser.Math.FloatBetween(-22, -10),
        phase: Math.random() * Math.PI * 2,
        baseAlpha,
      });
    }
  }

  /**
   * 金紅黃昏裂隙 sky mood toggle (idempotent). Screen-space warm wash sits between the far
   * parallax (-18) and gameplay layers, so glowing VFX & telegraphs stay crisp.
   */
  public setDuskMode(on: boolean, durationMs = 900): void {
    if (this.duskMode === on) return;
    this.duskMode = on;

    for (const t of this.duskTintTargets) {
      if (on) {
        t.obj.setTint(t.duskTint);
      } else {
        t.obj.clearTint();
      }
    }

    if (!this.duskOverlay) {
      const vp = getScreenSpaceViewport(this.scene);
      this.duskOverlay = this.track(
        this.scene.add
          .rectangle(vp.centerX, vp.centerY, vp.width + 80, vp.height + 80, 0xb4361a, 1)
          .setScrollFactor(0)
          .setAlpha(0)
          .setDepth(-16.5)
      );
    }
    this.scene.tweens.killTweensOf(this.duskOverlay);
    this.scene.tweens.add({
      targets: this.duskOverlay,
      alpha: on ? 0.2 : 0,
      duration: durationMs,
      ease: 'Sine.easeInOut',
    });
    if (this.sunbeams) {
      this.sunbeams.setVisible(!on);
    }

    // Petals & motes become drifting embers
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const isSakura = i % 3 === 0;
      const isGold = i % 3 === 1;
      const col = on
        ? isSakura
          ? 0xff7a3d
          : isGold
          ? 0xfacc15
          : 0xff9a5a
        : isSakura
        ? 0xffd1e3
        : isGold
        ? 0xfef08a
        : 0x5eead4;
      m.dot.setFillStyle(col, m.dot.fillAlpha);
      if (on && m.driftY > 0) m.driftY = -m.driftY;
      if (!on && isSakura && m.driftY < 0) m.driftY = -m.driftY;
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
    auraBoost = false
  ): void {
    const dt = delta / 1000;
    const cam = this.scene.cameras.main;
    const vp = getScreenSpaceViewport(this.scene);

    // 1. Scroll distant seamless mountain sky
    if (this.skyTile) {
      this.skyTile.tilePositionX = Math.max(0, cam.worldView.x) * 0.08;
    }

    // 2. Rotate & bob celestial armillary sphere + shimmer sunbeams
    if (this.armillary) {
      this.armillary.rotation += 0.00018 * delta;
      this.armillary.y = this.armillaryBaseY + Math.sin(now * 0.0011) * 8;
      this.armillaryHalo.y = this.armillary.y;
      this.armillaryHalo.setAlpha(0.75 + Math.sin(now * 0.0018) * 0.25);
    }
    if (this.sunbeams) {
      this.sunbeams.setAlpha(0.82 + Math.sin(now * 0.0013) * 0.18);
    }

    // 3. Drift cloud wisps
    for (const c of this.clouds) {
      c.baseX += c.speed * dt;
      if (c.baseX > c.widthSpan) c.baseX = -260;
      c.gfx.x = c.baseX;
      c.gfx.y = c.baseY + Math.sin(now * 0.0008 + c.baseX * 0.01) * 5;
    }

    // 4. Gently sway sky lanterns
    for (const l of this.lanterns) {
      l.container.y = l.baseY + Math.sin(now * 0.0015 + l.phase) * l.bobAmp;
      l.container.rotation = Math.sin(now * 0.0019 + l.phase) * 0.06;
    }

    // 5. Animate & check 巡霄環上升氣流柱 (airborne/jumping only, 1200ms cooldown)
    this.pillarRedrawAccumMs += delta;
    const shouldRedrawPillars = this.pillarRedrawAccumMs >= 33;
    if (shouldRedrawPillars) this.pillarRedrawAccumMs = 0;

    for (const p of this.pillars) {
      p.boostFlashTimer = Math.max(0, p.boostFlashTimer - delta);
      const dx = Math.abs(playerX - p.x);
      const withinX = dx <= 54;
      const inColumn = playerBottomY <= this.groundY + 12 && playerBottomY >= this.groundY - 460;
      const airborneOrAscending = !onFloor || playerBody.velocity.y < -40;
      const ready = now - p.lastBoostMs >= 1200;

      if (withinX && inColumn && airborneOrAscending && ready) {
        p.lastBoostMs = now;
        p.boostFlashTimer = 340;
        playerBody.setVelocityY(-690);
        this.spawnUpdraftBurst(p.x, playerBottomY);
        this.redrawUpdraftPillar(p, now, false);
        continue;
      }

      if (shouldRedrawPillars) {
        this.redrawUpdraftPillar(p, now, ready);
      }
    }

    // 6. Update dynamic L2 soft AO contact shadow + elemental ground bounce light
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

    // 7. Gentle foreground bamboo parallax drift & wind sway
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

    // 8. Drifting foreground motes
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
      m.dot.setPosition(
        m.baseX + Math.sin(now * 0.002 + m.phase) * 6,
        m.baseY
      );
      m.dot.setAlpha(m.baseAlpha * (0.65 + 0.35 * Math.sin(now * 0.003 + m.phase)));
    }
  }

  private redrawUpdraftPillar(p: UpdraftPillar, now: number, ready: boolean): void {
    const flashRatio = p.boostFlashTimer / 340;
    const pulse = 0.78 + Math.sin(now * 0.004 + p.phase) * 0.22;
    const baseAlpha = ready ? 0.56 + flashRatio * 0.36 : 0.24;

    // Ground ring emitter (explicit ellipse geometry, zero matrix stack)
    p.baseRing.clear();
    const outerR = 58 + flashRatio * 14;
    p.baseRing.fillStyle(0x2dd4bf, ready ? 0.14 + flashRatio * 0.14 : 0.06);
    p.baseRing.fillEllipse(0, 0, outerR * 1.95, outerR * 0.54);
    p.baseRing.lineStyle(2.8, 0x5eead4, baseAlpha);
    p.baseRing.strokeEllipse(0, 0, outerR * 2, outerR * 0.56);
    p.baseRing.lineStyle(2, 0xfef08a, baseAlpha * 0.88);
    p.baseRing.strokeEllipse(0, 0, 36 * 2, 36 * 0.56);
    p.baseRing.lineStyle(1.4, 0x99f6e4, baseAlpha * 0.72);
    p.baseRing.strokeEllipse(0, 0, 72 * 2, 72 * 0.56);

    // Stacked translucent additive vertical air column (zero blur)
    p.columnGfx.clear();
    const colAlpha = (ready ? 0.42 : 0.18) * pulse + flashRatio * 0.45;
    p.columnGfx.fillStyle(0x2dd4bf, colAlpha * 0.16);
    p.columnGfx.fillRect(-34, -245, 68, 245);
    p.columnGfx.fillStyle(0x5eead4, colAlpha * 0.2);
    p.columnGfx.fillRect(-20, -255, 40, 255);
    p.columnGfx.fillStyle(0xccfbf1, colAlpha * 0.22);
    p.columnGfx.fillRect(-8, -260, 16, 260);

    // 6 ascending helical cyan/gold wind ribbons
    for (let i = 0; i < 6; i++) {
      const t = (now * 0.0013 + i / 6 + p.phase * 0.1) % 1;
      const ry = -t * 245;
      const rx = Math.sin(t * Math.PI * 3.4 + i * 1.15 + p.phase) * 30;
      const rxTop = Math.sin((t + 0.12) * Math.PI * 3.4 + i * 1.15 + p.phase) * 24;
      const segLen = 34 + Math.sin(t * Math.PI) * 32;
      const fade = Math.sin(t * Math.PI);
      const col = i === 0 || i === 3 ? 0xfef08a : i % 2 === 0 ? 0x99f6e4 : 0x2dd4bf;
      p.columnGfx.lineStyle(i % 2 === 0 ? 2.8 : 2.0, col, Math.min(0.95, colAlpha * 1.35 * fade));
      p.columnGfx.lineBetween(rx, ry, rxTop, ry - segLen);
    }

    // Floating concentric guide chevron rings
    for (let r = 0; r < 2; r++) {
      const ringT = (now * 0.0016 + r * 0.5 + p.phase * 0.2) % 1;
      const ringY = -ringT * 225;
      const ringRadius = 46 - ringT * 14;
      const ringFade = Math.sin(ringT * Math.PI) * colAlpha * 1.35;
      p.columnGfx.lineStyle(2.4, r === 0 ? 0x99f6e4 : 0x5eead4, Math.min(0.92, ringFade));
      p.columnGfx.strokeEllipse(0, ringY, ringRadius * 2, ringRadius * 0.56);
    }
  }

  private spawnUpdraftBurst(x: number, y: number): void {
    const burst = this.scene.add
      .graphics({ x, y })
      .setDepth(16)
      .setBlendMode(Phaser.BlendModes.ADD);
    burst.lineStyle(3, 0x5eead4, 0.95);
    burst.strokeEllipse(0, 0, 84, 24);
    burst.lineStyle(2, 0xfef08a, 0.9);
    burst.strokeEllipse(0, 0, 56, 16);

    this.scene.tweens.add({
      targets: burst,
      y: y - 76,
      scaleX: 1.55,
      scaleY: 1.35,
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
    this.duskTintTargets.length = 0;
    this.duskOverlay = null;
    this.clouds.length = 0;
    this.lanterns.length = 0;
    this.pillars.length = 0;
    this.motes.length = 0;
  }
}
