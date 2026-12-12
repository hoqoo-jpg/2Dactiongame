import Phaser from 'phaser';
import { TestDummyEnemy } from '../entities/TestDummyEnemy';
import { ProjectileSpec } from '../characters/types';

interface ActiveProjectile {
  spec: ProjectileSpec;
  gfx: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  lifeMs: number;
  elapsedMs: number;
  returning: boolean;
  bouncesLeft: number;
  hasHit: boolean;
  expireCalled: boolean;
}

export class ProjectileSystem {
  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private items: ActiveProjectile[] = [];

  constructor(scene: Phaser.Scene, groundY: number) {
    this.scene = scene;
    this.groundY = groundY;
  }

  public spawn(spec: ProjectileSpec): void {
    const gfx = this.scene.add
      .image(spec.x, spec.y, spec.textureKey)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(spec.depth ?? 16)
      .setScale(spec.scale ?? 0.3);

    if (spec.spinDegPerSec == null) {
      gfx.setRotation(Math.atan2(spec.vy, spec.vx));
    }
    if (spec.tint != null && spec.tint !== 0xffffff) {
      gfx.setTint(spec.tint);
    }

    this.items.push({
      spec,
      gfx,
      vx: spec.vx,
      vy: spec.vy,
      lifeMs: spec.lifeMs ?? 1100,
      elapsedMs: 0,
      returning: false,
      bouncesLeft: spec.bouncesLeft ?? 0,
      hasHit: false,
      expireCalled: false,
    });
  }

  public update(
    delta: number,
    enemy: TestDummyEnemy,
    playerX: number,
    playerY: number,
    onHitEnemy: (
      damage: number,
      toughnessDamage: number,
      kbX: number,
      kbY: number,
      hitstopMs: number
    ) => void,
    spawnRingVfx: (x: number, y: number, color: number) => void
  ): void {
    const dt = delta / 1000;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      const spec = p.spec;
      p.elapsedMs += delta;
      p.lifeMs -= delta;

      if (spec.behavior === 'homing' && enemy.state !== 'dead' && !p.hasHit) {
        const dx = enemy.sprite.x - p.gfx.x;
        const dy = enemy.sprite.y - p.gfx.y;
        const desiredAngle = Math.atan2(dy, dx);
        const speed = Math.hypot(p.vx, p.vy) || 620;
        const curAngle = Math.atan2(p.vy, p.vx);
        const newAngle = Phaser.Math.Angle.RotateTo(curAngle, desiredAngle, 0.16);
        p.vx = Math.cos(newAngle) * speed;
        p.vy = Math.sin(newAngle) * speed;
      } else if (spec.behavior === 'boomerang') {
        const returnDelay = spec.returnDelayMs ?? 260;
        if (!p.returning && p.elapsedMs >= returnDelay) {
          p.returning = true;
          p.hasHit = false; // Reset hit flag so boomerang strikes again on the return leg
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

      if (spec.spinDegPerSec != null) {
        p.gfx.angle += spec.spinDegPerSec * dt;
      } else {
        p.gfx.setRotation(Math.atan2(p.vy, p.vx));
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
            p.hasHit = false;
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

      // Enemy collision check
      if (!p.hasHit && enemy.state !== 'dead' && p.lifeMs > 0) {
        const hitRadius = spec.hitRadius ?? 68;
        const dist = Phaser.Math.Distance.Between(
          p.gfx.x,
          p.gfx.y,
          enemy.sprite.x,
          enemy.sprite.y
        );
        if (dist <= hitRadius) {
          p.hasHit = true;
          const kbDir = Math.sign(p.vx) || 1;
          onHitEnemy(
            spec.damage,
            spec.toughnessDamage,
            kbDir * (spec.knockbackX ?? 70),
            spec.knockbackY ?? -40,
            spec.hitstopMs
          );
          if (spec.hitRingColor != null) {
            spawnRingVfx(p.gfx.x, p.gfx.y, spec.hitRingColor);
          }
          spec.onHit?.(p.gfx.x, p.gfx.y);

          if (spec.behavior === 'boomerang') {
            // Stays active to complete its return arc
          } else if (spec.behavior === 'parabolic_bounce') {
            if (spec.explodeOnHit || spec.destroyOnHit) {
              if (!p.expireCalled) {
                p.expireCalled = true;
                spec.onExpire?.(p.gfx.x, p.gfx.y);
              }
              p.lifeMs = 0;
            }
          } else if (spec.destroyOnHit !== false) {
            p.lifeMs = 0;
          }
        }
      }

      if (p.lifeMs <= 0) {
        if (!p.expireCalled && spec.onExpire) {
          p.expireCalled = true;
          spec.onExpire(p.gfx.x, p.gfx.y);
        }
        p.gfx.destroy();
        this.items.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const p of this.items) {
      p.gfx.destroy();
    }
    this.items = [];
  }
}
