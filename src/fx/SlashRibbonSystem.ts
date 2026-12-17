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
  textureKey?: string;
}

interface ActiveRibbon {
  gfx: Phaser.GameObjects.Graphics;
  coreGfx: Phaser.GameObjects.Graphics;
  mesh: Phaser.GameObjects.Mesh | null;
  texU0: number;
  texU1: number;
  texV0: number;
  texV1: number;
  opts: Required<Omit<RibbonSlashOptions, 'textureKey'>> & { textureKey?: string };
  elapsedMs: number;
}

export class SlashRibbonSystem {
  private readonly scene: Phaser.Scene;
  private ribbons: ActiveRibbon[] = [];
  private activeSmears = new Set<Phaser.GameObjects.Sprite>();
  private readonly MESH_STEPS = 14;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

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
    const startAlpha = intensity === 'run' ? 0.24 : intensity === 'heavy' ? 0.42 : 0.32;
    const lifeMs = intensity === 'run' ? 42 : intensity === 'heavy' ? 66 : 50;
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

  public playBeamMuzzleBurst(
    x: number,
    y: number,
    facing: 1 | -1,
    primaryColor: number,
    secondaryColor: number,
    scale = 1.0
  ): void {
    const muzX = x + facing * 42;
    const muzY = y - 6;

    const gRing = this.scene.add
      .graphics({ x: muzX, y: muzY })
      .setDepth(18.3)
      .setBlendMode(Phaser.BlendModes.NORMAL);
    const gFlare = this.scene.add
      .graphics({ x: muzX, y: muzY })
      .setDepth(18.4)
      .setBlendMode(Phaser.BlendModes.ADD);

    gRing.lineStyle(4.2 * scale, primaryColor, 0.92);
    gRing.strokeEllipse(0, 0, 22 * scale, 68 * scale);
    gRing.lineStyle(2.2 * scale, secondaryColor, 0.96);
    gRing.strokeEllipse(facing * 6, 0, 14 * scale, 46 * scale);

    const fL = 56 * scale;
    const fV = 42 * scale;
    gFlare.fillStyle(secondaryColor, 0.48);
    gFlare.fillCircle(0, 0, 20 * scale);
    gFlare.fillStyle(0xffffff, 0.96);
    gFlare.fillPoints(
      [
        new Phaser.Geom.Point(0, -fV),
        new Phaser.Geom.Point(6 * scale, -5 * scale),
        new Phaser.Geom.Point(fL * 1.25, 0),
        new Phaser.Geom.Point(6 * scale, 5 * scale),
        new Phaser.Geom.Point(0, fV),
        new Phaser.Geom.Point(-5 * scale, 4 * scale),
        new Phaser.Geom.Point(-fL * 0.55, 0),
        new Phaser.Geom.Point(-5 * scale, -4 * scale),
      ],
      true
    );

    this.scene.tweens.add({
      targets: gRing,
      x: muzX + facing * 14,
      scaleX: 1.45,
      scaleY: 1.32,
      alpha: 0,
      duration: 175,
      ease: 'Cubic.easeOut',
      onComplete: () => gRing.destroy(),
    });
    this.scene.tweens.add({
      targets: gFlare,
      x: muzX + facing * 10,
      scaleX: 1.35,
      scaleY: 0.72,
      alpha: 0,
      duration: 155,
      ease: 'Quad.easeOut',
      onComplete: () => gFlare.destroy(),
    });
  }

  public playMeleeRibbon(opts: RibbonSlashOptions): void {
    const full = {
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
      depth: opts.depth ?? 15.8,
      textureKey: opts.textureKey,
    };

    const gfx = this.scene.add
      .graphics({ x: full.x, y: full.y })
      .setDepth(full.depth)
      .setAngle(full.facing * full.tiltDeg)
      .setBlendMode(Phaser.BlendModes.NORMAL);

    const coreGfx = this.scene.add
      .graphics({ x: full.x, y: full.y })
      .setDepth(full.depth + 0.15)
      .setAngle(full.facing * full.tiltDeg)
      .setBlendMode(Phaser.BlendModes.ADD);

    let mesh: Phaser.GameObjects.Mesh | null = null;
    let texU0 = 0;
    let texU1 = 1;
    let texV0 = 0;
    let texV1 = 1;

    if (
      full.textureKey &&
      this.scene.textures.exists(full.textureKey) &&
      typeof this.scene.add.mesh === 'function'
    ) {
      const tex = this.scene.textures.get(full.textureKey);
      const frameName = tex.has('1') ? '1' : tex.has('2') ? '2' : '__BASE';
      const fr = tex.get(frameName);
      if (fr) {
        texU0 = fr.u0;
        texU1 = fr.u1;
        texV0 = fr.v0;
        texV1 = fr.v1;
      }

      const triVertCount = this.MESH_STEPS * 6;
      const meshVerts = new Float32Array(triVertCount * 2);
      const meshUvs = new Float32Array(triVertCount * 2);
      const meshAlphas = new Float32Array(triVertCount);
      const colors = new Uint32Array(triVertCount);
      colors.fill(0xffffff);
      meshAlphas.fill(1);

      try {
        mesh = this.scene.add
          .mesh(full.x, full.y, full.textureKey, frameName)
          .setDepth(full.depth + 0.06)
          .setBlendMode(Phaser.BlendModes.NORMAL);
        const camW = Math.max(1, this.scene.scale.width);
        const camH = Math.max(1, this.scene.scale.height);
        mesh.setOrtho(camW, camH);
        mesh.hideCCW = false;
        mesh.addVertices(
          Array.from(meshVerts),
          Array.from(meshUvs),
          undefined,
          true,
          undefined,
          Array.from(colors),
          Array.from(meshAlphas)
        );
      } catch {
        mesh?.destroy();
        mesh = null;
      }
    }

    const item: ActiveRibbon = {
      gfx,
      coreGfx,
      mesh,
      texU0,
      texU1,
      texV0,
      texV1,
      opts: full,
      elapsedMs: 0,
    };
    this.ribbons.push(item);
    this.drawRibbonFrame(item, 0.08);
  }

  public playPresetForAnim(
    key: HeroAnimKey,
    x: number,
    y: number,
    facing: 1 | -1,
    primaryColor: number,
    secondaryColor: number,
    isAltForm = false,
    slashTextureKey?: string
  ): void {
    const boost = isAltForm ? 1.26 : 1.0;
    if (key === 'atk1' || key === 'attack') {
      this.playMeleeRibbon({
        x: x + facing * 22,
        y: y - 4,
        facing,
        primaryColor,
        secondaryColor,
        radiusX: 108 * boost,
        radiusY: 66 * boost,
        tiltDeg: -16,
        thickness: 26 * boost,
        sweepDir: 1,
        durationMs: 150,
        textureKey: slashTextureKey,
      });
    } else if (key === 'atk2') {
      this.playMeleeRibbon({
        x: x + facing * 26,
        y: y - 8,
        facing,
        primaryColor: secondaryColor,
        secondaryColor: primaryColor,
        radiusX: 116 * boost,
        radiusY: 76 * boost,
        tiltDeg: 22,
        thickness: 28 * boost,
        sweepDir: -1,
        durationMs: 155,
        textureKey: slashTextureKey,
      });
    } else if (key === 'atk3') {
      this.playMeleeRibbon({
        x: x + facing * 30,
        y: y - 6,
        facing,
        primaryColor,
        secondaryColor,
        radiusX: 128 * boost,
        radiusY: 84 * boost,
        tiltDeg: -8,
        thickness: 31 * boost,
        sweepDir: 1,
        durationMs: 168,
        textureKey: slashTextureKey,
      });
    } else if (key === 'atk4' || key === 'skill1' || key === 'skill2') {
      const heavyScale = key === 'skill2' ? 1.28 : 1.16;
      this.playMeleeRibbon({
        x: x + facing * 34,
        y: y - 10,
        facing,
        primaryColor,
        secondaryColor,
        radiusX: 140 * boost * heavyScale,
        radiusY: 94 * boost * heavyScale,
        tiltDeg: key === 'atk4' ? -24 : 12,
        thickness: 34 * boost,
        sweepDir: key === 'skill1' ? -1 : 1,
        durationMs: 185,
        textureKey: slashTextureKey,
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
        r.mesh?.destroy();
        this.ribbons.splice(i, 1);
        continue;
      }
      this.drawRibbonFrame(r, p);
    }
  }

  private drawRibbonFrame(r: ActiveRibbon, p: number): void {
    const { gfx, coreGfx, mesh, opts } = r;
    gfx.clear();
    coreGfx.clear();

    const headT = 1 - Math.pow(1 - Math.min(1, p * 1.55), 3);
    const tailT = p < 0.22 ? 0 : Math.pow((p - 0.22) / 0.78, 1.45);
    if (headT - tailT <= 0.03) {
      if (mesh) mesh.setVisible(false);
      return;
    }

    const totalArc = Math.PI * 1.18;
    const baseStart = -totalArc * 0.54 * opts.sweepDir;
    const a0 = baseStart + totalArc * tailT * opts.sweepDir;
    const a1 = baseStart + totalArc * headT * opts.sweepDir;

    const fade = p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
    const steps = this.MESH_STEPS;

    const outerPts: Phaser.Geom.Point[] = [];
    const innerPts: Phaser.Geom.Point[] = [];
    const coreOuter: Phaser.Geom.Point[] = [];
    const coreInner: Phaser.Geom.Point[] = [];

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const ang = a0 + (a1 - a0) * u;
      const profile = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const thick = opts.thickness * profile * (0.55 + 0.45 * fade);
      const coreThick = thick * 0.34;

      const cosA = Math.cos(ang) * opts.facing;
      const sinA = Math.sin(ang);

      const rxOut = opts.radiusX + thick * 0.52;
      const ryOut = opts.radiusY + thick * 0.44;
      const rxIn = Math.max(12, opts.radiusX - thick * 0.58);
      const ryIn = Math.max(8, opts.radiusY - thick * 0.50);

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

    if (mesh && mesh.vertices.length === steps * 6) {
      mesh.setVisible(true);
      const camH = Math.max(1, this.scene.scale.height);
      const tiltRad = Phaser.Math.DegToRad(opts.facing * opts.tiltDeg);
      const cosT = Math.cos(tiltRad);
      const sinT = Math.sin(tiltRad);
      const rotPt = (pt: Phaser.Geom.Point) => ({
        x: (pt.x * cosT - pt.y * sinT) / camH,
        y: -(pt.x * sinT + pt.y * cosT) / camH,
      });

      let vi = 0;
      for (let s = 0; s < steps; s++) {
        const u0 = r.texU0 + (r.texU1 - r.texU0) * (s / steps);
        const u1 = r.texU0 + (r.texU1 - r.texU0) * ((s + 1) / steps);
        const vTop = r.texV0 + (r.texV1 - r.texV0) * 0.14;
        const vBot = r.texV0 + (r.texV1 - r.texV0) * 0.86;

        const pOut0 = rotPt(outerPts[s]);
        const pIn0 = rotPt(innerPts[s]);
        const pOut1 = rotPt(outerPts[s + 1]);
        const pIn1 = rotPt(innerPts[s + 1]);

        const segFade = fade * 0.94;
        const verts = mesh.vertices;
        verts[vi].set(pOut0.x, pOut0.y, 0); verts[vi].u = u0; verts[vi].v = vTop; verts[vi].alpha = segFade; vi++;
        verts[vi].set(pIn0.x, pIn0.y, 0);   verts[vi].u = u0; verts[vi].v = vBot; verts[vi].alpha = segFade; vi++;
        verts[vi].set(pOut1.x, pOut1.y, 0); verts[vi].u = u1; verts[vi].v = vTop; verts[vi].alpha = segFade; vi++;
        verts[vi].set(pIn0.x, pIn0.y, 0);   verts[vi].u = u0; verts[vi].v = vBot; verts[vi].alpha = segFade; vi++;
        verts[vi].set(pIn1.x, pIn1.y, 0);   verts[vi].u = u1; verts[vi].v = vBot; verts[vi].alpha = segFade; vi++;
        verts[vi].set(pOut1.x, pOut1.y, 0); verts[vi].u = u1; verts[vi].v = vTop; verts[vi].alpha = segFade; vi++;
      }
    }

    const poly = outerPts.concat([...innerPts].reverse());
    const corePoly = coreOuter.concat([...coreInner].reverse());

    const bodyAlpha = mesh ? 0.42 * fade : 0.86 * fade;
    gfx.fillStyle(opts.primaryColor, bodyAlpha);
    gfx.fillPoints(poly, true);
    gfx.lineStyle(1.9, opts.secondaryColor, 0.92 * fade);
    gfx.strokePoints(outerPts, false, false);

    coreGfx.fillStyle(0xffffff, 0.82 * fade);
    coreGfx.fillPoints(corePoly, true);
  }

  public destroy(): void {
    for (const r of this.ribbons) {
      if (r.gfx.scene) r.gfx.destroy();
      if (r.coreGfx.scene) r.coreGfx.destroy();
      if (r.mesh?.scene) r.mesh.destroy();
    }
    this.ribbons = [];
    for (const s of this.activeSmears) {
      this.scene.tweens.killTweensOf(s);
      if (s.scene) s.destroy();
    }
    this.activeSmears.clear();
  }
}
