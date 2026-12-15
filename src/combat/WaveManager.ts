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
    title: 'W1 · 玄方外廓 · 解形煞突襲',
    subtitle: '4 隻夢州「解形煞」雙刃機傀左右包夾，檢定清群與走位',
    tip: '火花彈跳煙火與清宵橫斬皆可高效清雜，留意背後突進預警',
    spawns: [
      { archetype: 'swarm', offsetX: -360 },
      { archetype: 'swarm', offsetX: -225 },
      { archetype: 'swarm', offsetX: 235 },
      { archetype: 'swarm', offsetX: 380 },
    ],
  },
  {
    id: 2,
    title: 'W2 · 雲階廊橋 · 巡宵制空陣',
    subtitle: '高空懸浮「巡宵槍衛」協同地面解形煞立體壓制',
    tip: '踏入青玉上升氣流柱或切清宵空戰追擊高空「巡宵槍衛」！',
    spawns: [
      { archetype: 'aerial', offsetX: -190, hoverAltitude: 220 },
      { archetype: 'aerial', offsetX: 210, hoverAltitude: 242 },
      { archetype: 'swarm', offsetX: -115 },
      { archetype: 'swarm', offsetX: 145 },
    ],
  },
  {
    id: 3,
    title: 'W3 · 天工玄壇 · 遊鱗與奇綻',
    subtitle: '「遊鱗機樞」重盾正面 70% 減傷掩護＋「奇綻傀」遠程狙擊與回血',
    tip: '閃避繞背無視重盾減傷；優先打斷後排「奇綻傀」的治療陣！',
    spawns: [
      { archetype: 'shield', offsetX: -175 },
      { archetype: 'shield', offsetX: 185 },
      { archetype: 'backline', offsetX: 390 },
    ],
  },
  {
    id: 4,
    title: 'W4 · 夢樞天羅 · 玄樞精銳陣',
    subtitle: '「玄樞劍傀」紅光霸體突進斬＋巡宵槍衛＆奇綻傀聯合封鎖',
    tip: '觀察紅白軌道出現「✦可彈刀」瞬間出招彈刀（PARRY），或極限閃避進子彈時間',
    spawns: [
      { archetype: 'duelist', offsetX: 250 },
      { archetype: 'aerial', offsetX: -165, hoverAltitude: 230 },
      { archetype: 'backline', offsetX: 430 },
    ],
  },
  {
    id: 5,
    title: 'W5 · 匣林苑 · 天傀劫煞',
    subtitle: '怒濤級壓軸 Boss【天傀劫煞・無瑕的末途】降臨玄方城！',
    tip: '紅光連斬可彈刀破防！50% 血量進入 P2 狂暴震盪波，切人聯手破韌終結！',
    isBossWave: true,
    bossEyebrow: 'BOSS ENCOUNTER · STAGE 1',
    bossTitle: '天傀劫煞 · 無瑕的末途',
    bossSubtitle: '夢州匣林苑 · 怒濤級古風機關劍傀',
    spawns: [{ archetype: 'boss', offsetX: 320 }],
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
  onRegisterGroundCollider: (collider: Phaser.GameObjects.GameObject) => void;
  onWaveAnnounced: (waveIndex: number, def: WaveDefinition) => void;
  onWaveCleared?: (waveIndex: number, isBossWave: boolean) => void;
  onParryTelegraph?: (x: number, y: number) => void;
  onSlashVfx?: (
    x: number,
    y: number,
    dirX: 1 | -1,
    radius: number,
    color: number,
    tiltDeg?: number
  ) => void;
  onDefeatVfx?: (x: number, y: number, color: number, isBoss: boolean) => void;
  onMaterialize?: (x: number, y: number, color: number, isAerial: boolean) => void;
  onBossSpawned?: (boss: EnemyUnit, def: WaveDefinition) => void;
  onBossDefeated?: (boss: EnemyUnit) => void;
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
        const defeatedBoss = this.units.find((u) => u.isBoss() && u.state === 'dead');
        if (defeatedBoss) {
          this.callbacks.onBossDefeated?.(defeatedBoss);
        }
        const remainingOrPending = this.units.some((u) => u.state !== 'dead' && u.hp > 0);
        if (
          this.units.length > 0 &&
          !remainingOrPending &&
          this.autoAdvanceTimer <= 0
        ) {
          this.callbacks.onWaveCleared?.(this.currentWaveIdx + 1, Boolean(defeatedBoss));
          this.autoAdvanceTimer = defeatedBoss ? 2200 : 1750;
        }
      },
      onParryTelegraph: (px: number, py: number) => {
        this.callbacks.onParryTelegraph?.(px, py);
      },
      onSlashVfx: (
        x: number,
        y: number,
        dirX: 1 | -1,
        radius: number,
        color: number,
        tiltDeg?: number
      ) => {
        this.callbacks.onSlashVfx?.(x, y, dirX, radius, color, tiltDeg);
      },
      onDefeatVfx: (x: number, y: number, color: number, isBoss: boolean) => {
        this.callbacks.onDefeatVfx?.(x, y, color, isBoss);
      },
      onMaterialize: (x: number, y: number, color: number, isAerial: boolean) => {
        this.callbacks.onMaterialize?.(x, y, color, isAerial);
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
    let spawnedBoss: EnemyUnit | null = null;

    def.spawns.forEach((spawn, i) => {
      const spawnX = Phaser.Math.Clamp(safeAnchor + spawn.offsetX, 75, 2325);
      const spawnDelayMs = def.isBossWave ? 0 : i * 95;
      const unit = new EnemyUnit(
        this.scene,
        spawn.archetype,
        spawnX,
        this.groundY,
        this.createUnitCallbacks(),
        spawn.hoverAltitude,
        spawnDelayMs
      );

      if (!unit.isAerial) {
        this.callbacks.onRegisterGroundCollider(unit.collider);
      }
      if (unit.isBoss()) {
        spawnedBoss = unit;
      }
      this.units.push(unit);
    });

    this.callbacks.onWaveAnnounced(idx + 1, def);
    if (spawnedBoss && def.isBossWave) {
      this.callbacks.onBossSpawned?.(spawnedBoss, def);
    }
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
      this.callbacks.onRegisterGroundCollider(unit.collider);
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
    const bossUnit = this.units.find((u) => u.isBoss() && u.isAlive()) ?? null;
    return {
      waveIndex: this.currentWaveIdx + 1,
      totalWaves: WHITEBOX_WAVES.length,
      title: def.title,
      subtitle: def.subtitle,
      tip: def.tip,
      aliveCount,
      totalCount: this.units.length,
      clearingInMs: Math.max(0, Math.round(this.autoAdvanceTimer)),
      boss: bossUnit
        ? {
            name: def.bossTitle ? def.bossTitle.split('·')[0].trim() : bossUnit.config.badgeText,
            subtitle: def.bossTitle?.includes('·')
              ? def.bossTitle.split('·')[1].trim()
              : '無瑕的末途',
            hp: bossUnit.hp,
            maxHp: bossUnit.maxHp,
            toughness: bossUnit.toughness,
            maxToughness: bossUnit.maxToughness,
            phase: bossUnit.bossPhase,
            isBroken: bossUnit.state === 'broken',
          }
        : null,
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
