import Phaser from 'phaser';
import { gameState } from '../core/GameState';
import {
  MANUAL_BASIC_ITEMS,
  MANUAL_ENEMY_ITEMS,
  PLAYABLE_CHARACTER_IDS,
  ROSTER_CATALOG,
  RosterCharacterEntry,
  RosterCharacterId,
  STAGE_CATALOG,
  getDuoSynergyText,
  getRosterEntry,
} from '../data/rosterCatalog';
import { CombatManualModal } from '../ui/CombatManualModal';
import {
  FUSION_COLORS,
  FusionButtonHandle,
  createFusionButton,
  drawChamferedRect,
  drawCosmicBackdrop,
  drawHologramLockedSilhouette,
  drawOrnateFusionPanel,
  drawResonancePedestal,
} from '../ui/FusionUI';
import { FONT_DISPLAY, FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';

type HubTab = 'stages' | 'roster' | 'prep' | 'manual';
type EmbeddedManualTab = 'basics' | 'party' | 'enemies';

export class HubScene extends Phaser.Scene {
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private backdropImg: Phaser.GameObjects.Image | null = null;
  private uiRoot!: Phaser.GameObjects.Container;
  private bodyLayer!: Phaser.GameObjects.Container;
  private manualModal!: CombatManualModal;

  private activeTab: HubTab = 'roster';
  private inspectedCharId: RosterCharacterId = 'qingxiao';
  private embeddedManualTab: EmbeddedManualTab = 'basics';

  private tabButtons: Array<{ id: HubTab; handle: FusionButtonHandle }> = [];
  private currencyText!: Phaser.GameObjects.Text;

  constructor() {
    super('HubScene');
  }

  create(): void {
    const { width, height } = this.scale;
    this.activeTab = 'roster';
    this.inspectedCharId = gameState.party[0];

    if (this.textures.exists('ui_bg_hub_cosmos')) {
      this.backdropImg = this.add.image(width / 2, height / 2, 'ui_bg_hub_cosmos').setDepth(-5);
    }
    this.backdropGfx = this.add.graphics().setDepth(-4);
    this.uiRoot = this.add.container(0, 0);
    this.bodyLayer = this.add.container(0, 0);
    this.uiRoot.add(this.bodyLayer);

    this.buildTopBar();
    this.renderBody();

    this.manualModal = new CombatManualModal(this, { mode: 'hub' });

    this.layout(width, height);
    const onResize = (sz: Phaser.Structs.Size) => this.layout(sz.width, sz.height);
    this.scale.on('resize', onResize);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
      this.manualModal.destroy();
    });
  }

  private buildTopBar(): void {
    const topGfx = this.add.graphics();
    drawChamferedRect(
      topGfx,
      0,
      -318,
      1212,
      60,
      14,
      FUSION_COLORS.panelFill,
      0.92,
      FUSION_COLORS.gold,
      0.55,
      1.6
    );
    topGfx.lineStyle(1, FUSION_COLORS.cyan, 0.25);
    topGfx.lineBetween(-586, -293, 586, -293);
    this.uiRoot.add(topGfx);

    // Stellar currency pill
    const currencyBg = this.add.graphics();
    drawChamferedRect(
      currencyBg,
      -490,
      -318,
      188,
      40,
      9,
      FUSION_COLORS.panelAlt,
      0.95,
      FUSION_COLORS.gold,
      0.85,
      1.6
    );
    this.uiRoot.add(currencyBg);

    this.currencyText = this.add
      .text(-490, -318, `✦ ${gameState.currency.toLocaleString()}`, {
        fontFamily: FONT_MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0.5);
    this.uiRoot.add(this.currencyText);

    const tabSpecs: Array<{ id: HubTab; label: string; x: number }> = [
      { id: 'stages', label: '出擊選關', x: -250 },
      { id: 'roster', label: '雙人編隊', x: -82 },
      { id: 'prep', label: '據點整備', x: 86 },
      { id: 'manual', label: '戰鬥手冊', x: 254 },
    ];

    this.tabButtons = tabSpecs.map((spec) => {
      const handle = createFusionButton(this, spec.x, -318, 156, 44, spec.label, {
        fillColor: FUSION_COLORS.panelAlt,
        strokeColor: FUSION_COLORS.slateStroke,
        titleFont: FONT_TITLE,
        fontSize: '15px',
        onClick: () => {
          this.activeTab = spec.id;
          this.refreshTabs();
          this.renderBody();
        },
      });
      this.uiRoot.add(handle.container);
      return { id: spec.id, handle };
    });

    const backBtn = createFusionButton(this, 514, -318, 134, 40, '↩ 標題頁', {
      variant: 'ivory_outline',
      fontSize: '14px',
      onClick: () => this.scene.start('TitleScene'),
    });
    this.uiRoot.add(backBtn.container);

    this.refreshTabs();
  }

  private refreshTabs(): void {
    for (const tb of this.tabButtons) {
      const isActive = tb.id === this.activeTab;
      tb.handle.setAccent(
        isActive ? FUSION_COLORS.goldBright : FUSION_COLORS.slateStroke,
        isActive ? 0x2a2011 : FUSION_COLORS.panelAlt
      );
    }
  }

  private renderBody(): void {
    this.bodyLayer.removeAll(true);
    this.currencyText.setText(`✦ ${gameState.currency.toLocaleString()}`);

    if (this.activeTab === 'roster') {
      this.renderRosterTab();
    } else if (this.activeTab === 'stages') {
      this.renderStagesTab();
    } else if (this.activeTab === 'prep') {
      this.renderPrepTab();
    } else {
      this.renderManualTab();
    }
  }

  private renderRosterTab(): void {
    const [leadId, subId] = gameState.party;
    const leadEntry = getRosterEntry(leadId);
    const subEntry = getRosterEntry(subId);

    // ------------------------------------------------------------------
    // LEFT: Active Duo Resonance Plinths + Diamond Badges + Swap CTA
    // ------------------------------------------------------------------
    const stageGfx = this.add.graphics();
    drawResonancePedestal(stageGfx, -470, 162, 102, leadEntry.themeColor);
    drawResonancePedestal(stageGfx, -245, 162, 100, subEntry.themeColor);
    stageGfx.lineStyle(1.4, FUSION_COLORS.cyan, 0.3);
    stageGfx.strokeCircle(-470, 12, 128);
    stageGfx.lineStyle(1.4, FUSION_COLORS.rose, 0.3);
    stageGfx.strokeCircle(-245, 12, 124);
    this.bodyLayer.add(stageGfx);

    if (leadEntry.standKey && this.textures.exists(leadEntry.standKey)) {
      const leadImg = this.add.image(-470, 22, leadEntry.standKey).setScale(0.78);
      this.bodyLayer.add(leadImg);
    }
    if (subEntry.standKey && this.textures.exists(subEntry.standKey)) {
      const subImg = this.add.image(-245, 24, subEntry.standKey).setScale(0.76);
      this.bodyLayer.add(subImg);
    }

    const swapBtn = createFusionButton(this, -358, 214, 54, 42, '⇄', {
      variant: 'steel_cyan',
      titleFont: FONT_DISPLAY,
      fontSize: '20px',
      chamfer: 9,
      onClick: () => {
        gameState.swapPartyOrder();
        this.inspectedCharId = gameState.party[0];
        this.renderBody();
      },
    });
    this.bodyLayer.add(swapBtn.container);

    const badges = [
      { cx: -472, title: `1P 首發 · ${leadEntry.name}`, color: leadEntry.themeColor },
      { cx: -244, title: `2P 副手 · ${subEntry.name}`, color: subEntry.themeColor },
    ];
    for (const b of badges) {
      const bg = this.add.graphics();
      drawChamferedRect(bg, b.cx, 214, 166, 38, 9, FUSION_COLORS.panelFill, 0.95, b.color, 0.92, 1.8);
      // Diamond pin
      bg.fillStyle(b.color, 0.95);
      bg.fillPoints(
        [
          new Phaser.Geom.Point(b.cx - 82, 210),
          new Phaser.Geom.Point(b.cx - 78, 214),
          new Phaser.Geom.Point(b.cx - 82, 218),
          new Phaser.Geom.Point(b.cx - 86, 214),
        ],
        true
      );
      const txt = this.add
        .text(b.cx + 2, 214, b.title, {
          fontFamily: FONT_TITLE,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      this.bodyLayer.add([bg, txt]);
    }

    const synergyBg = this.add.graphics();
    drawChamferedRect(
      synergyBg,
      -358,
      276,
      462,
      44,
      10,
      FUSION_COLORS.panelAlt,
      0.94,
      FUSION_COLORS.gold,
      0.7,
      1.5
    );
    const synergyTxt = this.add
      .text(-358, 276, getDuoSynergyText(leadId, subId), {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        wordWrap: { width: 438, useAdvancedWrap: true },
        align: 'center',
      })
      .setOrigin(0.5);
    this.bodyLayer.add([synergyBg, synergyTxt]);

    // ------------------------------------------------------------------
    // RIGHT TOP: 9-Character Dual-Faction Roster Grid
    // ------------------------------------------------------------------
    const panelX = 240;
    const gridGfx = this.add.graphics();
    drawOrnateFusionPanel(gridGfx, panelX, -58, 672, 396, {
      cut: 16,
      fillColor: FUSION_COLORS.panelFill,
      fillAlpha: 0.94,
      borderColor: FUSION_COLORS.gold,
      innerColor: FUSION_COLORS.cyan,
      topAccentBar: true,
    });
    // Subtle faction divider lines
    gridGfx.lineStyle(1.6, FUSION_COLORS.cyan, 0.55);
    gridGfx.lineBetween(panelX - 314, -222, panelX + 314, -222);
    gridGfx.lineStyle(1.6, FUSION_COLORS.rose, 0.55);
    gridGfx.lineBetween(panelX - 314, -22, panelX + 314, -22);
    this.bodyLayer.add(gridGfx);

    const wuwaHeader = this.add
      .text(panelX - 314, -238, '《鳴潮》動作身法派 (5)  ·  制空／彈刀／變奏延奏', {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textCyan,
      })
      .setOrigin(0, 0.5);

    const hsrHeader = this.add
      .text(panelX - 314, -38, '《崩鐵》命途規則派 (4)  ·  蓄階／街機／歡愉舞台', {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fda4af',
      })
      .setOrigin(0, 0.5);

    this.bodyLayer.add([wuwaHeader, hsrHeader]);

    const wuwaChars = ROSTER_CATALOG.filter((c) => c.faction === 'WuWa');
    const hsrChars = ROSTER_CATALOG.filter((c) => c.faction === 'HSR');

    const drawCardRow = (chars: RosterCharacterEntry[], rowY: number, cardW: number, gap: number) => {
      const totalW = chars.length * cardW + (chars.length - 1) * gap;
      const startX = panelX - totalW / 2 + cardW / 2;

      chars.forEach((entry, idx) => {
        const cx = startX + idx * (cardW + gap);
        const cardH = 148;
        const isInspected = this.inspectedCharId === entry.id;
        const partyIdx = (gameState.party as readonly string[]).indexOf(entry.id);

        const cg = this.add.graphics();
        drawChamferedRect(
          cg,
          cx,
          rowY,
          cardW,
          cardH,
          10,
          entry.playable ? 0x111d34 : 0x09101f,
          0.95,
          isInspected ? FUSION_COLORS.goldBright : partyIdx >= 0 ? entry.themeColor : 0x334155,
          isInspected || partyIdx >= 0 ? 0.96 : 0.72,
          isInspected ? 2.4 : 1.5
        );
        this.bodyLayer.add(cg);

        if (entry.portraitKey && this.textures.exists(entry.portraitKey)) {
          const pImg = this.add.image(cx, rowY - 12, entry.portraitKey).setDisplaySize(102, 102);
          if (!entry.playable) pImg.setAlpha(0.86);
          this.bodyLayer.add(pImg);
        } else {
          drawHologramLockedSilhouette(cg, cx, rowY - 12, cardW - 14, 96, entry.themeColor);
        }

        const nameTxt = this.add
          .text(cx, rowY + 56, entry.name, {
            fontFamily: FONT_TITLE,
            fontSize: '13px',
            fontStyle: 'bold',
            color: entry.playable || entry.previewOnly ? '#f8fafc' : '#94a3b8',
          })
          .setOrigin(0.5);
        this.bodyLayer.add(nameTxt);

        const badgeLabel =
          partyIdx === 0 ? '1P' : partyIdx === 1 ? '2P' : entry.previewOnly ? '預告' : '規劃中';
        const badgeColor =
          partyIdx === 0 ? '#0d9488' : partyIdx === 1 ? '#e11d48' : entry.previewOnly ? '#3b0764' : '#1e293b';
        const badge = this.add
          .text(cx + cardW / 2 - 6, rowY - cardH / 2 + 6, badgeLabel, {
            fontFamily: FONT_MONO,
            fontSize: '10px',
            fontStyle: 'bold',
            color: '#f8fafc',
            backgroundColor: badgeColor,
            padding: { x: 5, y: 2 },
          })
          .setOrigin(1, 0);
        this.bodyLayer.add(badge);

        const zone = this.add
          .zone(cx, rowY, cardW, cardH)
          .setInteractive({ useHandCursor: true });
        zone.on('pointerdown', () => {
          this.inspectedCharId = entry.id;
          if ((PLAYABLE_CHARACTER_IDS as readonly string[]).includes(entry.id)) {
            gameState.setPartyLead(entry.id as (typeof PLAYABLE_CHARACTER_IDS)[number]);
          }
          this.renderBody();
        });
        this.bodyLayer.add(zone);
      });
    };

    drawCardRow(wuwaChars, -138, 114, 14);
    drawCardRow(hsrChars, 62, 134, 18);

    // ------------------------------------------------------------------
    // RIGHT BOTTOM: Inspector Bio Panel + Crimson-Gold Launch CTA
    // ------------------------------------------------------------------
    const inspected = getRosterEntry(this.inspectedCharId);
    const infoGfx = this.add.graphics();
    drawOrnateFusionPanel(infoGfx, panelX, 198, 672, 118, {
      cut: 14,
      fillColor: FUSION_COLORS.panelAlt,
      fillAlpha: 0.96,
      borderColor: inspected.themeColor,
      innerColor: FUSION_COLORS.gold,
      lineWidth: 2,
    });
    this.bodyLayer.add(infoGfx);

    const infoTitle = this.add
      .text(panelX - 304, 158, `${inspected.name} · ${inspected.element}｜${inspected.roleTag}`, {
        fontFamily: FONT_TITLE,
        fontSize: '16px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0, 0.5);

    const skillsLine = inspected.skillsPreview
      .slice(0, 3)
      .map((s) => `[${s.slot}] ${s.name}`)
      .join(' · ');
    const infoDesc = this.add
      .text(panelX - 304, 180, `${inspected.summary}\n${skillsLine}`, {
        fontFamily: FONT_UI,
        fontSize: '11.5px',
        color: '#cbd5e1',
        wordWrap: { width: 416, useAdvancedWrap: true },
        lineSpacing: 4,
      })
      .setOrigin(0, 0);

    const launchBtn = createFusionButton(this, panelX + 214, 174, 210, 56, '出擊戰鬥', {
      variant: 'crimson_gold',
      titleFont: FONT_TITLE,
      fontSize: '20px',
      onClick: () => {
        this.scene.start('BattleScene', { stageId: gameState.selectedStageId });
      },
    });

    const manualBtn = createFusionButton(this, panelX + 214, 229, 210, 38, '📖 操作說明', {
      variant: 'steel_cyan',
      fontSize: '13px',
      onClick: () => this.manualModal.open('party'),
    });

    this.bodyLayer.add([infoTitle, infoDesc, launchBtn.container, manualBtn.container]);
  }

  private renderStagesTab(): void {
    const startX = -302;
    const positions = [
      { x: startX, y: -88 },
      { x: startX + 604, y: -88 },
      { x: startX, y: 158 },
      { x: startX + 604, y: 158 },
    ];

    for (let i = 0; i < STAGE_CATALOG.length; i++) {
      const stage = STAGE_CATALOG[i];
      const pos = positions[i];
      const bestRank = gameState.bestRanks[stage.id];
      const g = this.add.graphics();
      drawOrnateFusionPanel(g, pos.x, pos.y, 572, 214, {
        cut: 16,
        fillColor: stage.playable ? FUSION_COLORS.panelAlt : 0x090f1d,
        fillAlpha: 0.95,
        borderColor: stage.playable ? stage.accentColor : 0x334155,
        borderAlpha: stage.playable ? 0.92 : 0.65,
        innerColor: stage.playable ? FUSION_COLORS.gold : 0x1e293b,
        lineWidth: stage.playable ? 2.2 : 1.5,
      });
      this.bodyLayer.add(g);

      const title = this.add
        .text(pos.x - 260, pos.y - 74, stage.title, {
          fontFamily: FONT_TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: stage.playable ? FUSION_COLORS.textGold : '#94a3b8',
        })
        .setOrigin(0, 0.5);

      const theme = this.add
        .text(pos.x - 260, pos.y - 44, `${stage.factionTheme}  ·  壓軸 Boss：${stage.bossName}`, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          color: stage.playable ? FUSION_COLORS.textCyan : '#64748b',
        })
        .setOrigin(0, 0.5);

      const summary = this.add
        .text(pos.x - 260, pos.y - 20, stage.summary, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          color: '#cbd5e1',
          wordWrap: { width: 516, useAdvancedWrap: true },
          lineSpacing: 4,
        })
        .setOrigin(0, 0);

      const rankPill = this.add
        .text(
          pos.x - 260,
          pos.y + 68,
          bestRank
            ? `最佳評價：${bestRank}`
            : stage.playable
              ? `出戰編隊：${getRosterEntry(gameState.party[0]).name} ⇄ ${getRosterEntry(gameState.party[1]).name}`
              : '鎖定 / 規劃開發中',
          {
            fontFamily: bestRank ? FONT_DISPLAY : FONT_UI,
            fontSize: '12px',
            fontStyle: 'bold',
            color: bestRank ? '#fef08a' : '#94a3b8',
            backgroundColor: '#0b1426',
            padding: { x: 10, y: 4 },
          }
        )
        .setOrigin(0, 0.5);

      this.bodyLayer.add([title, theme, summary, rankPill]);

      if (stage.playable) {
        const goBtn = createFusionButton(this, pos.x + 178, pos.y + 62, 164, 48, '前往挑戰', {
          variant: 'crimson_gold',
          titleFont: FONT_TITLE,
          fontSize: '16px',
          onClick: () => {
            gameState.selectedStageId = stage.id;
            this.scene.start('BattleScene', { stageId: stage.id });
          },
        });
        this.bodyLayer.add(goBtn.container);
      }
    }
  }

  private renderPrepTab(): void {
    const header = this.add
      .text(0, -236, '3A 雙軸整備預留區（專屬遺物 × 雙詞條戰術印記，Phase 5 開放掉落詞條替換）', {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0.5);
    this.bodyLayer.add(header);

    const cards = [
      { id: gameState.party[0], tag: '1P 主手', cx: -292 },
      { id: gameState.party[1], tag: '2P 副手', cx: 292 },
    ];

    for (const c of cards) {
      const entry = getRosterEntry(c.id);
      const g = this.add.graphics();
      drawOrnateFusionPanel(g, c.cx, 36, 544, 460, {
        cut: 16,
        fillColor: FUSION_COLORS.panelFill,
        fillAlpha: 0.95,
        borderColor: entry.themeColor,
        innerColor: FUSION_COLORS.gold,
        lineWidth: 2,
      });
      this.bodyLayer.add(g);

      const title = this.add
        .text(c.cx - 244, -158, `${c.tag} · ${entry.name}（${entry.weapon}）`, {
          fontFamily: FONT_TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0, 0.5);
      this.bodyLayer.add(title);

      const slots = [
        { slot: '專屬遺物 / 光錐槽', val: '預設基礎規格（改變招式手感模組預留）', y: -74 },
        { slot: '戰術印記 I', val: '攻速 +10%  ·  破韌效率 +12%（可無損替換）', y: 36 },
        { slot: '戰術印記 II', val: '協奏能量回復 +15%  ·  極限閃避窗口強化', y: 146 },
      ];
      for (const s of slots) {
        const sg = this.add.graphics();
        drawChamferedRect(sg, c.cx, s.y, 492, 86, 10, FUSION_COLORS.panelAlt, 0.94, 0x334155, 0.85, 1.4);
        const sLabel = this.add
          .text(c.cx - 226, s.y - 16, s.slot, {
            fontFamily: FONT_UI,
            fontSize: '13px',
            fontStyle: 'bold',
            color: FUSION_COLORS.textCyan,
          })
          .setOrigin(0, 0.5);
        const sVal = this.add
          .text(c.cx - 226, s.y + 12, s.val, {
            fontFamily: FONT_UI,
            fontSize: '12px',
            color: '#cbd5e1',
          })
          .setOrigin(0, 0.5);
        this.bodyLayer.add([sg, sLabel, sVal]);
      }
    }
  }

  private renderManualTab(): void {
    const subTabs: Array<{ id: EmbeddedManualTab; label: string; x: number }> = [
      { id: 'basics', label: '① 基礎操作與雙充能閃避', x: -290 },
      { id: 'party', label: '② 當前出戰雙人機制', x: 0 },
      { id: 'enemies', label: '③ 敵方預警與對策速查', x: 290 },
    ];

    for (const st of subTabs) {
      const active = this.embeddedManualTab === st.id;
      const btn = createFusionButton(this, st.x, -234, 268, 42, st.label, {
        variant: active ? 'steel_cyan' : 'default',
        fillColor: active ? undefined : FUSION_COLORS.panelAlt,
        strokeColor: active ? undefined : FUSION_COLORS.slateStroke,
        fontSize: '14px',
        onClick: () => {
          this.embeddedManualTab = st.id;
          this.renderBody();
        },
      });
      this.bodyLayer.add(btn.container);
    }

    if (this.embeddedManualTab === 'basics' || this.embeddedManualTab === 'enemies') {
      const list = this.embeddedManualTab === 'basics' ? MANUAL_BASIC_ITEMS : MANUAL_ENEMY_ITEMS;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const y = -132 + i * 112;
        const g = this.add.graphics();
        drawChamferedRect(
          g,
          0,
          y,
          1080,
          96,
          12,
          FUSION_COLORS.panelFill,
          0.94,
          item.accentColor,
          0.65,
          1.6
        );
        const badge = this.add
          .text(-512, y - 16, item.badge, {
            fontFamily: FONT_MONO,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#0f172a',
            backgroundColor: `#${item.accentColor.toString(16).padStart(6, '0')}`,
            padding: { x: 10, y: 4 },
          })
          .setOrigin(0, 0.5);
        const title = this.add
          .text(-334, y - 16, item.title, {
            fontFamily: FONT_UI,
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#f8fafc',
          })
          .setOrigin(0, 0.5);
        const detail = this.add
          .text(-512, y + 18, item.detail, {
            fontFamily: FONT_UI,
            fontSize: '13px',
            color: '#cbd5e1',
            wordWrap: { width: 1020, useAdvancedWrap: true },
          })
          .setOrigin(0, 0.5);
        this.bodyLayer.add([g, badge, title, detail]);
      }
      return;
    }

    const [leadId, subId] = gameState.party;
    const synBanner = this.add
      .text(0, -172, getDuoSynergyText(leadId, subId), {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        backgroundColor: '#13223b',
        padding: { x: 16, y: 6 },
      })
      .setOrigin(0.5);
    this.bodyLayer.add(synBanner);

    const cols = [
      { id: leadId, tag: '1P 首發', cx: -280 },
      { id: subId, tag: '2P 副手', cx: 280 },
    ];
    for (const c of cols) {
      const entry = getRosterEntry(c.id);
      const g = this.add.graphics();
      drawOrnateFusionPanel(g, c.cx, 62, 530, 412, {
        cut: 14,
        fillColor: FUSION_COLORS.panelFill,
        fillAlpha: 0.94,
        borderColor: entry.themeColor,
        innerColor: FUSION_COLORS.gold,
      });
      const head = this.add
        .text(c.cx - 240, -112, `${c.tag}・${entry.name}（${entry.roleTag}）`, {
          fontFamily: FONT_TITLE,
          fontSize: '17px',
          fontStyle: 'bold',
          color: `#${entry.themeColor.toString(16).padStart(6, '0')}`,
        })
        .setOrigin(0, 0.5);
      const lines = entry.mechanicsGuide.map((m) => `• ${m}`).join('\n\n');
      const body = this.add
        .text(c.cx - 240, -76, lines, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          color: '#e2e8f0',
          wordWrap: { width: 484, useAdvancedWrap: true },
          lineSpacing: 6,
        })
        .setOrigin(0, 0);
      this.bodyLayer.add([g, head, body]);
    }
  }

  private layout(w: number, h: number): void {
    if (this.backdropImg) {
      const coverScale = Math.max(w / 1280, h / 720);
      this.backdropImg.setPosition(w / 2, h / 2).setScale(coverScale);
      this.backdropGfx.clear();
      this.backdropGfx.fillStyle(0x050914, 0.34);
      this.backdropGfx.fillRect(0, 0, w, h);
    } else {
      drawCosmicBackdrop(this.backdropGfx, w, h);
    }

    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
    this.manualModal.layout(w, h);
  }
}
