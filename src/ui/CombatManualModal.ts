import Phaser from 'phaser';
import { gameState } from '../core/GameState';
import {
  MANUAL_BASIC_ITEMS,
  MANUAL_ENEMY_ITEMS,
  getDuoSynergyText,
  getRosterEntry,
} from '../data/rosterCatalog';
import {
  FUSION_COLORS,
  FusionButtonHandle,
  createFusionButton,
  createObsidianNineSlicePanel,
  drawChamferedRect,
} from './FusionUI';
import { FONT_MONO, FONT_TITLE, FONT_UI } from './fonts';
import { RENDER_SCALE, getLogicalHudSize } from '../core/DisplayScale';

type ManualTab = 'basics' | 'party' | 'enemies';

export interface CombatManualOptions {
  mode: 'hub' | 'battle_pause';
  onClose?: () => void;
  onFinishBattle?: () => void;
  onReturnHub?: () => void;
}

export class CombatManualModal {
  private readonly scene: Phaser.Scene;
  private readonly opts: CombatManualOptions;
  private readonly root: Phaser.GameObjects.Container;
  private readonly backdrop: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;
  private readonly bodyContainer: Phaser.GameObjects.Container;

  private readonly CARD_W = 820;
  private readonly CARD_H = 566;

  private activeTab: ManualTab = 'basics';
  private tabButtons: Array<{ id: ManualTab; handle: FusionButtonHandle }> = [];
  private opened = false;

  constructor(scene: Phaser.Scene, opts: CombatManualOptions) {
    this.scene = scene;
    this.opts = opts;

    this.root = scene.add.container(0, 0).setDepth(95).setVisible(false);
    this.backdrop = scene.add
      .rectangle(scene.scale.width / 2, scene.scale.height / 2, 1280, 720, 0x030712, 0.74)
      .setInteractive();

    this.backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.opened) return;
      const div = this.opts.mode === 'battle_pause' ? RENDER_SCALE : 1;
      const px = pointer.x / div;
      const py = pointer.y / div;
      const scale = this.card.scaleX || 1;
      const outsideX = Math.abs(px - this.card.x) > (this.CARD_W * scale) * 0.5;
      const outsideY = Math.abs(py - this.card.y) > (this.CARD_H * scale) * 0.5;
      if (outsideX || outsideY) {
        this.close();
      }
    });

    this.card = scene.add.container(scene.scale.width / 2, scene.scale.height / 2);
    this.bodyContainer = scene.add.container(0, 0);
    this.root.add([this.backdrop, this.card]);

    this.buildFrame();
    this.layout(scene.scale.width, scene.scale.height);
  }

  private buildFrame(): void {
    const bgGfx = createObsidianNineSlicePanel(this.scene, 0, 0, this.CARD_W, this.CARD_H, {
      alpha: 0.98,
      showCrest: true,
      fallbackBorderColor: FUSION_COLORS.gold,
    });
    const innerLine = this.scene.add.graphics();
    drawChamferedRect(
      innerLine,
      0,
      0,
      this.CARD_W - 28,
      this.CARD_H - 28,
      12,
      undefined,
      0,
      FUSION_COLORS.cyan,
      0.24,
      1.1
    );
    bgGfx.add(innerLine);

    // Absorb pointer taps inside the modal padding
    const cardBlocker = this.scene.add
      .zone(0, 0, this.CARD_W, this.CARD_H)
      .setInteractive();
    cardBlocker.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        ev?: Phaser.Types.Input.EventData
      ) => {
        ev?.stopPropagation();
      }
    );

    const title = this.scene.add
      .text(-378, -222, '📖 雙界作戰手冊 & 實戰指南', {
        fontFamily: FONT_TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0, 0.5);

    const closeBtn = createFusionButton(this.scene, 332, -222, 108, 42, '✕ 關閉', {
      fillColor: 0x1e293b,
      strokeColor: FUSION_COLORS.rose,
      fontSize: '15px',
      onClick: () => this.close(),
    });

    const tabs: Array<{ id: ManualTab; text: string; x: number }> = [
      { id: 'basics', text: '① 基礎操作與閃避', x: -242 },
      { id: 'party', text: '② 出戰雙人機制', x: -16 },
      { id: 'enemies', text: '③ 敵方預警對策', x: 210 },
    ];

    this.tabButtons = tabs.map((t) => {
      const handle = createFusionButton(this.scene, t.x, -162, 212, 42, t.text, {
        fillColor: FUSION_COLORS.panelAlt,
        strokeColor: FUSION_COLORS.slateStroke,
        fontSize: '14px',
        onClick: () => {
          this.activeTab = t.id;
          this.refreshTabState();
          this.renderBody();
        },
      });
      return { id: t.id, handle };
    });

    this.card.add([
      cardBlocker,
      bgGfx,
      title,
      closeBtn.container,
      ...this.tabButtons.map((t) => t.handle.container),
      this.bodyContainer,
    ]);

    if (this.opts.mode === 'battle_pause') {
      const resumeBtn = createFusionButton(this.scene, -242, 240, 214, 46, '▶ 繼續戰鬥', {
        fillColor: 0x0f2a2a,
        strokeColor: FUSION_COLORS.cyan,
        fontSize: '16px',
        onClick: () => this.close(),
      });
      const finishBtn = createFusionButton(this.scene, 0, 240, 232, 46, '🏁 立即結算戰役', {
        fillColor: 0x2b1d14,
        strokeColor: FUSION_COLORS.gold,
        fontSize: '16px',
        onClick: () => {
          this.close(false);
          this.opts.onFinishBattle?.();
        },
      });
      const hubBtn = createFusionButton(this.scene, 242, 240, 214, 46, '⌂ 返回據點大廳', {
        fillColor: 0x241320,
        strokeColor: FUSION_COLORS.rose,
        fontSize: '16px',
        onClick: () => {
          this.close(false);
          this.opts.onReturnHub?.();
        },
      });
      this.card.add([resumeBtn.container, finishBtn.container, hubBtn.container]);
    }
  }

  private refreshTabState(): void {
    for (const tb of this.tabButtons) {
      const active = tb.id === this.activeTab;
      tb.handle.setAccent(
        active ? FUSION_COLORS.cyan : FUSION_COLORS.slateStroke,
        active ? 0x132b36 : FUSION_COLORS.panelAlt
      );
    }
  }

  private renderBody(): void {
    this.bodyContainer.removeAll(true);

    if (this.activeTab === 'basics' || this.activeTab === 'enemies') {
      const list = this.activeTab === 'basics' ? MANUAL_BASIC_ITEMS : MANUAL_ENEMY_ITEMS;
      const startY = this.opts.mode === 'battle_pause' ? -90 : -80;
      const rowGap = this.opts.mode === 'battle_pause' ? 74 : 84;
      const rowH = rowGap - 10;

      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const y = startY + i * rowGap;
        const g = this.scene.add.graphics();
        drawChamferedRect(
          g,
          0,
          y,
          756,
          rowH,
          10,
          FUSION_COLORS.panelAlt,
          0.92,
          item.accentColor,
          0.55,
          1.4
        );

        const badge = this.scene.add
          .text(-360, y - 13, item.badge, {
            fontFamily: FONT_MONO,
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#0f172a',
            backgroundColor: `#${item.accentColor.toString(16).padStart(6, '0')}`,
            padding: { x: 8, y: 3 },
          })
          .setOrigin(0, 0.5);

        const title = this.scene.add
          .text(-210, y - 13, item.title, {
            fontFamily: FONT_UI,
            fontSize: '15px',
            fontStyle: 'bold',
            color: FUSION_COLORS.textWhite,
          })
          .setOrigin(0, 0.5);

        const detail = this.scene.add
          .text(-360, y + 13, item.detail, {
            fontFamily: FONT_UI,
            fontSize: '14px',
            color: '#cbd5e1',
            wordWrap: { width: 716, useAdvancedWrap: true },
          })
          .setOrigin(0, 0.5);

        this.bodyContainer.add([g, badge, title, detail]);
      }
      return;
    }

    // Tab 2: Active Party Duo Mechanics (strictly data-driven from gameState.party)
    const [leadId, subId] = gameState.party;
    const duoSynergy = this.scene.add
      .text(0, -112, getDuoSynergyText(leadId, subId), {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        backgroundColor: '#17253a',
        padding: { x: 14, y: 5 },
      })
      .setOrigin(0.5);
    this.bodyContainer.add(duoSynergy);

    const cards: Array<{ id: typeof leadId; tag: string; cx: number }> = [
      { id: leadId, tag: '1P 首發', cx: -192 },
      { id: subId, tag: '2P 副手', cx: 192 },
    ];

    const panelH = this.opts.mode === 'battle_pause' ? 296 : 312;
    const panelCy = this.opts.mode === 'battle_pause' ? 48 : 58;

    for (const c of cards) {
      const entry = getRosterEntry(c.id);
      const g = this.scene.add.graphics();
      drawChamferedRect(
        g,
        c.cx,
        panelCy,
        366,
        panelH,
        12,
        FUSION_COLORS.panelAlt,
        0.95,
        entry.themeColor,
        0.82,
        1.8
      );
      this.bodyContainer.add(g);

      const head = this.scene.add
        .text(c.cx - 166, panelCy - panelH / 2 + 22, `${c.tag}・${entry.name}（${entry.roleTag}）`, {
          fontFamily: FONT_TITLE,
          fontSize: '15px',
          fontStyle: 'bold',
          color: `#${entry.themeColor.toString(16).padStart(6, '0')}`,
        })
        .setOrigin(0, 0.5);
      this.bodyContainer.add(head);

      const bullets = entry.mechanicsGuide.map((line) => `• ${line}`).join('\n');
      const isPause = this.opts.mode === 'battle_pause';
      const body = this.scene.add
        .text(c.cx - 166, panelCy - panelH / 2 + 38, bullets, {
          fontFamily: FONT_UI,
          fontSize: isPause ? '12.5px' : '13px',
          color: '#e2e8f0',
          wordWrap: { width: 336, useAdvancedWrap: true },
          lineSpacing: isPause ? 3.5 : 4.5,
        })
        .setOrigin(0, 0);
      this.bodyContainer.add(body);
    }
  }

  public isOpen(): boolean {
    return this.opened;
  }

  public open(initialTab?: ManualTab): void {
    if (initialTab) this.activeTab = initialTab;
    this.opened = true;
    this.refreshTabState();
    this.renderBody();
    this.root.setVisible(true);
    if (this.opts.mode === 'battle_pause') {
      const lsz = getLogicalHudSize(this.scene);
      this.layout(lsz.width, lsz.height);
    } else {
      this.layout(this.scene.scale.width, this.scene.scale.height);
    }
  }

  public close(triggerCallback = true): void {
    if (!this.opened) return;
    this.opened = false;
    this.root.setVisible(false);
    if (triggerCallback) {
      this.opts.onClose?.();
    }
  }

  public layout(width: number, height: number): void {
    this.backdrop.setPosition(width / 2, height / 2).setDisplaySize(width + 80, height + 80);
    const maxScale = this.opts.mode === 'hub' ? RENDER_SCALE : 1;
    const padX = 28 * maxScale;
    const padY = 20 * maxScale;
    const scale = Math.min(maxScale, (width - padX) / this.CARD_W, (height - padY) / this.CARD_H);
    this.card.setPosition(width / 2, height / 2).setScale(scale);
  }

  public destroy(): void {
    this.root.destroy(true);
  }
}
