import Phaser from 'phaser';
import { BattleReport, gameState } from '../core/GameState';
import { uiSound } from '../core/SoundManager';
import { getRosterEntry } from '../data/rosterCatalog';
import { getRelayLoungeToast } from '../data/storyDialogues';
import {
  FUSION_COLORS,
  createFusionButton,
  drawChamferedRect,
  drawCosmicBackdrop,
  drawHexRadar,
  drawOrnateFusionPanel,
} from '../ui/FusionUI';
import { FONT_DISPLAY, FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';

const RANK_COLORS: Record<BattleReport['rank'], string> = {
  S: '#fef08a',
  A: '#67e8f9',
  B: '#c084fc',
  C: '#94a3b8',
};

const LOOT_TEXTURE_KEYS = ['ui_loot_orb', 'ui_loot_crystal', 'ui_loot_vial'] as const;

export class ResultScene extends Phaser.Scene {
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private backdropImg: Phaser.GameObjects.Image | null = null;
  private scrimImg: Phaser.GameObjects.Image | null = null;
  private uiRoot!: Phaser.GameObjects.Container;
  private brewModal: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('ResultScene');
  }

  create(): void {
    try {
      this.buildScene();
    } catch (err) {
      console.error('[ResultScene.create]', err);
      const msg = err instanceof Error ? err.message : String(err);
      this.add
        .text(this.scale.width / 2, this.scale.height / 2, `ResultScene Error:\n${msg}`, {
          fontFamily: FONT_MONO,
          fontSize: '18px',
          color: '#fca5a5',
          backgroundColor: '#0f172a',
          padding: { x: 16, y: 12 },
        })
        .setOrigin(0.5);
    }
  }

  private buildScene(): void {
    this.cameras.main.fadeIn(280, 4, 8, 18);
    uiSound.unlock();
    uiSound.playWaveClear();

    const report = gameState.lastBattleReport ?? gameState.buildAndStoreReport({
      stageId: gameState.selectedStageId,
      victory: true,
      durationMs: 42000,
      totalDamage: 6840,
      maxCombo: 24,
      breakCount: 3,
      parryCount: 2,
      perfectDodgeCount: 2,
      tagSwitchCount: 3,
      damageTaken: 140,
      wavesCleared: 5,
      totalWaves: 5,
    });

    const { width, height } = this.scale;
    if (this.textures.exists('ui_bg_relay_lounge')) {
      this.backdropImg = this.add.image(width / 2, height / 2, 'ui_bg_relay_lounge').setDepth(-5);
    }
    this.backdropGfx = this.add.graphics().setDepth(-4);

    const scrimKey = 'result_scrim_grad';
    if (!this.textures.exists(scrimKey)) {
      const canvasTex = this.textures.createCanvas(scrimKey, 256, 8);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        const grad = ctx.createLinearGradient(0, 0, 256, 0);
        grad.addColorStop(0.0, 'rgba(5, 9, 20, 0.04)');
        grad.addColorStop(0.38, 'rgba(5, 9, 20, 0.14)');
        grad.addColorStop(0.58, 'rgba(5, 9, 20, 0.42)');
        grad.addColorStop(1.0, 'rgba(5, 9, 20, 0.66)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 8);
        canvasTex.refresh();
      }
    }
    if (this.textures.exists(scrimKey)) {
      this.scrimImg = this.add.image(width / 2, height / 2, scrimKey).setDepth(-3.5);
    }

    this.uiRoot = this.add.container(width / 2, height / 2);

    // ------------------------------------------------------------------
    // LEFT: Star-Rail Relay Tea Lounge + Left 8-Point Star Seal Rank Header
    // ------------------------------------------------------------------
    const hdrGfx = this.add.graphics();
    drawOrnateFusionPanel(hdrGfx, -316, -264, 452, 88, {
      cut: 16,
      fillColor: FUSION_COLORS.panelFill,
      fillAlpha: 0.92,
      borderColor: FUSION_COLORS.cyan,
      innerColor: FUSION_COLORS.gold,
      topAccentBar: true,
    });

    // 8-point geometric Rank star seal positioned cleanly on the LEFT
    const rx = -542;
    const ry = -264;
    const starPts: Phaser.Geom.Point[] = [];
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 - Math.PI / 2;
      const rad = i % 2 === 0 ? 38 : 20;
      starPts.push(new Phaser.Geom.Point(rx + Math.cos(ang) * rad, ry + Math.sin(ang) * rad));
    }
    hdrGfx.fillStyle(0x162440, 0.96);
    hdrGfx.fillPoints(starPts, true);
    hdrGfx.lineStyle(2.6, FUSION_COLORS.goldBright, 0.96);
    hdrGfx.strokePoints(starPts, true, true);
    hdrGfx.fillStyle(0x0b1426, 0.98);
    hdrGfx.fillCircle(rx, ry, 24);
    hdrGfx.lineStyle(1.4, FUSION_COLORS.cyan, 0.72);
    hdrGfx.strokeCircle(rx, ry, 24);
    this.uiRoot.add(hdrGfx);

    const rankText = this.add
      .text(rx, ry, report.rank, {
        fontFamily: FONT_DISPLAY,
        fontSize: '42px',
        fontStyle: 'bold italic',
        color: RANK_COLORS[report.rank],
        stroke: '#070b17',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScale(2.15)
      .setAlpha(0);

    this.tweens.add({
      targets: rankText,
      scale: 1,
      alpha: 1,
      duration: 320,
      delay: 140,
      ease: 'Back.easeOut',
    });

    const resultTitle = this.add
      .text(-490, -280, report.victory ? '戰役結算 · 通關達成' : '戰役中途撤離', {
        fontFamily: FONT_TITLE,
        fontSize: '25px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0, 0.5);

    const t = report.telemetry;
    const routeTag = t.routeId === 'B' ? '  ·  B 線夢樞異變' : '';
    const stageSub = this.add
      .text(
        -490,
        -246,
        `${report.stageTitle}  ·  完成 ${t.wavesCleared}/${t.totalWaves} 波次${routeTag}`,
        {
          fontFamily: FONT_UI,
          fontSize: '15px',
          color: t.routeId === 'B' ? '#ffb27a' : FUSION_COLORS.textCyan,
        }
      )
      .setOrigin(0, 0.5);

    this.uiRoot.add([rankText, resultTitle, stageSub]);

    // B 線通關專屬「劫炎印記」徽章（守點成功＋擊破劫炎異變 Boss）
    if (report.routeMark) {
      const markGfx = this.add.graphics();
      drawChamferedRect(markGfx, -150, -280, 112, 30, 7, 0x2a0f08, 0.94, 0xff7a3d, 0.95, 1.6);
      const markTxt = this.add
        .text(-150, -280, `✦ ${report.routeMark}印記 ×1.5`, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffc59a',
        })
        .setOrigin(0.5);
      const markRoot = this.add.container(0, 0, [markGfx, markTxt]).setAlpha(0);
      this.uiRoot.add(markRoot);
      this.tweens.add({ targets: markRoot, alpha: 1, duration: 260, delay: 460, ease: 'Sine.easeOut' });
    }

    // Soft ambient lounge ground ring + caption pill leaving real lounge bar unobstructed
    const sceneGfx = this.add.graphics();
    sceneGfx.fillStyle(0x050a16, 0.32);
    sceneGfx.fillEllipse(-330, 174, 410, 44);
    sceneGfx.lineStyle(1.6, FUSION_COLORS.cyan, 0.42);
    sceneGfx.strokeEllipse(-330, 174, 392, 36);
    drawChamferedRect(
      sceneGfx,
      -324,
      298,
      456,
      50,
      9,
      0x070d1b,
      0.88,
      FUSION_COLORS.gold,
      0.68,
      1.4
    );
    this.uiRoot.add(sceneGfx);

    const [leadId, subId] = gameState.party;
    const leadEntry = getRosterEntry(leadId);
    const subEntry = getRosterEntry(subId);
    if (leadEntry.standKey && this.textures.exists(leadEntry.standKey)) {
      const stand1 = this.add.image(-430, 36, leadEntry.standKey).setScale(0.76);
      this.uiRoot.add(stand1);
    }
    if (subEntry.standKey && this.textures.exists(subEntry.standKey)) {
      const stand2 = this.add.image(-232, 40, subEntry.standKey).setScale(0.76);
      this.uiRoot.add(stand2);
    }

    const campCaption = this.add
      .text(-324, 298, getRelayLoungeToast(leadId, subId), {
        fontFamily: FONT_UI,
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        wordWrap: { width: 432, useAdvancedWrap: true },
        align: 'center',
        lineSpacing: 3,
      })
      .setOrigin(0.5);
    this.uiRoot.add(campCaption);

    // ------------------------------------------------------------------
    // RIGHT: Stats, 6-Axis Radar, Real Loot Cards & Dual Action Buttons
    // ------------------------------------------------------------------
    const px = 294;
    const py = 6;
    const pw = 604;
    const ph = 606;
    const panelGfx = this.add.graphics();
    drawOrnateFusionPanel(panelGfx, px, py, pw, ph, {
      cut: 18,
      fillColor: FUSION_COLORS.panelFill,
      fillAlpha: 0.94,
      borderColor: FUSION_COLORS.gold,
      innerColor: FUSION_COLORS.cyan,
      topAccentBar: true,
    });
    panelGfx.lineStyle(1.2, FUSION_COLORS.slateStroke, 0.85);
    panelGfx.lineBetween(px - 270, -24, px + 270, -24);
    this.uiRoot.add(panelGfx);

    drawHexRadar(
      this,
      this.uiRoot,
      px - 138,
      -156,
      74,
      report.radarScores,
      ['輸出', '連擊', '破韌', '閃避', '協奏', '生存']
    );

    const durSec = (t.durationMs / 1000).toFixed(1);
    const statItems = [
      { k: '總計輸出傷害', v: `${t.totalDamage.toLocaleString()}`, y: -236 },
      { k: '最高連擊數', v: `${t.maxCombo} HIT`, y: -180 },
      { k: '戰役耗時', v: `${durSec} s`, y: -124 },
      { k: '彈刀 / 極限閃避', v: `${t.parryCount} / ${t.perfectDodgeCount}`, y: -68 },
    ];
    for (const st of statItems) {
      const kTxt = this.add
        .text(px + 60, st.y - 12, st.k, {
          fontFamily: FONT_UI,
          fontSize: '14px',
          color: FUSION_COLORS.textMuted,
        })
        .setOrigin(0, 0.5);
      const vTxt = this.add
        .text(px + 60, st.y + 12, st.v, {
          fontFamily: FONT_DISPLAY,
          fontSize: '21px',
          fontStyle: 'bold italic',
          color: FUSION_COLORS.textWhite,
        })
        .setOrigin(0, 0.5);
      this.uiRoot.add([kTxt, vTxt]);
    }

    const lootHeader = this.add
      .text(px - 266, 6, `戰利品與掉落   ✦ +${report.currencyEarned} 星聲結晶`, {
        fontFamily: FONT_TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textWhite,
      })
      .setOrigin(0, 0.5);

    const multStr = report.streakMultiplier.toFixed(report.streakMultiplier % 1 === 0 ? 1 : 2);
    const multBadge = this.add
      .text(px + 266, 6, `連戰倍率 ×${multStr}`, {
        fontFamily: FONT_MONO,
        fontSize: '15px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        backgroundColor: '#1f2937',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(1, 0.5);
    this.uiRoot.add([lootHeader, multBadge]);

    report.drops.forEach((drop, idx) => {
      const dx = px - 178 + idx * 178;
      const dy = 96;
      const dg = this.add.graphics();
      drawChamferedRect(
        dg,
        dx,
        dy,
        166,
        122,
        10,
        FUSION_COLORS.panelAlt,
        0.95,
        drop.accentColor,
        0.78,
        1.6
      );
      this.uiRoot.add(dg);

      const texKey = LOOT_TEXTURE_KEYS[idx % LOOT_TEXTURE_KEYS.length];
      if (this.textures.exists(texKey)) {
        const iconImg = this.add.image(dx, dy - 20, texKey).setScale(0.46);
        if (idx === 0 && report.routeMark) iconImg.setTint(0xffb07a);
        this.uiRoot.add(iconImg);
      } else {
        const fallbackIcon = this.add
          .text(dx, dy - 22, drop.icon, { fontSize: '30px' })
          .setOrigin(0.5);
        this.uiRoot.add(fallbackIcon);
      }

      const nameTxt = this.add
        .text(dx, dy + 19, drop.name, {
          fontFamily: FONT_UI,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      const tagTxt = this.add
        .text(dx, dy + 40, drop.tag, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          color: FUSION_COLORS.textCyan,
        })
        .setOrigin(0.5);
      this.uiRoot.add([nameTxt, tagTxt]);
    });

    const evacBtn = createFusionButton(this, px - 142, 234, 260, 74, '信標撤離', {
      variant: 'silver_glass',
      titleFont: FONT_TITLE,
      subLabel: '結算星聲返回大廳',
      fontSize: '20px',
      onClick: () => {
        uiSound.unlock();
        uiSound.playUiTap();
        gameState.bankAndResetRun();
        this.scene.start('HubScene');
      },
    });

    const warpBtn = createFusionButton(this, px + 142, 234, 260, 74, '星軌躍遷', {
      variant: 'radiant_gold',
      titleFont: FONT_TITLE,
      subLabel: '喝特調強化 · 連戰倍率↑',
      fontSize: '20px',
      onClick: () => {
        uiSound.unlock();
        uiSound.playUiTap();
        this.openBrewModal();
      },
    });

    this.uiRoot.add([evacBtn.container, warpBtn.container]);
    this.buildBrewModal();

    this.layout(width, height);
    const onResize = (sz: Phaser.Structs.Size) => this.layout(sz.width, sz.height);
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
    });
  }

  private buildBrewModal(): void {
    const modal = this.add.container(0, 0).setDepth(30).setVisible(false);
    const dim = this.add.rectangle(0, 0, 2200, 1400, 0x030712, 0.8).setInteractive();

    const bgGfx = this.add.graphics();
    drawOrnateFusionPanel(bgGfx, 0, 0, 796, 408, {
      cut: 18,
      fillColor: FUSION_COLORS.panelFill,
      fillAlpha: 0.98,
      borderColor: FUSION_COLORS.gold,
      innerColor: FUSION_COLORS.cyan,
      topAccentBar: true,
    });

    const title = this.add
      .text(0, -152, '🍵 共鳴茶歇 · 選擇 1 款特調強化後立即躍遷！', {
        fontFamily: FONT_TITLE,
        fontSize: '21px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0.5);

    const closeBtn = createFusionButton(this, 326, -152, 96, 38, '取消', {
      variant: 'ivory_outline',
      fontSize: '14px',
      onClick: () => {
        uiSound.unlock();
        uiSound.playUiTap();
        modal.setVisible(false);
      },
    });

    modal.add([dim, bgGfx, title, closeBtn.container]);

    const [leadId, subId] = gameState.party;
    const brews = gameState.pickTwoRelayBrews(leadId, subId);
    brews.forEach((brew, idx) => {
      const bx = idx === 0 ? -186 : 186;
      const by = 22;
      const g = this.add.graphics();
      drawChamferedRect(
        g,
        bx,
        by,
        342,
        258,
        14,
        FUSION_COLORS.panelAlt,
        0.96,
        brew.accentColor,
        0.92,
        2.2
      );

      const icon = this.add.text(bx, by - 78, brew.icon, { fontSize: '40px' }).setOrigin(0.5);
      const tag = this.add
        .text(bx, by - 36, brew.factionTag, {
          fontFamily: FONT_MONO,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#0f172a',
          backgroundColor: `#${brew.accentColor.toString(16).padStart(6, '0')}`,
          padding: { x: 8, y: 2 },
        })
        .setOrigin(0.5);
      const name = this.add
        .text(bx, by - 4, brew.name, {
          fontFamily: FONT_TITLE,
          fontSize: '19px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      const desc = this.add
        .text(bx, by + 34, brew.desc, {
          fontFamily: FONT_UI,
          fontSize: '15px',
          color: '#cbd5e1',
          wordWrap: { width: 296, useAdvancedWrap: true },
          align: 'center',
        })
        .setOrigin(0.5);

      const pickBtn = createFusionButton(this, bx, by + 98, 226, 42, '飲用並躍遷下一戰', {
        variant: 'crimson_gold',
        titleFont: FONT_TITLE,
        fontSize: '15px',
        onClick: () => {
          uiSound.unlock();
          uiSound.playSortieLaunch();
          gameState.advanceStreakWithBuff(brew);
          this.scene.start('BattleScene', { stageId: gameState.selectedStageId });
        },
      });

      modal.add([g, icon, tag, name, desc, pickBtn.container]);
    });

    this.uiRoot.add(modal);
    this.brewModal = modal;
  }

  private openBrewModal(): void {
    this.brewModal?.setVisible(true);
  }

  private layout(w: number, h: number): void {
    if (this.backdropImg) {
      const coverScale = Math.max(w / 1280, h / 720);
      this.backdropImg.setPosition(w / 2, h / 2).setScale(coverScale);
      this.backdropGfx.clear();
      if (this.scrimImg) {
        this.scrimImg.setVisible(true).setPosition(w / 2, h / 2).setDisplaySize(w, h);
      }
    } else {
      this.scrimImg?.setVisible(false);
      drawCosmicBackdrop(this.backdropGfx, w, h);
    }

    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
  }
}
