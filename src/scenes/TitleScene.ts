import Phaser from 'phaser';
import { drawCosmicBackdrop } from '../ui/FusionUI';
import { uiSound } from '../core/SoundManager';
import { FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';

interface PetalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  swayPhase: number;
  swaySpeed: number;
  alpha: number;
  color: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  speed: number;
  color: number;
  maxAlpha: number;
}

interface ShootingStar {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

const COVER_W = 1344;
const COVER_H = 756;
const VIGNETTE_TEX_KEY = 'title_cover_bottom_vignette_v1';

export class TitleScene extends Phaser.Scene {
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private backdropImg: Phaser.GameObjects.Image | null = null;
  private vignetteImg: Phaser.GameObjects.Image | null = null;
  private liveFxGfx!: Phaser.GameObjects.Graphics;
  private lightGlowGfx!: Phaser.GameObjects.Graphics;
  private uiRoot!: Phaser.GameObjects.Container;
  private pressPromptText!: Phaser.GameObjects.Text;
  private moonArcGfx!: Phaser.GameObjects.Graphics;
  private centerStarGfx!: Phaser.GameObjects.Graphics;

  private elapsedSec = 0;
  private baseCoverScale = 1;
  private transitioning = false;
  private petals: PetalParticle[] = [];
  private motes: AmbientMote[] = [];
  private star: ShootingStar = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    length: 120,
    life: 0,
    maxLife: 0.7,
  };
  private nextStarDelay = 2.6;

  constructor() {
    super('TitleScene');
  }

  create(): void {
    const { width, height } = this.scale;
    this.elapsedSec = 0;
    this.transitioning = false;
    this.nextStarDelay = 2.2;
    this.star.active = false;

    // 1. Living Painting base illustration (textless Mengzhou x Astral Express)
    const coverKey = this.textures.exists('ui_bg_title_cover')
      ? 'ui_bg_title_cover'
      : this.textures.exists('ui_bg_hub_cosmos')
        ? 'ui_bg_hub_cosmos'
        : null;

    this.backdropGfx = this.add.graphics().setDepth(-10);
    if (coverKey) {
      this.backdropImg = this.add.image(width / 2, height / 2, coverKey).setDepth(-8);
    } else {
      this.backdropImg = null;
    }

    // 2. Seamless vertical gradient scrim (single CanvasTexture, zero hard seam)
    this.ensureBottomVignetteTexture();
    this.vignetteImg = this.add
      .image(width / 2, height / 2, VIGNETTE_TEX_KEY)
      .setDepth(-4)
      .setOrigin(0.5);

    // 3. Additive light glints (Mengzhou dawn sunbeam & Astral Express headlight glint)
    this.lightGlowGfx = this.add.graphics().setDepth(-3).setBlendMode(Phaser.BlendModes.ADD);

    // 4. Living Painting particle canvas (drifting sakura petals, jade/astral motes, shooting stars)
    this.liveFxGfx = this.add.graphics().setDepth(-2);
    this.initLivingParticles(width, height);

    // 5. Fullscreen click-anywhere zone behind buttons (keeps buttons interactive above it)
    const bgTapZone = this.add
      .zone(width / 2, height / 2, width, height)
      .setDepth(1)
      .setInteractive({ useHandCursor: true });
    bgTapZone.on('pointerdown', () => {
      this.enterScene('HubScene');
    });

    // 6. Sleek 2026 WuWa x HSR Title Emblem & Glassmorphic Bottom Menu (1280x720 virtual space)
    this.uiRoot = this.add.container(width / 2, height / 2).setDepth(10);
    this.buildTitleEmblemAndMenu();

    this.layout(width, height);

    const onResize = (sz: Phaser.Structs.Size) => {
      bgTapZone.setPosition(sz.width / 2, sz.height / 2).setSize(sz.width, sz.height);
      const hitArea = bgTapZone.input?.hitArea as Phaser.Geom.Rectangle | undefined;
      hitArea?.setSize(sz.width, sz.height);
      this.layout(sz.width, sz.height);
    };

    const onAnyKey = (ev: KeyboardEvent) => {
      if (ev.repeat) return;
      if (ev.key === 'F5' || ev.key === 'F12' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      this.enterScene('HubScene');
    };

    this.scale.on('resize', onResize);
    this.input.keyboard?.on('keydown', onAnyKey);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
      this.input.keyboard?.off('keydown', onAnyKey);
      this.petals = [];
      this.motes = [];
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsedSec += dt;

    const w = this.scale.width;
    const h = this.scale.height;

    // 1. Subtle Living Painting camera breath & gentle horizontal pan
    if (this.backdropImg) {
      const breath = 1.032 + Math.sin(this.elapsedSec * 0.42) * 0.013;
      const panX = Math.sin(this.elapsedSec * 0.28) * 9;
      const panY = Math.cos(this.elapsedSec * 0.22) * 4;
      this.backdropImg
        .setPosition(w / 2 + panX, h / 2 + panY)
        .setScale(this.baseCoverScale * breath);
    }

    // 2. Additive dawn glow & Astral Express headlight glint synced to cover space
    this.drawLivingLights(w, h);

    // 3. Update & render drifting sakura petals, dual-world motes, and shooting stars
    this.updateAndDrawParticles(dt, w, h);

    // 4. Subtle title emblem breathing (crescent + center star + prompt pulse)
    if (this.pressPromptText) {
      this.pressPromptText.setAlpha(0.62 + 0.36 * (0.5 + 0.5 * Math.sin(this.elapsedSec * 2.4)));
    }
    if (this.moonArcGfx) {
      this.moonArcGfx.setAlpha(0.76 + 0.22 * Math.sin(this.elapsedSec * 1.5));
    }
    if (this.centerStarGfx) {
      const starPulse = 0.94 + 0.1 * Math.sin(this.elapsedSec * 2.8);
      this.centerStarGfx.setScale(starPulse);
    }
  }

  private ensureBottomVignetteTexture(): void {
    if (this.textures.exists(VIGNETTE_TEX_KEY)) return;
    const canvasTex = this.textures.createCanvas(VIGNETTE_TEX_KEY, 16, 256);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, 'rgba(5, 10, 22, 0.10)');
    grad.addColorStop(0.48, 'rgba(5, 10, 22, 0.04)');
    grad.addColorStop(0.66, 'rgba(5, 11, 24, 0.34)');
    grad.addColorStop(0.84, 'rgba(4, 9, 20, 0.62)');
    grad.addColorStop(1.0, 'rgba(3, 7, 16, 0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    canvasTex.refresh();
  }

  private buildTitleEmblemAndMenu(): void {
    const titleY = 166;

    // Minimal luminous crescent arc behind center of title (matching v2 reference)
    this.moonArcGfx = this.add.graphics();
    this.moonArcGfx.lineStyle(2.2, 0xe2f6ff, 0.85);
    this.moonArcGfx.beginPath();
    this.moonArcGfx.arc(0, titleY + 12, 74, Phaser.Math.DegToRad(-112), Phaser.Math.DegToRad(118), false);
    this.moonArcGfx.strokePath();
    this.moonArcGfx.lineStyle(5, 0x38bdf8, 0.22);
    this.moonArcGfx.beginPath();
    this.moonArcGfx.arc(0, titleY + 12, 74, Phaser.Math.DegToRad(-104), Phaser.Math.DegToRad(110), false);
    this.moonArcGfx.strokePath();

    // Fine horizontal cyan-white resonance light beam under title
    const beamGfx = this.add.graphics();
    beamGfx.lineStyle(1.4, 0x99f6e4, 0.68);
    beamGfx.lineBetween(-310, titleY + 34, 310, titleY + 34);
    beamGfx.lineStyle(4, 0x38f2d1, 0.16);
    beamGfx.lineBetween(-250, titleY + 34, 250, titleY + 34);
    this.uiRoot.add([this.moonArcGfx, beamGfx]);

    // Pure luminous white modern serif title (left half + 4-point star + right half)
    const leftTitle = this.add
      .text(-138, titleY, '星潮共鳴', {
        fontFamily: FONT_TITLE,
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#f8fdff',
        stroke: '#0a1c33',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setShadow(0, 2, '#38bdf8', 10, false, true);

    const rightTitle = this.add
      .text(138, titleY, '雙界戰記', {
        fontFamily: FONT_TITLE,
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#f8fdff',
        stroke: '#0a1c33',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setShadow(0, 2, '#60a5fa', 10, false, true);

    // Center radiant 4-point star separator
    this.centerStarGfx = this.add.graphics().setPosition(0, titleY + 1);
    this.drawFourPointStar(this.centerStarGfx, 0, 0, 18, 4.2, 0xffffff, 0.96);
    this.drawFourPointStar(this.centerStarGfx, 0, 0, 25, 6, 0x5eead4, 0.32);

    // Crisp tracked English subtitle
    const subTag = this.add
      .text(0, titleY + 50, 'WUTHERING WAVES  ×  HONKAI: STAR RAIL', {
        fontFamily: FONT_MONO,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2f1ff',
        letterSpacing: 3.5,
      })
      .setOrigin(0.5)
      .setAlpha(0.92);

    // Breathing Press Any Button prompt
    this.pressPromptText = this.add
      .text(0, titleY + 96, 'PRESS ANY BUTTON · 點擊開始', {
        fontFamily: FONT_UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#f8fafc',
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    this.uiRoot.add([leftTitle, rightTitle, this.centerStarGfx, subTag, this.pressPromptText]);

    // Three sleek glassmorphic hairline pill buttons matching v2 cover reference
    const btnY = titleY + 144;
    const btnGap = 152;
    const startBtn = this.createGlassTitleButton(-btnGap, btnY, 134, 38, '開始冒險', () => {
      this.enterScene('HubScene');
    });
    const rosterBtn = this.createGlassTitleButton(0, btnY, 134, 38, '雙人編隊', () => {
      this.enterScene('HubScene');
    });
    const battleBtn = this.createGlassTitleButton(btnGap, btnY, 134, 38, '快速戰場', () => {
      this.enterScene('BattleScene');
    });

    this.uiRoot.add([startBtn, rosterBtn, battleBtn]);
  }

  private createGlassTitleButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    onClick: () => void
  ): Phaser.GameObjects.Container {
    const container = this.add.container(x, y);
    const bg = this.add.graphics();

    const drawState = (hovered: boolean) => {
      bg.clear();
      bg.fillStyle(hovered ? 0x162944 : 0x091324, hovered ? 0.82 : 0.62);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      bg.lineStyle(1.3, hovered ? 0x7dd3fc : 0xcbd5e1, hovered ? 0.92 : 0.48);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
      if (hovered) {
        bg.lineStyle(1, 0x5eead4, 0.35);
        bg.strokeRoundedRect(-w / 2 + 2.5, -h / 2 + 2.5, w - 5, h - 5, 6);
      }
    };
    drawState(false);

    const text = this.add
      .text(0, 0, label, {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f1f5f9',
        letterSpacing: 1.5,
      })
      .setOrigin(0.5);

    const hit = this.add
      .zone(0, 0, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      drawState(true);
      text.setColor('#ffffff');
    });
    hit.on('pointerout', () => {
      drawState(false);
      text.setColor('#f1f5f9');
      container.setScale(1);
    });
    hit.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      container.setScale(0.95);
    });
    hit.on('pointerup', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      container.setScale(1);
      onClick();
    });

    container.add([bg, text, hit]);
    return container;
  }

  private drawFourPointStar(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    outerR: number,
    innerR: number,
    color: number,
    alpha: number
  ): void {
    g.fillStyle(color, alpha);
    g.fillPoints(
      [
        new Phaser.Geom.Point(cx, cy - outerR),
        new Phaser.Geom.Point(cx + innerR, cy - innerR),
        new Phaser.Geom.Point(cx + outerR * 0.78, cy),
        new Phaser.Geom.Point(cx + innerR, cy + innerR),
        new Phaser.Geom.Point(cx, cy + outerR),
        new Phaser.Geom.Point(cx - innerR, cy + innerR),
        new Phaser.Geom.Point(cx - outerR * 0.78, cy),
        new Phaser.Geom.Point(cx - innerR, cy - innerR),
      ],
      true
    );
  }

  private initLivingParticles(w: number, h: number): void {
    this.petals = [];
    for (let i = 0; i < 16; i++) {
      this.petals.push({
        x: Phaser.Math.FloatBetween(-w * 0.1, w * 1.05),
        y: Phaser.Math.FloatBetween(h * 0.38, h * 1.02),
        vx: Phaser.Math.FloatBetween(22, 54),
        vy: Phaser.Math.FloatBetween(-16, 10),
        size: Phaser.Math.FloatBetween(3.8, 7.6),
        rot: Phaser.Math.FloatBetween(0, Math.PI * 2),
        vRot: Phaser.Math.FloatBetween(-1.6, 1.6),
        swayPhase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        swaySpeed: Phaser.Math.FloatBetween(1.4, 2.8),
        alpha: Phaser.Math.FloatBetween(0.45, 0.88),
        color: i % 3 === 0 ? 0xffe4ec : 0xf9a8d4,
      });
    }

    this.motes = [];
    for (let i = 0; i < 34; i++) {
      const isLeftRealm = i < 16;
      this.motes.push({
        x: isLeftRealm ? Phaser.Math.FloatBetween(0, w * 0.56) : Phaser.Math.FloatBetween(w * 0.48, w),
        y: Phaser.Math.FloatBetween(0, h),
        vx: isLeftRealm ? Phaser.Math.FloatBetween(3, 12) : Phaser.Math.FloatBetween(-6, 6),
        vy: isLeftRealm ? Phaser.Math.FloatBetween(-18, -6) : Phaser.Math.FloatBetween(-8, 8),
        radius: Phaser.Math.FloatBetween(1.2, 2.8),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        speed: Phaser.Math.FloatBetween(1.2, 3.2),
        color: isLeftRealm ? (i % 2 === 0 ? 0x5eead4 : 0xfef08a) : i % 3 === 0 ? 0x93c5fd : 0xffffff,
        maxAlpha: isLeftRealm ? 0.65 : 0.85,
      });
    }
  }

  private drawLivingLights(w: number, h: number): void {
    const g = this.lightGlowGfx;
    g.clear();
    if (!this.backdropImg) return;

    const imgX = this.backdropImg.x;
    const imgY = this.backdropImg.y;
    const imgW = COVER_W * this.backdropImg.scaleX;
    const imgH = COVER_H * this.backdropImg.scaleY;

    // Warm golden dawn sun pulse behind Xuanfang double rings (relative 0.405, 0.255)
    const sunX = imgX + (0.405 - 0.5) * imgW;
    const sunY = imgY + (0.255 - 0.5) * imgH;
    const dawnPulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * 0.9);
    g.fillStyle(0xfde68a, 0.08 + dawnPulse * 0.06);
    g.fillCircle(sunX, sunY, Math.min(w, h) * (0.14 + dawnPulse * 0.02));
    g.fillStyle(0xfffbeb, 0.12 + dawnPulse * 0.08);
    g.fillCircle(sunX, sunY, Math.min(w, h) * 0.045);

    // Astral Express headlight glint & subtle flare (relative 0.852, 0.175)
    const lampX = imgX + (0.852 - 0.5) * imgW;
    const lampY = imgY + (0.175 - 0.5) * imgH;
    const lampPulse = 0.6 + 0.4 * Math.sin(this.elapsedSec * 3.1);
    g.fillStyle(0xfffbeb, 0.28 + lampPulse * 0.22);
    g.fillCircle(lampX, lampY, 10 + lampPulse * 5);
    this.drawFourPointStar(g, lampX, lampY, 26 + lampPulse * 10, 2.4, 0xfef3c7, 0.55 + lampPulse * 0.3);
  }

  private updateAndDrawParticles(dt: number, w: number, h: number): void {
    const g = this.liveFxGfx;
    g.clear();

    // 1. Ambient jade motes (left) & twinkling stars (right)
    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.phase += m.speed * dt;
      if (m.y < -10) m.y = h + 10;
      if (m.y > h + 10) m.y = -10;
      if (m.x < -10) m.x = w + 10;
      if (m.x > w + 10) m.x = -10;

      const alpha = m.maxAlpha * (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(m.phase)));
      g.fillStyle(m.color, alpha);
      g.fillCircle(m.x, m.y, m.radius);
    }

    // 2. Drifting pink sakura petals crossing from Mengzhou blossoms into the starry void
    for (const p of this.petals) {
      p.swayPhase += p.swaySpeed * dt;
      p.x += (p.vx + Math.sin(p.swayPhase) * 10) * dt;
      p.y += (p.vy + Math.cos(p.swayPhase * 0.8) * 14) * dt;
      p.rot += p.vRot * dt;

      if (p.x > w + 24 || p.y < -24 || p.y > h + 24) {
        p.x = Phaser.Math.FloatBetween(-24, w * 0.28);
        p.y = Phaser.Math.FloatBetween(h * 0.58, h * 1.02);
      }

      const rx = p.size;
      const ry = p.size * (0.42 + 0.35 * Math.abs(Math.sin(p.rot)));
      const cos = Math.cos(p.rot);
      const sin = Math.sin(p.rot);
      const pts = [
        new Phaser.Geom.Point(p.x + cos * rx, p.y + sin * rx),
        new Phaser.Geom.Point(p.x - sin * ry, p.y + cos * ry),
        new Phaser.Geom.Point(p.x - cos * rx, p.y - sin * rx),
        new Phaser.Geom.Point(p.x + sin * ry, p.y - cos * ry),
      ];
      g.fillStyle(p.color, p.alpha);
      g.fillPoints(pts, true);
    }

    // 3. Occasional crisp shooting star across the right cosmic sky
    if (!this.star.active) {
      this.nextStarDelay -= dt;
      if (this.nextStarDelay <= 0) {
        this.star.active = true;
        this.star.x = Phaser.Math.FloatBetween(w * 0.62, w * 0.96);
        this.star.y = Phaser.Math.FloatBetween(h * 0.04, h * 0.26);
        this.star.vx = -Phaser.Math.FloatBetween(520, 760);
        this.star.vy = Phaser.Math.FloatBetween(180, 320);
        this.star.length = Phaser.Math.FloatBetween(90, 145);
        this.star.life = 0;
        this.star.maxLife = 0.58;
        this.nextStarDelay = Phaser.Math.FloatBetween(4.2, 7.4);
      }
    } else {
      this.star.life += dt;
      this.star.x += this.star.vx * dt;
      this.star.y += this.star.vy * dt;
      const progress = this.star.life / this.star.maxLife;
      if (progress >= 1) {
        this.star.active = false;
      } else {
        const fade = Math.sin(progress * Math.PI);
        const speed = Math.hypot(this.star.vx, this.star.vy) || 1;
        const tx = this.star.x - (this.star.vx / speed) * this.star.length;
        const ty = this.star.y - (this.star.vy / speed) * this.star.length;
        g.lineStyle(2, 0xe0f2fe, 0.82 * fade);
        g.lineBetween(this.star.x, this.star.y, tx, ty);
        g.fillStyle(0xffffff, 0.95 * fade);
        g.fillCircle(this.star.x, this.star.y, 2.4);
      }
    }
  }

  private enterScene(target: 'HubScene' | 'BattleScene'): void {
    if (this.transitioning) return;
    this.transitioning = true;
    uiSound.unlock();
    uiSound.playSortieLaunch();
    this.cameras.main.flash(140, 190, 245, 240);
    this.cameras.main.fadeOut(240, 4, 8, 18);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      setTimeout(() => {
        this.scene.start(target);
      }, 0);
    });
  }

  private layout(w: number, h: number): void {
    if (this.backdropImg) {
      this.baseCoverScale = Math.max(w / COVER_W, h / COVER_H);
      this.backdropImg.setPosition(w / 2, h / 2).setScale(this.baseCoverScale * 1.032);
      this.backdropGfx.clear();
    } else {
      drawCosmicBackdrop(this.backdropGfx, w, h);
    }

    if (this.vignetteImg) {
      this.vignetteImg.setPosition(w / 2, h / 2).setDisplaySize(w + 80, h + 80);
    }

    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
  }
}
