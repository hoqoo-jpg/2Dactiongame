import Phaser from 'phaser';
import { gameState } from '../core/GameState';
import {
  MANUAL_BASIC_ITEMS,
  MANUAL_ENEMY_ITEMS,
  PLAYABLE_CHARACTER_IDS,
  ROSTER_CATALOG,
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
} from '../ui/FusionUI';

type HubTab = 'stages' | 'roster' | 'prep' | 'manual';
type EmbeddedManualTab = 'basics' | 'party' | 'enemies';

export class HubScene extends Phaser.Scene {
  private backdropGfx!: Phaser.GameObjects.Graphics;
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
    this.activeTab = 'roster';
    this.inspectedCharId = gameState.party[0];

    this.backdropGfx = this.add.graphics();
    this.uiRoot = this.add.container(0, 0);
    this.bodyLayer = this.add.container(0, 0);
    this.uiRoot.add(this.bodyLayer);

    this.buildTopBar();
    this.renderBody();

    this.manualModal = new CombatManualModal(this, { mode: 'hub' });
    this.layout(this.scale.width, this.scale.height);

    const onResize = (size: Phaser.Structs.Size) => {
      if (this.scene.isActive()) this.layout(size.width, size.height);
    };
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
      this.manualModal.destroy();
    });
  }

  private buildTopBar(): void {
    const barGfx = this.add.graphics();
    drawChamferedRect(
      barGfx,
      0,
      -318,
      1210,
      62,
      14,
      FUSION_COLORS.panelFill,
      0.92,
      FUSION_COLORS.gold,
      0.55,
      1.6
    );
    this.uiRoot.add(barGfx);

    const currencyBg = this.add.graphics();
    drawChamferedRect(
      currencyBg,
      -490,
      -318,
      176,
      40,
      10,
      FUSION_COLORS.panelAlt,
      0.95,
      FUSION_COLORS.cyan,
      0.65,
      1.4
    );
    this.uiRoot.add(currencyBg);

    this.currencyText = this.add
      .text(-490, -318, `✦ ${gameState.currency.toLocaleString()}`, {
        fontFamily: 'monospace, system-ui, sans-serif',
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
      fillColor: FUSION_COLORS.panelAlt,
      strokeColor: FUSION_COLORS.slateStroke,
      fontSize: '13px',
      onClick: () => this.scene.start('TitleScene'),
    });
    this.uiRoot.add(backBtn.container);

    this.refreshTabs();
  }

  private refreshTabs(): void {
    for (const tb of this.tabButtons) {
      const active = tb.id === this.activeTab;
      tb.handle.setAccent(
        active ? FUSION_COLORS.gold : FUSION_COLORS.slateStroke,
        active ? 0x182538 : FUSION_COLORS.panelAlt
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

    // Left Showcase Area
    const stageGfx = this.add.graphics();
    stageGfx.lineStyle(2, FUSION_COLORS.cyan, 0.55);
    stageGfx.strokeEllipse(-360, 148, 460, 82);
    stageGfx.lineStyle(1.6, FUSION_COLORS.gold, 0.65);
    stageGfx.strokeEllipse(-360, 148, 350, 56);
    stageGfx.fillStyle(0x13263d, 0.45);
    stageGfx.fillEllipse(-360, 148, 340, 52);
    this.bodyLayer.add(stageGfx);

    if (leadEntry.standKey && this.textures.exists(leadEntry.standKey)) {
      const leadImg = this.add.image(-470, 26, leadEntry.standKey).setScale(0.78);
      this.bodyLayer.add(leadImg);
    }
    if (subEntry.standKey && this.textures.exists(subEntry.standKey)) {
      const subImg = this.add.image(-245, 26, subEntry.standKey).setScale(0.76);
      this.bodyLayer.add(subImg);
    }

    const swapBtn = createFusionButton(this, -358, 212, 54, 42, '⇄', {
      fillColor: 0x142234,
      strokeColor: FUSION_COLORS.cyan,
      fontSize: '20px',
      textColor: FUSION_COLORS.textCyan,
      onClick: () => {
        gameState.swapPartyOrder();
        this.inspectedCharId = gameState.party[0];
        this.renderBody();
      },
    });
    this.bodyLayer.add(swapBtn.container);

    const badges = [
      { cx: -482, title: `1P 主手 · ${leadEntry.name}`, color: leadEntry.themeColor },
      { cx: -234, title: `2P 副手 · ${subEntry.name}`, color: subEntry.themeColor },
    ];
    for (const b of badges) {
      const bg = this.add.graphics();
      drawChamferedRect(bg, b.cx, 212, 168, 38, 9, FUSION_COLORS.panelFill, 0.94, b.color, 0.9, 1.8);
      const txt = this.add
        .text(b.cx, 212, b.title, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      this.bodyLayer.add([bg, txt]);
    }

    const synGfx = this.add.graphics();
    drawChamferedRect(
      synGfx,
      -358,
      276,
      504,
      52,
      10,
      FUSION_COLORS.panelAlt,
      0.92,
      FUSION_COLORS.gold,
      0.68,
      1.5
    );
    const synText = this.add
      .text(-358, 276, getDuoSynergyText(leadId, subId), {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        wordWrap: { width: 472, useAdvancedWrap: true },
        align: 'center',
      })
      .setOrigin(0.5);
    this.bodyLayer.add([synGfx, synText]);

    // Right 9-Slot Roster Panel
    const panelX = 264;
    const panelY = 18;
    const panelW = 682;
    const panelH = 576;
    const panelGfx = this.add.graphics();
    drawChamferedRect(
      panelGfx,
      panelX,
      panelY,
      panelW,
      panelH,
      18,
      FUSION_COLORS.panelFill,
      0.94,
      FUSION_COLORS.gold,
      0.78,
      2
    );
    this.bodyLayer.add(panelGfx);

    const wuwaHeader = this.add
      .text(panelX - 314, -244, '《鳴潮》動作身法派 (5)  ·  制空／彈刀／變奏延奏', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textCyan,
      })
      .setOrigin(0, 0.5);
    const hsrHeader = this.add
      .text(panelX - 314, -44, '《崩鐵》命途規則派 (4)  ·  蓄階／街機／歡愉舞台', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fda4af',
      })
      .setOrigin(0, 0.5);
    this.bodyLayer.add([wuwaHeader, hsrHeader]);

    const wuwaChars = ROSTER_CATALOG.filter((c) => c.faction === 'WuWa');
    const hsrChars = ROSTER_CATALOG.filter((c) => c.faction === 'HSR');

    const drawCardRow = (list: typeof wuwaChars, rowY: number) => {
      const startX = panelX - 252;
      const stepX = 126;
      const cardW = 114;
      const cardH = 148;

      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        const cx = startX + i * stepX;
        const isInspected = this.inspectedCharId === entry.id;
        const partyIdx = (gameState.party as readonly string[]).indexOf(entry.id);

        const cardGfx = this.add.graphics();
        drawChamferedRect(
          cardGfx,
          cx,
          rowY,
          cardW,
          cardH,
          10,
          entry.playable ? 0x111d34 : 0x0b1222,
          0.95,
          isInspected ? FUSION_COLORS.goldBright : partyIdx >= 0 ? entry.themeColor : 0x334155,
          isInspected ? 1 : 0.78,
          isInspected ? 2.6 : 1.5
        );
        this.bodyLayer.add(cardGfx);

        if (entry.portraitKey && this.textures.exists(entry.portraitKey)) {
          const pImg = this.add.image(cx, rowY - 12, entry.portraitKey).setDisplaySize(102, 102);
          if (!entry.playable) pImg.setAlpha(0.86);
          this.bodyLayer.add(pImg);
        } else {
          const sil = this.add
            .text(cx, rowY - 12, '🔒', {
              fontFamily: 'system-ui, sans-serif',
              fontSize: '26px',
            })
            .setOrigin(0.5)
            .setAlpha(0.55);
          this.bodyLayer.add(sil);
        }

        // Name footer bar
        const nameTxt = this.add
          .text(cx, rowY + 56, entry.name, {
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: entry.playable || entry.previewOnly ? '#f8fafc' : '#94a3b8',
          })
          .setOrigin(0.5);
        this.bodyLayer.add(nameTxt);

        // Corner status pill
        const badgeLabel =
          partyIdx === 0 ? '1P' : partyIdx === 1 ? '2P' : entry.previewOnly ? '預告' : '規劃中';
        const badgeBg =
          partyIdx === 0 ? '#0d9488' : partyIdx === 1 ? '#e11d48' : entry.previewOnly ? '#3b0764' : '#1e293b';
        const badge = this.add
          .text(cx + cardW / 2 - 6, rowY - cardH / 2 + 6, badgeLabel, {
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
            fontSize: '10px',
            fontStyle: 'bold',
            color: '#f8fafc',
            backgroundColor: badgeBg,
            padding: { x: 5, y: 2 },
          })
          .setOrigin(1, 0);
        this.bodyLayer.add(badge);

        const hit = this.add.zone(cx, rowY, cardW, cardH).setInteractive({ useHandCursor: true });
        hit.on('pointerdown', () => {
          this.inspectedCharId = entry.id;
          if ((PLAYABLE_CHARACTER_IDS as readonly string[]).includes(entry.id)) {
            gameState.setPartyLead(entry.id as (typeof PLAYABLE_CHARACTER_IDS)[number]);
          }
          this.renderBody();
        });
        this.bodyLayer.add(hit);
      }
    };

    drawCardRow(wuwaChars, -148);
    drawCardRow(hsrChars, 52);

    // Bottom detail & launch strip
    const inspected = getRosterEntry(this.inspectedCharId);
    const infoGfx = this.add.graphics();
    drawChamferedRect(
      infoGfx,
      panelX - 110,
      194,
      416,
      104,
      10,
      FUSION_COLORS.panelAlt,
      0.94,
      inspected.themeColor,
      0.65,
      1.4
    );
    const infoTitle = this.add
      .text(panelX - 304, 158, `${inspected.name} · ${inspected.element}｜${inspected.roleTag}`, {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '13px',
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
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '11px',
        color: '#cbd5e1',
        wordWrap: { width: 392, useAdvancedWrap: true },
        lineSpacing: 4,
      })
      .setOrigin(0, 0);
    this.bodyLayer.add([infoGfx, infoTitle, infoDesc]);

    const launchBtn = createFusionButton(this, panelX + 214, 174, 210, 56, '出擊戰鬥', {
      subLabel: 'Stage 1 · 夢州玄方城',
      fillColor: 0x2a121f,
      strokeColor: FUSION_COLORS.gold,
      fontSize: '19px',
      textColor: FUSION_COLORS.textGold,
      onClick: () => {
        this.scene.start('BattleScene', { stageId: gameState.selectedStageId });
      },
    });
    const manualBtn = createFusionButton(this, panelX + 214, 229, 210, 38, '📖 操作說明', {
      fillColor: FUSION_COLORS.panelAlt,
      strokeColor: FUSION_COLORS.cyan,
      fontSize: '13px',
      textColor: FUSION_COLORS.textCyan,
      onClick: () => this.manualModal.open('party'),
    });
    this.bodyLayer.add([launchBtn.container, manualBtn.container]);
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
      drawChamferedRect(
        g,
        pos.x,
        pos.y,
        572,
        214,
        16,
        stage.playable ? FUSION_COLORS.panelAlt : 0x090f1d,
        0.95,
        stage.playable ? stage.accentColor : 0x334155,
        stage.playable ? 0.92 : 0.65,
        stage.playable ? 2.2 : 1.5
      );
      this.bodyLayer.add(g);

      const title = this.add
        .text(pos.x - 260, pos.y - 74, stage.title, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: stage.playable ? FUSION_COLORS.textGold : '#94a3b8',
        })
        .setOrigin(0, 0.5);

      const theme = this.add
        .text(pos.x - 260, pos.y - 44, `${stage.factionTheme}  ·  壓軸 Boss：${stage.bossName}`, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '12px',
          color: stage.playable ? FUSION_COLORS.textCyan : '#64748b',
        })
        .setOrigin(0, 0.5);

      const summary = this.add
        .text(pos.x - 260, pos.y - 20, stage.summary, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
          fillColor: 0x16292d,
          strokeColor: FUSION_COLORS.cyan,
          fontSize: '16px',
          textColor: FUSION_COLORS.textCyan,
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
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
      drawChamferedRect(
        g,
        c.cx,
        36,
        544,
        460,
        16,
        FUSION_COLORS.panelFill,
        0.95,
        entry.themeColor,
        0.85,
        2
      );
      this.bodyLayer.add(g);

      const title = this.add
        .text(c.cx - 244, -158, `${c.tag} · ${entry.name}（${entry.weapon}）`, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: FUSION_COLORS.textCyan,
          })
          .setOrigin(0, 0.5);
        const sVal = this.add
          .text(c.cx - 226, s.y + 12, s.val, {
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
        fillColor: active ? 0x132b36 : FUSION_COLORS.panelAlt,
        strokeColor: active ? FUSION_COLORS.cyan : FUSION_COLORS.slateStroke,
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
            fontFamily: 'monospace, "Noto Sans TC", sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#0f172a',
            backgroundColor: `#${item.accentColor.toString(16).padStart(6, '0')}`,
            padding: { x: 10, y: 4 },
          })
          .setOrigin(0, 0.5);
        const title = this.add
          .text(-334, y - 16, item.title, {
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#f8fafc',
          })
          .setOrigin(0, 0.5);
        const detail = this.add
          .text(-512, y + 18, item.detail, {
            fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
      drawChamferedRect(g, c.cx, 62, 530, 412, 14, FUSION_COLORS.panelFill, 0.94, entry.themeColor, 0.85, 2);
      const head = this.add
        .text(c.cx - 240, -112, `${c.tag}・${entry.name}（${entry.roleTag}）`, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '17px',
          fontStyle: 'bold',
          color: `#${entry.themeColor.toString(16).padStart(6, '0')}`,
        })
        .setOrigin(0, 0.5);
      const lines = entry.mechanicsGuide.map((m) => `• ${m}`).join('\n\n');
      const body = this.add
        .text(c.cx - 240, -76, lines, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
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
    drawCosmicBackdrop(this.backdropGfx, w, h);
    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
    this.manualModal.layout(w, h);
  }
}
