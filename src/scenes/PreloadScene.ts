import Phaser from 'phaser';
import { CharactersRegistry, VfxAssetSpec } from '../characters/types';
import rawCharactersData from '../data/characters.json';
import { FONT_TITLE, FONT_UI, ensureFontsLoaded } from '../ui/fonts';
import { drawCosmicBackdrop } from '../ui/FusionUI';
import { RENDER_SCALE } from '../core/DisplayScale';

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

    const cardRoot = this.add.container(w / 2, h / 2).setScale(RENDER_SCALE);
    const frameGfx = this.add.graphics();
    frameGfx.fillStyle(0x071224, 0.76);
    const boxW = Math.min(560, w / RENDER_SCALE - 60);
    frameGfx.fillRoundedRect(-boxW / 2, -78, boxW, 156, 16);
    frameGfx.lineStyle(1.4, 0xe2f1ff, 0.46);
    frameGfx.strokeRoundedRect(-boxW / 2, -78, boxW, 156, 16);
    frameGfx.lineStyle(1.2, 0x5eead4, 0.6);
    frameGfx.lineBetween(-170, -12, 170, -12);

    const titleText = this.add
      .text(0, -38, '星潮共鳴 ✦ 雙界戰記', {
        fontFamily: FONT_TITLE,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#f8fdff',
        stroke: '#06101f',
        strokeThickness: 3,
      })
      .setShadow(0, 2, '#38bdf8', 8, false, true)
      .setOrigin(0.5);

    const statusText = this.add
      .text(0, 44, '載入雙界共鳴資源與字體中... 0%', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2f1ff',
      })
      .setOrigin(0.5);

    const barW = Math.min(420, w / RENDER_SCALE - 120);
    const barLeft = -barW / 2;
    const barBg = this.add
      .rectangle(0, 12, barW, 8, 0x091324, 0.92)
      .setStrokeStyle(1, 0x64748b, 0.7);
    const fill = this.add.rectangle(barLeft + 1, 12, 0, 6, 0x5eead4).setOrigin(0, 0.5);
    cardRoot.add([frameGfx, titleText, statusText, barBg, fill]);

    this.load.on('progress', (val: number) => {
      fill.setSize(Math.max(4, (barW - 2) * val), 6);
      statusText.setText(`載入雙界共鳴資源與字體中... ${Math.round(val * 100)}%`);
    });

    // Load UI portrait & stand assets
    const portraitIds = ['qingxiao', 'huohua', 'chisa', 'silverwolf_999'];
    for (const pid of portraitIds) {
      this.load.image(`portrait_${pid}`, `assets/ui/portraits/${pid}_bust.png`);
    }
    this.load.image('stand_qingxiao', 'assets/ui/portraits/qingxiao_stand.png');
    this.load.image('stand_huohua', 'assets/ui/portraits/huohua_stand.png');
    this.load.image('stand_chisa', 'assets/ui/portraits/chisa_stand.png');

    // Load dedicated vertical Gacha roster cards (7-head-tall ready + backlit concept silhouettes)
    const cardIds = [
      'qingxiao',
      'huohua',
      'chisa',
      'suisui',
      'xin',
      'camellya',
      'silverwolf_999',
      'danheng_il',
      'aha',
    ];
    for (const cid of cardIds) {
      this.load.image(`card_${cid}`, `assets/ui/cards/${cid}_card.jpg`);
    }

    // Load Fusion UI backdrops & RPG drop icons
    this.load.image('ui_bg_title_cover', 'assets/ui/bg_title_cover.jpg');
    this.load.image('ui_bg_hub_cosmos', 'assets/ui/bg_hub_cosmos.jpg');
    this.load.image('ui_bg_relay_lounge', 'assets/ui/bg_relay_lounge.jpg');
    this.load.image('ui_loot_orb', 'assets/ui/loot_orb.png');
    this.load.image('ui_loot_crystal', 'assets/ui/loot_crystal.png');
    this.load.image('ui_loot_vial', 'assets/ui/loot_vial.png');

    // Load painterly UI frames & skill icon atlas (Pack B1)
    this.load.image('ui_frame_card_wuwa', 'assets/ui/frames/card_frame_wuwa.png');
    this.load.image('ui_frame_card_hsr', 'assets/ui/frames/card_frame_hsr.png');
    this.load.image('ui_frame_btn_gold', 'assets/ui/frames/btn_primary_gold.png');
    this.load.image('ui_frame_plaque', 'assets/ui/frames/plaque_nameplate.png');
    this.load.image('ui_frame_avatar_ring', 'assets/ui/frames/avatar_ring.png');
    this.load.image('ui_frame_skill_btn', 'assets/ui/frames/skill_btn_frame.png');
    this.load.image('ui_frame_ult_btn', 'assets/ui/frames/ult_btn_frame.png');
    this.load.image('ui_dual_pedestal', 'assets/ui/frames/dual_pedestal.png');
    this.load.image('ui_panel_obsidian_9slice', 'assets/ui/frames/panel_obsidian_9slice.png');
    this.load.image('ui_panel_obsidian_crest', 'assets/ui/frames/panel_obsidian_crest.png');
    this.load.atlas(
      'skill_icons_atlas',
      'assets/ui/skill_icons_atlas.png',
      'assets/ui/skill_icons_atlas.json'
    );

    // Load Stage 1 Mengzhou 7-layer parallax scene assets
    this.load.image('stage1_sky_peaks', 'assets/parallax/stage1/sky_peaks.jpg');
    this.load.image('stage1_xuanfang_city', 'assets/parallax/stage1/xuanfang_city.png');
    this.load.image('stage1_armillary', 'assets/parallax/stage1/armillary.png');
    this.load.image('stage1_terrace_floor', 'assets/parallax/stage1/terrace_floor.png');
    this.load.image('stage1_fg_bamboo_left', 'assets/parallax/stage1/fg_bamboo_left.png');
    this.load.image('stage1_fg_bamboo_right', 'assets/parallax/stage1/fg_bamboo_right.png');
    this.load.image('stage1_stone_lantern', 'assets/parallax/stage1/stone_lantern.png');
    this.load.image('stage1_bagua_medallion', 'assets/parallax/stage1/bagua_medallion.png');
    this.load.image('stage1_fg_sakura_left', 'assets/parallax/stage1/fg_sakura_left.png');
    this.load.image('stage1_sky_lantern', 'assets/parallax/stage1/sky_lantern.png');
    this.load.image('stage1_floating_platform', 'assets/parallax/stage1/floating_platform.png');
    this.load.image('stage1_jade_obelisk', 'assets/parallax/stage1/jade_obelisk.png');

    // Load Stage 1 Multi-Biome 7-Layer Parallax Extensions (skies, cutout midgrounds, seamless floors)
    this.load.image('stage1_sky_starry_nebula', 'assets/parallax/stage1/sky_starry_nebula.jpg');
    this.load.image('stage1_sky_thunder_storm', 'assets/parallax/stage1/sky_thunder_storm.jpg');
    this.load.image('stage1_mid_bamboo_cliffs', 'assets/parallax/stage1/mid_bamboo_cliffs.png');
    this.load.image('stage1_mid_wind_shaft', 'assets/parallax/stage1/mid_wind_shaft.png');
    this.load.image('stage1_mid_mirror_corridor', 'assets/parallax/stage1/mid_mirror_corridor.png');
    this.load.image('stage1_mid_crimson_den', 'assets/parallax/stage1/mid_crimson_den.png');
    this.load.image('stage1_mid_aha_vault', 'assets/parallax/stage1/mid_aha_vault.png');
    this.load.image('stage1_floor_obsidian_astral', 'assets/parallax/stage1/floor_obsidian_astral.png');

    // Load Stage 1 Painterly World Props & 4-Frame Animated Barrier/Steam Sprite Sheets
    this.load.image('prop_tea_pavilion', 'assets/props/stage1/prop_tea_pavilion.png');
    this.load.image('prop_paifang_hollow', 'assets/props/stage1/prop_paifang_hollow.png');
    this.load.image('prop_defense_core', 'assets/props/stage1/prop_defense_core.png');
    this.load.image('prop_sword_stele', 'assets/props/stage1/prop_sword_stele.png');

    this.load.spritesheet('prop_portal_vortex_strip', 'assets/props/stage1/portal_vortex_strip.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet('prop_tea_steam_strip', 'assets/props/stage1/tea_steam_strip.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet(
      'prop_barrier_chisa_strip',
      'assets/props/stage1/barrier_chisa_threads_strip.png',
      {
        frameWidth: 256,
        frameHeight: 256,
      }
    );
    this.load.spritesheet(
      'prop_barrier_huohua_strip',
      'assets/props/stage1/barrier_huohua_neon_strip.png',
      {
        frameWidth: 256,
        frameHeight: 256,
      }
    );
    this.load.spritesheet(
      'prop_barrier_white_qi_strip',
      'assets/props/stage1/barrier_white_qi_strip.png',
      {
        frameWidth: 256,
        frameHeight: 256,
      }
    );

    // Load Stage 1 Mengzhou automaton enemy & Boss sprites (static fallback + 4-frame animated sheets)
    this.load.image('enemy_stage1_swarm', 'assets/enemies/stage1/swarm.png');
    this.load.image('enemy_stage1_aerial', 'assets/enemies/stage1/aerial.png');
    this.load.image('enemy_stage1_shield', 'assets/enemies/stage1/shield.png');
    this.load.image('enemy_stage1_duelist', 'assets/enemies/stage1/duelist.png');
    this.load.image('enemy_stage1_backline', 'assets/enemies/stage1/backline.png');
    this.load.image('enemy_stage1_boss', 'assets/enemies/stage1/boss_tiankui.png');

    this.load.spritesheet('enemy_stage1_swarm_sheet', 'assets/enemies/stage1/swarm_sheet.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet('enemy_stage1_aerial_sheet', 'assets/enemies/stage1/aerial_sheet.png', {
      frameWidth: 320,
      frameHeight: 256,
    });
    this.load.spritesheet('enemy_stage1_shield_sheet', 'assets/enemies/stage1/shield_sheet.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet('enemy_stage1_duelist_sheet', 'assets/enemies/stage1/duelist_sheet.png', {
      frameWidth: 320,
      frameHeight: 256,
    });
    this.load.spritesheet(
      'enemy_stage1_backline_sheet',
      'assets/enemies/stage1/backline_sheet.png',
      {
        frameWidth: 320,
        frameHeight: 256,
      }
    );
    this.load.spritesheet(
      'enemy_stage1_boss_sheet',
      'assets/enemies/stage1/boss_tiankui_sheet.png',
      {
        frameWidth: 384,
        frameHeight: 384,
      }
    );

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
