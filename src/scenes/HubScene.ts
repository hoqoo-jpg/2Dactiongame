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
import { CharactersRegistry } from '../characters/types';
import rawCharactersData from '../data/characters.json';
import {
  FUSION_COLORS,
  createFusionButton,
  drawChamferedRect,
  drawCosmicBackdrop,
  drawHologramLockedSilhouette,
  drawOrnateFusionPanel,
  drawSharedDualPedestal,
} from '../ui/FusionUI';
import { FONT_DISPLAY, FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';

const charactersData = rawCharactersData as unknown as CharactersRegistry;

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

  private tabItems: Array<{ id: HubTab; x: number; w: number; text: Phaser.GameObjects.Text }> = [];
  private tabIndicatorGfx!: Phaser.GameObjects.Graphics;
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
    // Frameless translucent cosmic bar
    topGfx.fillStyle(0x060b18, 0.68);
    topGfx.fillRect(-640, -354, 1280, 62);
    topGfx.lineStyle(1.4, FUSION_COLORS.gold, 0.45);
    topGfx.lineBetween(-620, -292, 620, -292);
    topGfx.lineStyle(1, FUSION_COLORS.cyan, 0.32);
    topGfx.lineBetween(-620, -290, -380, -290);
    topGfx.lineBetween(380, -290, 620, -290);

    // Sleek currency pill on left
    drawChamferedRect(
      topGfx,
      -512,
      -322,
      168,
      34,
      8,
      0x0b1426,
      0.78,
      FUSION_COLORS.gold,
      0.55,
      1.2
    );
    this.uiRoot.add(topGfx);

    if (this.textures.exists('ui_loot_crystal')) {
      const gemIcon = this.add.image(-572, -322, 'ui_loot_crystal').setScale(0.24);
      this.uiRoot.add(gemIcon);
    } else {
      const gemTxt = this.add
        .text(-572, -322, '✦', {
          fontFamily: FONT_MONO,
          fontSize: '16px',
          color: FUSION_COLORS.textGold,
        })
        .setOrigin(0.5);
      this.uiRoot.add(gemTxt);
    }

    this.currencyText = this.add
      .text(-546, -322, gameState.currency.toLocaleString(), {
        fontFamily: FONT_MONO,
        fontSize: '15px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
      })
      .setOrigin(0, 0.5);
    this.uiRoot.add(this.currencyText);

    const tabSpecs: Array<{ id: HubTab; label: string; x: number; w: number }> = [
      { id: 'stages', label: '出擊選關', x: -252, w: 148 },
      { id: 'roster', label: '雙人編隊', x: -84, w: 148 },
      { id: 'prep', label: '據點整備', x: 84, w: 148 },
      { id: 'manual', label: '戰鬥手冊', x: 252, w: 148 },
    ];

    const divGfx = this.add.graphics();
    for (let i = 0; i < tabSpecs.length - 1; i++) {
      const mx = (tabSpecs[i].x + tabSpecs[i + 1].x) / 2;
      divGfx.lineStyle(1, FUSION_COLORS.slateStroke, 0.65);
      divGfx.lineBetween(mx, -334, mx, -310);
    }
    this.uiRoot.add(divGfx);

    this.tabIndicatorGfx = this.add.graphics();
    this.uiRoot.add(this.tabIndicatorGfx);

    this.tabItems = tabSpecs.map((spec) => {
      const text = this.add
        .text(spec.x, -322, spec.label, {
          fontFamily: FONT_TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#cbd5e1',
        })
        .setOrigin(0.5);

      const zone = this.add
        .zone(spec.x, -322, spec.w, 48)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.activeTab === spec.id) return;
        this.activeTab = spec.id;
        this.refreshTabs();
        this.renderBody();
      });
      zone.on('pointerover', () => {
        if (this.activeTab !== spec.id) text.setColor('#f8fafc');
      });
      zone.on('pointerout', () => {
        if (this.activeTab !== spec.id) text.setColor('#94a3b8');
      });

      this.uiRoot.add([text, zone]);
      return { id: spec.id, x: spec.x, w: spec.w, text };
    });

    const backBtn = createFusionButton(this, 536, -322, 124, 36, '↩ 標題頁', {
      variant: 'ivory_outline',
      fillAlpha: 0.55,
      fontSize: '14px',
      chamfer: 8,
      onClick: () => this.scene.start('TitleScene'),
    });
    this.uiRoot.add(backBtn.container);

    this.refreshTabs();
  }

  private refreshTabs(): void {
    this.tabIndicatorGfx.clear();
    for (const item of this.tabItems) {
      const isActive = item.id === this.activeTab;
      item.text.setColor(isActive ? '#ffffff' : '#cbd5e1');
      if (isActive) {
        this.tabIndicatorGfx.fillStyle(0x0b2238, 0.42);
        this.tabIndicatorGfx.fillRect(item.x - 66, -342, 132, 46);
        this.tabIndicatorGfx.fillStyle(0xe2f6ff, 0.96);
        this.tabIndicatorGfx.fillRect(item.x - 56, -297, 112, 2.5);
        this.tabIndicatorGfx.lineStyle(4, 0x5eead4, 0.24);
        this.tabIndicatorGfx.lineBetween(item.x - 62, -296, item.x + 62, -296);
      }
    }
  }

  private renderBody(): void {
    this.bodyLayer.removeAll(true);
    this.currencyText.setText(gameState.currency.toLocaleString());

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

  private ensureHubIdleAnim(charId: string): string | null {
    const texKey = `hero_${charId}`;
    const aseKey = `ase_${charId}`;
    if (!this.textures.exists(texKey)) return null;

    const animKey = `${charId}_hub_idle`;
    if (this.anims.exists(animKey)) return animKey;

    const ase = this.cache.json.get(aseKey) as
      | {
          frames: Array<{ filename: string; duration: number }>;
          meta: { frameTags: Array<{ name: string; from: number; to: number }> };
        }
      | undefined;
    const idleTag = ase?.meta?.frameTags?.find((t) => t.name === 'idle');
    if (!ase || !idleTag) return null;

    const idleTimingCfg = (
      charactersData as unknown as Record<string, { animTimings?: Record<string, number[]> } | undefined>
    )[charId]?.animTimings?.idle;
    const frames: Phaser.Types.Animations.AnimationFrame[] = [];
    for (let i = idleTag.from; i <= idleTag.to; i++) {
      const entry = ase.frames[i];
      if (!entry) continue;
      const localIdx = i - idleTag.from;
      frames.push({
        key: texKey,
        frame: entry.filename,
        duration: idleTimingCfg?.[localIdx] ?? entry.duration ?? 260,
      });
    }
    if (frames.length === 0) return null;

    this.anims.create({
      key: animKey,
      frames,
      frameRate: 10,
      repeat: -1,
      yoyo: true,
    });
    return animKey;
  }

  private ensureRosterCardTexture(entry: RosterCharacterEntry): string | null {
    if (!entry.portraitKey || !this.textures.exists(entry.portraitKey)) return null;
    const texKey = `hub_card_art_${entry.id}`;
    if (this.textures.exists(texKey)) return texKey;

    const w = 112;
    const h = 188;
    const canvasTex = this.textures.createCanvas(texKey, w, h);
    if (!canvasTex) return null;
    const ctx = canvasTex.getContext();

    const r = (entry.themeColor >> 16) & 0xff;
    const g = (entry.themeColor >> 8) & 0xff;
    const b = entry.themeColor & 0xff;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(
      0,
      `rgba(${Math.round(r * 0.35 + 16)}, ${Math.round(g * 0.35 + 22)}, ${Math.round(b * 0.35 + 40)}, 1)`
    );
    bgGrad.addColorStop(0.58, 'rgba(13, 22, 42, 1)');
    bgGrad.addColorStop(1, 'rgba(6, 10, 22, 1)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.16)`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w * 0.45, h * 0.65);
    ctx.lineTo(0, h * 0.35);
    ctx.closePath();
    ctx.fill();

    const src = this.textures.get(entry.portraitKey).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement;
    const sw = 'naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width || 256;
    const sh = 'naturalHeight' in src && src.naturalHeight ? src.naturalHeight : src.height || 256;
    const coverScale = Math.max((w + 18) / sw, (h * 0.88) / sh);
    const drawW = sw * coverScale;
    const drawH = sh * coverScale;
    const dx = (w - drawW) / 2;
    const dy = Math.min(8, (h * 0.78 - drawH) / 2);

    ctx.save();
    if (!entry.playable) {
      ctx.globalAlpha = 0.88;
    }
    ctx.drawImage(src, dx, dy, drawW, drawH);
    ctx.restore();

    const scrim = ctx.createLinearGradient(0, 112, 0, h);
    scrim.addColorStop(0, 'rgba(6, 10, 22, 0)');
    scrim.addColorStop(0.48, 'rgba(6, 10, 22, 0.76)');
    scrim.addColorStop(1, 'rgba(5, 9, 18, 0.97)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 112, w, h - 112);

    canvasTex.refresh();
    return texKey;
  }

  private renderRosterTab(): void {
    const [leadId, subId] = gameState.party;
    const leadEntry = getRosterEntry(leadId);
    const subEntry = getRosterEntry(subId);

    // ------------------------------------------------------------------
    // LEFT: Shared Dual-Faction Plinth + Live Idle Battle Sprites
    // ------------------------------------------------------------------
    if (this.textures.exists('ui_dual_pedestal')) {
      const pedestalImg = this.add
        .image(-358, 174, 'ui_dual_pedestal')
        .setDisplaySize(506, 198)
        .setAlpha(0.95);
      this.tweens.add({
        targets: pedestalImg,
        alpha: { from: 0.88, to: 1.0 },
        duration: 1900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.bodyLayer.add(pedestalImg);
    } else {
      const stageGfx = this.add.graphics();
      drawSharedDualPedestal(stageGfx, -358, 168, 226, leadEntry.themeColor, subEntry.themeColor);
      this.bodyLayer.add(stageGfx);
    }

    const showcaseDefs = [
      { entry: leadEntry, x: -458, isLead: true },
      { entry: subEntry, x: -258, isLead: false },
    ];
    for (const def of showcaseDefs) {
      const idleAnim = this.ensureHubIdleAnim(def.entry.id);
      if (idleAnim) {
        const heroSprite = this.add
          .sprite(def.x, 168, `hero_${def.entry.id}`)
          .setOrigin(0.5, 232 / 256)
          .setScale(def.isLead ? 1.28 : 1.26);
        if (!def.isLead) heroSprite.setFlipX(true);
        heroSprite.play(idleAnim);
        this.bodyLayer.add(heroSprite);
      } else if (def.entry.standKey && this.textures.exists(def.entry.standKey)) {
        const standImg = this.add
          .image(def.x, 22, def.entry.standKey)
          .setScale(def.isLead ? 0.78 : 0.76);
        if (!def.isLead) standImg.setFlipX(true);
        this.bodyLayer.add(standImg);
      }
    }

    // Winged 1P / 2P role plaques flanking circular swap medallion
    const badges = [
      { cx: -478, title: `1P 主手 · ${leadEntry.name}`, tint: 0xffffff, color: leadEntry.themeColor },
      { cx: -238, title: `2P 副手 · ${subEntry.name}`, tint: 0xffa8ba, color: subEntry.themeColor },
    ];
    for (const b of badges) {
      if (this.textures.exists('ui_frame_plaque')) {
        const plaqueImg = this.add
          .image(b.cx, 218, 'ui_frame_plaque')
          .setDisplaySize(196, 48)
          .setTint(b.tint);
        const txt = this.add
          .text(b.cx, 218, b.title, {
            fontFamily: FONT_TITLE,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#f8fafc',
            stroke: '#06101f',
            strokeThickness: 3,
          })
          .setOrigin(0.5);
        this.bodyLayer.add([plaqueImg, txt]);
      } else {
        const bg = this.add.graphics();
        drawChamferedRect(bg, b.cx, 216, 172, 38, 10, 0x0b1426, 0.92, b.color, 0.92, 1.8);
        const txt = this.add
          .text(b.cx + 4, 216, b.title, {
            fontFamily: FONT_TITLE,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#f8fafc',
          })
          .setOrigin(0.5);
        this.bodyLayer.add([bg, txt]);
      }
    }

    const swapBg = this.textures.exists('ui_frame_skill_btn')
      ? this.add
          .image(-358, 218, 'ui_frame_skill_btn')
          .setDisplaySize(50, 50)
          .setInteractive({ useHandCursor: true })
      : this.add
          .circle(-358, 218, 21, 0x102033, 0.96)
          .setStrokeStyle(2.2, FUSION_COLORS.cyan, 0.95)
          .setInteractive({ useHandCursor: true });
    const swapLabel = this.add
      .text(-358, 218, '⇄', {
        fontFamily: FONT_DISPLAY,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#99f6e4',
      })
      .setOrigin(0.5);
    swapBg.on('pointerover', () => {
      swapBg.setScale(swapBg.scaleX * 1.07);
      if ('setTint' in swapBg) (swapBg as Phaser.GameObjects.Image).setTint(0xe0f2fe);
    });
    swapBg.on('pointerout', () => {
      if (this.textures.exists('ui_frame_skill_btn')) {
        (swapBg as Phaser.GameObjects.Image).setDisplaySize(50, 50).clearTint();
      } else {
        swapBg.setScale(1);
      }
    });
    swapBg.on('pointerdown', () => {
      gameState.swapPartyOrder();
      this.inspectedCharId = gameState.party[0];
      this.renderBody();
    });
    this.bodyLayer.add([swapBg, swapLabel]);

    // Winged duo synergy banner
    const synergyBg = this.add.graphics();
    drawChamferedRect(
      synergyBg,
      -358,
      274,
      464,
      40,
      11,
      0x0b1325,
      0.9,
      FUSION_COLORS.gold,
      0.72,
      1.5
    );
    synergyBg.lineStyle(1.4, FUSION_COLORS.cyan, 0.55);
    synergyBg.lineBetween(-606, 274, -592, 274);
    synergyBg.lineBetween(-124, 274, -110, 274);
    const synergyTxt = this.add
      .text(-358, 274, `雙陣營連攜｜${getDuoSynergyText(leadId, subId)}`, {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        wordWrap: { width: 444, useAdvancedWrap: true },
        align: 'center',
      })
      .setOrigin(0.5);
    this.bodyLayer.add([synergyBg, synergyTxt]);

    // ------------------------------------------------------------------
    // RIGHT TOP: 9-Character Tall Portrait Card Grid
    // ------------------------------------------------------------------
    const panelX = 240;
    const gridGfx = this.add.graphics();
    gridGfx.fillStyle(0x081326, 0.68);
    gridGfx.fillRoundedRect(panelX - 342, -255, 684, 442, 18);
    gridGfx.lineStyle(1.4, 0xe2f1ff, 0.44);
    gridGfx.strokeRoundedRect(panelX - 342, -255, 684, 442, 18);
    // Subtle center divider line split cleanly around faction labels
    gridGfx.lineStyle(1.1, 0x99f6e4, 0.42);
    gridGfx.lineBetween(panelX - 184, -34, panelX, -34);
    gridGfx.lineStyle(1.1, 0xfda4af, 0.42);
    gridGfx.lineBetween(panelX, -34, panelX + 184, -34);
    this.bodyLayer.add(gridGfx);

    const wuwaTag = this.add
      .text(panelX - 318, -34, '《鳴潮》動作身法派', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textCyan,
      })
      .setOrigin(0, 0.5);
    const hsrTag = this.add
      .text(panelX + 318, -34, '《崩鐵》命途規則派', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fda4af',
      })
      .setOrigin(1, 0.5);
    this.bodyLayer.add([wuwaTag, hsrTag]);

    const wuwaChars = ROSTER_CATALOG.filter((c) => c.faction === 'WuWa');
    const hsrChars = ROSTER_CATALOG.filter((c) => c.faction === 'HSR');

    let lockedIdx = 0;
    const drawCardRow = (chars: RosterCharacterEntry[], rowY: number, cardW: number, gap: number) => {
      const totalW = chars.length * cardW + (chars.length - 1) * gap;
      const startX = panelX - totalW / 2 + cardW / 2;
      const cardH = 192;

      chars.forEach((entry) => {
        const cx = startX + chars.indexOf(entry) * (cardW + gap);
        const isInspected = this.inspectedCharId === entry.id;
        const partyIdx = (gameState.party as readonly string[]).indexOf(entry.id);

        const cardBaseGfx = this.add.graphics();
        drawChamferedRect(
          cardBaseGfx,
          cx,
          rowY,
          cardW,
          cardH,
          10,
          entry.playable ? 0x0f1b33 : 0x091020,
          0.95,
          undefined,
          0,
          0
        );
        this.bodyLayer.add(cardBaseGfx);

        const cardArtKey = this.ensureRosterCardTexture(entry);
        if (cardArtKey) {
          const artImg = this.add.image(cx, rowY, cardArtKey).setDisplaySize(112, 188);
          this.bodyLayer.add(artImg);
        } else {
          drawHologramLockedSilhouette(
            cardBaseGfx,
            cx,
            rowY - 8,
            cardW - 14,
            cardH - 36,
            entry.themeColor,
            lockedIdx++
          );
        }

        const frameTexKey =
          entry.faction === 'WuWa' ? 'ui_frame_card_wuwa' : 'ui_frame_card_hsr';
        if (this.textures.exists(frameTexKey)) {
          const frameImg = this.add
            .image(cx, rowY, frameTexKey)
            .setDisplaySize(cardW + 6, cardH + 6)
            .setAlpha(entry.playable || entry.previewOnly ? 1 : 0.52);
          if (isInspected) {
            frameImg.setTint(0xfff3c4);
            const selGlow = this.add.graphics();
            drawChamferedRect(
              selGlow,
              cx,
              rowY,
              cardW + 6,
              cardH + 6,
              8,
              undefined,
              0,
              FUSION_COLORS.goldBright,
              0.92,
              2.2
            );
            this.bodyLayer.add([frameImg, selGlow]);
          } else {
            this.bodyLayer.add(frameImg);
          }
        } else {
          const borderColor = isInspected
            ? FUSION_COLORS.goldBright
            : partyIdx >= 0
              ? entry.themeColor
              : 0x334155;
          const cardFrameGfx = this.add.graphics();
          drawChamferedRect(
            cardFrameGfx,
            cx,
            rowY,
            cardW,
            cardH,
            10,
            undefined,
            0,
            borderColor,
            isInspected || partyIdx >= 0 ? 0.96 : 0.72,
            isInspected ? 2.6 : 1.6
          );
          this.bodyLayer.add(cardFrameGfx);
        }

        const nameTxt = this.add
          .text(cx, rowY + 76, entry.name, {
            fontFamily: FONT_TITLE,
            fontSize: '15px',
            fontStyle: 'bold',
            color: entry.playable || entry.previewOnly ? '#f8fafc' : '#94a3b8',
            stroke: '#050914',
            strokeThickness: 3,
          })
          .setOrigin(0.5);
        this.bodyLayer.add(nameTxt);

        const badgeLabel =
          partyIdx === 0 ? '1P' : partyIdx === 1 ? '2P' : entry.previewOnly ? '預告' : '鎖定';
        const badgeColor =
          partyIdx === 0 ? '#0d9488' : partyIdx === 1 ? '#e11d48' : entry.previewOnly ? '#4c1d95' : '#1e293b';
        const badge = this.add
          .text(cx + cardW / 2 - 6, rowY - cardH / 2 + 6, badgeLabel, {
            fontFamily: FONT_MONO,
            fontSize: '12px',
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

    drawCardRow(wuwaChars, -142, 116, 12);
    drawCardRow(hsrChars, 74, 116, 14);

    // ------------------------------------------------------------------
    // RIGHT BOTTOM: Concise 1-Line Summary + Medallions + CTA Row
    // ------------------------------------------------------------------
    const inspected = getRosterEntry(this.inspectedCharId);
    const infoBarGfx = this.add.graphics();
    drawChamferedRect(
      infoBarGfx,
      panelX,
      208,
      684,
      30,
      8,
      0x0b1426,
      0.9,
      inspected.themeColor,
      0.72,
      1.4
    );
    const infoLine = this.add
      .text(
        panelX,
        208,
        `${inspected.name} · ${inspected.element}｜${inspected.roleTag} — ${inspected.summary}`,
        {
          fontFamily: FONT_UI,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#e2e8f0',
          maxLines: 1,
        }
      )
      .setOrigin(0.5);
    this.bodyLayer.add([infoBarGfx, infoLine]);

    const medallions = [
      { label: '共鳴', x: panelX - 280, color: FUSION_COLORS.cyan },
      { label: '協奏', x: panelX - 218, color: FUSION_COLORS.gold },
      { label: '命途', x: panelX - 156, color: FUSION_COLORS.rose },
    ];
    for (const med of medallions) {
      const ring = this.add
        .circle(med.x, 264, 24, 0x0c1528, 0.92)
        .setStrokeStyle(1.8, med.color, 0.88)
        .setInteractive({ useHandCursor: true });
      const inner = this.add
        .circle(med.x, 264, 19, 0x000000, 0)
        .setStrokeStyle(1, FUSION_COLORS.gold, 0.38);
      const lbl = this.add
        .text(med.x, 264, med.label, {
          fontFamily: FONT_TITLE,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      ring.on('pointerover', () => ring.setFillStyle(0x162744, 0.98));
      ring.on('pointerout', () => ring.setFillStyle(0x0c1528, 0.92));
      ring.on('pointerdown', () => this.manualModal.open('party'));
      this.bodyLayer.add([ring, inner, lbl]);
    }

    const launchBtn = createFusionButton(this, panelX + 86, 264, 218, 56, '出擊戰鬥', {
      variant: 'radiant_gold',
      fillColor: 0xe6dcc4,
      fillAlpha: 0.94,
      strokeColor: 0xfef3c7,
      textColor: '#1e293b',
      titleFont: FONT_TITLE,
      fontSize: '22px',
      onClick: () => {
        this.scene.start('BattleScene', { stageId: gameState.selectedStageId });
      },
    });

    const manualBtn = createFusionButton(this, panelX + 274, 264, 136, 56, '操作說明', {
      variant: 'silver_glass',
      fillColor: 0xdbe5f2,
      fillAlpha: 0.9,
      strokeColor: 0xf8fafc,
      textColor: '#0f172a',
      titleFont: FONT_TITLE,
      fontSize: '17px',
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
          fontSize: '14px',
          color: stage.playable ? FUSION_COLORS.textCyan : '#64748b',
        })
        .setOrigin(0, 0.5);

      const summary = this.add
        .text(pos.x - 260, pos.y - 20, stage.summary, {
          fontFamily: FONT_UI,
          fontSize: '14px',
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
            fontSize: '14px',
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
            fontSize: '15px',
            fontStyle: 'bold',
            color: FUSION_COLORS.textCyan,
          })
          .setOrigin(0, 0.5);
        const sVal = this.add
          .text(c.cx - 226, s.y + 12, s.val, {
            fontFamily: FONT_UI,
            fontSize: '14px',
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
            fontSize: '15px',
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
            fontSize: '15px',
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
          fontSize: '15px',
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
      const coverScale = Math.max(w / 1344, h / 756);
      this.backdropImg.setPosition(w / 2, h / 2).setScale(coverScale);
      this.backdropGfx.clear();
      this.backdropGfx.fillStyle(0x050914, 0.18);
      this.backdropGfx.fillRect(0, 0, w, h);
    } else {
      drawCosmicBackdrop(this.backdropGfx, w, h);
    }

    const scale = Math.min(w / 1280, h / 720);
    this.uiRoot.setPosition(w / 2, h / 2).setScale(scale);
    this.manualModal.layout(w, h);
  }
}
