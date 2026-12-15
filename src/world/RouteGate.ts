import Phaser from 'phaser';
import { FONT_TITLE, FONT_UI } from '../ui/fonts';
import { StageRouteId } from '../entities/EnemyTypes';

interface GateVisual {
  route: StageRouteId;
  x: number;
  color: number;
  backGfx: Phaser.GameObjects.Graphics;
  fxGfx: Phaser.GameObjects.Graphics;
  title: Phaser.GameObjects.Text;
  sub: Phaser.GameObjects.Text;
  progress: number;
}

/**
 * Stage 1 中段 A / B 分歧門（docs/stage1_finale_spec.md §2）。
 * 角色身體重疊門扉 0.6 秒即確定路線——不使用點擊按鈕，避免手機誤觸。
 * B 門永遠可見（使用者定案選項 1）。
 */
export class RouteGate {
  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly gates: GateVisual[] = [];
  private readonly onChosen: (route: StageRouteId) => void;
  private readonly HOLD_MS = 600;
  private clock = 0;
  private redrawAccum = 99;
  private resolved = false;
  private disposed = false;

  constructor(
    scene: Phaser.Scene,
    anchorX: number,
    groundY: number,
    onChosen: (route: StageRouteId) => void
  ) {
    this.scene = scene;
    this.groundY = groundY;
    this.onChosen = onChosen;

    let ax = Phaser.Math.Clamp(anchorX - 260, 160, 2240);
    let bx = Phaser.Math.Clamp(anchorX + 260, 160, 2240);
    if (bx - ax < 420) {
      const mid = Phaser.Math.Clamp((ax + bx) / 2, 380, 2020);
      ax = mid - 230;
      bx = mid + 230;
    }

    this.gates.push(
      this.buildGate('A', ax, 0x38f2d1, 'A · 玄方正道', '常規 W3–W4 → 天傀劫煞'),
      this.buildGate('B', bx, 0xff7a3d, 'B · 夢樞異變', '高壓異變 · 獎勵 ×1.5')
    );
    this.redraw();
  }

  private buildGate(
    route: StageRouteId,
    x: number,
    color: number,
    titleStr: string,
    subStr: string
  ): GateVisual {
    const backGfx = this.scene.add.graphics().setDepth(4.6);
    const fxGfx = this.scene.add.graphics().setDepth(4.8);
    const hex = `#${color.toString(16).padStart(6, '0')}`;
    const title = this.scene.add
      .text(x, this.groundY - 258, titleStr, {
        fontFamily: FONT_TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#050a16',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(22);
    const sub = this.scene.add
      .text(x, this.groundY - 232, subStr, {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: hex,
        stroke: '#050a16',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(22);

    // Rise-in reveal
    for (const obj of [backGfx, fxGfx, title, sub]) {
      obj.setAlpha(0);
      this.scene.tweens.add({ targets: obj, alpha: 1, duration: 420, ease: 'Sine.easeOut' });
    }
    backGfx.setPosition(x, this.groundY + 40);
    this.scene.tweens.add({
      targets: backGfx,
      y: this.groundY,
      duration: 460,
      ease: 'Back.easeOut',
    });
    fxGfx.setPosition(x, this.groundY);

    if (route === 'A') {
      this.drawPaifang(backGfx, color);
    } else {
      this.drawRiftRing(backGfx, color);
    }

    return { route, x, color, backGfx, fxGfx, title, sub, progress: 0 };
  }

  /** A 門：青玉牌坊＋玄翎雀圖騰（local space, feet at y=0） */
  private drawPaifang(g: Phaser.GameObjects.Graphics, color: number): void {
    const jade = 0xdff3ee;
    const jadeShade = 0x8fb7ae;
    const gold = 0xe8c77b;
    g.fillStyle(0x020617, 0.35);
    g.fillEllipse(0, -2, 200, 26);
    // Pillars
    for (const px of [-62, 62]) {
      g.fillStyle(jadeShade, 1);
      g.fillRect(px - 11, -196, 22, 196);
      g.fillStyle(jade, 1);
      g.fillRect(px - 11, -196, 13, 196);
      g.lineStyle(1.6, gold, 0.9);
      g.strokeRect(px - 11, -196, 22, 196);
      g.fillStyle(gold, 1);
      g.fillRect(px - 15, -14, 30, 14);
    }
    // Double eave roof beams
    g.fillStyle(0x1e3a3a, 1);
    g.fillTriangle(-102, -196, 102, -196, 0, -224);
    g.fillStyle(jade, 1);
    g.fillRect(-92, -196, 184, 14);
    g.fillRect(-76, -160, 152, 10);
    g.lineStyle(1.8, gold, 0.95);
    g.strokeRect(-92, -196, 184, 14);
    g.strokeRect(-76, -160, 152, 10);
    // Upturned eave tips
    g.lineStyle(3, gold, 0.95);
    g.lineBetween(-102, -196, -112, -206);
    g.lineBetween(102, -196, 112, -206);
    // Xuanling bird totem plaque
    g.fillStyle(0x0b1c24, 0.95);
    g.fillRect(-24, -182, 48, 20);
    g.lineStyle(1.4, color, 0.95);
    g.strokeRect(-24, -182, 48, 20);
    g.lineStyle(2, color, 1);
    g.lineBetween(-14, -168, 0, -177);
    g.lineBetween(0, -177, 14, -168);
    g.lineBetween(0, -177, 0, -165);
  }

  /** B 門：碎裂朱紅宮燈圓環＋金紅裂隙（local space） */
  private drawRiftRing(g: Phaser.GameObjects.Graphics, color: number): void {
    const gold = 0xfacc15;
    g.fillStyle(0x020617, 0.35);
    g.fillEllipse(0, -2, 200, 26);
    // Stone base
    g.fillStyle(0x3b1d16, 1);
    g.fillRect(-46, -18, 92, 18);
    g.lineStyle(1.6, gold, 0.85);
    g.strokeRect(-46, -18, 92, 18);
    // Broken vermilion lantern ring (gap at upper right = rift crack)
    g.lineStyle(12, 0x9f1d1d, 1);
    g.beginPath();
    g.arc(0, -112, 86, Phaser.Math.DegToRad(-30), Phaser.Math.DegToRad(285), false);
    g.strokePath();
    g.lineStyle(3, gold, 0.95);
    g.beginPath();
    g.arc(0, -112, 93, Phaser.Math.DegToRad(-28), Phaser.Math.DegToRad(283), false);
    g.strokePath();
    g.lineStyle(2, color, 0.9);
    g.beginPath();
    g.arc(0, -112, 78, Phaser.Math.DegToRad(-32), Phaser.Math.DegToRad(287), false);
    g.strokePath();
    // Hanging lantern tassels
    for (const a of [200, 250, 160]) {
      const rad = Phaser.Math.DegToRad(a);
      const lx = Math.cos(rad) * 92;
      const ly = -112 + Math.sin(rad) * 92;
      g.fillStyle(0xdc2626, 1);
      g.fillRoundedRect(lx - 6, ly - 4, 12, 16, 3);
      g.fillStyle(0xfef08a, 0.95);
      g.fillRect(lx - 2, ly, 4, 8);
    }
  }

  public update(delta: number, playerX: number, playerBottomY: number): void {
    if (this.disposed || this.resolved) return;
    this.clock += delta;

    for (const gate of this.gates) {
      const inside =
        Math.abs(playerX - gate.x) <= 58 && playerBottomY >= this.groundY - 60;
      gate.progress = inside
        ? Math.min(this.HOLD_MS, gate.progress + delta)
        : Math.max(0, gate.progress - delta * 2);
      if (gate.progress >= this.HOLD_MS) {
        this.resolve(gate);
        return;
      }
    }

    this.redrawAccum += delta;
    if (this.redrawAccum >= 33) {
      this.redrawAccum = 0;
      this.redraw();
    }
  }

  private redraw(): void {
    const t = this.clock * 0.001;
    for (const gate of this.gates) {
      const g = gate.fxGfx;
      g.clear();
      const ratio = gate.progress / this.HOLD_MS;
      // Ground beckon ring
      const pulse = 0.6 + 0.4 * Math.sin(t * 4 + (gate.route === 'A' ? 0 : 1.6));
      g.fillStyle(gate.color, 0.1 + ratio * 0.18);
      g.fillEllipse(0, -3, 150, 150 * 0.3);
      g.lineStyle(2.2, gate.color, 0.55 + pulse * 0.35);
      g.strokeEllipse(0, -3, 150, 150 * 0.3);
      // Hold-progress arc on the ground ring
      if (ratio > 0) {
        g.lineStyle(4, 0xffffff, 0.95);
        g.beginPath();
        g.arc(0, -3, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
        g.strokePath();
      }
      if (gate.route === 'A') {
        // Rising jade motes between the pillars
        for (let i = 0; i < 6; i++) {
          const k = (t * 0.6 + i / 6) % 1;
          g.fillStyle(i % 2 === 0 ? 0x99f6e4 : 0xe8c77b, 0.8 * Math.sin(k * Math.PI));
          g.fillCircle(-36 + i * 14, -10 - k * 170, 2.4);
        }
      } else {
        // Swirling dusk rift inside the ring
        for (let i = 0; i < 3; i++) {
          const r = 30 + i * 16 + Math.sin(t * 3 + i) * 4;
          g.lineStyle(2, i === 1 ? 0xfacc15 : gate.color, 0.65);
          g.beginPath();
          g.arc(0, -112, r, t * (1.4 + i * 0.4), t * (1.4 + i * 0.4) + Math.PI * 1.3, false);
          g.strokePath();
        }
        for (let i = 0; i < 5; i++) {
          const k = (t * 0.8 + i / 5) % 1;
          g.fillStyle(0xff9a5a, 0.85 * Math.sin(k * Math.PI));
          g.fillCircle(-30 + i * 15, -40 - k * 150, 2.2);
        }
      }
    }
  }

  private resolve(gate: GateVisual): void {
    this.resolved = true;
    const flash = this.scene.add
      .ellipse(gate.x, this.groundY - 100, 120, 240, gate.color, 0.35)
      .setDepth(15);
    this.scene.tweens.add({
      targets: flash,
      scaleX: 2.2,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });
    for (const other of this.gates) {
      const targets = [other.backGfx, other.fxGfx, other.title, other.sub];
      this.scene.tweens.add({
        targets,
        alpha: 0,
        duration: other === gate ? 520 : 260,
        delay: other === gate ? 240 : 0,
      });
    }
    this.onChosen(gate.route);
  }

  public destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const gate of this.gates) {
      const objs = [gate.backGfx, gate.fxGfx, gate.title, gate.sub];
      this.scene.tweens.killTweensOf(objs);
      for (const o of objs) o.destroy();
    }
    this.gates.length = 0;
  }
}
