import Phaser from 'phaser';

export interface HitSparkColors {
  primary: number;
  secondary: number;
}

export interface HitBurstOptions {
  guarded?: boolean;
  scale?: number;
}

export interface HollowShockwaveOptions {
  segments?: number;
  durationMs?: number;
  depth?: number;
  shards?: number;
}

const TEX_STAR4 = 'vfx_pt_star4';
const TEX_SPARK = 'vfx_pt_spark';
const TEX_DIAMOND = 'vfx_pt_diamond';
const TEX_SMOKE = 'vfx_pt_smoke';
const TEX_GLINT = 'vfx_pt_slash_glint';
const TEX_RING = 'vfx_pt_hollow_ring';

/**
 * Generates crisp, zero-blur high-resolution procedural particle textures once per game session.
 * Designed to match CC0 Kenney-style alpha particle sheets while staying 100% crisp on
 * Vanillaware painterly art without runtime shadowBlur or postFX.addGlow.
 */
export function ensureImpactParticleTextures(scene: Phaser.Scene): void {
  const textures = scene.textures;

  if (!textures.exists(TEX_STAR4)) {
    const tex = textures.createCanvas(TEX_STAR4, 128, 128);
    if (tex) {
      const ctx = tex.getContext();
      const cx = 64;
      const cy = 64;

      // Soft luminous halo behind core
      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
      halo.addColorStop(0, 'rgba(255,255,255,0.92)');
      halo.addColorStop(0.35, 'rgba(255,255,255,0.38)');
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();

      // Sharp 4-point anime star flare
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx, 4);
      ctx.quadraticCurveTo(cx + 8, cy - 8, 124, cy);
      ctx.quadraticCurveTo(cx + 8, cy + 8, cx, 124);
      ctx.quadraticCurveTo(cx - 8, cy + 8, 4, cy);
      ctx.quadraticCurveTo(cx - 8, cy - 8, cx, 4);
      ctx.closePath();
      ctx.fill();
      tex.refresh();
    }
  }

  if (!textures.exists(TEX_SPARK)) {
    const tex = textures.createCanvas(TEX_SPARK, 96, 32);
    if (tex) {
      const ctx = tex.getContext();
      // Tapered high-speed needle streak pointing right (+X)
      const grad = ctx.createLinearGradient(4, 16, 92, 16);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
      grad.addColorStop(0.82, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(4, 16);
      ctx.quadraticCurveTo(56, 7, 92, 16);
      ctx.quadraticCurveTo(56, 25, 4, 16);
      ctx.closePath();
      ctx.fill();

      // Hot inner white core line
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(30, 16);
      ctx.quadraticCurveTo(64, 12.5, 90, 16);
      ctx.quadraticCurveTo(64, 19.5, 30, 16);
      ctx.closePath();
      ctx.fill();
      tex.refresh();
    }
  }

  if (!textures.exists(TEX_DIAMOND)) {
    const tex = textures.createCanvas(TEX_DIAMOND, 64, 64);
    if (tex) {
      const ctx = tex.getContext();
      // Crisp faceted diamond shard
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(32, 4);
      ctx.lineTo(50, 32);
      ctx.lineTo(32, 60);
      ctx.lineTo(14, 32);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(32, 12);
      ctx.lineTo(42, 32);
      ctx.lineTo(32, 52);
      ctx.lineTo(22, 32);
      ctx.closePath();
      ctx.fill();
      tex.refresh();
    }
  }

  if (!textures.exists(TEX_SMOKE)) {
    const tex = textures.createCanvas(TEX_SMOKE, 128, 128);
    if (tex) {
      const ctx = tex.getContext();
      // Multi-lobe soft cloud puff (layered radial gradients, zero blur filter)
      const lobes: Array<[number, number, number, number]> = [
        [64, 66, 46, 0.55],
        [46, 62, 34, 0.45],
        [82, 62, 34, 0.45],
        [64, 48, 34, 0.5],
      ];
      for (const [lx, ly, lr, alpha] of lobes) {
        const g = ctx.createRadialGradient(lx, ly, lr * 0.12, lx, ly, lr);
        g.addColorStop(0, `rgba(255,255,255,${alpha})`);
        g.addColorStop(0.58, `rgba(241,245,249,${alpha * 0.55})`);
        g.addColorStop(1, 'rgba(226,232,240,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fill();
      }
      tex.refresh();
    }
  }

  if (!textures.exists(TEX_GLINT)) {
    const tex = textures.createCanvas(TEX_GLINT, 192, 32);
    if (tex) {
      const ctx = tex.getContext();
      const g = ctx.createLinearGradient(0, 16, 192, 16);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.22, 'rgba(255,255,255,0.65)');
      g.addColorStop(0.5, 'rgba(255,255,255,1)');
      g.addColorStop(0.78, 'rgba(255,255,255,0.65)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(2, 16);
      ctx.quadraticCurveTo(96, 6, 190, 16);
      ctx.quadraticCurveTo(96, 26, 2, 16);
      ctx.closePath();
      ctx.fill();
      tex.refresh();
    }
  }

  if (!textures.exists(TEX_RING)) {
    const tex = textures.createCanvas(TEX_RING, 128, 128);
    if (tex) {
      const ctx = tex.getContext();
      const cx = 64;
      const cy = 64;
      // Crisp hollow ring with transparent center (0–68% completely clear)
      const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, 62);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.32, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.6, 'rgba(255,255,255,1)');
      g.addColorStop(0.84, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 62, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }
}

/**
 * Reusable high-performance combat impact & shockwave VFX engine built on Phaser 3
 * native ParticleEmitters + zero-blur 3-layer geometric primitives.
 */
export class ImpactVfxSystem {
  private readonly scene: Phaser.Scene;
  private readonly sparkEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly diamondEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly dustEmitter: Phaser.GameObjects.Particles.ParticleEmitter;

  // Ephemeral emission parameters updated right before each synchronous explode() call
  private sparkBaseAngleDeg = 0;
  private sparkSpreadDeg = 55;
  private sparkSpeedMin = 210;
  private sparkSpeedMax = 480;
  private sparkScaleStart = 0.65;

  private diamondSpeedMin = 150;
  private diamondSpeedMax = 380;
  private diamondScaleStart = 0.42;

  private dustSpread = 68;

  /** Recycled additive flare images (star / glint / ring) — avoids per-hit alloc + GC. */
  private readonly imagePool: Phaser.GameObjects.Image[] = [];
  /** Recycled shockwave Graphics (redrawn on acquire, never destroyed mid-battle). */
  private readonly gfxPool: Phaser.GameObjects.Graphics[] = [];

  private acquireImage(x: number, y: number, texKey: string): Phaser.GameObjects.Image {
    const img = this.imagePool.pop() ?? this.scene.add.image(x, y, texKey);
    return img
      .setTexture(texKey)
      .setPosition(x, y)
      .setActive(true)
      .setVisible(true)
      .setAlpha(1)
      .setScale(1)
      .setAngle(0)
      .clearTint()
      .setBlendMode(Phaser.BlendModes.ADD);
  }

  private releaseImage(img: Phaser.GameObjects.Image): void {
    if (!img.scene) return;
    img.setActive(false).setVisible(false);
    this.imagePool.push(img);
  }

  private acquireGfx(x: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.gfxPool.pop() ?? this.scene.add.graphics();
    g.clear();
    return g
      .setPosition(x, y)
      .setActive(true)
      .setVisible(true)
      .setAlpha(1)
      .setScale(1)
      .setRotation(0)
      .setBlendMode(Phaser.BlendModes.ADD);
  }

  private releaseGfx(g: Phaser.GameObjects.Graphics): void {
    if (!g.scene) return;
    g.clear();
    g.setActive(false).setVisible(false);
    this.gfxPool.push(g);
  }

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    ensureImpactParticleTextures(scene);

    this.sparkEmitter = scene.add
      .particles(0, 0, TEX_SPARK, {
        emitting: false,
        lifespan: { min: 170, max: 300 },
        angle: {
          onEmit: () =>
            this.sparkBaseAngleDeg +
            Phaser.Math.FloatBetween(-this.sparkSpreadDeg, this.sparkSpreadDeg),
        },
        speed: {
          onEmit: () => Phaser.Math.FloatBetween(this.sparkSpeedMin, this.sparkSpeedMax),
        },
        scaleX: {
          onEmit: () => this.sparkScaleStart * Phaser.Math.FloatBetween(0.75, 1.25),
          onUpdate: (_p, _k, t, value) => value * (1 - t * 0.72),
        },
        scaleY: {
          onEmit: () => this.sparkScaleStart * Phaser.Math.FloatBetween(0.65, 1.05),
          onUpdate: (_p, _k, t, value) => value * (1 - t * 0.85),
        },
        alpha: { start: 1, end: 0, ease: 'Cubic.easeOut' },
        rotate: {
          onEmit: (p) => (p ? Phaser.Math.RadToDeg(Math.atan2(p.velocityY, p.velocityX)) : 0),
        },
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(23);

    this.diamondEmitter = scene.add
      .particles(0, 0, TEX_DIAMOND, {
        emitting: false,
        lifespan: { min: 220, max: 380 },
        angle: { min: 0, max: 360 },
        speed: {
          onEmit: () => Phaser.Math.FloatBetween(this.diamondSpeedMin, this.diamondSpeedMax),
        },
        scale: {
          onEmit: () => this.diamondScaleStart * Phaser.Math.FloatBetween(0.7, 1.25),
          onUpdate: (_p, _k, t, value) => value * (1 - t * 0.88),
        },
        rotate: { min: 0, max: 360 },
        alpha: { start: 0.98, end: 0, ease: 'Quad.easeOut' },
        gravityY: 220,
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(23);

    this.dustEmitter = scene.add
      .particles(0, 0, TEX_SMOKE, {
        emitting: false,
        lifespan: { min: 280, max: 460 },
        angle: {
          onEmit: () =>
            Math.random() < 0.5
              ? Phaser.Math.FloatBetween(-165, -125)
              : Phaser.Math.FloatBetween(-55, -15),
        },
        speed: {
          onEmit: () => Phaser.Math.FloatBetween(55, Math.max(95, this.dustSpread * 2.1)),
        },
        scale: { start: 0.34, end: 0.92, ease: 'Cubic.easeOut' },
        alpha: { start: 0.54, end: 0, ease: 'Quad.easeOut' },
        rotate: { min: 0, max: 360 },
        gravityY: -35,
      })
      .setDepth(14);
  }

  /**
   * 3-layer anime hit burst:
   * 1) Instant white 4-point star flare + crisp slash glint
   * 2) Optional hollow expansion ring on heavy hits
   * 3) Directional needle sparks + faceted diamond shards via pooled ParticleEmitter
   */
  public playHitBurst(
    x: number,
    y: number,
    dirX: number,
    heavy = false,
    colors: HitSparkColors = { primary: 0xfef08a, secondary: 0x5eead4 },
    opts?: HitBurstOptions
  ): void {
    const guarded = opts?.guarded ?? false;
    const scaleMul = opts?.scale ?? 1;
    const primary = guarded ? 0xbae6fd : colors.primary;
    const secondary = guarded ? 0xf8fafc : colors.secondary;

    // Layer 1A: 4-point anime star flash core (0–25% punch)
    const star = this.acquireImage(x, y, TEX_STAR4)
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(heavy ? primary : 0xffffff)
      .setScale((heavy ? 0.85 : 0.52) * scaleMul)
      .setAngle(Phaser.Math.Between(-24, 24));

    this.scene.tweens.add({
      targets: star,
      scale: (heavy ? 1.45 : 0.92) * scaleMul,
      alpha: 0,
      duration: heavy ? 165 : 115,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseImage(star),
    });

    // Layer 1B: Sharp directional glint line (crossed double glint on heavy hits)
    const glintCount = heavy && !guarded ? 2 : 1;
    const baseTilt = dirX >= 0 ? -18 : 18;
    for (let i = 0; i < glintCount; i++) {
      const glint = this.acquireImage(x, y, TEX_GLINT)
        .setDepth(24)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(i === 0 ? 0xffffff : primary)
        .setScale((heavy ? 0.95 : 0.62) * scaleMul, (heavy ? 0.85 : 0.55) * scaleMul)
        .setAngle(baseTilt + (i === 0 ? Phaser.Math.Between(-16, 16) : 78 + Phaser.Math.Between(-12, 12)));

      this.scene.tweens.add({
        targets: glint,
        scaleX: (heavy ? 1.65 : 1.15) * scaleMul,
        scaleY: 0.12 * scaleMul,
        alpha: 0,
        duration: heavy ? 190 : 135,
        ease: 'Cubic.easeOut',
        onComplete: () => this.releaseImage(glint),
      });
    }

    // Layer 2: Crisp hollow expansion ring on heavy or guarded hits (center stays transparent)
    if (heavy || guarded) {
      const ring = this.acquireImage(x, y, TEX_RING)
        .setDepth(23)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(primary)
        .setScale(0.32 * scaleMul)
        .setAlpha(0.92);

      this.scene.tweens.add({
        targets: ring,
        scale: (guarded ? 0.95 : 1.48) * scaleMul,
        alpha: 0,
        duration: guarded ? 165 : 220,
        ease: 'Cubic.easeOut',
        onComplete: () => this.releaseImage(ring),
      });
    }

    // Layer 3: Directional high-speed needle sparks via native ParticleEmitter
    this.sparkBaseAngleDeg = dirX >= 0 ? 0 : 180;
    this.sparkSpreadDeg = guarded ? 72 : heavy ? 68 : 48;
    this.sparkSpeedMin = (guarded ? 150 : heavy ? 260 : 180) * scaleMul;
    this.sparkSpeedMax = (guarded ? 310 : heavy ? 620 : 410) * scaleMul;
    this.sparkScaleStart = (guarded ? 0.45 : heavy ? 0.82 : 0.58) * scaleMul;
    this.sparkEmitter.setParticleTint([primary, secondary, 0xffffff]);
    this.sparkEmitter.explode(guarded ? 6 : heavy ? 15 : 8, x, y);

    if (heavy && !guarded) {
      this.diamondSpeedMin = 170 * scaleMul;
      this.diamondSpeedMax = 430 * scaleMul;
      this.diamondScaleStart = 0.42 * scaleMul;
      this.diamondEmitter.setParticleTint([primary, secondary, 0xffffff]);
      this.diamondEmitter.explode(7, x, y);
    }
  }

  /**
   * Hollow multi-arc shockwave (2dactiongame-project-guide §9.2):
   * - Outer clockwise 5-segment tapered arcs in theme color
   * - Inner counter-clockwise crisp white speed arcs
   * - Outward diamond crystal shards
   * Center 0–55% stays completely clear so characters & telegraphs remain 100% readable.
   */
  public playHollowShockwave(
    x: number,
    y: number,
    color: number,
    maxScale = 3.2,
    opts?: HollowShockwaveOptions
  ): void {
    const segments = opts?.segments ?? 5;
    const duration = opts?.durationMs ?? 260;
    const depth = opts?.depth ?? 15;
    const shards = opts?.shards ?? 6;

    // Outer segmented arcs (clockwise)
    const outer = this.acquireGfx(x, y).setDepth(depth);
    const step = (Math.PI * 2) / segments;
    for (let i = 0; i < segments; i++) {
      const startA = i * step;
      const endA = startA + step * 0.62;
      outer.lineStyle(4.2, color, 0.95);
      outer.beginPath();
      outer.arc(0, 0, 24, startA, endA, false);
      outer.strokePath();

      outer.lineStyle(1.6, 0xffffff, 0.72);
      outer.beginPath();
      outer.arc(0, 0, 21.5, startA + 0.08, endA - 0.12, false);
      outer.strokePath();
    }
    outer.setRotation(Math.random() * Math.PI);

    this.scene.tweens.add({
      targets: outer,
      scale: maxScale,
      alpha: 0,
      angle: outer.angle + 64,
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseGfx(outer),
    });

    // Inner speed-line arcs (counter-clockwise)
    const inner = this.acquireGfx(x, y).setDepth(depth + 0.1);
    for (let i = 0; i < 3; i++) {
      const a0 = (i * Math.PI * 2) / 3;
      inner.lineStyle(2, 0xffffff, 0.9);
      inner.beginPath();
      inner.arc(0, 0, 17, a0, a0 + 1.15, false);
      inner.strokePath();
    }
    inner.setRotation(Math.random() * Math.PI);

    this.scene.tweens.add({
      targets: inner,
      scale: maxScale * 0.86,
      alpha: 0,
      angle: inner.angle - 78,
      duration: Math.round(duration * 0.88),
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseGfx(inner),
    });

    if (shards > 0) {
      this.diamondSpeedMin = 120 * Math.min(1.6, maxScale * 0.45);
      this.diamondSpeedMax = 300 * Math.min(1.8, maxScale * 0.55);
      this.diamondScaleStart = 0.34;
      this.diamondEmitter.setParticleTint([color, 0xffffff]);
      this.diamondEmitter.explode(shards, x, y);
    }
  }

  /**
   * Soft layered ground dust puffs for jump, landing, dash stop, and heavy slams.
   */
  public playGroundDust(
    x: number,
    y: number,
    count = 7,
    spread = 68,
    tint = 0xe2e8f0
  ): void {
    this.dustSpread = spread;
    this.dustEmitter.setParticleTint(tint);
    this.dustEmitter.explode(count, x, y - 6);
  }

  /**
   * Signature high-contrast celebration burst for Parry & Toughness Break.
   */
  public playParryOrBreakBurst(x: number, y: number, kind: 'parry' | 'break'): void {
    const primary = kind === 'parry' ? 0xfacc15 : 0xfb923c;
    const secondary = kind === 'parry' ? 0xfef08a : 0xfef3c7;

    this.playHollowShockwave(x, y, primary, kind === 'parry' ? 4.4 : 4.8, {
      segments: 6,
      durationMs: 320,
      depth: 24,
      shards: 10,
    });

    // Twin cross star flare
    const star = this.acquireImage(x, y, TEX_STAR4)
      .setDepth(25)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(secondary)
      .setScale(0.65)
      .setAngle(kind === 'parry' ? 45 : 0);

    this.scene.tweens.add({
      targets: star,
      scale: 2.35,
      alpha: 0,
      angle: star.angle + (kind === 'parry' ? 45 : -35),
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseImage(star),
    });

    // Full 360° high-velocity needle spark shower
    this.sparkBaseAngleDeg = 0;
    this.sparkSpreadDeg = 180;
    this.sparkSpeedMin = 280;
    this.sparkSpeedMax = 680;
    this.sparkScaleStart = 0.88;
    this.sparkEmitter.setParticleTint([primary, secondary, 0xffffff]);
    this.sparkEmitter.explode(18, x, y);
  }

  /**
   * Crisp 3-layer zero-blur crescent blade slash arc (for kinetic enemy & Boss attacks).
   */
  public playSlashArc(
    x: number,
    y: number,
    dirX: 1 | -1,
    radius: number,
    color: number,
    coreColor = 0xffffff,
    tiltDeg = -12
  ): void {
    const g = this.acquireGfx(x, y)
      .setDepth(15)
      .setScale(0.78)
      .setAngle(tiltDeg);

    const startA = dirX > 0 ? -0.95 : Math.PI - 0.95;
    const endA = dirX > 0 ? 0.95 : Math.PI + 0.95;

    // 1) Outer theme crescent ribbon
    g.lineStyle(12, color, 0.72);
    g.beginPath();
    g.arc(0, 0, radius, startA, endA, false);
    g.strokePath();

    // 2) Mid saturated rim
    g.lineStyle(5.5, color, 0.96);
    g.beginPath();
    g.arc(0, 0, radius + 3, startA + 0.14, endA - 0.14, false);
    g.strokePath();

    // 3) Inner pure-white razor spine
    g.lineStyle(2.4, coreColor, 0.98);
    g.beginPath();
    g.arc(0, 0, radius + 4.5, startA + 0.24, endA - 0.24, false);
    g.strokePath();

    this.scene.tweens.add({
      targets: g,
      x: x + dirX * 26,
      scale: 1.18,
      alpha: 0,
      duration: 185,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseGfx(g),
    });

    this.sparkBaseAngleDeg = dirX > 0 ? 0 : 180;
    this.sparkSpreadDeg = 46;
    this.sparkSpeedMin = 190;
    this.sparkSpeedMax = 430;
    this.sparkScaleStart = 0.62;
    this.sparkEmitter.setParticleTint([color, coreColor]);
    this.sparkEmitter.explode(5, x + dirX * radius * 0.65, y);
  }

  /**
   * Ground-projected Mengzhou rune summon rift + light pillar for hero entry & staggered wave spawns.
   */
  public playSpawnRift(
    x: number,
    groundY: number,
    accentColor: number,
    isAerial = false,
    hoverY?: number
  ): void {
    const g = this.acquireGfx(x, groundY - 4)
      .setDepth(3.6)
      .setScale(0.45);

    const beamTopY = isAerial && hoverY !== undefined ? hoverY - (groundY - 4) : -125;

    // Outer & inner ground-projected Mengzhou rune ellipses (aspect ~0.29)
    g.fillStyle(accentColor, 0.16);
    g.fillEllipse(0, 0, 104, 30);
    g.lineStyle(2.4, accentColor, 0.92);
    g.strokeEllipse(0, 0, 104, 30);
    g.lineStyle(1.6, 0xfef08a, 0.88);
    g.strokeEllipse(0, 0, 68, 20);

    // Crisp vertical summon light column (zero blur, layered rects)
    g.fillStyle(accentColor, 0.2);
    g.fillRect(-16, beamTopY, 32, -beamTopY);
    g.fillStyle(0xffffff, 0.34);
    g.fillRect(-4, beamTopY, 8, -beamTopY);

    this.scene.tweens.add({
      targets: g,
      scaleX: 1.24,
      scaleY: 1.08,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseGfx(g),
    });

    const shardY = isAerial && hoverY !== undefined ? hoverY : groundY - 24;
    this.diamondSpeedMin = 110;
    this.diamondSpeedMax = 260;
    this.diamondScaleStart = 0.36;
    this.diamondEmitter.setParticleTint([accentColor, 0xfef08a, 0xffffff]);
    this.diamondEmitter.explode(6, x, shardY);
  }

  /**
   * Clean shatter burst when an enemy or Boss is defeated.
   */
  public playEnemyDefeatBurst(x: number, y: number, accentColor: number, isBoss = false): void {
    this.playHollowShockwave(x, y, accentColor, isBoss ? 4.2 : 2.5, {
      segments: 5,
      durationMs: isBoss ? 360 : 240,
      depth: 19,
      shards: isBoss ? 12 : 6,
    });

    const star = this.acquireImage(x, y, TEX_STAR4)
      .setDepth(21)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(accentColor)
      .setScale(isBoss ? 0.82 : 0.48);

    this.scene.tweens.add({
      targets: star,
      scale: isBoss ? 2.1 : 1.35,
      alpha: 0,
      angle: 35,
      duration: 210,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseImage(star),
    });

    this.playGroundDust(x, y + 12, isBoss ? 12 : 6, isBoss ? 92 : 52, 0xcbd5e1);
  }

  public destroy(): void {
    this.sparkEmitter.destroy();
    this.diamondEmitter.destroy();
    this.dustEmitter.destroy();
    this.imagePool.length = 0;
    this.gfxPool.length = 0;
  }
}
