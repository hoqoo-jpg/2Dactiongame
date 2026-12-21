import { CharacterContext } from './CharacterContext';
import { CharacterHudSlice, CharacterId, HeroAnimKey } from './types';

export type SwingTrailMode = 'textured_blade' | 'ribbon' | 'beam' | 'none';

export interface SuperArmorConfig {
  active: boolean;
  damageMultiplier: number;
  flashColor: number;
}

export interface CharacterController {
  readonly id: CharacterId;
  /** When true, S1 tap fires on release (<280ms) while S1 hold (>=280ms) triggers onSkill1HoldTick once per hold. */
  readonly hasSkill1HoldAction?: boolean;

  init(ctx: CharacterContext): void;
  onEnterActive(ctx: CharacterContext, now: number): void;
  onExitActive(ctx: CharacterContext, now: number): void;
  update(ctx: CharacterContext, now: number, delta: number, onFloor: boolean): void;

  getGravityScale(ctx: CharacterContext, now: number, onFloor: boolean): number;
  getSuperArmorConfig(now: number): SuperArmorConfig;
  getHitSparkColors(): { primary: number; secondary: number };
  getDashTint(): number;
  getSwingTrailMode?(animKey: HeroAnimKey, now: number): { mode: SwingTrailMode; textureKey?: string };
  /** Optional stance movement speed multiplier (e.g. 0.90 in heavy Chainsaw Stance). */
  getMoveSpeedMultiplier?(now: number): number;
  /** Optional stance-specific idle & run animation keys (e.g. Chisa Chainsaw saw_idle / saw_run). */
  getLocomotionAnimKeys?(now: number): { idle: HeroAnimKey; run: HeroAnimKey };
  /** When true, suppresses BattleScene's global 300ms single heavy-attack trigger so controller can run continuous hold loops. */
  suppressHeavyAttack?(now: number): boolean;
  /** Optional callback when Skill 2 button/key is released (e.g. releasing Chisa's Gear-Vortex to engage Chainsaw Mode). */
  onSkill2Release?(ctx: CharacterContext, now: number): void;
  /** Optional quick-swap handoff hook right before tagging out; return true if controller spawned its own lingering hitbox phantom. */
  onPreTagOut?(ctx: CharacterContext, now: number): boolean;

  onNormalAttack(ctx: CharacterContext, now: number, onFloor: boolean): void;
  onHeavyAttack(ctx: CharacterContext, now: number, onFloor: boolean): void;
  onDodgeCounter(ctx: CharacterContext, now: number): void;
  onPerfectDodge(ctx: CharacterContext, now: number): void;
  onSkill1(ctx: CharacterContext, now: number, onFloor: boolean): void;
  onSkill1HoldTick(ctx: CharacterContext, now: number): boolean;
  onSkill2(ctx: CharacterContext, now: number): void;
  onUltimate(ctx: CharacterContext, now: number): void;
  onIntro(ctx: CharacterContext, now: number): void;
  onOutro(ctx: CharacterContext, now: number): void;
  onLand(ctx: CharacterContext, now: number): void;
  /** Optional: pressing Jump during an airborne dash triggers a plunge/special instead of normal air-jump. */
  onAirDashJump?(ctx: CharacterContext, now: number): boolean;
  fillTestResources(ctx: CharacterContext, now: number): void;

  buildHudSlice(ctx: CharacterContext, now: number): CharacterHudSlice;
}
