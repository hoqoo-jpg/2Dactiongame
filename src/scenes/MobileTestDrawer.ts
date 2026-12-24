import Phaser from 'phaser';
import { HudSnapshot } from '../characters/types';
import { EnemyArchetype, TestActionPayload } from '../entities/EnemyTypes';
import { FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';
import { RENDER_SCALE, getLogicalHudSize } from '../core/DisplayScale';

interface DrawerButton {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  baseFill: number;
  baseStroke: number;
}

export class MobileTestDrawer {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly backdrop: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;

  private readonly CARD_W = 760;
  private readonly CARD_H = 540;

  private statusBadge!: Phaser.GameObjects.Text;
  private tipText!: Phaser.GameObjects.Text;
  private waveButtons: Array<{ waveNum: number; btn: DrawerButton }> = [];
  private godBtn!: DrawerButton;
  private freezeBtn!: DrawerButton;

  private opened = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setDepth(80).setVisible(false);

    this.backdrop = scene.add
      .rectangle(640, 360, 1280, 720, 0x020617, 0.65)
      .setInteractive();

    this.card = scene.add.container(640, 360);
    this.root.add([this.backdrop, this.card]);

    this.buildCard();

    this.backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.opened) return;
      const scale = this.card.scaleX || 1;
      const halfW = (this.CARD_W * scale) * 0.5;
      const halfH = (this.CARD_H * scale) * 0.5;
      const px = pointer.x / RENDER_SCALE;
      const py = pointer.y / RENDER_SCALE;
      const outsideX = Math.abs(px - this.card.x) > halfW;
      const outsideY = Math.abs(py - this.card.y) > halfH;
      if (outsideX || outsideY) {
        this.close();
      }
    });
  }

  private buildCard(): void {
    const outerBg = this.scene.add
      .rectangle(0, 0, this.CARD_W, this.CARD_H, 0x020617, 0.96)
      .setStrokeStyle(3, 0xfacc15, 0.95)
      .setInteractive();
    // Absorb pointer events landing on the card padding so they don't pass through
    outerBg.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData
    ) => {
      event.stopPropagation();
    });

    const innerBorder = this.scene.add
      .rectangle(0, 0, this.CARD_W - 8, this.CARD_H - 8, 0x000000, 0)
      .setStrokeStyle(1.5, 0x38bdf8, 0.78);

    const headerTitle = this.scene.add
      .text(-354, -236, '🧪 行動端戰鬥測試台', {
        fontFamily: FONT_TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#facc15',
      })
      .setOrigin(0, 0.5);

    this.statusBadge = this.scene.add
      .text(120, -236, 'W1 · 存活 0/0', {
        fontFamily: FONT_MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#7dd3fc',
        backgroundColor: '#0f172a',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5);

    const closeBtn = this.makeButton(
      304,
      -236,
      108,
      44,
      '✕ 關閉',
      0x1e293b,
      0xf87171,
      '#ffffff',
      '16px',
      () => this.close()
    );

    const divider = this.scene.add.rectangle(0, -202, 712, 2, 0x334155, 0.9);

    const waveHeading = this.scene.add
      .text(-354, -182, '預設 5 波驗證場（點擊立即切換）', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setOrigin(0, 0.5);

    this.card.add([outerBg, innerBorder, headerTitle, this.statusBadge, closeBtn.bg, closeBtn.label, divider, waveHeading]);

    const waveLabels = ['W1 解形煞', 'W2 巡宵制空', 'W3 遊鱗奇綻', 'W4 玄樞精銳', 'W5 天傀BOSS'];
    this.waveButtons = [];
    for (let i = 0; i < waveLabels.length; i++) {
      const waveNum = i + 1;
      const bx = -289 + i * 144.5;
      const isBoss = waveNum === 5;
      const btn = this.makeButton(
        bx,
        -140,
        134,
        52,
        waveLabels[i],
        isBoss ? 0x3b1219 : 0x1e293b,
        isBoss ? 0xfacc15 : 0x475569,
        isBoss ? '#fef08a' : '#e2e8f0',
        '14px',
        () => this.emitAction({ type: 'selectWave', wave: waveNum })
      );
      this.waveButtons.push({ waveNum, btn });
      this.card.add([btn.bg, btn.label]);
    }

    const spawnHeading = this.scene.add
      .text(-354, -90, '單體敵人速召（在前方生成 1 隻指定夢州機傀／Boss）', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setOrigin(0, 0.5);
    this.card.add(spawnHeading);

    const spawnSpecs: Array<{ label: string; archetype: EnemyArchetype; stroke: number }> = [
      { label: '+ 解形煞', archetype: 'swarm', stroke: 0x34d399 },
      { label: '+ 巡宵槍衛', archetype: 'aerial', stroke: 0x38bdf8 },
      { label: '+ 遊鱗機樞', archetype: 'shield', stroke: 0x5eead4 },
      { label: '+ 玄樞劍傀', archetype: 'duelist', stroke: 0xdc2626 },
      { label: '+ 奇綻傀', archetype: 'backline', stroke: 0xa855f7 },
      { label: '+ 天傀BOSS', archetype: 'boss', stroke: 0xfacc15 },
    ];
    for (let i = 0; i < spawnSpecs.length; i++) {
      const sp = spawnSpecs[i];
      const bx = -298 + i * 119.2;
      const btn = this.makeButton(
        bx,
        -48,
        112,
        52,
        sp.label,
        sp.archetype === 'boss' ? 0x3b1219 : 0x0f172a,
        sp.stroke,
        sp.archetype === 'boss' ? '#fef08a' : '#f8fafc',
        '14px',
        () => this.emitAction({ type: 'spawnEnemy', archetype: sp.archetype })
      );
      this.card.add([btn.bg, btn.label]);
    }

    const toolHeading = this.scene.add
      .text(-354, 2, '戰鬥捷徑與測試開關', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setOrigin(0, 0.5);
    this.card.add(toolHeading);

    const rowAButtons: Array<{
      label: string;
      fill: number;
      stroke: number;
      color: string;
      payload: TestActionPayload;
    }> = [
      { label: '⚡ 滿能量(開大)', fill: 0x1e293b, stroke: 0xfacc15, color: '#fef08a', payload: { type: 'fillEnergy' } },
      { label: '✦ 補滿資源', fill: 0x1e293b, stroke: 0x22d3ee, color: '#a5f3fc', payload: { type: 'fillResources' } },
      { label: '❤ 回滿血', fill: 0x1e293b, stroke: 0x34d399, color: '#a7f3d0', payload: { type: 'fullHeal' } },
      { label: '⇄ 立即切人', fill: 0x1e293b, stroke: 0xfb7185, color: '#fecdd3', payload: { type: 'switchChar' } },
    ];
    for (let i = 0; i < rowAButtons.length; i++) {
      const spec = rowAButtons[i];
      const bx = -271 + i * 180.6;
      const btn = this.makeButton(
        bx,
        46,
        170,
        54,
        spec.label,
        spec.fill,
        spec.stroke,
        spec.color,
        '15px',
        () => this.emitAction(spec.payload)
      );
      this.card.add([btn.bg, btn.label]);
    }

    this.godBtn = this.makeButton(
      -271,
      112,
      170,
      54,
      '🛡 無敵：關',
      0x1e293b,
      0x64748b,
      '#e2e8f0',
      '15px',
      () => this.emitAction({ type: 'toggleGodMode' })
    );
    this.freezeBtn = this.makeButton(
      -90.4,
      112,
      170,
      54,
      '🧊 敵AI：運作',
      0x1e293b,
      0x64748b,
      '#e2e8f0',
      '15px',
      () => this.emitAction({ type: 'toggleEnemyFreeze' })
    );
    const resetBtn = this.makeButton(
      90.4,
      112,
      170,
      54,
      '↺ 重置本波',
      0x1e293b,
      0x38bdf8,
      '#bae6fd',
      '15px',
      () => this.emitAction({ type: 'resetWave' })
    );
    const clearBtn = this.makeButton(
      271,
      112,
      170,
      54,
      '🗑 清空場上',
      0x1e293b,
      0xf43f5e,
      '#fecdd3',
      '15px',
      () => this.emitAction({ type: 'clearEnemies' })
    );

    const finishBtn = this.makeButton(
      -180,
      166,
      340,
      44,
      '🏁 模擬通關 → 結算茶歇頁',
      0x1e1b2e,
      0xe8c77b,
      '#fef08a',
      '14px',
      () => {
        this.close();
        this.scene.game.events.emit('hud:finishBattle');
      }
    );
    const gateBtn = this.makeButton(
      96,
      166,
      170,
      44,
      '💀 傳送魔窟',
      0x1e293b,
      0x5eead4,
      '#ccfbf1',
      '14px',
      () => { this.close(); this.emitAction({ type: 'warpRoom', roomId: 'r05_den' }); }
    );
    const jieyanBtn = this.makeButton(
      271,
      166,
      170,
      44,
      '⚔ 傳送BOSS',
      0x2a1208,
      0xff7a3d,
      '#ffd2b0',
      '14px',
      () => { this.close(); this.emitAction({ type: 'warpRoom', roomId: 'r08_boss' }); }
    );

    const tipBox = this.scene.add
      .rectangle(0, 224, 712, 62, 0x0f172a, 0.94)
      .setStrokeStyle(1.5, 0x334155, 0.95);
    this.tipText = this.scene.add
      .text(-342, 224, '', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        color: '#e2e8f0',
        wordWrap: { width: 684, useAdvancedWrap: true },
        lineSpacing: 3,
      })
      .setOrigin(0, 0.5);

    this.card.add([
      this.godBtn.bg,
      this.godBtn.label,
      this.freezeBtn.bg,
      this.freezeBtn.label,
      resetBtn.bg,
      resetBtn.label,
      clearBtn.bg,
      clearBtn.label,
      finishBtn.bg,
      finishBtn.label,
      gateBtn.bg,
      gateBtn.label,
      jieyanBtn.bg,
      jieyanBtn.label,
      tipBox,
      this.tipText,
    ]);
  }

  private makeButton(
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    fillColor: number,
    strokeColor: number,
    textColor: string,
    fontSize: string,
    onTap: () => void
  ): DrawerButton {
    const bg = this.scene.add
      .rectangle(x, y, w, h, fillColor, 0.95)
      .setStrokeStyle(2, strokeColor, 0.95)
      .setInteractive({ useHandCursor: true });

    const label = this.scene.add
      .text(x, y, text, {
        fontFamily: FONT_UI,
        fontSize,
        fontStyle: 'bold',
        color: textColor,
      })
      .setOrigin(0.5);

    const btn: DrawerButton = { bg, label, baseFill: fillColor, baseStroke: strokeColor };

    bg.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData
    ) => {
      event.stopPropagation();
      bg.setScale(0.95);
      label.setScale(0.95);
      bg.setFillStyle(strokeColor, 0.35);
      onTap();
    });

    const restore = () => {
      bg.setScale(1);
      label.setScale(1);
      bg.setFillStyle(btn.baseFill, 0.95);
    };
    bg.on('pointerup', restore);
    bg.on('pointerout', restore);

    return btn;
  }

  private emitAction(payload: TestActionPayload): void {
    this.scene.game.events.emit('hud:testAction', payload);
  }

  public isOpen(): boolean {
    return this.opened;
  }

  public open(): void {
    this.opened = true;
    this.root.setVisible(true);
    const lsz = getLogicalHudSize(this.scene);
    const targetScale = this.computeCardScale(lsz.width, lsz.height);
    this.card.setScale(targetScale * 0.94);
    this.scene.tweens.killTweensOf(this.card);
    this.scene.tweens.add({
      targets: this.card,
      scale: targetScale,
      duration: 130,
      ease: 'Back.easeOut',
    });
  }

  public close(): void {
    this.opened = false;
    this.root.setVisible(false);
  }

  public toggle(): void {
    if (this.opened) {
      this.close();
    } else {
      this.open();
    }
  }

  private computeCardScale(width: number, height: number): number {
    return Math.min(1, (width - 48) / this.CARD_W, (height - 40) / this.CARD_H);
  }

  public layout(width: number, height: number): void {
    this.backdrop.setPosition(width / 2, height / 2).setDisplaySize(width + 80, height + 80);
    this.card.setPosition(width / 2, height / 2);
    this.card.setScale(this.computeCardScale(width, height));
  }

  public sync(snap: HudSnapshot): void {
    this.statusBadge.setText(
      `W${snap.wave.waveIndex} · 存活 ${snap.wave.aliveCount}/${snap.wave.totalCount}`
    );
    this.tipText.setText(`💡 波次驗證提示：${snap.wave.tip}`);

    for (const item of this.waveButtons) {
      const active = item.waveNum === snap.wave.waveIndex;
      item.btn.baseFill = active ? 0x0284c7 : 0x1e293b;
      item.btn.baseStroke = active ? 0x7dd3fc : 0x475569;
      item.btn.bg
        .setFillStyle(item.btn.baseFill, 0.96)
        .setStrokeStyle(2, item.btn.baseStroke, 0.98);
      item.btn.label.setColor(active ? '#ffffff' : '#cbd5e1');
    }

    const god = snap.testState.godMode;
    this.godBtn.baseFill = god ? 0x065f46 : 0x1e293b;
    this.godBtn.baseStroke = god ? 0x34d399 : 0x64748b;
    this.godBtn.bg
      .setFillStyle(this.godBtn.baseFill, 0.96)
      .setStrokeStyle(2, this.godBtn.baseStroke, 0.98);
    this.godBtn.label
      .setText(god ? '🛡 無敵：開' : '🛡 無敵：關')
      .setColor(god ? '#a7f3d0' : '#e2e8f0');

    const frozen = snap.testState.enemyAiFrozen;
    this.freezeBtn.baseFill = frozen ? 0x1e3a8a : 0x1e293b;
    this.freezeBtn.baseStroke = frozen ? 0x60a5fa : 0x64748b;
    this.freezeBtn.bg
      .setFillStyle(this.freezeBtn.baseFill, 0.96)
      .setStrokeStyle(2, this.freezeBtn.baseStroke, 0.98);
    this.freezeBtn.label
      .setText(frozen ? '🧊 敵AI：暫停' : '🧊 敵AI：運作')
      .setColor(frozen ? '#bfdbfe' : '#e2e8f0');
  }
}
