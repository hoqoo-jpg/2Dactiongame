import Phaser from 'phaser';
import {
  FUSION_COLORS,
  createFusionButton,
  drawChamferedRect,
  drawCosmicBackdrop,
} from '../ui/FusionUI';

export class TitleScene extends Phaser.Scene {
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private uiRoot!: Phaser.GameObjects.Container;

  constructor() {
    super('TitleScene');
  }

  create(): void {
    this.backdropGfx = this.add.graphics();
    this.uiRoot = this.add.container(0, 0);

    this.buildVisuals();
    this.layout(this.scale.width, this.scale.height);

    const onResize = (size: Phaser.Structs.Size) => {
      if (this.scene.isActive()) this.layout(size.width, size.height);
    };
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
    });
  }

  private buildVisuals(): void {
    // Glowing center stage ellipse
    const ringGfx = this.add.graphics();
    ringGfx.lineStyle(2, FUSION_COLORS.cyan, 0.35);
    ringGfx.strokeEllipse(0, 210, 820, 120);
    ringGfx.lineStyle(1.5, FUSION_COLORS.gold, 0.45);
    ringGfx.strokeEllipse(0, 210, 620, 84);
    ringGfx.lineStyle(1.5, FUSION_COLORS.gold, 0.25);
    ringGfx.strokeCircle(0, -18, 225);
    ringGfx.lineStyle(1.2, FUSION_COLORS.cyan, 0.22);
    ringGfx.strokeCircle(0, -18, 264);
    this.uiRoot.add(ringGfx);

    // Hero dual stands flanking center emblem
    if (this.textures.exists('stand_qingxiao')) {
      const leftHero = this.add.image(-405, 16, 'stand_qingxiao').setScale(0.95);
      this.uiRoot.add(leftHero);
      this.tweens.add({
        targets: leftHero,
        y: 6,
        duration: 2100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    if (this.textures.exists('stand_huohua')) {
      const rightHero = this.add.image(405, 18, 'stand_huohua').setScale(0.94);
      this.uiRoot.add(rightHero);
      this.tweens.add({
        targets: rightHero,
        y: 8,
        duration: 1950,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Center frosted chamfered title card
    const cardGfx = this.add.graphics();
    drawChamferedRect(
      cardGfx,
      0,
      -10,
      540,
      368,
      20,
      FUSION_COLORS.panelFill,
      0.88,
      FUSION_COLORS.gold,
      0.92,
      2.2
    );
    drawChamferedRect(
      cardGfx,
      0,
      -10,
      524,
      352,
      16,
      undefined,
      0,
      FUSION_COLORS.cyan,
      0.42,
      1.2
    );
    this.uiRoot.add(cardGfx);

    const crossTag = this.add
      .text(0, -142, 'WUTHERING WAVES  ×  HONKAI: STAR RAIL', {
        fontFamily: 'monospace, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textCyan,
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    const title = this.add
      .text(0, -78, '星潮共鳴 · 雙界戰記', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '42px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        stroke: '#070b17',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const subtitle = this.add
      .text(0, -24, '2.5 頭身橫版雙人輪切動作 RPG', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '16px',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);

    const pillText = this.add
      .text(0, 14, '身法彈刀 × 命途歡愉 × 夢州雲海視差', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        color: '#cbd5e1',
        backgroundColor: '#13223b',
        padding: { x: 14, y: 5 },
      })
      .setOrigin(0.5);

    const enterBtn = createFusionButton(this, 0, 96, 300, 62, '進入據點大廳', {
      subLabel: '雙人編隊 · 選關出擊 · 戰鬥手冊',
      fillColor: 0x261421,
      strokeColor: FUSION_COLORS.gold,
      fontSize: '21px',
      textColor: FUSION_COLORS.textGold,
      subColor: '#e2e8f0',
      onClick: () => {
        this.scene.start('HubScene');
      },
    });

    const quickTestBtn = createFusionButton(this, 455, 294, 210, 44, '⚡ 直接測試戰場', {
      fillColor: 0x0f1f2c,
      strokeColor: FUSION_COLORS.cyan,
      fontSize: '14px',
      textColor: FUSION_COLORS.textCyan,
      onClick: () => {
        this.scene.start('BattleScene');
      },
    });

    this.uiRoot.add([
      crossTag,
      title,
      subtitle,
      pillText,
      enterBtn.container,
      quickTestBtn.container,
    ]);
  }

  private layout(w: number, h: number): void {
    drawCosmicBackdrop(this.backdropGfx, w, h);
    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
  }
}
