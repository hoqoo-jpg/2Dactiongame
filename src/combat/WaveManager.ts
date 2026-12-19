import Phaser from 'phaser';
import { EnemyUnit } from '../entities/EnemyUnit';
import {
  EnemyArchetype,
  EnemyModifiers,
  EnemyProjectileSpec,
  EnemyStrikePayload,
  HudBossState,
  HudWaveState,
  StageRouteId,
  WaveDefinition,
  WaveSpawnSpec,
} from '../entities/EnemyTypes';
import { DefenseCore } from '../world/DefenseCore';

interface ActiveEnemyProjectile extends EnemyProjectileSpec {
  ageMs: number;
  triggeredDodge: boolean;
}

export const WHITEBOX_WAVES: readonly WaveDefinition[] = [
  {
    id: 1,
    waveLabel: 'W1',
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
    waveLabel: 'W2',
    routeGateAfter: true,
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
    waveLabel: 'W3',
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
    waveLabel: 'W4',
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
    waveLabel: 'W5',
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

const JIEYAN_TINT = 0xffb08a;

/** B 路線・夢樞異變（docs/stage1_finale_spec.md §3／§5，2026-12-15 定案） */
export const ROUTE_B_WAVES: readonly WaveDefinition[] = [
  {
    id: 3,
    waveLabel: 'B3',
    skyMood: 'dusk',
    title: 'B3 · 夢樞裂隙 · 劫炎精銳陣',
    subtitle: '劫炎紅刃「玄樞劍傀」雙向夾擊＋巡宵槍衛高空壓制（HP ×1.3・攻速 ×1.15）',
    tip: '紅刃劍傀的突進斬全段可彈刀；先處理一側，避免被前後包夾！',
    modifiers: { hpMult: 1.3, atkSpeedMult: 1.15, tint: JIEYAN_TINT },
    spawns: [
      { archetype: 'duelist', offsetX: 270 },
      { archetype: 'duelist', offsetX: -250 },
      { archetype: 'aerial', offsetX: -160, hoverAltitude: 232 },
      { archetype: 'aerial', offsetX: 185, hoverAltitude: 248 },
    ],
  },
  {
    id: 4,
    waveLabel: 'B4',
    skyMood: 'dusk',
    title: 'B4 · 天工陣眼 · 守護 30 秒',
    subtitle: '異變機傀分 3 批湧向「天工陣眼」——守住它直到倒數結束！',
    tip: '陣眼被破不會失敗，但會失去 B 線 ×1.5 額外獎勵；優先擊倒衝向陣眼的解形煞！',
    modifiers: { hpMult: 1.1, tint: JIEYAN_TINT },
    objective: {
      kind: 'defend',
      durationMs: 30000,
      coreMaxHp: 1400,
      coreName: '天工陣眼',
      batches: [
        {
          atMs: 0,
          spawns: [
            { archetype: 'swarm', offsetX: -400, targetCore: true },
            { archetype: 'swarm', offsetX: 420, targetCore: true },
            { archetype: 'backline', offsetX: 480 },
          ],
        },
        {
          atMs: 9000,
          spawns: [
            { archetype: 'swarm', offsetX: -430, targetCore: true },
            { archetype: 'swarm', offsetX: 440, targetCore: true },
            { archetype: 'aerial', offsetX: -210, hoverAltitude: 236 },
          ],
        },
        {
          atMs: 18000,
          spawns: [
            { archetype: 'swarm', offsetX: -410, targetCore: true },
            { archetype: 'swarm', offsetX: 430, targetCore: true },
            { archetype: 'duelist', offsetX: 380 },
            { archetype: 'backline', offsetX: -490 },
          ],
        },
      ],
    },
    spawns: [],
  },
  {
    id: 5,
    waveLabel: 'B5',
    skyMood: 'dusk',
    title: 'B5 · 夢樞天羅 · 劫炎異變',
    subtitle: '變異壓軸 Boss【天傀劫煞・劫炎異變】撕裂黃昏裂隙降臨！',
    tip: '第 4 段紅光斬會延遲出手——看準再彈刀！雙落點俯衝會留下火焰地帶，P2 劫炎天降依序點名閃避！',
    isBossWave: true,
    bossEyebrow: 'MUTATED BOSS · ROUTE B',
    bossTitle: '天傀劫煞 · 劫炎異變',
    bossSubtitle: '夢樞天羅裂隙 · 劫炎覺醒的古風機關劍傀',
    bossAccentColor: 0xff7a3d,
    modifiers: { hpMult: 1.35, toughMult: 1.2, tint: 0xffc09a, mutation: 'jieyan' },
    spawns: [{ archetype: 'boss', offsetX: 320 }],
  },
];

export const ROUTE_WAVES: Record<StageRouteId, readonly WaveDefinition[]> = {
  A: WHITEBOX_WAVES,
  B: [WHITEBOX_WAVES[0], WHITEBOX_WAVES[1], ...ROUTE_B_WAVES],
};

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
  /** W2 cleared → BattleScene spawns the A/B route gate and later calls chooseRoute() */
  onRouteGateRequested?: () => void;
  /** Defend objective core destroyed (B 線額外倍率取消，戰鬥不中斷) */
  onObjectiveCoreLost?: () => void;
  /** Defend objective timer finished */
  onObjectiveResolved?: (coreSurvived: boolean) => void;
}

export class WaveManager {
  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly callbacks: WaveManagerCallbacks;

  private units: EnemyUnit[] = [];
  private projectiles: ActiveEnemyProjectile[] = [];
  private readonly projGfx: Phaser.GameObjects.Graphics;

  private currentWaveIdx = 0;
  private autoAdvanceTimer = 0;
  private aiFrozen = false;
  private worldWidth = 2400;
  private customWaves: readonly WaveDefinition[] | null = null;
  private encounterActive = false;

  // A/B route state
  private route: StageRouteId = 'A';
  private routeChosen = false;
  private awaitingRoute = false;
  private routeBonusLost = false;

  // Defend objective state
  private core: DefenseCore | null = null;
  private defendActive = false;
  private defendElapsed = 0;
  private defendBatchIdx = 0;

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

  public getRoute(): StageRouteId {
    return this.route;
  }

  public isRouteBonusLost(): boolean {
    return this.routeBonusLost;
  }

  public isAwaitingRoute(): boolean {
    return this.awaitingRoute;
  }

  public getCurrentWaveDef(): WaveDefinition {
    return this.getRouteWaves()[this.currentWaveIdx];
  }

  public setWorldWidth(w: number): void {
    this.worldWidth = Math.max(960, w);
    EnemyUnit.roomMaxX = this.worldWidth - 80;
  }

  public isEncounterActive(): boolean {
    return this.encounterActive;
  }

  /** Loads a Muramasa room's wave list without starting until `beginLoadedEncounter` is triggered (or empty for peaceful rooms). */
  public configureRoomWaves(waves: readonly WaveDefinition[]): void {
    this.clearCurrentWave();
    this.autoAdvanceTimer = 0;
    this.awaitingRoute = false;
    this.customWaves = waves;
    this.currentWaveIdx = 0;
    this.encounterActive = false;
  }

  public beginRoomEncounter(anchorX: number): void {
    if (!this.customWaves || this.customWaves.length === 0) return;
    this.encounterActive = true;
    this.startWave(1, anchorX);
  }

  private getRouteWaves(): readonly WaveDefinition[] {
    if (this.customWaves !== null) {
      return this.customWaves;
    }
    return ROUTE_WAVES[this.route];
  }

  /** Called by BattleScene once the player walks into a route gate */
  public chooseRoute(route: StageRouteId, anchorX: number): void {
    this.route = route;
    this.routeChosen = true;
    this.awaitingRoute = false;
    if (route === 'B') this.routeBonusLost = false;
    this.startWave(3, anchorX);
  }

  /** Test / debug entry: clear the field and open the A/B gate as if W2 was just cleared */
  public debugOpenRouteGate(): void {
    this.route = 'A';
    this.routeChosen = false;
    this.routeBonusLost = false;
    this.currentWaveIdx = 1;
    this.clearCurrentWave();
    this.autoAdvanceTimer = 0;
    this.awaitingRoute = true;
    this.callbacks.onRouteGateRequested?.();
  }

  /** Test / debug entry: jump straight into a specific route wave */
  public startRouteWave(route: StageRouteId, waveNumber: number, anchorX: number): void {
    this.route = route;
    this.routeChosen = waveNumber >= 3;
    this.awaitingRoute = false;
    this.routeBonusLost = false;
    this.startWave(waveNumber, anchorX);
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
      onStrikePlayer: (payload: EnemyStrikePayload) => {
        this.applyStrikeToCore(payload);
        this.callbacks.onStrikePlayer(payload);
      },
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
        // Defend objective resolves on its own timer, never by an empty field between batches
        if (this.defendActive) return;
        const remainingOrPending = this.units.some((u) => u.state !== 'dead' && u.hp > 0);
        if (
          this.units.length > 0 &&
          !remainingOrPending &&
          this.autoAdvanceTimer <= 0
        ) {
          this.markWaveCleared(Boolean(defeatedBoss));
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

  private markWaveCleared(defeatedBoss: boolean): void {
    const def = this.getCurrentWaveDef();
    this.callbacks.onWaveCleared?.(this.currentWaveIdx + 1, defeatedBoss);
    this.autoAdvanceTimer = defeatedBoss
      ? 2200
      : def.routeGateAfter && !this.routeChosen
      ? 900
      : 1750;
  }

  private spawnUnit(
    spawn: WaveSpawnSpec,
    spawnX: number,
    spawnDelayMs: number,
    modifiers?: EnemyModifiers
  ): EnemyUnit {
    const unit = new EnemyUnit(
      this.scene,
      spawn.archetype,
      spawnX,
      this.groundY,
      this.createUnitCallbacks(),
      spawn.hoverAltitude,
      spawnDelayMs,
      modifiers
    );
    unit.targetsCore = Boolean(spawn.targetCore);
    if (!unit.isAerial) {
      this.callbacks.onRegisterGroundCollider(unit.collider);
    }
    this.units.push(unit);
    return unit;
  }

  public startWave(waveNumber: number, anchorX: number): void {
    const waves = this.getRouteWaves();
    if (waves.length === 0) {
      this.clearCurrentWave();
      this.encounterActive = false;
      return;
    }
    this.encounterActive = true;
    const idx = Phaser.Math.Clamp(Math.floor(waveNumber) - 1, 0, waves.length - 1);
    if (this.customWaves === null && idx <= 1) {
      this.route = 'A';
      this.routeChosen = false;
      this.routeBonusLost = false;
    }
    this.awaitingRoute = false;
    this.currentWaveIdx = idx;
    this.autoAdvanceTimer = 0;

    this.clearCurrentWave();

    const def = waves[idx];
    const maxSpawnX = Math.max(220, this.worldWidth - 85);
    const safeAnchor = Phaser.Math.Clamp(anchorX, 260, Math.max(280, this.worldWidth - 260));
    let spawnedBoss: EnemyUnit | null = null;

    def.spawns.forEach((spawn, i) => {
      const spawnX = Phaser.Math.Clamp(safeAnchor + spawn.offsetX, 85, maxSpawnX);
      const spawnDelayMs = def.isBossWave ? 0 : i * 95;
      const unit = this.spawnUnit(spawn, spawnX, spawnDelayMs, def.modifiers);
      if (unit.isBoss()) {
        spawnedBoss = unit;
      }
    });

    if (def.objective?.kind === 'defend') {
      const coreX = Math.round(this.worldWidth * 0.5);
      this.core = new DefenseCore(
        this.scene,
        coreX,
        this.groundY,
        def.objective.coreMaxHp,
        def.objective.coreName
      );
      this.defendActive = true;
      this.defendElapsed = 0;
      this.defendBatchIdx = 0;
      this.spawnDueDefendBatches();
    }

    this.callbacks.onWaveAnnounced(idx + 1, def);
    if (spawnedBoss && def.isBossWave) {
      this.callbacks.onBossSpawned?.(spawnedBoss, def);
    }
  }

  private spawnDueDefendBatches(): void {
    const def = this.getCurrentWaveDef();
    const obj = def.objective;
    if (!obj || !this.core) return;
    while (
      this.defendBatchIdx < obj.batches.length &&
      obj.batches[this.defendBatchIdx].atMs <= this.defendElapsed
    ) {
      const batch = obj.batches[this.defendBatchIdx];
      this.defendBatchIdx += 1;
      batch.spawns.forEach((spawn, i) => {
        const spawnX = Phaser.Math.Clamp(this.core!.x + spawn.offsetX, 85, Math.max(220, this.worldWidth - 85));
        this.spawnUnit(spawn, spawnX, i * 110, def.modifiers);
      });
    }
  }

  private updateDefendObjective(delta: number): void {
    if (!this.defendActive || !this.core) return;
    const obj = this.getCurrentWaveDef().objective;
    if (!obj) {
      this.defendActive = false;
      return;
    }
    this.defendElapsed += delta;
    this.spawnDueDefendBatches();

    const allSpawned = this.defendBatchIdx >= obj.batches.length;
    const anyPending = this.units.some((u) => u.state !== 'dead' && u.hp > 0);
    if (this.defendElapsed >= obj.durationMs || (allSpawned && !anyPending)) {
      this.resolveDefendObjective();
    }
  }

  private resolveDefendObjective(): void {
    if (!this.defendActive) return;
    this.defendActive = false;
    const survived = Boolean(this.core && !this.core.isDestroyed());
    this.callbacks.onObjectiveResolved?.(survived);
    // Dissolve stragglers with defeat bursts; the last onDied naturally marks the wave cleared
    for (const unit of this.units) {
      unit.forceDissolve();
    }
    if (this.autoAdvanceTimer <= 0 && !this.units.some((u) => u.state !== 'dead' && u.hp > 0)) {
      this.markWaveCleared(false);
    }
  }

  private applyStrikeToCore(payload: EnemyStrikePayload): void {
    const core = this.core;
    if (!this.defendActive || !core || core.isDestroyed()) return;
    let hit = false;
    if (payload.hitMinX !== undefined && payload.hitMaxX !== undefined) {
      hit = core.x >= payload.hitMinX - 26 && core.x <= payload.hitMaxX + 26;
    } else {
      const dist = Math.abs(core.x - payload.hitX);
      const insideSafe = payload.innerSafeRadius !== undefined && dist < payload.innerSafeRadius;
      hit = dist <= payload.hitRadius + 26 && !insideSafe;
    }
    if (hit) this.damageCore(payload.damage);
  }

  private damageCore(amount: number): void {
    const core = this.core;
    if (!core) return;
    if (core.takeDamage(amount)) {
      if (this.route === 'B') this.routeBonusLost = true;
      this.callbacks.onObjectiveCoreLost?.();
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
    const spawnX = Phaser.Math.Clamp(playerX + facing * 240, 85, Math.max(220, this.worldWidth - 85));
    this.spawnUnit({ archetype, offsetX: 0 }, spawnX, 0);
    this.autoAdvanceTimer = 0;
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
    const core = this.core;
    const coreTargetable = Boolean(this.defendActive && core && !core.isDestroyed());
    for (const unit of this.units) {
      if (coreTargetable && unit.targetsCore && core) {
        unit.update(delta, core.x, core.centerY, timeNow, this.aiFrozen);
      } else {
        unit.update(delta, playerX, playerY, timeNow, this.aiFrozen);
      }
    }

    // Gentle horizontal separation among ground mobs so overlapping enemies don't stack/flip-jitter
    if (!this.aiFrozen && this.units.length > 1) {
      const sepPush = 120 * (delta * 0.001);
      for (let i = 0; i < this.units.length; i++) {
        const a = this.units[i];
        if (!a.isAlive() || a.isAerial || a.isBoss() || (a.state !== 'approach' && a.state !== 'idle')) {
          continue;
        }
        for (let j = i + 1; j < this.units.length; j++) {
          const b = this.units[j];
          if (!b.isAlive() || b.isAerial || b.isBoss() || (b.state !== 'approach' && b.state !== 'idle')) {
            continue;
          }
          const dx = b.body.center.x - a.body.center.x;
          const minSep = 54;
          if (Math.abs(dx) < minSep) {
            const dir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
            const push = ((minSep - Math.abs(dx)) / minSep) * sepPush;
            const maxBodyX = Math.max(180, this.worldWidth - 80);
            a.body.x = Phaser.Math.Clamp(a.body.x - dir * push, 40, maxBodyX);
            b.body.x = Phaser.Math.Clamp(b.body.x + dir * push, 40, maxBodyX);
            a.syncVisualFromBody();
            b.syncVisualFromBody();
          }
        }
      }
    }
    core?.update(delta);

    if (this.aiFrozen) {
      this.projGfx.clear();
    } else {
      this.updateProjectiles(delta, playerX, playerY, isPlayerDashing);
      this.updateDefendObjective(delta);
    }

    if (this.autoAdvanceTimer > 0) {
      this.autoAdvanceTimer -= delta;
      if (this.autoAdvanceTimer <= 0) {
        this.autoAdvanceTimer = 0;
        const waves = this.getRouteWaves();
        const def = waves[this.currentWaveIdx];
        if (def.routeGateAfter && !this.routeChosen && this.callbacks.onRouteGateRequested) {
          this.awaitingRoute = true;
          this.callbacks.onRouteGateRequested();
          return;
        }
        if (this.currentWaveIdx >= waves.length - 1) {
          this.encounterActive = false;
          this.callbacks.onAllWavesCleared?.();
          return;
        }
        const nextWave = ((this.currentWaveIdx + 1) % waves.length) + 1;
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

      if (p.ageMs >= p.lifeMs || p.x < -60 || p.x > this.worldWidth + 80 || p.y > this.groundY + 18 || p.y < -520) {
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

      const core = this.core;
      if (
        this.defendActive &&
        core &&
        !core.isDestroyed() &&
        Math.abs(p.x - core.x) <= p.radius + 28 &&
        Math.abs(p.y - core.centerY) <= p.radius + 80
      ) {
        this.damageCore(p.damage);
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
    const waves = this.getRouteWaves();
    if (waves.length === 0 || !this.encounterActive) {
      return {
        waveIndex: 0,
        totalWaves: waves.length,
        title: '探索區域',
        subtitle: '自由移動與探索',
        tip: '靠近出口光標過圖，或攻擊破壞顏色封印結界！',
        aliveCount: 0,
        totalCount: 0,
        clearingInMs: 0,
        boss: null,
        waveLabel: waves.length === 0 ? '探索' : '待發',
        route: this.route,
      };
    }
    const def = waves[Phaser.Math.Clamp(this.currentWaveIdx, 0, waves.length - 1)];
    const aliveCount = this.getAliveEnemies().length;
    const bossUnit = this.units.find((u) => u.isBoss() && u.isAlive()) ?? null;
    let boss: HudBossState | null = null;
    if (bossUnit) {
      boss = {
        name: def.bossTitle ? def.bossTitle.split('·')[0].trim() : bossUnit.config.badgeText,
        subtitle: def.bossTitle?.includes('·') ? def.bossTitle.split('·')[1].trim() : '無瑕的末途',
        hp: bossUnit.hp,
        maxHp: bossUnit.maxHp,
        toughness: bossUnit.toughness,
        maxToughness: bossUnit.maxToughness,
        phase: bossUnit.bossPhase,
        isBroken: bossUnit.state === 'broken',
      };
    } else if (this.defendActive && this.core && def.objective) {
      const remaining = Math.max(0, def.objective.durationMs - this.defendElapsed);
      const lost = this.core.isDestroyed();
      boss = {
        name: def.objective.coreName,
        subtitle: `守護倒數 ${(remaining / 1000).toFixed(1)}s`,
        hp: this.core.hp,
        maxHp: this.core.maxHp,
        toughness: remaining,
        maxToughness: def.objective.durationMs,
        phase: 1,
        isBroken: false,
        badgeLabel: lost ? '陣眼崩毀' : '守點',
        badgeColor: lost ? '#fca5a5' : '#99f6e4',
        hpColor: 0x38f2d1,
      };
    }
    return {
      waveIndex: this.currentWaveIdx + 1,
      totalWaves: waves.length,
      title: def.title,
      subtitle: def.subtitle,
      tip: def.tip,
      aliveCount,
      totalCount: this.units.length,
      clearingInMs: Math.max(0, Math.round(this.autoAdvanceTimer)),
      boss,
      waveLabel: def.waveLabel,
      route: this.route,
      statusOverride: this.awaitingRoute ? '選擇路線 ⑂' : undefined,
    };
  }

  private clearCurrentWave(): void {
    this.projGfx.clear();
    this.projectiles = [];
    this.defendActive = false;
    this.core?.destroy();
    this.core = null;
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
