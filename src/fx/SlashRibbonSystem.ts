import Phaser from 'phaser';
import { HeroAnimKey } from '../characters/types';

export interface RibbonSlashOptions {
  x: number;
  y: number;
  facing: 1 | -1;
  primaryColor: number;
  secondaryColor: number;
  radiusX?: number;
  radiusY?: number;
  tiltDeg?: number;
  thickness?: number;
  sweepDir?: 1 | -1;
  durationMs?: number;
  depth?: number;
}

interface ActiveRibbon {
  gfx: Phaser.GameObjects.Graphics;
  coreGfx: Phaser.GameObjects.Graphics;
  opts: Required<RibbonSlashOptions>;
  elapsedMs: number;
}

/**
 * Procedural tapered polygon blade-ribbon & cross-frame smear-ghost interpolator.
 * Visually bridges 4-frame key poses into smooth 60/120fps motion arcs without Spine rigging.
 */
export class SlashRibbonSystem {
  private readonly scene: Phaser.Scene;
  private ribbons: ActiveRibbon[] = [];
  private activeSmears = new Set<Phaser.GameObjects.Sprite>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /**
   * Spawns a 48-58ms directional shear/stretch smear-ghost of the previous animation frame
   * right as the sprite snaps into a fast swing frame, eliminating 4-frame slideshow pop.
   */
  public spawnCrossFrameSmear(
    sourceSprite: Phaser.GameObjects.Sprite,
    prevTextureKey: string,
    prevFrameName: string | number,
    facing: 1 | -1,
    originY: number,
    tintColor: number,
    intensity: 'run' | 'light' | 'heavy' = 'light'
  ): void {
    if (!this.scene.textures.exists(prevTextureKey)) return;

    const baseSX = Math.abs(sourceSprite.scaleX);
    const baseSY = Math.abs(sourceSprite.scaleY);
    const stretchX = intensity === 'heavy' ? 1.14 : intensity === 'light' ? 1.08 : 1.03;
    const squashY = intensity === 'heavy' ? 0.94 : intensity === 'light' ? 0.97 : 1.0;
    const startAlpha = intensity === 'run' ? 0.24 : intensity === 'heavy' ? 0.44 : 0.34;
    const lifeMs = intensity === 'run' ? 42 : intensity === 'heavy' ? 68 : 52;
    const offsetBack = intensity === 'run' ? -facing * 5 : -facing * 9;

    const smear = this.scene.add
      .sprite(sourceSprite.x + offsetBack, sourceSprite.y, prevTextureKey, prevFrameName)
      .setOrigin(0.5, originY)
      .setScale(baseSX * stretchX, baseSY * squashY)
      .setFlipX(sourceSprite.flipX)
      .setAlpha(startAlpha)
      .setDepth(sourceSprite.depth - 0.15);

    if (intensity === 'heavy') {
      smear.setTint(tintColor);
    }

    this.activeSmears.add(smear);
    this.scene.tweens.add({
      targets: smear,
      x: sourceSprite.x + facing * (intensity === 'run' ? 2 : 8),
      alpha: 0,
      scaleX: baseSX * (stretchX + 0.05),
      duration: lifeMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.activeSmears.delete(smear);
        if (smear.scene) smear.destroy();
      },
    });
  }

  /**
   * Fires an animated sweeping tapered crescent polygon mesh that physically sweeps from
   * behind the hero's shoulder across to the follow-through angle over 135-175ms.
   */
  public playMeleeRibbon(opts: RibbonSlashOptions): void {
    const full: Required<RibbonSlashOptions> = {
      x: opts.x,
      y: opts.y,
      facing: opts.facing,
      primaryColor: opts.primaryColor,
      secondaryColor: opts.secondaryColor,
      radiusX: opts.radiusX ?? 108,
      radiusY: opts.radiusY ?? 76,
      tiltDeg: opts.tiltDeg ?? -14,
      thickness: opts.thickness ?? 24,
      sweepDir: opts.sweepDir ?? 1,
      durationMs: opts.durationMs ?? 155,
      depth: opts.depth ?? 15.6,
    };

    const gfx = this.scene.add
      .graphics({ x: full.x, y: full.y })
      .setDepth(full.depth)
      .setAngle(full.facing * full.tiltDeg)
      .setBlendMode(Phaser.BlendModes.NORMAL);

    const coreGfx = this.scene.add
      .graphics({ x: full.x, y: full.y })
      .setDepth(full.depth + 0.1)
      .setAngle(full.facing * full.tiltDeg)
      .setBlendMode(Phaser.BlendModes.ADD);

    const item: ActiveRibbon = {
      gfx,
      coreGfx,
      opts: full,
      elapsedMs: 0,
    };
    this.ribbons.push(item);
    this.drawRibbonFrame(item, 0.08);
  }

  /**
   * Automatically maps an attack/skill animation tag to its signature Vanillaware swing arc preset.
   */
  public playPresetForAnim(
    key: HeroAnimKey,
    x: number,
    y: number,
    facing: 1 | -1,
    primaryColor: number,
    secondaryColor: number,
    isAltForm = false
  ): void {
    const boost = isAltForm ? 1.24 : 1.0;
    if (key === 'atk1' || key === 'attack') {
      this.playMeleeRibbon({
        x: x + facing * 22,
        y: y - 4,
        facing,
        primaryColor,
        secondaryColor,
        radiusX: 106 * boost,
        radiusY: 64 * boost,
        tiltDeg: -16,
        thickness: 22 * boost,
        sweepDir: 1,
        durationMs: 145,
      });
    } else if (key === 'atk2') {
      this.playMeleeRibbon({
        x: x + facing * 26,
        y: y - 8,
        facing,
        primaryColor: secondaryColor,
        secondaryColor: primaryColor,
        radiusX: 114 * boost,
        radiusY: 74 * boost,
        tiltDeg: 22,
        thickness: 24 * boost,
        sweepDir: -1,
        durationMs: 150,
      });
    } else if (key === 'atk3') {
      this.playMeleeRibbon({
        x: x + facing * 30,
        y: y - 6,
        facing,
        primaryColor,
        secondaryColor,
        radiusX: 126 * boost,
        radiusY: 82 * boost,
        tiltDeg: -8,
        thickness: 27 * boost,
        sweepDir: 1,
        durationMs: 165,
      });
    } else if (key === 'atk4' || key === 'skill1' || key === 'skill2') {
      const heavyScale = key === 'skill2' ? 1.28 : 1.15;
      this.playMeleeRibbon({
        x: x + facing * 34,
        y: y - 10,
        facing,
        primaryColor,
        secondaryColor,
        radiusX: 138 * boost * heavyScale,
        radiusY: 92 * boost * heavyScale,
        tiltDeg: key === 'atk4' ? -24 : 12,
        thickness: 31 * boost,
        sweepDir: key === 'skill1' ? -1 : 1,
        durationMs: 185,
      });
    }
  }

  public update(deltaMs: number): void {
    for (let i = this.ribbons.length - 1; i >= 0; i--) {
      const r = this.ribbons[i];
      r.elapsedMs += deltaMs;
      const p = r.elapsedMs / r.opts.durationMs;
      if (p >= 1) {
        r.gfx.destroy();
        r.coreGfx.destroy();
        this.ribbons.splice(i, 1);
        continue;
      }
      this.drawRibbonFrame(r, p);
    }
  }

  private drawRibbonFrame(r: ActiveRibbon, p: number): void {
    const { gfx, coreGfx, opts } = r;
    gfx.clear();
    coreGfx.clear();

    // Fast cubic sweep head + trailing tail dissolution
    const headT = 1 - Math.pow(1 - Math.min(1, p * 1.55), 3);
    const tailT = p < 0.22 ? 0 : Math.pow((p - 0.22) / 0.78, 1.45);
    if (headT - tailT <= 0.03) return;

    const totalArc = Math.PI * 1.18;
    const baseStart = -totalArc * 0.54 * opts.sweepDir;
    const a0 = baseStart + totalArc * tailT * opts.sweepDir;
    const a1 = baseStart + totalArc * headT * opts.sweepDir;

    const fade = p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
    const steps = 16;

    const outerPts: Phaser.Geom.Point[] = [];
    const innerPts: Phaser.Geom.Point[] = [];
    const coreOuter: Phaser.Geom.Point[] = [];
    const coreInner: Phaser.Geom.Point[] = [];

    for (let i = 0; i <= steps; i++) {
      const u = i / steps; // 0 = tail, 1 = leading blade head
      const ang = a0 + (a1 - a0) * u;
      // Tapered silhouette: razor-sharp at tail (0), swells near leading third (u ~ 0.78), crisp tip at 1.0
      const profile = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const thick = opts.thickness * profile * (0.55 + 0.45 * fade);
      const coreThick = thick * 0.36;

      const cosA = Math.cos(ang) * opts.facing;
      const sinA = Math.sin(ang);

      const rxOut = opts.radiusX + thick * 0.45;
      const ryOut = opts.radiusY + thick * 0.38;
      const rxIn = Math.max(12, opts.radiusX - thick * 0.55);
      const ryIn = Math.max(8, opts.radiusY - thick * 0.48);

      outerPts.push(new Phaser.Geom.Point(cosA * rxOut, sinA * ryOut));
      innerPts.push(new Phaser.Geom.Point(cosA * rxIn, sinA * ryIn));

      coreOuter.push(
        new Phaser.Geom.Point(
          cosA * (opts.radiusX + coreThick * 0.35),
          sinA * (opts.radiusY + coreThick * 0.3)
        )
      );
      coreInner.push(
        new Phaser.Geom.Point(
          cosA * (opts.radiusX - coreThick * 0.35),
          sinA * (opts.radiusY - coreThick * 0.3)
        )
      );
    }

    const poly = outerPts.concat(innerPts.reverse());
    const corePoly = coreOuter.concat(coreInner.reverse());

    // Saturated Vanillaware thick-painted outer ribbon (NORMAL blend so daylight never washes it out!)
    gfx.fillStyle(opts.primaryColor, 0.86 * fade);
    gfx.fillPoints(poly, true);
    gfx.lineStyle(1.8, opts.secondaryColor, 0.92 * fade);
    gfx.strokePoints(outerPts, false, false);

    // Hot luminous inner spine
    coreGfx.fillStyle(0xffffff, 0.78 * fade);
    coreGfx.fillPoints(corePoly, true);
  }

  public destroy(): void {
    for (const r of this.ribbons) {
      if (r.gfx.scene) r.gfx.destroy();
      if (r.coreGfx.scene) r.coreGfx.destroy();
    }
    this.ribbons = [];
    for (const s of this.activeSmears) {
      this.scene.tweens.killTweensOf(s);
      if (s.scene) s.destroy();
    }
    this.activeSmears.clear();
  }
}
