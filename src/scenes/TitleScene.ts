import Phaser from 'phaser';
import {
  FUSION_COLORS,
  createFusionButton,
  drawCosmicBackdrop,
  drawOrnateFusionPanel,
  drawResonancePedestal,
} from '../ui/FusionUI';
import { FONT_DISPLAY, FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';

export class TitleScene extends Phaser.Scene {
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private backdropImg: Phaser.GameObjects.Image | null = null;
  private uiRoot!: Phaser.GameObjects.Container;

  constructor() {
    super('TitleScene');
  }

  create(): void {
    const { width, height } = this.scale;

    if (this.textures.exists('ui_bg_hub_cosmos')) {
      this.backdropImg = this.add.image(width / 2, height / 2, 'ui_bg_hub_cosmos').setDepth(-5);
    }
    this.backdropGfx = this.add.graphics().setDepth(-4);
    this.uiRoot = this.add.container(width / 2, height / 2);

    // Pedestals & flanking celestial/cyberpunk hero silhouette rings
    const stageGfx = this.add.graphics();
    stageGfx.lineStyle(2, FUSION_COLORS.cyan, 0.28);
    stageGfx.strokeCircle(-405, 8, 176);
    stageGfx.lineStyle(1.4, FUSION_COLORS.gold, 0.4);
    stageGfx.strokeCircle(-405, 8, 152);
    stageGfx.lineStyle(2, FUSION_COLORS.rose, 0.3);
    stageGfx.strokeCircle(405, 8, 176);
    stageGfx.lineStyle(1.4, FUSION_COLORS.gold, 0.4);
    stageGfx.strokeCircle(405, 8, 152);

    drawResonancePedestal(stageGfx, -405, 198, 134, FUSION_COLORS.cyan);
    drawResonancePedestal(stageGfx, 405, 198, 134, FUSION_COLORS.rose);
    this.uiRoot.add(stageGfx);

    if (this.textures.exists('stand_qingxiao')) {
      const leftHero = this.add.image(-405, 14, 'stand_qingxiao').setScale(0.96);
      this.uiRoot.add(leftHero);
      this.tweens.add({
        targets: leftHero,
        y: 6,
        duration: 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    if (this.textures.exists('stand_huohua')) {
      const rightHero = this.add.image(405, 16, 'stand_huohua').setScale(0.95);
      this.uiRoot.add(rightHero);
      this.tweens.add({
        targets: rightHero,
        y: 8,
        duration: 2400,
        delay: 400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Center ornate fusion crest card
    const cardGfx = this.add.graphics();
    drawOrnateFusionPanel(cardGfx, 0, -56, 566, 268, {
      cut: 20,
      fillColor: FUSION_COLORS.panelFill,
      fillAlpha: 0.9,
      borderColor: FUSION_COLORS.gold,
      innerColor: FUSION_COLORS.cyan,
      topAccentBar: true,
    });
    // Subtle diamond emblem at top of crest
    cardGfx.fillStyle(FUSION_COLORS.goldBright, 0.95);
    cardGfx.fillPoints(
      [
        new Phaser.Geom.Point(0, -198),
        new Phaser.Geom.Point(9, -189),
        new Phaser.Geom.Point(0, -180),
        new Phaser.Geom.Point(-9, -189),
      ],
      true
    );
    this.uiRoot.add(cardGfx);

    const engTag = this.add
      .text(0, -142, 'WUTHERING WAVES  ×  HONKAI: STAR RAIL', {
        fontFamily: FONT_MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textCyan,
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    const title = this.add
      .text(0, -76, '星潮共鳴 · 雙界戰記', {
        fontFamily: FONT_TITLE,
        fontSize: '44px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        stroke: '#060a16',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const subTitle = this.add
      .text(0, -22, '2.5 頭身橫版雙人輪切動作 RPG', {
        fontFamily: FONT_UI,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);

    const featureLine = this.add
      .text(0, 14, '身法彈刀 × 命途歡愉 × 夢州雲海視差', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: FUSION_COLORS.textMuted,
      })
      .setOrigin(0.5);

    this.uiRoot.add([engTag, title, subTitle, featureLine]);

    const enterBtn = createFusionButton(this, 0, 108, 308, 64, '進入據點大廳', {
      variant: 'gilded_gold',
      titleFont: FONT_TITLE,
      fontSize: '22px',
      chamfer: 14,
      onClick: () => {
        this.scene.start('HubScene');
      },
    });

    const quickTestBtn = createFusionButton(this, 452, 294, 214, 46, '⚡ 直接測試戰場', {
      variant: 'steel_cyan',
      titleFont: FONT_DISPLAY,
      fontSize: '15px',
      chamfer: 10,
      onClick: () => {
        this.scene.start('BattleScene');
      },
    });

    this.uiRoot.add([enterBtn.container, quickTestBtn.container]);

    this.layout(width, height);
    const onResize = (sz: Phaser.Structs.Size) => this.layout(sz.width, sz.height);
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
    });
  }

  private layout(w: number, h: number): void {
    if (this.backdropImg) {
      const coverScale = Math.max(w / 1280, h / 720);
      this.backdropImg.setPosition(w / 2, h / 2).setScale(coverScale);
      this.backdropGfx.clear();
      this.backdropGfx.fillStyle(0x050914, 0.36);
      this.backdropGfx.fillRect(0, 0, w, h);
    } else {
      drawCosmicBackdrop(this.backdropGfx, w, h);
    }

    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
  }
}
