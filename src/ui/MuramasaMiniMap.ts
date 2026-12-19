import Phaser from 'phaser';
import { HudRoomMapState, HudRoomNodeMini } from '../entities/EnemyTypes';
import { FONT_MONO, FONT_TITLE, FONT_UI } from './fonts';
import { FUSION_COLORS, createObsidianNineSlicePanel, drawChamferedRect } from './FusionUI';

/**
 * Muramasa-Style Translucent Room Grid Mini-Map + Instant Sanctuary Fast-Travel Overlay
 * + Context-Sensitive Off-Party Barrier Breaker Pill (`⇄ 臨時喚出千咲/火花破障`).
 */
export class MuramasaMiniMap {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly mapGfx: Phaser.GameObjects.Graphics;
  private readonly roomTitleTxt: Phaser.GameObjects.Text;
  private readonly mapHitZone: Phaser.GameObjects.Zone;

  // Context prompt pill when standing next to a barrier belonging to an off-party hero
  private readonly assistContainer: Phaser.GameObjects.Container;
  private readonly assistGfx: Phaser.GameObjects.Graphics;
  private readonly assistTxt: Phaser.GameObjects.Text;
  private readonly assistZone: Phaser.GameObjects.Zone;

  // Expandable Fast-Travel Modal
  private travelModal: Phaser.GameObjects.Container | null = null;
  private latestState: HudRoomMapState | null = null;
  private lastRenderSignature = '';
  private logicalW = 1280;
  private logicalH = 720;

  private readonly BOX_W = 186;
  private readonly BOX_H = 68;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setDepth(24);
    this.mapGfx = scene.add.graphics();
    this.roomTitleTxt = scene.add
      .text(0, -this.BOX_H / 2 + 11, '玄方雲域 · R01', {
        fontFamily: FONT_MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fef08a',
      })
      .setOrigin(0.5);

    this.mapHitZone = scene.add
      .zone(0, 0, this.BOX_W, this.BOX_H)
      .setInteractive({ useHandCursor: true });
    this.mapHitZone.on('pointerdown', () => {
      if (!this.latestState) return;
      this.toggleFastTravelModal();
    });

    this.root.add([this.mapGfx, this.roomTitleTxt, this.mapHitZone]);

    // Quick-Assist Barrier Breaker Pill (top-center below boss bar / wave card)
    this.assistContainer = scene.add.container(640, 108).setDepth(38).setVisible(false);
    this.assistGfx = scene.add.graphics();
    this.assistTxt = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        fontSize: '13.5px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#050914',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.assistZone = scene.add
      .zone(0, 0, 310, 40)
      .setInteractive({ useHandCursor: true });
    this.assistZone.on('pointerdown', () => {
      this.scene.game.events.emit('hud:assistBreakBarrier');
    });
    this.assistContainer.add([this.assistGfx, this.assistTxt, this.assistZone]);
  }

  public isModalOpen(): boolean {
    return this.travelModal !== null;
  }

  public layout(width: number, height: number, safeRight: number, safeTop: number): void {
    this.logicalW = width;
    this.logicalH = height;
    // Anchor neatly to the left of the top-right Wave Pill so nothing overlaps!
    const mx = width - safeRight - 388;
    const my = safeTop + 38;
    this.root.setPosition(mx, my);
    this.assistContainer.setPosition(width * 0.5, safeTop + 98);
    if (this.travelModal) {
      this.closeFastTravelModal();
    }
  }

  public sync(state: HudRoomMapState | undefined): void {
    if (!state) {
      this.root.setVisible(false);
      this.assistContainer.setVisible(false);
      return;
    }
    this.root.setVisible(true);
    this.latestState = state;

    // Context assist pill
    if (state.promptActionText && !state.ambushLocked) {
      this.assistContainer.setVisible(true);
      this.assistTxt.setText(state.promptActionText);
      this.assistGfx.clear();
      drawChamferedRect(this.assistGfx, 0, 0, 316, 38, 9, 0x1a0818, 0.92, 0xf43f5e, 0.95, 1.8);
    } else {
      this.assistContainer.setVisible(false);
    }

    const sig = `${state.currentRoomId}|${state.ambushLocked}|${state.nodes
      .map((n) => `${n.id}:${n.visited ? 1 : 0}${n.cleared ? 1 : 0}${n.lockedBarrier ?? ''}`)
      .join(',')}`;
    if (sig === this.lastRenderSignature) return;
    this.lastRenderSignature = sig;

    this.roomTitleTxt.setText(
      `${state.currentRoomCode} · ${state.currentRoomName}${state.ambushLocked ? ' 🔒' : ' [地圖]'}`
    );

    const g = this.mapGfx;
    g.clear();
    drawChamferedRect(
      g,
      0,
      0,
      this.BOX_W,
      this.BOX_H,
      10,
      0x061020,
      0.74,
      state.ambushLocked ? 0xf43f5e : 0x5eead4,
      0.62,
      1.3
    );

    // Draw 6x3 Muramasa grid cells (col 0..5, row 0..2)
    const cellW = 22;
    const cellH = 11;
    const gapX = 5;
    const gapY = 4;
    const startX = -((6 * cellW + 5 * gapX) * 0.5) + cellW * 0.5;
    const startY = -6;

    const nodePos = (n: HudRoomNodeMini) => ({
      x: startX + n.col * (cellW + gapX),
      y: startY + n.row * (cellH + gapY),
    });

    // Subtle corridor connectors between adjacent cells
    g.lineStyle(1.3, 0x475569, 0.65);
    for (let i = 0; i < state.nodes.length; i++) {
      for (let j = i + 1; j < state.nodes.length; j++) {
        const a = state.nodes[i];
        const b = state.nodes[j];
        if (!a.visited && !b.visited) continue;
        if (Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1) {
          const pa = nodePos(a);
          const pb = nodePos(b);
          g.lineBetween(pa.x, pa.y, pb.x, pb.y);
        }
      }
    }

    for (const n of state.nodes) {
      const { x, y } = nodePos(n);
      let fill = 0x1e293b;
      let stroke = 0x475569;
      let alpha = n.visited ? 0.92 : 0.38;

      if (n.current) {
        fill = 0xfef08a;
        stroke = 0xffffff;
        alpha = 1;
      } else if (n.kind === 'sanctuary') {
        fill = 0x0d9488;
        stroke = 0x5eead4;
      } else if (n.kind === 'trial_den') {
        fill = 0x881337;
        stroke = 0xf43f5e;
      } else if (n.kind === 'boss') {
        fill = 0x78350f;
        stroke = 0xfacc15;
      } else if (n.cleared) {
        fill = 0x1e3a5f;
        stroke = 0x38bdf8;
      }

      g.fillStyle(fill, alpha);
      g.fillRoundedRect(x - cellW / 2, y - cellH / 2, cellW, cellH, 2.5);
      g.lineStyle(n.current ? 1.8 : 1.1, stroke, alpha);
      g.strokeRoundedRect(x - cellW / 2, y - cellH / 2, cellW, cellH, 2.5);

      if (n.lockedBarrier) {
        const lockCol =
          n.lockedBarrier === 'chisa_scissor'
            ? 0xf43f5e
            : n.lockedBarrier === 'huohua_beam'
              ? 0xfacc15
              : 0xffffff;
        g.fillStyle(lockCol, 1);
        g.fillCircle(x, y, 2.4);
      }
    }
  }

  private toggleFastTravelModal(): void {
    if (this.travelModal) {
      this.closeFastTravelModal();
      return;
    }
    const st = this.latestState;
    if (!st) return;

    const modal = this.scene.add.container(0, 0).setDepth(76);
    this.travelModal = modal;

    const dim = this.scene.add
      .rectangle(this.logicalW / 2, this.logicalH / 2, this.logicalW + 40, this.logicalH + 40, 0x020617, 0.72)
      .setInteractive();
    dim.on('pointerdown', () => this.closeFastTravelModal());

    const cx = this.logicalW / 2;
    const cy = this.logicalH / 2;
    const pw = 680;
    const ph = 390;

    const panel = createObsidianNineSlicePanel(this.scene, cx, cy, pw, ph, {
      alpha: 0.98,
      showCrest: true,
      fallbackBorderColor: FUSION_COLORS.gold,
    });

    const header = this.scene.add
      .text(cx, cy - ph / 2 + 28, '🗺 夢州箱庭地圖 · 信標瞬間傳送（點擊已探索房間立即躍遷）', {
        fontFamily: FONT_TITLE,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fef08a',
      })
      .setOrigin(0.5);

    const subInfo = this.scene.add
      .text(
        cx,
        cy - ph / 2 + 54,
        st.ambushLocked
          ? '⚠ 遭遇戰結界封鎖中，請先殲滅當前房間敵群方可傳送'
          : '✂ 紅點＝千咲命弦封印（通往百傀魔窟）  ·  🔥 黃點＝火花塗鴉暗牆（通往阿哈暗室）',
        {
          fontFamily: FONT_UI,
          fontSize: '12.5px',
          color: st.ambushLocked ? '#fca5a5' : '#99f6e4',
        }
      )
      .setOrigin(0.5);

    modal.add([dim, panel, header, subInfo]);

    const cellW = 94;
    const cellH = 64;
    const gapX = 12;
    const gapY = 16;
    const gridLeft = cx - ((6 * cellW + 5 * gapX) * 0.5) + cellW * 0.5;
    const gridTop = cy - 48;

    for (const n of st.nodes) {
      const nx = gridLeft + n.col * (cellW + gapX);
      const ny = gridTop + n.row * (cellH + gapY);
      const canWarp = n.visited && !n.current && !st.ambushLocked;

      const cg = this.scene.add.graphics();
      const borderCol = n.current
        ? 0xfef08a
        : n.kind === 'trial_den'
          ? 0xf43f5e
          : n.kind === 'sanctuary'
            ? 0x38f2d1
            : n.visited
              ? 0x7dd3fc
              : 0x334155;
      drawChamferedRect(
        cg,
        nx,
        ny,
        cellW,
        cellH,
        8,
        n.current ? 0x26200b : n.visited ? 0x0d1e36 : 0x090f1c,
        0.95,
        borderCol,
        n.visited ? 0.92 : 0.45,
        n.current ? 2.4 : 1.5
      );

      const tagIcon =
        n.kind === 'sanctuary'
          ? '🍵 '
          : n.kind === 'trial_den'
            ? '💀 '
            : n.kind === 'boss'
              ? '⚔ '
              : n.lockedBarrier === 'chisa_scissor'
                ? '✂ '
                : n.lockedBarrier === 'huohua_beam'
                  ? '🔥 '
                  : '';

      const codeTxt = this.scene.add
        .text(nx, ny - 13, `${tagIcon}${n.code}`, {
          fontFamily: FONT_MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: n.current ? '#fef08a' : n.visited ? '#f8fafc' : '#64748b',
        })
        .setOrigin(0.5);

      const nameTxt = this.scene.add
        .text(nx, ny + 10, n.visited || n.lockedBarrier ? n.name.split('・')[0] : '未探索', {
          fontFamily: FONT_UI,
          fontSize: '11.5px',
          color: canWarp ? '#99f6e4' : '#94a3b8',
        })
        .setOrigin(0.5);

      modal.add([cg, codeTxt, nameTxt]);

      if (canWarp) {
        const z = this.scene.add
          .zone(nx, ny, cellW, cellH)
          .setInteractive({ useHandCursor: true });
        z.on('pointerdown', (
          _p: Phaser.Input.Pointer,
          _lx: number,
          _ly: number,
          ev: Phaser.Types.Input.EventData
        ) => {
          ev.stopPropagation();
          this.closeFastTravelModal();
          this.scene.game.events.emit('hud:testAction', { type: 'warpRoom', roomId: n.id });
        });
        modal.add(z);
      }
    }

    const closeZone = this.scene.add
      .text(cx, cy + ph / 2 - 24, '[ 點擊空白處關閉地圖 ]', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#cbd5e1',
      })
      .setOrigin(0.5);
    modal.add(closeZone);
  }

  public closeFastTravelModal(): void {
    if (this.travelModal) {
      if (this.travelModal.scene) this.travelModal.destroy(true);
      this.travelModal = null;
    }
  }

  public destroy(): void {
    this.closeFastTravelModal();
    if (this.root.scene) this.root.destroy(true);
    if (this.assistContainer.scene) this.assistContainer.destroy(true);
  }
}
