import Phaser from 'phaser';
import { InputManager } from '../input/InputManager';
import { SoundManager } from '../core/SoundManager';
import { EnemyUnit } from '../entities/EnemyUnit';
import { CharacterConfig, CutinPayload, HeroAnimKey, ProjectileSpec } from './types';

export interface SpriteVfxOptions {
  scale?: number;
  angleDeg?: number;
  flipX?: boolean;
  tint?: number;
  depth?: number;
  blendMode?: Phaser.BlendModes;
}

export interface CharacterContext {
  readonly scene: Phaser.Scene;
  readonly config: CharacterConfig;
  readonly soundMgr: SoundManager;
  readonly inputManager: InputManager;
  readonly enemies: readonly EnemyUnit[];
  getPrimaryTarget(maxRange?: number): EnemyUnit | null;
  readonly groundY: number;
  readonly baseScale: number;
  readonly feetOriginY: number;

  readonly playerBody: Phaser.Physics.Arcade.Body;
  readonly playerSprite: Phaser.GameObjects.Sprite;
  readonly playerX: number;
  readonly playerCenterY: number;
  readonly playerBottomY: number;

  readonly facing: 1 | -1;
  setFacing(dir: 1 | -1): void;

  readonly isAttacking: boolean;
  setAttacking(value: boolean): void;
  setAttackCancelable(value: boolean): void;
  readonly isDashing: boolean;
  setDashing(value: boolean): void;
  readonly isInvulnerable: boolean;
  setInvulnerable(value: boolean): void;

  readonly jumpCount: number;
  setJumpCount(count: number): void;
  readonly lowGravityUntil: number;
  setLowGravityUntil(time: number): void;
  readonly ultHoverUntil: number;
  setUltHoverUntil(time: number): void;
  /** Beat owned by the active character; auto-cancelled on tag switch & scene shutdown. Use for beats that pose the hero or toggle shared flags. */
  scheduleActiveBeat(delayMs: number, cb: () => void): Phaser.Time.TimerEvent;
  /** Blocks manual tag switching until `time` (scene clock ms). */
  lockTagSwitchUntil(time: number): void;
  setHover(durationMs: number, heightFromGround?: number, bobAmp?: number): void;
  grantInvul(durationMs: number): void;
  performDashImpulse(dirX: 1 | -1, durationMs?: number, speedPxPerSec?: number, jumpVy?: number): void;
  spawnHybridSlashArc(x: number, y: number, opts: { angleDeg?: number; scale?: number; primaryColor?: number; secondaryColor?: number; sweepDir?: 1 | -1; textureKey?: string }): void;
  startAfterimageTrail(durationMs: number, intervalMs?: number, tint?: number, alpha?: number): void;
  resetGhostTimer(): void;

  readonly energy: number;
  readonly maxEnergy: number;
  addEnergy(amount: number): void;
  consumeEnergy(amount: number): boolean;

  readonly s1ReadyAt: number;
  setS1ReadyAt(time: number): void;
  readonly s2ReadyAt: number;
  setS2ReadyAt(time: number): void;
  readonly s1CooldownMs: number;
  readonly s2CooldownMs: number;

  autoFaceNearestEnemy(maxRange?: number): void;
  readonly heroForm: 'base' | 'alt';
  setHeroForm(form: 'base' | 'alt'): void;
  hasHeroAnim(key: HeroAnimKey): boolean;
  playHeroAnim(
    key: HeroAnimKey,
    repeat: number,
    frameHooks?: Record<number, () => void>,
    onComplete?: () => void
  ): void;
  setHeroStaticFrame(key: HeroAnimKey, frameIdx: number): void;

  checkMeleeHit(
    range: number,
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number,
    onEachHit?: (enemy: EnemyUnit) => void
  ): boolean;
  checkAoeHitAt(
    cx: number,
    cy: number,
    radiusX: number,
    radiusY: number,
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number,
    onEachHit?: (enemy: EnemyUnit) => void
  ): boolean;
  applyHitToEnemy(
    target: EnemyUnit,
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number,
    sourceX?: number
  ): void;

  triggerHitstop(ms: number): void;
  cameraZoomPunch(peakZoom?: number, holdMs?: number): void;
  cameraZoomTo(targetZoom: number, durationMs?: number, ease?: string): void;
  setCinematicLetterbox(active: boolean, durationMs?: number, accentColor?: number): void;
  emitBanner(msg: string): void;
  emitCutIn(payload: CutinPayload): void;
  setOutroBuff(dmgMult: number, durationMs: number, label: string): void;
  /** Heals both active and standby party members by `ratio * maxHp`. */
  healParty(ratio: number): void;
  /** Grants a damage-absorbing barrier (`ratio * maxHp`) to the team for `durationMs`. */
  grantPartyShield(ratio: number, durationMs: number): void;

  spawnProjectile(spec: ProjectileSpec): void;
  spawnSpriteVfx(
    texKey: string,
    animKey: string,
    x: number,
    y: number,
    opts?: SpriteVfxOptions
  ): void;
  spawnRingVfx(x: number, y: number, color: number, maxScale?: number): void;
  spawnHitSpark(
    x: number,
    y: number,
    dirX: number,
    heavy?: boolean,
    colors?: { primary: number; secondary: number }
  ): void;
  spawnGroundDust(x: number, y: number, count?: number, spread?: number): void;
  spawnGhostAfterimage(tint?: number): void;
}
