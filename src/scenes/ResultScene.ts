import Phaser from 'phaser';
import { BattleReport, gameState } from '../core/GameState';
import { RelayBrewSpec, getRosterEntry } from '../data/rosterCatalog';
import {
  FUSION_COLORS,
  createFusionButton,
  drawChamferedRect,
  drawCosmicBackdrop,
  drawHexRadar,
} from '../ui/FusionUI';

export class ResultScene extends Phaser.Scene {
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private uiRoot!: Phaser.GameObjects.Container;
  private brewModal!: Phaser.GameObjects.Container;

  constructor() {
    super('ResultScene');
  }

  create(): void {
    try {
      this.backdropGfx = this.add.graphics();
      this.uiRoot = this.add.container(0, 0);

      const report =
        gameState.lastBattleReport ??
        gameState.buildAndStoreReport({
          stageId: gameState.selectedStageId,
          victory: true,
          durationMs: 128000,
          totalDamage: 6200,
          maxCombo: 48,
          breakCount: 3,
          parryCount: 2,
          perfectDodgeCount: 3,
          tagSwitchCount: 4,
          damageTaken: 240,
          wavesCleared: 5,
          totalWaves: 5,
        });

      this.buildRelayLoungeLeft(report);
      this.buildStatsPanelRight(report);
      this.buildBrewModal();
      this.layout(this.scale.width, this.scale.height);

      const onResize = (size: Phaser.Structs.Size) => {
        if (this.scene.isActive()) this.layout(size.width, size.height);
      };
      this.scale.on('resize', onResize);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.scale.off('resize', onResize);
      });
    } catch (err) {
      console.error('[ResultScene.create]', err);
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      this.add
        .text(this.scale.width / 2, this.scale.height / 2, `ResultScene Error:\n${msg}`, {
          fontFamily: 'monospace, sans-serif',
          fontSize: '14px',
          color: '#fecaca',
          backgroundColor: '#7f1d1d',
          padding: { x: 16, y: 12 },
          wordWrap: { width: Math.max(300, this.scale.width - 60), useAdvancedWrap: true },
        })
        .setOrigin(0.5)
        .setDepth(999);
    }
  }

  private buildRelayLoungeLeft(report: BattleReport): void {
    // Top-left faceted rank seal + stage title banner
    const hdrGfx = this.add.graphics();
    drawChamferedRect(hdrGfx, -330, -264, 494, 92, 16, FUSION_COLORS.panelFill, 0.92, FUSION_COLORS.cyan, 0.85, 2);
    // Diamond metallic rank seal
    const rx = -530;
    const ry = -264;
    const sealPts = [
      new Phaser.Geom.Point(rx, ry - 48),
      new Phaser.Geom.Point(rx + 48, ry),
      new Phaser.Geom.Point(rx, ry + 48),
      new Phaser.Geom.Point(rx - 48, ry),
    ];
    hdrGfx.fillStyle(0x1e293b, 0.96);
    hdrGfx.fillPoints(sealPts, true);
    hdrGfx.lineStyle(3, FUSION_COLORS.goldBright, 0.98);
    hdrGfx.strokePoints(sealPts, true);
    this.uiRoot.add(hdrGfx);

    const rankTxt = this.add
      .text(rx, ry, report.rank, {
        fontFamily: 'system-ui, serif',
        fontSize: '42px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0.5);

    const title = this.add
      .text(-460, -280, report.victory ? '戰役結算 · 通關達成' : '戰役中途撤離', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0, 0.5);

    const sub = this.add
      .text(
        -460,
        -246,
        `${report.stageTitle}  ·  完成波次 ${report.telemetry.wavesCleared}/${report.telemetry.totalWaves}`,
        {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '13px',
          color: FUSION_COLORS.textCyan,
        }
      )
      .setOrigin(0, 0.5);
    this.uiRoot.add([rankTxt, title, sub]);

    // Atmospheric Star-Rail Express lounge + WuWa Jade Resonance Beacon pavilion
    const sceneGfx = this.add.graphics();
    // Distant Mengzhou peaks silhouette
    sceneGfx.fillStyle(0x0c192d, 0.85);
    sceneGfx.fillTriangle(-620, 290, -490, 45, -350, 290);
    sceneGfx.fillTriangle(-440, 290, -260, 75, -100, 290);

    // Jade Resonance Beacon pavilion on right edge of left scene
    sceneGfx.fillStyle(0x0f2d38, 0.85);
    sceneGfx.fillRect(-195, -80, 12, 220);
    sceneGfx.fillRect(-105, -80, 12, 220);
    sceneGfx.fillTriangle(-220, -80, -144, -142, -68, -80);
    sceneGfx.lineStyle(2, FUSION_COLORS.cyan, 0.85);
    sceneGfx.strokeCircle(-144, -158, 22);
    sceneGfx.strokeEllipse(-144, -158, 72, 18);
    sceneGfx.fillStyle(FUSION_COLORS.cyan, 0.22);
    sceneGfx.fillRect(-182, -68, 76, 200);

    // Star-Rail Express curved brass/glass observation deck & lounge counter
    sceneGfx.lineStyle(2.2, FUSION_COLORS.gold, 0.72);
    sceneGfx.strokeEllipse(-435, 36, 260, 180);
    drawChamferedRect(sceneGfx, -330, 198, 520, 32, 10, 0x16243a, 0.96, FUSION_COLORS.cyan, 0.8, 1.8);
    sceneGfx.fillStyle(0x0b1526, 0.95);
    sceneGfx.fillRect(-580, 214, 500, 118);
    this.uiRoot.add(sceneGfx);

    const [leadId, subId] = gameState.party;
    const leadEntry = getRosterEntry(leadId);
    const subEntry = getRosterEntry(subId);

    if (leadEntry.standKey && this.textures.exists(leadEntry.standKey)) {
      const s1 = this.add.image(-445, 76, leadEntry.standKey).setScale(0.76);
      this.uiRoot.add(s1);
    }
    if (subEntry.standKey && this.textures.exists(subEntry.standKey)) {
      const s2 = this.add.image(-228, 78, subEntry.standKey).setScale(0.75);
      this.uiRoot.add(s2);
    }

    // Floating synth-tea & carnival soda drinks on lounge counter
    const drink1 = this.add.text(-355, 166, '🍵', { fontSize: '26px' }).setOrigin(0.5);
    const drink2 = this.add.text(-315, 166, '🍹', { fontSize: '26px' }).setOrigin(0.5);
    const loungeTag = this.add
      .text(-330, 272, '《星軌中繼站 · 共鳴茶歇》  特調飲料與狀態整補中', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '13px',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0.5);
    this.uiRoot.add([drink1, drink2, loungeTag]);
  }

  private buildStatsPanelRight(report: BattleReport): void {
    const px = 290;
    const py = 0;
    const pw = 620;
    const ph = 610;

    const panelGfx = this.add.graphics();
    drawChamferedRect(panelGfx, px, py, pw, ph, 18, FUSION_COLORS.panelFill, 0.95, FUSION_COLORS.gold, 0.85, 2.2);
    drawChamferedRect(panelGfx, px, py, pw - 12, ph - 12, 14, undefined, 0, FUSION_COLORS.cyan, 0.35, 1.2);
    this.uiRoot.add(panelGfx);

    // Top zone: 6-axis radar chart + combat metrics
    drawHexRadar(
      this,
      this.uiRoot,
      px - 126,
      -156,
      102,
      report.radarScores,
      ['輸出', '連擊', '破韌', '閃避', '協奏', '生存']
    );

    const sec = Math.floor(report.telemetry.durationMs / 1000);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    const statLines = [
      { k: 'MAX COMBO', v: `${report.telemetry.maxCombo}`, y: -214 },
      { k: '戰鬥時間', v: `${mm}:${ss}`, y: -156 },
      { k: '彈刀 / 極限閃避', v: `${report.telemetry.parryCount} / ${report.telemetry.perfectDodgeCount}`, y: -98 },
    ];
    for (const st of statLines) {
      const kTxt = this.add
        .text(px + 64, st.y - 12, st.k, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '12px',
          color: '#94a3b8',
        })
        .setOrigin(0, 0.5);
      const vTxt = this.add
        .text(px + 64, st.y + 12, st.v, {
          fontFamily: 'monospace, system-ui, sans-serif',
          fontSize: '21px',
          fontStyle: 'bold',
          color: FUSION_COLORS.textWhite,
        })
        .setOrigin(0, 0.5);
      this.uiRoot.add([kTxt, vTxt]);
    }

    // Middle zone: Loot tray + streak multiplier badge
    const divider = this.add.graphics();
    divider.lineStyle(1.4, 0x334155, 0.9);
    divider.lineBetween(px - 270, -16, px + 270, -16);
    this.uiRoot.add(divider);

    const lootHeader = this.add
      .text(px - 266, 12, `戰利品與掉落   ✦ +${report.currencyEarned} 星聲結晶`, {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textWhite,
      })
      .setOrigin(0, 0.5);

    const multStr =
      report.streakMultiplier % 1 === 0
        ? report.streakMultiplier.toFixed(1)
        : String(report.streakMultiplier);
    const streakBadge = this.add
      .text(px + 266, 12, `連戰倍率 ×${multStr}`, {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#0f172a',
        backgroundColor: '#e8c77b',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(1, 0.5);
    this.uiRoot.add([lootHeader, streakBadge]);

    for (let i = 0; i < report.drops.length; i++) {
      const drop = report.drops[i];
      const dx = px - 180 + i * 180;
      const dy = 96;
      const dg = this.add.graphics();
      drawChamferedRect(dg, dx, dy, 166, 118, 10, FUSION_COLORS.panelAlt, 0.95, drop.accentColor, 0.72, 1.5);
      const icon = this.add.text(dx, dy - 22, drop.icon, { fontSize: '30px' }).setOrigin(0.5);
      const dName = this.add
        .text(dx, dy + 14, drop.name, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      const dTag = this.add
        .text(dx, dy + 36, drop.tag, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '11px',
          color: '#94a3b8',
        })
        .setOrigin(0.5);
      this.uiRoot.add([dg, icon, dName, dTag]);
    }

    // Bottom zone: Dual Dragon's Crown Relay Choices
    const nextMult = gameState.streakCount === 0 ? 1.25 : gameState.streakCount === 1 ? 1.5 : 2.0;

    const evacBtn = createFusionButton(this, px - 142, 232, 260, 74, '信標撤離', {
      subLabel: '返回中樞 · 安全結算',
      fillColor: 0x101c2d,
      strokeColor: FUSION_COLORS.cyan,
      fontSize: '20px',
      textColor: FUSION_COLORS.textCyan,
      subColor: '#cbd5e1',
      onClick: () => {
        gameState.bankAndResetRun();
        this.scene.start('HubScene');
      },
    });

    const warpBtn = createFusionButton(this, px + 142, 232, 260, 74, '星軌躍遷', {
      subLabel: `特調強化 · 下場掉落 ×${nextMult}`,
      fillColor: 0x2c1718,
      strokeColor: FUSION_COLORS.gold,
      fontSize: '20px',
      textColor: FUSION_COLORS.textGold,
      subColor: '#fde68a',
      onClick: () => {
        this.brewModal.setVisible(true);
      },
    });

    this.uiRoot.add([evacBtn.container, warpBtn.container]);
  }

  private buildBrewModal(): void {
    this.brewModal = this.add.container(0, 0).setDepth(30).setVisible(false);
    const dim = this.add.rectangle(0, 0, 1400, 900, 0x030712, 0.78).setInteractive();
    const bgGfx = this.add.graphics();
    drawChamferedRect(bgGfx, 0, 0, 780, 396, 18, FUSION_COLORS.panelFill, 0.98, FUSION_COLORS.gold, 0.95, 2.5);

    const title = this.add
      .text(0, -148, '🍵 共鳴茶歇 · 選擇 1 款特調強化後立即躍遷！', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '21px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0.5);

    const closeBtn = createFusionButton(this, 316, -148, 96, 38, '取消', {
      fillColor: FUSION_COLORS.panelAlt,
      strokeColor: FUSION_COLORS.slateStroke,
      fontSize: '13px',
      onClick: () => this.brewModal.setVisible(false),
    });

    this.brewModal.add([dim, bgGfx, title, closeBtn.container]);

    const brews = gameState.pickTwoRelayBrews(gameState.party[0], gameState.party[1]);
    const positions = [-182, 182];

    brews.forEach((brew: RelayBrewSpec, idx: number) => {
      const bx = positions[idx];
      const by = 22;
      const g = this.add.graphics();
      drawChamferedRect(g, bx, by, 336, 252, 14, FUSION_COLORS.panelAlt, 0.96, brew.accentColor, 0.92, 2.2);

      const icon = this.add.text(bx, by - 76, brew.icon, { fontSize: '40px' }).setOrigin(0.5);
      const tag = this.add
        .text(bx, by - 36, brew.factionTag, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#0f172a',
          backgroundColor: `#${brew.accentColor.toString(16).padStart(6, '0')}`,
          padding: { x: 8, y: 2 },
        })
        .setOrigin(0.5);
      const name = this.add
        .text(bx, by - 6, brew.name, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      const desc = this.add
        .text(bx, by + 32, brew.desc, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '12px',
          color: '#cbd5e1',
          wordWrap: { width: 292, useAdvancedWrap: true },
          align: 'center',
          lineSpacing: 4,
        })
        .setOrigin(0.5, 0);

      const pickBtn = createFusionButton(this, bx, by + 98, 224, 40, '飲用並躍遷下一戰', {
        fillColor: 0x162936,
        strokeColor: brew.accentColor,
        fontSize: '14px',
        onClick: () => {
          gameState.advanceStreakWithBuff(brew);
          this.scene.start('BattleScene', { stageId: gameState.selectedStageId });
        },
      });

      this.brewModal.add([g, icon, tag, name, desc, pickBtn.container]);
    });

    this.uiRoot.add(this.brewModal);
  }

  private layout(w: number, h: number): void {
    drawCosmicBackdrop(this.backdropGfx, w, h);
    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
  }
}
