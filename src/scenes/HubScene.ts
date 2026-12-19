import Phaser from 'phaser';
import { gameState } from '../core/GameState';
import { uiSound } from '../core/SoundManager';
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
import { EXCLUSIVE_RELICS } from '../data/stage1RoomGraph';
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
  private launching = false;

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
    this.launching = false;
    this.cameras.main.fadeIn(260, 4, 8, 18);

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

  private launchBattle(stageId: string): void {
    if (this.launching) return;
    this.launching = true;
    gameState.selectedStageId = stageId;
    uiSound.unlock();
    uiSound.playSortieLaunch();
    this.cameras.main.flash(130, 220, 245, 235);
    this.cameras.main.fadeOut(260, 4, 8, 18);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      setTimeout(() => {
        this.scene.start('BattleScene', { stageId });
      }, 0);
    });
  }

  private ensureTabGlowTexture(): string {
    const key = 'hub_tab_active_glow';
    if (this.textures.exists(key)) return key;
    const canvasTex = this.textures.createCanvas(key, 148, 52);
    if (!canvasTex) return key;
    const ctx = canvasTex.getContext();
    const grad = ctx.createLinearGradient(0, 52, 0, 0);
    grad.addColorStop(0, 'rgba(94, 234, 212, 0.34)');
    grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.14)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 148, 52);
    canvasTex.refresh();
    return key;
  }

  private ensureCircularPortraitTexture(portraitKey: string, size = 64): string | null {
    if (!this.textures.exists(portraitKey)) return null;
    const hiSz = Math.max(192, size * 3);
    const texKey = `hub_circle_v2_${portraitKey}_${hiSz}`;
    if (this.textures.exists(texKey)) return texKey;
    const canvasTex = this.textures.createCanvas(texKey, hiSz, hiSz);
    if (!canvasTex) return null;
    const ctx = canvasTex.getContext();
    const src = this.textures.get(portraitKey).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement;
    const sw = 'naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width || 512;
    const sh = 'naturalHeight' in src && src.naturalHeight ? src.naturalHeight : src.height || 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hiSz / 2, hiSz / 2, hiSz / 2 - 3, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#091326';
    ctx.fillRect(0, 0, hiSz, hiSz);
    const scale = Math.max(hiSz / sw, hiSz / sh) * 1.04;
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(src, (hiSz - dw) / 2, (hiSz - dh) / 2 + 2, dw, dh);
    ctx.restore();

    ctx.strokeStyle = 'rgba(254, 243, 199, 0.68)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hiSz / 2, hiSz / 2, hiSz / 2 - 4, 0, Math.PI * 2);
    ctx.stroke();

    canvasTex.refresh();
    return texKey;
  }

  private ensureStageBannerTexture(stageId: string, bgKey: string): string | null {
    if (!this.textures.exists(bgKey)) return null;
    const texKey = `hub_stage_banner_${stageId}`;
    if (this.textures.exists(texKey)) return texKey;
    const w = 564;
    const h = 206;
    const canvasTex = this.textures.createCanvas(texKey, w, h);
    if (!canvasTex) return null;
    const ctx = canvasTex.getContext();
    const src = this.textures.get(bgKey).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement;
    const sw = 'naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width || 1280;
    const sh = 'naturalHeight' in src && src.naturalHeight ? src.naturalHeight : src.height || 720;
    const scale = Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
    // Left-to-right readability scrim so Mengzhou peaks shine on the right while text stays razor sharp
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(6, 12, 26, 0.90)');
    grad.addColorStop(0.58, 'rgba(7, 15, 32, 0.72)');
    grad.addColorStop(1, 'rgba(7, 15, 32, 0.36)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    canvasTex.refresh();
    return texKey;
  }

  private buildTopBar(): void {
    const topGfx = this.add.graphics();
    // Frameless translucent cosmic header bar (matching hub_roster_fusion_v3)
    topGfx.fillStyle(0x060b18, 0.56);
    topGfx.fillRect(-640, -356, 1280, 62);
    topGfx.lineStyle(1.2, 0xe2f1ff, 0.24);
    topGfx.lineBetween(-620, -294, 620, -294);

    // Top-left Celestial 8-Point Compass Emblem (matching hub_roster_fusion_v3)
    const cx = -592;
    const cy = -324;
    topGfx.lineStyle(1.3, FUSION_COLORS.gold, 0.72);
    topGfx.strokeCircle(cx, cy, 17);
    topGfx.lineStyle(1, 0xe2f1ff, 0.42);
    topGfx.strokeCircle(cx, cy, 12.5);
    topGfx.fillStyle(0xfef3c7, 0.94);
    const starPts: Phaser.Geom.Point[] = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const r = i % 2 === 0 ? 18 : 6.2;
      starPts.push(new Phaser.Geom.Point(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r));
    }
    topGfx.fillPoints(starPts, true);
    topGfx.fillStyle(0x5eead4, 0.95);
    topGfx.fillCircle(cx, cy, 2.8);
    this.uiRoot.add(topGfx);

    // Frameless crystal icon + currency readout
    if (this.textures.exists('ui_loot_crystal')) {
      const gemIcon = this.add.image(-538, -324, 'ui_loot_crystal').setScale(0.24);
      this.uiRoot.add(gemIcon);
    } else {
      const gemTxt = this.add
        .text(-538, -324, '✦', {
          fontFamily: FONT_MONO,
          fontSize: '16px',
          color: FUSION_COLORS.textGold,
        })
        .setOrigin(0.5);
      this.uiRoot.add(gemTxt);
    }

    this.currencyText = this.add
      .text(-516, -324, gameState.currency.toLocaleString(), {
        fontFamily: FONT_MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#060c1a',
        strokeThickness: 2.5,
      })
      .setOrigin(0, 0.5);
    this.uiRoot.add(this.currencyText);

    const tabSpecs: Array<{ id: HubTab; label: string; x: number; w: number }> = [
      { id: 'stages', label: '出擊選關', x: -240, w: 144 },
      { id: 'roster', label: '雙人編隊', x: -80, w: 144 },
      { id: 'prep', label: '據點整備', x: 80, w: 144 },
      { id: 'manual', label: '戰鬥手冊', x: 240, w: 144 },
    ];

    this.tabIndicatorGfx = this.add.graphics();
    this.uiRoot.add(this.tabIndicatorGfx);
    const glowTex = this.ensureTabGlowTexture();
    const activeGlowImg = this.add.image(-80, -320, glowTex).setAlpha(0.95);
    this.uiRoot.add(activeGlowImg);
    this.data.set('activeTabGlow', activeGlowImg);

    this.tabItems = tabSpecs.map((spec) => {
      const text = this.add
        .text(spec.x, -324, spec.label, {
          fontFamily: FONT_TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#cbd5e1',
          stroke: '#060c1a',
          strokeThickness: 2,
        })
        .setOrigin(0.5);

      const zone = this.add
        .zone(spec.x, -324, spec.w, 50)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.activeTab === spec.id) return;
        uiSound.unlock();
        uiSound.playUiTap();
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

    // Top-right 3 sleek white minimalist icon buttons (Manual/Gear, Prep/Star, Return to Title)
    const iconBtns: Array<{ x: number; kind: 'gear' | 'mail' | 'return'; onClick: () => void }> = [
      {
        x: 468,
        kind: 'gear',
        onClick: () => {
          uiSound.unlock();
          uiSound.playUiTap();
          this.manualModal.open('basics');
        },
      },
      {
        x: 528,
        kind: 'mail',
        onClick: () => {
          uiSound.unlock();
          uiSound.playUiTap();
          this.activeTab = 'prep';
          this.refreshTabs();
          this.renderBody();
        },
      },
      {
        x: 588,
        kind: 'return',
        onClick: () => {
          uiSound.unlock();
          uiSound.playUiTap();
          this.scene.start('TitleScene');
        },
      },
    ];
    for (const ib of iconBtns) {
      const ig = this.add.graphics();
      const drawIcon = (alpha: number) => {
        ig.clear();
        ig.lineStyle(2.1, 0xf1f5f9, alpha);
        if (ib.kind === 'gear') {
          ig.strokeCircle(ib.x, -324, 7.5);
          ig.strokeCircle(ib.x, -324, 3);
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            ig.lineBetween(
              ib.x + Math.cos(a) * 8.5,
              -324 + Math.sin(a) * 8.5,
              ib.x + Math.cos(a) * 11.5,
              -324 + Math.sin(a) * 11.5
            );
          }
        } else if (ib.kind === 'mail') {
          ig.strokeRoundedRect(ib.x - 11, -332, 22, 16, 2.5);
          ig.lineBetween(ib.x - 10, -331, ib.x, -323);
          ig.lineBetween(ib.x + 10, -331, ib.x, -323);
        } else {
          // Curved return arrow
          ig.lineBetween(ib.x - 10, -327, ib.x + 6, -327);
          ig.lineBetween(ib.x - 10, -327, ib.x - 4, -333);
          ig.lineBetween(ib.x - 10, -327, ib.x - 4, -321);
          ig.beginPath();
          ig.arc(ib.x + 6, -321, 6, -Math.PI / 2, Math.PI / 2, false);
          ig.strokePath();
          ig.lineBetween(ib.x - 4, -315, ib.x + 6, -315);
        }
      };
      drawIcon(0.84);
      const iz = this.add
        .zone(ib.x, -324, 44, 44)
        .setInteractive({ useHandCursor: true });
      iz.on('pointerover', () => drawIcon(1));
      iz.on('pointerout', () => drawIcon(0.84));
      iz.on('pointerdown', ib.onClick);
      this.uiRoot.add([ig, iz]);
    }

    this.refreshTabs();
  }

  private refreshTabs(): void {
    this.tabIndicatorGfx.clear();
    const glowImg = this.data.get('activeTabGlow') as Phaser.GameObjects.Image | undefined;
    for (const item of this.tabItems) {
      const isActive = item.id === this.activeTab;
      item.text.setColor(isActive ? '#ffffff' : '#94a3b8');
      if (isActive) {
        if (glowImg) {
          glowImg.setPosition(item.x, -320).setVisible(true);
        }
        this.tabIndicatorGfx.fillStyle(0xe2f6ff, 0.96);
        this.tabIndicatorGfx.fillRect(item.x - 56, -296, 112, 2.5);
        this.tabIndicatorGfx.lineStyle(4, 0x5eead4, 0.28);
        this.tabIndicatorGfx.lineBetween(item.x - 62, -295, item.x + 62, -295);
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
    const hasDedicatedCard = Boolean(entry.cardKey && this.textures.exists(entry.cardKey));
    const hasPortrait = Boolean(entry.portraitKey && this.textures.exists(entry.portraitKey));
    if (!hasDedicatedCard && !hasPortrait) return null;
    const texKey = `hub_card_art_v3_${entry.id}`;
    if (this.textures.exists(texKey)) return texKey;

    // 3x Super-Sampled Vertical Gacha Card Canvas (336x564 rendered into 112x188 logical slot)
    const w = 336;
    const h = 564;
    const canvasTex = this.textures.createCanvas(texKey, w, h);
    if (!canvasTex) return null;
    const ctx = canvasTex.getContext();

    const r = (entry.themeColor >> 16) & 0xff;
    const g = (entry.themeColor >> 8) & 0xff;
    const b = entry.themeColor & 0xff;

    // 1) Deep astral vertical gradient + elemental upper-center bloom
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(
      0,
      `rgba(${Math.round(r * 0.42 + 18)}, ${Math.round(g * 0.42 + 24)}, ${Math.round(b * 0.42 + 44)}, 1)`
    );
    bgGrad.addColorStop(0.55, 'rgba(14, 24, 46, 1)');
    bgGrad.addColorStop(1, 'rgba(5, 9, 20, 1)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const radGlow = ctx.createRadialGradient(w * 0.5, h * 0.34, 18, w * 0.5, h * 0.34, w * 0.72);
    radGlow.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.42)`);
    radGlow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = radGlow;
    ctx.fillRect(0, 0, w, h);

    // 2) Crisp diagonal foil accents & celestial astrolabe ring behind portrait
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.32)`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.36, w * 0.39, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(254, 243, 199, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.14);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.28);
    ctx.lineTo(0, h * 0.42);
    ctx.closePath();
    ctx.fill();

    // 3) Prefer full 2:3 vertical Gacha card illustration (`card_<id>`), fallback to face-centered portrait
    const sourceTexKey = hasDedicatedCard ? entry.cardKey! : entry.portraitKey!;
    const src = this.textures.get(sourceTexKey).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement;
    const sw = 'naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width || 512;
    const sh = 'naturalHeight' in src && src.naturalHeight ? src.naturalHeight : src.height || 512;

    ctx.save();
    if (!entry.playable && !entry.previewOnly) {
      ctx.globalAlpha = 0.78;
    } else if (!entry.playable) {
      ctx.globalAlpha = 0.9;
    }
    if (hasDedicatedCard) {
      const cover = Math.max(w / sw, h / sh);
      const dw = Math.round(sw * cover);
      const dh = Math.round(sh * cover);
      ctx.drawImage(src, 0, 0, sw, sh, Math.round((w - dw) * 0.5), Math.round((h - dh) * 0.35), dw, dh);
    } else {
      const drawSize = Math.round(w * 1.18);
      const dx = Math.round((w - drawSize) * 0.5);
      const dy = Math.round(h * 0.03);
      ctx.drawImage(src, 0, 0, sw, sh, dx, dy, drawSize, drawSize);
    }
    ctx.restore();

    // 4) Smooth lower nameplate glass gradient + subtle elemental divider rule above character name
    const scrim = ctx.createLinearGradient(0, h * 0.54, 0, h);
    scrim.addColorStop(0, 'rgba(6, 10, 22, 0)');
    scrim.addColorStop(0.46, 'rgba(6, 11, 24, 0.82)');
    scrim.addColorStop(1, 'rgba(4, 8, 18, 0.98)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.54, w, h * 0.46);

    const lineGrad = ctx.createLinearGradient(28, 0, w - 28, 0);
    lineGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
    lineGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.85)`);
    lineGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(28, h * 0.79);
    ctx.lineTo(w - 28, h * 0.79);
    ctx.stroke();

    // Subtle role/element sub-caption baked crisply under divider
    ctx.font = 'bold 24px "Noto Sans TC", sans-serif';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.86)';
    ctx.textAlign = 'center';
    ctx.fillText(entry.element, w / 2, h * 0.755);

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
        .image(-376, 174, 'ui_dual_pedestal')
        .setDisplaySize(496, 196)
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
      drawSharedDualPedestal(stageGfx, -376, 168, 222, leadEntry.themeColor, subEntry.themeColor);
      this.bodyLayer.add(stageGfx);
    }

    const showcaseDefs = [
      { entry: leadEntry, x: -474, isLead: true },
      { entry: subEntry, x: -278, isLead: false },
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
        const baseS = def.isLead ? 0.78 : 0.76;
        const standImg = this.add
          .image(def.x, 22, def.entry.standKey)
          .setScale(baseS);
        if (!def.isLead) standImg.setFlipX(true);
        this.tweens.add({
          targets: standImg,
          scaleY: baseS * 1.018,
          y: 19,
          duration: def.isLead ? 1650 : 1820,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        this.bodyLayer.add(standImg);
      }
    }

    // Winged 1P / 2P role plaques flanking circular swap medallion (spaced cleanly away from right summary bar)
    const badges = [
      { cx: -492, title: `1P 主手 · ${leadEntry.name}`, tint: 0xffffff, color: leadEntry.themeColor },
      { cx: -260, title: `2P 副手 · ${subEntry.name}`, tint: 0xffa8ba, color: subEntry.themeColor },
    ];
    for (const b of badges) {
      if (this.textures.exists('ui_frame_plaque')) {
        const plaqueImg = this.add
          .image(b.cx, 218, 'ui_frame_plaque')
          .setDisplaySize(186, 46)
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
          .image(-376, 218, 'ui_frame_skill_btn')
          .setDisplaySize(48, 48)
          .setInteractive({ useHandCursor: true })
      : this.add
          .circle(-376, 218, 21, 0x102033, 0.96)
          .setStrokeStyle(2.2, FUSION_COLORS.cyan, 0.95)
          .setInteractive({ useHandCursor: true });
    const swapLabel = this.add
      .text(-376, 218, '⇄', {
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
      uiSound.unlock();
      uiSound.playUiTap();
      gameState.swapPartyOrder();
      this.inspectedCharId = gameState.party[0];
      this.renderBody();
    });
    this.bodyLayer.add([swapBg, swapLabel]);

    // Winged duo synergy banner
    const synergyBg = this.add.graphics();
    drawChamferedRect(
      synergyBg,
      -376,
      274,
      456,
      42,
      11,
      0x0b1325,
      0.92,
      FUSION_COLORS.gold,
      0.76,
      1.5
    );
    synergyBg.lineStyle(1.4, FUSION_COLORS.cyan, 0.55);
    synergyBg.lineBetween(-618, 274, -604, 274);
    synergyBg.lineBetween(-148, 274, -134, 274);
    const synergyTxt = this.add
      .text(-376, 274, `雙陣營連攜｜${getDuoSynergyText(leadId, subId)}`, {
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
    const panelX = 248;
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
          uiSound.unlock();
          uiSound.playUiTap();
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
    // RIGHT BOTTOM: Wrapped Summary Plaque (zero overflow onto 2P plaque!) + Medallions + Gilded CTA Row
    // ------------------------------------------------------------------
    const inspected = getRosterEntry(this.inspectedCharId);
    const infoBarGfx = this.add.graphics();
    drawChamferedRect(
      infoBarGfx,
      panelX,
      210,
      684,
      44,
      9,
      0x091224,
      0.94,
      inspected.themeColor,
      0.82,
      1.5
    );
    const infoLine = this.add
      .text(
        panelX,
        210,
        `${inspected.name} · ${inspected.element}｜${inspected.roleTag} — ${inspected.summary}`,
        {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#e2e8f0',
          wordWrap: { width: 656, useAdvancedWrap: true },
          align: 'center',
          lineSpacing: 2,
          maxLines: 2,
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
      ring.on('pointerdown', () => {
        uiSound.unlock();
        uiSound.playUiTap();
        this.manualModal.open('party');
      });
      this.bodyLayer.add([ring, inner, lbl]);
    }

    const launchBtn = createFusionButton(this, panelX + 86, 268, 218, 54, '✦ 出擊戰鬥', {
      variant: 'gilded_gold',
      fillColor: 0x261a0b,
      fillAlpha: 0.96,
      strokeColor: 0xfacc15,
      textColor: '#fef3c7',
      titleFont: FONT_TITLE,
      fontSize: '21px',
      onClick: () => {
        this.launchBattle(gameState.selectedStageId);
      },
    });

    const manualBtn = createFusionButton(this, panelX + 274, 268, 136, 54, '操作說明', {
      variant: 'steel_cyan',
      fillColor: 0x0d1b2e,
      fillAlpha: 0.94,
      strokeColor: 0x5eead4,
      textColor: '#e2f8ff',
      titleFont: FONT_TITLE,
      fontSize: '17px',
      onClick: () => {
        uiSound.unlock();
        uiSound.playUiTap();
        this.manualModal.open('party');
      },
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

      // Embed real scenic banner for Stage 1 (Mengzhou), frosted translucent glass for upcoming stages
      const bannerKey =
        stage.id === 'stage1_mengzhou'
          ? this.ensureStageBannerTexture(stage.id, 'stage1_sky_peaks')
          : null;
      if (bannerKey) {
        const bannerImg = this.add.image(pos.x, pos.y, bannerKey).setDisplaySize(564, 206);
        this.bodyLayer.add(bannerImg);
      }

      const g = this.add.graphics();
      drawOrnateFusionPanel(g, pos.x, pos.y, 572, 214, {
        cut: 16,
        fillColor: stage.playable ? FUSION_COLORS.panelAlt : 0x080f1e,
        fillAlpha: bannerKey ? 0.14 : 0.78,
        borderColor: stage.playable ? FUSION_COLORS.goldBright : 0x334155,
        borderAlpha: stage.playable ? 0.94 : 0.58,
        innerColor: stage.playable ? stage.accentColor : 0x1e293b,
        lineWidth: stage.playable ? 2.2 : 1.5,
      });
      this.bodyLayer.add(g);

      const title = this.add
        .text(pos.x - 256, pos.y - 72, stage.title, {
          fontFamily: FONT_TITLE,
          fontSize: '19px',
          fontStyle: 'bold',
          color: stage.playable ? '#fef3c7' : '#94a3b8',
          stroke: '#050a16',
          strokeThickness: 3,
        })
        .setOrigin(0, 0.5);

      const theme = this.add
        .text(pos.x - 256, pos.y - 42, `${stage.factionTheme}  ·  壓軸 Boss：${stage.bossName}`, {
          fontFamily: FONT_UI,
          fontSize: '14px',
          fontStyle: 'bold',
          color: stage.playable ? '#99f6e4' : '#64748b',
          stroke: '#050a16',
          strokeThickness: 2,
        })
        .setOrigin(0, 0.5);

      const summary = this.add
        .text(pos.x - 256, pos.y - 18, stage.summary, {
          fontFamily: FONT_UI,
          fontSize: '14px',
          color: stage.playable ? '#e2e8f0' : '#94a3b8',
          wordWrap: { width: stage.playable ? 350 : 508, useAdvancedWrap: true },
          lineSpacing: 4,
          stroke: '#050a16',
          strokeThickness: stage.playable ? 2 : 0,
        })
        .setOrigin(0, 0);

      const rankPill = this.add
        .text(
          pos.x - 256,
          pos.y + 68,
          bestRank
            ? `★ 最佳評價：${bestRank}`
            : stage.playable
              ? `出戰編隊：${getRosterEntry(gameState.party[0]).name} ⇄ ${getRosterEntry(gameState.party[1]).name}`
              : '🔒 鎖定中 · 後續章節開放',
          {
            fontFamily: bestRank ? FONT_DISPLAY : FONT_UI,
            fontSize: '14px',
            fontStyle: 'bold',
            color: bestRank ? '#fde68a' : stage.playable ? '#e2f1ff' : '#94a3b8',
            backgroundColor: 'rgba(8, 16, 32, 0.76)',
            padding: { x: 10, y: 4 },
          }
        )
        .setOrigin(0, 0.5);

      this.bodyLayer.add([title, theme, summary, rankPill]);

      if (stage.playable) {
        const goBtn = createFusionButton(this, pos.x + 178, pos.y + 60, 168, 48, '前往挑戰', {
          variant: 'radiant_gold',
          titleFont: FONT_TITLE,
          fontSize: '17px',
          onClick: () => {
            this.launchBattle(stage.id);
          },
        });
        this.bodyLayer.add(goBtn.container);
      }
    }
  }

  private renderPrepTab(): void {
    const headerPill = this.add.graphics();
    drawChamferedRect(
      headerPill,
      0,
      -238,
      620,
      36,
      10,
      0x071022,
      0.88,
      FUSION_COLORS.gold,
      0.72,
      1.5
    );
    const header = this.add
      .text(0, -238, '✦ 雙界共鳴整備 · 專屬武裝與雙詞條戰術印記配置 ✦', {
        fontFamily: FONT_TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        stroke: '#050a16',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.bodyLayer.add([headerPill, header]);

    const cards = [
      { id: gameState.party[0], tag: '1P 主手', cx: -292 },
      { id: gameState.party[1], tag: '2P 副手', cx: 292 },
    ];

    for (const c of cards) {
      const entry = getRosterEntry(c.id);
      const g = this.add.graphics();
      drawOrnateFusionPanel(g, c.cx, 34, 548, 464, {
        cut: 16,
        fillColor: FUSION_COLORS.panelFill,
        fillAlpha: 0.78,
        borderColor: entry.themeColor,
        innerColor: FUSION_COLORS.gold,
        lineWidth: 2,
      });
      this.bodyLayer.add(g);

      // Circular hero portrait + painted avatar ring
      const avX = c.cx - 216;
      const avY = -148;
      const circleTex = entry.portraitKey
        ? this.ensureCircularPortraitTexture(entry.portraitKey, 64)
        : null;
      if (circleTex) {
        this.bodyLayer.add(this.add.image(avX, avY, circleTex).setDisplaySize(60, 60));
      }
      if (this.textures.exists('ui_frame_avatar_ring')) {
        this.bodyLayer.add(
          this.add.image(avX, avY, 'ui_frame_avatar_ring').setDisplaySize(76, 76)
        );
      }

      const title = this.add
        .text(c.cx - 166, -160, `${c.tag} · ${entry.name}`, {
          fontFamily: FONT_TITLE,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#f8fafc',
          stroke: '#050a16',
          strokeThickness: 2.5,
        })
        .setOrigin(0, 0.5);
      const subTitle = this.add
        .text(c.cx - 166, -134, `${entry.element} · ${entry.weapon}｜${entry.roleTag}`, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: entry.faction === 'HSR' ? '#fda4af' : '#99f6e4',
        })
        .setOrigin(0, 0.5);
      this.bodyLayer.add([title, subTitle]);

      const heroRelic = Object.values(EXCLUSIVE_RELICS).find((r) => r.ownerId === c.id);
      const relicUnlocked = heroRelic ? gameState.hasRelic(heroRelic.id) : false;
      const slots = [
        {
          slot: relicUnlocked && heroRelic ? `✦ 已裝備｜${heroRelic.name}` : '專屬遺物 / 光錐槽（探索夢州魔窟／暗室解鎖）',
          val:
            relicUnlocked && heroRelic
              ? heroRelic.effectSummary
              : heroRelic
                ? `未解鎖：${heroRelic.name}（通關夢州百傀魔窟／隱藏房獲取）`
                : '預設基礎規格',
          iconKey: 'ui_loot_orb',
          y: -58,
        },
        {
          slot: '戰術印記 I',
          val: '攻速 +10%  ·  破韌效率 +12%（可無損替換）',
          iconKey: 'ui_loot_crystal',
          y: 48,
        },
        {
          slot: '戰術印記 II',
          val: '協奏能量回復 +15%  ·  極限閃避窗口強化',
          iconKey: 'ui_loot_vial',
          y: 154,
        },
      ];
      for (const s of slots) {
        const sg = this.add.graphics();
        drawChamferedRect(
          sg,
          c.cx,
          s.y,
          496,
          86,
          10,
          0x0a162b,
          0.78,
          entry.themeColor,
          0.42,
          1.3
        );
        this.bodyLayer.add(sg);

        const iconX = c.cx - 208;
        if (this.textures.exists('ui_frame_skill_btn')) {
          this.bodyLayer.add(
            this.add.image(iconX, s.y, 'ui_frame_skill_btn').setDisplaySize(56, 56)
          );
        }
        if (this.textures.exists(s.iconKey)) {
          this.bodyLayer.add(this.add.image(iconX, s.y, s.iconKey).setDisplaySize(34, 34));
        }

        const sLabel = this.add
          .text(c.cx - 166, s.y - 16, s.slot, {
            fontFamily: FONT_UI,
            fontSize: '15px',
            fontStyle: 'bold',
            color: FUSION_COLORS.textGold,
          })
          .setOrigin(0, 0.5);
        const sVal = this.add
          .text(c.cx - 166, s.y + 12, s.val, {
            fontFamily: FONT_UI,
            fontSize: '12.5px',
            color: '#cbd5e1',
            wordWrap: { width: 392, useAdvancedWrap: true },
            maxLines: 2,
          })
          .setOrigin(0, 0.5);
        this.bodyLayer.add([sLabel, sVal]);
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
      const btn = createFusionButton(this, st.x, -234, 268, 44, st.label, {
        variant: active ? 'steel_cyan' : 'default',
        fillColor: active ? undefined : 0x0b1528,
        fillAlpha: active ? undefined : 0.72,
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
          0x081326,
          0.74,
          item.accentColor,
          0.62,
          1.5
        );
        // Left luminous accent bar
        g.fillStyle(item.accentColor, 0.92);
        g.fillRect(-532, y - 34, 4, 68);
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
      .text(0, -172, `✦ 雙陣營連攜｜${getDuoSynergyText(leadId, subId)}`, {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: FUSION_COLORS.textGold,
        backgroundColor: 'rgba(12, 24, 46, 0.82)',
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
        fillColor: 0x081326,
        fillAlpha: 0.78,
        borderColor: entry.themeColor,
        innerColor: FUSION_COLORS.gold,
      });
      this.bodyLayer.add(g);

      const avX = c.cx - 218;
      const avY = -104;
      const circleTex = entry.portraitKey
        ? this.ensureCircularPortraitTexture(entry.portraitKey, 56)
        : null;
      if (circleTex) {
        this.bodyLayer.add(this.add.image(avX, avY, circleTex).setDisplaySize(50, 50));
      }
      if (this.textures.exists('ui_frame_avatar_ring')) {
        this.bodyLayer.add(
          this.add.image(avX, avY, 'ui_frame_avatar_ring').setDisplaySize(64, 64)
        );
      }

      const head = this.add
        .text(c.cx - 174, -104, `${c.tag}・${entry.name}（${entry.roleTag}）`, {
          fontFamily: FONT_TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: `#${entry.themeColor.toString(16).padStart(6, '0')}`,
          stroke: '#050a16',
          strokeThickness: 2,
        })
        .setOrigin(0, 0.5);
      const lines = entry.mechanicsGuide.map((m) => `• ${m}`).join('\n\n');
      const body = this.add
        .text(c.cx - 240, -60, lines, {
          fontFamily: FONT_UI,
          fontSize: '15px',
          color: '#e2e8f0',
          wordWrap: { width: 484, useAdvancedWrap: true },
          lineSpacing: 6,
        })
        .setOrigin(0, 0);
      this.bodyLayer.add([head, body]);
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
