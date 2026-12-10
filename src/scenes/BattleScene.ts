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

export class BattleScene extends Phaser.Scene {
  private inputManager!: InputManager;
  private player!: Phaser.Physics.Arcade.Sprite;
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
  private animScaleMap: Record<string, number> = {
    idle: 1,
    run: 1,
    jump: 1,
    dash: 1,
    attack: 1,
    skill1: 1,
    skill2: 1,
    ult: 1,
  };

  constructor() {
    super('BattleScene');
  }

  preload(): void {
    this.load.aseprite(
      'hero',
      'assets/characters/hero/sprite-sheet-alpha.png',
      'assets/characters/hero/aseprite.json'
    );
  }

  create(): void {
    this.input.addPointer(2);
    this.physics.world.setBounds(0, 0, 2400, 720);

    this.createParallaxBackground();
    this.createGround();

    this.anims.createFromAseprite('hero');
    this.computeAnimScales();

    this.player = this.physics.add.sprite(420, 480, 'hero');
    this.player.setScale(0.6);
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(10);

    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    pBody.setSize(90, 180);
    pBody.setOffset(147, 56);

    this.playHeroAnim('idle', -1);

    this.enemy = new TestDummyEnemy(this, 880, 480);

    this.physics.add.collider(this.player, this.ground);
    this.physics.add.collider(this.enemy.sprite, this.ground);

    this.cameras.main.setBounds(0, -260, 2400, 1280);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setDeadzone(180, 80);

    this.inputManager = new InputManager(this);

    // Bridge virtual HUD inputs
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

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const onFloor = body.blocked.down || body.touching.down;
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

    this.enemy.update(delta, this.player.x, () => this.onEnemyStrike());
    this.emitHudSnapshot();
  }

  private handleMovement(onFloor: boolean): void {
    if (this.isDashing || this.isAttacking) return;

    const moveX = this.inputManager.getMoveX();
    const speed = 360;

    if (moveX !== 0) {
      this.player.setVelocityX(moveX * speed);
      this.facing = moveX > 0 ? 1 : -1;
      this.player.setFlipX(this.facing < 0);
      if (onFloor && this.player.anims.currentAnim?.key !== 'run') {
        this.playHeroAnim('run', -1);
      }
    } else {
      this.player.setVelocityX(0);
      if (onFloor && this.player.anims.currentAnim?.key !== 'idle') {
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
      this.player.setVelocityY(-580);
      this.jumpCount += 1;
      this.playHeroAnim('jump', 0);
      this.spawnRingVfx(this.player.x, this.player.y + 40, 0x8ecae6);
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
    const dist = Math.abs(this.enemy.sprite.x - this.player.x);
    if (dist < 280) {
      this.facing = this.enemy.sprite.x >= this.player.x ? 1 : -1;
      this.player.setFlipX(this.facing < 0);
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

    this.player.setVelocityX(this.facing * 90);
    this.playHeroAnim('attack', 0);

    const isFinisher = this.attackComboStep === 3;
    const dmg = isFinisher ? 55 : 32;
    const toughDmg = isFinisher ? 24 : 12;

    this.time.delayedCall(90, () => {
      if (!this.scene.isActive()) return;
      this.spawnSlashArc(this.player.x + this.facing * 65, this.player.y, isFinisher ? 0xffbe0b : 0x4cc9f0, isFinisher ? 1.25 : 0.95);
      this.checkMeleeHit(135, dmg, toughDmg, this.facing * (isFinisher ? 220 : 95), isFinisher ? -160 : -40, isFinisher ? 75 : 35);
    });

    this.time.delayedCall(260, () => {
      this.isAttacking = false;
    });
  }

  private performHeavyAttack(onFloor: boolean): void {
    this.autoFaceNearestEnemy();
    this.isAttacking = true;
    this.playHeroAnim('attack', 0);

    if (onFloor) {
      // Launcher
      this.spawnSlashArc(this.player.x + this.facing * 60, this.player.y - 20, 0xf72585, 1.3);
      this.checkMeleeHit(140, 65, 30, this.facing * 90, -420, 75);
    } else {
      // Air slam
      this.player.setVelocityY(780);
      this.spawnSlashArc(this.player.x, this.player.y + 30, 0xf72585, 1.4);
      this.checkMeleeHit(155, 78, 35, this.facing * 160, 120, 75);
    }

    this.time.delayedCall(320, () => {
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
      this.player.setFlipX(this.facing < 0);
    }

    this.playHeroAnim('dash', 0);
    this.player.setVelocity(this.facing * 780, 0);

    // Check Perfect Dodge if enemy is about to strike nearby
    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.enemy.sprite.x,
      this.enemy.sprite.y
    );
    if (dist < 210 && this.enemy.isAttackingOrWindup()) {
      this.triggerPerfectDodge(now);
    }

    this.time.delayedCall(180, () => {
      this.isDashing = false;
      this.isInvulnerable = false;
      if (this.player.active) {
        this.player.setVelocityX(0);
      }
    });
  }

  private performSkill1(now: number): void {
    this.autoFaceNearestEnemy();
    this.s1ReadyAt = now + this.s1CooldownMs;
    this.isAttacking = true;
    this.isDashing = true;
    this.ghostTimer = 0;

    this.player.setVelocityX(this.facing * 640);
    this.playHeroAnim('skill1', 0);
    this.spawnSlashArc(this.player.x + this.facing * 75, this.player.y, 0x3a86ff, 1.45);
    this.checkMeleeHit(185, 95, 36, this.facing * 260, -140, 75);

    this.time.delayedCall(260, () => {
      this.isDashing = false;
      this.isAttacking = false;
      this.player.setVelocityX(0);
    });
  }

  private performSkill2(now: number): void {
    this.autoFaceNearestEnemy();
    this.s2ReadyAt = now + this.s2CooldownMs;
    this.isAttacking = true;
    this.playHeroAnim('skill2', 0);

    this.spawnRingVfx(this.player.x, this.player.y, 0xb5179e);
    this.cameras.main.shake(150, 0.008);
    this.checkMeleeHit(220, 120, 48, this.facing * 180, -340, 90);

    this.time.delayedCall(380, () => {
      this.isAttacking = false;
    });
  }

  private performUltimate(): void {
    this.autoFaceNearestEnemy();
    this.energy = 0;
    this.isAttacking = true;
    this.isInvulnerable = true;

    this.game.events.emit('hud:banner', '必殺技發動！ULTIMATE BURST');
    this.cameras.main.flash(260, 255, 225, 130);
    this.cameras.main.shake(320, 0.018);

    this.playHeroAnim('ult', 0);
    this.spawnSlashArc(this.player.x + this.facing * 90, this.player.y, 0xffd166, 2.2);
    this.spawnRingVfx(this.player.x, this.player.y, 0xffd166);
    this.checkMeleeHit(320, 240, 90, this.facing * 320, -280, 140);

    this.time.delayedCall(450, () => {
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
    const dx = this.enemy.sprite.x - this.player.x;
    const dy = Math.abs(this.enemy.sprite.y - this.player.y);

    if (Math.abs(dx) <= range && dy <= 140) {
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
      this.player.x,
      this.player.y,
      this.enemy.sprite.x,
      this.enemy.sprite.y
    );
    if (dist < 145) {
      this.hp = Math.max(10, this.hp - 12);
      this.player.setTintFill(0xff4d6d);
      this.cameras.main.shake(120, 0.01);
      this.time.delayedCall(90, () => {
        if (this.player.active) this.player.clearTint();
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
        this.player.x,
        this.player.y,
        'hero',
        this.player.frame.name
      )
      .setScale(this.player.scaleX, this.player.scaleY)
      .setFlipX(this.player.flipX)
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
    // Far twilight sky (oversized for EXPAND mode across all aspect ratios)
    const sky = this.add.graphics().setScrollFactor(0);
    sky.fillGradientStyle(0x0b0d1b, 0x0b0d1b, 0x1b223c, 0x2a1e38, 1);
    sky.fillRect(-400, -400, 3200, 2000);

    // Distant glowing moon / sun
    this.add.circle(960, 170, 68, 0xf8e9c8, 0.18).setScrollFactor(0.05);
    this.add.circle(960, 170, 44, 0xfff3d6, 0.35).setScrollFactor(0.05);

    // Far mountains
    const farMtn = this.add.graphics().setScrollFactor(0.2);
    farMtn.fillStyle(0x161c30, 1);
    for (let x = -100; x < 2600; x += 280) {
      farMtn.fillTriangle(x, 600, x + 150, 290, x + 310, 600);
    }

    // Mid temple pillars
    const midPillars = this.add.graphics().setScrollFactor(0.45);
    midPillars.fillStyle(0x212740, 0.9);
    for (let x = 160; x < 2400; x += 420) {
      midPillars.fillRect(x, 240, 42, 360);
      midPillars.fillRect(x - 14, 228, 70, 18);
    }
  }

  private createGround(): void {
    this.ground = this.physics.add.staticGroup();
    const groundRect = this.add.rectangle(1200, 900, 2400, 600, 0x181c2b);
    groundRect.setStrokeStyle(3, 0x3f4b6e);
    this.physics.add.existing(groundRect, true);
    this.ground.add(groundRect);
  }

  private computeAnimScales(): void {
    const tex = this.textures.get('hero');
    const sourceImg = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    if (!sourceImg) return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const measureFrameHeight = (frameName: string): number => {
      const frame = tex.get(frameName);
      if (!frame) return 0;
      canvas.width = frame.width;
      canvas.height = frame.height;
      ctx.clearRect(0, 0, frame.width, frame.height);
      ctx.drawImage(
        sourceImg,
        frame.cutX,
        frame.cutY,
        frame.width,
        frame.height,
        0,
        0,
        frame.width,
        frame.height
      );
      const data = ctx.getImageData(0, 0, frame.width, frame.height).data;
      let minY = frame.height;
      let maxY = -1;
      for (let y = 0; y < frame.height; y++) {
        for (let x = 0; x < frame.width; x++) {
          if (data[(y * frame.width + x) * 4 + 3] > 20) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      return maxY >= minY ? maxY - minY + 1 : 0;
    };

    const avgHeight = (key: string): number => {
      const anim = this.anims.get(key);
      if (!anim || anim.frames.length === 0) return 0;
      let total = 0;
      let count = 0;
      for (const f of anim.frames) {
        const h = measureFrameHeight(String(f.frame.name));
        if (h > 0) {
          total += h;
          count++;
        }
      }
      return count > 0 ? total / count : 0;
    };

    const idleH = avgHeight('idle');
    if (idleH <= 0) return;

    for (const key of ['idle', 'run', 'jump', 'dash', 'attack', 'skill1', 'skill2', 'ult']) {
      const h = avgHeight(key);
      if (h > 0) {
        this.animScaleMap[key] = Phaser.Math.Clamp(idleH / h, 0.85, 1.45);
      }
    }
  }

  private playHeroAnim(
    key: 'idle' | 'run' | 'jump' | 'dash' | 'attack' | 'skill1' | 'skill2' | 'ult',
    repeat: number
  ): void {
    const mult = this.animScaleMap[key] ?? 1;
    const baseScale = 0.6;
    this.player.setScale(baseScale * mult);

    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    pBody.setSize(90 / mult, 180 / mult);
    pBody.setOffset(192 - 45 / mult, 236 - 180 / mult);

    this.player.play({ key, repeat });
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
