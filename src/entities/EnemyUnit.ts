import Phaser from 'phaser';
import { FONT_DISPLAY, FONT_UI } from '../ui/fonts';
import {
  EnemyArchetype,
  EnemyArchetypeConfig,
  EnemyCallbacks,
  EnemyState,
  TakeHitResult,
} from './EnemyTypes';

const ARCHETYPE_CONFIGS: Record<EnemyArchetype, EnemyArchetypeConfig> = {
  swarm: {
    archetype: 'swarm',
    badgeText: '解形煞',
    maxHp: 175,
    maxToughness: 35,
    width: 72,
    height: 92,
    hoverAltitude: 0,
    moveSpeed: 215,
    engageMinDist: 48,
    engageMaxDist: 92,
    damage: 55,
    knockbackX: 165,
    knockbackY: -95,
    frontalBlockRatio: 0,
    isAerial: false,
    accentColor: 0x34d399,
  },
  aerial: {
    archetype: 'aerial',
    badgeText: '巡宵槍衛',
    maxHp: 215,
    maxToughness: 55,
    width: 90,
    height: 88,
    hoverAltitude: 225,
    moveSpeed: 155,
    engageMinDist: 165,
    engageMaxDist: 335,
    damage: 72,
    knockbackX: 185,
    knockbackY: -120,
    frontalBlockRatio: 0,
    isAerial: true,
    accentColor: 0x38bdf8,
  },
  shield: {
    archetype: 'shield',
    badgeText: '遊鱗機樞',
    maxHp: 460,
    maxToughness: 135,
    width: 102,
    height: 126,
    hoverAltitude: 0,
    moveSpeed: 88,
    engageMinDist: 68,
    engageMaxDist: 132,
    damage: 96,
    knockbackX: 255,
    knockbackY: -165,
    frontalBlockRatio: 0.7,
    isAerial: false,
    accentColor: 0x5eead4,
  },
  duelist: {
    archetype: 'duelist',
    badgeText: '玄樞劍傀',
    maxHp: 430,
    maxToughness: 110,
    width: 92,
    height: 132,
    hoverAltitude: 0,
    moveSpeed: 175,
    engageMinDist: 92,
    engageMaxDist: 235,
    damage: 108,
    knockbackX: 270,
    knockbackY: -175,
    frontalBlockRatio: 0,
    isAerial: false,
    accentColor: 0xdc2626,
  },
  backline: {
    archetype: 'backline',
    badgeText: '奇綻傀',
    maxHp: 230,
    maxToughness: 60,
    width: 86,
    height: 126,
    hoverAltitude: 0,
    moveSpeed: 118,
    engageMinDist: 310,
    engageMaxDist: 490,
    damage: 88,
    knockbackX: 210,
    knockbackY: -115,
    frontalBlockRatio: 0,
    isAerial: false,
    accentColor: 0xa855f7,
  },
  boss: {
    archetype: 'boss',
    badgeText: '天傀劫煞',
    maxHp: 3200,
    maxToughness: 320,
    width: 148,
    height: 214,
    hoverAltitude: 0,
    moveSpeed: 192,
    engageMinDist: 105,
    engageMaxDist: 265,
    damage: 132,
    knockbackX: 300,
    knockbackY: -190,
    frontalBlockRatio: 0,
    isAerial: false,
    accentColor: 0xfacc15,
  },
};

const ART_SPRITE_SCALE: Record<EnemyArchetype, number> = {
  swarm: 0.44,
  aerial: 0.46,
  shield: 0.5,
  duelist: 0.52,
  backline: 0.5,
  boss: 0.64,
};

const ART_SHEET_SCALE: Record<EnemyArchetype, number> = {
  swarm: 0.5,
  aerial: 0.54,
  shield: 0.62,
  duelist: 0.64,
  backline: 0.62,
  boss: 0.78,
};

type AttackMode =
  | 'swarm_lunge'
  | 'aerial_orb'
  | 'shield_donut'
  | 'duelist_dash'
  | 'backline_snipe'
  | 'backline_heal'
  | 'boss_slash'
  | 'boss_sky_dive'
  | 'boss_sword_wave'
  | 'boss_p2_nova';

export class EnemyUnit {
  public readonly scene: Phaser.Scene;
  public readonly archetype: EnemyArchetype;
  public readonly config: EnemyArchetypeConfig;
  public readonly isAerial: boolean;
  public readonly collider: Phaser.GameObjects.Rectangle;
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly body: Phaser.Physics.Arcade.Body;

  public state: EnemyState = 'approach';
  public facing: 1 | -1 = -1;
  public hp: number;
  public maxHp: number;
  public toughness: number;
  public maxToughness: number;
  public bossPhase: 1 | 2 = 1;

  private readonly groundY: number;
  private readonly hoverAltitude: number;
  private readonly callbacks: EnemyCallbacks;
  private readonly usesArtSprite: boolean;
  private readonly usesAnimatedSheet: boolean;
  private readonly baseScale: number;
  private readonly footInsetPx: number;
  private readonly texHalfH: number;

  private readonly shadowGfx: Phaser.GameObjects.Ellipse;
  private readonly telegraphGfx: Phaser.GameObjects.Graphics;
  private readonly fgGlintGfx: Phaser.GameObjects.Graphics;
  private readonly uiContainer: Phaser.GameObjects.Container;
  private readonly badgeBg: Phaser.GameObjects.Rectangle;
  private readonly badgeText: Phaser.GameObjects.Text;
  private readonly hpBg: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly toughBg: Phaser.GameObjects.Rectangle;
  private readonly toughFill: Phaser.GameObjects.Rectangle;
  private readonly statusText: Phaser.GameObjects.Text;

  private mindLockStacks = 0;
  private mindLockTimer = 0;
  private blockedUntil = 0;

  private stateTimer = 0;
  private attackCooldown = 0;
  private blinkCooldown = 0;
  private hitFlashTimer = 0;
  private patrolFlipTimer = 1400;
  private hoverPhase = Math.random() * Math.PI * 2;
  private animClock = 0;
  private lastAnimFrame = 0;
  private stridePhase = 0;

  private squashAmount = 0;
  private visualOffsetX = 0;
  private visualOffsetY = 0;
  private introActive = false;
  private introDropOffsetY = 0;
  private introAlpha = 1;
  private spawnDelayRemaining = 0;
  private spawnGraceRemaining = 0;
  private readonly spawnGraceDuration = 440;
  private spawnRiftFired = false;

  private activeAttackMode: AttackMode = 'swarm_lunge';
  private telegraphDuration = 700;
  private attackDuration = 220;
  private strikeDispatched = false;
  private afterimageCount = 0;
  private bossDiveStartY = 0;
  private parryOpen = false;
  private aimLockedX = 0;
  private aimLockedY = 0;
  private chargeStartX = 0;
  private chargeEndX = 0;
  private castHealPreferred = false;
  private aerialKnockdownTimer = 0;
  private bossSlashComboLeft = 0;
  private bossPatternIdx = 0;
  private bossP2Triggered = false;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    archetype: EnemyArchetype,
    x: number,
    groundY: number,
    callbacks: EnemyCallbacks,
    hoverAltitudeOverride?: number,
    spawnDelayMs = 0
  ) {
    this.scene = scene;
    this.archetype = archetype;
    this.config = ARCHETYPE_CONFIGS[archetype];
    this.isAerial = this.config.isAerial;
    this.groundY = groundY;
    this.hoverAltitude = hoverAltitudeOverride ?? this.config.hoverAltitude;
    this.callbacks = callbacks;

    this.maxHp = this.config.maxHp;
    this.hp = this.maxHp;
    this.maxToughness = this.config.maxToughness;
    this.toughness = this.maxToughness;

    EnemyUnit.ensureTextures(scene);

    const sheetTexKey = `enemy_stage1_${archetype}_sheet`;
    const artTexKey = `enemy_stage1_${archetype}`;
    this.usesAnimatedSheet = scene.textures.exists(sheetTexKey);
    this.usesArtSprite = this.usesAnimatedSheet || scene.textures.exists(artTexKey);
    const texKey = this.usesAnimatedSheet
      ? sheetTexKey
      : this.usesArtSprite
      ? artTexKey
      : archetype === 'boss'
      ? 'enemy_duelist'
      : `enemy_${archetype}`;
    this.baseScale = this.usesAnimatedSheet
      ? ART_SHEET_SCALE[archetype]
      : this.usesArtSprite
      ? ART_SPRITE_SCALE[archetype]
      : archetype === 'boss'
      ? 1.85
      : 1.0;

    const spawnY = this.isAerial
      ? groundY - this.hoverAltitude
      : groundY - this.config.height * 0.5;

    this.shadowGfx = scene.add
      .ellipse(
        x,
        groundY - 2,
        this.config.width * (this.isAerial ? 0.65 : archetype === 'boss' ? 1.18 : 0.95),
        this.isAerial ? 12 : archetype === 'boss' ? 24 : 16,
        0x020617,
        this.isAerial ? 0.28 : archetype === 'boss' ? 0.58 : 0.45
      )
      .setDepth(1);

    // Ground-projected telegraphs stay BEHIND characters & enemies (depth 3.5); tiny weapon glints sit at depth 14
    this.telegraphGfx = scene.add.graphics().setDepth(3.5);
    this.fgGlintGfx = scene.add.graphics().setDepth(14);

    // Pure physics collider decoupled from scaled visual sprite so Boss/mobs never sink underground
    this.collider = scene.add
      .rectangle(x, spawnY, this.config.width, this.config.height, 0xff00ff, 0)
      .setDepth(9);
    scene.physics.add.existing(this.collider, false);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.body.setAllowGravity(!this.isAerial);

    // Pure visual animated sprite (feet locked to body.bottom via syncVisualFromBody)
    this.sprite = scene.add
      .sprite(x, spawnY, texKey)
      .setScale(this.baseScale)
      .setDepth(archetype === 'boss' ? 11 : 10);

    this.texHalfH = this.sprite.height * 0.5;
    this.footInsetPx = this.isAerial
      ? 0
      : this.usesAnimatedSheet
      ? archetype === 'backline'
        ? 2
        : 6
      : this.usesArtSprite
      ? 2
      : 0;

    const barW = Math.max(70, Math.min(112, this.config.width + 10));
    this.uiContainer = scene.add
      .container(x, this.body.top - 26)
      .setDepth(22);

    this.badgeBg = scene.add
      .rectangle(0, -16, 56, 16, 0x090d16, 0.88)
      .setStrokeStyle(1, this.config.accentColor, 0.9);
    this.badgeText = scene.add
      .text(0, -16, this.config.badgeText, {
        fontFamily: FONT_UI,
        fontSize: '10px',
        color: '#f8fafc',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    this.hpBg = scene.add
      .rectangle(0, 0, barW, 8, 0x090d16, 0.92)
      .setStrokeStyle(1, 0x334155);
    this.hpFill = scene.add
      .rectangle(-barW / 2 + 1, 0, barW - 2, 6, 0xf43f5e)
      .setOrigin(0, 0.5);

    this.toughBg = scene.add.rectangle(0, 9, barW, 5, 0x090d16, 0.92);
    this.toughFill = scene.add
      .rectangle(-barW / 2 + 1, 9, barW - 2, 3, 0xfbbf24)
      .setOrigin(0, 0.5);

    this.statusText = scene.add
      .text(0, archetype === 'boss' ? -10 : -32, '', {
        fontFamily: FONT_UI,
        fontSize: archetype === 'boss' ? '15px' : '12px',
        color: '#fef08a',
        fontStyle: 'bold',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.uiContainer.add([
      this.badgeBg,
      this.badgeText,
      this.hpBg,
      this.hpFill,
      this.toughBg,
      this.toughFill,
      this.statusText,
    ]);

    // Boss HP/Toughness uses the dedicated top-center tactical HUD bar
    if (archetype === 'boss') {
      this.badgeBg.setVisible(false);
      this.badgeText.setVisible(false);
      this.hpBg.setVisible(false);
      this.hpFill.setVisible(false);
      this.toughBg.setVisible(false);
      this.toughFill.setVisible(false);
    }

    this.attackCooldown = archetype === 'boss' ? 950 : 720 + Math.random() * 520;

    if (spawnDelayMs > 0) {
      this.spawnDelayRemaining = spawnDelayMs;
      this.spawnGraceRemaining = this.spawnGraceDuration;
      this.body.enable = false;
      this.sprite.setAlpha(0);
      this.shadowGfx.setAlpha(0);
      this.uiContainer.setAlpha(0);
    } else if (archetype !== 'boss') {
      this.spawnGraceRemaining = this.spawnGraceDuration;
      this.spawnRiftFired = true;
      this.callbacks.onMaterialize?.(x, spawnY, this.config.accentColor, this.isAerial);
    }

    this.syncVisualFromBody();
  }

  public isBoss(): boolean {
    return this.archetype === 'boss';
  }

  public static ensureTextures(scene: Phaser.Scene): void {
    EnemyUnit.buildSwarmTex(scene);
    EnemyUnit.buildAerialTex(scene);
    EnemyUnit.buildShieldTex(scene);
    EnemyUnit.buildDuelistTex(scene);
    EnemyUnit.buildBacklineTex(scene);
  }

  private static buildSwarmTex(scene: Phaser.Scene): void {
    const key = 'enemy_swarm';
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    // Low cyber-stalker facing RIGHT (+1)
    g.fillStyle(0x1e1b4b, 1);
    g.fillRoundedRect(10, 22, 42, 26, 8);
    g.fillTriangle(36, 18, 66, 28, 42, 44);
    g.fillStyle(0x312e81, 1);
    g.fillTriangle(14, 24, 4, 10, 24, 22);
    g.fillTriangle(26, 22, 20, 8, 36, 22);
    // Legs / claws
    g.lineStyle(3, 0xe2e8f0, 1);
    g.strokeLineShape(new Phaser.Geom.Line(18, 46, 10, 62));
    g.strokeLineShape(new Phaser.Geom.Line(32, 46, 28, 62));
    g.strokeLineShape(new Phaser.Geom.Line(48, 44, 62, 58));
    // Crimson eye slit
    g.fillStyle(0xf43f5e, 1);
    g.fillRect(46, 26, 14, 5);
    g.fillStyle(0xffffff, 1);
    g.fillRect(54, 27, 4, 3);
    g.generateTexture(key, 72, 68);
    g.destroy();
  }

  private static buildAerialTex(scene: Phaser.Scene): void {
    const key = 'enemy_aerial';
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    // Winged floating sentinel facing RIGHT (+1)
    g.fillStyle(0x0f172a, 1);
    g.fillTriangle(10, 14, 42, 34, 18, 44);
    g.fillTriangle(16, 48, 44, 44, 12, 68);
    g.lineStyle(2, 0x38bdf8, 1);
    g.strokeTriangle(10, 14, 42, 34, 18, 44);
    // Main diamond chassis
    g.fillStyle(0x1e293b, 1);
    g.fillPoints(
      [
        { x: 42, y: 14 },
        { x: 74, y: 40 },
        { x: 42, y: 66 },
        { x: 26, y: 40 },
      ],
      true
    );
    g.lineStyle(2, 0xe2e8f0, 1);
    g.strokePoints(
      [
        { x: 42, y: 14 },
        { x: 74, y: 40 },
        { x: 42, y: 66 },
        { x: 26, y: 40 },
      ],
      true
    );
    // Glowing core & forward lens
    g.fillStyle(0xf43f5e, 1);
    g.fillCircle(52, 40, 8);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(55, 39, 3);
    g.generateTexture(key, 84, 84);
    g.destroy();
  }

  private static buildShieldTex(scene: Phaser.Scene): void {
    const key = 'enemy_shield';
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    // Armored vanguard body facing RIGHT (+1)
    g.fillStyle(0x1e293b, 1);
    g.fillRoundedRect(14, 24, 44, 72, 8);
    g.fillRoundedRect(20, 6, 30, 22, 6);
    // Legs
    g.fillStyle(0x0f172a, 1);
    g.fillRect(18, 94, 14, 24);
    g.fillRect(38, 94, 14, 24);
    // Visor
    g.fillStyle(0x38bdf8, 1);
    g.fillRect(36, 14, 14, 5);
    // Massive front tower shield on the RIGHT side (+1 facing)
    g.fillStyle(0x475569, 1);
    g.fillRoundedRect(54, 14, 30, 96, 6);
    g.lineStyle(3, 0xe2e8f0, 1);
    g.strokeRoundedRect(54, 14, 30, 96, 6);
    // Energy barrier strip on front edge
    g.fillStyle(0x38bdf8, 1);
    g.fillRect(74, 22, 6, 80);
    g.fillStyle(0xffffff, 1);
    g.fillRect(76, 30, 2, 64);
    g.generateTexture(key, 96, 120);
    g.destroy();
  }

  private static buildDuelistTex(scene: Phaser.Scene): void {
    const key = 'enemy_duelist';
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    // Crimson blademaster silhouette facing RIGHT (+1)
    g.fillStyle(0x991b1b, 1);
    g.fillTriangle(26, 34, 4, 22, 8, 52); // billowing scarf
    g.fillStyle(0x18181b, 1);
    g.fillRoundedRect(24, 30, 32, 54, 7);
    g.fillCircle(42, 18, 13);
    // Horned crest
    g.fillStyle(0xfef2f2, 1);
    g.fillTriangle(44, 10, 56, 2, 48, 18);
    // Legs
    g.fillStyle(0x09090b, 1);
    g.fillRect(26, 82, 11, 36);
    g.fillRect(42, 82, 11, 36);
    // Glowing red eye
    g.fillStyle(0xf43f5e, 1);
    g.fillRect(44, 16, 10, 4);
    // Raised crimson katana pointing RIGHT
    g.lineStyle(4, 0xf43f5e, 1);
    g.strokeLineShape(new Phaser.Geom.Line(42, 56, 88, 22));
    g.lineStyle(2, 0xffffff, 1);
    g.strokeLineShape(new Phaser.Geom.Line(44, 55, 86, 24));
    g.generateTexture(key, 92, 122);
    g.destroy();
  }

  private static buildBacklineTex(scene: Phaser.Scene): void {
    const key = 'enemy_backline';
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    // Tactician caster facing RIGHT (+1)
    g.fillStyle(0x2e1065, 1);
    g.fillTriangle(36, 10, 14, 96, 54, 96);
    g.fillStyle(0x4c1d95, 1);
    g.fillCircle(36, 24, 13);
    g.fillTriangle(24, 18, 36, 4, 52, 18); // hood point
    // Sniper monocle
    g.fillStyle(0xf43f5e, 1);
    g.fillCircle(42, 24, 4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(43, 24, 1.5);
    // Orbiting prism & sniper rail-staff forward
    g.lineStyle(3, 0xc084fc, 1);
    g.strokeLineShape(new Phaser.Geom.Line(44, 68, 72, 26));
    g.fillStyle(0x38bdf8, 1);
    g.fillCircle(72, 26, 5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(12, 34, 4);
    g.generateTexture(key, 78, 108);
    g.destroy();
  }

  public syncVisualFromBody(): void {
    const sy = Phaser.Math.Clamp(1 + this.squashAmount, 0.72, 1.28) * this.baseScale;
    const sx = Phaser.Math.Clamp(1 - this.squashAmount * 0.62, 0.76, 1.28) * this.baseScale;
    this.sprite.setScale(sx, sy);

    const centerX = this.body.center.x;
    const baseY = this.isAerial
      ? this.body.center.y
      : this.body.bottom - (this.texHalfH - this.footInsetPx) * sy;

    this.sprite.setPosition(
      centerX + this.visualOffsetX,
      baseY + this.visualOffsetY + this.introDropOffsetY
    );
  }

  public snapToGround(x?: number): void {
    const targetX =
      x !== undefined ? Phaser.Math.Clamp(x, 80, 2320) : this.body.center.x;
    const targetY = this.isAerial
      ? this.groundY - this.hoverAltitude
      : this.groundY - this.config.height * 0.5;
    this.body.reset(targetX, targetY);
    this.body.setAllowGravity(!this.isAerial);
    this.syncVisualFromBody();
  }

  public setIntroState(active: boolean, offsetY = 0, alpha = 1): void {
    this.introActive = active;
    this.introDropOffsetY = active ? offsetY : 0;
    this.introAlpha = Phaser.Math.Clamp(alpha, 0, 1);
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(!active && !this.isAerial);
    if (active) {
      this.telegraphGfx.clear();
      this.fgGlintGfx.clear();
    }
    this.sprite.setAlpha(this.introAlpha);
    this.uiContainer.setAlpha(active ? 0 : 1);
    const dropScale = active
      ? Phaser.Math.Clamp(1 - Math.abs(this.introDropOffsetY) / 480, 0.3, 1)
      : 1;
    this.shadowGfx
      .setPosition(this.body.center.x, this.groundY - 2)
      .setScale(dropScale)
      .setAlpha(this.introAlpha);
    this.syncVisualFromBody();
  }

  public triggerSquash(impulse: number): void {
    this.squashAmount = Phaser.Math.Clamp(impulse, -0.26, 0.24);
  }

  public isAlive(): boolean {
    return (
      this.state !== 'dead' &&
      this.hp > 0 &&
      !this.destroyed &&
      !this.introActive &&
      this.spawnDelayRemaining <= 0
    );
  }

  public isParryable(): boolean {
    return this.parryOpen && this.isAlive();
  }

  public isBlocked(timeNow = this.scene.time.now): boolean {
    return timeNow < this.blockedUntil;
  }

  public getCombatY(): number {
    return this.sprite.y;
  }

  public addMindLock(stacks = 1): void {
    if (!this.isAlive()) return;
    this.mindLockStacks = Math.min(5, this.mindLockStacks + stacks);
    this.mindLockTimer = 6000;
  }

  public getMindLockMultiplier(): number {
    return 1 + this.mindLockStacks * 0.12;
  }

  public applyBlocked(durationMs = 2000): void {
    if (!this.isAlive()) return;
    this.blockedUntil = Math.max(this.blockedUntil, this.scene.time.now + durationMs);
    // Interrupt healer channeling when Sparkle applies Blocked
    if (this.archetype === 'backline' && this.state === 'telegraph' && this.activeAttackMode === 'backline_heal') {
      this.parryOpen = false;
      this.state = 'recover';
      this.stateTimer = 450;
      this.attackCooldown = 1400;
      this.telegraphGfx.clear();
      this.fgGlintGfx.clear();
      this.spawnFloatingText(this.sprite.x, this.sprite.y - 54, '詠唱打斷!', '#fb7185', 1.05);
    }
  }

  public heal(hpAmount: number, toughnessAmount: number): boolean {
    if (!this.isAlive() || this.state === 'broken') return false;
    const prevHp = this.hp;
    const prevT = this.toughness;
    this.hp = Math.min(this.maxHp, this.hp + hpAmount);
    this.toughness = Math.min(this.maxToughness, this.toughness + toughnessAmount);
    if (this.hp === prevHp && this.toughness === prevT) return false;
    this.syncBars();
    this.spawnFloatingText(this.sprite.x, this.sprite.y - 46, `+${Math.round(this.hp - prevHp)}`, '#4ade80', 1.0);
    return true;
  }

  public takeHit(
    damage: number,
    toughnessDamage: number,
    knockbackX: number,
    knockbackY: number,
    isParryCounter = false,
    sourceX?: number
  ): TakeHitResult {
    if (!this.isAlive()) {
      return {
        hpDamage: 0,
        broke: false,
        killed: false,
        guarded: false,
        backstab: false,
        parried: false,
      };
    }

    const attackerFromDir =
      sourceX !== undefined && Math.abs(sourceX - this.sprite.x) > 10
        ? (Math.sign(sourceX - this.sprite.x) as 1 | -1)
        : ((-Math.sign(knockbackX || 1)) as 1 | -1);

    // Shield archetype frontal guard check (only when upright & not broken/hurt)
    const canGuard =
      this.archetype === 'shield' &&
      this.state !== 'broken' &&
      this.state !== 'hurt' &&
      !isParryCounter;

    const hitFront = attackerFromDir === this.facing;
    const guarded = canGuard && hitFront && this.config.frontalBlockRatio > 0;
    const backstab = this.archetype === 'shield' && !hitFront;

    let finalDmg = damage;
    let finalTough = toughnessDamage;

    if (guarded) {
      finalDmg = Math.max(4, Math.round(damage * (1 - this.config.frontalBlockRatio)));
      // Heavy toughness attacks still chew into shield poise
      finalTough = Math.round(toughnessDamage * 1.1);
    } else if (backstab) {
      finalDmg = Math.round(damage * 1.18);
      finalTough = Math.round(toughnessDamage * 1.25);
    }

    this.hp = Math.max(0, this.hp - finalDmg);
    this.toughness = Math.max(0, this.toughness - finalTough);
    this.hitFlashTimer = 95;
    this.sprite.setTintFill(guarded ? 0xbae6fd : 0xffffff);
    this.triggerSquash(guarded ? -0.05 : -0.11);

    const txtColor = isParryCounter
      ? '#fde047'
      : guarded
      ? '#94a3b8'
      : backstab
      ? '#38bdf8'
      : this.state === 'broken'
      ? '#f472b6'
      : '#ffffff';

    this.spawnFloatingText(
      this.sprite.x + Phaser.Math.Between(-16, 16),
      this.sprite.y - this.config.height * 0.45,
      `${finalDmg}`,
      txtColor,
      isParryCounter ? 1.38 : finalDmg >= 140 ? 1.18 : 1.0
    );

    if (guarded) {
      this.spawnFloatingText(this.sprite.x, this.sprite.y - this.config.height * 0.72, '🛡 格擋', '#7dd3fc', 0.92);
    } else if (backstab && !isParryCounter) {
      this.spawnFloatingText(this.sprite.x, this.sprite.y - this.config.height * 0.72, '繞背破防!', '#38bdf8', 0.95);
    }

    const broke = this.toughness <= 0 && this.state !== 'broken';
    const killed = this.hp <= 0;

    if (killed) {
      this.enterDead(knockbackX, knockbackY);
      this.syncBars();
      return { hpDamage: finalDmg, broke, killed: true, guarded, backstab, parried: isParryCounter };
    }

    if (broke || isParryCounter) {
      this.parryOpen = false;
      this.bossSlashComboLeft = 0;
      this.telegraphGfx.clear();
      this.fgGlintGfx.clear();
      this.state = 'broken';
      this.stateTimer = isParryCounter
        ? this.archetype === 'boss'
          ? 2600
          : 2200
        : this.archetype === 'boss'
        ? 3000
        : this.isAerial
        ? 3000
        : 2500;
      this.toughness = 0;
      this.aerialKnockdownTimer = 0;
      this.body.setAllowGravity(true);
      this.body.setVelocity(
        knockbackX * (this.archetype === 'boss' ? 0.55 : 1.2),
        this.isAerial ? 260 : Math.min(knockbackY, -200)
      );
      this.spawnFloatingText(
        this.sprite.x,
        this.sprite.y - this.config.height * 0.78,
        isParryCounter ? 'PARRY!' : 'BROKEN!',
        '#fbbf24',
        this.archetype === 'boss' ? 1.38 : 1.15
      );
    } else {
      // Boss P2 awakening at <= 50% HP
      if (this.archetype === 'boss' && !this.bossP2Triggered && this.hp <= this.maxHp * 0.5) {
        this.bossP2Triggered = true;
        this.bossPhase = 2;
        this.bossSlashComboLeft = 0;
        this.spawnFloatingText(
          this.sprite.x,
          this.sprite.y - this.config.height * 0.88,
          '⚡ P2 劫煞覺醒!',
          '#f87171',
          1.35
        );
        this.scene.cameras.main.shake(260, 0.01);
        this.startBossP2Nova();
      }

      // Interrupt rules: Boss always has hyper-armor until broken/parried; Duelist has hyper-armor during telegraph/attack
      const hasHyperArmor =
        this.archetype === 'boss' ||
        (this.archetype === 'duelist' && (this.state === 'telegraph' || this.state === 'attack')) ||
        guarded;

      if (!hasHyperArmor && this.state !== 'broken') {
        this.parryOpen = false;
        this.telegraphGfx.clear();
        this.fgGlintGfx.clear();
        this.state = 'hurt';
        this.stateTimer = 260;
        if (!this.isAerial) {
          this.body.setAllowGravity(true);
        }
        if (this.isAerial && knockbackY >= 260) {
          this.aerialKnockdownTimer = 1150;
          this.body.setAllowGravity(true);
          this.body.setVelocity(knockbackX * 0.55, Math.max(380, knockbackY));
          this.spawnFloatingText(this.sprite.x, this.sprite.y - this.config.height * 0.72, '擊落!', '#fde047', 1.1);
        } else {
          this.body.setVelocity(knockbackX * 0.65, this.isAerial ? knockbackY * 0.25 : Math.min(knockbackY * 0.45, -40));
        }
      } else if (guarded) {
        // Slight pushback even on block
        this.body.setVelocityX(knockbackX * 0.28);
      }
    }

    this.syncBars();
    return {
      hpDamage: finalDmg,
      broke,
      killed: false,
      guarded,
      backstab,
      parried: isParryCounter,
    };
  }

  private enterDead(kbX: number, kbY: number): void {
    this.state = 'dead';
    this.parryOpen = false;
    this.telegraphGfx.clear();
    this.fgGlintGfx.clear();
    this.body.setAllowGravity(true);
    this.body.setVelocity(kbX * 0.9, Math.min(kbY, -160));
    this.uiContainer.setVisible(false);
    this.sprite.setTint(0x64748b);
    this.callbacks.onDefeatVfx?.(
      this.sprite.x,
      this.sprite.y,
      this.config.accentColor,
      this.archetype === 'boss'
    );
    this.scene.tweens.add({
      targets: [this.sprite, this.shadowGfx],
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
    });
    this.callbacks.onDied();
  }

  public update(
    delta: number,
    playerX: number,
    playerY: number,
    timeNow: number,
    aiFrozen = false
  ): void {
    if (this.destroyed) return;

    if (this.introActive) {
      this.body.setVelocity(0, 0);
      this.fgGlintGfx.clear();
      this.telegraphGfx.clear();
      this.syncVisualFromBody();
      return;
    }

    if (this.spawnDelayRemaining > 0) {
      this.spawnDelayRemaining = Math.max(0, this.spawnDelayRemaining - delta);
      if (this.spawnDelayRemaining === 0) {
        this.body.enable = true;
        this.snapToGround();
        this.sprite.setAlpha(1);
        this.shadowGfx.setAlpha(1);
        this.uiContainer.setAlpha(1);
        this.triggerSquash(-0.08);
        if (!this.spawnRiftFired && this.archetype !== 'boss') {
          this.spawnRiftFired = true;
          this.callbacks.onMaterialize?.(
            this.body.center.x,
            this.body.center.y,
            this.config.accentColor,
            this.isAerial
          );
        }
      } else {
        return;
      }
    }

    if (this.spawnGraceRemaining > 0) {
      this.spawnGraceRemaining = Math.max(0, this.spawnGraceRemaining - delta);
    }

    this.animClock += delta;
    this.hoverPhase += delta * 0.0042;

    if (this.mindLockStacks > 0) {
      this.mindLockTimer -= delta;
      if (this.mindLockTimer <= 0) {
        this.mindLockStacks = 0;
      }
    }

    if (this.attackCooldown > 0) this.attackCooldown -= delta;
    if (this.blinkCooldown > 0) this.blinkCooldown -= delta;

    // Spring-decay squash & secondary visual offsets
    const decay = Math.exp(-delta * 0.016);
    this.squashAmount *= decay;
    if (Math.abs(this.squashAmount) < 0.002) this.squashAmount = 0;
    this.visualOffsetX *= decay;
    if (Math.abs(this.visualOffsetX) < 0.15) this.visualOffsetX = 0;
    this.visualOffsetY *= decay;
    if (Math.abs(this.visualOffsetY) < 0.15) this.visualOffsetY = 0;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= delta;
      if (this.hitFlashTimer <= 0 && this.sprite.active) {
        if (this.state === 'broken') {
          this.sprite.setTint(0x94a3b8);
        } else {
          this.sprite.clearTint();
        }
      }
    }

    // Dead drift cleanup (must clamp collider bottom and sync visual sprite every frame!)
    if (this.state === 'dead') {
      if (!this.isAerial && this.body.bottom > this.groundY) {
        const penetration = this.body.bottom - this.groundY;
        this.collider.y -= penetration;
        this.body.y -= penetration;
        if (this.body.velocity.y > 0) {
          this.body.setVelocityY(0);
        }
      }
      this.fgGlintGfx.clear();
      this.telegraphGfx.clear();
      this.shadowGfx.setPosition(this.body.center.x, this.groundY - 2);
      this.syncVisualFromBody();
      return;
    }

    const blocked = this.isBlocked(timeNow);
    const speedMult = blocked ? 0.45 : 1.0;

    if (this.aerialKnockdownTimer > 0) {
      this.aerialKnockdownTimer = Math.max(0, this.aerialKnockdownTimer - delta);
    }

    // Maintain aerial float when not broken or knocked down
    if (this.isAerial && this.state !== 'broken' && this.aerialKnockdownTimer <= 0) {
      this.body.setAllowGravity(false);
      const targetHoverY = this.groundY - this.hoverAltitude + Math.sin(this.hoverPhase) * 14;
      const dyHover = targetHoverY - this.body.center.y;
      this.body.setVelocityY(Phaser.Math.Clamp(dyHover * 4.5, -220, 220));
    }

    const dx = playerX - this.body.center.x;
    const absDx = Math.abs(dx);
    const targetDir: 1 | -1 = dx >= 0 ? 1 : -1;

    if (aiFrozen) {
      this.parryOpen = false;
      this.telegraphGfx.clear();
      this.fgGlintGfx.clear();
      this.accelerateX(0, 0.018, delta);
      if (this.state === 'hurt') {
        if (!this.isAerial) this.body.setAllowGravity(true);
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) this.state = 'idle';
      } else if (this.state === 'broken') {
        if (!this.isAerial) this.body.setAllowGravity(true);
        this.stateTimer -= delta;
        this.sprite.setTint(0x94a3b8);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.toughness = this.maxToughness;
          this.state = 'idle';
          this.body.setAllowGravity(!this.isAerial);
          this.syncBars();
        }
      } else {
        this.state = 'idle';
      }
    } else {
      switch (this.state) {
        case 'hurt': {
          if (!this.isAerial) this.body.setAllowGravity(true);
          this.accelerateX(0, 0.008, delta);
          this.stateTimer -= delta;
          if (this.stateTimer <= 0) {
            this.state = 'approach';
            this.attackCooldown = Math.max(this.attackCooldown, 240);
          }
          break;
        }

        case 'broken': {
          if (!this.isAerial) this.body.setAllowGravity(true);
          this.accelerateX(0, 0.008, delta);
          this.stateTimer -= delta;
          this.sprite.setTint(0x94a3b8);
          if (this.stateTimer <= 0) {
            this.sprite.clearTint();
            this.toughness = this.maxToughness;
            this.state = 'approach';
            this.attackCooldown = 550;
            this.body.setAllowGravity(!this.isAerial);
            this.syncBars();
          }
          break;
        }

        case 'recover': {
          if (!this.isAerial) this.body.setAllowGravity(true);
          this.fgGlintGfx.clear();
          this.telegraphGfx.clear();
          this.accelerateX(0, 0.016, delta);
          this.stateTimer -= delta;
          if (this.stateTimer <= 0) {
            this.state = 'approach';
          }
          break;
        }

        case 'telegraph': {
          this.stateTimer -= delta;
          const elapsed = this.telegraphDuration - this.stateTimer;
          const progress = Phaser.Math.Clamp(elapsed / Math.max(1, this.telegraphDuration), 0, 1);

          // Duelist & Boss slash open Parry window on final windup frames
          if (
            this.archetype === 'duelist' ||
            (this.archetype === 'boss' && this.activeAttackMode === 'boss_slash')
          ) {
            const prevParry = this.parryOpen;
            const winMs = this.archetype === 'boss' ? 360 : 340;
            this.parryOpen = this.stateTimer <= winMs && this.stateTimer > 0;
            if (!prevParry && this.parryOpen) {
              this.callbacks.onParryTelegraph?.(
                this.body.center.x,
                this.body.center.y - (this.archetype === 'boss' ? 68 : 34)
              );
            }
          } else {
            this.parryOpen = false;
          }

          // Boss sky dive lifts cleanly during telegraph; all other attacks brake to a coiled crouch
          if (this.activeAttackMode === 'boss_sky_dive') {
            this.body.setAllowGravity(false);
            const targetY = this.groundY - 265;
            this.body.setVelocityY(Phaser.Math.Clamp((targetY - this.body.center.y) * 6, -420, 420));
            if (this.stateTimer > 280) {
              this.aimLockedX = Phaser.Math.Clamp(playerX, 140, 2260);
            }
            const dxDive = this.aimLockedX - this.body.center.x;
            this.body.setVelocityX(Phaser.Math.Clamp(dxDive * 3.2, -320, 320));
            this.squashAmount = Phaser.Math.Linear(this.squashAmount, 0.06, 0.2);
          } else {
            if (this.activeAttackMode === 'backline_snipe' && this.stateTimer > 280) {
              this.aimLockedX = playerX;
              this.aimLockedY = playerY - 12;
            }
            this.body.setVelocityX(0);
            // Coiled anticipation windup (slight pull-back + compression)
            this.squashAmount = Phaser.Math.Linear(this.squashAmount, -0.075, 0.22);
            const pullbackPx = this.archetype === 'boss' ? 9 : this.archetype === 'duelist' ? 7 : 5;
            this.visualOffsetX = -this.facing * pullbackPx * Math.min(1, progress * 1.35);
          }

          this.drawTelegraph(progress);

          if (this.stateTimer <= 0) {
            this.executeAttack(playerX, playerY);
          }
          break;
        }

        case 'attack': {
          this.fgGlintGfx.clear();
          this.stateTimer -= delta;
          const totalDur = Math.max(1, this.attackDuration);
          const p = Phaser.Math.Clamp(1 - this.stateTimer / totalDur, 0, 1);

          // Kinetic attack progression (replaces 1-frame teleports)
          if (
            this.activeAttackMode === 'swarm_lunge' ||
            this.activeAttackMode === 'duelist_dash' ||
            this.activeAttackMode === 'boss_slash'
          ) {
            const eased = Phaser.Math.Easing.Cubic.Out(p);
            const currX = Phaser.Math.Linear(this.chargeStartX, this.chargeEndX, eased);
            const centerY = this.groundY - this.config.height * 0.5;
            this.body.reset(currX, centerY);

            if (
              (this.activeAttackMode === 'duelist_dash' || this.activeAttackMode === 'boss_slash') &&
              ((this.afterimageCount === 0 && p >= 0.22) || (this.afterimageCount === 1 && p >= 0.52))
            ) {
              this.afterimageCount += 1;
              this.spawnAttackAfterimage();
            }

            if (!this.strikeDispatched && p >= 0.45) {
              this.dispatchDashStrike();
            }
          } else if (this.activeAttackMode === 'boss_sky_dive') {
            this.body.setAllowGravity(false);
            const eased = Phaser.Math.Easing.Quadratic.In(p);
            const landCenterY = this.groundY - this.config.height * 0.5;
            const currX = Phaser.Math.Linear(this.chargeStartX, this.chargeEndX, eased);
            const currY = Phaser.Math.Linear(this.bossDiveStartY, landCenterY, eased);
            this.body.reset(currX, currY);

            if (!this.strikeDispatched && p >= 0.88) {
              this.dispatchSkyDiveImpact(playerX);
            }
          } else if (this.activeAttackMode === 'shield_donut') {
            if (p < 0.42) {
              this.visualOffsetY = -Math.sin((p / 0.42) * Math.PI) * 26;
            } else {
              this.visualOffsetY = 0;
              if (!this.strikeDispatched) {
                this.dispatchShieldDonutImpact(playerX);
              }
            }
          }

          if (this.stateTimer <= 0) {
            // Safety completion if large frame step crossed end of attack
            if (!this.strikeDispatched) {
              if (
                this.activeAttackMode === 'swarm_lunge' ||
                this.activeAttackMode === 'duelist_dash' ||
                this.activeAttackMode === 'boss_slash'
              ) {
                this.body.reset(this.chargeEndX, this.groundY - this.config.height * 0.5);
                this.dispatchDashStrike();
              } else if (this.activeAttackMode === 'boss_sky_dive') {
                this.dispatchSkyDiveImpact(playerX);
              } else if (this.activeAttackMode === 'shield_donut') {
                this.visualOffsetY = 0;
                this.dispatchShieldDonutImpact(playerX);
              }
            }
            if (this.activeAttackMode === 'boss_sky_dive') {
              this.snapToGround(this.chargeEndX);
            }
            if (!this.isAerial) {
              this.body.setAllowGravity(true);
            }

            this.parryOpen = false;
            this.telegraphGfx.clear();
            this.body.setVelocityX(0);
            if (this.archetype === 'boss' && this.bossSlashComboLeft > 0) {
              this.bossSlashComboLeft -= 1;
              this.facing = targetDir;
              this.startBossSlashChain();
            } else {
              this.state = 'recover';
              const p2Scale = this.archetype === 'boss' && this.bossPhase === 2 ? 0.78 : 1.0;
              this.stateTimer = Math.round(
                (this.archetype === 'boss' ? 560 : this.archetype === 'duelist' ? 520 : 420) *
                  p2Scale
              );
            }
          } else {
            this.drawAttackFlash(p);
          }
          break;
        }

        case 'idle':
        case 'patrol':
        case 'approach':
        case 'retreat': {
          this.parryOpen = false;
          this.telegraphGfx.clear();
          this.fgGlintGfx.clear();

          if (this.archetype === 'backline') {
            this.updateBacklineMovement(delta, dx, absDx, targetDir, speedMult, blocked);
          } else {
            this.updateStandardMovement(delta, absDx, targetDir, speedMult);
          }
          break;
        }
      }
    }

    // Art sprites are drawn natively facing LEFT (-1); whitebox fallbacks face RIGHT (+1)
    this.sprite.setFlipX(this.usesArtSprite ? this.facing > 0 : this.facing < 0);

    // Distance-driven gait & squash/hop polish
    const speedX = Math.abs(this.body.velocity.x);
    let hopOffsetY = 0;
    if (
      !this.isAerial &&
      (this.state === 'approach' || this.state === 'retreat' || this.state === 'patrol') &&
      speedX > 20
    ) {
      const stepPx =
        this.archetype === 'boss'
          ? 84
          : this.archetype === 'shield'
          ? 64
          : this.archetype === 'duelist'
          ? 56
          : this.archetype === 'backline'
          ? 52
          : 44;
      const prevStep = Math.floor(this.stridePhase / Math.PI);
      this.stridePhase += ((speedX * delta * 0.001) / stepPx) * Math.PI;
      const nextStep = Math.floor(this.stridePhase / Math.PI);
      if (nextStep !== prevStep) {
        this.triggerSquash(
          this.archetype === 'boss' || this.archetype === 'shield' ? -0.045 : -0.03
        );
      }
      const hopMax =
        this.archetype === 'swarm'
          ? 5.5
          : this.archetype === 'duelist'
          ? 4.5
          : this.archetype === 'backline'
          ? 3.5
          : 3.0;
      hopOffsetY = -Math.abs(Math.sin(this.stridePhase)) * hopMax;
    } else if (!this.isAerial && this.state === 'idle') {
      // Gentle poised breathing micro-shift
      hopOffsetY = Math.sin(this.animClock * 0.0045 + this.hoverPhase) * 1.2;
    }

    // 4-frame animated spritesheet FSM (0: idle, 1: stride/glide, 2: telegraph/hurt, 3: strike)
    if (this.usesAnimatedSheet) {
      let targetFrame = 0;
      if (this.state === 'telegraph' || this.state === 'hurt' || this.state === 'broken') {
        targetFrame = 2;
      } else if (this.state === 'attack') {
        targetFrame = 3;
      } else if (
        !this.isAerial &&
        (this.state === 'approach' || this.state === 'retreat' || this.state === 'patrol')
      ) {
        targetFrame = speedX > 20 ? Math.floor(this.stridePhase / Math.PI) % 2 : 0;
      } else if (this.isAerial) {
        targetFrame = Math.floor((this.animClock + this.hoverPhase * 120) / 360) % 2;
      }
      if (targetFrame !== this.lastAnimFrame) {
        this.lastAnimFrame = targetFrame;
        this.sprite.setFrame(targetFrame);
      }
    }

    // Subtle secondary rotation/tilt (never sets scale directly without collider safety)
    if (this.usesArtSprite) {
      if (this.state === 'telegraph') {
        const wobble = Math.sin(this.animClock * 0.03) * (this.usesAnimatedSheet ? 1.4 : 2.2);
        this.sprite.setAngle(this.facing * (this.usesAnimatedSheet ? -2.2 : -3.5) + wobble);
      } else if (this.state === 'attack') {
        this.sprite.setAngle(this.facing * (this.usesAnimatedSheet ? 3.5 : 6.5));
      } else if (this.state === 'broken') {
        this.sprite.setAngle(-this.facing * 7);
      } else if (
        !this.isAerial &&
        (this.state === 'approach' || this.state === 'retreat') &&
        speedX > 25
      ) {
        this.sprite.setAngle(
          Math.sign(this.body.velocity.x) * 1.4 + Math.sin(this.stridePhase) * 1.6
        );
      } else {
        const sway = Math.sin(this.animClock * 0.004 + this.hoverPhase) * (this.usesAnimatedSheet ? 0.8 : 1.4);
        this.sprite.setAngle(sway);
      }
    }

    // Unconditional hard floor clamp: neither ground mobs nor diving Boss can EVER sink below groundY
    if (!this.introActive && this.body.bottom > this.groundY) {
      const penetration = this.body.bottom - this.groundY;
      this.collider.y -= penetration;
      this.body.y -= penetration;
      if (this.body.velocity.y > 0) {
        this.body.setVelocityY(0);
      }
    }

    // Boss P2 (<50% HP) pulsing crimson tint warning when not flashing white or broken
    if (
      this.archetype === 'boss' &&
      this.bossPhase === 2 &&
      this.hitFlashTimer <= 0 &&
      this.state !== 'broken'
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animClock * 0.009);
      const tint = pulse > 0.55 ? 0xffb4b4 : 0xffffff;
      this.sprite.setTint(tint);
    }

    // Sync shadow, floating HUD bars, and visual sprite (including gait hop)
    const groundDist = Math.max(0, this.groundY - this.body.bottom);
    const altitudeRatio = Phaser.Math.Clamp(1 - groundDist / 320, 0.28, 1);
    this.shadowGfx.setPosition(this.body.center.x, this.groundY - 2);
    this.shadowGfx.setAlpha(
      this.isAerial
        ? 0.34 * altitudeRatio
        : this.archetype === 'boss'
        ? 0.6 * altitudeRatio
        : 0.48 * altitudeRatio
    );
    this.shadowGfx.setScale(altitudeRatio, 1);

    this.uiContainer.setPosition(this.body.center.x, this.body.top - 26);

    const statusTags: string[] = [];
    if (aiFrozen) statusTags.push('❄ 停攻');
    if (this.state === 'broken') statusTags.push('破韌!');
    if (this.parryOpen) statusTags.push('✦可彈刀');
    if (this.mindLockStacks > 0) statusTags.push(`心識 ×${this.mindLockStacks}`);
    if (blocked) statusTags.push('🚫 緩速');
    this.statusText.setText(statusTags.join(' '));

    this.visualOffsetY += hopOffsetY;
    this.syncVisualFromBody();
    this.visualOffsetY -= hopOffsetY;
  }

  private accelerateX(targetVx: number, ratePerMs: number, delta: number): void {
    const t = 1 - Math.exp(-delta * ratePerMs);
    this.body.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, targetVx, t));
  }

  private updateStandardMovement(
    delta: number,
    absDx: number,
    targetDir: 1 | -1,
    speedMult: number
  ): void {
    // Prevent zero-crossing jitter and give players a real dash-behind window vs shield guards
    if (this.archetype === 'shield') {
      this.patrolFlipTimer -= delta;
      if (absDx > 48 && this.patrolFlipTimer <= 0) {
        this.facing = targetDir;
        this.patrolFlipTimer = 420;
      }
    } else if (absDx > 16) {
      this.facing = targetDir;
    }

    const accelRate =
      this.archetype === 'boss' || this.archetype === 'shield' ? 0.01 : 0.015;

    if (absDx > this.config.engageMaxDist) {
      this.state = 'approach';
      this.accelerateX(targetDir * this.config.moveSpeed * speedMult, accelRate, delta);
    } else if (absDx < this.config.engageMinDist && this.archetype === 'aerial') {
      this.state = 'retreat';
      this.accelerateX(-targetDir * this.config.moveSpeed * 0.75 * speedMult, accelRate, delta);
    } else {
      // Poised combat stance in range (no backward moonwalking on ground units)
      this.state = 'idle';
      this.accelerateX(0, 0.018, delta);

      if (this.attackCooldown <= 0 && this.spawnGraceRemaining <= 0) {
        this.startTelegraph();
      }
    }
  }

  private updateBacklineMovement(
    delta: number,
    dx: number,
    absDx: number,
    targetDir: 1 | -1,
    speedMult: number,
    blocked: boolean
  ): void {
    if (absDx > 18) {
      this.facing = targetDir;
    }

    // Cyber-blink escape when player closes in (blocked suppresses blink!)
    if (absDx < 165 && this.blinkCooldown <= 0 && !blocked && this.spawnGraceRemaining <= 0) {
      this.blinkCooldown = 3600;
      const escapeDir = dx >= 0 ? -1 : 1;
      const targetX = Phaser.Math.Clamp(this.body.center.x + escapeDir * 250, 90, 2310);
      this.spawnBlinkBurst(this.body.center.x, this.body.center.y);
      this.snapToGround(targetX);
      this.spawnBlinkBurst(targetX, this.body.center.y);
      this.spawnFloatingText(targetX, this.body.top - 16, '後撤閃現!', '#c084fc', 0.95);
      this.attackCooldown = Math.min(this.attackCooldown, 450);
      return;
    }

    if (absDx < this.config.engageMinDist) {
      this.state = 'retreat';
      this.accelerateX(-targetDir * this.config.moveSpeed * speedMult, 0.014, delta);
    } else if (absDx > this.config.engageMaxDist) {
      this.state = 'approach';
      this.accelerateX(targetDir * this.config.moveSpeed * speedMult, 0.014, delta);
    } else {
      this.state = 'idle';
      this.accelerateX(0, 0.018, delta);
    }

    this.patrolFlipTimer -= delta;
    if (this.patrolFlipTimer <= 0) {
      this.patrolFlipTimer = 1400;
      this.castHealPreferred = !this.castHealPreferred;
    }

    if (this.attackCooldown <= 0 && this.spawnGraceRemaining <= 0 && absDx <= 620) {
      this.startTelegraph();
    }
  }

  private startTelegraph(): void {
    this.state = 'telegraph';
    this.parryOpen = false;
    this.body.setVelocityX(0);

    switch (this.archetype) {
      case 'swarm':
        this.activeAttackMode = 'swarm_lunge';
        this.telegraphDuration = 540;
        this.chargeStartX = this.body.center.x;
        this.chargeEndX = Phaser.Math.Clamp(this.body.center.x + this.facing * 120, 70, 2330);
        break;
      case 'aerial':
        this.activeAttackMode = 'aerial_orb';
        this.telegraphDuration = 680;
        break;
      case 'shield':
        this.activeAttackMode = 'shield_donut';
        this.telegraphDuration = 940;
        break;
      case 'duelist':
        this.activeAttackMode = 'duelist_dash';
        this.telegraphDuration = 840;
        this.chargeStartX = this.body.center.x;
        this.chargeEndX = Phaser.Math.Clamp(this.body.center.x + this.facing * 245, 80, 2320);
        break;
      case 'backline':
        this.activeAttackMode =
          this.castHealPreferred && !this.isBlocked() ? 'backline_heal' : 'backline_snipe';
        this.telegraphDuration = this.activeAttackMode === 'backline_heal' ? 1050 : 880;
        this.aimLockedX = this.body.center.x + this.facing * 360;
        this.aimLockedY = this.groundY - 56;
        break;
      case 'boss': {
        const p2Fast = this.bossPhase === 2 ? 0.82 : 1.0;
        const pattern = this.bossPatternIdx % 3;
        this.bossPatternIdx += 1;
        if (pattern === 0) {
          // Red-flash dash slash combo (each dash parryable!)
          this.bossSlashComboLeft = this.bossPhase === 2 ? 2 : 1;
          this.startBossSlashChain();
          return;
        } else if (pattern === 1) {
          // Aerial sky dive slam with hazard ellipse
          this.activeAttackMode = 'boss_sky_dive';
          this.telegraphDuration = Math.round(980 * p2Fast);
          this.aimLockedX = Phaser.Math.Clamp(this.body.center.x + this.facing * 120, 140, 2260);
        } else {
          // Triple jade-crimson sword wave volley
          this.activeAttackMode = 'boss_sword_wave';
          this.telegraphDuration = Math.round(780 * p2Fast);
        }
        break;
      }
    }

    this.stateTimer = this.telegraphDuration;
  }

  private startBossSlashChain(): void {
    this.state = 'telegraph';
    this.parryOpen = false;
    this.body.setVelocityX(0);
    this.activeAttackMode = 'boss_slash';
    const p2Fast = this.bossPhase === 2 ? 0.84 : 1.0;
    this.telegraphDuration = Math.round(740 * p2Fast);
    this.chargeStartX = this.body.center.x;
    this.chargeEndX = Phaser.Math.Clamp(this.body.center.x + this.facing * 320, 110, 2290);
    this.stateTimer = this.telegraphDuration;
  }

  private startBossP2Nova(): void {
    this.state = 'telegraph';
    this.parryOpen = false;
    this.body.setAllowGravity(true);
    this.body.setVelocity(0, 0);
    this.activeAttackMode = 'boss_p2_nova';
    this.telegraphDuration = 1050;
    this.stateTimer = this.telegraphDuration;
  }

  private drawWeaponGlint(x: number, y: number, color: number, size: number, alpha: number): void {
    const fg = this.fgGlintGfx;
    fg.fillStyle(color, alpha * 0.9);
    fg.fillCircle(x, y, Math.max(2.5, size * 0.28));
    fg.lineStyle(2.2, color, alpha);
    fg.strokeLineShape(new Phaser.Geom.Line(x - size, y, x + size, y));
    fg.strokeLineShape(new Phaser.Geom.Line(x, y - size, x, y + size));
    fg.fillStyle(0xffffff, alpha);
    fg.fillCircle(x, y, Math.max(1.8, size * 0.16));
  }

  private drawTelegraph(progress: number): void {
    const g = this.telegraphGfx;
    const fg = this.fgGlintGfx;
    g.clear();
    fg.clear();
    const isFinalFlash = this.stateTimer <= 115;

    if (
      this.activeAttackMode === 'duelist_dash' ||
      this.activeAttackMode === 'swarm_lunge' ||
      this.activeAttackMode === 'boss_slash'
    ) {
      const minX = Math.min(this.chargeStartX, this.chargeEndX);
      const maxX = Math.max(this.chargeStartX, this.chargeEndX);
      const span = Math.max(40, maxX - minX);
      const laneH =
        this.activeAttackMode === 'boss_slash'
          ? 22
          : this.archetype === 'duelist'
          ? 16
          : 12;
      const laneTop = this.groundY - laneH - 2;
      const laneMidY = laneTop + laneH * 0.5;

      // Ground-plane translucent crimson lane (never covers enemy upper body!)
      g.fillStyle(isFinalFlash ? 0xf43f5e : 0xdc2626, isFinalFlash ? 0.26 : 0.11 + progress * 0.1);
      g.fillRoundedRect(minX, laneTop, span, laneH, 4);

      const dir: 1 | -1 = this.chargeEndX >= this.chargeStartX ? 1 : -1;
      const fillW = span * progress;
      const fillX = dir > 0 ? this.chargeStartX : this.chargeStartX - fillW;
      g.fillStyle(0xf43f5e, isFinalFlash ? 0.28 : 0.14);
      g.fillRect(fillX, laneTop + 1, fillW, laneH - 2);

      // Crisp crimson floor rails + white inner hairline
      g.lineStyle(2.5, isFinalFlash ? 0xffffff : 0xf43f5e, 0.92);
      g.strokeRoundedRect(minX, laneTop, span, laneH, 4);
      g.lineStyle(1, 0xffffff, 0.55);
      g.strokeLineShape(new Phaser.Geom.Line(minX + 3, laneTop + 2, maxX - 3, laneTop + 2));

      // Scrolling ground-plane >>> direction chevrons
      const scroll = ((this.animClock * 0.24) % 36) * dir;
      g.lineStyle(2.2, this.parryOpen ? 0xfde047 : 0xfecdd3, 0.92);
      for (let d = 18; d < span - 14; d += 36) {
        const cx = Phaser.Math.Clamp(this.chargeStartX + d * dir + scroll, minX + 10, maxX - 10);
        g.strokeLineShape(new Phaser.Geom.Line(cx - 8 * dir, laneMidY - 4, cx + 5 * dir, laneMidY));
        g.strokeLineShape(new Phaser.Geom.Line(cx + 5 * dir, laneMidY, cx - 8 * dir, laneMidY + 4));
      }

      // Small weapon-tip spark glint on foreground (highlights Parry window without hiding sprite)
      const tipX = this.body.center.x + this.facing * (this.config.width * 0.42);
      const tipY = this.body.center.y - this.config.height * 0.16;
      const glintColor = this.parryOpen ? 0xfde047 : isFinalFlash ? 0xffffff : 0xf43f5e;
      const glintSize = this.parryOpen ? 16 + Math.sin(this.animClock * 0.04) * 4 : 8 + progress * 5;
      this.drawWeaponGlint(tipX, tipY, glintColor, glintSize, this.parryOpen ? 0.96 : 0.78);
      return;
    }

    if (
      this.activeAttackMode === 'shield_donut' ||
      this.activeAttackMode === 'boss_sky_dive' ||
      this.activeAttackMode === 'boss_p2_nova'
    ) {
      const ASPECT = 0.34;
      const cx = this.activeAttackMode === 'boss_sky_dive' ? this.aimLockedX : this.body.center.x;
      const cy = this.groundY - 4;
      const innerR =
        this.activeAttackMode === 'boss_p2_nova'
          ? 78
          : this.activeAttackMode === 'boss_sky_dive'
          ? 0
          : 56;
      const outerR =
        this.activeAttackMode === 'boss_p2_nova'
          ? 340
          : this.activeAttackMode === 'boss_sky_dive'
          ? 195
          : 175;

      // Ground-projected translucent crimson danger ellipse
      g.fillStyle(
        isFinalFlash ? 0xf43f5e : 0xdc2626,
        isFinalFlash ? 0.24 : 0.09 + progress * 0.12
      );
      g.fillEllipse(cx, cy, outerR * 2, outerR * 2 * ASPECT);

      if (innerR > 0) {
        g.fillStyle(0x38bdf8, 0.15);
        g.fillEllipse(cx, cy, innerR * 2, innerR * 2 * ASPECT);
        g.lineStyle(2.5, 0xbae6fd, 0.92);
        g.strokeEllipse(cx, cy, innerR * 2, innerR * 2 * ASPECT);
      }

      // Outer crimson ring + white hairline + sweeping timing ellipse
      g.lineStyle(3, isFinalFlash ? 0xffffff : 0xf43f5e, 0.95);
      g.strokeEllipse(cx, cy, outerR * 2, outerR * 2 * ASPECT);
      g.lineStyle(1.2, 0xffffff, 0.75);
      g.strokeEllipse(cx, cy, (outerR - 4) * 2, (outerR - 4) * 2 * ASPECT);

      const sweepR = innerR + (outerR - innerR) * progress;
      g.lineStyle(2.5, 0xffffff, 0.88);
      g.strokeEllipse(cx, cy, sweepR * 2, sweepR * 2 * ASPECT);

      if (this.activeAttackMode === 'boss_sky_dive') {
        const dropRingR = Math.max(18, 84 * (1 - progress));
        g.lineStyle(2, 0xfde047, 0.85);
        g.strokeEllipse(cx, cy, dropRingR * 2, dropRingR * 2 * ASPECT);
      }
      return;
    }

    if (this.activeAttackMode === 'aerial_orb' || this.activeAttackMode === 'boss_sword_wave') {
      const cx = this.body.center.x + this.facing * (this.activeAttackMode === 'boss_sword_wave' ? 42 : 22);
      const cy = this.body.center.y - 6;
      const mult = this.activeAttackMode === 'boss_sword_wave' ? 1.5 : 0.9;
      const r = (10 + progress * 14) * mult;
      fg.lineStyle(2.5, isFinalFlash ? 0xffffff : 0xf43f5e, 0.9);
      fg.strokeCircle(cx, cy, r);
      this.drawWeaponGlint(
        cx,
        cy,
        this.activeAttackMode === 'boss_sword_wave' ? 0x5eead4 : 0xf43f5e,
        9 + progress * 5,
        0.9
      );

      if (this.activeAttackMode === 'boss_sword_wave') {
        g.lineStyle(2, 0x5eead4, 0.55);
        g.strokeEllipse(this.body.center.x, this.groundY - 4, 150 * (0.7 + 0.3 * progress), 42);
      }
      return;
    }

    if (this.activeAttackMode === 'backline_snipe') {
      const sx = this.body.center.x + this.facing * 28;
      const sy = this.body.center.y - 12;
      fg.lineStyle(isFinalFlash ? 4 : 2, isFinalFlash ? 0xffffff : 0xf43f5e, 0.72);
      fg.strokeLineShape(new Phaser.Geom.Line(sx, sy, this.aimLockedX, this.aimLockedY));
      fg.lineStyle(1, 0xffffff, 0.85);
      fg.strokeLineShape(new Phaser.Geom.Line(sx, sy, this.aimLockedX, this.aimLockedY));
      fg.lineStyle(2, 0xf43f5e, 0.9);
      fg.strokeCircle(this.aimLockedX, this.aimLockedY, Math.max(8, 24 * (1 - progress)));
      this.drawWeaponGlint(sx, sy, 0xc084fc, 8 + progress * 5, 0.88);
      return;
    }

    if (this.activeAttackMode === 'backline_heal') {
      const cx = this.body.center.x;
      const cy = this.groundY - 4;
      const spin = this.animClock * 0.004;
      g.fillStyle(0x4ade80, 0.08);
      g.fillEllipse(cx, cy, 92, 30);
      g.lineStyle(2.5, 0x38bdf8, 0.88);
      g.strokeEllipse(cx, cy, 88 + Math.sin(spin) * 10, 28);
      g.lineStyle(1.8, 0x4ade80, 0.9);
      g.strokeEllipse(cx, cy, 56, 20 + Math.cos(spin) * 6);
    }
  }

  private drawAttackFlash(progress: number): void {
    const g = this.telegraphGfx;
    g.clear();
    const fade = Math.max(0, 1 - progress);
    if (fade <= 0.05) return;

    if (
      this.activeAttackMode === 'duelist_dash' ||
      this.activeAttackMode === 'swarm_lunge' ||
      this.activeAttackMode === 'boss_slash'
    ) {
      const minX = Math.min(this.chargeStartX, this.chargeEndX);
      const maxX = Math.max(this.chargeStartX, this.chargeEndX);
      const laneTop = this.groundY - 12;
      g.fillStyle(0xf43f5e, 0.16 * fade);
      g.fillRoundedRect(minX, laneTop, Math.max(30, maxX - minX), 10, 3);
      g.lineStyle(2.5, 0xffffff, 0.72 * fade);
      g.strokeLineShape(new Phaser.Geom.Line(minX, this.groundY - 7, maxX, this.groundY - 7));
    } else if (
      this.activeAttackMode === 'shield_donut' ||
      this.activeAttackMode === 'boss_sky_dive' ||
      this.activeAttackMode === 'boss_p2_nova'
    ) {
      const ASPECT = 0.34;
      const r =
        this.activeAttackMode === 'boss_p2_nova'
          ? 340
          : this.activeAttackMode === 'boss_sky_dive'
          ? 195
          : 175;
      const expand = r * (0.88 + 0.16 * progress);
      g.lineStyle(4, 0xf43f5e, 0.82 * fade);
      g.strokeEllipse(this.body.center.x, this.groundY - 4, expand * 2, expand * 2 * ASPECT);
      g.lineStyle(1.8, 0xffffff, 0.75 * fade);
      g.strokeEllipse(
        this.body.center.x,
        this.groundY - 4,
        (expand - 12) * 2,
        (expand - 12) * 2 * ASPECT
      );
    }
  }

  private executeAttack(playerX: number, playerY: number): void {
    this.state = 'attack';
    this.telegraphGfx.clear();
    this.fgGlintGfx.clear();
    this.strikeDispatched = false;
    this.afterimageCount = 0;

    switch (this.activeAttackMode) {
      case 'swarm_lunge': {
        this.attackDuration = 125;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = 1450;
        this.chargeStartX = this.body.center.x;
        this.triggerSquash(0.11);
        break;
      }

      case 'duelist_dash': {
        this.attackDuration = 130;
        this.stateTimer = this.attackDuration;
        this.parryOpen = false;
        this.attackCooldown = 2150;
        this.chargeStartX = this.body.center.x;
        this.triggerSquash(0.13);
        break;
      }

      case 'boss_slash': {
        this.attackDuration = this.bossPhase === 2 ? 115 : 130;
        this.stateTimer = this.attackDuration;
        this.parryOpen = false;
        this.attackCooldown = this.bossPhase === 2 ? 1550 : 2050;
        this.chargeStartX = this.body.center.x;
        this.triggerSquash(0.14);
        break;
      }

      case 'boss_sky_dive': {
        this.attackDuration = 95;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = this.bossPhase === 2 ? 1700 : 2200;
        this.chargeStartX = this.body.center.x;
        this.chargeEndX = Phaser.Math.Clamp(this.aimLockedX, 120, 2280);
        this.bossDiveStartY = Math.min(
          this.body.center.y,
          this.groundY - this.config.height * 0.5 - 40
        );
        this.body.setVelocity(0, 0);
        this.body.setAllowGravity(false);
        this.triggerSquash(0.16);
        break;
      }

      case 'boss_p2_nova': {
        this.attackDuration = 300;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = 1400;
        this.strikeDispatched = true;
        this.triggerSquash(-0.14);
        this.scene.cameras.main.shake(280, 0.013);
        this.callbacks.onSlashVfx?.(
          this.body.center.x,
          this.groundY - 46,
          this.facing,
          170,
          0xf43f5e,
          0
        );
        this.callbacks.onStrikePlayer({
          sourceX: this.body.center.x,
          sourceY: this.body.center.y,
          hitX: this.body.center.x,
          hitY: this.groundY - 28,
          hitRadius: 340,
          innerSafeRadius: 78,
          hitHalfHeight: 118,
          damage: Math.round(this.config.damage * 1.2),
          knockbackX: (playerX >= this.body.center.x ? 1 : -1) * 340,
          knockbackY: -230,
        });
        break;
      }

      case 'boss_sword_wave': {
        this.attackDuration = 220;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = this.bossPhase === 2 ? 1600 : 2100;
        this.strikeDispatched = true;
        this.visualOffsetX = -this.facing * 10;
        this.triggerSquash(-0.08);
        const count = this.bossPhase === 2 ? 3 : 2;
        const dir = this.facing;
        this.callbacks.onSlashVfx?.(
          this.body.center.x + dir * 42,
          this.groundY - 64,
          dir,
          120,
          0x5eead4,
          -14
        );
        for (let i = 0; i < count; i++) {
          const speed = 520 + i * 95;
          this.callbacks.onSpawnProjectile({
            kind: 'orb',
            x: this.body.center.x + dir * (48 + i * 26),
            y: this.groundY - 58 - i * 26,
            vx: dir * speed,
            vy: 0,
            radius: 17,
            damage: Math.round(this.config.damage * 0.85),
            knockbackX: dir * 210,
            knockbackY: -120,
            color: i % 2 === 0 ? 0xf43f5e : 0x5eead4,
            lifeMs: 2400,
          });
        }
        break;
      }

      case 'shield_donut': {
        this.attackDuration = 220;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = 2400;
        this.triggerSquash(0.12);
        break;
      }

      case 'aerial_orb': {
        this.attackDuration = 180;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = 2100;
        this.strikeDispatched = true;
        this.visualOffsetX = -this.facing * 7;
        this.triggerSquash(0.07);
        const dx = playerX - this.body.center.x;
        const dy = playerY - this.body.center.y;
        const len = Math.hypot(dx, dy) || 1;
        const speed = 380;
        this.callbacks.onSpawnProjectile({
          kind: 'orb',
          x: this.body.center.x + this.facing * 24,
          y: this.body.center.y + 8,
          vx: (dx / len) * speed,
          vy: (dy / len) * speed,
          radius: 13,
          damage: this.config.damage,
          knockbackX: Math.sign(dx || 1) * this.config.knockbackX,
          knockbackY: this.config.knockbackY,
          color: 0xf43f5e,
          lifeMs: 2600,
        });
        break;
      }

      case 'backline_snipe': {
        this.attackDuration = 200;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = 2300;
        this.strikeDispatched = true;
        this.visualOffsetX = -this.facing * 10;
        this.triggerSquash(-0.07);
        const sx = this.body.center.x + this.facing * 32;
        const sy = this.body.center.y - 14;
        const dx = this.aimLockedX - sx;
        const dy = this.aimLockedY - sy;
        const len = Math.hypot(dx, dy) || 1;
        const speed = 780;
        this.callbacks.onSpawnProjectile({
          kind: 'sniper',
          x: sx,
          y: sy,
          vx: (dx / len) * speed,
          vy: (dy / len) * speed,
          radius: 10,
          damage: this.config.damage,
          knockbackX: Math.sign(dx || 1) * this.config.knockbackX,
          knockbackY: this.config.knockbackY,
          color: 0xc084fc,
          lifeMs: 2000,
        });
        break;
      }

      case 'backline_heal': {
        this.attackDuration = 220;
        this.stateTimer = this.attackDuration;
        this.attackCooldown = 2800;
        this.strikeDispatched = true;
        this.triggerSquash(0.08);
        this.callbacks.onRequestAllyHeal(this.body.center.x, this.body.center.y - 20, 95, 35);
        break;
      }
    }
  }

  private dispatchDashStrike(): void {
    this.strikeDispatched = true;
    const midX = (this.chargeStartX + this.chargeEndX) * 0.5;
    if (this.activeAttackMode === 'swarm_lunge') {
      this.triggerSquash(-0.08);
      this.callbacks.onSlashVfx?.(
        midX + this.facing * 12,
        this.groundY - 40,
        this.facing,
        74,
        this.config.accentColor,
        14
      );
      this.callbacks.onStrikePlayer({
        sourceX: this.body.center.x,
        sourceY: this.body.center.y,
        hitX: midX,
        hitY: this.groundY - 48,
        hitMinX: Math.min(this.chargeStartX, this.chargeEndX) - 24,
        hitMaxX: Math.max(this.chargeStartX, this.chargeEndX) + 24,
        hitRadius: 80,
        hitHalfHeight: 68,
        damage: this.config.damage,
        knockbackX: this.facing * this.config.knockbackX,
        knockbackY: this.config.knockbackY,
      });
    } else if (this.activeAttackMode === 'duelist_dash') {
      this.triggerSquash(-0.09);
      this.callbacks.onSlashVfx?.(
        midX + this.facing * 24,
        this.groundY - 52,
        this.facing,
        106,
        0xf43f5e,
        -10
      );
      this.callbacks.onStrikePlayer({
        sourceX: this.body.center.x,
        sourceY: this.body.center.y,
        hitX: midX,
        hitY: this.groundY - 56,
        hitMinX: Math.min(this.chargeStartX, this.chargeEndX) - 28,
        hitMaxX: Math.max(this.chargeStartX, this.chargeEndX) + 28,
        hitRadius: 120,
        hitHalfHeight: 74,
        damage: this.config.damage,
        knockbackX: this.facing * this.config.knockbackX,
        knockbackY: this.config.knockbackY,
      });
    } else if (this.activeAttackMode === 'boss_slash') {
      this.triggerSquash(-0.1);
      this.scene.cameras.main.shake(120, 0.006);
      this.callbacks.onSlashVfx?.(
        midX + this.facing * 32,
        this.groundY - 64,
        this.facing,
        146,
        0xf43f5e,
        this.bossPhase === 2 ? -14 : 8
      );
      this.callbacks.onStrikePlayer({
        sourceX: this.body.center.x,
        sourceY: this.body.center.y,
        hitX: midX,
        hitY: this.groundY - 64,
        hitMinX: Math.min(this.chargeStartX, this.chargeEndX) - 34,
        hitMaxX: Math.max(this.chargeStartX, this.chargeEndX) + 34,
        hitRadius: 145,
        hitHalfHeight: 92,
        damage: this.config.damage,
        knockbackX: this.facing * this.config.knockbackX,
        knockbackY: this.config.knockbackY,
      });
    }
  }

  private dispatchSkyDiveImpact(playerX: number): void {
    this.strikeDispatched = true;
    this.snapToGround(this.chargeEndX);
    this.triggerSquash(-0.15);
    this.scene.cameras.main.shake(220, 0.011);
    this.callbacks.onSlashVfx?.(
      this.body.center.x,
      this.groundY - 38,
      this.facing,
      180,
      0xf43f5e,
      0
    );
    this.callbacks.onStrikePlayer({
      sourceX: this.body.center.x,
      sourceY: this.body.center.y,
      hitX: this.body.center.x,
      hitY: this.groundY - 28,
      hitRadius: 195,
      hitHalfHeight: 112,
      damage: Math.round(this.config.damage * 1.15),
      knockbackX: (playerX >= this.body.center.x ? 1 : -1) * (this.config.knockbackX + 40),
      knockbackY: -225,
    });
  }

  private dispatchShieldDonutImpact(playerX: number): void {
    this.strikeDispatched = true;
    this.triggerSquash(-0.14);
    this.scene.cameras.main.shake(90, 0.0045);
    this.callbacks.onSlashVfx?.(
      this.body.center.x,
      this.groundY - 28,
      this.facing,
      140,
      this.config.accentColor,
      0
    );
    this.callbacks.onStrikePlayer({
      sourceX: this.body.center.x,
      sourceY: this.body.center.y,
      hitX: this.body.center.x,
      hitY: this.groundY - 24,
      hitRadius: 175,
      innerSafeRadius: 56,
      hitHalfHeight: 92,
      damage: this.config.damage,
      knockbackX: (playerX >= this.body.center.x ? 1 : -1) * this.config.knockbackX,
      knockbackY: this.config.knockbackY,
    });
  }

  private spawnAttackAfterimage(): void {
    const ghost = this.scene.add
      .sprite(
        this.sprite.x,
        this.sprite.y,
        this.sprite.texture.key,
        this.usesAnimatedSheet ? this.lastAnimFrame : undefined
      )
      .setFlipX(this.sprite.flipX)
      .setScale(this.sprite.scaleX, this.sprite.scaleY)
      .setAngle(this.sprite.angle)
      .setTint(this.config.accentColor)
      .setAlpha(0.42)
      .setDepth(this.sprite.depth - 0.5);

    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 140,
      ease: 'Quad.easeOut',
      onComplete: () => ghost.destroy(),
    });
  }

  private spawnBlinkBurst(x: number, y: number): void {
    const ring = this.scene.add.circle(x, y, 14, 0xc084fc, 0).setStrokeStyle(3, 0xc084fc, 0.95).setDepth(18);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.3,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private syncBars(): void {
    const barW = Math.max(66, Math.min(106, this.config.width + 10));
    const innerW = barW - 2;
    this.hpFill.setDisplaySize(Math.max(0, innerW * (this.hp / this.maxHp)), 6);
    this.toughFill.setDisplaySize(Math.max(0, innerW * (this.toughness / this.maxToughness)), 3);
  }

  private spawnFloatingText(
    x: number,
    y: number,
    content: string,
    color: string,
    scale = 1
  ): void {
    const isNumericCallout = /^[0-9A-Za-z!+,.\s-]+$/.test(content);
    const formatted = /^\d{4,}$/.test(content)
      ? Number(content).toLocaleString('en-US')
      : content;
    const isBreakOrHeavy = scale >= 1.15 || content.includes('BREAK') || content.includes('破');
    const txt = this.scene.add
      .text(x, y, formatted, {
        fontFamily: FONT_DISPLAY,
        fontSize: `${Math.round(22 * scale)}px`,
        color: isBreakOrHeavy ? '#fde68a' : color,
        fontStyle: isNumericCallout ? 'bold italic' : 'bold',
        stroke: '#160d04',
        strokeThickness: isBreakOrHeavy ? 6 : 5,
      })
      .setShadow(0, 3, '#020617', 5, false, true)
      .setOrigin(0.5)
      .setScale(1.36)
      .setDepth(26);

    this.scene.tweens.add({
      targets: txt,
      scale: 1.0,
      duration: 120,
      ease: 'Back.easeOut',
    });

    this.scene.tweens.add({
      targets: txt,
      y: y - 48,
      alpha: 0,
      duration: 640,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.telegraphGfx.destroy();
    this.fgGlintGfx.destroy();
    this.shadowGfx.destroy();
    this.uiContainer.destroy(true);
    this.sprite.destroy();
    this.collider.destroy();
  }
}
