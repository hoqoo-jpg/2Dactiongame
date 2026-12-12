import Phaser from 'phaser';
import { EnemyUnit } from '../entities/EnemyUnit';
import {
  EnemyArchetype,
  EnemyProjectileSpec,
  EnemyStrikePayload,
  HudWaveState,
  WaveDefinition,
} from '../entities/EnemyTypes';

interface ActiveEnemyProjectile extends EnemyProjectileSpec {
  ageMs: number;
  triggeredDodge: boolean;
}

export const WHITEBOX_WAVES: readonly WaveDefinition[] = [
  {
    id: 1,
    title: 'Wave 1 · 蜂群圍攻',
    subtitle: '4 隻蜂群突襲者左右包夾，檢定多目標清雜與彈跳煙火',
    tip: '火花普攻扇區＋慶典煙火可高效清群；清宵橫斬亦可一次貫穿多敵',
    spawns: [
      { archetype: 'swarm', offsetX: -280 },
      { archetype: 'swarm', offsetX: -140 },
      { archetype: 'swarm', offsetX: 165 },
      { archetype: 'swarm', offsetX: 300 },
    ],
  },
  {
    id: 2,
    title: 'Wave 2 · 制空封鎖',
    subtitle: '高空懸浮「空裔哨衛」與地面蜂群協同壓制，檢定對空能力',
    tip: '清宵二段跳與「浮聲・凌霄」可追擊高空目標；火花地面普攻需先清地面再切人對空',
    spawns: [
      { archetype: 'aerial', offsetX: -190, hoverAltitude: 220 },
      { archetype: 'aerial', offsetX: 210, hoverAltitude: 242 },
      { archetype: 'swarm', offsetX: -115 },
      { archetype: 'swarm', offsetX: 145 },
    ],
  },
  {
    id: 3,
    title: 'Wave 3 · 鐵壁與後排',
    subtitle: '重盾正面 70% 減傷掩護＋後排狙擊師遠程狙殺與治療詠唱',
    tip: '衝刺繞背可無視重盾減傷；以「🚫 緩速」或貼身打斷後排治療陣！',
    spawns: [
      { archetype: 'shield', offsetX: -175 },
      { archetype: 'shield', offsetX: 185 },
      { archetype: 'backline', offsetX: 390 },
    ],
  },
  {
    id: 4,
    title: 'Wave 4 · 紅光決鬥',
    subtitle: '紅光劍豪霸體突進＋多段紅白預警箭頭軌跡，高風險彈刀試煉',
    tip: '觀察紅白箭頭出現「✦可彈刀」閃光瞬間出招彈刀（PARRY），或極限閃避進子彈時間',
    spawns: [
      { archetype: 'duelist', offsetX: 250 },
      { archetype: 'backline', offsetX: 430 },
    ],
  },
  {
    id: 5,
    title: 'Wave 5 · 五原型總驗收',
    subtitle: '全 5 原型混編實戰！雙人變奏／延奏輪切最終檢定場',
    tip: '清宵制空＆彈刀開局 → Q 變奏切換火花爆發清場；隨時按 1-5 切換波次',
    spawns: [
      { archetype: 'swarm', offsetX: -270 },
      { archetype: 'swarm', offsetX: 140 },
      { archetype: 'aerial', offsetX: -145, hoverAltitude: 228 },
      { archetype: 'shield', offsetX: 220 },
      { archetype: 'duelist', offsetX: 350 },
      { archetype: 'backline', offsetX: 485 },
    ],
  },
];

export interface WaveManagerCallbacks {
  onStrikePlayer: (payload: EnemyStrikePayload) => void;
  onProjectileHitPlayer: (
    damage: number,
    kbX: number,
    kbY: number,
    sourceX: number
  ) => void;
  onNearProjectileDodgeCheck: (
    projX: number,
    projY: number,
    radius: number
  ) => boolean;
  onRegisterGroundCollider: (sprite: Phaser.Physics.Arcade.Sprite) => void;
  onWaveAnnounced: (waveIndex: number, def: WaveDefinition) => void;
  onParryTelegraph?: (x: number, y: number) => void;
  onAllWavesCleared?: () => void;
}

export class WaveManager {
  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly callbacks: WaveManagerCallbacks;

  private units: EnemyUnit[] = [];
  private projectiles: ActiveEnemyProjectile[] = [];
  private readonly projGfx: Phaser.GameObjects.Graphics;

  private currentWaveIdx = 0; // 0..4
  private autoAdvanceTimer = 0;
  private aiFrozen = false;

  constructor(
    scene: Phaser.Scene,
    groundY: number,
    callbacks: WaveManagerCallbacks
  ) {
    this.scene = scene;
    this.groundY = groundY;
    this.callbacks = callbacks;
    this.projGfx = scene.add.graphics().setDepth(17);
  }

  public get enemies(): readonly EnemyUnit[] {
    return this.units;
  }

  public getAliveEnemies(): EnemyUnit[] {
    return this.units.filter((u) => u.isAlive());
  }

  public getWaveIndex(): number {
    return this.currentWaveIdx + 1;
  }

  public setAiFrozen(frozen: boolean): void {
    this.aiFrozen = frozen;
    if (frozen) {
      this.projectiles = [];
      this.projGfx.clear();
    }
  }

  public isAiFrozen(): boolean {
    return this.aiFrozen;
  }

  private createUnitCallbacks() {
    return {
      onStrikePlayer: (payload: EnemyStrikePayload) => this.callbacks.onStrikePlayer(payload),
      onSpawnProjectile: (spec: EnemyProjectileSpec) => {
        if (this.aiFrozen) return;
        this.projectiles.push({
          ...spec,
          ageMs: 0,
          triggeredDodge: false,
        });
      },
      onRequestAllyHeal: (sx: number, sy: number, healHp: number, healTough: number) => {
        this.handleAllyHeal(sx, sy, healHp, healTough);
      },
      onDied: () => {
        if (
          this.units.length > 0 &&
          this.getAliveEnemies().length === 0 &&
          this.autoAdvanceTimer <= 0
        ) {
          this.autoAdvanceTimer = 1750;
        }
      },
      onParryTelegraph: (px: number, py: number) => {
        this.callbacks.onParryTelegraph?.(px, py);
      },
    };
  }

  public startWave(waveNumber: number, anchorX: number): void {
    const idx = Phaser.Math.Clamp(Math.floor(waveNumber) - 1, 0, WHITEBOX_WAVES.length - 1);
    this.currentWaveIdx = idx;
    this.autoAdvanceTimer = 0;

    this.clearCurrentWave();

    const def = WHITEBOX_WAVES[idx];
    const safeAnchor = Phaser.Math.Clamp(anchorX, 340, 1840);

    for (const spawn of def.spawns) {
      const spawnX = Phaser.Math.Clamp(safeAnchor + spawn.offsetX, 75, 2325);
      const unit = new EnemyUnit(
        this.scene,
        spawn.archetype,
        spawnX,
        this.groundY,
        this.createUnitCallbacks(),
        spawn.hoverAltitude
      );

      if (!unit.isAerial) {
        this.callbacks.onRegisterGroundCollider(unit.sprite);
      }
      this.units.push(unit);
    }

    this.callbacks.onWaveAnnounced(idx + 1, def);
  }

  public resetCurrentWave(anchorX: number): void {
    this.startWave(this.currentWaveIdx + 1, anchorX);
  }

  public spawnSingleArchetype(
    archetype: EnemyArchetype,
    playerX: number,
    facing: 1 | -1
  ): void {
    const spawnX = Phaser.Math.Clamp(playerX + facing * 240, 85, 2315);
    const unit = new EnemyUnit(
      this.scene,
      archetype,
      spawnX,
      this.groundY,
      this.createUnitCallbacks()
    );
    if (!unit.isAerial) {
      this.callbacks.onRegisterGroundCollider(unit.sprite);
    }
    this.autoAdvanceTimer = 0;
    this.units.push(unit);
  }

  public clearAllEnemies(): void {
    this.clearCurrentWave();
    this.autoAdvanceTimer = 0;
  }

  public update(
    delta: number,
    playerX: number,
    playerY: number,
    timeNow: number,
    isPlayerDashing: boolean
  ): void {
    for (const unit of this.units) {
      unit.update(delta, playerX, playerY, timeNow, this.aiFrozen);
    }

    if (this.aiFrozen) {
      this.projGfx.clear();
    } else {
      this.updateProjectiles(delta, playerX, playerY, isPlayerDashing);
    }

    if (this.autoAdvanceTimer > 0) {
      this.autoAdvanceTimer -= delta;
      if (this.autoAdvanceTimer <= 0) {
        if (this.currentWaveIdx >= WHITEBOX_WAVES.length - 1 && this.callbacks.onAllWavesCleared) {
          this.autoAdvanceTimer = 0;
          this.callbacks.onAllWavesCleared();
          return;
        }
        const nextWave = ((this.currentWaveIdx + 1) % WHITEBOX_WAVES.length) + 1;
        this.startWave(nextWave, playerX);
      }
    }
  }

  private updateProjectiles(
    delta: number,
    playerX: number,
    playerY: number,
    isPlayerDashing: boolean
  ): void {
    const g = this.projGfx;
    g.clear();
    const dt = delta / 1000;
    const survivors: ActiveEnemyProjectile[] = [];

    for (const p of this.projectiles) {
      p.ageMs += delta;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.ageMs >= p.lifeMs || p.x < -60 || p.x > 2460 || p.y > this.groundY + 18 || p.y < -80) {
        continue;
      }

      const dist = Phaser.Math.Distance.Between(p.x, p.y, playerX, playerY);

      if (isPlayerDashing && !p.triggeredDodge && dist <= p.radius + 54) {
        const dodged = this.callbacks.onNearProjectileDodgeCheck(
          p.x,
          p.y,
          p.radius + 48
        );
        if (dodged) {
          p.triggeredDodge = true;
          survivors.push(p);
          this.drawProjectile(g, p);
          continue;
        }
      }

      if (dist <= p.radius + 24) {
        this.callbacks.onProjectileHitPlayer(p.damage, p.knockbackX, p.knockbackY, p.x);
        this.spawnImpactRing(p.x, p.y, p.color);
        continue;
      }

      this.drawProjectile(g, p);
      survivors.push(p);
    }

    this.projectiles = survivors;
  }

  private drawProjectile(g: Phaser.GameObjects.Graphics, p: ActiveEnemyProjectile): void {
    if (p.kind === 'sniper') {
      const len = Math.hypot(p.vx, p.vy) || 1;
      const nx = p.vx / len;
      const ny = p.vy / len;
      g.lineStyle(7, 0xf43f5e, 0.85);
      g.strokeLineShape(new Phaser.Geom.Line(p.x - nx * 24, p.y - ny * 24, p.x + nx * 12, p.y + ny * 12));
      g.lineStyle(2.5, 0xffffff, 1);
      g.strokeLineShape(new Phaser.Geom.Line(p.x - nx * 20, p.y - ny * 20, p.x + nx * 10, p.y + ny * 10));
    } else {
      g.fillStyle(0xf43f5e, 0.9);
      g.fillCircle(p.x, p.y, p.radius);
      g.lineStyle(2, 0xffffff, 0.95);
      g.strokeCircle(p.x, p.y, p.radius);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(p.x, p.y, p.radius * 0.45);
    }
  }

  private handleAllyHeal(sx: number, sy: number, healHp: number, healTough: number): void {
    const candidates = this.getAliveEnemies();
    let healedAny = false;
    for (const ally of candidates) {
      if (ally.heal(healHp, healTough)) {
        healedAny = true;
        const beam = this.scene.add.graphics().setDepth(18);
        beam.lineStyle(3, 0x4ade80, 0.85);
        beam.strokeLineShape(new Phaser.Geom.Line(sx, sy, ally.sprite.x, ally.sprite.y));
        this.scene.tweens.add({
          targets: beam,
          alpha: 0,
          duration: 340,
          onComplete: () => beam.destroy(),
        });
      }
    }
    if (healedAny) {
      this.spawnImpactRing(sx, sy, 0x4ade80);
    }
  }

  private spawnImpactRing(x: number, y: number, color: number): void {
    const ring = this.scene.add
      .circle(x, y, 12, color, 0)
      .setStrokeStyle(3, color, 0.95)
      .setDepth(18);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.2,
      alpha: 0,
      duration: 210,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  public getHudWaveState(): HudWaveState {
    const def = WHITEBOX_WAVES[this.currentWaveIdx];
    const aliveCount = this.getAliveEnemies().length;
    return {
      waveIndex: this.currentWaveIdx + 1,
      totalWaves: WHITEBOX_WAVES.length,
      title: def.title,
      subtitle: def.subtitle,
      tip: def.tip,
      aliveCount,
      totalCount: this.units.length,
      clearingInMs: Math.max(0, Math.round(this.autoAdvanceTimer)),
    };
  }

  private clearCurrentWave(): void {
    this.projGfx.clear();
    this.projectiles = [];
    for (const unit of this.units) {
      unit.destroy();
    }
    this.units = [];
  }

  public destroy(): void {
    this.clearCurrentWave();
    this.projGfx.destroy();
  }
}
