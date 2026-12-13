import Phaser from 'phaser';
import { CharactersRegistry, VfxAssetSpec } from '../characters/types';
import rawCharactersData from '../data/characters.json';
import { FONT_TITLE, FONT_UI, ensureFontsLoaded } from '../ui/fonts';
import { FUSION_COLORS, drawChamferedRect, drawCosmicBackdrop } from '../ui/FusionUI';

const charactersData = rawCharactersData as unknown as CharactersRegistry;

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  preload(): void {
    const w = this.scale.width;
    const h = this.scale.height;

    const bgGfx = this.add.graphics();
    drawCosmicBackdrop(bgGfx, w, h);

    const frameGfx = this.add.graphics();
    drawChamferedRect(
      frameGfx,
      w / 2,
      h / 2,
      Math.min(540, w - 60),
      150,
      16,
      FUSION_COLORS.panelFill,
      0.92,
      FUSION_COLORS.gold,
      0.9,
      2
    );

    this.add
      .text(w / 2, h / 2 - 34, '星潮共鳴 · 雙界戰記', {
        fontFamily: FONT_TITLE,
        fontSize: '26px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0.5);

    const statusText = this.add
      .text(w / 2, h / 2 + 38, '載入雙界共鳴資源與字體中... 0%', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: FUSION_COLORS.textCyan,
      })
      .setOrigin(0.5);

    const barW = Math.min(400, w - 140);
    const barLeft = w / 2 - barW / 2;
    this.add.rectangle(w / 2, h / 2 + 8, barW, 12, 0x090d16, 0.95).setStrokeStyle(1.5, 0x334155);
    const fill = this.add.rectangle(barLeft + 2, h / 2 + 8, 0, 8, FUSION_COLORS.cyan).setOrigin(0, 0.5);

    this.load.on('progress', (val: number) => {
      fill.setSize(Math.max(4, (barW - 4) * val), 8);
      statusText.setText(`載入雙界共鳴資源與字體中... ${Math.round(val * 100)}%`);
    });

    // Load UI portrait & stand assets
    const portraitIds = ['qingxiao', 'huohua', 'chisa', 'silverwolf_999'];
    for (const pid of portraitIds) {
      this.load.image(`portrait_${pid}`, `assets/ui/portraits/${pid}_bust.png`);
    }
    this.load.image('stand_qingxiao', 'assets/ui/portraits/qingxiao_stand.png');
    this.load.image('stand_huohua', 'assets/ui/portraits/huohua_stand.png');

    // Load Fusion UI backdrops & RPG drop icons
    this.load.image('ui_bg_title_cover', 'assets/ui/bg_title_cover.jpg');
    this.load.image('ui_bg_hub_cosmos', 'assets/ui/bg_hub_cosmos.jpg');
    this.load.image('ui_bg_relay_lounge', 'assets/ui/bg_relay_lounge.jpg');
    this.load.image('ui_loot_orb', 'assets/ui/loot_orb.png');
    this.load.image('ui_loot_crystal', 'assets/ui/loot_crystal.png');
    this.load.image('ui_loot_vial', 'assets/ui/loot_vial.png');

    // Load Stage 1 Mengzhou 7-layer parallax scene assets
    this.load.image('stage1_sky_peaks', 'assets/parallax/stage1/sky_peaks.jpg');
    this.load.image('stage1_xuanfang_city', 'assets/parallax/stage1/xuanfang_city.png');
    this.load.image('stage1_armillary', 'assets/parallax/stage1/armillary.png');
    this.load.image('stage1_terrace_floor', 'assets/parallax/stage1/terrace_floor.png');
    this.load.image('stage1_fg_bamboo_left', 'assets/parallax/stage1/fg_bamboo_left.png');
    this.load.image('stage1_fg_bamboo_right', 'assets/parallax/stage1/fg_bamboo_right.png');

    // Preload playable character atlases, cut-ins, and VFX
    for (const cfg of Object.values(charactersData)) {
      const id = cfg.id;
      const assets = cfg.assets;
      this.load.aseprite(`hero_${id}`, assets.atlasImage, assets.atlasJson);
      this.load.json(`ase_${id}`, assets.atlasJson);
      this.load.image(`cutin_${id}_ult`, assets.cutin);
      if (assets.altAtlasImage) {
        this.load.aseprite(`hero_${id}_alt`, assets.altAtlasImage, assets.atlasJson);
      }
      if (assets.cutinPhase2) {
        this.load.image(`cutin_${id}_ult_phase2`, assets.cutinPhase2);
      }
      if (assets.altCutin) {
        this.load.image(`cutin_${id}_alt`, assets.altCutin);
      }
      if (assets.altCutinPhase2) {
        this.load.image(`cutin_${id}_alt_phase2`, assets.altCutinPhase2);
      }
      if (assets.cutinForeground) {
        this.load.image(`cutin_${id}_fg`, assets.cutinForeground);
      }
      if (assets.cutinVideo) {
        this.load.video(`cutin_${id}_video`, assets.cutinVideo, true);
      }

      for (const [vfxKey, vfxSpec] of Object.entries(assets.vfx) as Array<[string, VfxAssetSpec]>) {
        const texKey = `vfx_${id}_${vfxKey}`;
        if (vfxSpec.type === 'spritesheet') {
          this.load.spritesheet(texKey, vfxSpec.path, {
            frameWidth: vfxSpec.frameWidth,
            frameHeight: vfxSpec.frameHeight,
          });
        } else {
          this.load.image(texKey, vfxSpec.path);
        }
      }
    }
  }

  create(): void {
    void ensureFontsLoaded(1600).then(() => {
      if (this.scene.isActive()) {
        this.scene.start('TitleScene');
      }
    });
  }
}
