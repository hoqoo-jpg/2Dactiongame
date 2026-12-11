import Phaser from 'phaser';
import { InputManager, ActionName } from '../input/InputManager';
import { TestDummyEnemy } from '../entities/TestDummyEnemy';
import { SoundManager } from '../core/SoundManager';
import charactersData from '../data/characters.json';

export type CharacterId = 'qingxiao' | 'huohua';

export interface HudSnapshot {
  activeCharId: CharacterId;
  activeName: string;
  standbyCharId: CharacterId;
  standbyName: string;
  standbyHp: number;
  standbyMaxHp: number;
  switchRemainMs: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  s1RemainMs: number;
  s1TotalMs: number;
  s2RemainMs: number;
  s2TotalMs: number;
  spiritRemainMs: number;
  qinHeart: number;
  swordSoul: number;
  heartSwordIntent: number;
  tianQingBuff: boolean;
  punchline: number;
  sparkPoint: number;
  livestreamActive: boolean;
  trapStacks: number;
  certifiedBanger: boolean;
  outroBuffText: string;
  outroBuffRemainMs: number;
  hudLabels: {
    attackLabel: string;
    dashLabel: string;
    jumpLabel: string;
    skill1Label: string;
    skill2Label: string;
    skill2ActiveLabel: string;
    ultLabel: string;
  };
  combo: number;
}

type HeroAnimKey =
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
  | 'hurt';

interface PartyMemberState {
  hp: number;
  maxHp: number;
  energy: number;
  s1ReadyAt: number;
  s2ReadyAt: number;
}

interface SpiritProjectile {
  gfx: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  homing: boolean;
  damage: number;
  toughnessDamage: number;
  hitstopMs: number;
  lifeMs: number;
  hasHit: boolean;
}

export class BattleScene extends Phaser.Scene {
  private readonly PARTY_ORDER: CharacterId[] = ['qingxiao', 'huohua'];
  private activeCharId: CharacterId = 'qingxiao';
  private readonly GROUND_Y = 600;
  private readonly BASE_SCALE = 0.65;
  private readonly FEET_ORIGIN_Y = 232 / 256;

  private inputManager!: InputManager;
  private soundMgr = new SoundManager();

  private playerCollider!: Phaser.GameObjects.Rectangle;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private surfSword!: Phaser.GameObjects.Image;

  private enemy!: TestDummyEnemy;
  private ground!: Phaser.Physics.Arcade.StaticGroup;

  private party: Record<CharacterId, PartyMemberState> = {
    qingxiao: { hp: 1000, maxHp: 1000, energy: 45, s1ReadyAt: 0, s2ReadyAt: 0 },
    huohua: { hp: 960, maxHp: 960, energy: 45, s1ReadyAt: 0, s2ReadyAt: 0 },
  };
  private switchReadyAt = 0;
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

  // Qingxiao dual resource gauges: 琴心 + 劍韻 + 仙身期間 心劍意
  private qinHeart = 0;
  private swordSoul = 0;
  private heartSwordIntent = 0;

  // Huohua dual resource gauges: 笑點 (0..20) + 爆點 (0..4) + 無限時直播蓄力 + 互動疊層 (0..20) + 天賦好活當賞
  private punchline = 0;
  private sparkPoint = 0;
  private livestreamActive = false;
  private nextAutoTrapAt = 0;
  private trapStacks = 0;
  private certifiedBanger = false;
  private trapAnimToggle = false;

  private facing: 1 | -1 = 1;
  private jumpCount = 0;
  private wasOnFloor = true;
  private isDashing = false;
  private isAttacking = false;
  private isHurt = false;
  private isInvulnerable = false;
  private attackComboStep = 0;
  private airComboStep = 0;
  private attackComboWindowUntil = 0;
  private lowGravityUntil = 0;
  private ultHoverUntil = 0;

  private s1ReadyAt = 0;
  private s2ReadyAt = 0;
  private dashReadyAt = 0;

  // 曇體仙身 (8s duration) + 天清 Buff（大招後下一次重擊／弦劍／天鈞蕩煞 +100% 傷害）
  private spiritActiveUntil = 0;
  private spiritOrb: Phaser.GameObjects.Container | null = null;
  private spiritRingBack: Phaser.GameObjects.Image | null = null;
  private spiritBlades: Phaser.GameObjects.Image[] = [];
  private spiritBobPhase = 0;
  private immortalAuraSprite!: Phaser.GameObjects.Sprite;
  private immortalFxActive = false;
  private immortalMoteTimer = 0;
  private tianQingBuff = false;

  private projectiles: SpiritProjectile[] = [];
  private hitstopUntil = 0;
  private bulletTimeUntil = 0;
  private ghostTimer = 0;

  constructor() {
    super('BattleScene');
  }

  private get charCfg() {
    return charactersData[this.activeCharId];
  }

  private get s1CooldownMs(): number {
    return this.charCfg.skills.skill1CdMs;
  }

  private get s2CooldownMs(): number {
    return this.charCfg.skills.skill2CdMs;
  }

  private get dashCooldownMs(): number {
    return this.charCfg.skills.dashCdMs;
  }

  preload(): void {
    for (const id of this.PARTY_ORDER) {
      const a = charactersData[id].assets;
      this.load.aseprite(`hero_${id}`, a.atlasImage, a.atlasJson);
      this.load.json(`ase_${id}`, a.atlasJson);
      this.load.spritesheet(`vfx_${id}_slash`, a.vfxSlash, {
        frameWidth: 256,
        frameHeight: 256,
      });
      this.load.image(`vfx_${id}_sword`, a.vfxSword);
      this.load.image(`vfx_${id}_giant_sword`, a.vfxGiantSword);
      this.load.image(`vfx_${id}_rune_ring`, a.vfxRuneRing);
      this.load.image(`cutin_${id}_ult`, a.cutin);
    }
    this.load.spritesheet('vfx_huohua_firework_blast', 'assets/vfx/huohua_firework_blast.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
  }

  create(): void {
    this.input.addPointer(2);
    this.physics.world.setBounds(0, 0, 2400, this.GROUND_Y + 200);

    this.input.on('pointerdown', () => this.soundMgr.unlock());
    this.input.keyboard?.on('keydown', () => this.soundMgr.unlock());

    this.createParallaxBackground();
    this.createGround();

    for (const id of this.PARTY_ORDER) {
      this.registerCharacterAnims(id);
      const slashAnimKey = `vfx_${id}_slash_anim`;
      if (!this.anims.exists(slashAnimKey)) {
        this.anims.create({
          key: slashAnimKey,
          frames: this.anims.generateFrameNumbers(`vfx_${id}_slash`, { start: 0, end: 3 }),
          frameRate: 22,
          repeat: 0,
        });
      }
    }
    if (!this.anims.exists('vfx_huohua_firework_blast_anim')) {
      this.anims.create({
        key: 'vfx_huohua_firework_blast_anim',
        frames: this.anims.generateFrameNumbers('vfx_huohua_firework_blast', { start: 0, end: 3 }),
        frameRate: 22,
        repeat: 0,
      });
    }

    // Fixed-size invisible physics collider (56x116)
    this.playerCollider = this.add
      .rectangle(420, this.GROUND_Y - 58, 56, 116, 0x00ff00, 0)
      .setDepth(9);
    this.physics.add.existing(this.playerCollider, false);
    this.playerBody = this.playerCollider.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setCollideWorldBounds(true);

    // Visual sprite anchored at exact feet line
    this.playerSprite = this.add
      .sprite(420, this.GROUND_Y, `hero_${this.activeCharId}`)
      .setOrigin(0.5, this.FEET_ORIGIN_Y)
      .setScale(this.BASE_SCALE)
      .setDepth(10);

    // Additive luminous overlay for 白髮曇體仙身 / 直播熱度 mode (works on WebGL & Canvas)
    this.immortalAuraSprite = this.add
      .sprite(420, this.GROUND_Y, `hero_${this.activeCharId}`)
      .setOrigin(0.5, this.FEET_ORIGIN_Y)
      .setScale(this.BASE_SCALE * 1.03)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xe0f2fe)
      .setAlpha(0.28)
      .setDepth(11)
      .setVisible(false);

    // Hand-painted Yunlang sword beneath feet for Qingxiao 御劍飛行
    this.surfSword = this.add
      .image(420, this.GROUND_Y, 'vfx_qingxiao_sword')
      .setScale(0.32)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9)
      .setVisible(false);

    this.playHeroAnim('idle', -1);

    this.enemy = new TestDummyEnemy(this, 880, this.GROUND_Y - 56);

    this.physics.add.collider(this.playerCollider, this.ground);
    this.physics.add.collider(this.enemy.sprite, this.ground);

    this.cameras.main.setBounds(0, 0, 2400, 740);
    this.cameras.main.startFollow(this.playerCollider, true, 0.12, 0.12);
    this.cameras.main.setDeadzone(180, 80);

    this.inputManager = new InputManager(this);

    this.game.events.on('hud:move', (x: number) => {
      this.inputManager.setVirtualMoveX(x);
    });
    this.game.events.on('hud:action', (action: ActionName) => {
      this.soundMgr.unlock();
      this.inputManager.triggerVirtualAction(action, this.time.now);
    });
    this.game.events.on('hud:attackRelease', () => {
      this.inputManager.releaseVirtualAttack();
    });
    this.game.events.on('hud:skill1Release', () => {
      this.inputManager.releaseVirtualSkill1();
    });

    this.scene.launch('HUDScene');
    this.emitHudSnapshot();
  }

  update(_time: number, delta: number): void {
    const now = this.time.now;
    this.inputManager.update(now);

    if (now < this.hitstopUntil) {
      this.physics.world.pause();
      return;
    } else if (this.physics.world.isPaused) {
      this.physics.world.resume();
    }

    if (this.bulletTimeUntil > 0 && now >= this.bulletTimeUntil) {
      this.bulletTimeUntil = 0;
      this.time.timeScale = 1;
      this.physics.world.timeScale = 1;
    }

    // Safety floor guard
    if (this.playerBody.bottom > this.GROUND_Y + 2) {
      this.playerCollider.y = this.GROUND_Y - this.playerBody.height / 2;
      this.playerBody.reset(this.playerCollider.x, this.playerCollider.y);
    }

    const onFloor = this.playerBody.blocked.down || this.playerBody.touching.down;
    if (onFloor) {
      if (!this.wasOnFloor) {
        this.spawnGroundDust(this.playerX, this.GROUND_Y, 6, 48);
      }
      this.jumpCount = 0;
      this.airComboStep = 0;
    }
    this.wasOnFloor = onFloor;

    // Hold mid-air sword-surfing levitation during ULT Beat 2 & Beat 3
    if (now < this.ultHoverUntil) {
      const hoverTargetY = this.GROUND_Y - 175;
      this.playerBody.setAllowGravity(false);
      this.playerBody.setVelocityX(0);
      this.playerBody.setVelocityY((hoverTargetY - this.playerBody.center.y) * 6);
    } else {
      this.playerBody.setAllowGravity(true);
      const air = this.charCfg.airPhysics;
      let gravScale = 1.0;
      if (!onFloor) {
        if (now < this.spiritActiveUntil) {
          gravScale = air.immortalGravityScale;
        } else if (now < this.lowGravityUntil) {
          gravScale = air.airAttackGravityScale;
        } else {
          gravScale = air.airGravityScale;
        }
      }
      // World base gravity is 1400; offset body gravityY to achieve exact gravScale
      this.playerBody.setGravityY(-1400 * (1 - gravScale));
      if (!onFloor && this.playerBody.velocity.y > air.maxFallSpeed) {
        this.playerBody.setVelocityY(air.maxFallSpeed);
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
        this.spawnGhostAfterimage();
      }
    }

    this.handleActions(now, onFloor);
    this.handleMovement(onFloor);

    this.playerSprite.setPosition(this.playerBody.center.x, this.playerBody.bottom);

    this.updateSurfSword(now, onFloor);
    this.updateSpiritCompanion(now, delta);
    this.updateProjectiles(delta);
    this.enemy.update(delta, this.playerBody.center.x, () => this.onEnemyStrike());
    this.emitHudSnapshot();
  }

  private get playerX(): number {
    return this.playerBody.center.x;
  }

  private get playerCenterY(): number {
    return this.playerBody.center.y;
  }

  private handleMovement(onFloor: boolean): void {
    if (this.isDashing || this.isAttacking || this.isHurt) return;

    const moveX = this.inputManager.getMoveX();
    const speed = this.charCfg.baseStats.moveSpeed;
    const runKey = `${this.activeCharId}_run`;
    const idleKey = `${this.activeCharId}_idle`;

    if (moveX !== 0) {
      this.playerBody.setVelocityX(moveX * speed);
      this.facing = moveX > 0 ? 1 : -1;
      this.playerSprite.setFlipX(this.facing < 0);
      if (onFloor && this.playerSprite.anims.currentAnim?.key !== runKey) {
        this.playHeroAnim('run', -1);
      }
    } else {
      this.playerBody.setVelocityX(0);
      if (onFloor && this.playerSprite.anims.currentAnim?.key !== idleKey) {
        this.playHeroAnim('idle', -1);
      }
    }
  }

  private handleActions(now: number, onFloor: boolean): void {
    if (this.isHurt) return;

    // Tag-Team Switch (Q / E / HUD switch button)
    if (
      now >= this.switchReadyAt &&
      now >= this.ultHoverUntil &&
      this.inputManager.consumeAction('switch', now)
    ) {
      this.performTagSwitch(now);
      return;
    }

    // Ultimate
    if (this.energy >= this.maxEnergy && this.inputManager.consumeAction('ult', now)) {
      if (this.activeCharId === 'huohua') {
        this.performHuohuaUltimate();
      } else {
        this.performUltimate();
      }
      return;
    }

    // Dash (cancels attack recovery)
    if (now >= this.dashReadyAt && this.inputManager.consumeAction('dash', now)) {
      this.performDash(now);
      return;
    }

    // Jump (double jump)
    if (this.jumpCount < 2 && this.inputManager.consumeAction('jump', now)) {
      this.isAttacking = false;
      this.playerBody.setVelocityY(-this.charCfg.baseStats.jumpForce);
      this.jumpCount += 1;
      this.playHeroAnim('jump', 0);
      this.soundMgr.playDash();
      this.spawnRingVfx(
        this.playerX,
        this.playerBody.bottom - 10,
        this.activeCharId === 'huohua' ? 0xfb7185 : 0x5eead4
      );
      if (onFloor) {
        this.spawnGroundDust(this.playerX, this.GROUND_Y, 5, 42);
      }
      return;
    }

    // Skill 1 (Huohua: untimed livestream + hold-to-auto-tap every 120ms)
    if (this.activeCharId === 'huohua') {
      const inStream = this.livestreamActive;
      const tapped = this.inputManager.consumeAction('skill1', now);
      const autoHold =
        inStream &&
        !tapped &&
        this.inputManager.isSkill1Held() &&
        now >= this.nextAutoTrapAt;
      if ((inStream || now >= this.s1ReadyAt) && (tapped || autoHold)) {
        this.nextAutoTrapAt = now + 120;
        this.performHuohuaSkill1(now);
        return;
      }
    } else if (now >= this.s1ReadyAt && this.inputManager.consumeAction('skill1', now)) {
      this.performSkill1(now, onFloor);
      return;
    }

    // Skill 2
    if (this.inputManager.consumeAction('skill2', now)) {
      if (this.activeCharId === 'huohua') {
        if (this.punchline >= 10 || now >= this.s2ReadyAt) {
          this.performHuohuaSkill2(now);
        }
        return;
      }
      if (now < this.spiritActiveUntil) {
        this.performTianJunFinisher();
        return;
      }
      const dualReady = this.qinHeart >= 100 && this.swordSoul >= 100;
      if (dualReady || now >= this.s2ReadyAt) {
        this.performSkill2(now);
        return;
      }
    }

    // Hold Attack (0.35s)
    if (!this.isAttacking && this.inputManager.isHeavyAttackTriggered(now)) {
      if (this.activeCharId === 'qingxiao') {
        if (now < this.spiritActiveUntil) {
          this.performTianJunFinisher();
          return;
        }
        if (this.qinHeart >= 100 && this.swordSoul >= 100) {
          this.performSkill2(now);
          return;
        }
      }
      this.performHeavyAttack(onFloor);
      return;
    }

    // Normal Attack -> Perfect Dodge Counter / Aerial / Ground
    if (!this.isAttacking && this.inputManager.consumeAction('attack', now)) {
      if (this.bulletTimeUntil > now) {
        this.performDodgeCounter(now);
      } else if (this.activeCharId === 'huohua') {
        if (this.livestreamActive) {
          this.performHuohuaEnhancedAttack(now);
        } else if (!onFloor) {
          this.performAerialAttack(now);
        } else {
          this.performHuohuaNormalAttack(now);
        }
      } else if (!onFloor) {
        this.performAerialAttack(now);
      } else {
        this.performNormalAttack(now);
      }
    }
  }

  private autoFaceNearestEnemy(): void {
    if (this.enemy.state === 'dead') return;
    const dist = Math.abs(this.enemy.sprite.x - this.playerX);
    if (dist < 360) {
      this.facing = this.enemy.sprite.x >= this.playerX ? 1 : -1;
      this.playerSprite.setFlipX(this.facing < 0);
    }
  }

  /** 地面 4 段：化弦為劍 — 藏劍式 (1,4) / 執劍式 (2,3) */
  private performNormalAttack(now: number): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;

    if (now > this.attackComboWindowUntil) {
      this.attackComboStep = 0;
    }
    this.attackComboStep = (this.attackComboStep % 4) + 1;
    this.attackComboWindowUntil = now + 800;

    const step = this.attackComboStep;
    const isHiddenSword = step === 1 || step === 4;
    const isFinisher = step === 4;
    const inImmortal = now < this.spiritActiveUntil;

    // Distinct movement feel per combo step
    if (step === 1) {
      this.playerBody.setVelocityX(this.facing * 40);
    } else if (step === 2) {
      this.playerBody.setVelocityX(this.facing * 260);
    } else if (step === 3) {
      this.playerBody.setVelocity(this.facing * 160, -160);
    } else {
      this.playerBody.setVelocityX(-this.facing * 140);
    }

    const animKey = `atk${step}` as HeroAnimKey;
    const baseDmg = step === 1 ? 34 : step === 2 ? 38 : step === 3 ? 42 : 58;
    const dmg = inImmortal ? Math.round(baseDmg * 1.35) : baseDmg;
    const toughDmg = isFinisher ? 24 : 11;

    this.playHeroAnim(
      this.anims.exists(animKey) ? animKey : 'attack',
      0,
      {
        1: () => {
          if (isHiddenSword) {
            this.soundMgr.playSwordSummon();
          } else {
            this.soundMgr.playSlash(step);
          }
        },
        2: () => {
          if (step === 1) {
            this.spawnGuqinStringsVfx(this.playerX + this.facing * 52, this.playerCenterY - 8);
            this.spawnRingVfx(this.playerX + this.facing * 58, this.playerCenterY - 4, 0x5eead4);
            this.spawnFlyingSword(
              this.playerX + this.facing * 35,
              this.playerCenterY - 10,
              this.facing * 700,
              0,
              false,
              24,
              6,
              25,
              0x7dd3fc,
              0.26
            );
          } else if (step === 2) {
            this.spawnJadeInkSlash(this.playerX + this.facing * 68, this.playerCenterY, 0x5eead4, 1.05, -14);
          } else if (step === 3) {
            // X-shaped cross slash (dual overlapping painterly arcs)
            this.spawnJadeInkSlash(this.playerX + this.facing * 70, this.playerCenterY - 4, 0x5eead4, 1.12, -22);
            this.spawnJadeInkSlash(this.playerX + this.facing * 70, this.playerCenterY + 6, 0xfef08a, 1.12, 24);
          } else {
            this.spawnGuqinStringsVfx(this.playerX + this.facing * 56, this.playerCenterY - 8);
            this.spawnRingVfx(this.playerX + this.facing * 62, this.playerCenterY - 4, 0xfef08a);
            const angles = [-0.26, 0, 0.26];
            for (const a of angles) {
              this.spawnFlyingSword(
                this.playerX + this.facing * 45,
                this.playerCenterY - 8,
                Math.cos(a) * this.facing * 760,
                Math.sin(a) * 440,
                false,
                32,
                10,
                25,
                0x7dd3fc,
                0.3
              );
            }
          }

          const finalDmg = inImmortal ? Math.round(dmg * this.enemy.getMindLockMultiplier()) : dmg;
          const hit = this.checkMeleeHit(
            155,
            finalDmg,
            toughDmg,
            this.facing * (isFinisher ? 200 : 95),
            step === 2 ? -120 : isFinisher ? -150 : -35,
            isFinisher ? 75 : 35
          );

          if (hit) {
            if (isFinisher) {
              this.enemy.addMindLock(1);
            }
            if (inImmortal) {
              this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 25);
            } else if (isHiddenSword) {
              this.qinHeart = Math.min(100, this.qinHeart + (isFinisher ? 35 : 25));
            } else {
              this.swordSoul = Math.min(100, this.swordSoul + 25);
            }
          }

          if (inImmortal) {
            this.fireSpiritCompanionSword();
          }
        },
      },
      () => {
        this.isAttacking = false;
      }
    );
  }

  /** 空中普攻 1～3 段（低重力御劍滯空，動作幀同步觸發） */
  private performAerialAttack(now: number): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;
    this.lowGravityUntil = now + 460;
    const inImmortal = now < this.spiritActiveUntil;
    const targetFall = inImmortal
      ? Math.round(this.charCfg.airPhysics.airAttackFallSpeed * 0.45)
      : this.charCfg.airPhysics.airAttackFallSpeed;
    // Gently slow falling into a graceful descent (never lifting upward infinitely)
    this.playerBody.setVelocityY(Math.max(this.playerBody.velocity.y * 0.25, targetFall));

    this.airComboStep = (this.airComboStep % 3) + 1;
    const step = this.airComboStep;

    const animKey = `atk${step}` as HeroAnimKey;
    const dmg = step === 1 ? 36 : step === 2 ? 42 : 54;
    const tough = step === 1 ? 10 : step === 2 ? 12 : 16;

    this.playHeroAnim(
      this.anims.exists(animKey) ? animKey : 'attack',
      0,
      {
        1: () => {
          this.soundMgr.playSlash(step + 1);
        },
        2: () => {
          if (step === 1) {
            this.spawnGuqinStringsVfx(this.playerX + this.facing * 45, this.playerCenterY);
            this.spawnFlyingSword(
              this.playerX + this.facing * 35,
              this.playerCenterY,
              this.facing * 620,
              420,
              false,
              dmg,
              tough,
              30,
              0x7dd3fc,
              0.28
            );
          } else {
            if (step === 2) {
              this.spawnJadeInkSlash(this.playerX + this.facing * 64, this.playerCenterY, 0x5eead4, 1.15, 0);
            } else {
              this.spawnJadeInkSlash(this.playerX + this.facing * 64, this.playerCenterY, 0x5eead4, 1.2, -25);
              this.spawnJadeInkSlash(this.playerX + this.facing * 64, this.playerCenterY, 0xfef08a, 1.2, 25);
            }
            const hit = this.checkMeleeHit(160, dmg, tough, this.facing * 80, -140, 35);
            if (hit) {
              if (inImmortal) {
                this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 25);
              } else {
                this.swordSoul = Math.min(100, this.swordSoul + 20);
              }
            }
          }
          if (inImmortal) {
            this.fireSpiritCompanionSword();
          }
        },
      },
      () => {
        this.isAttacking = false;
      }
    );
  }

  /** 極限閃避反擊・弦劍（子彈時間內按 J 觸發，收招直接銜接第 4 段藏劍式） */
  private performDodgeCounter(now: number): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;
    this.isInvulnerable = true;
    this.attackComboStep = 3; // Next J chains directly into Step 4 藏劍式!
    this.attackComboWindowUntil = now + 950;

    this.playHeroAnim(this.anims.exists('atk3') ? 'atk3' : 'attack', 0);
    this.soundMgr.playParry();
    this.game.events.emit('hud:banner', '閃避反擊・弦劍！');

    this.playerBody.setVelocityX(this.facing * 520);
    this.spawnGhostAfterimage();
    this.spawnJadeInkSlash(this.playerX + this.facing * 75, this.playerCenterY, 0xfef08a, 1.45, 0);
    this.spawnRingVfx(this.playerX + this.facing * 65, this.playerCenterY, 0x5eead4);

    const hit = this.checkMeleeHit(210, 74, 26, this.facing * 180, -120, 75);
    if (hit) {
      this.swordSoul = Math.min(100, this.swordSoul + 30);
    }

    this.time.delayedCall(240, () => {
      this.isAttacking = false;
      this.isInvulnerable = false;
      this.playerBody.setVelocityX(0);
    });
  }

  private consumeTianQingMultiplier(): number {
    if (!this.tianQingBuff) return 1;
    this.tianQingBuff = false;
    this.game.events.emit('hud:banner', '天清增幅・重擊傷害 ×200%！');
    return 2;
  }

  private performHeavyAttack(onFloor: boolean): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;
    this.playHeroAnim(this.anims.exists('atk2') ? 'atk2' : 'attack', 0);
    this.soundMgr.playSlash(4);
    const tqMult = this.consumeTianQingMultiplier();

    if (onFloor) {
      // 踏劍升空
      this.playerBody.setVelocityY(-560);
      this.jumpCount = 1;
      this.lowGravityUntil = this.time.now + 500;
      this.spawnJadeInkSlash(this.playerX + this.facing * 60, this.playerCenterY - 24, 0x22d3ee, 1.35, -30);
      this.spawnRingVfx(this.playerX, this.playerBody.bottom - 10, 0x5eead4);
      this.checkMeleeHit(155, Math.round(68 * tqMult), 28, this.facing * 85, -450, 75);
    } else {
      // 凌空墜劍
      this.lowGravityUntil = 0;
      this.playerBody.setVelocityY(820);
      this.spawnJadeInkSlash(this.playerX, this.playerCenterY + 24, 0xfef08a, 1.45, 90);
      this.checkMeleeHit(165, Math.round(82 * tqMult), 34, this.facing * 160, 140, 75);
    }

    this.time.delayedCall(340, () => {
      this.isAttacking = false;
    });
  }

  private performDash(now: number): void {
    this.dashReadyAt = now + this.dashCooldownMs;
    this.isDashing = true;
    this.isAttacking = false;
    this.isInvulnerable = true;
    this.ghostTimer = 0;

    const moveX = this.inputManager.getMoveX();
    if (moveX !== 0) {
      this.facing = moveX > 0 ? 1 : -1;
      this.playerSprite.setFlipX(this.facing < 0);
    }

    this.playHeroAnim('dash', 0);
    this.soundMgr.playDash();
    this.playerBody.setVelocity(this.facing * 720, 0);
    if (this.playerBody.blocked.down || this.playerBody.touching.down) {
      this.spawnGroundDust(this.playerX, this.GROUND_Y, 6, 56);
    }

    const dist = Phaser.Math.Distance.Between(
      this.playerX,
      this.playerCenterY,
      this.enemy.sprite.x,
      this.enemy.sprite.y
    );
    if (dist < 210 && this.enemy.isAttackingOrWindup()) {
      this.triggerPerfectDodge(now);
    }

    this.time.delayedCall(210, () => {
      this.isDashing = false;
      this.isInvulnerable = false;
      this.playerBody.setVelocityX(0);
    });
  }

  /** S1: 浮聲一剎（行罰／凌霄） */
  private performSkill1(now: number, onFloor: boolean): void {
    this.autoFaceNearestEnemy();
    this.s1ReadyAt = now + this.s1CooldownMs;
    this.isAttacking = true;
    this.isDashing = true;
    this.ghostTimer = 0;

    const isLingXiao =
      !onFloor ||
      (now <= this.attackComboWindowUntil &&
        (this.attackComboStep === 2 || this.attackComboStep === 3));

    let arrayX = this.playerX + this.facing * 54;
    let arrayY = this.playerCenterY - 22;

    this.playHeroAnim(
      'skill1',
      0,
      {
        1: () => {
          this.soundMgr.playSwordSummon();
          arrayX = this.playerX + this.facing * 54;
          arrayY = this.playerCenterY - 22;
          // Frame 1 (蓄勢結陣): Open small hand-painted Taoist rune array in front of Qingxiao
          this.spawnGoldenRuneCircle(arrayX, arrayY, 0.44, false, 360);
        },
        2: () => {
          // Frame 2 (劍訣推射爆發): Strike + launch 3 homing swords from the rune array
          if (isLingXiao) {
            this.game.events.emit('hud:banner', '浮聲一剎・凌霄');
            this.playerBody.setVelocity(this.facing * 420, -490);
            this.jumpCount = 1;
            this.lowGravityUntil = this.time.now + 700;
            this.spawnJadeInkSlash(this.playerX + this.facing * 65, this.playerCenterY - 26, 0x22d3ee, 1.45, -35);
            this.spawnRingVfx(this.playerX, this.playerBody.bottom - 12, 0x5eead4);
            if (this.checkMeleeHit(185, 68, 22, this.facing * 160, -340, 60)) {
              this.swordSoul = Math.min(100, this.swordSoul + 25);
              this.enemy.addMindLock(1);
            }
          } else {
            this.game.events.emit('hud:banner', '浮聲一剎・行罰');
            this.playerBody.setVelocityX(this.facing * 500);
            this.spawnGuqinStringsVfx(this.playerX + this.facing * 60, this.playerCenterY);
            this.spawnRingVfx(this.playerX + this.facing * 85, this.playerCenterY, 0x38bdf8);
            if (this.checkMeleeHit(195, 62, 22, this.facing * 200, -90, 55)) {
              this.qinHeart = Math.min(100, this.qinHeart + 25);
              this.enemy.addMindLock(1);
            }
          }

          const offsets = [
            { ox: 0, oy: -28, delay: 0 },
            { ox: 18, oy: 0, delay: 75 },
            { ox: -12, oy: 24, delay: 150 },
          ];
          for (const o of offsets) {
            this.time.delayedCall(o.delay, () => {
              if (!this.scene.isActive()) return;
              this.soundMgr.playSlash(2);
              this.spawnFlyingSword(
                arrayX + o.ox * this.facing,
                arrayY + o.oy,
                this.facing * 600,
                0,
                true,
                42,
                12,
                35,
                0x7dd3fc,
                0.32
              );
            });
          }
        },
        3: () => {
          this.isDashing = false;
          this.playerBody.setVelocityX(0);
        },
      },
      () => {
        this.isDashing = false;
        this.isAttacking = false;
      }
    );
  }

  /** S2 / 滿槽長按普攻：重擊・弦劍 → 進入白髮強化形態「曇體仙身」（動作幀同步） */
  private performSkill2(now: number): void {
    this.autoFaceNearestEnemy();
    this.qinHeart = 0;
    this.swordSoul = 0;
    this.heartSwordIntent = 0;
    this.s2ReadyAt = now + this.s2CooldownMs;
    this.spiritActiveUntil = now + 8000;
    this.isAttacking = true;
    this.isInvulnerable = true;
    this.playerBody.setVelocity(0, -160);

    const tqMult = this.consumeTianQingMultiplier();
    this.game.events.emit(
      'hud:banner',
      tqMult > 1 ? '天清・重擊弦劍 ×200% → 曇體仙身！' : '重擊・弦劍 → 曇體仙身！'
    );

    this.playHeroAnim(
      'skill2',
      0,
      {
        1: () => {
          // Frame 1 (合訣聚弦): Guqin strings converge inward
          this.soundMgr.playSwordSummon();
          this.spawnGuqinStringsVfx(this.playerX, this.playerCenterY - 10);
          this.spawnRingVfx(this.playerX, this.playerCenterY, 0x34d399);
        },
        2: () => {
          // Frame 2 (仙身光爆): Shockwave + Mind Lock +3 + protective sword ring materializes
          this.spawnRingVfx(this.playerX, this.playerCenterY, 0xfef08a);
          this.cameras.main.shake(120, 0.006);
          if (this.checkMeleeHit(230, Math.round(75 * tqMult), 28, this.facing * 150, -240, 65)) {
            this.enemy.addMindLock(3);
          }
          this.ensureSpiritOrb();
          this.fireSpiritCompanionSword();
        },
      },
      () => {
        this.isAttacking = false;
        this.isInvulnerable = false;
      }
    );
  }

  /** 終結技：天鈞蕩煞・曇體仙身（動作幀驅動：F1 天幕法陣＋巨劍降臨 → F2 揮劍下劈落地炸陣） */
  private performTianJunFinisher(): void {
    this.autoFaceNearestEnemy();
    this.spiritActiveUntil = 0;
    this.heartSwordIntent = 0;
    this.isAttacking = true;
    this.isInvulnerable = true;
    this.playerBody.setVelocity(0, -180);

    this.soundMgr.playUltimate();
    const tqMult = this.consumeTianQingMultiplier();
    this.game.events.emit(
      'hud:banner',
      tqMult > 1 ? '天清・天鈞蕩煞 ×200%！' : '天鈞蕩煞・曇體仙身！'
    );

    const targetX =
      this.enemy.state !== 'dead' ? this.enemy.sprite.x : this.playerX + this.facing * 180;

    this.playHeroAnim(
      'skill2',
      0,
      {
        1: () => {
          // Frame 1 (凌空指天凝劍): Overhead sky Bagua array + vertical colossal sword descent
          this.spawnGoldenRuneCircle(targetX, this.GROUND_Y - 315, 0.95, true, 560);
          this.spawnVerticalTianJunSword(targetX);
        },
        2: () => {
          // Frame 2 (猛然揮劍下劈): Ground impact + dynamic rising sword-qi aura + ground Bagua array + zoom punch
          this.soundMgr.playBreak();
          this.cameras.main.flash(220, 190, 255, 240);
          this.cameras.main.shake(260, 0.016);
          this.cameraZoomPunch(1.12, 140);
          this.spawnGoldenRuneCircle(targetX, this.GROUND_Y - 6, 1.1, true, 560);
          this.spawnGiantSwordQiAura(targetX, this.GROUND_Y, 820);
          this.spawnGroundDust(targetX, this.GROUND_Y, 10, 95);
          this.spawnRingVfx(targetX, this.GROUND_Y - 30, 0x5eead4);
          const amplified = Math.round(165 * this.enemy.getMindLockMultiplier() * tqMult);
          this.checkMeleeHit(320, amplified, 58, this.facing * 180, -340, 120);
          this.energy = Math.min(this.maxEnergy, this.energy + 25);
        },
      },
      () => {
        this.isAttacking = false;
        this.isInvulnerable = false;
      }
    );
  }

  /** ULT: 天光雲影滄瀾興 — 4 節拍鎖幀（F0 起手結印 → F1 升空結陣 → F2 揮劍齊發＆巨劍貫穿 → F3 凌空收招） */
  private performUltimate(): void {
    this.autoFaceNearestEnemy();
    const now = this.time.now;
    this.energy = 0;
    this.isDashing = false;
    this.isAttacking = true;
    this.isInvulnerable = true;
    this.tianQingBuff = true;
    this.ultHoverUntil = now + 2550; // Stay hovering on underfoot sword through full ULT

    // Beat 1 (0.00s - 0.72s): Cut-in freeze locked on F0 (起手結印)
    this.setHeroStaticFrame('ult', 0);
    this.soundMgr.playUltimate();
    this.game.events.emit('hud:cutin', '天光雲影滄瀾興', '寒光，渡盡寰塵');
    this.triggerHitstop(720);
    this.cameras.main.flash(300, 180, 255, 240);

    const cloudVeil = this.add
      .rectangle(
        this.cameras.main.scrollX + this.scale.width / 2,
        this.cameras.main.scrollY + this.scale.height / 2,
        this.scale.width + 600,
        this.scale.height + 400,
        0x04182b,
        0.58
      )
      .setDepth(5)
      .setScrollFactor(0);

    this.tweens.add({
      targets: cloudVeil,
      alpha: 0,
      delay: 2450,
      duration: 500,
      onComplete: () => cloudVeil.destroy(),
    });

    const getEnemyTargetX = () =>
      this.enemy.state !== 'dead' ? this.enemy.sprite.x : this.playerX + this.facing * 280;

    // Shared origin measured AFTER Qingxiao finishes rising to hover height (0.72s -> 1.05s)
    let originX = this.playerX - this.facing * 95;
    let originY = this.GROUND_Y - 295;

    // Transition to F1 (騰空結陣蓄力) as she rises onto her sword right after Cut-in ends (0.74s)
    this.time.delayedCall(740, () => {
      if (!this.scene.isActive()) return;
      this.setHeroStaticFrame('ult', 1);
    });

    // Beat 2 (1.05s): Spawn behind-head rune array (depth 7) + 12 arrayed Yunlang swords (depth 8) strictly BEHIND Qingxiao (depth 10)
    const arrayedSwords: Array<{ obj: Phaser.GameObjects.Image; x: number; y: number; gold: boolean }> = [];
    this.time.delayedCall(1050, () => {
      if (!this.scene.isActive()) return;
      originX = this.playerX - this.facing * 122;
      originY = this.playerCenterY - 128;
      const tx = getEnemyTargetX();
      const ty = this.GROUND_Y - 36;

      this.soundMgr.playSwordSummon();
      // Sky rune array behind Qingxiao (depth 7 < playerSprite depth 10)
      this.spawnGoldenRuneCircle(originX, originY, 1.0, false, 1100, 7, 0.75);

      for (let i = 0; i < 12; i++) {
        const col = (i % 6) - 2.5;
        const row = Math.floor(i / 6);
        const sx = originX + col * 26 - this.facing * row * 28;
        const sy = originY + (row - 0.5) * 34 + Math.abs(col) * 5;
        const gold = i % 3 === 0;

        const preview = this.add
          .image(sx, sy, 'vfx_qingxiao_sword')
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(8)
          .setAlpha(0)
          .setScale(0.12);
        if (gold) preview.setTint(0xfef08a);

        const aimAngle = Math.atan2(ty - sy, tx - sx);
        preview.setRotation(aimAngle);
        this.tweens.add({
          targets: preview,
          alpha: 1,
          scale: gold ? 0.36 : 0.3,
          delay: i * 28,
          duration: 180,
          ease: 'Back.easeOut',
        });
        arrayedSwords.push({ obj: preview, x: sx, y: sy, gold });
      }
    });

    // Beat 3 (1.65s): Snap to F2 (揮劍下斬爆發定格) as 12 swords fire diagonally at enemy
    this.time.delayedCall(1650, () => {
      if (!this.scene.isActive()) return;
      this.setHeroStaticFrame('ult', 2);
      const tx = getEnemyTargetX();
      const ty = this.GROUND_Y - 36;
      arrayedSwords.forEach((entry, idx) => {
        this.time.delayedCall(idx * 26, () => {
          entry.obj.destroy();
          if (!this.scene.isActive()) return;
          if (idx % 2 === 0) this.soundMgr.playSlash(3);
          const dx = tx + Phaser.Math.Between(-45, 45) - entry.x;
          const dy = ty - entry.y;
          const len = Math.hypot(dx, dy) || 1;
          this.spawnFlyingSword(
            entry.x,
            entry.y,
            (dx / len) * 1040,
            (dy / len) * 1040,
            false,
            34,
            9,
            16,
            entry.gold ? 0xfef08a : 0xffffff,
            entry.gold ? 0.38 : 0.32
          );
        });
      });
    });

    // Colossal greatsword materializes at the EXACT SAME hovering behind-head origin & plunges diagonally
    this.time.delayedCall(2000, () => {
      if (!this.scene.isActive()) return;
      this.spawnColossalUltimateSword(originX - this.facing * 20, originY - 15, getEnemyTargetX());
    });

    // Beat 4 (2.28s): Snap to F3 (凌空收劍定格) as shockwave settles
    this.time.delayedCall(2280, () => {
      if (!this.scene.isActive()) return;
      this.setHeroStaticFrame('ult', 3);
    });

    // Final Canglan shockwave impact when colossal sword strikes enemy on the ground
    this.time.delayedCall(2180, () => {
      if (!this.scene.isActive()) return;
      const tx = getEnemyTargetX();
      this.soundMgr.playBreak();
      this.cameras.main.flash(260, 210, 250, 255);
      this.cameras.main.shake(340, 0.022);
      this.cameraZoomPunch(1.14, 160);
      this.spawnGoldenRuneCircle(tx, this.GROUND_Y - 6, 1.35);
      this.spawnGiantSwordQiAura(tx + this.facing * 18, this.GROUND_Y, 920);
      this.spawnGroundDust(tx, this.GROUND_Y, 12, 115);
      this.spawnRingVfx(tx, this.GROUND_Y - 36, 0x7dd3fc);
      const ultDmg = Math.round(165 * this.enemy.getMindLockMultiplier());
      this.checkMeleeHit(460, ultDmg, 56, this.facing * 260, -320, 140);
    });

    this.time.delayedCall(2550, () => {
      this.isAttacking = false;
      this.isInvulnerable = false;
    });
  }

  // ==================== 雙人切人系統（Tag-Team: 清宵 ⇄ 火花） ====================
  private performTagSwitch(now: number): void {
    this.switchReadyAt = now + this.switchCooldownMs;
    const outgoingId = this.activeCharId;
    const incomingId: CharacterId = outgoingId === 'qingxiao' ? 'huohua' : 'qingxiao';

    // 1) Save outgoing state
    this.party[outgoingId] = {
      hp: this.hp,
      maxHp: this.maxHp,
      energy: this.energy,
      s1ReadyAt: this.s1ReadyAt,
      s2ReadyAt: this.s2ReadyAt,
    };

    // 2) Fire Outgoing Outro Skill (延奏退場)
    if (outgoingId === 'qingxiao') {
      this.triggerOutroSkill();
      this.outroDmgMult = 1.15;
      this.outroBuffUntil = now + 10000;
      this.outroBuffLabel = '✦ 弦歌不絕：全傷害 +15%';
    } else {
      this.livestreamActive = false;
      this.trapStacks = 0;
      this.soundMgr.playSwordSummon();
      this.spawnGoldenRuneCircle(this.playerX, this.GROUND_Y - 6, 0.9, true, 700);
      this.spawnRingVfx(this.playerX, this.playerCenterY, 0xfb7185);
      this.outroDmgMult = 1.3;
      this.outroBuffUntil = now + 8000;
      this.outroBuffLabel = '✦ 下播通知：暴傷＋穿透 +30%';
    }

    // 3) Swap active character & textures cleanly
    this.activeCharId = incomingId;
    const next = this.party[incomingId];
    this.hp = next.hp;
    this.maxHp = next.maxHp;
    this.energy = next.energy;
    this.s1ReadyAt = next.s1ReadyAt;
    this.s2ReadyAt = next.s2ReadyAt;

    this.isAttacking = false;
    this.isDashing = false;
    this.isHurt = false;
    this.attackComboStep = 0;
    this.airComboStep = 0;
    this.playerSprite.setTexture(`hero_${incomingId}`);
    this.immortalAuraSprite.setTexture(`hero_${incomingId}`).setVisible(false);
    if (this.immortalFxActive) {
      this.playerSprite.postFX?.clear();
      this.immortalFxActive = false;
    }

    // 4) Fire Incoming Intro Skill (變奏入場)
    this.spawnGroundDust(this.playerX, this.GROUND_Y, 8, 70);
    this.cameras.main.flash(140, incomingId === 'huohua' ? 255 : 180, incomingId === 'huohua' ? 140 : 245, 220);
    if (incomingId === 'qingxiao') {
      this.triggerIntroSkill();
    } else {
      this.triggerHuohuaIntroSkill();
    }
  }

  private triggerHuohuaIntroSkill(): void {
    this.autoFaceNearestEnemy();
    this.playHeroAnim('skill1', 0);
    this.soundMgr.playSwordSummon();
    this.game.events.emit('hud:banner', '變奏・流量變現！');
    this.spawnJadeInkSlash(this.playerX + this.facing * 70, this.playerCenterY, 0xfb7185, 1.35, -12);
    this.spawnRingVfx(this.playerX + this.facing * 60, this.playerCenterY, 0xfacc15);
    this.checkMeleeHit(210, 68, 22, this.facing * 150, -220, 65);
    if (this.enemy.state !== 'dead') {
      this.spawnBlockedBubble(this.enemy.sprite.x, this.enemy.sprite.y - 78);
    }
    this.punchline = Math.min(20, this.punchline + 2);
    this.energy = Math.min(this.maxEnergy, this.energy + 20);
  }

  // ==================== 火花（huohua）專屬戰鬥狀態機 ====================
  /** 火花常態 4 段：《啞火了嗎》 */
  private performHuohuaNormalAttack(now: number): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;

    if (now > this.attackComboWindowUntil) {
      this.attackComboStep = 0;
    }
    this.attackComboStep = (this.attackComboStep % 4) + 1;
    this.attackComboWindowUntil = now + 820;

    const step = this.attackComboStep;
    const isFinisher = step === 4;
    if (step === 1) {
      this.playerBody.setVelocityX(this.facing * 50);
    } else if (step === 2) {
      this.playerBody.setVelocityX(this.facing * 280);
    } else if (step === 3) {
      this.playerBody.setVelocity(this.facing * 160, -180);
    } else {
      this.playerBody.setVelocityX(-this.facing * 150);
    }

    const animKey = `atk${step}` as HeroAnimKey;
    const dmg = step === 1 ? 32 : step === 2 ? 38 : step === 3 ? 44 : 54;
    const tough = isFinisher ? 20 : 11;

    this.playHeroAnim(
      animKey,
      0,
      {
        1: () => this.soundMgr.playSlash(step),
        2: () => {
          if (step === 1) {
            this.spawnRingVfx(this.playerX + this.facing * 55, this.playerCenterY - 6, 0xfb7185);
            this.spawnFlyingSword(
              this.playerX + this.facing * 38,
              this.playerCenterY - 10,
              this.facing * 720,
              0,
              false,
              26,
              8,
              25,
              0xffffff,
              0.24
            );
          } else if (step === 2) {
            this.spawnJadeInkSlash(this.playerX + this.facing * 68, this.playerCenterY, 0xfb7185, 1.12, -16);
          } else if (step === 3) {
            this.spawnJadeInkSlash(this.playerX + this.facing * 70, this.playerCenterY - 4, 0xfb7185, 1.18, -22);
            this.spawnJadeInkSlash(this.playerX + this.facing * 70, this.playerCenterY + 6, 0xfacc15, 1.18, 22);
          } else {
            this.spawnRingVfx(this.playerX + this.facing * 65, this.playerCenterY - 4, 0xfacc15);
            for (const a of [-0.31, 0, 0.31]) {
              this.spawnFlyingSword(
                this.playerX + this.facing * 45,
                this.playerCenterY - 8,
                Math.cos(a) * this.facing * 760,
                Math.sin(a) * 420,
                false,
                30,
                8,
                22,
                0xffffff,
                0.26
              );
            }
          }

          const hit = this.checkMeleeHit(
            165,
            dmg,
            tough,
            this.facing * (isFinisher ? 200 : 100),
            step === 2 ? -130 : isFinisher ? -150 : -40,
            isFinisher ? 70 : 30
          );
          if (hit) {
            this.punchline = Math.min(20, this.punchline + (isFinisher ? 2 : 1));
          }
        },
      },
      () => {
        this.isAttacking = false;
      }
    );
  }

  /** 火花結界內強化普攻：《百花齊放，勝者獨享！》（結算全部 20 層＋滿屏彈跳煙火與五彩紙屑＋固定回能 15） */
  private performHuohuaEnhancedAttack(now: number): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;
    const stacks = this.trapStacks;
    this.trapStacks = 0;
    this.livestreamActive = false;
    this.s1ReadyAt = now + this.s1CooldownMs;
    this.energy = Math.min(this.maxEnergy, this.energy + 15);

    const mult = 1 + stacks * 0.12;
    this.game.events.emit('hud:banner', `百花齊放，勝者獨享！(${stacks}層結算 +15能)`);

    this.playHeroAnim(
      'atk4',
      0,
      {
        1: () => {
          this.soundMgr.playSwordSummon();
          this.spawnConfettiBurst(this.playerX, this.playerCenterY - 25, 14);
        },
        2: () => {
          this.soundMgr.playBreak();
          this.cameraZoomPunch(1.1, 120);
          this.cameras.main.shake(200, 0.013);
          this.spawnJadeInkSlash(this.playerX + this.facing * 78, this.playerCenterY, 0xfacc15, 1.5, -10);
          this.spawnConfettiBurst(this.playerX + this.facing * 90, this.playerCenterY - 20, 22);
          this.checkMeleeHit(260, Math.round(95 * mult), 32, this.facing * 220, -220, 95);

          // 天賦《幕後花手》：持有好活當賞時，追加 2 + trapStacks 次拋物線彈跳煙火（單次 18 傷）
          const bounces = this.certifiedBanger ? Math.min(22, 2 + stacks) : 2;
          for (let i = 0; i < bounces; i++) {
            this.time.delayedCall(i * 42, () => {
              if (!this.scene.isActive()) return;
              this.spawnBouncingFirework(
                this.playerX + this.facing * 32,
                this.playerCenterY - 35,
                18,
                6
              );
            });
          }
        },
      },
      () => {
        this.isAttacking = false;
      }
    );
  }

  /** 火花戰技一：《尖叫！火星花連線中》（全屏直播框＋PK人氣條＋無限時 20 層 F1↔F2 防抽搐連刷《互動陷阱》） */
  private performHuohuaSkill1(_now: number): void {
    this.autoFaceNearestEnemy();

    if (!this.livestreamActive) {
      this.livestreamActive = true;
      this.certifiedBanger = true;
      this.trapStacks = 1;
      this.trapAnimToggle = false;
      this.isAttacking = true;
      this.game.events.emit('hud:banner', '● LIVE 尖叫！火星花連線中！');

      this.playHeroAnim(
        'skill1',
        0,
        {
          1: () => {
            this.soundMgr.playSwordSummon();
            this.spawnConfettiBurst(this.playerX, this.playerCenterY - 36, 16);
          },
          2: () => {
            this.spawnRingVfx(this.playerX, this.playerCenterY, 0xfb7185);
            this.checkMeleeHit(220, 48, 18, this.facing * 140, -100, 50);
            this.punchline = Math.min(20, this.punchline + 2);
            this.triggerHuohuaTrapEffect();
          },
        },
        () => {
          this.isAttacking = false;
        }
      );
      return;
    }

    // Inside livestream: rapid-tap or hold 互動陷阱 (prioritizes 1 爆點, else 12 energy, max 20 stacks)
    if (this.trapStacks >= 20) {
      this.game.events.emit('hud:banner', '互動滿 20 層！按 百花 結算爆發！');
      return;
    }
    if (this.sparkPoint > 0) {
      this.sparkPoint -= 1;
    } else if (this.energy >= 12) {
      this.energy -= 12;
    } else {
      this.game.events.emit('hud:banner', '爆點 / 能量不足，按 百花 結算！');
      return;
    }

    this.trapStacks += 1;
    // 防抽搐循環：連打《互動陷阱》僅在 skill1 F1↔F2 之間快速交替，不重播 415ms 完整動作
    this.setHeroStaticFrame('skill1', this.trapAnimToggle ? 1 : 2);
    this.trapAnimToggle = !this.trapAnimToggle;
    this.soundMgr.playSlash(2);
    this.spawnConfettiBurst(this.playerX, this.playerCenterY - 45, 8);
    this.triggerHuohuaTrapEffect();
  }

  private triggerHuohuaTrapEffect(): void {
    const isRedHot = Math.random() < 0.17;
    if (isRedHot) {
      this.punchline = Math.min(20, this.punchline + 2);
      this.energy = Math.min(this.maxEnergy, this.energy + 20);
      this.spawnPopTag(this.playerX, this.playerCenterY - 95, '👑 紅紅火火 +20能!', '#facc15');
    } else {
      this.punchline = Math.min(20, this.punchline + 1);
      this.spawnPopTag(this.playerX, this.playerCenterY - 95, `🐰 恍恍惚惚 (${this.trapStacks}/20)`, '#fb7185');
    }
  }

  /** 火花技能二（歡愉技）：《訊號溢出：好戲返場！》（消耗 10 笑點＋SIGNAL OVERLOAD 警告＋Glitch＋20 連彈跳煙火＋穩定 2 爆點） */
  private performHuohuaSkill2(now: number): void {
    this.autoFaceNearestEnemy();
    if (this.punchline >= 10) {
      this.punchline -= 10;
    }
    this.s2ReadyAt = now + this.s2CooldownMs;
    this.isAttacking = true;
    this.isInvulnerable = true;

    this.game.events.emit('hud:banner', '訊號溢出：好戲返場！！');
    this.spawnSignalOverloadBanner();

    this.playHeroAnim(
      'skill2',
      0,
      {
        1: () => {
          this.soundMgr.playUltimate();
          this.spawnGlitchEffect();
          this.cameras.main.flash(180, 255, 110, 160);
        },
        2: () => {
          this.cameraZoomPunch(1.1, 120);
          this.cameras.main.shake(240, 0.015);
          this.spawnConfettiBurst(this.playerX, this.playerCenterY - 30, 24);
          this.checkMeleeHit(380, 65, 28, this.facing * 180, -240, 85);
          this.sparkPoint = Math.min(4, this.sparkPoint + 2);

          // 20 rapid chaotic bouncing parabolic firework bombs (15ms bounce hitstop)
          for (let i = 0; i < 20; i++) {
            this.time.delayedCall(i * 38, () => {
              if (!this.scene.isActive()) return;
              if (i % 3 === 0) this.soundMgr.playSlash(3);
              if (i % 6 === 0) this.spawnGlitchEffect();
              this.spawnBouncingFirework(
                this.playerX + Phaser.Math.Between(-90, 90),
                this.playerCenterY - Phaser.Math.Between(35, 130),
                22,
                2
              );
            });
          }
        },
      },
      () => {
        this.isAttacking = false;
        this.isInvulnerable = false;
      }
    );
  }

  /** 火花大招 Beat 2 彩色滾動直播彈幕特效 */
  private spawnLivestreamDanmaku(): void {
    const msgs = [
      '好活當賞！！',
      '+999 讚！',
      '紅紅火火！！',
      '阿哈時刻降臨！',
      '火花大人看鏡頭～',
      '233333333',
      '百花齊放！勝者獨享！',
      '前方高能煙火預警！',
    ];
    const colors = ['#fef08a', '#fb7185', '#ffffff', '#facc15', '#fda4af'];
    const w = this.scale.width;

    msgs.forEach((text, i) => {
      this.time.delayedCall(i * 95, () => {
        if (!this.scene.isActive()) return;
        const y = 110 + (i % 4) * 58 + Phaser.Math.Between(-12, 12);
        const dm = this.add
          .text(w + 40, y, text, {
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
            fontSize: `${Phaser.Math.Between(20, 28)}px`,
            fontStyle: 'bold',
            color: colors[i % colors.length],
            stroke: '#18181b',
            strokeThickness: 5,
          })
          .setScrollFactor(0)
          .setDepth(26)
          .setAlpha(0.92);

        this.tweens.add({
          targets: dm,
          x: -260,
          duration: Phaser.Math.Between(1100, 1500),
          ease: 'Linear',
          onComplete: () => dm.destroy(),
        });
      });
    });
  }

  /** 火花專屬：五彩紙屑（Confetti）爆發 */
  private spawnConfettiBurst(x: number, y: number, count = 16): void {
    const colors = [0xef4444, 0xfb7185, 0xfacc15, 0xffffff, 0x38bdf8];
    for (let i = 0; i < count; i++) {
      const c = this.add
        .rectangle(
          x + Phaser.Math.Between(-24, 24),
          y + Phaser.Math.Between(-16, 16),
          Phaser.Math.Between(6, 11),
          Phaser.Math.Between(4, 7),
          colors[i % colors.length],
          0.95
        )
        .setDepth(24);
      const angle = Phaser.Math.FloatBetween(-Math.PI, 0);
      const dist = Phaser.Math.Between(65, 190);
      this.tweens.add({
        targets: c,
        x: c.x + Math.cos(angle) * dist,
        y: c.y + Math.sin(angle) * dist + Phaser.Math.Between(40, 130),
        angle: Phaser.Math.Between(-360, 360),
        alpha: 0,
        duration: Phaser.Math.Between(520, 880),
        ease: 'Cubic.easeOut',
        onComplete: () => c.destroy(),
      });
    }
  }

  /** 火花專屬：霓虹故障藝術掃描線（Glitch Bars） */
  private spawnGlitchEffect(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const colors = [0xfb7185, 0xfacc15, 0x22d3ee, 0xef4444];
    for (let i = 0; i < 6; i++) {
      const bar = this.add
        .rectangle(
          Phaser.Math.Between(0, w),
          Phaser.Math.Between(60, h - 60),
          Phaser.Math.Between(140, 420),
          Phaser.Math.Between(3, 10),
          colors[i % colors.length],
          0.65
        )
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(27);
      this.tweens.add({
        targets: bar,
        x: bar.x + Phaser.Math.Between(-120, 120),
        alpha: 0,
        duration: Phaser.Math.Between(90, 180),
        onComplete: () => bar.destroy(),
      });
    }
  }

  /** 火花專屬：頭頂快閃禮物標籤 */
  private spawnPopTag(x: number, y: number, text: string, color: string): void {
    const tag = this.add
      .text(x, y, text, {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color,
        stroke: '#18181b',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(28);
    this.tweens.add({
      targets: tag,
      y: y - 48,
      alpha: 0,
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => tag.destroy(),
    });
  }

  /** 火花專屬：拋物線彈跳煙火炸彈（弧線升空→撞敵／撞地彈跳爆開彩紙） */
  private spawnBouncingFirework(startX: number, startY: number, damage: number, breakDmg: number): void {
    const tx =
      this.enemy.state !== 'dead'
        ? this.enemy.sprite.x + Phaser.Math.Between(-60, 60)
        : this.playerX + this.facing * Phaser.Math.Between(140, 320);
    const ty = this.GROUND_Y - Phaser.Math.Between(24, 72);

    const bomb = this.add
      .image(startX, startY, 'vfx_huohua_sword')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.22)
      .setDepth(17);

    const midX = (startX + tx) / 2;
    const peakY = Math.min(startY, ty) - Phaser.Math.Between(110, 210);
    const dur = Phaser.Math.Between(260, 380);

    // Parabolic X + Y arc via tween counter
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: dur,
      onUpdate: (tw) => {
        if (!bomb.active) return;
        const t = tw.getValue() ?? 0;
        const inv = 1 - t;
        const nx = inv * inv * startX + 2 * inv * t * midX + t * t * tx;
        const ny = inv * inv * startY + 2 * inv * t * peakY + t * t * ty;
        bomb.setRotation(Math.atan2(ny - bomb.y, nx - bomb.x));
        bomb.setPosition(nx, ny);
      },
      onComplete: () => {
        if (!bomb.active) return;
        bomb.destroy();
        if (!this.scene.isActive()) return;
        this.spawnHitSpark(tx, ty, this.facing, false);
        this.spawnHuohuaFireworkBlast(tx, ty, 0.85);
        this.spawnConfettiBurst(tx, ty, 5);
        if (this.enemy.state !== 'dead' && Math.abs(this.enemy.sprite.x - tx) <= 135) {
          this.applyHitToEnemy(damage, breakDmg, this.facing * 45, -75, 15);
        }
      },
    });
  }

  /** 火花專屬：22 FPS 4 幀愛心星芒煙火綻放（ADD 疊加，隨機縮放與旋轉角度） */
  private spawnHuohuaFireworkBlast(x: number, y: number, scaleMult = 1): void {
    if (!this.textures.exists('vfx_huohua_firework_blast')) return;
    const jx = x + Phaser.Math.Between(-24, 24);
    const jy = y + Phaser.Math.Between(-24, 24);
    const s = Phaser.Math.FloatBetween(0.65, 1.15) * scaleMult;
    const fx = this.add
      .sprite(jx, jy, 'vfx_huohua_firework_blast', 0)
      .setScale(s)
      .setAngle(Phaser.Math.Between(-25, 25))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(17);
    fx.play('vfx_huohua_firework_blast_anim');
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
  }

  /** 火花專屬：正上方垂直重拍砸地的巨型黑白兔頭拍手煙火柱（與清宵斜劈巨劍徹底區隔） */
  private spawnVerticalHuohuaHammer(targetX: number): void {
    const pillar = this.add
      .image(targetX, -40, 'vfx_huohua_giant_sword')
      .setOrigin(0.5, 1.0)
      .setScale(0.86)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(18);

    this.tweens.add({
      targets: pillar,
      y: this.GROUND_Y + 14,
      duration: 180,
      ease: 'Expo.easeIn',
      onComplete: () => {
        this.spawnHuohuaFireworkBlast(targetX, this.GROUND_Y - 70, 1.6);
        this.tweens.add({
          targets: pillar,
          scaleX: 0.96,
          scaleY: 0.82,
          yoyo: true,
          duration: 130,
          repeat: 2,
          onComplete: () => {
            this.tweens.add({
              targets: pillar,
              alpha: 0,
              scaleX: 1.18,
              delay: 280,
              duration: 520,
              ease: 'Cubic.easeOut',
              onComplete: () => pillar.destroy(),
            });
          },
        });
      },
    });
  }

  /** 火花終結技：《萬我狂歡，鏡頭不要停》— 雙側舞台聚光燈＋彩色彈幕＋四面八方彈跳煙火＋正上方巨型兔頭重拍＋彩紙雨 */
  private performHuohuaUltimate(): void {
    this.autoFaceNearestEnemy();
    const now = this.time.now;
    this.energy = 0;
    this.isDashing = false;
    this.isAttacking = true;
    this.isInvulnerable = true;
    this.punchline = Math.min(20, this.punchline + 2);
    this.sparkPoint = Math.min(4, this.sparkPoint + 2);
    this.ultHoverUntil = now + 2550;

    // Beat 1: Cut-in locked on F0
    this.setHeroStaticFrame('ult', 0);
    this.soundMgr.playUltimate();
    this.game.events.emit(
      'hud:cutin',
      '萬我狂歡，鏡頭不要停',
      '花花世界迷人眼，今天也要像火花一樣耀眼哦～',
      'cutin_huohua_ult'
    );
    this.triggerHitstop(720);
    this.cameras.main.flash(300, 255, 140, 180);

    // Carnival crimson stage backdrop + sweeping dual neon spotlights
    const stageVeil = this.add
      .rectangle(
        this.cameras.main.scrollX + this.scale.width / 2,
        this.cameras.main.scrollY + this.scale.height / 2,
        this.scale.width + 600,
        this.scale.height + 400,
        0x260616,
        0.6
      )
      .setDepth(5)
      .setScrollFactor(0);

    const leftSpot = this.add
      .triangle(0, 0, 0, 0, 260, 780, -40, 780, 0xfb7185, 0.22)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(6);
    const rightSpot = this.add
      .triangle(this.scale.width, 0, 0, 0, 40, 780, -260, 780, 0xfacc15, 0.22)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(6);

    this.tweens.add({ targets: leftSpot, angle: -24, yoyo: true, repeat: 2, duration: 550 });
    this.tweens.add({ targets: rightSpot, angle: 24, yoyo: true, repeat: 2, duration: 550 });
    this.tweens.add({
      targets: [stageVeil, leftSpot, rightSpot],
      alpha: 0,
      delay: 2400,
      duration: 480,
      onComplete: () => {
        stageVeil.destroy();
        leftSpot.destroy();
        rightSpot.destroy();
      },
    });

    const getEnemyTargetX = () =>
      this.enemy.state !== 'dead' ? this.enemy.sprite.x : this.playerX + this.facing * 260;

    // Beat 2 (0.74s): F1 Livestream host + Danmaku flood + chaotic multi-angle bouncing firework carnival!
    this.time.delayedCall(740, () => {
      if (!this.scene.isActive()) return;
      this.setHeroStaticFrame('ult', 1);
      this.spawnLivestreamDanmaku();
      this.spawnGlitchEffect();
      this.spawnConfettiBurst(this.playerX, this.playerCenterY - 60, 24);
    });

    this.time.delayedCall(1050, () => {
      if (!this.scene.isActive()) return;
      this.soundMgr.playSwordSummon();
      const tx = getEnemyTargetX();
      // Chaotic bouncing fireworks raining from left, top, and right around the enemy (NOT a neat sword row!)
      for (let i = 0; i < 12; i++) {
        this.time.delayedCall(i * 55, () => {
          if (!this.scene.isActive()) return;
          if (i % 3 === 0) this.soundMgr.playSlash(3);
          const launchX = tx + Phaser.Math.Between(-320, 320);
          const launchY = this.GROUND_Y - Phaser.Math.Between(240, 380);
          this.spawnBouncingFirework(launchX, launchY, 30, 7);
        });
      }
    });

    // Beat 3 (1.65s): F2 Climax downward smash + vertical colossal Bunny-Clapper Firework Pillar slam!
    this.time.delayedCall(1650, () => {
      if (!this.scene.isActive()) return;
      this.setHeroStaticFrame('ult', 2);
      this.spawnGlitchEffect();
    });

    this.time.delayedCall(2000, () => {
      if (!this.scene.isActive()) return;
      this.spawnVerticalHuohuaHammer(getEnemyTargetX());
    });

    this.time.delayedCall(2180, () => {
      if (!this.scene.isActive()) return;
      const tx = getEnemyTargetX();
      this.soundMgr.playBreak();
      this.cameras.main.flash(260, 255, 190, 200);
      this.cameras.main.shake(340, 0.022);
      this.cameraZoomPunch(1.14, 160);
      this.spawnGoldenRuneCircle(tx, this.GROUND_Y - 6, 1.35);
      this.spawnGiantSwordQiAura(tx, this.GROUND_Y, 920);
      this.spawnGroundDust(tx, this.GROUND_Y, 12, 115);
      this.spawnConfettiBurst(tx, this.GROUND_Y - 60, 34);
      const effectivePunchline = Math.min(10, this.punchline);
      const elationMult = 1 + effectivePunchline * 0.08;
      this.checkMeleeHit(460, Math.round(175 * elationMult), 58, this.facing * 260, -320, 140);

      // 天賦《幕後花手》：持有好活當賞時追加全屏歡愉煙火追擊
      if (this.certifiedBanger) {
        for (let b = 0; b < 5; b++) {
          this.time.delayedCall(b * 60, () => {
            if (!this.scene.isActive()) return;
            const bx = tx + Phaser.Math.Between(-65, 65);
            const by = this.GROUND_Y - Phaser.Math.Between(30, 100);
            this.spawnHitSpark(bx, by, this.facing, true);
            this.spawnHuohuaFireworkBlast(bx, by, 0.95);
            this.spawnConfettiBurst(bx, this.GROUND_Y - 70, 6);
            this.checkMeleeHit(460, 18, 6, this.facing * 60, -80, 15);
          });
        }
      }
    });

    // Beat 4 (2.28s): F3 V-sign curtain call
    this.time.delayedCall(2280, () => {
      if (!this.scene.isActive()) return;
      this.setHeroStaticFrame('ult', 3);
      this.spawnConfettiBurst(this.playerX, this.playerCenterY - 40, 16);
    });

    this.time.delayedCall(2550, () => {
      this.isAttacking = false;
      this.isInvulnerable = false;
    });
  }

  private updateSurfSword(now: number, onFloor: boolean): void {
    const isQingxiao = this.activeCharId === 'qingxiao';
    const active =
      isQingxiao &&
      (!onFloor || this.isDashing || now < this.spiritActiveUntil || now < this.ultHoverUntil);
    this.surfSword.setVisible(active);
    if (!active) return;

    this.surfSword.setPosition(this.playerBody.center.x, this.playerBody.bottom - 2);
    this.surfSword.setFlipX(this.facing < 0);
    const tilt = Phaser.Math.Clamp(this.playerBody.velocity.y * 0.015, -10, 12);
    this.surfSword.setAngle(this.facing * tilt);
  }

  private spawnGuqinStringsVfx(x: number, y: number): void {
    // Position graphics at (x, y) and draw in local coords so scaleY expands in-place instead of shooting downward
    const g = this.add.graphics({ x, y }).setDepth(16).setBlendMode(Phaser.BlendModes.ADD);
    for (let i = -2; i <= 2; i++) {
      const yOff = i * 9;
      g.lineStyle(i === 0 ? 3 : 1.8, i % 2 === 0 ? 0xfef08a : 0x5eead4, 0.92);
      g.beginPath();
      g.moveTo(-72, yOff - 10);
      g.lineTo(72, yOff + 10);
      g.strokePath();
    }
    this.tweens.add({
      targets: g,
      alpha: 0,
      scaleY: 1.35,
      duration: 320,
      ease: 'Cubic.easeOut',
      onComplete: () => g.destroy(),
    });
  }

  /** Hand-painted vertical colossal jade greatsword (origin at blade tip 0.5, 1.0) */
  private spawnVerticalTianJunSword(targetX: number): void {
    const sword = this.add
      .image(targetX, -60, 'vfx_qingxiao_giant_sword')
      .setOrigin(0.5, 1.0)
      .setScale(0.72)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(18);

    this.tweens.add({
      targets: sword,
      y: this.GROUND_Y + 10,
      duration: 160,
      ease: 'Expo.easeIn',
      onComplete: () => {
        // Impact hold: keep giant sword embedded & pulsing in the ground before dissolving
        this.tweens.add({
          targets: sword,
          scaleX: 0.78,
          scaleY: 0.7,
          yoyo: true,
          duration: 120,
          repeat: 2,
          onComplete: () => {
            this.tweens.add({
              targets: sword,
              alpha: 0,
              scaleX: 0.95,
              delay: 220,
              duration: 520,
              ease: 'Cubic.easeOut',
              onComplete: () => sword.destroy(),
            });
          },
        });
      },
    });
  }

  /** Hand-painted diagonal colossal ultimate weapon plunging from the exact behind-head origin */
  private spawnColossalUltimateSword(startX: number, startY: number, targetX: number): void {
    const endX = targetX + this.facing * 18;
    const endY = this.GROUND_Y + 14;

    const sword = this.add
      .image(startX, startY, `vfx_${this.activeCharId}_giant_sword`)
      .setOrigin(0.5, 1.0)
      .setScale(0.9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(18);

    // Texture points straight down (+90deg), rotate to align with straight diagonal plunge vector
    const angle = Math.atan2(endY - startY, endX - startX) - Math.PI / 2;
    sword.setRotation(angle);

    this.tweens.add({
      targets: sword,
      x: endX,
      y: endY,
      duration: 180,
      ease: 'Expo.easeIn',
      onComplete: () => {
        // Hold embedded in the ground with radiant pulse for ~0.85s, then dissolve smoothly
        this.tweens.add({
          targets: sword,
          scaleX: 0.98,
          scaleY: 0.88,
          yoyo: true,
          duration: 140,
          repeat: 2,
          onComplete: () => {
            this.tweens.add({
              targets: sword,
              alpha: 0,
              scaleX: 1.15,
              delay: 300,
              duration: 580,
              ease: 'Cubic.easeOut',
              onComplete: () => sword.destroy(),
            });
          },
        });
      },
    });
  }

  /** Hand-painted magic rune circle (true horizontal perspective spin via squashed container) */
  private spawnGoldenRuneCircle(
    x: number,
    y: number,
    scale = 1.0,
    squashed = true,
    holdMs = 480,
    depth?: number,
    peakAlpha = 0.9
  ): void {
    const resolvedDepth = depth ?? (squashed ? 8 : 15);
    const container = this.add
      .container(x, y)
      .setDepth(resolvedDepth)
      .setScale(0.2 * scale, squashed ? 0.055 * scale : 0.2 * scale)
      .setAlpha(peakAlpha);

    const ring = this.add
      .image(0, 0, `vfx_${this.activeCharId}_rune_ring`)
      .setBlendMode(Phaser.BlendModes.ADD);
    container.add(ring);

    // Spin the inner ring continuously while the outer container keeps perspective flat on the floor
    this.tweens.add({
      targets: ring,
      angle: 110,
      duration: Math.max(660, holdMs + 420),
      ease: 'Linear',
    });

    this.tweens.add({
      targets: container,
      scaleX: 0.85 * scale,
      scaleY: (squashed ? 0.23 : 0.85) * scale,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: container,
          alpha: 0,
          scaleX: 1.05 * scale,
          scaleY: (squashed ? 0.28 : 1.02) * scale,
          delay: Math.max(0, holdMs - 240),
          duration: 420,
          onComplete: () => container.destroy(),
        });
      },
    });
  }

  /** 「護體劍光」環身陣紋：以清宵自身為中心的半透明旋轉法陣＋3 把繞身飛劍軌道 */
  private ensureSpiritOrb(): void {
    if (this.spiritOrb) return;
    // Soft rotating Bagua protective rune ring centered around Qingxiao's body (behind sprite)
    this.spiritRingBack = this.add
      .image(this.playerX, this.playerCenterY, 'vfx_qingxiao_rune_ring')
      .setScale(0.32)
      .setAlpha(0.45)
      .setTint(0x99f6e4)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9);

    const container = this.add.container(this.playerX, this.playerCenterY);
    container.setDepth(12);

    this.spiritBlades = [];
    for (let i = 0; i < 3; i++) {
      const blade = this.add
        .image(0, 0, 'vfx_qingxiao_sword')
        .setScale(0.15)
        .setAlpha(0.88)
        .setTint(i === 0 ? 0xfef08a : 0xbae6fd)
        .setBlendMode(Phaser.BlendModes.ADD);
      container.add(blade);
      this.spiritBlades.push(blade);
    }

    this.spiritOrb = container;
  }

  private updateSpiritCompanion(now: number, delta: number): void {
    if (now >= this.spiritActiveUntil) {
      if (this.spiritOrb) {
        this.spiritOrb.destroy();
        this.spiritOrb = null;
        this.spiritBlades = [];
      }
      if (this.spiritRingBack) {
        this.spiritRingBack.destroy();
        this.spiritRingBack = null;
      }
      if (this.immortalAuraSprite.visible) {
        this.immortalAuraSprite.setVisible(false);
      }
      if (this.immortalFxActive) {
        this.playerSprite.postFX?.clear();
        this.immortalFxActive = false;
      }
      return;
    }

    this.ensureSpiritOrb();
    if (!this.spiritOrb) return;

    // WebGL silver-white hair & body transformation + refined outer silver-jade halo (~75% intensity)
    if (this.playerSprite.postFX && !this.immortalFxActive) {
      const cm = this.playerSprite.postFX.addColorMatrix();
      cm.saturate(-0.58, false);
      cm.brightness(1.22, true);
      this.playerSprite.postFX.addGlow(0xe0f2fe, 1.6, 0, false, 0.12, 8);
      this.immortalFxActive = true;
    }

    this.spiritBobPhase += delta * 0.0045;

    // Sync additive silver-white luminous overlay sprite (visible on both WebGL & Canvas)
    this.immortalAuraSprite
      .setVisible(true)
      .setPosition(this.playerSprite.x, this.playerSprite.y)
      .setFlipX(this.playerSprite.flipX)
      .setFrame(this.playerSprite.frame.name)
      .setAlpha(0.14 + Math.sin(this.spiritBobPhase * 1.6) * 0.05);

    // Rising silver-white spirit motes around Qingxiao
    this.immortalMoteTimer -= delta;
    if (this.immortalMoteTimer <= 0) {
      this.immortalMoteTimer = 130;
      const mx = this.playerX + Phaser.Math.Between(-36, 36);
      const my = this.playerBody.bottom - Phaser.Math.Between(12, 110);
      const mote = this.add
        .circle(mx, my, Phaser.Math.Between(2, 4), Math.random() > 0.35 ? 0xf8fafc : 0xbae6fd, 0.65)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(12);
      this.tweens.add({
        targets: mote,
        y: my - Phaser.Math.Between(36, 68),
        x: mx + Phaser.Math.Between(-14, 14),
        alpha: 0,
        scale: 0.2,
        duration: 480,
        ease: 'Cubic.easeOut',
        onComplete: () => mote.destroy(),
      });
    }

    // Center protective Bagua ring directly around Qingxiao's body
    if (this.spiritRingBack) {
      this.spiritRingBack
        .setPosition(this.playerX, this.playerCenterY - 4)
        .setAngle(this.spiritRingBack.angle + delta * 0.055)
        .setAlpha(0.38 + Math.sin(this.spiritBobPhase * 1.4) * 0.08);
    }

    // Orbit 3 protective Yunlang spirit swords around her torso
    this.spiritOrb.setPosition(this.playerX, this.playerCenterY - 6);
    this.spiritBlades.forEach((blade, idx) => {
      const a = this.spiritBobPhase * 1.35 + (idx * Math.PI * 2) / 3;
      const rx = Math.cos(a) * 58;
      const ry = Math.sin(a) * 28;
      blade.setPosition(rx, ry);
      blade.setRotation(a + Math.PI / 2);
      blade.setAlpha(0.55 + (Math.sin(a) + 1) * 0.2);
    });
  }

  private fireSpiritCompanionSword(): void {
    if (!this.spiritOrb) return;
    this.spawnRingVfx(this.playerX, this.playerCenterY, 0x5eead4);
    // Launch 2 synchronized homing spirit swords from the body-centered protective sword aura
    const yOffsets = [-22, 18];
    yOffsets.forEach((yo, idx) => {
      this.time.delayedCall(idx * 65, () => {
        if (!this.scene.isActive() || !this.spiritOrb) return;
        this.spawnFlyingSword(
          this.playerX + this.facing * 26,
          this.playerCenterY + yo,
          this.facing * 680,
          yo * 2.5,
          true,
          26,
          8,
          20,
          0xffffff,
          0.26
        );
      });
    });
  }

  /** 變奏入場鉤子：改韻易調（預留供 Milestone 2 雙人切人呼叫，入場回復 30 點劍韻） */
  public triggerIntroSkill(): void {
    this.autoFaceNearestEnemy();
    this.playHeroAnim('skill1', 0);
    this.soundMgr.playSwordSummon();
    this.game.events.emit('hud:banner', '變奏・改韻易調');
    this.spawnJadeInkSlash(this.playerX + this.facing * 70, this.playerCenterY, 0x5eead4, 1.35, -15);
    this.checkMeleeHit(190, 65, 22, this.facing * 160, -240, 60);
    this.swordSoul = Math.min(100, this.swordSoul + 30);
    this.energy = Math.min(this.maxEnergy, this.energy + 15);
  }

  /** 延奏退場鉤子：弦歌不絕（中途切人依官方規則立即中斷曇體仙身） */
  public triggerOutroSkill(): void {
    this.spiritActiveUntil = 0;
    this.heartSwordIntent = 0;
    this.autoFaceNearestEnemy();
    this.soundMgr.playSwordSummon();
    this.game.events.emit('hud:banner', '延奏・弦歌不絕');
    this.spawnGuqinStringsVfx(this.playerX + this.facing * 50, this.playerCenterY);
    this.spawnGoldenRuneCircle(this.playerX + this.facing * 80, this.GROUND_Y - 6, 0.85);
    this.checkMeleeHit(220, 85, 24, this.facing * 120, -100, 65);
  }

  /** Hand-painted flying projectile (Yunlang sword for Qingxiao / Clapper rocket for Huohua) */
  private spawnFlyingSword(
    x: number,
    y: number,
    vx: number,
    vy: number,
    homing: boolean,
    damage: number,
    toughnessDamage: number,
    hitstopMs: number,
    tint: number,
    scale: number
  ): void {
    const sprite = this.add
      .image(x, y, `vfx_${this.activeCharId}_sword`)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(16)
      .setScale(scale)
      .setRotation(Math.atan2(vy, vx));

    if (tint !== 0xffffff) {
      sprite.setTint(tint);
    }

    this.projectiles.push({
      gfx: sprite,
      vx,
      vy,
      homing,
      damage,
      toughnessDamage,
      hitstopMs,
      lifeMs: 1100,
      hasHit: false,
    });
  }

  private updateProjectiles(delta: number): void {
    const dt = delta / 1000;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.lifeMs -= delta;

      if (p.homing && this.enemy.state !== 'dead' && !p.hasHit) {
        const dx = this.enemy.sprite.x - p.gfx.x;
        const dy = this.enemy.sprite.y - p.gfx.y;
        const desiredAngle = Math.atan2(dy, dx);
        const speed = Math.hypot(p.vx, p.vy) || 620;
        const curAngle = Math.atan2(p.vy, p.vx);
        const newAngle = Phaser.Math.Angle.RotateTo(curAngle, desiredAngle, 0.16);
        p.vx = Math.cos(newAngle) * speed;
        p.vy = Math.sin(newAngle) * speed;
      }

      p.gfx.x += p.vx * dt;
      p.gfx.y += p.vy * dt;
      p.gfx.setRotation(Math.atan2(p.vy, p.vx));

      if (p.gfx.y >= this.GROUND_Y - 6 && p.vy > 0) {
        this.spawnRingVfx(p.gfx.x, this.GROUND_Y - 6, 0x5eead4);
        p.lifeMs = 0;
      }

      if (!p.hasHit && this.enemy.state !== 'dead') {
        const dist = Phaser.Math.Distance.Between(
          p.gfx.x,
          p.gfx.y,
          this.enemy.sprite.x,
          this.enemy.sprite.y
        );
        if (dist <= 68) {
          p.hasHit = true;
          this.applyHitToEnemy(
            p.damage,
            p.toughnessDamage,
            Math.sign(p.vx || this.facing) * 70,
            -40,
            p.hitstopMs
          );
          this.spawnRingVfx(p.gfx.x, p.gfx.y, 0x99f6e4);
          p.lifeMs = 0;
        }
      }

      if (p.lifeMs <= 0) {
        p.gfx.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private checkMeleeHit(
    range: number,
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number
  ): boolean {
    if (this.enemy.state === 'dead') return false;
    const dx = this.enemy.sprite.x - this.playerX;
    const dy = Math.abs(this.enemy.sprite.y - this.playerCenterY);

    if (Math.abs(dx) <= range && dy <= 155) {
      this.applyHitToEnemy(damage, toughnessDamage, kbX, kbY, hitstopMs);
      return true;
    }
    return false;
  }

  private applyHitToEnemy(
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number
  ): void {
    const teamMult = this.time.now < this.outroBuffUntil ? this.outroDmgMult : 1;
    const boosted = Math.round(damage * teamMult);
    const isParry = this.enemy.isParryable();
    const result = this.enemy.takeHit(
      isParry ? Math.round(boosted * 1.6) : boosted,
      isParry ? 50 : toughnessDamage,
      kbX,
      kbY,
      isParry
    );

    this.combo += 1;
    this.comboResetTimer = 3200;
    this.energy = Math.min(this.maxEnergy, this.energy + (isParry ? 25 : 7));

    const hitDir = Math.sign(kbX || this.facing) || 1;
    const isHeavy = isParry || result.broke || hitstopMs >= 65;
    this.spawnHitSpark(this.enemy.sprite.x, this.enemy.sprite.y - 14, hitDir, isHeavy);

    if (isParry) {
      this.soundMgr.playParry();
      this.triggerHitstop(140);
      this.cameras.main.shake(180, 0.014);
      this.cameraZoomPunch(1.12, 130);
      this.game.events.emit('hud:banner', '彈刀成功！PARRY!');
    } else if (result.broke) {
      this.soundMgr.playBreak();
      this.triggerHitstop(140);
      this.cameras.main.shake(200, 0.015);
      this.cameraZoomPunch(1.12, 130);
      this.game.events.emit('hud:banner', '韌性擊破！BREAK!');
    } else {
      this.soundMgr.playHit(hitstopMs >= 65);
      if (hitstopMs > 0) this.triggerHitstop(hitstopMs);
      this.cameras.main.shake(65, 0.004);
      if (hitstopMs >= 60) {
        this.cameraZoomPunch(1.06, 95);
      }
    }
  }

  private onEnemyStrike(): void {
    if (this.isInvulnerable || this.enemy.state === 'dead') return;
    const dist = Phaser.Math.Distance.Between(
      this.playerX,
      this.playerCenterY,
      this.enemy.sprite.x,
      this.enemy.sprite.y
    );
    if (dist < 145) {
      const hasSwordShield = this.activeCharId === 'qingxiao' && this.time.now < this.spiritActiveUntil;
      const hasStreamArmor = this.activeCharId === 'huohua' && this.livestreamActive;
      const hasSuperArmor = hasSwordShield || hasStreamArmor;
      const incoming = hasSwordShield ? Math.round(85 * 0.4) : hasStreamArmor ? Math.round(85 * 0.6) : 85;
      this.hp = Math.max(100, this.hp - incoming);
      this.soundMgr.playHit(!hasSuperArmor);
      this.playerSprite.setTintFill(hasSwordShield ? 0x5eead4 : hasStreamArmor ? 0xfb7185 : 0xff4d6d);
      this.cameras.main.shake(hasSuperArmor ? 60 : 120, hasSuperArmor ? 0.005 : 0.01);
      const pushDir = this.playerX >= this.enemy.sprite.x ? 1 : -1;
      this.spawnHitSpark(this.playerX, this.playerCenterY - 12, pushDir, !hasSuperArmor);

      this.time.delayedCall(90, () => {
        if (this.playerSprite.active) this.playerSprite.clearTint();
      });

      // Super armor during 曇體仙身 護體劍光 or 火花火星花連線: no hurt-stun interruption!
      if (!hasSuperArmor) {
        this.isHurt = true;
        this.isAttacking = false;
        this.isDashing = false;
        this.playerBody.setVelocity(pushDir * 220, -140);
        this.spawnGroundDust(this.playerX, this.GROUND_Y, 7, 56);
        this.playHeroAnim('hurt', 0, undefined, () => {
          this.isHurt = false;
        });
      }
    }
  }

  /** Layer 4 Combat Juice: crisp camera zoom punch (1.0 -> peakZoom -> 1.0) */
  private cameraZoomPunch(peakZoom = 1.08, holdMs = 130): void {
    const cam = this.cameras.main;
    this.tweens.killTweensOf(cam);
    this.tweens.add({
      targets: cam,
      zoom: peakZoom,
      duration: 75,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: cam,
          zoom: 1,
          delay: holdMs,
          duration: 240,
          ease: 'Cubic.easeInOut',
        });
      },
    });
  }

  /** Layer 4 Combat Juice: high-visibility directional impact sparks + additive cross-flare */
  private spawnHitSpark(x: number, y: number, dirX: number, heavy = false): void {
    // Bright impact core flash
    const core = this.add
      .circle(x, y, heavy ? 22 : 13, heavy ? 0xfef08a : 0xffffff, 0.9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(23);
    this.tweens.add({
      targets: core,
      scale: 2.1,
      alpha: 0,
      duration: heavy ? 170 : 120,
      ease: 'Cubic.easeOut',
      onComplete: () => core.destroy(),
    });

    const flare = this.add.graphics({ x, y }).setDepth(23).setBlendMode(Phaser.BlendModes.ADD);
    const r = heavy ? 58 : 38;
    flare.lineStyle(heavy ? 5 : 3.2, heavy ? 0xfef08a : 0xe0f2fe, 1);
    flare.beginPath();
    flare.moveTo(-r, 0);
    flare.lineTo(r, 0);
    flare.moveTo(0, -r * 0.85);
    flare.lineTo(0, r * 0.85);
    flare.strokePath();
    flare.setAngle(Phaser.Math.Between(-25, 25));

    this.tweens.add({
      targets: flare,
      scaleX: 1.55,
      scaleY: 0.35,
      alpha: 0,
      duration: heavy ? 220 : 160,
      ease: 'Cubic.easeOut',
      onComplete: () => flare.destroy(),
    });

    const count = heavy ? 14 : 8;
    for (let i = 0; i < count; i++) {
      const angle = (dirX > 0 ? 0 : Math.PI) + Phaser.Math.FloatBetween(-0.95, 0.95);
      const dist = Phaser.Math.Between(heavy ? 70 : 44, heavy ? 165 : 105);
      const color = i % 2 === 0 ? 0xfef08a : 0x5eead4;
      const spark = this.add
        .rectangle(x, y, heavy ? 24 : 16, heavy ? 4.5 : 3, color, 1)
        .setRotation(angle)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(23);

      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        scaleX: 0.15,
        alpha: 0,
        duration: Phaser.Math.Between(200, 320),
        ease: 'Cubic.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }

  /** Layer 4 Combat Juice: clear ink-mist ground dust puffs for takeoff, landing, dash, and slams */
  private spawnGroundDust(x: number, y: number, count = 7, spread = 68): void {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const puff = this.add
        .circle(
          x + Phaser.Math.Between(-20, 20),
          y - Phaser.Math.Between(4, 12),
          Phaser.Math.Between(9, 17),
          0xe2e8f0,
          0.58
        )
        .setDepth(14);

      this.tweens.add({
        targets: puff,
        x: puff.x + side * Phaser.Math.Between(26, spread),
        y: puff.y - Phaser.Math.Between(16, 44),
        scale: Phaser.Math.FloatBetween(1.5, 2.3),
        alpha: 0,
        duration: Phaser.Math.Between(300, 480),
        ease: 'Cubic.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  /** Layer 4 Combat Juice: sharp tapered painterly sword-qi needles, rising embers & wind rings around embedded giant sword */
  private spawnGiantSwordQiAura(x: number, groundY: number, durationMs = 900): void {
    const waves = Math.max(4, Math.floor(durationMs / 130));
    for (let w = 0; w < waves; w++) {
      this.time.delayedCall(w * 125, () => {
        if (!this.scene.isActive()) return;
        // 5 sharp tapered diamond sword-qi needles swirling upward (no blocky rectangles!)
        for (let i = 0; i < 5; i++) {
          const xOff = Phaser.Math.Between(-88, 88);
          const color = i % 2 === 0 ? 0xfef08a : 0x5eead4;
          const len = Phaser.Math.Between(42, 78);
          const wid = Phaser.Math.Between(3, 6);
          const needle = this.add.graphics({ x: x + xOff, y: groundY - 14 }).setDepth(20).setBlendMode(Phaser.BlendModes.ADD);
          needle.fillStyle(color, 0.88);
          needle.fillPoints(
            [
              new Phaser.Geom.Point(0, -len / 2),
              new Phaser.Geom.Point(wid, 0),
              new Phaser.Geom.Point(0, len / 2),
              new Phaser.Geom.Point(-wid, 0),
            ],
            true
          );
          needle.setAngle(Phaser.Math.Between(-16, 16));

          this.tweens.add({
            targets: needle,
            x: x - xOff * 0.45,
            y: groundY - Phaser.Math.Between(220, 380),
            scaleY: 1.4,
            scaleX: 0.45,
            alpha: 0,
            duration: Phaser.Math.Between(340, 480),
            ease: 'Cubic.easeOut',
            onComplete: () => needle.destroy(),
          });
        }

        // 4 bright rising spirit embers
        for (let e = 0; e < 4; e++) {
          const ex = x + Phaser.Math.Between(-95, 95);
          const ember = this.add
            .circle(ex, groundY - Phaser.Math.Between(8, 26), Phaser.Math.Between(2.5, 5), e % 2 === 0 ? 0xffffff : 0x7dd3fc, 0.92)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(20);
          this.tweens.add({
            targets: ember,
            x: ex + Phaser.Math.Between(-35, 35),
            y: groundY - Phaser.Math.Between(180, 340),
            scale: 0.2,
            alpha: 0,
            duration: Phaser.Math.Between(380, 560),
            ease: 'Cubic.easeOut',
            onComplete: () => ember.destroy(),
          });
        }

        // Sleek horizontal wind-pressure ring climbing up the blade
        const windRing = this.add
          .ellipse(x, groundY - 18, 175, 34, 0x5eead4, 0)
          .setStrokeStyle(3, w % 2 === 0 ? 0x5eead4 : 0xfef08a, 0.85)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(20);

        this.tweens.add({
          targets: windRing,
          y: groundY - Phaser.Math.Between(180, 290),
          scaleX: 1.75,
          scaleY: 1.2,
          alpha: 0,
          duration: 400,
          ease: 'Cubic.easeOut',
          onComplete: () => windRing.destroy(),
        });
      });
    }
  }

  private triggerPerfectDodge(now: number): void {
    this.energy = Math.min(this.maxEnergy, this.energy + 15);
    this.bulletTimeUntil = now + 1500;
    this.time.timeScale = 0.35;
    this.physics.world.timeScale = 0.35;
    this.soundMgr.playPerfectDodge();
    if (this.activeCharId === 'huohua') {
      if (this.enemy.state !== 'dead') {
        this.spawnBlockedBubble(this.enemy.sprite.x, this.enemy.sprite.y - 78);
      }
      this.game.events.emit('hud:banner', '極限閃避・拉黑！按 拍手 反轉劇本');
    } else {
      this.game.events.emit('hud:banner', '極限閃避！按 弦劍 反擊');
    }
  }

  /** 火花專屬：極限閃避／變奏入場【拉黑】敵人頭頂紅底白字氣泡 */
  private spawnBlockedBubble(x: number, y: number): void {
    const bubble = this.add
      .text(x, y, '🚫 已拉黑', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#dc2626',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setScale(0.6)
      .setDepth(24);
    this.tweens.add({
      targets: bubble,
      y: y - 42,
      scale: 1.08,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: bubble,
          y: y - 62,
          alpha: 0,
          delay: 750,
          duration: 320,
          onComplete: () => bubble.destroy(),
        });
      },
    });
  }

  /** 火花專屬 S2 歡愉技：霓虹故障警告橫幅 SIGNAL OVERLOAD! 99999+ */
  private spawnSignalOverloadBanner(): void {
    const cx = this.scale.width / 2;
    const cy = this.scale.height * 0.28;
    const warn = this.add
      .text(cx, cy, '⚡ SIGNAL OVERLOAD! 99999+ ⚡', {
        fontFamily: 'monospace, system-ui, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#fef08a',
        backgroundColor: '#be123c',
        stroke: '#000000',
        strokeThickness: 4,
        padding: { x: 18, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(28)
      .setScale(1.35);

    this.tweens.add({
      targets: warn,
      scale: 1,
      duration: 140,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: warn,
          alpha: 0.25,
          yoyo: true,
          repeat: 3,
          duration: 95,
          onComplete: () => {
            this.tweens.add({
              targets: warn,
              alpha: 0,
              scaleY: 0.1,
              duration: 180,
              onComplete: () => warn.destroy(),
            });
          },
        });
      },
    });
  }

  private triggerHitstop(ms: number): void {
    this.hitstopUntil = Math.max(this.hitstopUntil, this.time.now + ms);
  }

  private spawnJadeInkSlash(
    x: number,
    y: number,
    color: number,
    scale: number,
    angleDeg = 0
  ): void {
    const slashKey = `vfx_${this.activeCharId}_slash`;
    const vfx = this.add
      .sprite(x, y, slashKey, 0)
      .setDepth(16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setFlipX(this.facing < 0)
      .setScale(0.95 * scale)
      .setAngle(this.facing * angleDeg);

    if (this.activeCharId === 'qingxiao' && color === 0xfef08a) {
      vfx.setTint(0xfff3b0);
    }

    vfx.play(`${slashKey}_anim`);
    vfx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      vfx.destroy();
    });
  }

  private spawnRingVfx(x: number, y: number, color: number): void {
    const circle = this.add.circle(x, y, 20, color, 0.32).setDepth(14);
    circle.setStrokeStyle(3.5, color, 0.9);
    circle.setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: circle,
      scale: 3.2,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => circle.destroy(),
    });
  }

  private spawnGhostAfterimage(): void {
    const ghost = this.add
      .sprite(
        this.playerSprite.x,
        this.playerSprite.y,
        `hero_${this.activeCharId}`,
        this.playerSprite.frame.name
      )
      .setOrigin(0.5, this.FEET_ORIGIN_Y)
      .setScale(this.playerSprite.scaleX, this.playerSprite.scaleY)
      .setFlipX(this.playerSprite.flipX)
      .setTint(this.activeCharId === 'huohua' ? 0xfb7185 : 0x5eead4)
      .setAlpha(0.45)
      .setDepth(8);

    this.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 200,
      onComplete: () => ghost.destroy(),
    });
  }

  private createParallaxBackground(): void {
    const sky = this.add.graphics().setScrollFactor(0);
    sky.fillGradientStyle(0x0b0d1b, 0x0b0d1b, 0x1b223c, 0x2a1e38, 1);
    sky.fillRect(-400, -400, 3200, 2000);

    this.add.circle(960, 170, 68, 0xf8e9c8, 0.18).setScrollFactor(0.05);
    this.add.circle(960, 170, 44, 0xfff3d6, 0.35).setScrollFactor(0.05);

    const farMtn = this.add.graphics().setScrollFactor(0.2);
    farMtn.fillStyle(0x161c30, 1);
    for (let x = -100; x < 2600; x += 280) {
      farMtn.fillTriangle(x, this.GROUND_Y, x + 150, 290, x + 310, this.GROUND_Y);
    }

    const midPillars = this.add.graphics().setScrollFactor(0.45);
    midPillars.fillStyle(0x212740, 0.9);
    for (let x = 160; x < 2400; x += 420) {
      midPillars.fillRect(x, 240, 42, this.GROUND_Y - 240);
      midPillars.fillRect(x - 14, 228, 70, 18);
    }
  }

  private createGround(): void {
    this.ground = this.physics.add.staticGroup();
    const groundRect = this.add.rectangle(1200, this.GROUND_Y + 300, 2400, 600, 0x181c2b);
    groundRect.setStrokeStyle(3, 0x3f4b6e);
    this.physics.add.existing(groundRect, true);
    this.ground.add(groundRect);
  }

  /** Register namespaced animations (${charId}_${tag}) from Aseprite JSON + per-character animTimings */
  private registerCharacterAnims(charId: CharacterId): void {
    const texKey = `hero_${charId}`;
    const ase = this.cache.json.get(`ase_${charId}`) as {
      frames: Array<{ filename: string; duration: number }>;
      meta: { frameTags: Array<{ name: string; from: number; to: number }> };
    };
    if (!ase || !ase.meta?.frameTags) return;

    const timingsMap = charactersData[charId].animTimings as Record<string, number[]> | undefined;

    for (const tag of ase.meta.frameTags) {
      const animKey = `${charId}_${tag.name}`;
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
        repeat: tag.name === 'idle' || tag.name === 'run' ? -1 : 0,
      });
    }
  }

  /** Lock hero sprite directly to a specific keyframe index of an animation (used for 4-beat Ultimate sync) */
  private setHeroStaticFrame(key: HeroAnimKey, frameIdx: number): void {
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_UPDATE);
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.playerSprite.anims.stop();
    this.playerSprite.setScale(this.BASE_SCALE);
    const animKey = `${this.activeCharId}_${key}`;
    const anim = this.anims.get(animKey);
    if (!anim || anim.frames.length === 0) return;
    const clamped = Phaser.Math.Clamp(frameIdx, 0, anim.frames.length - 1);
    this.playerSprite.setFrame(anim.frames[clamped].textureFrame);
  }

  /** Play hero animation with optional 0-indexed Frame-Driven event hooks & onComplete callback */
  private playHeroAnim(
    key: HeroAnimKey,
    repeat: number,
    frameHooks?: Record<number, () => void>,
    onComplete?: () => void
  ): void {
    const namespaced = `${this.activeCharId}_${key}`;
    const fallback = `${this.activeCharId}_idle`;
    const resolved = this.anims.exists(namespaced) ? namespaced : fallback;
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_UPDATE);
    this.playerSprite.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.playerSprite.setScale(this.BASE_SCALE);

    const fired = new Set<number>();
    if (frameHooks) {
      this.playerSprite.on(
        Phaser.Animations.Events.ANIMATION_UPDATE,
        (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
          if (anim.key !== resolved) return;
          const idx = anim.frames.indexOf(frame);
          if (idx >= 0 && frameHooks[idx] && !fired.has(idx)) {
            fired.add(idx);
            frameHooks[idx]();
          }
        }
      );
    }

    if (onComplete) {
      this.playerSprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        onComplete();
      });
    }

    this.playerSprite.play({ key: resolved, repeat });

    if (frameHooks && frameHooks[0] && !fired.has(0)) {
      fired.add(0);
      frameHooks[0]();
    }
  }

  private emitHudSnapshot(): void {
    const now = this.time.now;
    const standbyId: CharacterId = this.activeCharId === 'qingxiao' ? 'huohua' : 'qingxiao';
    const standby = this.party[standbyId];
    const outroRemain = Math.max(0, this.outroBuffUntil - now);

    const snapshot: HudSnapshot = {
      activeCharId: this.activeCharId,
      activeName: this.charCfg.name,
      standbyCharId: standbyId,
      standbyName: charactersData[standbyId].name,
      standbyHp: standby.hp,
      standbyMaxHp: standby.maxHp,
      switchRemainMs: Math.max(0, this.switchReadyAt - now),
      hp: this.hp,
      maxHp: this.maxHp,
      energy: this.energy,
      maxEnergy: this.maxEnergy,
      s1RemainMs: Math.max(0, this.s1ReadyAt - now),
      s1TotalMs: this.s1CooldownMs,
      s2RemainMs: Math.max(0, this.s2ReadyAt - now),
      s2TotalMs: this.s2CooldownMs,
      spiritRemainMs: Math.max(0, this.spiritActiveUntil - now),
      qinHeart: this.qinHeart,
      swordSoul: this.swordSoul,
      heartSwordIntent: this.heartSwordIntent,
      tianQingBuff: this.tianQingBuff,
      punchline: this.punchline,
      sparkPoint: this.sparkPoint,
      livestreamActive: this.livestreamActive,
      trapStacks: this.trapStacks,
      certifiedBanger: this.certifiedBanger,
      outroBuffText: outroRemain > 0 ? this.outroBuffLabel : '',
      outroBuffRemainMs: outroRemain,
      hudLabels: {
        attackLabel: this.charCfg.hud.attackLabel,
        dashLabel: this.charCfg.hud.dashLabel,
        jumpLabel: this.charCfg.hud.jumpLabel,
        skill1Label: this.charCfg.hud.skill1Label,
        skill2Label: this.charCfg.hud.skill2Label,
        skill2ActiveLabel: this.charCfg.hud.skill2ActiveLabel,
        ultLabel: this.charCfg.hud.ultLabel,
      },
      combo: this.combo,
    };
    this.game.events.emit('hud:update', snapshot);
  }
}
