import Phaser from 'phaser';
import { InputManager, ActionName } from '../input/InputManager';
import { TestDummyEnemy } from '../entities/TestDummyEnemy';
import { SoundManager } from '../core/SoundManager';

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  s1RemainMs: number;
  s1TotalMs: number;
  s2RemainMs: number;
  s2TotalMs: number;
  spiritRemainMs: number;
  combo: number;
}

type HeroAnimKey =
  | 'idle'
  | 'run'
  | 'jump'
  | 'dash'
  | 'attack'
  | 'skill1'
  | 'skill2'
  | 'ult';

interface SpiritProjectile {
  gfx: Phaser.GameObjects.Container;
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
  private readonly GROUND_Y = 600;
  private readonly BASE_SCALE = 0.65;
  private readonly FEET_ORIGIN_Y = 232 / 256;

  private inputManager!: InputManager;
  private soundMgr = new SoundManager();

  // Decoupled fixed physics body + feet-anchored visual sprite
  private playerCollider!: Phaser.GameObjects.Rectangle;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerSprite!: Phaser.GameObjects.Sprite;

  private enemy!: TestDummyEnemy;
  private ground!: Phaser.Physics.Arcade.StaticGroup;

  // Qingxiao stats (from spec: maxHp 1000, moveSpeed 340, jumpForce 620)
  private hp = 1000;
  private readonly maxHp = 1000;
  private energy = 40;
  private readonly maxEnergy = 100;
  private combo = 0;
  private comboResetTimer = 0;

  private facing: 1 | -1 = 1;
  private jumpCount = 0;
  private isDashing = false;
  private isAttacking = false;
  private isInvulnerable = false;
  private attackComboStep = 0;
  private attackComboWindowUntil = 0;

  private s1ReadyAt = 0;
  private readonly s1CooldownMs = 6000;
  private s2ReadyAt = 0;
  private readonly s2CooldownMs = 12000;
  private dashReadyAt = 0;
  private readonly dashCooldownMs = 550;

  // S2: 曇體仙身 (8s duration) + 御劍飛行 underfoot sword
  private spiritActiveUntil = 0;
  private spiritOrb: Phaser.GameObjects.Container | null = null;
  private spiritBobPhase = 0;
  private surfSword: Phaser.GameObjects.Container | null = null;

  // Flying swords & projectiles
  private projectiles: SpiritProjectile[] = [];

  private hitstopUntil = 0;
  private bulletTimeUntil = 0;
  private ghostTimer = 0;

  private readonly animVisualScale: Record<HeroAnimKey, number> = {
    idle: 1.0,
    run: 1.0,
    jump: 1.0,
    dash: 1.0,
    attack: 1.0,
    skill1: 1.0,
    skill2: 1.0,
    ult: 1.0,
  };

  constructor() {
    super('BattleScene');
  }

  preload(): void {
    this.load.aseprite(
      'hero',
      'assets/characters/qingxiao/sprite-sheet-alpha.png',
      'assets/characters/qingxiao/aseprite.json'
    );
    this.load.spritesheet('vfx_qingxiao_slash', 'assets/vfx/qingxiao_slash.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.image('cutin_qingxiao_ult', 'assets/cutins/qingxiao_ult.png');
  }

  create(): void {
    this.input.addPointer(2);
    this.physics.world.setBounds(0, 0, 2400, this.GROUND_Y + 200);

    // Unlock Web Audio on first user interaction
    this.input.on('pointerdown', () => this.soundMgr.unlock());
    this.input.keyboard?.on('keydown', () => this.soundMgr.unlock());

    this.createParallaxBackground();
    this.createGround();

    this.anims.createFromAseprite('hero');
    if (!this.anims.exists('vfx_qingxiao_slash_anim')) {
      this.anims.create({
        key: 'vfx_qingxiao_slash_anim',
        frames: this.anims.generateFrameNumbers('vfx_qingxiao_slash', { start: 0, end: 3 }),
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

    // Visual sprite anchored at exact feet line (y = 232 / 256)
    this.playerSprite = this.add
      .sprite(420, this.GROUND_Y, 'hero')
      .setOrigin(0.5, this.FEET_ORIGIN_Y)
      .setScale(this.BASE_SCALE)
      .setDepth(10);

    this.surfSword = this.createSurfSword();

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

    this.scene.launch('HUDScene');
    this.emitHudSnapshot();
  }

  update(_time: number, delta: number): void {
    const now = this.time.now;
    this.inputManager.update(now);

    // Hitstop / Cut-in freeze
    if (now < this.hitstopUntil) {
      this.physics.world.pause();
      return;
    } else if (this.physics.world.isPaused) {
      this.physics.world.resume();
    }

    // Bullet time recovery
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
      this.jumpCount = 0;
    }

    // Combo decay
    if (this.combo > 0) {
      this.comboResetTimer -= delta;
      if (this.comboResetTimer <= 0) {
        this.combo = 0;
      }
    }

    // Sync visual sprite to physics body feet
    this.playerSprite.setPosition(this.playerBody.center.x, this.playerBody.bottom);

    // Ghost trail during dash
    if (this.isDashing) {
      this.ghostTimer -= delta;
      if (this.ghostTimer <= 0) {
        this.ghostTimer = 45;
        this.spawnGhostAfterimage();
      }
    }

    this.handleActions(now, onFloor);
    this.handleMovement(onFloor);

    // Re-sync after movement updates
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
    if (this.isDashing || this.isAttacking) return;

    const moveX = this.inputManager.getMoveX();
    const speed = 350;

    if (moveX !== 0) {
      this.playerBody.setVelocityX(moveX * speed);
      this.facing = moveX > 0 ? 1 : -1;
      this.playerSprite.setFlipX(this.facing < 0);
      if (onFloor && this.playerSprite.anims.currentAnim?.key !== 'run') {
        this.playHeroAnim('run', -1);
      }
    } else {
      this.playerBody.setVelocityX(0);
      if (onFloor && this.playerSprite.anims.currentAnim?.key !== 'idle') {
        this.playHeroAnim('idle', -1);
      }
    }
  }

  private handleActions(now: number, onFloor: boolean): void {
    // Ultimate: 萬劍歸宗·霄漢清音 (O / 歸宗)
    if (this.energy >= this.maxEnergy && this.inputManager.consumeAction('ult', now)) {
      this.performUltimate();
      return;
    }

    // Dash (Shift / K / 閃) - cancels attack recovery
    if (now >= this.dashReadyAt && this.inputManager.consumeAction('dash', now)) {
      this.performDash(now);
      return;
    }

    // Jump (Space / W / 躍)
    if (this.jumpCount < 2 && this.inputManager.consumeAction('jump', now)) {
      this.isAttacking = false;
      this.playerBody.setVelocityY(-620);
      this.jumpCount += 1;
      this.playHeroAnim('jump', 0);
      this.soundMgr.playDash();
      this.spawnRingVfx(this.playerX, this.playerBody.bottom - 10, 0x5eead4);
      return;
    }

    // Skill 1: 劍意縱橫 (U / 劍意)
    if (now >= this.s1ReadyAt && this.inputManager.consumeAction('skill1', now)) {
      this.performSkill1(now);
      return;
    }

    // Skill 2: 靈獸協戰 (I / 靈獸)
    if (now >= this.s2ReadyAt && this.inputManager.consumeAction('skill2', now)) {
      this.performSkill2(now);
      return;
    }

    // Hold Attack -> 踏劍升空 (ground) / 凌空墜劍 (air)
    if (!this.isAttacking && this.inputManager.isHeavyAttackTriggered(now)) {
      this.performHeavyAttack(onFloor);
      return;
    }

    // Normal Attack: 4-hit Jade Spirit Sword Combo (J / 斬)
    if (!this.isAttacking && this.inputManager.consumeAction('attack', now)) {
      this.performNormalAttack(now);
    }
  }

  private autoFaceNearestEnemy(): void {
    if (this.enemy.state === 'dead') return;
    const dist = Math.abs(this.enemy.sprite.x - this.playerX);
    if (dist < 320) {
      this.facing = this.enemy.sprite.x >= this.playerX ? 1 : -1;
      this.playerSprite.setFlipX(this.facing < 0);
    }
  }

  private performNormalAttack(now: number): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;

    if (now > this.attackComboWindowUntil) {
      this.attackComboStep = 0;
    }
    this.attackComboStep = (this.attackComboStep % 4) + 1;
    this.attackComboWindowUntil = now + 750;

    this.playerBody.setVelocityX(this.facing * 95);
    this.playHeroAnim('attack', 0);
    this.soundMgr.playSlash(this.attackComboStep);

    const isFinisher = this.attackComboStep === 4;
    const dmg = isFinisher ? 58 : 30 + this.attackComboStep * 4;
    const toughDmg = isFinisher ? 24 : 11;

    this.time.delayedCall(85, () => {
      if (!this.scene.isActive()) return;
      const slashColor = isFinisher ? 0xfef08a : 0x5eead4;
      this.spawnJadeInkSlash(
        this.playerX + this.facing * 68,
        this.playerCenterY,
        slashColor,
        isFinisher ? 1.35 : 0.95 + this.attackComboStep * 0.08
      );
      this.checkMeleeHit(
        145,
        dmg,
        toughDmg,
        this.facing * (isFinisher ? 210 : 90),
        isFinisher ? -150 : -35,
        isFinisher ? 75 : 35
      );

      // 4th hit releases a piercing jade sword qi wave
      if (isFinisher) {
        this.spawnFlyingSword(
          this.playerX + this.facing * 45,
          this.playerCenterY - 8,
          this.facing * 720,
          0,
          false,
          42,
          16,
          45,
          0x5eead4,
          1.25
        );
      }

      // If S2 Spirit Companion is active, fire a coordinated spirit sword!
      if (this.time.now < this.spiritActiveUntil) {
        this.fireSpiritCompanionSword();
      }
    });

    this.time.delayedCall(310, () => {
      this.isAttacking = false;
    });
  }

  private performHeavyAttack(onFloor: boolean): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;
    this.playHeroAnim('attack', 0);
    this.soundMgr.playSlash(4);

    if (onFloor) {
      // 踏劍升空: launch both Qingxiao and enemy upward
      this.playerBody.setVelocityY(-540);
      this.jumpCount = 1;
      this.spawnJadeInkSlash(this.playerX + this.facing * 60, this.playerCenterY - 24, 0x22d3ee, 1.35);
      this.spawnRingVfx(this.playerX, this.playerBody.bottom - 10, 0x5eead4);
      this.checkMeleeHit(150, 68, 28, this.facing * 85, -450, 75);
    } else {
      // 凌空墜劍: high-speed downward plunge
      this.playerBody.setVelocityY(820);
      this.spawnJadeInkSlash(this.playerX, this.playerCenterY + 24, 0xfef08a, 1.45);
      this.checkMeleeHit(165, 82, 34, this.facing * 160, 140, 75);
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
    this.playerBody.setVelocity(this.facing * 780, 0);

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

  /** S1: 浮聲一剎 — 行罰／凌霄：突進拉近身位並放出 3 道追蹤飛劍 */
  private performSkill1(now: number): void {
    this.autoFaceNearestEnemy();
    this.s1ReadyAt = now + this.s1CooldownMs;
    this.isAttacking = true;
    this.isDashing = true;
    this.ghostTimer = 0;

    this.playHeroAnim('skill1', 0);
    this.soundMgr.playSwordSummon();
    this.game.events.emit('hud:banner', '浮聲一剎・凌霄');

    // Close the gap
    this.playerBody.setVelocityX(this.facing * 640);
    this.spawnJadeInkSlash(this.playerX + this.facing * 72, this.playerCenterY, 0x22d3ee, 1.4);
    this.checkMeleeHit(175, 55, 18, this.facing * 180, -100, 50);

    // Spawn 3 homing flying spirit swords staggered in a fan behind Qingxiao
    const offsets = [
      { ox: -40, oy: -65, delay: 40 },
      { ox: -10, oy: -95, delay: 130 },
      { ox: 25, oy: -65, delay: 220 },
    ];
    for (const o of offsets) {
      this.time.delayedCall(o.delay, () => {
        if (!this.scene.isActive()) return;
        this.soundMgr.playSlash(2);
        this.spawnFlyingSword(
          this.playerX + o.ox * this.facing,
          this.playerCenterY + o.oy,
          this.facing * 560,
          0,
          true,
          42,
          12,
          35,
          0x22d3ee,
          1.15
        );
      });
    }

    this.time.delayedCall(260, () => {
      this.isDashing = false;
      this.playerBody.setVelocityX(0);
    });
    this.time.delayedCall(410, () => {
      this.isAttacking = false;
    });
  }

  /** S2: 無相心劍・曇體仙身 — 進入 8 秒曇體仙身形態（護體劍光減傷 60%＋普攻同步發射心劍飛刃） */
  private performSkill2(now: number): void {
    this.autoFaceNearestEnemy();
    this.s2ReadyAt = now + this.s2CooldownMs;
    this.spiritActiveUntil = now + 8000;
    this.isAttacking = true;
    this.playerBody.setVelocityX(0);

    this.playHeroAnim('skill2', 0);
    this.soundMgr.playSwordSummon();
    this.game.events.emit('hud:banner', '無相心劍・曇體仙身');

    // Summoning wind burst
    this.spawnRingVfx(this.playerX, this.playerCenterY, 0x34d399);
    this.spawnRingVfx(this.playerX, this.playerCenterY, 0xfef08a);
    this.cameras.main.shake(120, 0.006);
    this.checkMeleeHit(210, 75, 28, this.facing * 150, -240, 65);

    this.ensureSpiritOrb();
    // Immediate opening volley from the Spirit Sword aura
    this.time.delayedCall(120, () => {
      if (this.scene.isActive()) this.fireSpiritCompanionSword();
    });

    this.time.delayedCall(440, () => {
      this.isAttacking = false;
    });
  }

  /** ULT: 天光雲影滄瀾興 — 0.72s 時停 Cut-in＋雲海背景＋14 道雲琅飛劍雨＋超巨型冰藍靈劍斜斬 */
  private performUltimate(): void {
    this.autoFaceNearestEnemy();
    this.energy = 0;
    this.isAttacking = true;
    this.isInvulnerable = true;
    this.playerBody.setVelocityX(0);

    this.playHeroAnim('ult', 0);
    this.soundMgr.playUltimate();
    this.game.events.emit('hud:cutin', '天光雲影滄瀾興', '寒光，渡盡寰塵');

    // Dramatic 0.72s time-freeze during Cut-in
    this.triggerHitstop(720);
    this.cameras.main.flash(320, 180, 255, 240);

    // Mystical cloud-sea atmospheric overlay
    const cloudVeil = this.add
      .rectangle(
        this.cameras.main.scrollX + this.scale.width / 2,
        this.cameras.main.scrollY + this.scale.height / 2,
        this.scale.width + 600,
        this.scale.height + 400,
        0x04182b,
        0.54
      )
      .setDepth(5)
      .setScrollFactor(0);

    this.tweens.add({
      targets: cloudVeil,
      alpha: 0,
      delay: 1550,
      duration: 500,
      onComplete: () => cloudVeil.destroy(),
    });

    const targetX =
      this.enemy.state !== 'dead' ? this.enemy.sprite.x : this.playerX + this.facing * 240;

    // Rain 14 slender ice-blue & gold Yunlang flying swords diagonally
    for (let i = 0; i < 14; i++) {
      this.time.delayedCall(740 + i * 48, () => {
        if (!this.scene.isActive()) return;
        const spreadX = Phaser.Math.Between(-240, 240);
        const startX = targetX + spreadX - this.facing * 240;
        const startY = 30 + Phaser.Math.Between(-30, 50);
        const isGold = i % 3 === 0;
        if (i % 2 === 0) this.soundMgr.playSlash(3);

        this.spawnFlyingSword(
          startX,
          startY,
          this.facing * 540,
          780,
          false,
          32,
          9,
          18,
          isGold ? 0xfef08a : 0x5eead4,
          isGold ? 1.45 : 1.2
        );
      });
    }

    // Colossal diagonal Giant Spirit Sword cleave (matching "寒光，渡盡寰塵")
    this.time.delayedCall(1280, () => {
      if (!this.scene.isActive()) return;
      this.spawnColossalUltimateSword(targetX);
    });

    // Final shockwave impact when colossal sword strikes ground
    this.time.delayedCall(1440, () => {
      if (!this.scene.isActive()) return;
      this.soundMgr.playBreak();
      this.cameras.main.flash(240, 210, 250, 255);
      this.cameras.main.shake(320, 0.02);
      this.spawnRingVfx(targetX, this.GROUND_Y - 36, 0x7dd3fc);
      this.spawnRingVfx(targetX, this.GROUND_Y - 36, 0xfef08a);
      this.checkMeleeHit(420, 145, 52, this.facing * 260, -300, 140);
    });

    this.time.delayedCall(980, () => {
      this.isAttacking = false;
      this.isInvulnerable = false;
    });
  }

  private createSurfSword(): Phaser.GameObjects.Container {
    const container = this.add.container(420, this.GROUND_Y).setDepth(9).setVisible(false);
    const g = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);

    // Outer cyan glow aura
    g.fillStyle(0x38bdf8, 0.28);
    g.fillEllipse(0, 0, 150, 22);

    // Slender Yunlang ice-blue blade
    g.fillStyle(0x7dd3fc, 0.95);
    g.fillTriangle(72, 0, -44, -6, -44, 6);
    // White-hot crystalline spine
    g.fillStyle(0xffffff, 0.95);
    g.fillTriangle(66, 0, -36, -2.5, -36, 2.5);

    // Ornate jade-cyan cloud-ring guard
    g.lineStyle(3, 0x5eead4, 1);
    g.strokeCircle(-44, 0, 9);
    g.fillStyle(0xfef08a, 0.95);
    g.fillCircle(-44, 0, 3);

    // Hilt & pommel
    g.fillStyle(0xbae6fd, 0.95);
    g.fillRect(-68, -2.5, 18, 5);
    g.fillCircle(-70, 0, 4);

    // Flowing wind ribbon around sword
    g.lineStyle(2, 0x5eead4, 0.65);
    g.beginPath();
    g.arc(0, 2, 52, 0.2, 2.9, false);
    g.strokePath();

    container.add(g);
    return container;
  }

  private updateSurfSword(now: number, onFloor: boolean): void {
    if (!this.surfSword) return;
    const active = !onFloor || this.isDashing || now < this.spiritActiveUntil;
    this.surfSword.setVisible(active);
    if (!active) return;

    this.surfSword.setPosition(this.playerBody.center.x, this.playerBody.bottom - 2);
    this.surfSword.setScale(this.facing, 1);
    const tilt = Phaser.Math.Clamp(this.playerBody.velocity.y * 0.015, -10, 12);
    this.surfSword.setAngle(this.facing * tilt);
  }

  private spawnColossalUltimateSword(targetX: number): void {
    const startX = targetX + this.facing * 280;
    const startY = -180;
    const endX = targetX - this.facing * 40;
    const endY = this.GROUND_Y - 120;

    const container = this.add.container(startX, startY).setDepth(18);
    const g = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);

    // Colossal deep-azure outer aura
    g.fillStyle(0x0ea5e9, 0.35);
    g.fillTriangle(440, 0, -340, -68, -340, 68);

    // Giant ice-blue crystal sword body
    g.fillStyle(0x7dd3fc, 0.92);
    g.fillTriangle(420, 0, -310, -44, -310, 44);

    // Blinding white-cyan inner spine
    g.fillStyle(0xf0f9ff, 0.98);
    g.fillTriangle(405, 0, -290, -16, -290, 16);

    // Engraved glowing jade cloud patterns on blade
    g.lineStyle(4, 0x5eead4, 0.9);
    g.strokeEllipse(40, 0, 220, 34);
    g.strokeEllipse(-90, 0, 180, 28);

    // Giant cloud-ring guard
    g.lineStyle(8, 0x99f6e4, 1);
    g.strokeCircle(-315, 0, 48);
    g.fillStyle(0xfef08a, 1);
    g.fillCircle(-315, 0, 14);

    container.add(g);
    // Point diagonally downward toward enemy
    const angle = Math.atan2(endY - startY, endX - startX);
    container.setRotation(angle);

    this.tweens.add({
      targets: container,
      x: endX,
      y: endY,
      duration: 160,
      ease: 'Expo.easeIn',
      onComplete: () => {
        this.tweens.add({
          targets: container,
          alpha: 0,
          scaleY: 1.45,
          duration: 420,
          ease: 'Cubic.easeOut',
          onComplete: () => container.destroy(),
        });
      },
    });
  }

  private ensureSpiritOrb(): void {
    if (this.spiritOrb) return;
    const container = this.add.container(this.playerX - this.facing * 55, this.playerCenterY - 55);
    container.setDepth(12);

    const g = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    // Ornate jade-cyan cloud seal ring
    g.lineStyle(3, 0x5eead4, 0.9);
    g.strokeCircle(0, 0, 20);
    g.lineStyle(2, 0xfef08a, 0.8);
    g.strokeCircle(0, 0, 12);
    g.fillStyle(0x99f6e4, 0.85);
    g.fillCircle(0, 0, 5);

    // Two hovering miniature Yunlang spirit blades flanking the seal
    g.fillStyle(0x7dd3fc, 0.95);
    g.fillTriangle(32, -14, 12, -18, 12, -10);
    g.fillTriangle(32, 14, 12, 10, 12, 18);

    container.add(g);
    this.spiritOrb = container;
  }

  private updateSpiritCompanion(now: number, delta: number): void {
    if (now >= this.spiritActiveUntil) {
      if (this.spiritOrb) {
        this.spiritOrb.destroy();
        this.spiritOrb = null;
      }
      return;
    }

    this.ensureSpiritOrb();
    if (!this.spiritOrb) return;

    this.spiritBobPhase += delta * 0.006;
    const targetX = this.playerX - this.facing * 56;
    const targetY = this.playerCenterY - 62 + Math.sin(this.spiritBobPhase) * 10;

    this.spiritOrb.x = Phaser.Math.Linear(this.spiritOrb.x, targetX, 0.14);
    this.spiritOrb.y = Phaser.Math.Linear(this.spiritOrb.y, targetY, 0.14);
    this.spiritOrb.setScale(this.facing, 1);
  }

  private fireSpiritCompanionSword(): void {
    if (!this.spiritOrb) return;
    this.spawnRingVfx(this.spiritOrb.x, this.spiritOrb.y, 0x5eead4);
    this.spawnFlyingSword(
      this.spiritOrb.x,
      this.spiritOrb.y,
      this.facing * 640,
      0,
      true,
      26,
      8,
      20,
      0x7dd3fc,
      1.0
    );
  }

  /** Slender crystalline Yunlang (雲琅) flying spirit sword with jade cloud-ring guard & ribbon trail */
  private spawnFlyingSword(
    x: number,
    y: number,
    vx: number,
    vy: number,
    homing: boolean,
    damage: number,
    toughnessDamage: number,
    hitstopMs: number,
    color: number,
    scale: number
  ): void {
    const container = this.add.container(x, y).setDepth(16);

    const g = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    // Slender ice-blue blade
    g.fillStyle(color, 0.95);
    g.fillTriangle(34 * scale, 0, -18 * scale, -4.2 * scale, -18 * scale, 4.2 * scale);
    // Crisp white core
    g.fillStyle(0xffffff, 0.95);
    g.fillTriangle(30 * scale, 0, -14 * scale, -1.8 * scale, -14 * scale, 1.8 * scale);
    // Ornate jade cloud-ring guard
    g.lineStyle(2.2 * scale, 0x5eead4, 1);
    g.strokeCircle(-19 * scale, 0, 5.5 * scale);
    g.fillStyle(0xfef08a, 0.95);
    g.fillCircle(-19 * scale, 0, 2 * scale);
    // Slender hilt + flowing cyan energy ribbon tail
    g.fillStyle(0xbae6fd, 0.9);
    g.fillRect(-30 * scale, -1.5 * scale, 8 * scale, 3 * scale);
    g.fillStyle(color, 0.42);
    g.fillTriangle(-24 * scale, -2.5 * scale, -24 * scale, 2.5 * scale, -60 * scale, 0);

    container.add(g);
    container.setRotation(Math.atan2(vy, vx));

    this.projectiles.push({
      gfx: container,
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

      // Ground impact burst for sword rain
      if (p.gfx.y >= this.GROUND_Y - 6 && p.vy > 0) {
        this.spawnRingVfx(p.gfx.x, this.GROUND_Y - 6, 0x5eead4);
        p.lifeMs = 0;
      }

      // Enemy hit detection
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
  ): void {
    if (this.enemy.state === 'dead') return;
    const dx = this.enemy.sprite.x - this.playerX;
    const dy = Math.abs(this.enemy.sprite.y - this.playerCenterY);

    if (Math.abs(dx) <= range && dy <= 150) {
      this.applyHitToEnemy(damage, toughnessDamage, kbX, kbY, hitstopMs);
    }
  }

  private applyHitToEnemy(
    damage: number,
    toughnessDamage: number,
    kbX: number,
    kbY: number,
    hitstopMs: number
  ): void {
    const isParry = this.enemy.isParryable();
    const result = this.enemy.takeHit(
      isParry ? Math.round(damage * 1.6) : damage,
      isParry ? 50 : toughnessDamage,
      kbX,
      kbY,
      isParry
    );

    this.combo += 1;
    this.comboResetTimer = 3200;
    this.energy = Math.min(this.maxEnergy, this.energy + (isParry ? 25 : 7));

    if (isParry) {
      this.soundMgr.playParry();
      this.triggerHitstop(140);
      this.cameras.main.shake(180, 0.014);
      this.game.events.emit('hud:banner', '彈刀成功！PARRY!');
    } else if (result.broke) {
      this.soundMgr.playBreak();
      this.triggerHitstop(140);
      this.cameras.main.shake(200, 0.015);
      this.game.events.emit('hud:banner', '韌性擊破！BREAK!');
    } else {
      this.soundMgr.playHit(hitstopMs >= 65);
      if (hitstopMs > 0) this.triggerHitstop(hitstopMs);
      this.cameras.main.shake(65, 0.004);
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
      const hasSwordShield = this.time.now < this.spiritActiveUntil;
      const incoming = hasSwordShield ? Math.round(85 * 0.4) : 85;
      this.hp = Math.max(100, this.hp - incoming);
      this.soundMgr.playHit(!hasSwordShield);
      this.playerSprite.setTintFill(hasSwordShield ? 0x5eead4 : 0xff4d6d);
      this.cameras.main.shake(hasSwordShield ? 60 : 120, hasSwordShield ? 0.005 : 0.01);
      this.time.delayedCall(90, () => {
        if (this.playerSprite.active) this.playerSprite.clearTint();
      });
    }
  }

  private triggerPerfectDodge(now: number): void {
    this.energy = Math.min(this.maxEnergy, this.energy + 15);
    this.bulletTimeUntil = now + 1500;
    this.time.timeScale = 0.35;
    this.physics.world.timeScale = 0.35;
    this.soundMgr.playPerfectDodge();
    this.game.events.emit('hud:banner', '極限閃避！BULLET TIME');
  }

  private triggerHitstop(ms: number): void {
    this.hitstopUntil = Math.max(this.hitstopUntil, this.time.now + ms);
  }

  /** Qingxiao signature jade-cyan, ivory, and gold calligraphy ink-wash slash VFX (ADD blend) */
  private spawnJadeInkSlash(x: number, y: number, color: number, scale: number): void {
    if (this.textures.exists('vfx_qingxiao_slash')) {
      const vfx = this.add
        .sprite(x, y, 'vfx_qingxiao_slash', 0)
        .setDepth(16)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setFlipX(this.facing < 0)
        .setScale(0.95 * scale)
        .setAngle(Phaser.Math.Between(-8, 8));

      if (color === 0xfef08a) {
        vfx.setTint(0xfff3b0);
      }

      vfx.play('vfx_qingxiao_slash_anim');
      vfx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        vfx.destroy();
      });
      return;
    }

    const g = this.add.graphics().setDepth(15).setBlendMode(Phaser.BlendModes.ADD);
    const startAngle = this.facing > 0 ? -0.95 : Math.PI - 0.95;
    const endAngle = this.facing > 0 ? 0.95 : Math.PI + 0.95;

    g.lineStyle(12 * scale, color, 0.85);
    g.beginPath();
    g.arc(x, y, 56 * scale, startAngle, endAngle, false);
    g.strokePath();

    this.tweens.add({
      targets: g,
      alpha: 0,
      scaleX: 1.18,
      scaleY: 1.18,
      duration: 170,
      onComplete: () => g.destroy(),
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
        'hero',
        this.playerSprite.frame.name
      )
      .setOrigin(0.5, this.FEET_ORIGIN_Y)
      .setScale(this.playerSprite.scaleX, this.playerSprite.scaleY)
      .setFlipX(this.playerSprite.flipX)
      .setTint(0x5eead4)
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

  private playHeroAnim(key: HeroAnimKey, repeat: number): void {
    const mult = this.animVisualScale[key] ?? 1;
    this.playerSprite.setScale(this.BASE_SCALE * mult);
    this.playerSprite.play({ key, repeat });
  }

  private emitHudSnapshot(): void {
    const now = this.time.now;
    const snapshot: HudSnapshot = {
      hp: this.hp,
      maxHp: this.maxHp,
      energy: this.energy,
      maxEnergy: this.maxEnergy,
      s1RemainMs: Math.max(0, this.s1ReadyAt - now),
      s1TotalMs: this.s1CooldownMs,
      s2RemainMs: Math.max(0, this.s2ReadyAt - now),
      s2TotalMs: this.s2CooldownMs,
      spiritRemainMs: Math.max(0, this.spiritActiveUntil - now),
      combo: this.combo,
    };
    this.game.events.emit('hud:update', snapshot);
  }
}
