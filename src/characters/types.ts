import type Phaser from 'phaser';
import type { SkillIconId } from '../ui/SkillIcons';

export type CharacterId = 'qingxiao' | 'huohua' | 'chisa';
export type Faction = 'WuWa' | 'HSR';
export type SoundProfile = 'xianxia_guqin' | 'carnival_pop' | 'scissor_chainsaw';

export type HeroAnimKey =
  | 'idle'
  | 'run'
  | 'jump'
  | 'dash'
  | 'attack'
  | 'atk1'
  | 'atk2'
  | 'atk3'
  | 'atk4'
  | 'skill1'
  | 'skill2'
  | 'ult'
  | 'hurt'
  | 'saw_blitz'
  | 'saw_finisher'
  | 'saw_idle'
  | 'saw_run'
  | 'air_glide'
  | 'air_dive';

export type VfxAssetSpec =
  | {
      path: string;
      type: 'image';
      blendMode?: 'add' | 'normal';
    }
  | {
      path: string;
      type: 'spritesheet';
      frameWidth: number;
      frameHeight: number;
      frameRate?: number;
      blendMode?: 'add' | 'normal';
    };

export type CutinMotionPreset = 'none' | 'sword_manifest' | 'carnival_stage' | 'crimson_unravel';

export interface CutinMotionSpec {
  preset: CutinMotionPreset;
  durationMs?: number;
  fadeOutMs?: number;
  startScale?: number;
  endScale?: number;
  panX?: number;
  primaryVfxKey?: string;
  secondaryVfxKey?: string;
  foregroundKey?: string;
}

export interface CutinTheme {
  bgColor: string;
  topLineColor: string;
  bottomLineColor: string;
  titleColor: string;
  subtitleColor: string;
  strokeColor: string;
  textSide: 'left' | 'right';
  emblemKey?: string;
  motion?: CutinMotionSpec;
}

export interface CutinPayload {
  title: string;
  subtitle: string;
  textureKey: string;
  phase2TextureKey?: string;
  phase2DelayMs?: number;
  theme: CutinTheme;
  videoKey?: string;
  foregroundKey?: string;
}

export interface CharacterHudLabels {
  themeColor: string;
  accentColor: string;
  attackLabel: string;
  dashLabel: string;
  jumpLabel: string;
  skill1Label: string;
  skill2Label: string;
  skill2ActiveLabel: string;
  ultLabel: string;
  ultTitle: string;
  ultSubtitle: string;
}

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  faction: Faction;
  element: string;
  weapon: string;
  soundProfile: SoundProfile;
  voice?: {
    switchInLine: string;
    ultLine: string;
    rate: number;
    pitch: number;
  };
  assistCameoTag?: string;
  animLoopTags?: string[];
  animYoyoTags?: string[];
  cutinTheme: CutinTheme;
  baseStats: {
    maxHp: number;
    atk: number;
    moveSpeed: number;
    jumpForce: number;
    maxEnergy: number;
  };
  assets: {
    atlasImage: string;
    atlasJson: string;
    cutin: string;
    cutinPhase2?: string;
    altAtlasImage?: string;
    altCutin?: string;
    altCutinPhase2?: string;
    cutinForeground?: string;
    cutinVideo?: string;
    vfx: Record<string, VfxAssetSpec>;
  };
  hud: CharacterHudLabels;
  skills: {
    skill1CdMs: number;
    skill2CdMs: number;
    immortalDurationMs: number;
    dashCdMs: number;
  };
  animTimings: Record<string, number[]>;
  airPhysics: {
    airGravityScale: number;
    airAttackGravityScale: number;
    immortalGravityScale: number;
    airAttackFallSpeed: number;
    maxFallSpeed: number;
  };
}

export type CharactersRegistry = Record<CharacterId, CharacterConfig>;

export type ProjectileBehavior = 'linear' | 'homing' | 'boomerang' | 'parabolic_bounce';

export interface ProjectileTrailSpec {
  color: number;
  coreColor?: number;
  maxPoints?: number;
  width?: number;
  alpha?: number;
  tailOffset?: number;
  blendMode?: Phaser.BlendModes;
  fadeOutMs?: number;
}

export interface ProjectileSpec {
  textureKey: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  behavior: ProjectileBehavior;
  damage: number;
  toughnessDamage: number;
  hitstopMs: number;
  scale?: number;
  tint?: number;
  blendMode?: Phaser.BlendModes;
  /** Optional spritesheet animation key to play on the projectile instead of a static image */
  animKey?: string;
  animRepeat?: number;
  trail?: ProjectileTrailSpec;
  depth?: number;
  lifeMs?: number;
  hitRadius?: number;
  gravityY?: number;
  spinDegPerSec?: number;
  returnDelayMs?: number;
  returnSpeed?: number;
  bouncesLeft?: number;
  bounceDamping?: number;
  explodeOnHit?: boolean;
  destroyOnHit?: boolean;
  knockbackX?: number;
  knockbackY?: number;
  impactRingColor?: number | null;
  hitRingColor?: number | null;
  onHit?: (x: number, y: number, target?: import('../entities/EnemyUnit').EnemyUnit) => void;
  onBounce?: (x: number, y: number) => void;
  onExpire?: (x: number, y: number) => void;
}

export interface HudGaugeState {
  label: string;
  value: number;
  max: number;
  color: number;
  strokeColor: number;
  displayText: string;
}

export interface HudSpecialBarState {
  visible: boolean;
  value: number;
  max: number;
  color: number;
  strokeColor: number;
  displayText: string;
}

export interface HudBadgeState {
  visible: boolean;
  text: string;
  color: string;
  backgroundColor: string;
}

export interface HudLivestreamUiState {
  active: boolean;
  stacks: number;
  maxStacks: number;
  popularity: number;
  label?: string;
  borderColor?: number;
  pillBgColor?: string;
}

export interface HudButtonsState {
  attackLabel: string;
  attackIcon?: SkillIconId;
  attackHighlight?: boolean;
  attackGlowColor?: number;
  dashLabel: string;
  dashIcon?: SkillIconId;
  jumpLabel: string;
  jumpIcon?: SkillIconId;
  skill1Label: string;
  skill1SubText: string;
  skill1Highlight: boolean;
  skill1Icon?: SkillIconId;
  skill1GlowColor?: number;
  skill2Label: string;
  skill2SubText: string;
  skill2Highlight: boolean;
  skill2Ready: boolean;
  skill2Icon?: SkillIconId;
  skill2GlowColor?: number;
  ultLabel: string;
  ultIcon?: SkillIconId;
  ultGlowColor?: number;
}

export interface CharacterHudSlice {
  themeColor: number;
  accentColor: number;
  ultReadyText: string;
  resourceGaugeStyle?: 'standard' | 'qin_sword_wave';
  specialBarStyle?: 'standard' | 'jade_sword';
  primaryGauge: HudGaugeState;
  secondaryGauge: HudGaugeState;
  specialBar: HudSpecialBarState;
  statusBadge: HudBadgeState;
  livestreamUi: HudLivestreamUiState;
  buttons: HudButtonsState;
}

export interface HudSnapshot extends CharacterHudSlice {
  activeCharId: CharacterId;
  activeName: string;
  standbyCharId: CharacterId;
  standbyName: string;
  standbyThemeColor: number;
  standbyHp: number;
  standbyMaxHp: number;
  switchRemainMs: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  outroBuffText: string;
  outroBuffRemainMs: number;
  combo: number;
  counterWindowRatio: number;
  skill1ChargeRatio?: number;
  attackChargeRatio?: number;
  dashCharges: number;
  dashMaxCharges: number;
  dashRechargeRatio: number;
  stageTitle: string;
  streakMult: number;
  activeBuffBadge: string;
  wave: import('../entities/EnemyTypes').HudWaveState;
  roomMap?: import('../entities/EnemyTypes').HudRoomMapState;
  testState: import('../entities/EnemyTypes').HudTestState;
}

export function hexToNumber(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}
