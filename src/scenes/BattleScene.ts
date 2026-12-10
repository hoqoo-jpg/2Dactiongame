import Phaser from 'phaser';
import { InputManager, ActionName } from '../input/InputManager';
import { TestDummyEnemy } from '../entities/TestDummyEnemy';

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  s1RemainMs: number;
  s1TotalMs: number;
  s2RemainMs: number;
  s2TotalMs: number;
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

export class BattleScene extends Phaser.Scene {
  private readonly GROUND_Y = 600;
  private readonly BASE_SCALE = 0.65;
  private readonly FEET_ORIGIN_Y = 232 / 256;

  private inputManager!: InputManager;
  // Decoupled fixed physics body + feet-anchored visual sprite so animations never sink into floor
  private playerCollider!: Phaser.GameObjects.Rectangle;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerSprite!: Phaser.GameObjects.Sprite;

  private enemy!: TestDummyEnemy;
  private ground!: Phaser.Physics.Arcade.StaticGroup;

  private hp = 100;
  private readonly maxHp = 100;
  private energy = 30;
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
  private readonly s1CooldownMs = 5000;
  private s2ReadyAt = 0;
  private readonly s2CooldownMs = 10000;
  private dashReadyAt = 0;
  private readonly dashCooldownMs = 600;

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
  }

  create(): void {
    this.input.addPointer(2);
    this.physics.world.setBounds(0, 0, 2400, this.GROUND_Y + 200);

    this.createParallaxBackground();
    this.createGround();

    this.anims.createFromAseprite('hero');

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

    // Hitstop freeze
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

    // Safety floor guard: prevent body from ever sinking below GROUND_Y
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
    const speed = 360;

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
    // Ultimate (O / ULT)
    if (this.energy >= this.maxEnergy && this.inputManager.consumeAction('ult', now)) {
      this.performUltimate();
      return;
    }

    // Dash (Shift / K / DASH) - cancels attack recovery
    if (now >= this.dashReadyAt && this.inputManager.consumeAction('dash', now)) {
      this.performDash(now);
      return;
    }

    // Jump (Space / W / JUMP)
    if (this.jumpCount < 2 && this.inputManager.consumeAction('jump', now)) {
      this.isAttacking = false;
      this.playerBody.setVelocityY(-600);
      this.jumpCount += 1;
      this.playHeroAnim('jump', 0);
      this.spawnRingVfx(this.playerX, this.playerBody.bottom - 10, 0x8ecae6);
      return;
    }

    // Skill 1 (U / S1)
    if (now >= this.s1ReadyAt && this.inputManager.consumeAction('skill1', now)) {
      this.performSkill1(now);
      return;
    }

    // Skill 2 (I / S2)
    if (now >= this.s2ReadyAt && this.inputManager.consumeAction('skill2', now)) {
      this.performSkill2(now);
      return;
    }

    // Hold Attack -> Heavy Launcher / Air Slam
    if (!this.isAttacking && this.inputManager.isHeavyAttackTriggered(now)) {
      this.performHeavyAttack(onFloor);
      return;
    }

    // Normal Attack (J / ATK)
    if (!this.isAttacking && this.inputManager.consumeAction('attack', now)) {
      this.performNormalAttack(now);
    }
  }

  private autoFaceNearestEnemy(): void {
    if (this.enemy.state === 'dead') return;
    const dist = Math.abs(this.enemy.sprite.x - this.playerX);
    if (dist < 280) {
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
    this.attackComboStep = (this.attackComboStep % 3) + 1;
    this.attackComboWindowUntil = now + 700;

    this.playerBody.setVelocityX(this.facing * 90);
    this.playHeroAnim('attack', 0);

    const isFinisher = this.attackComboStep === 3;
    const dmg = isFinisher ? 55 : 32;
    const toughDmg = isFinisher ? 24 : 12;

    this.time.delayedCall(90, () => {
      if (!this.scene.isActive()) return;
      this.spawnSlashArc(
        this.playerX + this.facing * 65,
        this.playerCenterY,
        isFinisher ? 0xffbe0b : 0x4cc9f0,
        isFinisher ? 1.25 : 0.95
      );
      this.checkMeleeHit(
        140,
        dmg,
        toughDmg,
        this.facing * (isFinisher ? 220 : 95),
        isFinisher ? -160 : -40,
        isFinisher ? 75 : 35
      );
    });

    this.time.delayedCall(330, () => {
      this.isAttacking = false;
    });
  }

  private performHeavyAttack(onFloor: boolean): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;
    this.playHeroAnim('attack', 0);

    if (onFloor) {
      this.spawnSlashArc(this.playerX + this.facing * 60, this.playerCenterY - 20, 0xf72585, 1.3);
      this.checkMeleeHit(145, 65, 30, this.facing * 90, -420, 75);
    } else {
      this.playerBody.setVelocityY(780);
      this.spawnSlashArc(this.playerX, this.playerCenterY + 20, 0xf72585, 1.4);
      this.checkMeleeHit(155, 78, 35, this.facing * 160, 120, 75);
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

  private performSkill1(now: number): void {
    this.autoFaceNearestEnemy();
    this.s1ReadyAt = now + this.s1CooldownMs;
    this.isAttacking = true;
    this.isDashing = true;
    this.ghostTimer = 0;

    this.playerBody.setVelocityX(this.facing * 640);
    this.playHeroAnim('skill1', 0);
    this.spawnSlashArc(this.playerX + this.facing * 75, this.playerCenterY, 0x3a86ff, 1.45);
    this.checkMeleeHit(190, 95, 36, this.facing * 260, -140, 75);

    this.time.delayedCall(280, () => {
      this.isDashing = false;
      this.playerBody.setVelocityX(0);
    });
    this.time.delayedCall(410, () => {
      this.isAttacking = false;
    });
  }

  private performSkill2(now: number): void {
    this.autoFaceNearestEnemy();
    this.s2ReadyAt = now + this.s2CooldownMs;
    this.isAttacking = true;
    this.playerBody.setVelocityX(0);
    this.playHeroAnim('skill2', 0);

    this.spawnRingVfx(this.playerX, this.playerCenterY, 0xb5179e);
    this.cameras.main.shake(150, 0.008);
    this.checkMeleeHit(225, 120, 48, this.facing * 180, -340, 90);

    this.time.delayedCall(480, () => {
      this.isAttacking = false;
    });
  }

  private performUltimate(): void {
    this.autoFaceNearestEnemy();
    this.energy = 0;
    this.isAttacking = true;
    this.isInvulnerable = true;
    this.playerBody.setVelocityX(0);

    this.game.events.emit('hud:banner', '必殺技發動！ULTIMATE BURST');
    this.cameras.main.flash(260, 255, 225, 130);
    this.cameras.main.shake(320, 0.018);

    this.playHeroAnim('ult', 0);
    this.spawnSlashArc(this.playerX + this.facing * 90, this.playerCenterY, 0xffd166, 2.2);
    this.spawnRingVfx(this.playerX, this.playerCenterY, 0xffd166);
    this.checkMeleeHit(320, 240, 90, this.facing * 320, -280, 140);

    this.time.delayedCall(580, () => {
      this.isAttacking = false;
      this.isInvulnerable = false;
    });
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

    if (Math.abs(dx) <= range && dy <= 145) {
      const isParry = this.enemy.isParryable();
      const result = this.enemy.takeHit(
        isParry ? Math.round(damage * 1.6) : damage,
        isParry ? 50 : toughnessDamage,
        kbX,
        kbY,
        isParry
      );

      this.combo += 1;
      this.comboResetTimer = 3000;
      this.energy = Math.min(this.maxEnergy, this.energy + (isParry ? 25 : 8));

      if (isParry) {
        this.triggerHitstop(140);
        this.cameras.main.shake(180, 0.014);
        this.game.events.emit('hud:banner', '彈刀成功！PARRY!');
      } else if (result.broke) {
        this.triggerHitstop(140);
        this.cameras.main.shake(200, 0.015);
        this.game.events.emit('hud:banner', '韌性擊破！BREAK!');
      } else {
        this.triggerHitstop(hitstopMs);
        this.cameras.main.shake(70, 0.004);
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
      this.hp = Math.max(10, this.hp - 12);
      this.playerSprite.setTintFill(0xff4d6d);
      this.cameras.main.shake(120, 0.01);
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
    this.game.events.emit('hud:banner', '極限閃避！BULLET TIME');
  }

  private triggerHitstop(ms: number): void {
    this.hitstopUntil = Math.max(this.hitstopUntil, this.time.now + ms);
  }

  private spawnSlashArc(x: number, y: number, color: number, scale: number): void {
    const g = this.add.graphics().setDepth(15).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(10 * scale, color, 0.95);
    g.beginPath();
    const startAngle = this.facing > 0 ? -0.9 : Math.PI - 0.9;
    const endAngle = this.facing > 0 ? 0.9 : Math.PI + 0.9;
    g.arc(x, y, 54 * scale, startAngle, endAngle, false);
    g.strokePath();

    this.tweens.add({
      targets: g,
      alpha: 0,
      scaleX: 1.15,
      scaleY: 1.15,
      duration: 160,
      onComplete: () => g.destroy(),
    });
  }

  private spawnRingVfx(x: number, y: number, color: number): void {
    const circle = this.add.circle(x, y, 22, color, 0.35).setDepth(14);
    circle.setStrokeStyle(4, color, 0.9);
    circle.setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: circle,
      scale: 3.4,
      alpha: 0,
      duration: 280,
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
      .setTint(0x4cc9f0)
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
      combo: this.combo,
    };
    this.game.events.emit('hud:update', snapshot);
  }
}
