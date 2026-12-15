import Phaser from 'phaser';
import { FONT_UI } from '../ui/fonts';

/**
 * 天工陣眼 — B 路線 B4「守點 30 秒」目標物。
 * 純向量繪製（零 Blur），地面錨定；敵人會優先攻擊它。
 * 被破壞不會中斷戰鬥，只會讓 WaveManager 取消 B 線額外倍率（使用者定案選項 1）。
 */
export class DefenseCore {
  public readonly x: number;
  public readonly maxHp: number;
  public hp: number;

  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly baseGfx: Phaser.GameObjects.Graphics;
  private readonly crystalGfx: Phaser.GameObjects.Graphics;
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
    this.crystalGfx = scene.add.graphics().setDepth(4.2);
    this.label = scene.add
      .text(x, groundY - 168, name, {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ccfbf1',
        stroke: '#04121a',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(22);

    // Materialize pop-in
    this.crystalGfx.setScale(0.2, 0.2).setAlpha(0);
    this.crystalGfx.setPosition(x, groundY);
    scene.tweens.add({
      targets: this.crystalGfx,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 360,
      ease: 'Back.easeOut',
    });
    this.redraw();
  }

  public get centerY(): number {
    return this.groundY - 70;
  }

  public isDestroyed(): boolean {
    return this.destroyedFlag;
  }

  /** Returns true when this hit destroyed the core */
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
        targets: this.crystalGfx,
        scaleY: 0.25,
        alpha: 0.35,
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

    // Ground seal (behind actors)
    g.clear();
    const ringCol = alive ? 0x38f2d1 : 0x64748b;
    g.fillStyle(ringCol, alive ? 0.1 : 0.05);
    g.fillEllipse(x, gy - 3, 190, 190 * 0.3);
    g.lineStyle(2.4, ringCol, alive ? 0.75 : 0.35);
    g.strokeEllipse(x, gy - 3, 190, 190 * 0.3);
    g.lineStyle(1.4, 0xe8c77b, alive ? 0.7 : 0.25);
    g.strokeEllipse(x, gy - 3, 132, 132 * 0.3);
    // Rotating rune ticks
    for (let i = 0; i < 8; i++) {
      const a = t * 0.9 + (i * Math.PI) / 4;
      const px = x + Math.cos(a) * 80;
      const py = gy - 3 + Math.sin(a) * 80 * 0.3;
      g.fillStyle(0xe8c77b, alive ? 0.85 : 0.3);
      g.fillRect(px - 2, py - 2, 4, 4);
    }

    // Floating jade crystal (drawn in local space around its own position)
    const c = this.crystalGfx;
    c.clear();
    const bob = alive ? Math.sin(t * 2.2) * 5 : 0;
    const topY = -150 + bob;
    const midY = -92 + bob;
    const botY = -40 + bob;
    const flash = this.flashMs > 0;
    const body = flash ? 0xffffff : alive ? 0x7ee8d6 : 0x475569;
    const face = flash ? 0xf1f5f9 : alive ? 0x2aa999 : 0x334155;
    c.fillStyle(face, 0.95);
    c.fillTriangle(0, topY, -26, midY, 0, botY);
    c.fillStyle(body, 0.95);
    c.fillTriangle(0, topY, 26, midY, 0, botY);
    c.lineStyle(2, 0xe8c77b, alive ? 0.95 : 0.4);
    c.strokeTriangle(0, topY, -26, midY, 0, botY);
    c.strokeTriangle(0, topY, 26, midY, 0, botY);
    c.lineStyle(1.2, 0xffffff, alive ? 0.8 : 0.25);
    c.lineBetween(0, topY + 8, 0, botY - 8);
    // Orbiting bronze ring
    c.lineStyle(2, 0xe8c77b, alive ? 0.8 : 0.3);
    c.strokeEllipse(0, midY, 84, 22);

    // HP arc (world-space micro bar under the label)
    c.fillStyle(0x04121a, 0.85);
    c.fillRect(-42, -178 + bob * 0.2, 84, 6);
    c.fillStyle(ratio > 0.35 ? 0x38f2d1 : 0xf43f5e, alive ? 1 : 0.4);
    c.fillRect(-41, -177 + bob * 0.2, 82 * ratio, 4);
    this.label.setY(gy - 188 + bob * 0.2);
  }

  public destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.tweens.killTweensOf(this.crystalGfx);
    this.baseGfx.destroy();
    this.crystalGfx.destroy();
    this.label.destroy();
  }
}
