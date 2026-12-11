import Phaser from 'phaser';

export type EnemyState = 'idle' | 'windup' | 'parry_window' | 'strike' | 'broken' | 'dead';

export class TestDummyEnemy {
  public readonly sprite: Phaser.Physics.Arcade.Sprite;
  public hp: number;
  public readonly maxHp = 600;
  public toughness: number;
  public readonly maxToughness = 100;
  public mindLockStacks = 0;
  public readonly maxMindLockStacks = 15;
  public state: EnemyState = 'idle';

  private scene: Phaser.Scene;
  private hpBarBg: Phaser.GameObjects.Rectangle;
  private hpBarFill: Phaser.GameObjects.Rectangle;
  private toughBarBg: Phaser.GameObjects.Rectangle;
  private toughBarFill: Phaser.GameObjects.Rectangle;
  private mindLockLabel: Phaser.GameObjects.Text;
  private telegraphCross: Phaser.GameObjects.Graphics;
  private stateTimer = 0;
  private strikeDealt = false;
  private spawnX: number;
  private spawnY: number;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.spawnX = x;
    this.spawnY = y;
    this.hp = this.maxHp;
    this.toughness = this.maxToughness;

    // Create a crisp procedural texture for the white-box sentinel enemy
    if (!scene.textures.exists('enemy_sentinel')) {
      const g = scene.add.graphics();
      g.fillStyle(0x2b2d42, 1);
      g.fillRoundedRect(8, 12, 64, 96, 12);
      g.lineStyle(3, 0x8d99ae, 1);
      g.strokeRoundedRect(8, 12, 64, 96, 12);
      // Glowing visor
      g.fillStyle(0xff4d6d, 1);
      g.fillRect(18, 32, 44, 10);
      // Shoulder crest
      g.fillStyle(0x4a4e69, 1);
      g.fillTriangle(40, 0, 14, 18, 66, 18);
      g.generateTexture('enemy_sentinel', 80, 112);
      g.destroy();
    }

    this.sprite = scene.physics.add.sprite(x, y, 'enemy_sentinel');
    this.sprite.setCollideWorldBounds(true);
    this.sprite.setDragX(900);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(60, 104);
    body.setOffset(10, 8);

    this.hpBarBg = scene.add.rectangle(x, y - 76, 84, 8, 0x111111, 0.85);
    this.hpBarFill = scene.add.rectangle(x, y - 76, 80, 5, 0xe63946, 1);
    this.toughBarBg = scene.add.rectangle(x, y - 66, 84, 6, 0x111111, 0.85);
    this.toughBarFill = scene.add.rectangle(x, y - 66, 80, 3, 0xf4a261, 1);
    this.mindLockLabel = scene.add
      .text(x, y - 92, '', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#042f2e',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(21);

    this.telegraphCross = scene.add.graphics();
    this.telegraphCross.setDepth(20);
  }

  public addMindLock(stacks: number): void {
    if (this.state === 'dead') return;
    this.mindLockStacks = Math.min(this.maxMindLockStacks, this.mindLockStacks + stacks);
  }

  /** Official formula: +7% per stack for first 7 stacks, +2% per stack for stacks 8..15 (up to +65%) */
  public getMindLockMultiplier(): number {
    const first7 = Math.min(7, this.mindLockStacks);
    const rest = Math.max(0, this.mindLockStacks - 7);
    return 1 + first7 * 0.07 + rest * 0.02;
  }

  public update(delta: number, playerX: number, onEnemyStrike: () => void): void {
    if (this.state === 'dead') {
      this.stateTimer -= delta;
      if (this.stateTimer <= 0) {
        this.respawn();
      }
      return;
    }

    // Face player
    this.sprite.setFlipX(playerX < this.sprite.x);

    // Sync bars
    const bx = this.sprite.x;
    const by = this.sprite.y;
    this.hpBarBg.setPosition(bx, by - 76);
    this.hpBarFill
      .setPosition(bx - 40 + (40 * Math.max(0, this.hp)) / this.maxHp, by - 76)
      .setSize(80 * Math.max(0, this.hp / this.maxHp), 5);

    this.toughBarBg.setPosition(bx, by - 66);
    this.toughBarFill
      .setPosition(
        bx - 40 + (40 * Math.max(0, this.toughness)) / this.maxToughness,
        by - 66
      )
      .setSize(80 * Math.max(0, this.toughness / this.maxToughness), 3);

    this.mindLockLabel
      .setPosition(bx, by - 92)
      .setText(this.mindLockStacks > 0 ? `心識 ×${this.mindLockStacks}` : '');

    this.telegraphCross.clear();
    this.stateTimer += delta;

    switch (this.state) {
      case 'idle': {
        if (this.stateTimer >= 2200) {
          this.state = 'windup';
          this.stateTimer = 0;
          this.strikeDealt = false;
        }
        break;
      }
      case 'windup': {
        // Subtle orange charge pulse
        this.drawTelegraph(bx, by - 40, 0xf4a261, 0.55 + 0.3 * Math.sin(this.stateTimer * 0.02));
        if (this.stateTimer >= 650) {
          this.state = 'parry_window';
          this.stateTimer = 0;
        }
        break;
      }
      case 'parry_window': {
        // High-contrast Red/Gold Cross Flash for Parry / Dodge timing
        this.drawTelegraph(bx, by - 40, 0xff2a55, 1);
        if (this.stateTimer >= 420) {
          this.state = 'strike';
          this.stateTimer = 0;
        }
        break;
      }
      case 'strike': {
        if (!this.strikeDealt) {
          this.strikeDealt = true;
          const lungeDir = playerX < bx ? -1 : 1;
          this.sprite.setVelocityX(lungeDir * 260);
          onEnemyStrike();
        }
        if (this.stateTimer >= 350) {
          this.state = 'idle';
          this.stateTimer = 0;
        }
        break;
      }
      case 'broken': {
        this.sprite.setAlpha(0.75);
        if (this.stateTimer >= 2500) {
          this.toughness = this.maxToughness;
          this.sprite.setAlpha(1);
          this.state = 'idle';
          this.stateTimer = 0;
        }
        break;
      }
    }
  }

  public isParryable(): boolean {
    return this.state === 'parry_window';
  }

  public isAttackingOrWindup(): boolean {
    return this.state === 'parry_window' || this.state === 'strike';
  }

  public takeHit(
    damage: number,
    toughnessDamage: number,
    knockbackX: number,
    knockbackY: number,
    isParry = false
  ): { killed: boolean; broke: boolean } {
    if (this.state === 'dead') return { killed: false, broke: false };

    const multiplier = this.state === 'broken' ? 1.5 : 1.0;
    const finalDamage = Math.round(damage * multiplier);
    this.hp = Math.max(0, this.hp - finalDamage);

    let broke = false;
    if (this.state !== 'broken') {
      this.toughness = Math.max(0, this.toughness - toughnessDamage);
      if (this.toughness === 0) {
        this.state = 'broken';
        this.stateTimer = 0;
        broke = true;
      } else if (isParry) {
        this.state = 'idle';
        this.stateTimer = 0;
      }
    }

    this.sprite.setVelocity(knockbackX, knockbackY);

    // 2-frame white hit flash
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(60, () => {
      if (this.sprite.active) {
        this.sprite.clearTint();
      }
    });

    const isBigHit = finalDamage >= 120 || isParry || broke;
    const isMidHit = finalDamage >= 60;
    const textColor = isParry
      ? '#ffd166'
      : broke
        ? '#ff9f1c'
        : finalDamage >= 120
          ? '#ff6b6b'
          : isMidHit
            ? '#fef08a'
            : '#ffffff';

    this.spawnFloatingText(
      this.sprite.x + Phaser.Math.Between(-24, 24),
      this.sprite.y - 54,
      isParry
        ? `PARRY! -${finalDamage}`
        : broke
          ? `BREAK! -${finalDamage}`
          : finalDamage >= 120
            ? `✦ -${finalDamage}!`
            : `-${finalDamage}`,
      textColor,
      isBigHit,
      isMidHit
    );

    if (this.hp <= 0) {
      this.die();
      return { killed: true, broke };
    }

    return { killed: false, broke };
  }

  private die(): void {
    this.state = 'dead';
    this.stateTimer = 2000;
    this.mindLockStacks = 0;
    this.telegraphCross.clear();
    this.sprite.setVisible(false);
    this.sprite.body!.enable = false;
    this.hpBarBg.setVisible(false);
    this.hpBarFill.setVisible(false);
    this.toughBarBg.setVisible(false);
    this.toughBarFill.setVisible(false);
    this.mindLockLabel.setVisible(false);
    this.spawnFloatingText(this.sprite.x, this.sprite.y - 40, 'DEFEATED!', '#06d6a0');
  }

  private respawn(): void {
    this.hp = this.maxHp;
    this.toughness = this.maxToughness;
    this.mindLockStacks = 0;
    this.state = 'idle';
    this.stateTimer = 0;
    this.sprite.setPosition(this.spawnX, this.spawnY);
    this.sprite.setVelocity(0, 0);
    this.sprite.setVisible(true);
    this.sprite.setAlpha(1);
    this.sprite.body!.enable = true;
    this.hpBarBg.setVisible(true);
    this.hpBarFill.setVisible(true);
    this.toughBarBg.setVisible(true);
    this.toughBarFill.setVisible(true);
    this.mindLockLabel.setVisible(true).setText('');
  }

  private drawTelegraph(x: number, y: number, color: number, alpha: number): void {
    this.telegraphCross.lineStyle(4, color, alpha);
    this.telegraphCross.beginPath();
    this.telegraphCross.moveTo(x - 22, y);
    this.telegraphCross.lineTo(x + 22, y);
    this.telegraphCross.moveTo(x, y - 22);
    this.telegraphCross.lineTo(x, y + 22);
    this.telegraphCross.strokePath();
    this.telegraphCross.lineStyle(2, 0xffe066, alpha);
    this.telegraphCross.strokeCircle(x, y, 12);
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    isBigHit = false,
    isMidHit = false
  ): void {
    const label = this.scene.add
      .text(x, y, text, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: isBigHit ? '32px' : isMidHit ? '25px' : '21px',
        fontStyle: 'bold',
        color,
        stroke: '#000000',
        strokeThickness: isBigHit ? 6 : 4,
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setScale(isBigHit ? 1.75 : isMidHit ? 1.35 : 1.15);

    this.scene.tweens.add({
      targets: label,
      scale: 1,
      duration: 150,
      ease: 'Back.easeOut',
    });

    this.scene.tweens.add({
      targets: label,
      y: y - (isBigHit ? 72 : 48),
      alpha: 0,
      delay: isBigHit ? 180 : 80,
      duration: isBigHit ? 680 : 580,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }
}
