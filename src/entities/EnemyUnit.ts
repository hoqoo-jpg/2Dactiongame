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
    badgeText: '蜂群',
    maxHp: 175,
    maxToughness: 35,
    width: 68,
    height: 62,
    hoverAltitude: 0,
    moveSpeed: 215,
    engageMinDist: 48,
    engageMaxDist: 86,
    damage: 55,
    knockbackX: 165,
    knockbackY: -95,
    frontalBlockRatio: 0,
    isAerial: false,
    accentColor: 0xf43f5e,
  },
  aerial: {
    archetype: 'aerial',
    badgeText: '空裔',
    maxHp: 215,
    maxToughness: 55,
    width: 80,
    height: 76,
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
    badgeText: '重盾',
    maxHp: 460,
    maxToughness: 135,
    width: 88,
    height: 116,
    hoverAltitude: 0,
    moveSpeed: 88,
    engageMinDist: 68,
    engageMaxDist: 128,
    damage: 96,
    knockbackX: 255,
    knockbackY: -165,
    frontalBlockRatio: 0.7,
    isAerial: false,
    accentColor: 0x94a3b8,
  },
  duelist: {
    archetype: 'duelist',
    badgeText: '決鬥',
    maxHp: 430,
    maxToughness: 110,
    width: 84,
    height: 120,
    hoverAltitude: 0,
    moveSpeed: 175,
    engageMinDist: 92,
    engageMaxDist: 230,
    damage: 108,
    knockbackX: 270,
    knockbackY: -175,
    frontalBlockRatio: 0,
    isAerial: false,
    accentColor: 0xdc2626,
  },
  backline: {
    archetype: 'backline',
    badgeText: '後排',
    maxHp: 230,
    maxToughness: 60,
    width: 72,
    height: 104,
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
};

type AttackMode =
  | 'swarm_lunge'
  | 'aerial_orb'
  | 'shield_donut'
  | 'duelist_dash'
  | 'backline_snipe'
  | 'backline_heal';

export class EnemyUnit {
  public readonly scene: Phaser.Scene;
  public readonly archetype: EnemyArchetype;
  public readonly config: EnemyArchetypeConfig;
  public readonly isAerial: boolean;
  public readonly sprite: Phaser.Physics.Arcade.Sprite;
  public readonly body: Phaser.Physics.Arcade.Body;

  public state: EnemyState = 'approach';
  public facing: 1 | -1 = -1;
  public hp: number;
  public maxHp: number;
  public toughness: number;
  public maxToughness: number;

  private readonly groundY: number;
  private readonly hoverAltitude: number;
  private readonly callbacks: EnemyCallbacks;

  private readonly shadowGfx: Phaser.GameObjects.Ellipse;
  private readonly telegraphGfx: Phaser.GameObjects.Graphics;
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
  private patrolSign: 1 | -1 = 1;
  private patrolFlipTimer = 1400;
  private hoverPhase = Math.random() * Math.PI * 2;
  private animClock = 0;

  private activeAttackMode: AttackMode = 'swarm_lunge';
  private telegraphDuration = 700;
  private parryOpen = false;
  private aimLockedX = 0;
  private aimLockedY = 0;
  private chargeStartX = 0;
  private chargeEndX = 0;
  private castHealPreferred = false;
  private aerialKnockdownTimer = 0;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    archetype: EnemyArchetype,
    x: number,
    groundY: number,
    callbacks: EnemyCallbacks,
    hoverAltitudeOverride?: number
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

    const spawnY = this.isAerial
      ? groundY - this.hoverAltitude
      : groundY - this.config.height * 0.5;

    this.shadowGfx = scene.add
      .ellipse(
        x,
        groundY - 2,
        this.config.width * (this.isAerial ? 0.65 : 0.9),
        this.isAerial ? 12 : 16,
        0x020617,
        this.isAerial ? 0.28 : 0.45
      )
      .setDepth(1);

    this.telegraphGfx = scene.add.graphics().setDepth(18);

    this.sprite = scene.physics.add
      .sprite(x, spawnY, `enemy_${archetype}`)
      .setDepth(10);
    this.body = this.sprite.body as Phaser.Physics.Arcade.Body;
    this.body.setSize(this.config.width, this.config.height, true);
    this.body.setCollideWorldBounds(true);

    if (this.isAerial) {
      this.body.setAllowGravity(false);
    } else {
      this.body.setAllowGravity(true);
    }

    const barW = Math.max(66, Math.min(106, this.config.width + 10));
    this.uiContainer = scene.add
      .container(x, spawnY - this.config.height * 0.5 - 32)
      .setDepth(22);

    this.badgeBg = scene.add
      .rectangle(0, -16, 44, 16, 0x090d16, 0.88)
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
      .text(0, -32, '', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#fef08a',
        fontStyle: 'bold',
        stroke: '#090d16',
        strokeThickness: 3,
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

    this.attackCooldown = 650 + Math.random() * 550;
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

  public isAlive(): boolean {
    return this.state !== 'dead' && this.hp > 0 && !this.destroyed;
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
      this.telegraphGfx.clear();
      this.state = 'broken';
      this.stateTimer = isParryCounter ? 2200 : this.isAerial ? 3000 : 2500;
      this.toughness = 0;
      this.aerialKnockdownTimer = 0;
      this.body.setVelocity(knockbackX * 1.2, this.isAerial ? 260 : Math.min(knockbackY, -200));
      if (this.isAerial) {
        this.body.setAllowGravity(true);
      }
      this.spawnFloatingText(
        this.sprite.x,
        this.sprite.y - this.config.height * 0.78,
        isParryCounter ? 'PARRY!' : 'BROKEN!',
        '#fbbf24',
        1.15
      );
    } else {
      // Interrupt rules: Duelist has hyper-armor during telegraph/attack; Shield ignores tiny taps on guard
      const hasHyperArmor =
        (this.archetype === 'duelist' && (this.state === 'telegraph' || this.state === 'attack')) ||
        guarded;

      if (!hasHyperArmor && this.state !== 'broken') {
        this.parryOpen = false;
        this.telegraphGfx.clear();
        this.state = 'hurt';
        this.stateTimer = 260;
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
    this.body.setAllowGravity(true);
    this.body.setVelocity(kbX * 0.9, Math.min(kbY, -160));
    this.uiContainer.setVisible(false);
    this.sprite.setTint(0x64748b);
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

    // Dead drift cleanup
    if (this.state === 'dead') {
      this.shadowGfx.setPosition(this.sprite.x, this.groundY - 2);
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
      const dyHover = targetHoverY - this.sprite.y;
      this.body.setVelocityY(Phaser.Math.Clamp(dyHover * 4.5, -220, 220));
    }

    const dx = playerX - this.sprite.x;
    const absDx = Math.abs(dx);
    const targetDir: 1 | -1 = dx >= 0 ? 1 : -1;

    if (aiFrozen) {
      this.parryOpen = false;
      this.telegraphGfx.clear();
      this.body.setVelocityX(this.body.velocity.x * 0.8);
      if (this.state === 'hurt') {
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) this.state = 'idle';
      } else if (this.state === 'broken') {
        this.stateTimer -= delta;
        this.sprite.setTint(0x94a3b8);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.toughness = this.maxToughness;
          this.state = 'idle';
          if (this.isAerial) this.body.setAllowGravity(false);
          this.syncBars();
        }
      } else {
        this.state = 'idle';
      }
    } else {
      switch (this.state) {
        case 'hurt': {
          this.stateTimer -= delta;
          if (this.stateTimer <= 0) {
            this.state = 'approach';
            this.attackCooldown = Math.max(this.attackCooldown, 240);
          }
          break;
        }

        case 'broken': {
          this.stateTimer -= delta;
          this.sprite.setTint(0x94a3b8);
          if (this.stateTimer <= 0) {
            this.sprite.clearTint();
            this.toughness = this.maxToughness;
            this.state = 'approach';
            this.attackCooldown = 550;
            if (this.isAerial) {
              this.body.setAllowGravity(false);
            }
            this.syncBars();
          }
          break;
        }

        case 'recover': {
          this.body.setVelocityX(this.body.velocity.x * 0.85);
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

          // Duelist opens Parry window on final 340ms of charge windup
          if (this.archetype === 'duelist') {
            const prevParry = this.parryOpen;
            this.parryOpen = this.stateTimer <= 340 && this.stateTimer > 0;
            if (!prevParry && this.parryOpen) {
              this.callbacks.onParryTelegraph?.(this.sprite.x, this.sprite.y - 34);
            }
          } else {
            this.parryOpen = false;
          }

          // Backline sniper tracks aim until last 280ms
          if (this.activeAttackMode === 'backline_snipe' && this.stateTimer > 280) {
            this.aimLockedX = playerX;
            this.aimLockedY = playerY - 12;
          }

          // Shield, Duelist, Swarm hold position during telegraph
          this.body.setVelocityX(0);
          this.drawTelegraph(progress);

          if (this.stateTimer <= 0) {
            this.executeAttack(playerX, playerY);
          }
          break;
        }

        case 'attack': {
          this.stateTimer -= delta;
          if (this.stateTimer <= 0) {
            this.parryOpen = false;
            this.telegraphGfx.clear();
            this.body.setVelocityX(0);
            this.state = 'recover';
            this.stateTimer = this.archetype === 'duelist' ? 520 : 420;
          } else {
            this.drawAttackFlash();
          }
          break;
        }

        case 'idle':
        case 'patrol':
        case 'approach':
        case 'retreat': {
          this.parryOpen = false;
          this.telegraphGfx.clear();

          if (this.archetype === 'backline') {
            this.updateBacklineMovement(delta, dx, absDx, targetDir, speedMult, blocked);
          } else {
            this.updateStandardMovement(delta, absDx, targetDir, speedMult);
          }
          break;
        }
      }
    }

    this.sprite.setFlipX(this.facing < 0);

    // Sync shadow & floating HUD bars
    const altitudeRatio = Phaser.Math.Clamp((this.groundY - this.sprite.y) / 260, 0.2, 1);
    this.shadowGfx.setPosition(this.sprite.x, this.groundY - 2);
    this.shadowGfx.setAlpha(this.isAerial ? 0.32 * altitudeRatio : 0.45);
    this.shadowGfx.setScale(this.isAerial ? 0.85 * altitudeRatio : 1, 1);

    this.uiContainer.setPosition(
      this.sprite.x,
      this.sprite.y - this.config.height * 0.5 - 32
    );

    const statusTags: string[] = [];
    if (aiFrozen) statusTags.push('❄ 停攻');
    if (this.state === 'broken') statusTags.push('破韌!');
    if (this.parryOpen) statusTags.push('✦可彈刀');
    if (this.mindLockStacks > 0) statusTags.push(`心識 ×${this.mindLockStacks}`);
    if (blocked) statusTags.push('🚫 緩速');
    this.statusText.setText(statusTags.join(' '));
  }

  private updateStandardMovement(
    delta: number,
    absDx: number,
    targetDir: 1 | -1,
    speedMult: number
  ): void {
    // Shield only rotates slowly when idle/approaching, giving dash-behind openings
    this.facing = targetDir;

    if (absDx > this.config.engageMaxDist) {
      this.state = 'approach';
      this.body.setVelocityX(targetDir * this.config.moveSpeed * speedMult);
    } else if (absDx < this.config.engageMinDist && this.archetype === 'aerial') {
      this.state = 'retreat';
      this.body.setVelocityX(-targetDir * this.config.moveSpeed * 0.75 * speedMult);
    } else {
      this.patrolFlipTimer -= delta;
      if (this.patrolFlipTimer <= 0) {
        this.patrolFlipTimer = 1100 + Math.random() * 800;
        this.patrolSign = this.patrolSign === 1 ? -1 : 1;
      }
      this.body.setVelocityX(this.patrolSign * this.config.moveSpeed * 0.25 * speedMult);

      if (this.attackCooldown <= 0) {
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
    this.facing = targetDir;

    // Cyber-blink escape when player closes in (blocked suppresses blink!)
    if (absDx < 165 && this.blinkCooldown <= 0 && !blocked) {
      this.blinkCooldown = 3600;
      const escapeDir = dx >= 0 ? -1 : 1;
      const targetX = Phaser.Math.Clamp(this.sprite.x + escapeDir * 250, 90, 2310);
      this.spawnBlinkBurst(this.sprite.x, this.sprite.y);
      this.sprite.setX(targetX);
      this.spawnBlinkBurst(targetX, this.sprite.y);
      this.spawnFloatingText(targetX, this.sprite.y - 54, '後撤閃現!', '#c084fc', 0.95);
      this.attackCooldown = Math.min(this.attackCooldown, 450);
      return;
    }

    if (absDx < this.config.engageMinDist) {
      this.state = 'retreat';
      this.body.setVelocityX(-targetDir * this.config.moveSpeed * speedMult);
    } else if (absDx > this.config.engageMaxDist) {
      this.state = 'approach';
      this.body.setVelocityX(targetDir * this.config.moveSpeed * speedMult);
    } else {
      this.state = 'patrol';
      this.body.setVelocityX(0);
    }

    this.patrolFlipTimer -= delta;
    if (this.patrolFlipTimer <= 0) {
      this.patrolFlipTimer = 1400;
      this.castHealPreferred = !this.castHealPreferred;
    }

    if (this.attackCooldown <= 0 && absDx <= 620) {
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
        this.chargeStartX = this.sprite.x;
        this.chargeEndX = Phaser.Math.Clamp(this.sprite.x + this.facing * 120, 70, 2330);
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
        this.chargeStartX = this.sprite.x;
        this.chargeEndX = Phaser.Math.Clamp(this.sprite.x + this.facing * 245, 80, 2320);
        break;
      case 'backline':
        this.activeAttackMode =
          this.castHealPreferred && !this.isBlocked() ? 'backline_heal' : 'backline_snipe';
        this.telegraphDuration = this.activeAttackMode === 'backline_heal' ? 1050 : 880;
        this.aimLockedX = this.sprite.x + this.facing * 360;
        this.aimLockedY = this.groundY - 56;
        break;
    }

    this.stateTimer = this.telegraphDuration;
  }

  private drawTelegraph(progress: number): void {
    const g = this.telegraphGfx;
    g.clear();
    const isFinalFlash = this.stateTimer <= 120;

    if (this.activeAttackMode === 'duelist_dash' || this.activeAttackMode === 'swarm_lunge') {
      const minX = Math.min(this.chargeStartX, this.chargeEndX);
      const maxX = Math.max(this.chargeStartX, this.chargeEndX);
      const y = this.groundY - 40;
      const halfH = this.archetype === 'duelist' ? 32 : 22;

      if (isFinalFlash) {
        g.fillStyle(0xffffff, 0.72);
        g.fillRect(minX, y - halfH, maxX - minX, halfH * 2);
      } else {
        g.fillStyle(0xdc2626, 0.22);
        g.fillRect(minX, y - halfH, maxX - minX, halfH * 2);
      }

      // Red outer rails + white inner isolation strokes
      g.lineStyle(3, isFinalFlash ? 0xffffff : 0xf43f5e, 0.95);
      g.strokeRect(minX, y - halfH, maxX - minX, halfH * 2);
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.strokeRect(minX + 3, y - halfH + 3, Math.max(4, maxX - minX - 6), halfH * 2 - 6);

      // Scrolling >>> chevron indicators
      const dir = this.chargeEndX >= this.chargeStartX ? 1 : -1;
      const span = Math.max(40, maxX - minX);
      const scroll = ((this.animClock * 0.22) % 36) * dir;
      g.lineStyle(3, this.parryOpen ? 0xfde047 : 0xffffff, 0.95);
      for (let d = 18; d < span - 14; d += 36) {
        const cx = Phaser.Math.Clamp(this.chargeStartX + d * dir + scroll, minX + 10, maxX - 10);
        g.strokeLineShape(new Phaser.Geom.Line(cx - 10 * dir, y - 10, cx + 6 * dir, y));
        g.strokeLineShape(new Phaser.Geom.Line(cx + 6 * dir, y, cx - 10 * dir, y + 10));
      }
      return;
    }

    if (this.activeAttackMode === 'shield_donut') {
      const cx = this.sprite.x;
      const cy = this.groundY - 8;
      const innerR = 56;
      const outerR = 175;
      const pulse = 0.2 + progress * 0.22;

      if (isFinalFlash) {
        g.lineStyle(18, 0xffffff, 0.85);
        g.strokeCircle(cx, cy, (innerR + outerR) * 0.5);
      } else {
        // Outer danger zone & crisp crimson-white boundary
        g.fillStyle(0xdc2626, pulse);
        g.fillCircle(cx, cy, outerR);
        // Carve pale-blue safe inner eye
        g.fillStyle(0x0f172a, 0.65);
        g.fillCircle(cx, cy, innerR);
        g.fillStyle(0xbae6fd, 0.2);
        g.fillCircle(cx, cy, innerR);

        g.lineStyle(3.5, 0xf43f5e, 0.96);
        g.strokeCircle(cx, cy, outerR);
        g.lineStyle(1.5, 0xffffff, 0.92);
        g.strokeCircle(cx, cy, outerR - 4);

        // Dashed safe core boundary
        g.lineStyle(2.5, 0xbae6fd, 0.95);
        g.strokeCircle(cx, cy, innerR);
        // Progress sweep ring
        g.lineStyle(3, 0xffffff, 0.9);
        g.beginPath();
        g.arc(
          cx,
          cy,
          innerR + (outerR - innerR) * progress,
          0,
          Math.PI * 2,
          false
        );
        g.strokePath();
      }
      return;
    }

    if (this.activeAttackMode === 'aerial_orb') {
      const cx = this.sprite.x;
      const cy = this.sprite.y;
      const r = 16 + progress * 22;
      g.lineStyle(3, isFinalFlash ? 0xffffff : 0xf43f5e, 0.95);
      g.strokeEllipse(cx, cy + 8, r * 2.2, r * 0.85);
      g.lineStyle(2, 0x38bdf8, 0.9);
      g.strokeEllipse(cx, cy + 8, r * 1.4, r * 1.5);
      return;
    }

    if (this.activeAttackMode === 'backline_snipe') {
      const sx = this.sprite.x + this.facing * 32;
      const sy = this.sprite.y - 14;
      g.lineStyle(isFinalFlash ? 6 : 3, isFinalFlash ? 0xffffff : 0xf43f5e, 0.95);
      g.strokeLineShape(new Phaser.Geom.Line(sx, sy, this.aimLockedX, this.aimLockedY));
      g.lineStyle(1.5, 0xffffff, 0.92);
      g.strokeLineShape(new Phaser.Geom.Line(sx, sy, this.aimLockedX, this.aimLockedY));
      g.strokeCircle(this.aimLockedX, this.aimLockedY, Math.max(8, 26 * (1 - progress)));
      return;
    }

    if (this.activeAttackMode === 'backline_heal') {
      const cx = this.sprite.x;
      const cy = this.groundY - 6;
      const spin = this.animClock * 0.004;
      g.lineStyle(3, 0x38bdf8, 0.9);
      g.strokeEllipse(cx, cy, 86 + Math.sin(spin) * 14, 24);
      g.lineStyle(2, 0x4ade80, 0.95);
      g.strokeEllipse(cx, cy, 52, 28 + Math.cos(spin) * 8);
    }
  }

  private drawAttackFlash(): void {
    const g = this.telegraphGfx;
    g.clear();
    if (this.activeAttackMode === 'duelist_dash' || this.activeAttackMode === 'swarm_lunge') {
      const minX = Math.min(this.chargeStartX, this.chargeEndX);
      const maxX = Math.max(this.chargeStartX, this.chargeEndX);
      const y = this.groundY - 40;
      g.fillStyle(0xf43f5e, 0.25);
      g.fillRect(minX, y - 16, maxX - minX, 32);
      g.lineStyle(3, 0xffffff, 0.9);
      g.strokeLineShape(new Phaser.Geom.Line(minX, y, maxX, y));
    } else if (this.activeAttackMode === 'shield_donut') {
      g.lineStyle(5, 0xf43f5e, 0.95);
      g.strokeCircle(this.sprite.x, this.groundY - 8, 175);
      g.lineStyle(2, 0xffffff, 0.9);
      g.strokeCircle(this.sprite.x, this.groundY - 8, 166);
    }
  }

  private executeAttack(playerX: number, playerY: number): void {
    this.state = 'attack';
    this.telegraphGfx.clear();

    switch (this.activeAttackMode) {
      case 'swarm_lunge': {
        this.stateTimer = 180;
        this.attackCooldown = 1450;
        this.sprite.setX(Phaser.Math.Clamp(this.chargeEndX, 70, 2330));
        this.callbacks.onStrikePlayer({
          sourceX: this.sprite.x,
          sourceY: this.sprite.y,
          hitX: (this.chargeStartX + this.chargeEndX) * 0.5,
          hitY: this.groundY - 48,
          hitMinX: Math.min(this.chargeStartX, this.chargeEndX) - 24,
          hitMaxX: Math.max(this.chargeStartX, this.chargeEndX) + 24,
          hitRadius: 80,
          hitHalfHeight: 68,
          damage: this.config.damage,
          knockbackX: this.facing * this.config.knockbackX,
          knockbackY: this.config.knockbackY,
        });
        break;
      }

      case 'duelist_dash': {
        this.stateTimer = 210;
        this.parryOpen = false;
        this.attackCooldown = 2150;
        this.sprite.setX(Phaser.Math.Clamp(this.chargeEndX, 80, 2320));
        this.callbacks.onStrikePlayer({
          sourceX: this.sprite.x,
          sourceY: this.sprite.y,
          hitX: (this.chargeStartX + this.chargeEndX) * 0.5,
          hitY: this.groundY - 56,
          hitMinX: Math.min(this.chargeStartX, this.chargeEndX) - 28,
          hitMaxX: Math.max(this.chargeStartX, this.chargeEndX) + 28,
          hitRadius: 120,
          hitHalfHeight: 74,
          damage: this.config.damage,
          knockbackX: this.facing * this.config.knockbackX,
          knockbackY: this.config.knockbackY,
        });
        break;
      }

      case 'shield_donut': {
        this.stateTimer = 220;
        this.attackCooldown = 2400;
        this.callbacks.onStrikePlayer({
          sourceX: this.sprite.x,
          sourceY: this.sprite.y,
          hitX: this.sprite.x,
          hitY: this.groundY - 24,
          hitRadius: 175,
          innerSafeRadius: 56,
          hitHalfHeight: 92,
          damage: this.config.damage,
          knockbackX: (playerX >= this.sprite.x ? 1 : -1) * this.config.knockbackX,
          knockbackY: this.config.knockbackY,
        });
        break;
      }

      case 'aerial_orb': {
        this.stateTimer = 180;
        this.attackCooldown = 2100;
        const dx = playerX - this.sprite.x;
        const dy = playerY - this.sprite.y;
        const len = Math.hypot(dx, dy) || 1;
        const speed = 380;
        this.callbacks.onSpawnProjectile({
          kind: 'orb',
          x: this.sprite.x + this.facing * 24,
          y: this.sprite.y + 8,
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
        this.stateTimer = 200;
        this.attackCooldown = 2300;
        const sx = this.sprite.x + this.facing * 32;
        const sy = this.sprite.y - 14;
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
        this.stateTimer = 220;
        this.attackCooldown = 2800;
        this.callbacks.onRequestAllyHeal(this.sprite.x, this.sprite.y - 20, 95, 35);
        break;
      }
    }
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
    const txt = this.scene.add
      .text(x, y, content, {
        fontFamily: FONT_DISPLAY,
        fontSize: `${Math.round(20 * scale)}px`,
        color,
        fontStyle: isNumericCallout ? 'bold italic' : 'bold',
        stroke: '#090d16',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(26);

    this.scene.tweens.add({
      targets: txt,
      y: y - 42,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.telegraphGfx.destroy();
    this.shadowGfx.destroy();
    this.uiContainer.destroy(true);
    this.sprite.destroy();
  }
}
