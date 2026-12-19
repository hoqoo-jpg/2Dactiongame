import Phaser from 'phaser';
import { FONT_UI } from '../ui/fonts';

export class DefenseCore {
  public readonly x: number;
  public readonly maxHp: number;
  public hp: number;

  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly baseGfx: Phaser.GameObjects.Graphics;
  private readonly coreContainer: Phaser.GameObjects.Container;
  private readonly coreImg: Phaser.GameObjects.Image | null;
  private readonly hpBarGfx: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private clock = Math.random() * 1000;
  private flashMs = 0;
  private redrawAccum = 99;
  private destroyedFlag = false;
  private disposed = false;

  constructor(scene: Phaser.Scene, x: number, groundY: number, maxHp: number, name: string) {
    this.scene = scene;
    this.x = x;
    this.groundY = groundY;
    this.maxHp = maxHp;
    this.hp = maxHp;

    this.baseGfx = scene.add.graphics().setDepth(3.2);
    this.coreContainer = scene.add.container(x, groundY).setDepth(4.2);

    if (scene.textures.exists('prop_defense_core')) {
      this.coreImg = scene.add
        .image(0, 6, 'prop_defense_core')
        .setOrigin(0.5, 1)
        .setDisplaySize(166, 185);
      this.coreContainer.add(this.coreImg);
    } else {
      this.coreImg = null;
    }

    this.hpBarGfx = scene.add.graphics().setDepth(21.5);
    this.label = scene.add
      .text(x, groundY - 202, name, {
        fontFamily: FONT_UI,
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#ccfbf1',
        stroke: '#04121a',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(22);

    this.coreContainer.setScale(0.25, 0.25).setAlpha(0);
    scene.tweens.add({
      targets: this.coreContainer,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 360,
      ease: 'Back.easeOut',
    });
    this.redraw();
  }

  public get centerY(): number {
    return this.groundY - 82;
  }

  public isDestroyed(): boolean {
    return this.destroyedFlag;
  }

  public takeDamage(amount: number): boolean {
    if (this.destroyedFlag || this.disposed) return false;
    this.hp = Math.max(0, this.hp - Math.max(1, Math.round(amount)));
    this.flashMs = 110;
    this.redrawAccum = 99;
    if (this.hp <= 0) {
      this.destroyedFlag = true;
      this.label.setText('陣眼崩毀').setColor('#fca5a5');
      this.scene.cameras.main.shake(180, 0.008);
      this.scene.tweens.add({
        targets: this.coreContainer,
        scaleY: 0.45,
        alpha: 0.38,
        duration: 260,
        ease: 'Cubic.easeIn',
      });
      return true;
    }
    return false;
  }

  public update(delta: number): void {
    if (this.disposed) return;
    this.clock += delta;
    if (this.flashMs > 0) this.flashMs = Math.max(0, this.flashMs - delta);

    const t = this.clock * 0.001;
    if (!this.destroyedFlag) {
      const bob = Math.sin(t * 2.1) * 4;
      this.coreContainer.setY(this.groundY + bob);
      if (this.coreImg) {
        this.coreImg.setTint(this.flashMs > 0 ? 0xffffff : 0xeffefb);
        this.coreImg.setAlpha(this.flashMs > 0 ? 1 : 0.96);
      }
    } else if (this.coreImg) {
      this.coreImg.setTint(0x475569);
    }

    this.redrawAccum += delta;
    if (this.redrawAccum >= 33) {
      this.redrawAccum = 0;
      this.redraw();
    }
  }

  private redraw(): void {
    const g = this.baseGfx;
    const x = this.x;
    const gy = this.groundY;
    const t = this.clock * 0.001;
    const alive = !this.destroyedFlag;
    const ratio = this.hp / Math.max(1, this.maxHp);

    g.clear();
    const ringCol = alive ? 0x38f2d1 : 0x64748b;
    g.fillStyle(ringCol, alive ? 0.12 : 0.05);
    g.fillEllipse(x, gy - 2, 196, 52);
    g.lineStyle(2.2, ringCol, alive ? 0.72 : 0.32);
    g.strokeEllipse(x, gy - 2, 196, 52);
    g.lineStyle(1.4, 0xe8c77b, alive ? 0.65 : 0.25);
    g.strokeEllipse(x, gy - 2, 138, 36);

    const hg = this.hpBarGfx;
    hg.clear();
    const bob = alive ? Math.sin(t * 2.1) * 1.5 : 0;
    const barY = gy - 190 + bob;
    hg.fillStyle(0x04121a, 0.88);
    hg.fillRoundedRect(x - 46, barY, 92, 7, 3);
    hg.fillStyle(ratio > 0.35 ? 0x38f2d1 : 0xf43f5e, alive ? 1 : 0.4);
    if (ratio > 0) {
      hg.fillRoundedRect(x - 45, barY + 1, Math.max(4, 90 * ratio), 5, 2);
    }
    hg.lineStyle(1, 0xe8c77b, 0.7);
    hg.strokeRoundedRect(x - 46, barY, 92, 7, 3);
    this.label.setY(barY - 12);
  }

  public destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.tweens.killTweensOf(this.coreContainer);
    this.baseGfx.destroy();
    this.coreContainer.destroy(true);
    this.hpBarGfx.destroy();
    this.label.destroy();
  }
}
