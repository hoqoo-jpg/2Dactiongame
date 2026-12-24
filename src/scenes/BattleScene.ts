import Phaser from 'phaser';
import { InputManager, ActionName } from '../input/InputManager';
import { EnemyUnit } from '../entities/EnemyUnit';
import {
  EnemyArchetype,
  EnemyStrikePayload,
  StageRouteId,
  TestActionPayload,
} from '../entities/EnemyTypes';
import { SoundManager } from '../core/SoundManager';
import { ProjectileSystem } from '../combat/ProjectileSystem';
import { ImpactVfxSystem } from '../combat/ImpactVfx';
import { WaveManager } from '../combat/WaveManager';
import { BossIntroCinematic } from '../combat/BossIntroCinematic';
import { CharacterContext, SpriteVfxOptions } from '../characters/CharacterContext';
import { CharacterController } from '../characters/CharacterController';
import { QingxiaoController } from '../characters/QingxiaoController';
import { HuohuaController } from '../characters/HuohuaController';
import { ChisaController } from '../characters/ChisaController';
import {
  getStage1BossDialogue,
  getStage1OpeningDialogue,
  getTacticalChatter,
} from '../data/storyDialogues';
import {
  CharacterConfig,
  CharacterId,
  CharactersRegistry,
  CutinPayload,
  HeroAnimKey,
  HudSnapshot,
  ProjectileSpec,
  VfxAssetSpec,
  hexToNumber,
} from '../characters/types';
import { BattleLaunchData, gameState } from '../core/GameState';
import { getStageEntry } from '../data/rosterCatalog';
import { Stage1MengzhouMap, resolveRoomBiomeTheme } from '../world/Stage1MengzhouMap';
import { Stage1Interactables } from '../world/Stage1Interactables';
import { RouteGate } from '../world/RouteGate';
import { MuramasaRoomProps } from '../world/MuramasaRoomProps';
import {
  BarrierKind,
  EXCLUSIVE_RELICS,
  RoomExitSpec,
  RoomNodeSpec,
  STAGE1_MENGZHOU_ROOMS,
  getRoomSpec,
} from '../data/stage1RoomGraph';
import { HudRoomMapState, HudRoomNodeMini } from '../entities/EnemyTypes';
import { normalizeLoadedVfxTextures } from '../fx/VfxAlphaNormalizer';
import { BATTLE_POSTFX_KEY, BattlePostFXPipeline } from '../fx/BattlePostFXPipeline';
import { SlashRibbonSystem } from '../fx/SlashRibbonSystem';
import { HERO_RIM_PIPELINE_KEY, HeroRimLightPipeline } from '../fx/HeroRimLightPipeline';
import { RENDER_SCALE, getScreenSpaceViewport } from '../core/DisplayScale';
import rawCharactersData from '../data/characters.json';

const charactersData = rawCharactersData as unknown as CharactersRegistry;

interface PartyMemberState {
  hp: number;
  maxHp: number;
  energy: number;
  s1ReadyAt: number;
  s2ReadyAt: number;
}

export class BattleScene extends Phaser.Scene {
  private PARTY_ORDER: CharacterId[] = ['qingxiao', 'huohua'];
  private activeCharId: CharacterId = 'qingxiao';
  private activeHeroForm: 'base' | 'alt' = 'base';
  private stageId = 'stage1_mengzhou';
  private readonly GROUND_Y = 600;
  private readonly BASE_SCALE = 0.65;
  private readonly FEET_ORIGIN_Y = 232 / 256;

  private readonly DASH_MAX_CHARGES = 2;
  private readonly DASH_RECHARGE_MS = 1100;
  private readonly DASH_CHAIN_GAP_MS = 240;
  private readonly DASH_SPEED = 700;
  private readonly DASH_DURATION_MS = 215;
  private dashImpulseUntil = 0;
  private dashImpulseTimer: Phaser.Time.TimerEvent | null = null;

  private inputManager!: InputManager;
  private soundMgr = new SoundManager();
  private projectileSystem!: ProjectileSystem;
  private impactVfx!: ImpactVfxSystem;
  private waveManager!: WaveManager;
  private bossIntro: BossIntroCinematic | null = null;
  private battlePostFx: BattlePostFXPipeline | null = null;
  private heroRimPipeline: HeroRimLightPipeline | null = null;
  private outgoingAssistSprite: Phaser.GameObjects.Sprite | null = null;
  private slashRibbon: SlashRibbonSystem | null = null;
  private runBobPhase = 0;

  private controllers!: Record<CharacterId, CharacterController>;
  private charContext!: CharacterContext;

  private playerCollider!: Phaser.GameObjects.Rectangle;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerSprite!: Phaser.GameObjects.Sprite;

  private ground!: Phaser.Physics.Arcade.StaticGroup;
  private stageMap: Stage1MengzhouMap | null = null;
  private stageProps: Stage1Interactables | null = null;
  private platformCollider: Phaser.Physics.Arcade.Collider | null = null;
  private roomProps: MuramasaRoomProps | null = null;
  private currentRoom!: RoomNodeSpec;
  private readonly runClearedRooms = new Set<string>();
  private roomAmbushPending = false;
  private roomAmbushLocked = false;
  private roomTransitioning = false;
  private routeGate: RouteGate | null = null;
  private routeTransitionTimer: Phaser.Time.TimerEvent | null = null;
  private dropThroughUntil = 0;

  private party: Record<CharacterId, PartyMemberState> = {
    qingxiao: { hp: 1000, maxHp: 1000, energy: 45, s1ReadyAt: 0, s2ReadyAt: 0 },
    huohua: { hp: 960, maxHp: 960, energy: 45, s1ReadyAt: 0, s2ReadyAt: 0 },
    chisa: { hp: 1080, maxHp: 1080, energy: 45, s1ReadyAt: 0, s2ReadyAt: 0 },
  };
  private partyShieldHp = 0;
  private partyShieldUntil = 0;
  private switchReadyAt = 0;
  private tagSwitchLockedUntil = 0;
  private activeBeatTimers: Phaser.Time.TimerEvent[] = [];
  private readonly switchCooldownMs = 1500;
  private outroDmgMult = 1;
  private outroBuffUntil = 0;
  private outroBuffLabel = '';

  private hp = 1000;
  private maxHp = 1000;
  private energy = 45;
  private readonly maxEnergy = 100;
  private combo = 0;
  private comboResetTimer = 0;

  private facing: 1 | -1 = 1;
  private jumpCount = 0;
  private wasOnFloor = true;
  private isDashing = false;
  private dashEndTimer: Phaser.Time.TimerEvent | null = null;
  private isAttacking = false;
  private canCancelAttack = false;
  private isHurt = false;
  private isInvulnerable = false;
  private hurtInvulUntil = 0;
  private hurtStunUntil = 0;
  private godMode = false;
  private lowGravityUntil = 0;
  private ultHoverUntil = 0;
  private timedInvulUntil = 0;
  private hoverTargetHeight = 195;
  private hoverBobAmp = 0;
  private hoverStartMs = 0;
  private trailUntil = 0;
  private trailIntervalMs = 55;
  private trailCooldown = 0;
  private trailTint = 0x5eead4;
  private trailAlpha = 0.42;
  private letterboxTop: Phaser.GameObjects.Rectangle | null = null;
  private letterboxBot: Phaser.GameObjects.Rectangle | null = null;
  private letterboxTopEdge: Phaser.GameObjects.Rectangle | null = null;
  private letterboxBotEdge: Phaser.GameObjects.Rectangle | null = null;
  private letterboxActive = false;

  private s1ReadyAt = 0;
  private s2ReadyAt = 0;
  private dashReadyAt = 0;
  private dashCharges = 2;
  private dashRechargeElapsed = 0;
  private lastHitEnergyAt = 0;
  private lastMultiHitEnergyAt = 0;

  private hitstopUntil = 0;
  /** True while sprite anims / tweens / timers / particles are frozen for a hitstop. */
  private hitstopFrozen = false;
  private hitstopPausedSprites: Phaser.GameObjects.Sprite[] = [];
  private hitstopPausedEmitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private physicsRateCheckMs = 0;
  private bulletTimeUntil = 0;
  private ghostTimer = 0;

  private battleEnded = false;
  private battleStartTimeMs = 0;
  private totalDamageDealt = 0;
  private maxComboReached = 0;
  private breakCount = 0;
  private parryCount = 0;
  private perfectDodgeCount = 0;
  private tagSwitchCount = 0;
  private damageTakenTotal = 0;
  private wavesClearedCount = 0;
  private openingWaveTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super('BattleScene');
  }

  init(data?: BattleLaunchData): void {
    this.PARTY_ORDER = [...gameState.party];
    this.activeCharId = this.PARTY_ORDER[0];
    this.activeHeroForm = 'base';
    this.stageId = data?.stageId ?? gameState.selectedStageId ?? 'stage1_mengzhou';
    const buff = gameState.activeRelayBuff;

    const startEnergy = Math.min(this.maxEnergy, 45 + (buff?.startEnergyBonus ?? 0));
    const makeMemberState = (cid: CharacterId): PartyMemberState => {
      const mMax = charactersData[cid].baseStats.maxHp;
      const mHp = Math.min(mMax, Math.round(mMax * (buff ? 0.78 + buff.healRatio : 1)));
      return { hp: mHp, maxHp: mMax, energy: startEnergy, s1ReadyAt: 0, s2ReadyAt: 0 };
    };

    this.party = {
      qingxiao: makeMemberState('qingxiao'),
      huohua: makeMemberState('huohua'),
      chisa: makeMemberState('chisa'),
    };
    this.partyShieldHp = 0;
    this.partyShieldUntil = 0;
    this.runClearedRooms.clear();
    this.currentRoom = getRoomSpec('r01_bridge');
    this.roomAmbushPending = false;
    this.roomAmbushLocked = false;
    this.roomTransitioning = false;
    this.platformCollider = null;

    const lead = this.party[this.activeCharId];
    this.hp = lead.hp;
    this.maxHp = lead.maxHp;
    this.energy = lead.energy;

    this.combo = 0;
    this.comboResetTimer = 0;
    this.facing = 1;
    this.jumpCount = 0;
    this.wasOnFloor = true;
    this.isDashing = false;
    this.dashEndTimer = null;
    this.isAttacking = false;
    this.canCancelAttack = false;
    this.isHurt = false;
    this.isInvulnerable = false;
    this.hurtInvulUntil = 0;
    this.hurtStunUntil = 0;
    this.godMode = false;
    this.lowGravityUntil = 0;
    this.ultHoverUntil = 0;
    this.timedInvulUntil = 0;
    this.hoverTargetHeight = 195;
    this.hoverBobAmp = 0;
    this.hoverStartMs = 0;
    this.trailUntil = 0;
    this.trailCooldown = 0;
    this.letterboxTop = null;
    this.letterboxBot = null;
    this.letterboxTopEdge = null;
    this.letterboxBotEdge = null;
    this.letterboxActive = false;
    this.s1ReadyAt = 0;
    this.s2ReadyAt = 0;
    this.dashReadyAt = 0;
    this.dashCharges = this.DASH_MAX_CHARGES;
    this.dashRechargeElapsed = 0;
    this.hitstopUntil = 0;
    this.bulletTimeUntil = 0;
    this.ghostTimer = 0;
    this.switchReadyAt = 0;
    this.tagSwitchLockedUntil = 0;
    this.activeBeatTimers = [];
    this.outroDmgMult = 1;
    this.outroBuffUntil = 0;
    this.outroBuffLabel = '';

    this.battleEnded = false;
    this.battleStartTimeMs = 0;
    this.totalDamageDealt = 0;
    this.maxComboReached = 0;
    this.breakCount = 0;
    this.parryCount = 0;
    this.perfectDodgeCount = 0;
    this.tagSwitchCount = 0;
    this.damageTakenTotal = 0;
    this.wavesClearedCount = 0;
    this.openingWaveTimer = null;
  }

  private get charCfg(): CharacterConfig {
    return charactersData[this.activeCharId];
  }

  private get activeController(): CharacterController {
    return this.controllers[this.activeCharId];
  }

  private get s1CooldownMs(): number {
    return this.charCfg.skills.skill1CdMs;
  }

  private get s2CooldownMs(): number {
    return this.charCfg.skills.skill2CdMs;
  }

  private get playerX(): number {
    return this.playerBody.center.x;
  }

  private get playerCenterY(): number {
    return this.playerBody.center.y;
  }

  preload(): void {
    for (const id of this.PARTY_ORDER) {
      const assets = charactersData[id].assets;
      if (!this.textures.exists(`hero_${id}`)) {
        this.load.aseprite(`hero_${id}`, assets.atlasImage, assets.atlasJson);
      }
      if (!this.cache.json.exists(`ase_${id}`)) {
        this.load.json(`ase_${id}`, assets.atlasJson);
      }
      if (!this.textures.exists(`cutin_${id}_ult`)) {
        this.load.image(`cutin_${id}_ult`, assets.cutin);
      }
      if (!this.textures.exists(`portrait_${id}`)) {
        this.load.image(`portrait_${id}`, `assets/ui/portraits/${id}_bust.png`);
      }
      if (assets.altAtlasImage && !this.textures.exists(`hero_${id}_alt`)) {
        this.load.aseprite(`hero_${id}_alt`, assets.altAtlasImage, assets.atlasJson);
      }
      if (assets.cutinPhase2 && !this.textures.exists(`cutin_${id}_ult_phase2`)) {
        this.load.image(`cutin_${id}_ult_phase2`, assets.cutinPhase2);
      }
      if (assets.altCutin && !this.textures.exists(`cutin_${id}_alt`)) {
        this.load.image(`cutin_${id}_alt`, assets.altCutin);
      }
      if (assets.altCutinPhase2 && !this.textures.exists(`cutin_${id}_alt_phase2`)) {
        this.load.image(`cutin_${id}_alt_phase2`, assets.altCutinPhase2);
      }
      if (assets.cutinForeground && !this.textures.exists(`cutin_${id}_fg`)) {
        this.load.image(`cutin_${id}_fg`, assets.cutinForeground);
      }
      if (assets.cutinVideo && !this.cache.video.exists(`cutin_${id}_video`)) {
        this.load.video(`cutin_${id}_video`, assets.cutinVideo, true);
      }

      for (const [vfxKey, vfxSpec] of Object.entries(assets.vfx) as Array<[string, VfxAssetSpec]>) {
        const texKey = `vfx_${id}_${vfxKey}`;
        if (this.textures.exists(texKey)) continue;
        if (vfxSpec.type === 'spritesheet') {
          this.load.spritesheet(texKey, vfxSpec.path, {
            frameWidth: vfxSpec.frameWidth,
            frameHeight: vfxSpec.frameHeight,
          });
        } else {
          this.load.image(texKey, vfxSpec.path);
        }
      }
    }

    const stage1Textures: Array<[string, string]> = [
      ['stage1_sky_peaks', 'assets/parallax/stage1/sky_peaks.jpg'],
      ['stage1_xuanfang_city', 'assets/parallax/stage1/xuanfang_city.png'],
      ['stage1_armillary', 'assets/parallax/stage1/armillary.png'],
      ['stage1_terrace_floor', 'assets/parallax/stage1/terrace_floor.png'],
      ['stage1_fg_bamboo_left', 'assets/parallax/stage1/fg_bamboo_left.png'],
      ['stage1_fg_bamboo_right', 'assets/parallax/stage1/fg_bamboo_right.png'],
      ['stage1_floating_platform', 'assets/parallax/stage1/floating_platform.png'],
      ['stage1_jade_obelisk', 'assets/parallax/stage1/jade_obelisk.png'],
    ];
    for (const [key, path] of stage1Textures) {
      if (!this.textures.exists(key)) {
        this.load.image(key, path);
      }
    }
  }

  create(): void {
    this.input.addPointer(2);
    this.physics.world.setBounds(0, 0, 2400, this.GROUND_Y);
    this.releaseHitstopFreeze();
    this.physicsRateCheckMs = 0;
    this.syncPhysicsRateToDisplay();

    normalizeLoadedVfxTextures(this);

    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      const pipelines = this.game.renderer.pipelines;
      if (!pipelines.has(BATTLE_POSTFX_KEY)) {
        pipelines.addPostPipeline(BATTLE_POSTFX_KEY, BattlePostFXPipeline);
      }
      this.cameras.main.resetPostPipeline();
      this.cameras.main.setPostPipeline(BattlePostFXPipeline);
      const activePipe = this.cameras.main.getPostPipeline(BattlePostFXPipeline) as
        | BattlePostFXPipeline
        | BattlePostFXPipeline[]
        | undefined;
      this.battlePostFx = Array.isArray(activePipe)
        ? (activePipe[0] ?? null)
        : (activePipe ?? null);

      if (!pipelines.has(HERO_RIM_PIPELINE_KEY)) {
        pipelines.add(HERO_RIM_PIPELINE_KEY, new HeroRimLightPipeline(this.game));
      }
      this.heroRimPipeline =
        (pipelines.get(HERO_RIM_PIPELINE_KEY) as HeroRimLightPipeline | undefined) ?? null;
    } else {
      this.battlePostFx = null;
      this.heroRimPipeline = null;
    }

    this.input.on('pointerdown', () => {
      this.soundMgr.unlock();
      if (this.scene.isActive() && !this.battleEnded) {
        this.soundMgr.setBgmMood(
          Boolean(this.waveManager?.getHudWaveState().boss)
            ? 'boss_climax'
            : this.waveManager?.getRoute() === 'B'
              ? 'mengzhou_dusk'
              : 'mengzhou_calm'
        );
      }
    });
    this.input.keyboard?.on('keydown', () => this.soundMgr.unlock());

    this.createGround();

    for (const id of this.PARTY_ORDER) {
      this.registerCharacterAnims(id);
      for (const [vfxKey, vfxSpec] of Object.entries(charactersData[id].assets.vfx) as Array<
        [string, VfxAssetSpec]
      >) {
        if (vfxSpec.type !== 'spritesheet') continue;
        const texKey = `vfx_${id}_${vfxKey}`;
        const animKey = `${texKey}_anim`;
        if (!this.anims.exists(animKey)) {
          this.anims.create({
            key: animKey,
            frames: this.anims.generateFrameNumbers(texKey),
            frameRate: vfxSpec.frameRate ?? 14,
            repeat: 0,
          });
        }
      }
    }

    // Fixed-size invisible physics collider (56x116)
    this.playerCollider = this.add
      .rectangle(420, this.GROUND_Y - 58, 56, 116, 0x00ff00, 0)
      .setDepth(9);
    this.physics.add.existing(this.playerCollider, false);
    this.playerBody = this.playerCollider.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setCollideWorldBounds(true);

    // Visual sprite anchored at exact feet line + Zero-FBO Directional Rim Light Shader
    this.playerSprite = this.add
      .sprite(420, this.GROUND_Y, `hero_${this.activeCharId}`)
      .setOrigin(0.5, this.FEET_ORIGIN_Y)
      .setScale(this.BASE_SCALE)
      .setDepth(10);
    if (this.heroRimPipeline) {
      this.playerSprite.setPipeline(HERO_RIM_PIPELINE_KEY);
    }

    this.physics.add.collider(this.playerCollider, this.ground);

    this.battleStartTimeMs = this.time.now;
    this.impactVfx = new ImpactVfxSystem(this);
    this.slashRibbon = new SlashRibbonSystem(this);
    this.runBobPhase = 0;

    this.waveManager = new WaveManager(this, this.GROUND_Y, {
      onStrikePlayer: (payload) => this.onEnemyStrike(payload),
      onProjectileHitPlayer: (dmg, kbx, kby, sourceX) =>
        this.applyDamageToPlayer(dmg, kbx, kby, sourceX),
      onNearProjectileDodgeCheck: (px, py, radius) => {
        if (!this.isDashing || this.isHurt) return false;
        const dist = Phaser.Math.Distance.Between(this.playerX, this.playerCenterY, px, py);
        if (dist <= radius) {
          this.triggerPerfectDodge(this.time.now);
          return true;
        }
        return false;
      },
      onRegisterGroundCollider: (collider) => {
        this.physics.add.collider(collider, this.ground);
      },
      onWaveAnnounced: (waveIndex, def) => {
        if (waveIndex > 1) {
          this.wavesClearedCount = Math.max(this.wavesClearedCount, waveIndex - 1);
        }
        const isDusk = def.skyMood === 'dusk';
        this.stageMap?.setDuskMode(isDusk);
        this.battlePostFx?.setDuskMood(isDusk);
        this.soundMgr.setBgmMood(
          def.isBossWave ? 'boss_climax' : isDusk ? 'mengzhou_dusk' : 'mengzhou_calm'
        );
        if (!def.isBossWave) {
          this.soundMgr.playWaveStart();
          this.game.events.emit('hud:waveCard', {
            waveIndex,
            totalWaves: this.waveManager.getHudWaveState().totalWaves,
            title: def.title,
            subtitle: def.subtitle,
          });
          if (def.objective?.kind === 'defend') {
            this.emitStandbyChatter('defend_start');
          }
        }
      },
      onWaveCleared: (waveIndex, isBossWave) => {
        this.soundMgr.playWaveClear();
        this.game.events.emit('hud:waveClear', { waveIndex, isBossWave });
      },
      onParryTelegraph: (px, py) => {
        this.spawnRingVfx(px, py, 0xfde047, 2.2);
      },
      onSlashVfx: (x, y, dirX, radius, color, tiltDeg) => {
        this.impactVfx.playSlashArc(x, y, dirX, radius, color, 0xffffff, tiltDeg);
      },
      onDefeatVfx: (x, y, color, isBoss) => {
        this.impactVfx.playEnemyDefeatBurst(x, y, color, isBoss);
      },
      onMaterialize: (x, y, color, isAerial) => {
        this.impactVfx.playSpawnRift(x, this.GROUND_Y, color, isAerial, y);
      },
      onBossSpawned: (boss, def) => {
        this.bossIntro?.destroy();
        this.cancelOpeningCeremony();
        this.cancelActiveDash(true);
        this.cameras.main.stopFollow();
        this.playerBody.setVelocityX(0);
        if (this.heroRimPipeline && boss.sprite) {
          boss.sprite.setPipeline(HERO_RIM_PIPELINE_KEY);
        }
        this.bossIntro = new BossIntroCinematic(this, boss, {
          eyebrow: def.bossEyebrow ?? 'BOSS ENCOUNTER',
          title: def.bossTitle ?? boss.config.badgeText,
          subtitle: def.bossSubtitle ?? def.subtitle,
          accentColor: def.bossAccentColor ?? 0x5eead4,
          onComplete: () => {
            this.bossIntro = null;
            if (this.scene.isActive() && this.playerCollider?.active) {
              this.cameras.main.startFollow(this.playerCollider, true, 0.12, 0.12);
              this.cameras.main.setDeadzone(180, 80);
              const standbyId = this.getStandbyCharId();
              this.waveManager.setAiFrozen(true);
              this.game.events.emit('hud:dialogue', {
                lines: getStage1BossDialogue(
                  this.activeCharId,
                  standbyId,
                  this.waveManager.getRoute() === 'B'
                ),
                onDone: () => {
                  if (this.scene.isActive() && !this.battleEnded) {
                    this.waveManager.setAiFrozen(false);
                  }
                },
              });
            }
          },
        });
      },
      onBossDefeated: (boss) => {
        const bossDef = this.waveManager.getCurrentWaveDef();
        this.game.events.emit(
          'hud:banner',
          `✦ ${bossDef.bossTitle ?? '天傀劫煞 · 無瑕的末途'} — 已討伐！`
        );
        this.cameras.main.shake(340, 0.015);
        this.impactVfx.playHollowShockwave(boss.sprite.x, boss.sprite.y, 0xfacc15, 4.2, {
          segments: 6,
          durationMs: 420,
          shards: 10,
        });
        this.impactVfx.playParryOrBreakBurst(boss.sprite.x, boss.sprite.y, 'break');
        if (this.physics?.world) {
          this.physics.world.timeScale = 2.8;
        }
        this.time.timeScale = 0.35;
        this.time.delayedCall(210, () => {
          if (this.physics?.world) {
            this.physics.world.timeScale = 1;
          }
          this.time.timeScale = 1;
        });
      },
      onAllWavesCleared: () => {
        if (this.battleEnded) return;
        this.onCurrentRoomEncounterCleared();
      },
      onRouteGateRequested: () => this.openRouteGate(),
      onObjectiveCoreLost: () => {
        this.game.events.emit('hud:banner', '⚠ 天工陣眼崩毀 — B 線額外獎勵 ×1.5 已失效（戰鬥繼續）');
        this.cameras.main.shake(200, 0.008);
      },
      onObjectiveResolved: (survived) => {
        if (survived) {
          this.soundMgr.playLikeDing();
          this.game.events.emit('hud:banner', '✦ 守護成功！天工陣眼完好 — B 線獎勵 ×1.5 保留');
          this.emitStandbyChatter('defend_clear');
        } else {
          this.game.events.emit('hud:banner', '守點結束 · 陣眼已崩毀');
        }
      },
    });

    this.cameras.main.setBounds(0, 0, 2400, 740);
    this.cameras.main.startFollow(this.playerCollider, true, 0.12, 0.12);
    this.cameras.main.setDeadzone(180, 80);

    this.inputManager = new InputManager(this);
    this.projectileSystem = new ProjectileSystem(this, this.GROUND_Y);

    this.controllers = {
      qingxiao: new QingxiaoController(),
      huohua: new HuohuaController(),
      chisa: new ChisaController(),
    };
    this.charContext = this.createCharacterContext();

    for (const id of this.PARTY_ORDER) {
      this.controllers[id].init(this.charContext);
    }
    this.loadMuramasaRoom('r01_bridge', 220, 0, 1, false);
    this.applyUnlockedRelicStartBonuses();
    this.activeController.onEnterActive(this.charContext, this.time.now);
    this.playHeroAnim('idle', -1);

    const onHudMove = (x: number) => {
      this.inputManager.setVirtualMoveX(x);
    };
    const onHudMoveY = (y: number) => {
      this.inputManager.setVirtualMoveY(y);
    };
    const onHudAction = (action: ActionName) => {
      this.soundMgr.unlock();
      this.inputManager.triggerVirtualAction(action, this.time.now);
    };
    const onHudAttackRelease = () => {
      this.inputManager.releaseVirtualAttack();
    };
    const onHudSkill1Release = () => {
      this.inputManager.releaseVirtualSkill1();
    };
    const onHudSkill2Release = () => {
      this.inputManager.releaseVirtualSkill2();
    };
    const onHudDashRelease = () => {
      this.inputManager.releaseVirtualDash();
    };
    const onHudAssistBreak = () => {
      this.performAssistBarrierBreak();
    };
    const onHudSelectWave = (waveNum: number) => {
      this.soundMgr.unlock();
      this.cancelOpeningCeremony();
      this.clearRouteGate();
      this.waveManager.startWave(waveNum, this.playerX);
    };
    const onHudTestAction = (payload: TestActionPayload) => {
      this.handleTestAction(payload);
    };
    const onHudFinishBattle = () => {
      this.finishBattleAndShowResult(true);
    };
    const onHudReturnHub = () => {
      this.returnToHub();
    };

    this.game.events.on('hud:move', onHudMove);
    this.game.events.on('hud:moveY', onHudMoveY);
    this.game.events.on('hud:action', onHudAction);
    this.game.events.on('hud:attackRelease', onHudAttackRelease);
    this.game.events.on('hud:skill1Release', onHudSkill1Release);
    this.game.events.on('hud:skill2Release', onHudSkill2Release);
    this.game.events.on('hud:dashRelease', onHudDashRelease);
    this.game.events.on('hud:assistBreakBarrier', onHudAssistBreak);
    this.game.events.on('hud:selectWave', onHudSelectWave);
    this.game.events.on('hud:testAction', onHudTestAction);
    this.game.events.on('hud:finishBattle', onHudFinishBattle);
    this.game.events.on('hud:returnHub', onHudReturnHub);

    const onResize = (sz: Phaser.Structs.Size) => {
      if (this.cameras?.main) {
        this.cameras.main.setSize(sz.width, sz.height);
        if (!this.tweens.isTweening(this.cameras.main) && !this.bossIntro?.isActive()) {
          this.cameras.main.setZoom(RENDER_SCALE);
        }
      }
      this.layoutCinematicLetterbox(sz.width, sz.height);
    };
    this.scale.on('resize', onResize);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      try {
        this.scale.off('resize', onResize);
        this.game.events.off('hud:move', onHudMove);
        this.game.events.off('hud:moveY', onHudMoveY);
        this.game.events.off('hud:action', onHudAction);
        this.game.events.off('hud:attackRelease', onHudAttackRelease);
        this.game.events.off('hud:skill1Release', onHudSkill1Release);
        this.game.events.off('hud:skill2Release', onHudSkill2Release);
        this.game.events.off('hud:dashRelease', onHudDashRelease);
        this.game.events.off('hud:assistBreakBarrier', onHudAssistBreak);
        this.game.events.off('hud:selectWave', onHudSelectWave);
        this.game.events.off('hud:testAction', onHudTestAction);
        this.game.events.off('hud:finishBattle', onHudFinishBattle);
        this.game.events.off('hud:returnHub', onHudReturnHub);
        this.controllers?.[this.activeCharId]?.onExitActive(this.charContext, this.time?.now ?? 0);
        this.cancelActiveBeats();
        this.cancelOpeningCeremony();
        this.clearRouteGate();
        this.cancelActiveDash(false);
        this.releaseHitstopFreeze();
        if (this.time) this.time.timeScale = 1;
        if (this.physics?.world) this.physics.world.timeScale = 1;
        this.soundMgr.setBgmMood('none');
        if (this.outgoingAssistSprite) {
          this.outgoingAssistSprite.destroy();
          this.outgoingAssistSprite = null;
        }
        if (this.cameras?.main) {
          this.tweens?.killTweensOf(this.cameras.main);
          this.cameras.main.setZoom(RENDER_SCALE);
          this.cameras.main.resetPostPipeline();
        }
        this.battlePostFx = null;
        this.heroRimPipeline = null;
        this.destroyCinematicLetterbox();
        this.bossIntro?.destroy();
        this.bossIntro = null;
        this.slashRibbon?.destroy();
        this.slashRibbon = null;
        this.impactVfx?.destroy();
        this.stageMap?.destroy();
        this.stageMap = null;
        this.stageProps?.destroy();
        this.stageProps = null;
        this.roomProps?.destroy();
        this.roomProps = null;
        this.waveManager?.destroy();
      } catch (err) {
        console.error('[BattleScene.SHUTDOWN]', err);
      }
    });

    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => {
      if (ev.key >= '1' && ev.key <= '5') {
        this.soundMgr.unlock();
        this.cancelOpeningCeremony();
        this.clearRouteGate();
        this.waveManager.startWave(Number(ev.key), this.playerX);
      }
    });

    this.scene.launch('HUDScene');

    // Stage Opening Ceremony: camera zoom settle + hero arrival portal + Stage Title Emblem before Wave 1
    const stageEntry = getStageEntry(this.stageId);
    const activeHeroColor = hexToNumber(this.charCfg.hud.themeColor);
    this.cameras.main.fadeIn(320, 4, 8, 18);
    this.cameras.main.setZoom(1.1 * RENDER_SCALE);
    this.cameraZoomTo(1.0, 820, 'Sine.easeOut');

    this.impactVfx.playSpawnRift(420, this.GROUND_Y, activeHeroColor, false);
    this.playerSprite.setAlpha(0).setScale(this.BASE_SCALE * 1.14, this.BASE_SCALE * 0.86);
    this.tweens.add({
      targets: this.playerSprite,
      alpha: 1,
      scaleX: this.BASE_SCALE,
      scaleY: this.BASE_SCALE,
      duration: 280,
      ease: 'Back.easeOut',
    });

    this.soundMgr.playStageIntro();
    this.time.delayedCall(80, () => {
      if (!this.scene.isActive() || this.battleEnded) return;
      this.game.events.emit('hud:stageIntro', {
        title: stageEntry.title,
        subtitle: `${stageEntry.factionTheme} · 壓軸威脅：${stageEntry.bossName}`,
        accentColor: stageEntry.accentColor,
      });
    });

    this.openingWaveTimer = this.time.delayedCall(720, () => {
      this.openingWaveTimer = null;
      if (!this.scene.isActive() || this.battleEnded) return;
      this.game.events.emit('hud:dialogue', {
        lines: getStage1OpeningDialogue(this.PARTY_ORDER[0], this.PARTY_ORDER[1]),
        onDone: () => {
          if (this.scene.isActive() && !this.battleEnded && this.currentRoom.id === 'r01_bridge') {
            this.game.events.emit('hud:banner', '🗺 自由探索開啟！向右走並以【重擊／戰技】斬開素白氣障');
          }
        },
      });
    });

    if (gameState.activeRelayBuff) {
      const badge = gameState.activeRelayBuff.shortBadge;
      this.time.delayedCall(1850, () => {
        if (this.scene.isActive() && !this.battleEnded) {
          this.game.events.emit('hud:banner', `${badge} 特調增益生效中！`);
        }
      });
    }
    this.emitHudSnapshot();
  }

  private cancelOpeningCeremony(): void {
    if (this.openingWaveTimer) {
      this.openingWaveTimer.remove(false);
      this.openingWaveTimer = null;
    }
    if (this.playerSprite?.active) {
      this.playerSprite.setAlpha(1);
      this.playerSprite.setScale(this.BASE_SCALE);
    }
  }

  // ------------------------------------------------------------------
  // Stage 1 A / B 分歧路線（docs/stage1_finale_spec.md §2）
  // ------------------------------------------------------------------
  private openRouteGate(): void {
    if (this.battleEnded) return;
    this.clearRouteGate();
    this.soundMgr.playWaveStart();
    this.routeGate = new RouteGate(this, this.playerX, this.GROUND_Y, (route) =>
      this.onRouteChosen(route)
    );
    this.impactVfx.playSpawnRift(this.playerX, this.GROUND_Y, 0xe8c77b, false);
    this.game.events.emit('hud:banner', '⑂ 路線分歧 · 走入門扉停留片刻即可選擇路線');
    this.emitStandbyChatter('route_gate');
  }

  private onRouteChosen(route: StageRouteId): void {
    if (this.battleEnded) return;
    this.soundMgr.playSortieLaunch();
    this.cameraZoomTo(1.08, 320, 'Sine.easeOut');
    this.routeTransitionTimer = this.time.delayedCall(420, () => {
      if (!this.scene.isActive() || this.battleEnded) return;
      if (route === 'B') {
        this.cameras.main.flash(120, 255, 170, 110);
        this.stageMap?.setDuskMode(true, 800);
        this.battlePostFx?.setDuskMood(true);
        this.soundMgr.setBgmMood('mengzhou_dusk');
        this.soundMgr.playStageIntro();
        this.game.events.emit('hud:stageIntro', {
          title: '夢樞天羅 · 異變裂隙',
          subtitle: 'B 路線 · 劫炎異變 · 通關獎勵 ×1.5',
          accentColor: 0xff7a3d,
        });
        this.emitStandbyChatter('route_b_enter');
      } else {
        this.cameras.main.flash(120, 190, 255, 240);
        this.game.events.emit('hud:banner', 'A 路線 · 玄方正道 — 前進匣林苑！');
      }
      this.routeTransitionTimer = this.time.delayedCall(780, () => {
        this.routeTransitionTimer = null;
        if (!this.scene.isActive() || this.battleEnded) return;
        this.cameraZoomTo(1, 360, 'Sine.easeInOut');
        this.clearRouteGate();
        this.waveManager.chooseRoute(route, this.playerX);
      });
    });
  }

  private clearRouteGate(): void {
    if (this.routeTransitionTimer) {
      this.routeTransitionTimer.remove(false);
      this.routeTransitionTimer = null;
    }
    this.routeGate?.destroy();
    this.routeGate = null;
  }

  private onJadeStoneShattered(x: number, y: number): void {
    this.soundMgr.playBreak();
    const awakenedPlatforms = this.stageProps?.activateFloatingPlatforms() ?? false;
    this.stageMap?.setUpdraftsActive(true);
    if (awakenedPlatforms || this.currentRoom.updraftXs.length > 0) {
      this.game.events.emit('hud:banner', '✦ 共鳴陣石擊破 · 浮空機關台與巡霄氣流已啟動！');
    }
    this.cameras.main.shake(160, 0.007);
    this.impactVfx.playEnemyDefeatBurst(x, y, 0x38f2d1, false);
    this.impactVfx.playHollowShockwave(x, y, 0x38f2d1, 2.6, {
      segments: 6,
      durationMs: 360,
      shards: 8,
    });
    // 爆波：半徑 180px 傷害 120＋破韌 30（不再回頭打機關石，避免遞迴）
    for (const enemy of this.waveManager.enemies) {
      if (!enemy.isAlive()) continue;
      if (Math.abs(enemy.sprite.x - x) <= 180 && Math.abs(enemy.sprite.y - y) <= 150) {
        const dir = enemy.sprite.x >= x ? 1 : -1;
        this.applyHitToEnemy(enemy, 120, 30, dir * 220, -160, 60, x);
      }
    }
    // 全隊共鳴能量 +20%
    this.energy = Math.min(this.maxEnergy, this.energy + this.maxEnergy * 0.2);
    for (const id of this.PARTY_ORDER) {
      if (id === this.activeCharId) continue;
      const slot = this.party[id];
      slot.energy = Math.min(this.maxEnergy, slot.energy + this.maxEnergy * 0.2);
    }
    this.game.events.emit('hud:banner', '💠 青玉機關陣石擊碎！全隊共鳴能量 +20%');
  }

  private finishBattleAndShowResult(victory: boolean): void {
    if (this.battleEnded) return;
    this.battleEnded = true;
    this.cancelOpeningCeremony();
    this.clearRouteGate();
    this.cancelActiveDash(false);
    this.hitstopUntil = 0;
    this.releaseHitstopFreeze();
    this.bulletTimeUntil = 0;
    this.time.timeScale = 1;
    if (this.physics?.world) {
      this.physics.world.timeScale = 1;
    }
    this.soundMgr.setBgmMood('none');
    this.soundMgr.unlock();

    const waveState = this.waveManager.getHudWaveState();
    const aliveZeroBonus = waveState.aliveCount === 0 ? 1 : 0;
    const cleared = victory
      ? waveState.totalWaves
      : Math.max(this.wavesClearedCount, waveState.waveIndex - 1 + aliveZeroBonus);

    gameState.buildAndStoreReport({
      stageId: this.stageId,
      victory,
      durationMs: Math.max(1000, this.time.now - this.battleStartTimeMs),
      totalDamage: this.totalDamageDealt,
      maxCombo: Math.max(this.maxComboReached, this.combo),
      breakCount: this.breakCount,
      parryCount: this.parryCount,
      perfectDodgeCount: this.perfectDodgeCount,
      tagSwitchCount: this.tagSwitchCount,
      damageTaken: this.damageTakenTotal,
      wavesCleared: cleared,
      totalWaves: waveState.totalWaves,
      routeId: gameState.stage1BRouteCleared ? 'B' : 'A',
      routeBonusMult: victory && gameState.stage1BRouteCleared ? 1.5 : 1,
    });

    if (victory && this.cameras?.main) {
      this.cameras.main.fadeOut(240, 4, 8, 18);
    }

    const gameRef = this.game;
    const delayMs = victory ? 240 : 0;
    window.setTimeout(() => {
      try {
        const mgr = gameRef.scene;
        if (mgr.isActive('HUDScene') || mgr.isPaused('HUDScene')) {
          mgr.stop('HUDScene');
        }
        mgr.stop('BattleScene');
        mgr.start('ResultScene');
      } catch (err) {
        console.error('[BattleScene.finishBattleAndShowResult]', err);
      }
    }, delayMs);
  }

  private returnToHub(): void {
    if (this.battleEnded) return;
    this.battleEnded = true;
    this.cancelOpeningCeremony();
    this.clearRouteGate();
    this.cancelActiveDash(false);
    this.hitstopUntil = 0;
    this.releaseHitstopFreeze();
    this.bulletTimeUntil = 0;
    this.time.timeScale = 1;
    if (this.physics?.world) {
      this.physics.world.timeScale = 1;
    }
    this.soundMgr.setBgmMood('none');
    const gameRef = this.game;
    window.setTimeout(() => {
      try {
        const mgr = gameRef.scene;
        if (mgr.isActive('HUDScene') || mgr.isPaused('HUDScene')) {
          mgr.stop('HUDScene');
        }
        mgr.stop('BattleScene');
        mgr.start('HubScene');
      } catch (err) {
        console.error('[BattleScene.returnToHub]', err);
      }
    }, 0);
  }

  update(_time: number, delta: number): void {
    if (this.battleEnded) return;
    const now = this.time.now;

    if (now < this.hitstopUntil) {
      if (!this.hitstopFrozen) this.engageHitstopFreeze();
      return;
    } else if (this.hitstopFrozen) {
      this.releaseHitstopFreeze();
    }

    this.physicsRateCheckMs += delta;
    if (this.physicsRateCheckMs >= 2000) {
      this.physicsRateCheckMs = 0;
      this.syncPhysicsRateToDisplay();
    }

    if (this.dashCharges < this.DASH_MAX_CHARGES) {
      const speedMult = gameState.activeRelayBuff?.dashRechargeMult ?? 1;
      this.dashRechargeElapsed += delta * speedMult;
      while (
        this.dashCharges < this.DASH_MAX_CHARGES &&
        this.dashRechargeElapsed >= this.DASH_RECHARGE_MS
      ) {
        this.dashRechargeElapsed -= this.DASH_RECHARGE_MS;
        this.dashCharges += 1;
      }
      if (this.dashCharges >= this.DASH_MAX_CHARGES) {
        this.dashRechargeElapsed = 0;
      }
    }

    this.inputManager.update(now);

    if (this.bulletTimeUntil > 0 && now >= this.bulletTimeUntil) {
      this.bulletTimeUntil = 0;
      this.time.timeScale = 1;
      this.physics.world.timeScale = 1;
      this.battlePostFx?.setBulletTimeActive(false);
    }

    // Safety floor guard
    if (this.playerBody.bottom > this.GROUND_Y + 2) {
      this.playerCollider.y = this.GROUND_Y - this.playerBody.height / 2;
      this.playerBody.reset(this.playerCollider.x, this.playerCollider.y);
    }

    const onFloor = this.playerBody.blocked.down || this.playerBody.touching.down;
    if (onFloor) {
      if (!this.wasOnFloor) {
        this.spawnGroundDust(this.playerX, this.playerBody.bottom, 6, 48);
        this.activeController.onLand(this.charContext, now);
      }
      this.jumpCount = 0;
    }
    this.wasOnFloor = onFloor;

    if (now < this.ultHoverUntil) {
      const bob =
        this.hoverBobAmp > 0 ? Math.sin((now - this.hoverStartMs) * 0.007) * this.hoverBobAmp : 0;
      const hoverTargetY = this.GROUND_Y - this.hoverTargetHeight + bob;
      this.playerBody.setAllowGravity(false);
      this.playerBody.setVelocityX(0);
      this.playerBody.setVelocityY((hoverTargetY - this.playerBody.center.y) * 10);
    } else {
      this.playerBody.setAllowGravity(true);
      const gravScale = this.activeController.getGravityScale(this.charContext, now, onFloor);
      this.playerBody.setGravityY(-1400 * (1 - gravScale));
      if (!onFloor && this.playerBody.velocity.y > this.charCfg.airPhysics.maxFallSpeed) {
        this.playerBody.setVelocityY(this.charCfg.airPhysics.maxFallSpeed);
      }
    }

    if (this.combo > 0) {
      this.comboResetTimer -= delta;
      if (this.comboResetTimer <= 0) {
        this.combo = 0;
      }
    }

    this.playerSprite.setPosition(this.playerBody.center.x, this.playerBody.bottom);

    if (this.isDashing) {
      this.ghostTimer -= delta;
      if (this.ghostTimer <= 0) {
        this.ghostTimer = 45;
        this.spawnGhostAfterimage(this.activeController.getDashTint());
      }
    } else if (now < this.trailUntil) {
      this.trailCooldown -= delta;
      if (this.trailCooldown <= 0) {
        this.trailCooldown = this.trailIntervalMs;
        this.spawnGhostAfterimage(this.trailTint, this.trailAlpha);
      }
    }

    if (this.isHurt && now >= this.hurtStunUntil) {
      this.isHurt = false;
    }

    const heroThemeNum = hexToNumber(this.charCfg.hud.themeColor);
    const auraBoost =
      this.activeHeroForm === 'alt' ||
      now < this.ultHoverUntil ||
      this.activeController.getSuperArmorConfig(now).active;
    this.battlePostFx?.step(delta);
    this.heroRimPipeline?.setState(
      this.waveManager.getRoute() === 'B',
      auraBoost,
      heroThemeNum,
      delta
    );

    if (this.bossIntro?.isActive()) {
      this.playerBody.setVelocityX(0);
      this.playerSprite.setPosition(this.playerBody.center.x, this.playerBody.bottom);
      this.stageMap?.update(
        now,
        delta,
        this.playerX,
        this.playerBody.bottom,
        this.playerBody,
        onFloor,
        heroThemeNum,
        auraBoost
      );
      this.emitHudSnapshot();
      return;
    }

    this.handleActions(now, onFloor);
    this.handleMovement(onFloor);

    // Smooth horizontal friction during attacks so step impulses don't ice-skate across the stage
    if (this.isAttacking && !this.isDashing && now >= this.dashImpulseUntil && now >= this.ultHoverUntil) {
      const vx = this.playerBody.velocity.x;
      if (Math.abs(vx) > 0) {
        const decay = Math.exp(-delta * 0.011);
        this.playerBody.setVelocityX(Math.abs(vx) < 8 ? 0 : vx * decay);
      }
    }

    // P2: Grounded 60/120fps run-gait micro-bob so 4/6-frame run cycles feel weightful instead of sliding
    let runBobY = 0;
    const curAnimKey = this.playerSprite.anims.currentAnim?.key ?? '';
    if (onFloor && !this.isAttacking && !this.isDashing && (curAnimKey.endsWith('_run') || curAnimKey.endsWith('_saw_run'))) {
      this.runBobPhase += delta * 0.022;
      runBobY = -Math.abs(Math.sin(this.runBobPhase)) * 2.0;
    } else {
      this.runBobPhase = 0;
    }

    this.playerSprite.setPosition(this.playerBody.center.x, this.playerBody.bottom + runBobY);

    this.slashRibbon?.update(delta);
    this.activeController.update(this.charContext, now, delta, onFloor);
    this.projectileSystem.update(
      delta,
      this.waveManager.enemies,
      this.playerX,
      this.playerCenterY,
      (target, dmg, tough, kbx, kby, hitstopMs, sourceX) =>
        this.applyHitToEnemy(target, dmg, tough, kbx, kby, hitstopMs, sourceX),
      (rx, ry, col) => this.spawnRingVfx(rx, ry, col)
    );
    if (this.roomAmbushPending && !this.roomTransitioning) {
      const triggerLine = this.currentRoom.id === 'r01_bridge' ? 480 : this.currentRoom.kind === 'boss' ? 240 : Math.min(440, this.currentRoom.width * 0.23);
      if (this.playerX >= triggerLine && this.playerX <= this.currentRoom.width - 200) {
        this.roomAmbushPending = false;
        this.roomAmbushLocked = true;
        this.soundMgr.playWaveStart();
        if (this.currentRoom.kind !== 'boss') {
          this.game.events.emit('hud:banner', `🔒 ${this.currentRoom.name} · 遭遇結界升起！全滅敵群解除封鎖`);
        }
        this.waveManager.beginRoomEncounter(this.playerX);
      }
    }

    this.waveManager.update(delta, this.playerX, this.playerCenterY, now, this.isDashing);
    this.stageProps?.update(delta);
    this.roomProps?.update(
      delta,
      this.playerX,
      this.playerBody.bottom,
      this.activeCharId,
      this.roomAmbushLocked
    );
    this.routeGate?.update(delta, this.playerX, this.playerBody.bottom);
    this.stageMap?.update(
      now,
      delta,
      this.playerX,
      this.playerBody.bottom,
      this.playerBody,
      onFloor,
      heroThemeNum,
      auraBoost,
      this.isDashing
    );
    this.emitHudSnapshot();
  }

  private handleMovement(onFloor: boolean): void {
    if (this.isDashing || this.isHurt) return;

    const moveX = this.inputManager.getMoveX();
    if (this.isAttacking) {
      if (this.canCancelAttack && moveX !== 0) {
        this.isAttacking = false;
        this.canCancelAttack = false;
      } else {
        return;
      }
    }

    const speedMult = this.activeController.getMoveSpeedMultiplier?.(this.time.now) ?? 1;
    const speed = this.charCfg.baseStats.moveSpeed * speedMult;
    const loco = this.activeController.getLocomotionAnimKeys?.(this.time.now) ?? {
      idle: 'idle' as HeroAnimKey,
      run: 'run' as HeroAnimKey,
    };
    const runKey = this.resolveHeroAnimKey(loco.run);
    const idleKey = this.resolveHeroAnimKey(loco.idle);

    if (moveX !== 0) {
      this.playerBody.setVelocityX(moveX * speed);
      this.facing = moveX > 0 ? 1 : -1;
      this.playerSprite.setFlipX(this.facing < 0);
      if (onFloor && this.playerSprite.anims.currentAnim?.key !== runKey) {
        this.playHeroAnim(loco.run, -1);
      }
    } else {
      this.playerBody.setVelocityX(0);
      if (onFloor && this.playerSprite.anims.currentAnim?.key !== idleKey) {
        this.playHeroAnim(loco.idle, -1);
      }
    }
  }

  private handleActions(now: number, onFloor: boolean): void {
    if (
      now >= this.switchReadyAt &&
      now >= this.tagSwitchLockedUntil &&
      now >= this.ultHoverUntil &&
      this.inputManager.consumeAction('switch', now)
    ) {
      this.performTagSwitch(now);
      return;
    }

    if (this.isHurt) return;
    if (this.isAttacking && this.isInvulnerable) return;

    if (this.energy >= this.maxEnergy && this.inputManager.consumeAction('ult', now)) {
      this.activeController.onUltimate(this.charContext, now);
      return;
    }

    if (this.dashCharges > 0 && now >= this.dashReadyAt && this.inputManager.consumeAction('dash', now)) {
      this.performDash(now);
      return;
    }

    if (
      onFloor &&
      this.playerBody.bottom < this.GROUND_Y - 6 &&
      this.inputManager.isDownHeld() &&
      this.inputManager.consumeAction('jump', now)
    ) {
      // 「下＋跳」 drop through a floating stone platform
      this.dropThroughUntil = now + 240;
      this.playerBody.setVelocityY(60);
      this.playerBody.y += 3;
      this.jumpCount = 1;
      return;
    }

    if (
      !onFloor &&
      this.isDashing &&
      this.activeController.onAirDashJump &&
      this.inputManager.consumeAction('jump', now)
    ) {
      this.cancelActiveDash(false);
      if (this.activeController.onAirDashJump(this.charContext, now)) {
        return;
      }
    }

    if (this.jumpCount < 2 && this.inputManager.consumeAction('jump', now)) {
      this.cancelActiveDash(false);
      this.isAttacking = false;
      this.canCancelAttack = false;
      this.playerBody.setVelocityY(-this.charCfg.baseStats.jumpForce);
      this.jumpCount += 1;
      this.playHeroAnim('jump', 0);
      this.soundMgr.playDash();
      this.spawnRingVfx(
        this.playerX,
        this.playerBody.bottom - 10,
        this.activeController.getDashTint()
      );
      if (onFloor) {
        this.spawnGroundDust(this.playerX, this.playerBody.bottom, 5, 42);
      }
      return;
    }

    if (this.activeController.hasSkill1HoldAction) {
      // Drain immediate press buffer so short tap fires once on release while hold (>=280ms) fires once on hold.
      this.inputManager.consumeAction('skill1', now);
      if (this.inputManager.isSkill1HoldTriggered()) {
        if (this.activeController.onSkill1HoldTick(this.charContext, now)) {
          return;
        }
      }
      if (this.inputManager.consumeSkill1TapRelease(now)) {
        this.activeController.onSkill1(this.charContext, now, onFloor);
        return;
      }
    } else {
      if (this.inputManager.consumeAction('skill1', now)) {
        this.activeController.onSkill1(this.charContext, now, onFloor);
        return;
      }
      if (this.inputManager.isSkill1Held()) {
        if (this.activeController.onSkill1HoldTick(this.charContext, now)) {
          return;
        }
      }
    }

    if (this.inputManager.consumeSkill2Release()) {
      this.activeController.onSkill2Release?.(this.charContext, now);
    }

    if (this.inputManager.consumeAction('skill2', now)) {
      this.cancelActiveDash(false);
      this.activeController.onSkill2(this.charContext, now);
      return;
    }

    const suppressHeavy = Boolean(this.activeController.suppressHeavyAttack?.(now));
    if (suppressHeavy) {
      // Drain internal 300ms flag without firing onHeavyAttack so Chainsaw Sawing_Loop runs uninterrupted
      this.inputManager.isHeavyAttackTriggered(now);
    } else if (!this.isDashing && this.inputManager.isHeavyAttackTriggered(now)) {
      this.activeController.onHeavyAttack(this.charContext, now, onFloor);
      return;
    }

    if ((!this.isAttacking || this.canCancelAttack) && this.inputManager.consumeAction('attack', now)) {
      if (this.bulletTimeUntil > now) {
        this.bulletTimeUntil = 0;
        this.time.timeScale = 1;
        this.physics.world.timeScale = 1;
        this.battlePostFx?.setBulletTimeActive(false);
        this.activeController.onDodgeCounter(this.charContext, now);
      } else {
        this.activeController.onNormalAttack(this.charContext, now, onFloor);
      }
    }
  }

  private cancelActiveDash(stopX = false): void {
    this.dashImpulseUntil = 0;
    if (this.dashImpulseTimer) {
      this.dashImpulseTimer.remove(false);
      this.dashImpulseTimer = null;
    }
    if (this.dashEndTimer) {
      this.dashEndTimer.remove(false);
      this.dashEndTimer = null;
    }
    if (this.isDashing) {
      this.isDashing = false;
      this.isInvulnerable = false;
    }
    if (stopX && this.playerBody) {
      this.playerBody.setVelocityX(0);
    }
  }

  private performDash(now: number): void {
    this.cancelActiveDash(false);
    this.dashCharges = Math.max(0, this.dashCharges - 1);
    this.dashReadyAt = now + this.DASH_CHAIN_GAP_MS;
    this.isDashing = true;
    this.isAttacking = false;
    this.canCancelAttack = false;
    this.isInvulnerable = true;
    this.ghostTimer = 0;

    const moveX = this.inputManager.getMoveX();
    if (moveX !== 0) {
      this.facing = moveX > 0 ? 1 : -1;
      this.playerSprite.setFlipX(this.facing < 0);
    }

    this.playHeroAnim('dash', 0);
    this.soundMgr.playDash();
    this.playerBody.setVelocity(this.facing * this.DASH_SPEED, 0);
    if (this.playerBody.blocked.down || this.playerBody.touching.down) {
      this.spawnGroundDust(this.playerX, this.GROUND_Y, 6, 56);
    }

    let triggeredEnemy: EnemyUnit | null = null;
    for (const enemy of this.waveManager.enemies) {
      if (!enemy.isAlive()) continue;
      if (enemy.state !== 'telegraph' && enemy.state !== 'attack') continue;
      const dist = Phaser.Math.Distance.Between(
        this.playerX,
        this.playerCenterY,
        enemy.sprite.x,
        enemy.sprite.y
      );
      if (dist < 235) {
        triggeredEnemy = enemy;
        this.triggerPerfectDodge(now, enemy);
        break;
      }
    }

    const endDash = () => {
      this.dashEndTimer = null;
      this.isDashing = false;
      this.isInvulnerable = false;
      this.playerBody.setVelocityX(0);
      if (triggeredEnemy && triggeredEnemy.isAlive()) {
        this.facing = triggeredEnemy.sprite.x >= this.playerX ? 1 : -1;
        this.playerSprite.setFlipX(this.facing < 0);
      }
    };

    const sceneDurationMs = triggeredEnemy
      ? Math.round(this.DASH_DURATION_MS * this.time.timeScale)
      : this.DASH_DURATION_MS;
    this.dashEndTimer = this.time.delayedCall(sceneDurationMs, endDash);
  }

  private scheduleActiveBeat(delayMs: number, cb: () => void): Phaser.Time.TimerEvent {
    const timer = this.time.delayedCall(delayMs, () => {
      const i = this.activeBeatTimers.indexOf(timer);
      if (i >= 0) this.activeBeatTimers.splice(i, 1);
      if (!this.scene.isActive()) return;
      cb();
    });
    this.activeBeatTimers.push(timer);
    return timer;
  }

  private cancelActiveBeats(): void {
    for (const t of this.activeBeatTimers) t.remove(false);
    this.activeBeatTimers.length = 0;
  }

  private performTagSwitch(now: number): void {
    this.cancelActiveDash(true);
    this.cancelActiveBeats();
    this.tagSwitchLockedUntil = 0;
    this.tagSwitchCount += 1;
    this.switchReadyAt = now + this.switchCooldownMs;
    const outgoingId = this.activeCharId;
    const nextIndex = (this.PARTY_ORDER.indexOf(outgoingId) + 1) % this.PARTY_ORDER.length;
    const incomingId = this.PARTY_ORDER[nextIndex];

    // 1) Save outgoing stats
    this.party[outgoingId] = {
      hp: this.hp,
      maxHp: this.maxHp,
      energy: this.energy,
      s1ReadyAt: this.s1ReadyAt,
      s2ReadyAt: this.s2ReadyAt,
    };

    // P1 / Pillar-3: Allow outgoing controller to spawn a true hitbox-active Quick-Swap Phantom (e.g. Chisa A4 Death Snip / Saw Finisher)
    if (this.outgoingAssistSprite) {
      this.outgoingAssistSprite.destroy();
      this.outgoingAssistSprite = null;
    }
    const handledByController = Boolean(
      this.controllers[outgoingId].onPreTagOut?.(this.charContext, now)
    );
    if (!handledByController) {
      const outX = this.playerSprite.x;
      const outY = this.playerSprite.y;
      const outFlip = this.playerSprite.flipX;
      const outTex = this.playerSprite.texture.key;
      const outTheme = hexToNumber(charactersData[outgoingId].hud.themeColor);
      const outAnimKey = this.anims.exists(`${outgoingId}_skill2`)
        ? `${outgoingId}_skill2`
        : `${outgoingId}_atk4`;

      const assist = this.add
        .sprite(outX, outY, outTex)
        .setOrigin(0.5, this.FEET_ORIGIN_Y)
        .setScale(this.BASE_SCALE * 1.03)
        .setFlipX(outFlip)
        .setAlpha(0.92)
        .setDepth(9.6);
      if (this.heroRimPipeline) {
        assist.setPipeline(HERO_RIM_PIPELINE_KEY);
      }
      this.outgoingAssistSprite = assist;
      if (this.anims.exists(outAnimKey)) {
        assist.play(outAnimKey);
      }
      this.tweens.add({
        targets: assist,
        x: outX - this.facing * 46,
        duration: 280,
        ease: 'Cubic.easeOut',
      });
      this.time.delayedCall(460, () => {
        if (!assist.scene) return;
        assist.setTint(outTheme);
        this.impactVfx.playHollowShockwave(assist.x, assist.y - 44, outTheme, 1.8, {
          durationMs: 240,
          shards: 5,
        });
        this.tweens.add({
          targets: assist,
          alpha: 0,
          scaleX: this.BASE_SCALE * 1.18,
          scaleY: this.BASE_SCALE * 0.86,
          duration: 210,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            if (this.outgoingAssistSprite === assist) {
              this.outgoingAssistSprite = null;
            }
            if (assist.scene) assist.destroy();
          },
        });
      });
    }

    // 2) Fire Outgoing Outro & clean up active visuals
    this.controllers[outgoingId].onOutro(this.charContext, now);
    this.controllers[outgoingId].onExitActive(this.charContext, now);

    // 3) Swap active character + brief 48px tactical rift lunge toward target
    this.activeCharId = incomingId;
    this.activeHeroForm = 'base';
    const next = this.party[incomingId];
    this.hp = next.hp;
    this.maxHp = next.maxHp;
    this.energy = next.energy;
    this.s1ReadyAt = next.s1ReadyAt;
    this.s2ReadyAt = next.s2ReadyAt;

    this.isAttacking = false;
    this.canCancelAttack = false;
    this.isDashing = false;
    this.isHurt = false;
    this.hurtStunUntil = 0;
    this.timedInvulUntil = now + 480;
    this.ultHoverUntil = 0;
    this.hoverTargetHeight = 195;
    this.hoverBobAmp = 0;
    this.trailUntil = 0;
    this.trailCooldown = 0;
    this.lowGravityUntil = 0;
    this.setCinematicLetterbox(false, 120);

    const target = this.getPrimaryTarget(520);
    if (target) {
      this.facing = target.sprite.x >= this.playerX ? 1 : -1;
    }
    const entryX = Phaser.Math.Clamp(this.playerX + this.facing * 52, 72, 2328);
    this.playerCollider.x = entryX;
    this.playerBody.reset(entryX, Math.min(this.playerCollider.y, this.GROUND_Y - 78));
    this.playerBody.setVelocity(this.facing * 240, 140);

    this.tweens.killTweensOf(this.playerSprite);
    this.playerSprite
      .setPosition(entryX, this.playerBody.bottom)
      .setFlipX(this.facing < 0)
      .setAlpha(1)
      .clearTint()
      .setTexture(`hero_${incomingId}`);

    // 4) Enter active + Dual-World Concerto Rift + Voice Callout + Camera Punch
    this.controllers[incomingId].onEnterActive(this.charContext, now);
    this.soundMgr.playTagSwitch();
    this.soundMgr.speakBattleLine(
      this.charCfg.voice?.switchInLine ?? '交給我吧！',
      incomingId
    );
    const themeNum = hexToNumber(this.charCfg.hud.themeColor);
    this.impactVfx.playSpawnRift(entryX, this.GROUND_Y, themeNum, false);
    this.spawnGroundDust(entryX, this.GROUND_Y, 9, 82);
    this.triggerHitstop(52);
    this.cameraZoomPunch(1.065, 110);
    this.battlePostFx?.pulseImpact(0.0055, 0.3, 190);
    const r = (themeNum >> 16) & 0xff;
    const g = (themeNum >> 8) & 0xff;
    const b = themeNum & 0xff;
    this.cameras.main.flash(130, Math.min(255, r + 60), Math.min(255, g + 60), Math.min(255, b + 60));
    this.controllers[incomingId].onIntro(this.charContext, now);
  }

  private triggerPerfectDodge(now: number, threatEnemy?: EnemyUnit): void {
    this.perfectDodgeCount += 1;
    const extraEnergy = gameState.activeRelayBuff?.perfectDodgeEnergyBonus ?? 0;
    this.energy = Math.min(this.maxEnergy, this.energy + 10 + extraEnergy);
    if (this.dashCharges < this.DASH_MAX_CHARGES) {
      this.dashCharges = Math.min(this.DASH_MAX_CHARGES, this.dashCharges + 1);
      if (this.dashCharges >= this.DASH_MAX_CHARGES) {
        this.dashRechargeElapsed = 0;
      }
    }
    this.bulletTimeUntil = now + 1500;
    this.time.timeScale = 0.35;
    this.physics.world.timeScale = 0.35;
    this.soundMgr.playPerfectDodge();
    this.battlePostFx?.setBulletTimeActive(true);
    this.battlePostFx?.pulseImpact(0.0068, 0.34, 220);

    if (threatEnemy && threatEnemy.isAlive()) {
      const tx = threatEnemy.sprite.x;
      const ty = threatEnemy.sprite.y - 10;
      const lockGfx = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(22);
      lockGfx.lineStyle(5, 0xfb7185, 0.45);
      lockGfx.lineBetween(this.playerX, this.playerCenterY - 8, tx, ty);
      lockGfx.lineStyle(2, 0xfacc15, 0.95);
      lockGfx.lineBetween(this.playerX, this.playerCenterY - 8, tx, ty);
      // Diamond target lock reticle
      const r = 22;
      lockGfx.lineStyle(3, 0xfacc15, 0.95);
      lockGfx.strokePoints(
        [
          new Phaser.Geom.Point(tx, ty - r),
          new Phaser.Geom.Point(tx + r, ty),
          new Phaser.Geom.Point(tx, ty + r),
          new Phaser.Geom.Point(tx - r, ty),
        ],
        true
      );
      this.tweens.add({
        targets: lockGfx,
        alpha: 0,
        duration: 240,
        onComplete: () => lockGfx.destroy(),
      });
    }

    this.activeController.onPerfectDodge(this.charContext, now);
  }

  private getPrimaryTarget(maxRange = 1400): EnemyUnit | null {
    let best: EnemyUnit | null = null;
    let bestDist = maxRange;
    for (const enemy of this.waveManager.enemies) {
      if (!enemy.isAlive()) continue;
      const d = Phaser.Math.Distance.Between(
        this.playerX,
        this.playerCenterY,
        enemy.sprite.x,
        enemy.sprite.y
      );
      if (d <= bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  private autoFaceNearestEnemy(maxRange = 420): void {
    const target = this.getPrimaryTarget(maxRange);
    if (!target) return;
    this.facing = target.sprite.x >= this.playerX ? 1 : -1;
    this.playerSprite.setFlipX(this.facing < 0);
  }

  private checkMeleeHit(
    range: number,
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number,
    onEachHit?: (enemy: EnemyUnit) => void
  ): boolean {
    let anyHit = false;
    // Vertical reach anchored to player's actual body so standing on a 150–250px stone platform
    // cannot hit ground mobs below the platform with horizontal melee slashes.
    const meleeTop = this.playerBody.top - 26;
    const meleeBottom = this.playerBody.bottom + 14;
    for (const enemy of this.waveManager.enemies) {
      if (!enemy.isAlive()) continue;
      const dx = enemy.sprite.x - this.playerX;
      const overlapsY = enemy.body.bottom >= meleeTop && enemy.body.top <= meleeBottom;
      if (Math.abs(dx) <= range && overlapsY) {
        this.applyHitToEnemy(enemy, damage, toughnessDamage, kbX, kbY, hitstopMs, this.playerX, true);
        onEachHit?.(enemy);
        anyHit = true;
      }
    }
    this.stageProps?.hitBreakablesInBox(this.playerX, this.playerCenterY, range, 78, damage);
    this.roomProps?.tryHitBarriers(this.playerX, this.playerCenterY, range, 78, damage, this.activeCharId, this.roomAmbushLocked);
    return anyHit;
  }

  private checkAoeHitAt(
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
  ): boolean {
    let anyHit = false;
    for (const enemy of this.waveManager.enemies) {
      if (!enemy.isAlive()) continue;
      const dx = Math.abs(enemy.sprite.x - cx);
      const dy = Math.abs(enemy.body.center.y - cy);
      if (dx <= radiusX && dy <= radiusY) {
        this.applyHitToEnemy(enemy, damage, toughnessDamage, kbX, kbY, hitstopMs, cx, true);
        onEachHit?.(enemy);
        anyHit = true;
      }
    }
    this.stageProps?.hitBreakablesInBox(cx, cy, radiusX, radiusY, damage);
    this.roomProps?.tryHitBarriers(cx, cy, radiusX, radiusY, damage, this.activeCharId, this.roomAmbushLocked);
    return anyHit;
  }

  private applyHitToEnemy(
    target: EnemyUnit,
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number,
    sourceX = this.playerX,
    allowParry = false
  ): void {
    if (!target.isAlive()) return;
    const teamMult = this.time.now < this.outroBuffUntil ? this.outroDmgMult : 1;
    const brewDmgMult = gameState.activeRelayBuff?.damageMult ?? 1;
    const brewBreakMult = gameState.activeRelayBuff?.breakMult ?? 1;
    const ownedRelics = Object.values(EXCLUSIVE_RELICS).filter(
      (r) => r.ownerId === this.activeCharId && gameState.hasRelic(r.id)
    );
    const relicMult = ownedRelics.reduce((m, r) => m * (r.ownerDamageMult ?? 1), 1);
    const boosted = Math.round(damage * teamMult * brewDmgMult * relicMult);
    const boostedTough = Math.round(toughnessDamage * brewBreakMult);
    const isParry = allowParry && target.isParryable();
    const result = target.takeHit(
      isParry ? Math.round(boosted * 1.6) : boosted,
      isParry ? Math.round(target.isBoss() ? 85 : 55 * brewBreakMult) : boostedTough,
      kbX,
      kbY,
      isParry,
      sourceX
    );

    this.combo += 1;
    this.comboResetTimer = 3200;
    this.totalDamageDealt += result.hpDamage;
    this.maxComboReached = Math.max(this.maxComboReached, this.combo);
    if (isParry) this.parryCount += 1;
    if (result.broke) this.breakCount += 1;
    const hitNow = this.time.now;
    let energyGain = 0;
    if (isParry) {
      energyGain = ownedRelics.reduce((g, r) => Math.max(g, r.parryEnergyGain ?? 0), 14);
    } else if (allowParry) {
      if (hitNow - this.lastHitEnergyAt >= 180) {
        energyGain = 3.5;
        this.lastHitEnergyAt = hitNow;
      } else {
        energyGain = 0.6;
      }
    } else {
      if (hitNow - this.lastMultiHitEnergyAt >= 180) {
        energyGain = 1.8;
        this.lastMultiHitEnergyAt = hitNow;
      } else {
        energyGain = 0.3;
      }
    }
    this.energy = Math.min(this.maxEnergy, this.energy + energyGain);

    const hitDir = Math.sign(kbX || this.facing) || 1;
    const isHeavy = isParry || result.broke || hitstopMs >= 65;
    this.impactVfx.playHitBurst(
      target.body.center.x,
      target.body.center.y - 10,
      hitDir,
      isHeavy,
      this.activeController.getHitSparkColors(),
      { guarded: result.guarded, scale: isHeavy ? 1.18 : 1.05 }
    );

    if (isParry) {
      this.impactVfx.playParryOrBreakBurst(target.body.center.x, target.body.center.y - 14, 'parry');
      this.soundMgr.playParry();
      this.battlePostFx?.pulseImpact(0.0085, 0.42, 210);
      this.triggerHitstop(130);
      this.cameras.main.shake(190, 0.015);
      this.cameraZoomPunch(1.12, 130);
      this.game.events.emit('hud:banner', '彈刀成功！PARRY!');
    } else if (result.broke) {
      this.impactVfx.playParryOrBreakBurst(target.body.center.x, target.body.center.y - 14, 'break');
      this.soundMgr.playBreak();
      this.battlePostFx?.pulseImpact(0.0092, 0.46, 230);
      this.triggerHitstop(135);
      this.cameras.main.shake(210, 0.016);
      this.cameraZoomPunch(1.12, 135);
      this.game.events.emit('hud:banner', '韌性擊破！BREAK!');
    } else {
      const heavyHit = hitstopMs >= 65 && !result.guarded;
      this.soundMgr.playHit(heavyHit);
      if (hitstopMs > 0) this.triggerHitstop(hitstopMs);
      this.cameras.main.shake(
        result.guarded ? 45 : heavyHit ? 105 : 70,
        result.guarded ? 0.0025 : heavyHit ? 0.0095 : 0.0055
      );
      if (heavyHit) {
        this.battlePostFx?.pulseImpact(0.0046, 0.24, 140);
        this.cameraZoomPunch(1.065, 100);
      } else if (!result.guarded && hitstopMs >= 45) {
        this.cameraZoomPunch(1.022, 65);
      }
    }
  }

  private onEnemyStrike(payload: EnemyStrikePayload): void {
    if (this.isInvulnerable || this.godMode || this.time.now < this.hurtInvulUntil) return;

    const dy = Math.abs(this.playerCenterY - payload.hitY);
    if (dy > (payload.hitHalfHeight ?? 110)) return;

    let hit = false;
    if (payload.hitMinX !== undefined && payload.hitMaxX !== undefined) {
      hit = this.playerX >= payload.hitMinX && this.playerX <= payload.hitMaxX;
    } else {
      const dist = Phaser.Math.Distance.Between(
        this.playerX,
        this.playerCenterY,
        payload.hitX,
        payload.hitY
      );
      const insideSafeEye =
        payload.innerSafeRadius !== undefined && dist < payload.innerSafeRadius;
      hit = dist <= payload.hitRadius && !insideSafeEye;
    }

    if (hit) {
      this.applyDamageToPlayer(
        payload.damage,
        payload.knockbackX,
        payload.knockbackY,
        payload.sourceX
      );
    }
  }

  private applyDamageToPlayer(
    damage: number,
    kbX: number,
    kbY: number,
    sourceX: number
  ): void {
    const now = this.time.now;
    if (
      this.isInvulnerable ||
      this.godMode ||
      now < this.hurtInvulUntil ||
      now < this.timedInvulUntil
    ) {
      return;
    }

    const armor = this.activeController.getSuperArmorConfig(now);
    let incoming = Math.round(damage * (armor.active ? armor.damageMultiplier : 1));
    if (now < this.partyShieldUntil && this.partyShieldHp > 0) {
      const absorbed = Math.min(this.partyShieldHp, incoming);
      this.partyShieldHp -= absorbed;
      incoming -= absorbed;
      if (incoming <= 0) {
        this.soundMgr.playParry();
        this.spawnRingVfx(this.playerX, this.playerCenterY - 8, 0xc084fc, 1.15);
        return;
      }
    }
    this.damageTakenTotal += incoming;
    this.hp = Math.max(100, this.hp - incoming);
    this.soundMgr.playHit(!armor.active);
    this.playerSprite.setTintFill(armor.active ? armor.flashColor : 0xff4d6d);
    this.cameras.main.shake(armor.active ? 60 : 120, armor.active ? 0.005 : 0.01);
    const pushDir = this.playerX >= sourceX ? 1 : -1;
    this.spawnHitSpark(
      this.playerX,
      this.playerCenterY - 12,
      pushDir,
      !armor.active,
      this.activeController.getHitSparkColors()
    );

    this.time.delayedCall(90, () => {
      if (this.playerSprite.active) this.playerSprite.clearTint();
    });

    if (!armor.active) {
      this.cancelActiveDash(false);
      this.isHurt = true;
      this.hurtStunUntil = now + 260;
      this.hurtInvulUntil = now + 750;
      this.isAttacking = false;
      this.canCancelAttack = false;
      this.playerBody.setVelocity(pushDir * Math.max(165, Math.abs(kbX)), Math.min(kbY, -120));
      this.spawnGroundDust(this.playerX, this.GROUND_Y, 7, 56);
      this.tweens.add({
        targets: this.playerSprite,
        alpha: 0.45,
        yoyo: true,
        repeat: 3,
        duration: 85,
        onComplete: () => {
          if (this.playerSprite.active) this.playerSprite.setAlpha(1);
        },
      });
      this.playHeroAnim('hurt', 0, undefined, () => {
        this.isHurt = false;
      });
    }
  }

  private handleTestAction(payload: TestActionPayload): void {
    this.soundMgr.unlock();
    const now = this.time.now;
    const archNames: Record<EnemyArchetype, string> = {
      swarm: '解形煞',
      aerial: '巡宵槍衛',
      shield: '遊鱗機樞',
      duelist: '玄樞劍傀',
      backline: '奇綻傀',
      boss: '天傀劫煞 (BOSS)',
    };

    switch (payload.type) {
      case 'selectWave':
        this.cancelOpeningCeremony();
        this.clearRouteGate();
        this.waveManager.startWave(payload.wave, this.playerX);
        break;
      case 'selectRouteWave':
        this.cancelOpeningCeremony();
        this.clearRouteGate();
        this.waveManager.startRouteWave(payload.route, payload.wave, this.playerX);
        break;
      case 'openRouteGate':
        this.cancelOpeningCeremony();
        this.waveManager.debugOpenRouteGate();
        break;
      case 'resetWave':
        this.cancelOpeningCeremony();
        this.clearRouteGate();
        this.waveManager.resetCurrentWave(this.playerX);
        break;
      case 'spawnEnemy':
        this.cancelOpeningCeremony();
        this.waveManager.spawnSingleArchetype(payload.archetype, this.playerX, this.facing);
        this.game.events.emit('hud:banner', `測試生成：${archNames[payload.archetype]}`);
        break;
      case 'clearEnemies':
        this.cancelOpeningCeremony();
        this.waveManager.clearAllEnemies();
        this.game.events.emit('hud:banner', '場上敵人已清空');
        break;
      case 'fillEnergy':
        this.energy = this.maxEnergy;
        this.soundMgr.playLikeDing();
        this.game.events.emit('hud:banner', '⚡ 共鳴能量已滿！');
        break;
      case 'fillResources':
        this.activeController.fillTestResources(this.charContext, now);
        break;
      case 'fullHeal':
        this.hp = this.maxHp;
        for (const id of this.PARTY_ORDER) {
          this.party[id].hp = this.party[id].maxHp;
        }
        this.soundMgr.playLikeDing();
        this.game.events.emit('hud:banner', '❤ 全隊血量已回滿！');
        break;
      case 'toggleGodMode':
        this.godMode = !this.godMode;
        this.game.events.emit(
          'hud:banner',
          this.godMode ? '🛡 測試無敵：開啟' : '🛡 測試無敵：關閉'
        );
        break;
      case 'toggleEnemyFreeze': {
        const nextFrozen = !this.waveManager.isAiFrozen();
        this.waveManager.setAiFrozen(nextFrozen);
        this.game.events.emit(
          'hud:banner',
          nextFrozen ? '🧊 敵人 AI 已暫停（木樁化）' : '🧊 敵人 AI 已恢復行動'
        );
        break;
      }
      case 'switchChar':
        this.switchReadyAt = 0;
        this.performTagSwitch(now);
        break;
      case 'warpRoom': {
        if (this.roomAmbushLocked || this.roomTransitioning) {
          this.game.events.emit('hud:banner', '⚠ 遭遇戰封鎖中無法傳送！');
        } else {
          const target = getRoomSpec(payload.roomId);
          this.transitionToMuramasaRoom(target.id, Math.min(260, target.width * 0.2), 0, 1);
        }
        break;
      }
      case 'resetExploration':
        this.runClearedRooms.clear();
        gameState.resetStage1Exploration();
        this.transitionToMuramasaRoom('r01_bridge', 220, 0, 1);
        break;
    }

    this.emitHudSnapshot();
  }

  private cameraZoomPunch(peakZoom = 1.08, holdMs = 130): void {
    const cam = this.cameras.main;
    this.tweens.killTweensOf(cam);
    this.tweens.add({
      targets: cam,
      zoom: peakZoom * RENDER_SCALE,
      duration: 75,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: cam,
          zoom: RENDER_SCALE,
          delay: holdMs,
          duration: 240,
          ease: 'Cubic.easeInOut',
        });
      },
    });
  }

  private spawnHitSpark(
    x: number,
    y: number,
    dirX: number,
    heavy = false,
    colors = { primary: 0xfef08a, secondary: 0x5eead4 }
  ): void {
    this.impactVfx.playHitBurst(x, y, dirX, heavy, colors);
  }

  private spawnGroundDust(x: number, y: number, count = 7, spread = 68): void {
    this.impactVfx.playGroundDust(x, y, count, spread);
  }

  private triggerHitstop(ms: number): void {
    this.hitstopUntil = Math.max(this.hitstopUntil, this.time.now + ms);
  }

  /**
   * Real Vanillaware-style impact freeze: physics, sprite anims, scene tweens,
   * scene timers and particle emitters all stop for the hitstop window.
   * (Camera shake/flash effects keep running for punch.)
   */
  private engageHitstopFreeze(): void {
    if (this.hitstopFrozen) return;
    this.hitstopFrozen = true;
    if (this.physics?.world) this.physics.world.pause();
    if (this.tweens) this.tweens.timeScale = 0;
    if (this.time) this.time.paused = true;
    this.hitstopPausedSprites = [];
    this.hitstopPausedEmitters = [];
    for (const child of this.children.list) {
      if (child instanceof Phaser.GameObjects.Sprite) {
        if (child.anims?.isPlaying) {
          child.anims.pause();
          this.hitstopPausedSprites.push(child);
        }
      } else if (child instanceof Phaser.GameObjects.Particles.ParticleEmitter) {
        // Keep foreground hit-spark emitters (depth >= 22) bursting during hitstop for punch
        if (child.active && child.depth < 22) {
          child.pause();
          this.hitstopPausedEmitters.push(child);
        }
      }
    }
  }

  private releaseHitstopFreeze(): void {
    if (this.physics?.world?.isPaused) this.physics.world.resume();
    if (this.tweens) this.tweens.timeScale = 1;
    if (this.time) this.time.paused = false;
    for (const sprite of this.hitstopPausedSprites) {
      if (sprite.scene && sprite.anims?.isPaused) sprite.anims.resume();
    }
    for (const emitter of this.hitstopPausedEmitters) {
      if (emitter.scene && !emitter.active) emitter.resume();
    }
    this.hitstopPausedSprites = [];
    this.hitstopPausedEmitters = [];
    this.hitstopFrozen = false;
  }

  /**
   * Arcade physics steps at a fixed 60Hz by default; on 90/120/144Hz phones the
   * bodies would only move every other rendered frame (visible run/camera judder).
   * Match the fixed step to the measured display rate (multi-step catch-up keeps
   * px/s speeds identical if the device later throttles).
   */
  private syncPhysicsRateToDisplay(): void {
    const world = this.physics?.world;
    if (!world) return;
    const measured = this.game.loop.actualFps || 60;
    const target = measured >= 132 ? 144 : measured >= 105 ? 120 : measured >= 80 ? 90 : 60;
    if (world.fps !== target) world.setFPS(target);
  }

  private spawnSpriteVfx(
    texKey: string,
    animKey: string,
    x: number,
    y: number,
    opts?: SpriteVfxOptions
  ): void {
    if (!this.textures.exists(texKey)) return;
    const vfx = this.add
      .sprite(x, y, texKey, 0)
      .setDepth(opts?.depth ?? 16)
      .setBlendMode(opts?.blendMode ?? Phaser.BlendModes.NORMAL)
      .setFlipX(opts?.flipX ?? false)
      .setScale(opts?.scale ?? 1)
      .setAngle(opts?.angleDeg ?? 0);

    if (opts?.tint != null) {
      vfx.setTint(opts.tint);
    }

    vfx.play(animKey);
    vfx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      vfx.destroy();
    });
  }

  private spawnRingVfx(x: number, y: number, color: number, maxScale = 3.2): void {
    this.impactVfx.playHollowShockwave(x, y, color, maxScale);
  }

  private spawnGhostAfterimage(tint = 0x5eead4, alpha = 0.45): void {
    const ghost = this.add
      .sprite(
        this.playerSprite.x,
        this.playerSprite.y,
        this.playerSprite.texture.key,
        this.playerSprite.frame.name
      )
      .setOrigin(0.5, this.FEET_ORIGIN_Y)
      .setScale(this.playerSprite.scaleX, this.playerSprite.scaleY)
      .setFlipX(this.playerSprite.flipX)
      .setTint(tint)
      .setAlpha(alpha)
      .setDepth(8);

    this.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 200,
      onComplete: () => ghost.destroy(),
    });
  }

  private cameraZoomTo(targetZoom: number, durationMs = 260, ease = 'Cubic.easeOut'): void {
    const cam = this.cameras.main;
    if (!cam) return;
    this.tweens.killTweensOf(cam);
    this.tweens.add({
      targets: cam,
      zoom: targetZoom * RENDER_SCALE,
      duration: durationMs,
      ease,
    });
  }

  private ensureCinematicLetterbox(): void {
    if (
      this.letterboxTop &&
      this.letterboxBot &&
      this.letterboxTopEdge &&
      this.letterboxBotEdge
    ) {
      return;
    }
    const vp = getScreenSpaceViewport(this);
    const slabW = Math.max(2400, vp.width + 400);
    const slabH = Math.max(96, Math.round(vp.height * 0.14));

    this.letterboxTop = this.add
      .rectangle(vp.centerX, vp.top - 16, slabW, slabH, 0x020617, 0.94)
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(18)
      .setVisible(false);
    this.letterboxBot = this.add
      .rectangle(vp.centerX, vp.bottom + 16, slabW, slabH, 0x020617, 0.94)
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(18)
      .setVisible(false);

    this.letterboxTopEdge = this.add
      .rectangle(vp.centerX, vp.top - 16, slabW, 2, 0x5eead4, 0.85)
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(18.1)
      .setVisible(false);
    this.letterboxBotEdge = this.add
      .rectangle(vp.centerX, vp.bottom + 16, slabW, 2, 0x5eead4, 0.85)
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(18.1)
      .setVisible(false);
  }

  private setCinematicLetterbox(
    active: boolean,
    durationMs = 220,
    accentColor = 0x5eead4
  ): void {
    this.letterboxActive = active;
    if (!active && !this.letterboxTop) return;

    this.ensureCinematicLetterbox();
    if (
      !this.letterboxTop ||
      !this.letterboxBot ||
      !this.letterboxTopEdge ||
      !this.letterboxBotEdge
    ) {
      return;
    }

    const vp = getScreenSpaceViewport(this);
    const visH = Math.max(40, Math.round(vp.height * 0.068));

    this.letterboxTop.setPosition(vp.centerX, this.letterboxTop.y);
    this.letterboxBot.setPosition(vp.centerX, this.letterboxBot.y);
    this.letterboxTopEdge
      .setFillStyle(accentColor, 0.85)
      .setPosition(vp.centerX, this.letterboxTop.y);
    this.letterboxBotEdge
      .setFillStyle(accentColor, 0.85)
      .setPosition(vp.centerX, this.letterboxBot.y);

    this.tweens.killTweensOf([
      this.letterboxTop,
      this.letterboxBot,
      this.letterboxTopEdge,
      this.letterboxBotEdge,
    ]);

    if (active) {
      this.letterboxTop.setVisible(true);
      this.letterboxBot.setVisible(true);
      this.letterboxTopEdge.setVisible(true);
      this.letterboxBotEdge.setVisible(true);

      this.tweens.add({
        targets: [this.letterboxTop, this.letterboxTopEdge],
        y: vp.top + visH,
        duration: durationMs,
        ease: 'Cubic.easeOut',
      });
      this.tweens.add({
        targets: [this.letterboxBot, this.letterboxBotEdge],
        y: vp.bottom - visH,
        duration: durationMs,
        ease: 'Cubic.easeOut',
      });
    } else {
      this.tweens.add({
        targets: [this.letterboxTop, this.letterboxTopEdge],
        y: vp.top - 16,
        duration: durationMs,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          if (!this.letterboxActive) {
            this.letterboxTop?.setVisible(false);
            this.letterboxTopEdge?.setVisible(false);
          }
        },
      });
      this.tweens.add({
        targets: [this.letterboxBot, this.letterboxBotEdge],
        y: vp.bottom + 16,
        duration: durationMs,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          if (!this.letterboxActive) {
            this.letterboxBot?.setVisible(false);
            this.letterboxBotEdge?.setVisible(false);
          }
        },
      });
    }
  }

  private layoutCinematicLetterbox(w: number, h: number): void {
    if (
      !this.letterboxTop ||
      !this.letterboxBot ||
      !this.letterboxTopEdge ||
      !this.letterboxBotEdge
    ) {
      return;
    }
    void w;
    void h;
    const vp = getScreenSpaceViewport(this);
    const visH = Math.max(40, Math.round(vp.height * 0.068));
    this.letterboxTop.setPosition(vp.centerX, this.letterboxActive ? vp.top + visH : vp.top - 16);
    this.letterboxTopEdge.setPosition(vp.centerX, this.letterboxTop.y);
    this.letterboxBot.setPosition(
      vp.centerX,
      this.letterboxActive ? vp.bottom - visH : vp.bottom + 16
    );
    this.letterboxBotEdge.setPosition(vp.centerX, this.letterboxBot.y);
  }

  private destroyCinematicLetterbox(): void {
    this.letterboxActive = false;
    this.letterboxTop?.destroy();
    this.letterboxBot?.destroy();
    this.letterboxTopEdge?.destroy();
    this.letterboxBotEdge?.destroy();
    this.letterboxTop = null;
    this.letterboxBot = null;
    this.letterboxTopEdge = null;
    this.letterboxBotEdge = null;
  }

  private createGround(): void {
    this.ground = this.physics.add.staticGroup();
    const groundRect = this.add.rectangle(1200, this.GROUND_Y + 300, 2600, 600, 0x000000, 0);
    this.physics.add.existing(groundRect, true);
    this.ground.add(groundRect);
  }

  private registerCharacterAnims(charId: CharacterId): void {
    const ase = this.cache.json.get(`ase_${charId}`) as {
      frames: Array<{ filename: string; duration: number }>;
      meta: { frameTags: Array<{ name: string; from: number; to: number }> };
    };
    if (!ase || !ase.meta?.frameTags) return;

    const cfg = charactersData[charId];
    const timingsMap = cfg.animTimings;
    this.registerAtlasAnims(`hero_${charId}`, charId, ase, timingsMap, cfg);

    const altTexKey = `hero_${charId}_alt`;
    if (this.textures.exists(altTexKey)) {
      this.registerAtlasAnims(altTexKey, `${charId}_alt`, ase, timingsMap, cfg);
    }
  }

  private registerAtlasAnims(
    texKey: string,
    animPrefix: string,
    ase: {
      frames: Array<{ filename: string; duration: number }>;
      meta: { frameTags: Array<{ name: string; from: number; to: number }> };
    },
    timingsMap: Record<string, number[]> | undefined,
    cfg: CharacterConfig
  ): void {
    const loopTags = new Set(cfg.animLoopTags ?? ['idle', 'run']);
    const yoyoTags = new Set(cfg.animYoyoTags ?? ['idle']);
    for (const tag of ase.meta.frameTags) {
      const animKey = `${animPrefix}_${tag.name}`;
      if (this.anims.exists(animKey)) continue;
      const customDurations = timingsMap?.[tag.name];
      const frames: Phaser.Types.Animations.AnimationFrame[] = [];
      for (let i = tag.from; i <= tag.to; i++) {
        const entry = ase.frames[i];
        if (!entry) continue;
        const localIdx = i - tag.from;
        frames.push({
          key: texKey,
          frame: entry.filename,
          duration: customDurations?.[localIdx] ?? entry.duration ?? 90,
        });
      }
      if (frames.length === 0) continue;
      this.anims.create({
        key: animKey,
        frames,
        frameRate: 10,
        repeat: loopTags.has(tag.name) ? -1 : 0,
        yoyo: yoyoTags.has(tag.name),
      });
    }
  }

  private resolveHeroAnimKey(key: HeroAnimKey): string {
    if (this.activeHeroForm === 'alt') {
      const altKey = `${this.activeCharId}_alt_${key}`;
      if (this.anims.exists(altKey)) return altKey;
    }
    const baseKey = `${this.activeCharId}_${key}`;
    if (this.anims.exists(baseKey)) return baseKey;
    if (this.activeHeroForm === 'alt') {
      const altIdle = `${this.activeCharId}_alt_idle`;
      if (this.anims.exists(altIdle)) return altIdle;
    }
    return `${this.activeCharId}_idle`;
  }

  private setHeroForm(form: 'base' | 'alt'): void {
    if (this.activeHeroForm === form) return;
    this.activeHeroForm = form;
    const altTexKey = `hero_${this.activeCharId}_alt`;
    const targetTex =
      form === 'alt' && this.textures.exists(altTexKey)
        ? altTexKey
        : `hero_${this.activeCharId}`;
    if (this.playerSprite.texture.key === targetTex) return;

    const currentAnim = this.playerSprite.anims.currentAnim;
    const currentFrame = this.playerSprite.anims.currentFrame;
    if (this.playerSprite.anims.isPlaying && currentAnim) {
      const altPrefix = `${this.activeCharId}_alt_`;
      const basePrefix = `${this.activeCharId}_`;
      const baseTag = currentAnim.key.startsWith(altPrefix)
        ? currentAnim.key.slice(altPrefix.length)
        : currentAnim.key.startsWith(basePrefix)
          ? currentAnim.key.slice(basePrefix.length)
          : 'idle';
      const targetAnimKey =
        form === 'alt' && this.anims.exists(`${altPrefix}${baseTag}`)
          ? `${altPrefix}${baseTag}`
          : `${basePrefix}${baseTag}`;
      if (this.anims.exists(targetAnimKey)) {
        const startFrame = currentFrame ? Math.max(0, currentFrame.index - 1) : 0;
        this.playerSprite.play({
          key: targetAnimKey,
          repeat: currentAnim.repeat,
          startFrame,
        });
        return;
      }
    }

    const frameName = this.playerSprite.frame?.name;
    this.playerSprite.setTexture(targetTex, frameName);
  }

  private setHeroStaticFrame(key: HeroAnimKey, frameIdx: number): void {
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_UPDATE);
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.playerSprite.anims.stop();
    this.playerSprite.setAlpha(1).setScale(this.BASE_SCALE);
    const animKey = this.resolveHeroAnimKey(key);
    const anim = this.anims.get(animKey);
    if (!anim || anim.frames.length === 0) return;
    const clamped = Phaser.Math.Clamp(frameIdx, 0, anim.frames.length - 1);
    const targetFrame = anim.frames[clamped];
    this.playerSprite.setTexture(targetFrame.textureKey, targetFrame.textureFrame);
  }

  private playHeroAnim(
    key: HeroAnimKey,
    repeat: number,
    frameHooks?: Record<number, () => void>,
    onComplete?: () => void
  ): void {
    const resolved = this.resolveHeroAnimKey(key);
    const expectedBase = `${this.activeCharId}_${key}`;
    const expectedAlt = `${this.activeCharId}_alt_${key}`;
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_UPDATE);
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.playerSprite.setScale(this.BASE_SCALE);

    const isCombatSwing =
      key === 'attack' ||
      key === 'atk1' ||
      key === 'atk2' ||
      key === 'atk3' ||
      key === 'atk4' ||
      key === 'skill1' ||
      key === 'skill2';
    const isHeavySwing = key === 'atk4' || key === 'skill1' || key === 'skill2';
    let prevTexKey = this.playerSprite.texture.key;
    let prevFrameName: string | number = this.playerSprite.frame?.name ?? 0;

    const trailSpec = isCombatSwing
      ? (this.activeController.getSwingTrailMode?.(key, this.time.now) ?? { mode: 'ribbon' as const })
      : { mode: 'none' as const };

    const fired = new Set<number>();
    let ribbonFired = false;
    this.playerSprite.on(
      Phaser.Animations.Events.ANIMATION_UPDATE,
      (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
        if (anim.key !== resolved && anim.key !== expectedBase && anim.key !== expectedAlt) return;
        const idx = anim.frames.indexOf(frame);

        if (isCombatSwing && (idx === 1 || idx === 2)) {
          const sparkCols = this.activeController.getHitSparkColors();
          this.slashRibbon?.spawnCrossFrameSmear(
            this.playerSprite,
            prevTexKey,
            prevFrameName,
            this.facing,
            this.FEET_ORIGIN_Y,
            sparkCols.secondary,
            isHeavySwing ? 'heavy' : 'light'
          );
        } else if ((key === 'run' || key === 'saw_run') && (idx === 0 || idx === 3)) {
          if (this.playerBody.blocked.down || this.playerBody.touching.down) {
            this.spawnGroundDust(this.playerBody.center.x - this.facing * 12, this.playerBody.bottom, 2, 18);
          }
        }

        if (trailSpec.mode === 'beam' && idx === 2 && !ribbonFired) {
          ribbonFired = true;
          const sparkCols = this.activeController.getHitSparkColors();
          this.slashRibbon?.playBeamMuzzleBurst(
            this.playerX,
            this.playerCenterY,
            this.facing,
            sparkCols.secondary,
            sparkCols.primary,
            1.08
          );
        } else if (
          (trailSpec.mode === 'textured_blade' || trailSpec.mode === 'ribbon') &&
          idx === 1 &&
          !ribbonFired
        ) {
          ribbonFired = true;
          const sparkCols = this.activeController.getHitSparkColors();
          this.slashRibbon?.playPresetForAnim(
            key,
            this.playerX,
            this.playerCenterY,
            this.facing,
            sparkCols.secondary,
            sparkCols.primary,
            this.activeHeroForm === 'alt',
            trailSpec.textureKey
          );
        }

        prevTexKey = frame.textureKey;
        prevFrameName = frame.textureFrame;

        if (frameHooks && idx >= 0 && frameHooks[idx] && !fired.has(idx)) {
          fired.add(idx);
          frameHooks[idx]();
        }
      }
    );

    if (onComplete) {
      this.playerSprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        onComplete();
      });
    }

    this.playerSprite.play({ key: resolved, repeat });

    // P2: Subtle Vanillaware elastic squash-and-stretch impulse on combat actions
    if (
      key === 'atk1' ||
      key === 'atk2' ||
      key === 'atk3' ||
      key === 'atk4' ||
      key === 'skill1' ||
      key === 'skill2' ||
      key === 'dash'
    ) {
      // Kill active scale/alpha tweens and explicitly restore alpha=1 so interrupting
      // the opening fade-in (280ms) or hurt-blink (alpha 0.45) can never freeze hero semi-transparent!
      this.tweens.killTweensOf(this.playerSprite);
      this.playerSprite.setAlpha(1);
      const sx = key === 'dash' ? 1.12 : 1.07;
      const sy = key === 'dash' ? 0.9 : 0.94;
      this.playerSprite.setScale(this.BASE_SCALE * sx, this.BASE_SCALE * sy);
      this.tweens.add({
        targets: this.playerSprite,
        scaleX: this.BASE_SCALE,
        scaleY: this.BASE_SCALE,
        duration: 135,
        ease: 'Back.easeOut',
      });
    }

    if (frameHooks && frameHooks[0] && !fired.has(0)) {
      fired.add(0);
      frameHooks[0]();
    }
  }

  private createCharacterContext(): CharacterContext {
    const self = this;
    return {
      get scene() {
        return self;
      },
      get config() {
        return self.charCfg;
      },
      get soundMgr() {
        return self.soundMgr;
      },
      get inputManager() {
        return self.inputManager;
      },
      get enemies() {
        return self.waveManager.enemies;
      },
      getPrimaryTarget: (maxRange?: number) => self.getPrimaryTarget(maxRange),
      get groundY() {
        return self.GROUND_Y;
      },
      get baseScale() {
        return self.BASE_SCALE;
      },
      get feetOriginY() {
        return self.FEET_ORIGIN_Y;
      },
      get playerBody() {
        return self.playerBody;
      },
      get playerSprite() {
        return self.playerSprite;
      },
      get playerX() {
        return self.playerX;
      },
      get playerCenterY() {
        return self.playerCenterY;
      },
      get playerBottomY() {
        return self.playerBody.bottom;
      },
      get facing() {
        return self.facing;
      },
      setFacing(dir: 1 | -1) {
        self.facing = dir;
        self.playerSprite.setFlipX(dir < 0);
      },
      get isAttacking() {
        return self.isAttacking;
      },
      setAttacking(value: boolean) {
        self.isAttacking = value;
        self.canCancelAttack = false;
      },
      setAttackCancelable(value: boolean) {
        self.canCancelAttack = value;
      },
      get isDashing() {
        return self.isDashing;
      },
      setDashing(value: boolean) {
        if (!value) {
          self.cancelActiveDash(false);
        } else {
          self.isDashing = true;
        }
      },
      get isInvulnerable() {
        return self.isInvulnerable;
      },
      setInvulnerable(value: boolean) {
        self.isInvulnerable = value;
      },
      get jumpCount() {
        return self.jumpCount;
      },
      setJumpCount(count: number) {
        self.jumpCount = count;
      },
      get lowGravityUntil() {
        return self.lowGravityUntil;
      },
      setLowGravityUntil(time: number) {
        self.lowGravityUntil = time;
      },
      get ultHoverUntil() {
        return self.ultHoverUntil;
      },
      setUltHoverUntil(time: number) {
        self.hoverTargetHeight = 195;
        self.hoverBobAmp = 0;
        self.ultHoverUntil = time;
      },
      scheduleActiveBeat(delayMs: number, cb: () => void) {
        return self.scheduleActiveBeat(delayMs, cb);
      },
      lockTagSwitchUntil(time: number) {
        self.tagSwitchLockedUntil = Math.max(self.tagSwitchLockedUntil, time);
      },
      setHover(durationMs: number, heightFromGround = 195, bobAmp = 0) {
        self.hoverTargetHeight = heightFromGround;
        self.hoverBobAmp = bobAmp;
        self.hoverStartMs = self.time.now;
        self.ultHoverUntil = self.time.now + durationMs;
      },
      grantInvul(durationMs: number) {
        self.timedInvulUntil = Math.max(self.timedInvulUntil, self.time.now + durationMs);
      },
      performDashImpulse(
        dirX: 1 | -1,
        durationMs = self.DASH_DURATION_MS,
        speedPxPerSec = self.DASH_SPEED,
        jumpVy?: number
      ) {
        if (self.dashImpulseTimer) {
          self.dashImpulseTimer.remove(false);
          self.dashImpulseTimer = null;
        }
        self.dashImpulseUntil = self.time.now + durationMs;
        self.playerBody.setVelocityX(dirX * speedPxPerSec);
        if (jumpVy !== undefined) {
          self.playerBody.setVelocityY(jumpVy);
        }
        self.dashImpulseTimer = self.time.delayedCall(durationMs, () => {
          self.dashImpulseTimer = null;
          self.dashImpulseUntil = 0;
          if (self.playerBody) {
            self.playerBody.setVelocityX(0);
          }
        });
      },
      spawnHybridSlashArc(x, y, opts) {
        const sparkCols = self.activeController.getHitSparkColors();
        const sc = opts.scale ?? 1.0;
        self.slashRibbon?.playMeleeRibbon({
          x,
          y,
          facing: self.facing,
          primaryColor: opts.primaryColor ?? sparkCols.secondary,
          secondaryColor: opts.secondaryColor ?? sparkCols.primary,
          radiusX: 102 * sc,
          radiusY: 66 * sc,
          tiltDeg: opts.angleDeg ?? -14,
          thickness: 27 * sc,
          sweepDir: opts.sweepDir ?? 1,
          durationMs: 160,
          textureKey: opts.textureKey,
        });
      },
      startAfterimageTrail(
        durationMs: number,
        intervalMs = 55,
        tint = 0x5eead4,
        alpha = 0.42
      ) {
        self.trailIntervalMs = Math.max(24, intervalMs);
        self.trailTint = tint;
        self.trailAlpha = alpha;
        self.trailCooldown = 0;
        self.trailUntil = self.time.now + durationMs;
      },
      resetGhostTimer() {
        self.ghostTimer = 0;
      },
      get energy() {
        return self.energy;
      },
      get maxEnergy() {
        return self.maxEnergy;
      },
      addEnergy(amount: number) {
        self.energy = Math.min(self.maxEnergy, self.energy + amount);
      },
      consumeEnergy(amount: number): boolean {
        if (self.energy < amount) return false;
        self.energy = Math.max(0, self.energy - amount);
        return true;
      },
      get s1ReadyAt() {
        return self.s1ReadyAt;
      },
      setS1ReadyAt(time: number) {
        self.s1ReadyAt = time;
      },
      get s2ReadyAt() {
        return self.s2ReadyAt;
      },
      setS2ReadyAt(time: number) {
        self.s2ReadyAt = time;
      },
      get s1CooldownMs() {
        return self.s1CooldownMs;
      },
      get s2CooldownMs() {
        return self.s2CooldownMs;
      },
      autoFaceNearestEnemy: (maxRange?: number) => self.autoFaceNearestEnemy(maxRange),
      get heroForm() {
        return self.activeHeroForm;
      },
      setHeroForm: (form: 'base' | 'alt') => self.setHeroForm(form),
      hasHeroAnim: (key: HeroAnimKey) =>
        (self.activeHeroForm === 'alt' && self.anims.exists(`${self.activeCharId}_alt_${key}`)) ||
        self.anims.exists(`${self.activeCharId}_${key}`),
      playHeroAnim: (key, repeat, frameHooks, onComplete) =>
        self.playHeroAnim(key, repeat, frameHooks, onComplete),
      setHeroStaticFrame: (key, frameIdx) => self.setHeroStaticFrame(key, frameIdx),
      checkMeleeHit: (range, damage, toughnessDamage, kbX, kbY, hitstopMs, onEachHit) =>
        self.checkMeleeHit(range, damage, toughnessDamage, kbX, kbY, hitstopMs, onEachHit),
      checkAoeHitAt: (cx, cy, rx, ry, damage, toughnessDamage, kbX, kbY, hitstopMs, onEachHit) =>
        self.checkAoeHitAt(cx, cy, rx, ry, damage, toughnessDamage, kbX, kbY, hitstopMs, onEachHit),
      applyHitToEnemy: (target, damage, toughnessDamage, kbX, kbY, hitstopMs, sourceX) =>
        self.applyHitToEnemy(target, damage, toughnessDamage, kbX, kbY, hitstopMs, sourceX),
      triggerHitstop: (ms) => self.triggerHitstop(ms),
      cameraZoomPunch: (peakZoom, holdMs) => self.cameraZoomPunch(peakZoom, holdMs),
      cameraZoomTo: (targetZoom, durationMs, ease) =>
        self.cameraZoomTo(targetZoom, durationMs, ease),
      setCinematicLetterbox: (active, durationMs, accentColor) =>
        self.setCinematicLetterbox(active, durationMs, accentColor),
      emitBanner: (msg) => self.game.events.emit('hud:banner', msg),
      emitCutIn: (payload: CutinPayload) => self.game.events.emit('hud:cutin', payload),
      setOutroBuff: (dmgMult, durationMs, label) => {
        self.outroDmgMult = dmgMult;
        self.outroBuffUntil = self.time.now + durationMs;
        self.outroBuffLabel = label;
      },
      healParty: (ratio: number) => {
        const activeHeal = Math.round(self.maxHp * ratio);
        self.hp = Math.min(self.maxHp, self.hp + activeHeal);
        for (const pid of self.PARTY_ORDER) {
          const slot = self.party[pid];
          if (pid === self.activeCharId) {
            slot.hp = self.hp;
          } else {
            slot.hp = Math.min(slot.maxHp, slot.hp + Math.round(slot.maxHp * ratio));
          }
        }
        self.spawnRingVfx(self.playerX, self.playerCenterY, 0x34d399, 1.35);
      },
      grantPartyShield: (ratio: number, durationMs: number) => {
        self.partyShieldHp = Math.max(self.partyShieldHp, Math.round(self.maxHp * ratio));
        self.partyShieldUntil = self.time.now + durationMs;
        self.spawnRingVfx(self.playerX, self.playerCenterY, 0xc084fc, 1.5);
      },
      spawnProjectile: (spec: ProjectileSpec) => self.projectileSystem.spawn(spec),
      spawnSpriteVfx: (texKey, animKey, x, y, opts?: SpriteVfxOptions) =>
        self.spawnSpriteVfx(texKey, animKey, x, y, opts),
      spawnRingVfx: (x, y, color, maxScale) => self.spawnRingVfx(x, y, color, maxScale),
      spawnHitSpark: (x, y, dirX, heavy, colors) =>
        self.spawnHitSpark(x, y, dirX, heavy, colors),
      spawnGroundDust: (x, y, count, spread) => self.spawnGroundDust(x, y, count, spread),
      spawnGhostAfterimage: (tint) => self.spawnGhostAfterimage(tint),
    };
  }

  // ==================================================================
  // Muramasa Room-Based Metroidvania Engine (0.22s Transition & Memory Cap)
  // ==================================================================

  private applyUnlockedRelicStartBonuses(): void {
    if (gameState.hasRelic('chisa_crimson_spool')) {
      this.partyShieldHp = Math.max(this.partyShieldHp, Math.round(this.maxHp * 0.15));
      this.partyShieldUntil = this.time.now + 45000;
    }
    if (gameState.hasRelic('huohua_aha_lens')) {
      this.energy = Math.min(this.maxEnergy, this.energy + 18);
    }
  }

  private loadMuramasaRoom(
    roomId: string,
    spawnX: number,
    spawnHeightAboveGround = 0,
    facing: 1 | -1 = 1,
    announceBanner = true
  ): void {
    const room = getRoomSpec(roomId);
    this.currentRoom = room;
    gameState.markRoomVisited(room.id);

    this.clearRouteGate();
    this.bossIntro?.destroy();
    this.bossIntro = null;
    this.projectileSystem?.clear();
    if (this.platformCollider) {
      this.platformCollider.destroy();
      this.platformCollider = null;
    }
    this.stageProps?.destroy();
    this.stageProps = null;
    this.roomProps?.destroy();
    this.roomProps = null;
    this.stageMap?.destroy();
    this.stageMap = null;

    const topExtra = room.extraTopHeight ?? 0;
    this.physics.world.setBounds(0, -topExtra, room.width, this.GROUND_Y + topExtra);
    this.cameras.main.setBounds(0, -topExtra, room.width, 740 + topExtra);
    this.waveManager.setWorldWidth(room.width);

    const requireStoneActivation =
      room.jadeStoneXs.length > 0 && (room.platforms.length > 0 || room.updraftXs.length > 0);

    this.stageMap = new Stage1MengzhouMap(
      this,
      this.GROUND_Y,
      room.width,
      room.updraftXs,
      resolveRoomBiomeTheme(room.id),
      !requireStoneActivation
    );
    const isDusk = room.skyMood === 'dusk';
    this.stageMap.setDuskMode(isDusk, 0);
    this.battlePostFx?.setDuskMood(isDusk);

    const resolvedPlatforms = room.platforms.map((plat) => {
      const supportsElevatedDoor = room.exits.some(
        (ex) =>
          (ex.heightAboveGround ?? 0) > 20 &&
          Math.abs(ex.x - plat.x) <= plat.width * 0.65 &&
          Math.abs((ex.heightAboveGround ?? 0) - plat.heightAboveGround) <= 48
      );
      return supportsElevatedDoor ? { ...plat, alwaysActive: true } : plat;
    });

    this.stageProps = new Stage1Interactables(
      this,
      this.GROUND_Y,
      { onJadeStoneShattered: (x, y) => this.onJadeStoneShattered(x, y) },
      resolvedPlatforms,
      room.jadeStoneXs,
      requireStoneActivation,
      room.updraftXs.length > 0
    );
    this.platformCollider = this.physics.add.collider(
      this.playerCollider,
      this.stageProps.platforms,
      undefined,
      () => this.time.now >= this.dropThroughUntil && this.playerBody.velocity.y >= 0,
      this
    );

    this.roomProps = new MuramasaRoomProps(this, room, this.GROUND_Y, {
      onExitTriggered: (ex) =>
        this.transitionToMuramasaRoom(
          ex.targetRoomId,
          ex.targetSpawnX,
          ex.targetSpawnHeight ?? 0,
          ex.targetFacing
        ),
      onBarrierBroken: (ex, kind) => this.handleBarrierBrokenCeremony(ex, kind),
      onSanctuaryHealed: () => this.handleSanctuaryTeaRest(),
      onLoreInspected: (title, lines) => this.handleLoreSteleInspect(title, lines),
      onWrongBarrierHint: (msg) => this.game.events.emit('hud:banner', msg),
    });

    const clampedX = Phaser.Math.Clamp(spawnX, 70, room.width - 70);
    const spawnY = this.GROUND_Y - spawnHeightAboveGround - 58;
    this.playerCollider.setPosition(clampedX, spawnY);
    this.playerBody.reset(clampedX, spawnY);
    this.facing = facing;
    this.playerSprite
      .setPosition(clampedX, this.playerBody.bottom)
      .setFlipX(facing < 0)
      .setAlpha(1);
    this.cameras.main.startFollow(this.playerCollider, true, 0.14, 0.14);
    this.cameras.main.centerOn(clampedX, spawnY);

    const alreadyCleared = this.runClearedRooms.has(room.id);
    let wavesToLoad = room.waves;

    if (room.kind === 'boss' && gameState.stage1BRouteCleared && room.waves.length > 0) {
      wavesToLoad = [
        {
          ...room.waves[0],
          bossEyebrow: 'AWAKENED TRUE BOSS · 魔窟破關異變',
          bossTitle: '天傀劫煞 · 劫炎真身',
          bossSubtitle: '夢樞天羅 · 劫炎覺醒（通關星聲 ×1.5！）',
          bossAccentColor: 0xff7a3d,
          modifiers: { hpMult: 1.3, toughMult: 1.15, tint: 0xffc09a, mutation: 'jieyan' },
        },
      ];
    }

    if (wavesToLoad.length > 0 && (!alreadyCleared || room.kind === 'boss')) {
      this.waveManager.configureRoomWaves(wavesToLoad);
      this.roomAmbushPending = true;
      this.roomAmbushLocked = false;
    } else {
      this.waveManager.configureRoomWaves([]);
      this.roomAmbushPending = false;
      this.roomAmbushLocked = false;
      if (room.relicRewardId) {
        this.awardRoomRelicIfNew(room.relicRewardId);
      }
      if (room.firstClearBonus && gameState.markRoomCleared(room.id, room.firstClearBonus)) {
        this.game.events.emit('hud:banner', `✦ 發現秘境【${room.name}】！獲得 +${room.firstClearBonus} 星聲結晶`);
      }
    }

    this.soundMgr.setBgmMood(
      room.kind === 'boss' ? 'boss_climax' : isDusk ? 'mengzhou_dusk' : 'mengzhou_calm'
    );

    if (announceBanner) {
      this.game.events.emit('hud:stageIntro', {
        title: `${room.code} · ${room.name}`,
        subtitle: alreadyCleared && room.waves.length > 0 ? '✓ 區域已肅清 · 可自由通行與傳送' : room.subtitle,
        accentColor: isDusk ? 0xf43f5e : 0x38f2d1,
      });
    }
  }

  private transitionToMuramasaRoom(
    targetRoomId: string,
    spawnX: number,
    spawnHeight = 0,
    facing: 1 | -1 = 1
  ): void {
    if (this.roomTransitioning || this.battleEnded) return;
    this.roomTransitioning = true;
    this.cancelOpeningCeremony();
    this.cancelActiveDash(true);
    this.isAttacking = false;
    this.canCancelAttack = false;
    this.soundMgr.playDash();

    this.cameras.main.fadeOut(190, 4, 8, 16);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!this.scene.isActive() || this.battleEnded) return;
      this.loadMuramasaRoom(targetRoomId, spawnX, spawnHeight, facing, true);
      this.cameras.main.fadeIn(210, 4, 8, 16);
      this.time.delayedCall(220, () => {
        this.roomTransitioning = false;
      });
    });
  }

  private onCurrentRoomEncounterCleared(): void {
    this.roomAmbushLocked = false;
    this.roomAmbushPending = false;
    this.wavesClearedCount += 1;

    const room = this.currentRoom;
    this.runClearedRooms.add(room.id);
    if (room.kind === 'boss') {
      gameState.markRoomCleared(room.id, room.firstClearBonus ?? 0);
      this.finishBattleAndShowResult(true);
      return;
    }

    const firstClear = gameState.markRoomCleared(room.id, room.firstClearBonus ?? 0);
    this.soundMgr.playWaveClear();
    this.cameras.main.flash(130, 180, 255, 235);

    if (room.relicRewardId) {
      this.awardRoomRelicIfNew(room.relicRewardId);
    } else if (firstClear && room.firstClearBonus) {
      this.game.events.emit(
        'hud:banner',
        `✦ 結界瓦解！首通獎勵 +${room.firstClearBonus} 星聲 · 出口已開啟`
      );
    } else {
      this.game.events.emit('hud:banner', '✦ 遭遇結界已解除 · 可前往下一區域！');
    }
  }

  private awardRoomRelicIfNew(relicId: string): void {
    const relic = EXCLUSIVE_RELICS[relicId];
    if (!relic) return;
    if (gameState.unlockRelic(relicId)) {
      this.soundMgr.playLikeDing();
      this.cameras.main.flash(180, 255, 225, 130);
      this.applyUnlockedRelicStartBonuses();
      this.time.delayedCall(320, () => {
        if (!this.scene.isActive()) return;
        this.game.events.emit('hud:stageIntro', {
          title: `✦ 奪得秘寶｜${relic.name} ✦`,
          subtitle: relic.effectSummary,
          accentColor: relic.accentColor,
        });
      });
    }
  }

  private handleBarrierBrokenCeremony(ex: RoomExitSpec, kind: BarrierKind): void {
    const bx = ex.x;
    const by = this.GROUND_Y - (ex.heightAboveGround ?? 0) - 54;
    if (kind === 'chisa_scissor') {
      this.soundMgr.playScissorSnip(true);
      this.cameras.main.flash(120, 255, 50, 95);
      this.cameras.main.shake(200, 0.015);
      this.spawnSpriteVfx('vfx_chisa_space_cut', 'vfx_chisa_space_cut_anim', bx, by, {
        scale: 1.65,
        depth: 20,
      });
      this.game.events.emit('hud:banner', '✂ 喀嚓！猩紅命弦封印已裁斷 —【百傀夜行魔窟】開啟！');
    } else if (kind === 'huohua_beam') {
      this.soundMgr.playPopper();
      this.cameras.main.flash(120, 255, 200, 90);
      this.cameras.main.shake(180, 0.013);
      this.impactVfx.playHollowShockwave(bx, by, 0xfb7185, 2.4);
      this.game.events.emit('hud:banner', '🔥 轟隆！愚戲幻造塗鴉牆炸開 —【阿哈暗室】開啟！');
    } else {
      this.soundMgr.playBreak();
      this.impactVfx.playHollowShockwave(bx, by, 0x99f6e4, 2.1);
      this.energy = Math.min(this.maxEnergy, this.energy + 30);
      this.game.events.emit('hud:banner', '⚪ 素白氣障擊破！共鳴能量 +30% · 觸碰光門進入下一房');
    }
  }

  private performAssistBarrierBreak(): void {
    if (!this.roomProps || this.roomAmbushLocked || this.roomTransitioning) return;
    const reqHero = this.roomProps.getNearLockedRequiredHero();
    if (!reqHero) return;

    const texKey = `hero_${reqHero}`;
    if (this.textures.exists(texKey)) {
      const cameo = this.add
        .sprite(this.playerX + this.facing * 28, this.playerBody.bottom, texKey)
        .setOrigin(0.5, this.FEET_ORIGIN_Y)
        .setScale(this.BASE_SCALE * 1.04)
        .setFlipX(this.facing < 0)
        .setDepth(14.8);
      const anim = `${reqHero}_${charactersData[reqHero].assistCameoTag ?? 'skill1'}`;
      if (this.anims.exists(anim)) cameo.play(anim);
      this.tweens.add({
        targets: cameo,
        alpha: 0,
        delay: 360,
        duration: 220,
        onComplete: () => cameo.destroy(),
      });
    }
    this.roomProps.forceUnlockNearbyBarrierForHero(reqHero, this.playerX, this.playerCenterY);
  }

  private handleSanctuaryTeaRest(): void {
    this.soundMgr.playLikeDing();
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;
    for (const pid of this.PARTY_ORDER) {
      this.party[pid].hp = this.party[pid].maxHp;
      this.party[pid].energy = this.maxEnergy;
    }
    this.outroDmgMult = Math.max(this.outroDmgMult, 1.18);
    this.outroBuffUntil = this.time.now + 45000;
    this.outroBuffLabel = '🍵 茶寮雲霧清茶 +18%';
    this.impactVfx.playHollowShockwave(this.playerX, this.GROUND_Y - 30, 0x38f2d1, 2.4);
    this.game.events.emit('hud:banner', '🍵 品茗整補完畢！全隊生命＆共鳴能量回滿 ＋ 45s 雲霧清茶增傷！');
  }

  private handleLoreSteleInspect(title: string, lines: [string, string]): void {
    const standby = this.getStandbyCharId();
    const cfg = charactersData[standby];
    this.game.events.emit('hud:chatter', {
      speakerId: standby,
      speakerName: `${title} · ${cfg.name}`,
      themeColor: hexToNumber(cfg.hud.themeColor),
      text: `${lines[0]} ${lines[1]}`,
    });
  }

  private buildRoomMapHudState(): HudRoomMapState {
    const nodes: HudRoomNodeMini[] = STAGE1_MENGZHOU_ROOMS.map((r) => {
      let lockedBarrier: 'white_qi' | 'chisa_scissor' | 'huohua_beam' | undefined;
      for (const srcRoom of STAGE1_MENGZHOU_ROOMS) {
        if (!gameState.visitedRooms.has(srcRoom.id)) continue;
        for (const ex of srcRoom.exits) {
          if (
            ex.targetRoomId === r.id &&
            ex.barrier !== 'none' &&
            (!ex.barrierKey || !gameState.unlockedBarriers.has(ex.barrierKey))
          ) {
            lockedBarrier = ex.barrier;
          }
        }
      }
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        kind: r.kind,
        col: r.mapCol,
        row: r.mapRow,
        visited: gameState.visitedRooms.has(r.id),
        cleared: this.runClearedRooms.has(r.id),
        current: this.currentRoom.id === r.id,
        lockedBarrier,
      };
    });

    return {
      currentRoomId: this.currentRoom.id,
      currentRoomCode: this.currentRoom.code,
      currentRoomName: this.currentRoom.name,
      ambushLocked: this.roomAmbushLocked,
      fastTravelAvailable: !this.roomAmbushLocked,
      promptActionText: this.roomProps?.getNearPromptText() || undefined,
      nodes,
    };
  }

  private getStandbyCharId(): CharacterId {
    const nextIndex = (this.PARTY_ORDER.indexOf(this.activeCharId) + 1) % this.PARTY_ORDER.length;
    return this.PARTY_ORDER[nextIndex];
  }

  private emitStandbyChatter(
    event: 'route_gate' | 'route_b_enter' | 'defend_start' | 'defend_clear'
  ): void {
    const standbyId = this.getStandbyCharId();
    const spec = getTacticalChatter(event, standbyId);
    const cfg = charactersData[spec.speakerId];
    this.game.events.emit('hud:chatter', {
      speakerId: spec.speakerId,
      speakerName: cfg.name,
      themeColor: hexToNumber(cfg.hud.themeColor),
      text: spec.text,
    });
  }

  private emitHudSnapshot(): void {
    const now = this.time.now;
    const nextIndex = (this.PARTY_ORDER.indexOf(this.activeCharId) + 1) % this.PARTY_ORDER.length;
    const standbyId = this.PARTY_ORDER[nextIndex];
    const standby = this.party[standbyId];
    const standbyCfg = charactersData[standbyId];
    const outroRemain = Math.max(0, this.outroBuffUntil - now);
    const slice = this.activeController.buildHudSlice(this.charContext, now);

    const snapshot: HudSnapshot = {
      ...slice,
      activeCharId: this.activeCharId,
      activeName: this.charCfg.name,
      standbyCharId: standbyId,
      standbyName: standbyCfg.name,
      standbyThemeColor: hexToNumber(standbyCfg.hud.themeColor),
      standbyHp: standby.hp,
      standbyMaxHp: standby.maxHp,
      switchRemainMs: Math.max(0, Math.max(this.switchReadyAt, this.tagSwitchLockedUntil) - now),
      hp: this.hp,
      maxHp: this.maxHp,
      energy: this.energy,
      maxEnergy: this.maxEnergy,
      outroBuffText: outroRemain > 0 ? this.outroBuffLabel : '',
      outroBuffRemainMs: outroRemain,
      combo: this.combo,
      counterWindowRatio:
        this.bulletTimeUntil > now
          ? Phaser.Math.Clamp((this.bulletTimeUntil - now) / 1500, 0, 1)
          : 0,
      skill1ChargeRatio: this.activeController.hasSkill1HoldAction
        ? this.inputManager.getSkill1HoldProgress()
        : 0,
      attackChargeRatio: this.inputManager.getAttackHoldProgress(),
      dashCharges: this.dashCharges,
      dashMaxCharges: this.DASH_MAX_CHARGES,
      dashRechargeRatio:
        this.dashCharges < this.DASH_MAX_CHARGES
          ? Phaser.Math.Clamp(this.dashRechargeElapsed / this.DASH_RECHARGE_MS, 0, 1)
          : 1,
      stageTitle: getStageEntry(this.stageId).shortTitle,
      streakMult: gameState.getStreakMultiplier(),
      activeBuffBadge: gameState.activeRelayBuff?.shortBadge ?? '',
      wave: this.waveManager.getHudWaveState(),
      roomMap: this.buildRoomMapHudState(),
      testState: {
        godMode: this.godMode,
        enemyAiFrozen: this.waveManager.isAiFrozen(),
      },
    };
    this.game.events.emit('hud:update', snapshot);
  }
}
