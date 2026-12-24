import Phaser from 'phaser';
import { EnemyUnit } from '../entities/EnemyUnit';
import { CharacterConfig, ProjectileSpec, ProjectileTrailSpec } from '../characters/types';
import rawCharactersData from '../data/characters.json';

const charactersData = rawCharactersData as unknown as Record<string, CharacterConfig>;
const NORMAL_BLEND_KEYS = new Set<string>();
for (const [charId, cfg] of Object.entries(charactersData)) {
  for (const [vfxKey, spec] of Object.entries(cfg.assets.vfx)) {
    if (spec.blendMode === 'normal') {
      NORMAL_BLEND_KEYS.add(`vfx_${charId}_${vfxKey}`);
    }
  }
}

interface ActiveProjectile {
  spec: ProjectileSpec;
  gfx: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  shadowGfx: Phaser.GameObjects.Ellipse | null;
  trailGfx: Phaser.GameObjects.Graphics | null;
  trailPoints: Array<{ x: number; y: number }>;
  vx: number;
  vy: number;
  lifeMs: number;
  elapsedMs: number;
  returning: boolean;
  bouncesLeft: number;
  hitTargets: Set<EnemyUnit>;
  expireCalled: boolean;
}

export class ProjectileSystem {
  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private items: ActiveProjectile[] = [];
  private lingeringTrails = new Set<Phaser.GameObjects.Graphics>();

  constructor(scene: Phaser.Scene, groundY: number) {
    this.scene = scene;
    this.groundY = groundY;
  }

  public spawn(spec: ProjectileSpec): void {
    let gfx: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
    if (spec.animKey && this.scene.anims.exists(spec.animKey)) {
      const sp = this.scene.add.sprite(spec.x, spec.y, spec.textureKey, 0);
      sp.play({ key: spec.animKey, repeat: spec.animRepeat ?? -1 });
      gfx = sp;
    } else {
      gfx = this.scene.add.image(spec.x, spec.y, spec.textureKey);
    }
    const isSolidProp = NORMAL_BLEND_KEYS.has(spec.textureKey);

    gfx
      .setBlendMode(
        spec.blendMode ?? (isSolidProp ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
      )
      .setDepth(spec.depth ?? 16)
      .setScale(spec.scale ?? 0.3);

    const shadowGfx =
      spec.behavior === 'parabolic_bounce' || isSolidProp
        ? this.scene.add
            .ellipse(spec.x, this.groundY + 3, 42, 11, 0x020617, 0.36)
            .setDepth(2.2)
        : null;

    if (spec.spinDegPerSec == null) {
      gfx.setRotation(Math.atan2(spec.vy, spec.vx));
    }
    if (spec.tint != null && spec.tint !== 0xffffff) {
      gfx.setTint(spec.tint);
    }

    let trailGfx: Phaser.GameObjects.Graphics | null = null;
    const trailPoints: Array<{ x: number; y: number }> = [];
    if (spec.trail) {
      trailGfx = this.scene.add
        .graphics()
        .setDepth((spec.depth ?? 16) - 0.2)
        .setBlendMode(spec.trail.blendMode ?? Phaser.BlendModes.ADD);
      const spd = Math.hypot(spec.vx, spec.vy);
      const ux = spd > 0.001 ? spec.vx / spd : 1;
      const uy = spd > 0.001 ? spec.vy / spd : 0;
      const off = spec.trail.tailOffset ?? 0;
      trailPoints.push({ x: spec.x - ux * off, y: spec.y - uy * off });
    }

    this.items.push({
      spec,
      gfx,
      shadowGfx,
      trailGfx,
      trailPoints,
      vx: spec.vx,
      vy: spec.vy,
      lifeMs: spec.lifeMs ?? 1100,
      elapsedMs: 0,
      returning: false,
      bouncesLeft: spec.bouncesLeft ?? 0,
      hitTargets: new Set<EnemyUnit>(),
      expireCalled: false,
    });
  }

  public update(
    delta: number,
    enemies: readonly EnemyUnit[],
    playerX: number,
    playerY: number,
    onHitEnemy: (
      target: EnemyUnit,
      damage: number,
      toughnessDamage: number,
      kbX: number,
      kbY: number,
      hitstopMs: number,
      sourceX: number
    ) => void,
    spawnRingVfx: (x: number, y: number, color: number) => void
  ): void {
    const dt = delta / 1000;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      const spec = p.spec;
      p.elapsedMs += delta;
      p.lifeMs -= delta;

      if (spec.behavior === 'homing') {
        const target = this.findNearestUnhit(p.gfx.x, p.gfx.y, enemies, p.hitTargets);
        if (target) {
          const dx = target.sprite.x - p.gfx.x;
          const dy = target.sprite.y - p.gfx.y;
          const desiredAngle = Math.atan2(dy, dx);
          const speed = Math.hypot(p.vx, p.vy) || 620;
          const curAngle = Math.atan2(p.vy, p.vx);
          const newAngle = Phaser.Math.Angle.RotateTo(curAngle, desiredAngle, 0.16);
          p.vx = Math.cos(newAngle) * speed;
          p.vy = Math.sin(newAngle) * speed;
        }
      } else if (spec.behavior === 'boomerang') {
        const returnDelay = spec.returnDelayMs ?? 260;
        if (!p.returning && p.elapsedMs >= returnDelay) {
          p.returning = true;
          p.hitTargets.clear(); // Reset per-target set so boomerang cuts again on return leg
        }
        if (p.returning) {
          const dx = playerX - p.gfx.x;
          const dy = playerY - p.gfx.y;
          const distToPlayer = Math.hypot(dx, dy);
          if (distToPlayer <= 48) {
            p.lifeMs = 0;
          } else {
            const retSpeed = spec.returnSpeed ?? 780;
            p.vx = (dx / distToPlayer) * retSpeed;
            p.vy = (dy / distToPlayer) * retSpeed;
          }
        }
      } else if (spec.behavior === 'parabolic_bounce') {
        p.vy += (spec.gravityY ?? 1350) * dt;
      }

      p.gfx.x += p.vx * dt;
      p.gfx.y += p.vy * dt;

      if (p.shadowGfx) {
        const alt = Math.max(0, this.groundY - p.gfx.y);
        const shScale = Phaser.Math.Clamp(1 - alt / 360, 0.35, 1);
        p.shadowGfx
          .setPosition(p.gfx.x, this.groundY + 3)
          .setScale(shScale)
          .setAlpha(0.38 * shScale);
      }

      if (spec.spinDegPerSec != null) {
        p.gfx.angle += spec.spinDegPerSec * dt;
      } else {
        p.gfx.setRotation(Math.atan2(p.vy, p.vx));
      }

      if (p.trailGfx && spec.trail) {
        const spd = Math.hypot(p.vx, p.vy) || 1;
        const ux = p.vx / spd;
        const uy = p.vy / spd;
        const off = spec.trail.tailOffset ?? 0;
        p.trailPoints.push({ x: p.gfx.x - ux * off, y: p.gfx.y - uy * off });
        const maxPts = spec.trail.maxPoints ?? 11;
        while (p.trailPoints.length > maxPts) {
          p.trailPoints.shift();
        }
        this.renderTrail(p.trailGfx, p.trailPoints, spec.trail);
      }

      // Ground contact handling per behavior
      if (spec.behavior === 'parabolic_bounce') {
        const floorStopY = this.groundY - 12;
        if (p.gfx.y >= floorStopY && p.vy > 0) {
          p.gfx.y = floorStopY;
          if (p.bouncesLeft > 0) {
            p.bouncesLeft -= 1;
            p.vy = -Math.abs(p.vy) * (spec.bounceDamping ?? 0.62);
            p.vx *= 0.86;
            p.hitTargets.clear();
            spec.onBounce?.(p.gfx.x, floorStopY);
          } else {
            if (!p.expireCalled) {
              p.expireCalled = true;
              spec.onExpire?.(p.gfx.x, floorStopY);
            }
            p.lifeMs = 0;
          }
        }
      } else if (spec.behavior === 'linear' || spec.behavior === 'homing') {
        if (p.gfx.y >= this.groundY - 6 && p.vy > 0) {
          if (spec.impactRingColor != null) {
            spawnRingVfx(p.gfx.x, this.groundY - 6, spec.impactRingColor);
          }
          if (!p.expireCalled) {
            p.expireCalled = true;
            spec.onExpire?.(p.gfx.x, this.groundY - 6);
          }
          p.lifeMs = 0;
        }
      }

      // Multi-enemy collision check
      if (p.lifeMs > 0) {
        const hitRadius = spec.hitRadius ?? 68;
        for (const enemy of enemies) {
          if (!enemy.isAlive() || p.hitTargets.has(enemy)) continue;
          const dist = Phaser.Math.Distance.Between(
            p.gfx.x,
            p.gfx.y,
            enemy.sprite.x,
            enemy.sprite.y
          );
          if (dist <= hitRadius) {
            p.hitTargets.add(enemy);
            const kbDir = Math.sign(p.vx) || 1;
            onHitEnemy(
              enemy,
              spec.damage,
              spec.toughnessDamage,
              kbDir * (spec.knockbackX ?? 70),
              spec.knockbackY ?? -40,
              spec.hitstopMs,
              p.gfx.x
            );
            if (spec.hitRingColor != null) {
              spawnRingVfx(p.gfx.x, p.gfx.y, spec.hitRingColor);
            }
            spec.onHit?.(p.gfx.x, p.gfx.y, enemy);

            if (spec.behavior === 'boomerang') {
              // Stays active to pierce enemies along its arc
            } else if (spec.behavior === 'parabolic_bounce') {
              if (spec.explodeOnHit || spec.destroyOnHit) {
                if (!p.expireCalled) {
                  p.expireCalled = true;
                  spec.onExpire?.(p.gfx.x, p.gfx.y);
                }
                p.lifeMs = 0;
                break;
              }
            } else if (spec.destroyOnHit !== false) {
              p.lifeMs = 0;
              break;
            }
          }
        }
      }

      if (p.lifeMs <= 0) {
        if (!p.expireCalled && spec.onExpire) {
          p.expireCalled = true;
          spec.onExpire(p.gfx.x, p.gfx.y);
        }
        p.gfx.destroy();
        p.shadowGfx?.destroy();
        if (p.trailGfx) {
          const trail = p.trailGfx;
          this.lingeringTrails.add(trail);
          this.scene.tweens.add({
            targets: trail,
            alpha: 0,
            duration: spec.trail?.fadeOutMs ?? 120,
            ease: 'Cubic.easeOut',
            onComplete: () => {
              this.lingeringTrails.delete(trail);
              if (trail.scene) trail.destroy();
            },
          });
        }
        this.items.splice(i, 1);
      }
    }
  }

  private renderTrail(
    gfx: Phaser.GameObjects.Graphics,
    pts: readonly { x: number; y: number }[],
    trail: ProjectileTrailSpec
  ): void {
    gfx.clear();
    if (pts.length < 2) return;

    const baseW = trail.width ?? 8;
    const baseA = trail.alpha ?? 0.72;
    const coreCol = trail.coreColor ?? 0xe0f2fe;

    for (let k = 1; k < pts.length; k++) {
      const t = k / (pts.length - 1);
      const p0 = pts[k - 1];
      const p1 = pts[k];

      // Outer luminous slipstream ribbon
      gfx.lineStyle(
        Math.max(0.8, baseW * Math.pow(t, 1.35)),
        trail.color,
        baseA * Math.pow(t, 1.55)
      );
      gfx.lineBetween(p0.x, p0.y, p1.x, p1.y);

      // Inner crisp bright filament
      gfx.lineStyle(
        Math.max(0.6, baseW * 0.34 * Math.pow(t, 1.15)),
        coreCol,
        Math.min(1, baseA * 1.2) * Math.pow(t, 1.25)
      );
      gfx.lineBetween(p0.x, p0.y, p1.x, p1.y);

      // Twin fine parallel speed hairlines along newest half of the wake
      if (t >= 0.45) {
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy);
        if (len >= 0.5) {
          const nx = -dy / len;
          const ny = dx / len;
          const offset = 3.2 + t * 3.2;
          gfx.lineStyle(1.05, trail.color, 0.34 * t);
          gfx.lineBetween(
            p0.x + nx * offset,
            p0.y + ny * offset,
            p1.x + nx * offset,
            p1.y + ny * offset
          );
          gfx.lineBetween(
            p0.x - nx * offset,
            p0.y - ny * offset,
            p1.x - nx * offset,
            p1.y - ny * offset
          );
        }
      }
    }
  }

  private findNearestUnhit(
    x: number,
    y: number,
    enemies: readonly EnemyUnit[],
    alreadyHit: Set<EnemyUnit>
  ): EnemyUnit | null {
    let best: EnemyUnit | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const e of enemies) {
      if (!e.isAlive() || alreadyHit.has(e)) continue;
      const d = Phaser.Math.Distance.Between(x, y, e.sprite.x, e.sprite.y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  public clear(): void {
    for (const p of this.items) {
      p.gfx.destroy();
      p.shadowGfx?.destroy();
      p.trailGfx?.destroy();
    }
    this.items = [];
    for (const trail of this.lingeringTrails) {
      this.scene.tweens.killTweensOf(trail);
      if (trail.scene) trail.destroy();
    }
    this.lingeringTrails.clear();
  }
}
