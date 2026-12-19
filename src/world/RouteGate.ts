import Phaser from 'phaser';
import { FONT_TITLE, FONT_UI } from '../ui/fonts';
import { StageRouteId } from '../entities/EnemyTypes';
import { ensureStage1PropAnims } from './MuramasaRoomProps';

interface GateVisual {
  route: StageRouteId;
  x: number;
  color: number;
  container: Phaser.GameObjects.Container;
  fxGfx: Phaser.GameObjects.Graphics;
  title: Phaser.GameObjects.Text;
  sub: Phaser.GameObjects.Text;
  progress: number;
}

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

    ensureStage1PropAnims(scene);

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
    const container = this.scene.add.container(x, this.groundY + 40).setDepth(4.6).setAlpha(0);
    const fxGfx = this.scene.add.graphics({ x, y: this.groundY }).setDepth(4.8).setAlpha(0);

    if (
      this.scene.textures.exists('prop_portal_vortex_strip') &&
      this.scene.anims.exists('prop_portal_vortex_loop')
    ) {
      const vortex = this.scene.add
        .sprite(0, -98, 'prop_portal_vortex_strip', 0)
        .setDisplaySize(142, 152)
        .setTint(route === 'A' ? 0xffffff : 0xff8a4c)
        .setBlendMode(Phaser.BlendModes.ADD);
      vortex.play('prop_portal_vortex_loop');
      container.add(vortex);
    }

    if (this.scene.textures.exists('prop_paifang_hollow')) {
      const arch = this.scene.add
        .image(0, 8, 'prop_paifang_hollow')
        .setOrigin(0.5, 1)
        .setDisplaySize(222, 224)
        .setTint(route === 'A' ? 0xffffff : 0xffc8b0);
      container.add(arch);
    }

    const hex = `#${color.toString(16).padStart(6, '0')}`;
    const title = this.scene.add
      .text(x, this.groundY - 254, titleStr, {
        fontFamily: FONT_TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#050a16',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setAlpha(0);
    const sub = this.scene.add
      .text(x, this.groundY - 228, subStr, {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: hex,
        stroke: '#050a16',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setAlpha(0);

    for (const obj of [fxGfx, title, sub]) {
      this.scene.tweens.add({ targets: obj, alpha: 1, duration: 420, ease: 'Sine.easeOut' });
    }
    this.scene.tweens.add({
      targets: container,
      y: this.groundY,
      alpha: 1,
      duration: 460,
      ease: 'Back.easeOut',
    });

    return { route, x, color, container, fxGfx, title, sub, progress: 0 };
  }

  public update(delta: number, playerX: number, playerBottomY: number): void {
    if (this.disposed || this.resolved) return;
    this.clock += delta;

    for (const gate of this.gates) {
      const inside =
        Math.abs(playerX - gate.x) <= 62 && playerBottomY >= this.groundY - 65;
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
      const pulse = 0.6 + 0.4 * Math.sin(t * 4 + (gate.route === 'A' ? 0 : 1.6));
      g.fillStyle(gate.color, 0.1 + ratio * 0.18);
      g.fillEllipse(0, -3, 156, 46);
      g.lineStyle(2.2, gate.color, 0.55 + pulse * 0.35);
      g.strokeEllipse(0, -3, 156, 46);
      if (ratio > 0) {
        g.lineStyle(4, 0xffffff, 0.95);
        g.beginPath();
        g.arc(0, -3, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
        g.strokePath();
      }
    }
  }

  private resolve(gate: GateVisual): void {
    this.resolved = true;
    const flash = this.scene.add
      .ellipse(gate.x, this.groundY - 104, 130, 240, gate.color, 0.35)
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
      const targets = [other.container, other.fxGfx, other.title, other.sub];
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
      const objs = [gate.container, gate.fxGfx, gate.title, gate.sub];
      this.scene.tweens.killTweensOf(objs);
      gate.container.destroy(true);
      gate.fxGfx.destroy();
      gate.title.destroy();
      gate.sub.destroy();
    }
    this.gates.length = 0;
  }
}
