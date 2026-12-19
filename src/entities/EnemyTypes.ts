export type EnemyArchetype = 'swarm' | 'aerial' | 'shield' | 'duelist' | 'backline' | 'boss';

export type EnemyState =
  | 'idle'
  | 'patrol'
  | 'approach'
  | 'retreat'
  | 'telegraph'
  | 'attack'
  | 'recover'
  | 'hurt'
  | 'broken'
  | 'dead';

export interface EnemyArchetypeConfig {
  archetype: EnemyArchetype;
  badgeText: string;
  maxHp: number;
  maxToughness: number;
  width: number;
  height: number;
  hoverAltitude: number;
  moveSpeed: number;
  engageMinDist: number;
  engageMaxDist: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  frontalBlockRatio: number;
  isAerial: boolean;
  accentColor: number;
}

export interface EnemyProjectileSpec {
  kind: 'orb' | 'sniper';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  color: number;
  lifeMs: number;
  pierce?: boolean;
}

export interface EnemyStrikePayload {
  sourceX: number;
  sourceY: number;
  hitX: number;
  hitY: number;
  hitRadius: number;
  hitHalfHeight?: number;
  hitMinX?: number;
  hitMaxX?: number;
  innerSafeRadius?: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
}

export interface EnemyCallbacks {
  onStrikePlayer: (payload: EnemyStrikePayload) => void;
  onSpawnProjectile: (spec: EnemyProjectileSpec) => void;
  onRequestAllyHeal: (sourceX: number, sourceY: number, healHp: number, healTough: number) => void;
  onDied: () => void;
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
}

export interface TakeHitResult {
  hpDamage: number;
  broke: boolean;
  killed: boolean;
  guarded: boolean;
  backstab: boolean;
  parried: boolean;
}

export interface WaveSpawnSpec {
  archetype: EnemyArchetype;
  offsetX: number;
  hoverAltitude?: number;
  /** Defend objective: this unit hunts the objective core instead of the player */
  targetCore?: boolean;
}

export type StageRouteId = 'A' | 'B';

/** Data-driven per-wave enemy mutation (B 路線異變) */
export interface EnemyModifiers {
  hpMult?: number;
  toughMult?: number;
  /** Attack cooldown recovery speed multiplier (>1 = attacks more often; telegraph length untouched for fairness) */
  atkSpeedMult?: number;
  /** Persistent base tint (e.g. 劫炎紅刃) */
  tint?: number;
  /** Boss mutation kit */
  mutation?: 'jieyan';
}

export interface DefendObjectiveSpec {
  kind: 'defend';
  durationMs: number;
  coreMaxHp: number;
  coreName: string;
  batches: Array<{ atMs: number; spawns: WaveSpawnSpec[] }>;
}

export interface WaveDefinition {
  id: number;
  title: string;
  subtitle: string;
  tip: string;
  isBossWave?: boolean;
  bossEyebrow?: string;
  bossTitle?: string;
  bossSubtitle?: string;
  bossAccentColor?: number;
  /** Short HUD label (e.g. 'W3' / 'B3') */
  waveLabel?: string;
  /** Show the A/B route gate after this wave is cleared */
  routeGateAfter?: boolean;
  /** Sky mood for this wave (B 線金紅黃昏裂隙) */
  skyMood?: 'dawn' | 'dusk';
  modifiers?: EnemyModifiers;
  objective?: DefendObjectiveSpec;
  spawns: WaveSpawnSpec[];
}

export interface HudBossState {
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  toughness: number;
  maxToughness: number;
  phase: 1 | 2;
  isBroken: boolean;
  /** Optional overrides (defend-core objective reuses the top tactical bar) */
  badgeLabel?: string;
  badgeColor?: string;
  hpColor?: number;
}

export interface HudWaveState {
  waveIndex: number;
  totalWaves: number;
  title: string;
  subtitle: string;
  tip: string;
  aliveCount: number;
  totalCount: number;
  clearingInMs: number;
  boss?: HudBossState | null;
  waveLabel?: string;
  route?: StageRouteId;
  statusOverride?: string;
}

export interface HudTestState {
  godMode: boolean;
  enemyAiFrozen: boolean;
}

export interface HudRoomNodeMini {
  id: string;
  code: string;
  name: string;
  kind: 'scenic' | 'ambush' | 'vertical' | 'sanctuary' | 'trial_den' | 'boss';
  col: number;
  row: number;
  visited: boolean;
  cleared: boolean;
  current: boolean;
  lockedBarrier?: 'white_qi' | 'chisa_scissor' | 'huohua_beam';
}

export interface HudRoomMapState {
  currentRoomId: string;
  currentRoomCode: string;
  currentRoomName: string;
  ambushLocked: boolean;
  fastTravelAvailable: boolean;
  promptActionText?: string;
  nodes: HudRoomNodeMini[];
}

export type TestActionPayload =
  | { type: 'selectWave'; wave: number }
  | { type: 'selectRouteWave'; route: StageRouteId; wave: number }
  | { type: 'openRouteGate' }
  | { type: 'resetWave' }
  | { type: 'spawnEnemy'; archetype: EnemyArchetype }
  | { type: 'clearEnemies' }
  | { type: 'fillEnergy' }
  | { type: 'fillResources' }
  | { type: 'fullHeal' }
  | { type: 'toggleGodMode' }
  | { type: 'toggleEnemyFreeze' }
  | { type: 'switchChar' }
  | { type: 'warpRoom'; roomId: string }
  | { type: 'resetExploration' };

