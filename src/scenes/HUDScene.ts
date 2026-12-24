import Phaser from 'phaser';
import { ActionName } from '../input/InputManager';
import { CutinPayload, HudSnapshot, hexToNumber } from '../characters/types';
import { MobileTestDrawer } from './MobileTestDrawer';
import { CombatManualModal } from '../ui/CombatManualModal';
import { FONT_DISPLAY, FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';
import { FUSION_COLORS, drawChamferedRect } from '../ui/FusionUI';
import { SkillIconId, ensureSkillIconTexture } from '../ui/SkillIcons';
import { RENDER_SCALE, getLogicalHudSize } from '../core/DisplayScale';
import { CharacterId } from '../characters/types';
import { DialogueLine } from '../data/storyDialogues';
import { StoryDialogueSystem } from '../ui/StoryDialogueSystem';
import { MuramasaMiniMap } from '../ui/MuramasaMiniMap';

interface StageIntroPayload {
  title: string;
  subtitle: string;
  accentColor?: number;
}

interface WaveCardPayload {
  waveIndex: number;
  totalWaves: number;
  title: string;
  subtitle: string;
}

interface WaveClearPayload {
  waveIndex: number;
  isBossWave: boolean;
}

interface ActionButtonRef {
  action: ActionName;
  offsetX: number;
  offsetY: number;
  baseColor: number;
  radius: number;
  outerRing: Phaser.GameObjects.Arc;
  circle: Phaser.GameObjects.Arc;
  frameImg?: Phaser.GameObjects.Image;
  glowCircle: Phaser.GameObjects.Arc;
  iconImg: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  subLabel: Phaser.GameObjects.Text;
  lastIconId: string;
  pointerId: number | null;
}

export class HUDScene extends Phaser.Scene {
  private topLeftPanelGfx!: Phaser.GameObjects.Graphics;
  private topLeftBarsGfx!: Phaser.GameObjects.Graphics;
  private displayedDamageHpRatio = 1;
  private lastStatusBarCharId = '';
  private barLeftAnchor = 106;
  private barTopAnchor = 18;
  private hudChromeGfx!: Phaser.GameObjects.Graphics;
  private avatarRingOuter!: Phaser.GameObjects.Arc;
  private avatarRingInner!: Phaser.GameObjects.Arc;
  private avatarFrameImg: Phaser.GameObjects.Image | null = null;
  private avatarBg!: Phaser.GameObjects.Arc;
  private avatarImg!: Phaser.GameObjects.Image;
  private avatarMaskGfx!: Phaser.GameObjects.Graphics;
  private avatarMask!: Phaser.Display.Masks.GeometryMask;
  private lastActivePortraitKey = '';
  /** Inputs of the last custom gauge Graphics rebuild (skip redundant per-frame redraws). */
  private lastGaugeKey = '';

  private hpBg!: Phaser.GameObjects.Rectangle;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;

  private energyBg!: Phaser.GameObjects.Rectangle;
  private energyFill!: Phaser.GameObjects.Rectangle;
  private energyText!: Phaser.GameObjects.Text;

  // Data-driven dual gauges + optional special gauge
  private qinBg!: Phaser.GameObjects.Rectangle;
  private qinFill!: Phaser.GameObjects.Rectangle;
  private qinText!: Phaser.GameObjects.Text;

  private soulBg!: Phaser.GameObjects.Rectangle;
  private soulFill!: Phaser.GameObjects.Rectangle;
  private soulText!: Phaser.GameObjects.Text;

  private intentBg!: Phaser.GameObjects.Rectangle;
  private intentFill!: Phaser.GameObjects.Rectangle;
  private intentText!: Phaser.GameObjects.Text;
  private tianQingBadge!: Phaser.GameObjects.Text;
  private outroBadge!: Phaser.GameObjects.Text;
  private activeBuffBadge!: Phaser.GameObjects.Text;

  // Right-edge thumb Tag-Switch card + standby circular portrait + micro HP bar
  private switchBtnBg!: Phaser.GameObjects.Zone;
  private switchAvatarBg!: Phaser.GameObjects.Arc;
  private switchAvatarRing!: Phaser.GameObjects.Arc;
  private switchAvatarFrameImg: Phaser.GameObjects.Image | null = null;
  private switchAvatarImg!: Phaser.GameObjects.Image;
  private switchAvatarMaskGfx!: Phaser.GameObjects.Graphics;
  private switchAvatarMask!: Phaser.Display.Masks.GeometryMask;
  private lastStandbyPortraitKey = '';
  private switchBtnLabel!: Phaser.GameObjects.Text;
  private switchBtnSub!: Phaser.GameObjects.Text;
  private switchHpBg!: Phaser.GameObjects.Rectangle;
  private switchHpFill!: Phaser.GameObjects.Rectangle;
  private lastSwitchThemeColor = 0xfb7185;
  private lastSwitchReady = true;

  private comboText!: Phaser.GameObjects.Text;
  private controlsHint!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;
  private liveBorder!: Phaser.GameObjects.Rectangle;
  private livePill!: Phaser.GameObjects.Text;
  private lastLiveLabel = '● LIVE';
  private lastLiveBg = '#111827';
  private lastLiveBorderColor = 0xffffff;
  private pkBg!: Phaser.GameObjects.Rectangle;
  private pkLeftFill!: Phaser.GameObjects.Rectangle;
  private pkRightFill!: Phaser.GameObjects.Rectangle;
  private pkLeftText!: Phaser.GameObjects.Text;
  private pkRightText!: Phaser.GameObjects.Text;

  // Top-right mobile compact wave pill + subtle test toggle + pause/manual button
  private wavePillBg!: Phaser.GameObjects.Zone;
  private wavePillTitle!: Phaser.GameObjects.Text;
  private wavePillSub!: Phaser.GameObjects.Text;
  private testBtnBg!: Phaser.GameObjects.Zone;
  private testBtnLabel!: Phaser.GameObjects.Text;
  private pauseBtnBg!: Phaser.GameObjects.Zone;
  private pauseBtnLabel!: Phaser.GameObjects.Text;
  private testDrawer!: MobileTestDrawer;
  private manualModal!: CombatManualModal;
  private storyUi!: StoryDialogueSystem;
  private miniMap!: MuramasaMiniMap;
  private lastTestHasCheat = false;

  // Top-center tactical Boss HP & Toughness bar (visible only on Boss waves)
  private bossBarContainer!: Phaser.GameObjects.Container;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossPhaseBadge!: Phaser.GameObjects.Text;
  private bossHpText!: Phaser.GameObjects.Text;
  private bossHpFill!: Phaser.GameObjects.Rectangle;
  private bossToughFill!: Phaser.GameObjects.Rectangle;
  private readonly bossBarInnerW = 360;

  private joyBase!: Phaser.GameObjects.Arc;
  private joyInnerRing!: Phaser.GameObjects.Arc;
  private joyThumb!: Phaser.GameObjects.Arc;
  private leftZone!: Phaser.GameObjects.Zone;
  private joyPointerId: number | null = null;
  private joyDefaultX = 160;
  private joyDefaultY = 575;
  private joyOriginX = 160;
  private joyOriginY = 575;
  private readonly joyRadius = 72;

  private buttons: ActionButtonRef[] = [];
  private lastCombo = 0;
  private activeCutinCleanup: (() => void) | null = null;
  private activeCeremonyCleanup: (() => void) | null = null;
  private counterArcGfx!: Phaser.GameObjects.Graphics;
  private dashArcGfx!: Phaser.GameObjects.Graphics;
  private chargeArcGfx!: Phaser.GameObjects.Graphics;
  private avatarSecretTapCount = 0;
  private avatarSecretTapResetAt = 0;
  private customGaugeGfx!: Phaser.GameObjects.Graphics;
  private resAnchorX = 96;
  private resAnchorY = 98;
  private cachedW = 1280;
  private cachedH = 720;

  constructor() {
    super('HUDScene');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
    this.input.addPointer(3);
    this.displayedDamageHpRatio = 1;
    this.lastStatusBarCharId = '';
    this.buttons = [];
    this.lastCombo = 0;
    this.lastActivePortraitKey = '';
    this.lastGaugeKey = '';
    this.lastStandbyPortraitKey = '';
    this.joyPointerId = null;

    this.topLeftPanelGfx = this.add.graphics().setDepth(-1);
    this.topLeftBarsGfx = this.add.graphics().setDepth(1.5);
    this.hudChromeGfx = this.add.graphics().setDepth(-1);
    this.customGaugeGfx = this.add.graphics().setDepth(2);
    this.counterArcGfx = this.add.graphics().setDepth(15);
    this.dashArcGfx = this.add.graphics().setDepth(15);
    this.chargeArcGfx = this.add.graphics().setDepth(16);

    // Top-Left Circular Portrait (68px diameter, matching stage1_battle_design_v2)
    this.avatarBg = this.add
      .circle(64, 54, 34, 0x0a1324, 0.88)
      .setInteractive({ useHandCursor: true });
    this.avatarBg.on('pointerdown', () => {
      if (this.manualModal.isOpen()) return;
      const nowMs = performance.now();
      if (nowMs > this.avatarSecretTapResetAt) {
        this.avatarSecretTapCount = 0;
      }
      this.avatarSecretTapCount += 1;
      this.avatarSecretTapResetAt = nowMs + 950;
      if (this.avatarSecretTapCount >= 3) {
        this.avatarSecretTapCount = 0;
        this.forceResetJoystick();
        this.testDrawer.toggle();
      }
    });
    const initMainMedallion =
      this.ensureCrispAvatarMedallion('portrait_qingxiao', 0x5eead4) ?? 'portrait_qingxiao';
    this.avatarImg = this.add.image(64, 54, initMainMedallion).setDisplaySize(70, 70);
    this.avatarMaskGfx = this.make.graphics({});
    this.avatarMask = this.avatarMaskGfx.createGeometryMask();
    this.avatarRingOuter = this.add.circle(64, 54, 36.5, 0x000000, 0).setStrokeStyle(2.0, 0xfef3c7, 0.88);
    this.avatarRingInner = this.add.circle(64, 54, 33.5, 0x000000, 0).setStrokeStyle(1.6, 0x5eead4, 0.92);
    this.avatarFrameImg = this.textures.exists('ui_frame_avatar_ring')
      ? this.add.image(64, 54, 'ui_frame_avatar_ring').setDisplaySize(88, 88)
      : null;
    if (this.avatarFrameImg) {
      this.avatarRingOuter.setVisible(false);
    }

    // Top-left sleek frameless HP & ULT Energy bars
    this.hpBg = this.add.rectangle(180, 42, 248, 12, 0x07101f, 0).setVisible(false);
    this.hpFill = this.add.rectangle(32, 42, 248, 10, 0x5eead4).setOrigin(0, 0.5).setVisible(false);
    this.hpText = this.add
      .text(36, 16, '清宵  1000 / 1000', {
        fontFamily: FONT_TITLE,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f8fdff',
        stroke: '#06101f',
        strokeThickness: 3,
      })
      .setShadow(0, 2, '#020617', 4, false, true);

    this.energyBg = this.add.rectangle(160, 62, 212, 7, 0x07101f, 0).setVisible(false);
    this.energyFill = this.add.rectangle(32, 62, 0, 5, 0xe8c77b).setOrigin(0, 0.5).setVisible(false);
    this.energyText = this.add
      .text(36, 70, '共鳴 45/100', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f3e4bc',
        stroke: '#06101f',
        strokeThickness: 2.5,
      })
      .setShadow(0, 1, '#020617', 3, false, true);

    // Dual resource bars (clean frameless tracks + readable 14px mobile labels)
    this.qinBg = this.add.rectangle(0, 0, 108, 8, 0x07101f, 0.74);
    this.qinFill = this.add.rectangle(0, 0, 0, 6, 0xf3e4bc).setOrigin(0, 0.5);
    this.qinText = this.add.text(0, 0, '', {
      fontFamily: FONT_UI,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#f3e4bc',
      stroke: '#06101f',
      strokeThickness: 2.5,
    });

    this.soulBg = this.add.rectangle(0, 0, 108, 8, 0x07101f, 0.74);
    this.soulFill = this.add.rectangle(0, 0, 0, 6, 0x5eead4).setOrigin(0, 0.5);
    this.soulText = this.add.text(0, 0, '', {
      fontFamily: FONT_UI,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#99f6e4',
      stroke: '#06101f',
      strokeThickness: 2.5,
    });

    // Special mode gauge
    this.intentBg = this.add
      .rectangle(0, 0, 224, 10, 0x07101f, 0.8)
      .setStrokeStyle(1.4, 0xf3e4bc, 0.85)
      .setVisible(false);
    this.intentFill = this.add.rectangle(0, 0, 0, 8, 0x38bdf8).setOrigin(0, 0.5).setVisible(false);
    this.intentText = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f3e4bc',
        stroke: '#06101f',
        strokeThickness: 2.5,
      })
      .setVisible(false);

    this.tianQingBadge = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#bae6fd',
        backgroundColor: 'rgba(9, 25, 48, 0.84)',
        padding: { x: 8, y: 3 },
      })
      .setVisible(false);

    this.outroBadge = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fde68a',
        backgroundColor: 'rgba(42, 18, 34, 0.84)',
        padding: { x: 8, y: 3 },
      })
      .setVisible(false);

    this.activeBuffBadge = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#a7f3d0',
        backgroundColor: 'rgba(10, 34, 34, 0.84)',
        padding: { x: 8, y: 3 },
      })
      .setVisible(false);

    // Right-Edge Sleek Glass Tag-Switch Pill + Standby Circular Portrait
    this.switchBtnBg = this.add.zone(0, 0, 192, 56).setInteractive({ useHandCursor: true });
    this.switchAvatarBg = this.add.circle(0, 0, 23, 0x070d1b, 0.92);
    const initSubMedallion =
      this.ensureCrispAvatarMedallion('portrait_huohua', 0xfb7185) ?? 'portrait_huohua';
    this.switchAvatarImg = this.add.image(0, 0, initSubMedallion).setDisplaySize(46, 46);
    this.switchAvatarMaskGfx = this.make.graphics({});
    this.switchAvatarMask = this.switchAvatarMaskGfx.createGeometryMask();
    this.switchAvatarRing = this.add.circle(0, 0, 23, 0x000000, 0).setStrokeStyle(1.8, 0xe2f1ff, 0.9);
    this.switchAvatarFrameImg = this.textures.exists('ui_frame_avatar_ring')
      ? this.add.image(0, 0, 'ui_frame_avatar_ring').setDisplaySize(60, 60)
      : null;
    if (this.switchAvatarFrameImg) {
      this.switchAvatarRing.setVisible(false);
    }

    this.switchBtnLabel = this.add
      .text(0, 0, '⇄ 切換', {
        fontFamily: FONT_TITLE,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#06101f',
        strokeThickness: 2.5,
      })
      .setOrigin(0.5);
    this.switchBtnSub = this.add
      .text(0, 0, 'HP 960', {
        fontFamily: FONT_MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        stroke: '#06101f',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    this.switchHpBg = this.add.rectangle(0, 0, 108, 5, 0x091324, 0.82);
    this.switchHpFill = this.add.rectangle(0, 0, 108, 5, 0xfb7185).setOrigin(0, 0.5);

    this.switchBtnBg.on('pointerdown', () => {
      if (this.testDrawer.isOpen() || this.manualModal.isOpen() || this.storyUi.isDialogueOpen() || this.miniMap.isModalOpen()) return;
      this.game.events.emit('hud:action', 'switch');
    });

    // Full-screen neon livestream overlay
    this.liveBorder = this.add
      .rectangle(640, 360, 1272, 712, 0x000000, 0)
      .setStrokeStyle(5, 0xffffff, 0.86)
      .setDepth(1)
      .setVisible(false);
    this.livePill = this.add
      .text(640, 18, '● LIVE', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#111827',
        padding: { x: 14, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setDepth(5)
      .setVisible(false);
    this.tweens.add({
      targets: this.livePill,
      alpha: { from: 1, to: 0.68 },
      duration: 550,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.pkBg = this.add
      .rectangle(640, 56, 364, 26, 0x111827, 0.88)
      .setStrokeStyle(1.6, 0xfb7185, 0.9)
      .setDepth(5)
      .setVisible(false);
    this.pkLeftFill = this.add
      .rectangle(460, 56, 210, 20, 0xfb7185, 0.92)
      .setOrigin(0, 0.5)
      .setDepth(6)
      .setVisible(false);
    this.pkRightFill = this.add
      .rectangle(820, 56, 150, 20, 0x475569, 0.82)
      .setOrigin(1, 0.5)
      .setDepth(6)
      .setVisible(false);
    this.pkLeftText = this.add
      .text(468, 56, '🔥 火星花 1200', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#881337',
        strokeThickness: 2.5,
      })
      .setOrigin(0, 0.5)
      .setDepth(7)
      .setVisible(false);
    this.pkRightText = this.add
      .text(812, 56, '0 人氣 / 涼了', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#e2e8f0',
      })
      .setOrigin(1, 0.5)
      .setDepth(7)
      .setVisible(false);

    this.bannerText = this.add
      .text(640, 110, '', {
        fontFamily: FONT_TITLE,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#f8fdff',
        stroke: '#071122',
        strokeThickness: 4,
      })
      .setShadow(0, 3, '#020617', 8, false, true)
      .setOrigin(0.5)
      .setDepth(20)
      .setAlpha(0);

    this.comboText = this.add
      .text(1080, 110, '', {
        fontFamily: FONT_DISPLAY,
        fontSize: '46px',
        fontStyle: 'bold italic',
        color: '#fde68a',
        stroke: '#1a1004',
        strokeThickness: 6,
      })
      .setShadow(0, 4, '#020617', 8, false, true)
      .setOrigin(1, 0);

    this.controlsHint = this.add
      .text(
        640,
        714,
        'A/D 移動 · Space 跳躍 · J 攻擊(長按重擊) · K 閃避 · U/I 戰技 · O 絕招 · Q 切人',
        {
          fontFamily: FONT_UI,
          fontSize: '13px',
          color: '#cbd5e1',
          backgroundColor: 'rgba(8,15,28,0.58)',
          padding: { x: 12, y: 4 },
        }
      )
      .setOrigin(0.5, 1);

    // Top-right Sleek Glass Wave Pill + Subtle Test Toggle + Rounded Pause Button
    this.wavePillBg = this.add.zone(0, 0, 224, 46).setInteractive({ useHandCursor: true });
    this.wavePillTitle = this.add
      .text(0, 0, 'Stage 1 · W1', {
        fontFamily: FONT_TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);
    this.wavePillSub = this.add
      .text(0, 0, '存活 4/4', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#99f6e4',
      })
      .setOrigin(0.5);
    this.wavePillBg.on('pointerdown', () => {
      if (this.manualModal.isOpen()) return;
      this.forceResetJoystick();
      this.testDrawer.toggle();
    });

    this.testBtnBg = this.add.zone(0, 0, 74, 46).setInteractive({ useHandCursor: true });
    this.testBtnLabel = this.add
      .text(0, 0, '測試', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);
    this.testBtnBg.setVisible(false);
    this.testBtnLabel.setVisible(false);
    this.testBtnBg.on('pointerdown', () => {
      if (this.manualModal.isOpen()) return;
      this.forceResetJoystick();
      this.testDrawer.toggle();
    });

    this.pauseBtnBg = this.add.zone(0, 0, 46, 46).setInteractive({ useHandCursor: true });
    this.pauseBtnLabel = this.add
      .text(0, 0, '⏸', {
        fontFamily: FONT_UI,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);
    this.pauseBtnBg.on('pointerdown', () => {
      this.forceResetJoystick();
      if (this.testDrawer.isOpen()) this.testDrawer.close();
      if (this.scene.isActive('BattleScene')) {
        this.scene.pause('BattleScene');
      }
      this.manualModal.open('party');
    });

    this.createFloatingJoystick();
    this.createActionButtons();
    this.createBossTacticalBar();
    this.testDrawer = new MobileTestDrawer(this);
    this.storyUi = new StoryDialogueSystem(this);
    this.miniMap = new MuramasaMiniMap(this);
    this.manualModal = new CombatManualModal(this, {
      mode: 'battle_pause',
      onClose: () => {
        if (this.scene.isPaused('BattleScene')) {
          this.scene.resume('BattleScene');
        }
      },
      onFinishBattle: () => {
        this.game.events.emit('hud:finishBattle');
      },
      onReturnHub: () => {
        this.game.events.emit('hud:returnHub');
      },
    });

    const initLogical = getLogicalHudSize(this);
    this.layoutHUD(initLogical.width, initLogical.height);

    const onResize = (gameSize: Phaser.Structs.Size) => {
      if (this.scene.isActive()) {
        this.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
        this.layoutHUD(gameSize.width / RENDER_SCALE, gameSize.height / RENDER_SCALE);
      }
    };
    const onHudUpdate = (snap: HudSnapshot) => {
      if (this.scene.isActive()) this.applySnapshot(snap);
    };
    const onHudBanner = (msg: string) => {
      if (this.scene.isActive()) this.showBanner(msg);
    };
    const onHudCutin = (payload: CutinPayload) => {
      if (this.scene.isActive()) this.showUltCutIn(payload);
    };
    const onHudStageIntro = (payload: StageIntroPayload) => {
      if (this.scene.isActive()) this.showStageIntro(payload);
    };
    const onHudWaveCard = (payload: WaveCardPayload) => {
      if (this.scene.isActive()) this.showWaveCard(payload);
    };
    const onHudWaveClear = (payload: WaveClearPayload) => {
      if (this.scene.isActive()) this.showWaveClear(payload);
    };
    const onHudDialogue = (payload: { lines: DialogueLine[]; onDone?: () => void }) => {
      if (!this.scene.isActive()) return;
      this.forceResetJoystick();
      this.storyUi.playDialogue(payload.lines, this.cachedW, this.cachedH, payload.onDone);
    };
    const onHudChatter = (payload: {
      speakerId: CharacterId;
      speakerName: string;
      themeColor: number;
      text: string;
    }) => {
      if (!this.scene.isActive()) return;
      const safe = this.getSafeInsets(this.cachedH);
      this.storyUi.showSideChatter(
        payload.speakerId,
        payload.speakerName,
        payload.themeColor,
        payload.text,
        safe.left,
        safe.top
      );
    };
    const onWindowBlur = () => this.forceResetJoystick();
    const onVisChange = () => {
      if (document.hidden) this.forceResetJoystick();
    };

    this.scale.on('resize', onResize);
    this.game.events.on('hud:update', onHudUpdate);
    this.game.events.on('hud:banner', onHudBanner);
    this.game.events.on('hud:cutin', onHudCutin);
    this.game.events.on('hud:stageIntro', onHudStageIntro);
    this.game.events.on('hud:waveCard', onHudWaveCard);
    this.game.events.on('hud:waveClear', onHudWaveClear);
    this.game.events.on('hud:dialogue', onHudDialogue);
    this.game.events.on('hud:chatter', onHudChatter);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisChange);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      try {
        this.scale.off('resize', onResize);
        this.game.events.off('hud:update', onHudUpdate);
        this.game.events.off('hud:banner', onHudBanner);
        this.game.events.off('hud:cutin', onHudCutin);
        this.game.events.off('hud:stageIntro', onHudStageIntro);
        this.game.events.off('hud:waveCard', onHudWaveCard);
        this.game.events.off('hud:waveClear', onHudWaveClear);
        this.game.events.off('hud:dialogue', onHudDialogue);
        this.game.events.off('hud:chatter', onHudChatter);
        this.storyUi?.destroy();
        this.miniMap?.destroy();
        window.removeEventListener('blur', onWindowBlur);
        document.removeEventListener('visibilitychange', onVisChange);
        this.clearActiveCeremony();
        this.activeCutinCleanup?.();
        this.activeCutinCleanup = null;
        this.manualModal.destroy();
        this.avatarImg?.clearMask(false);
        this.switchAvatarImg?.clearMask(false);
        this.avatarMask?.destroy();
        this.avatarMaskGfx?.destroy();
        this.switchAvatarMask?.destroy();
        this.switchAvatarMaskGfx?.destroy();
      } catch (err) {
        console.error('[HUDScene.SHUTDOWN]', err);
      }
    });
  }

  private getSafeInsets(height: number): {
    left: number;
    right: number;
    top: number;
    bottom: number;
  } {
    const style = getComputedStyle(document.documentElement);
    const parsePx = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
    const scaleToGame = height / Math.max(1, window.innerHeight || height);
    return {
      left: Math.max(28, Math.round(parsePx('--safe-left') * scaleToGame)),
      right: Math.max(28, Math.round(parsePx('--safe-right') * scaleToGame)),
      top: Math.max(18, Math.round(parsePx('--safe-top') * scaleToGame)),
      bottom: Math.max(18, Math.round(parsePx('--safe-bottom') * scaleToGame)),
    };
  }

  /**
   * Bakes a 256x256 super-sampled circular portrait medallion with smooth anti-aliased edges,
   * close-up face framing, and subtle inner specular rim (eliminating jagged 1-bit WebGL stencil masks).
   */
  private ensureCrispAvatarMedallion(portraitKey: string, themeColor: number): string | null {
    if (!this.textures.exists(portraitKey)) return null;
    const outKey = `hud_medallion_v2_${portraitKey}_${themeColor.toString(16)}`;
    if (this.textures.exists(outKey)) return outKey;

    const sz = 256;
    const canvasTex = this.textures.createCanvas(outKey, sz, sz);
    if (!canvasTex) return null;
    const ctx = canvasTex.getContext();

    const src = this.textures.get(portraitKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const sw = 'naturalWidth' in src && src.naturalWidth ? src.naturalWidth : src.width || 512;
    const sh = 'naturalHeight' in src && src.naturalHeight ? src.naturalHeight : src.height || 512;

    const r = (themeColor >> 16) & 0xff;
    const g = (themeColor >> 8) & 0xff;
    const b = themeColor & 0xff;

    ctx.clearRect(0, 0, sz, sz);
    ctx.save();
    ctx.beginPath();
    ctx.arc(sz / 2, sz / 2, sz / 2 - 4, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = '#091324';
    ctx.fillRect(0, 0, sz, sz);

    const scale = Math.max(sz / sw, sz / sh) * 1.04;
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(src, (sz - dw) / 2, (sz - dh) / 2 + 2, dw, dh);

    // Subtle top-left glass sheen & inner elemental rim vignette
    const sheen = ctx.createLinearGradient(0, 0, sz * 0.7, sz * 0.7);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    sheen.addColorStop(0.38, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.22)`);
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, sz, sz);
    ctx.restore();

    // Crisp anti-aliased dual metallic ring baked directly at 256px resolution
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.92)`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(sz / 2, sz / 2, sz / 2 - 6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 243, 199, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sz / 2, sz / 2, sz / 2 - 3, 0, Math.PI * 2);
    ctx.stroke();

    canvasTex.refresh();
    return outKey;
  }

  private isTouchEnvironment(): boolean {
    return window.matchMedia('(pointer: coarse)').matches;
  }

  private layoutHUD(width: number, height: number): void {
    this.cachedW = width;
    this.cachedH = height;
    const safe = this.getSafeInsets(height);
    const isTouchOnly = window.matchMedia('(pointer: coarse)').matches;

    const avX = safe.left + 36;
    const avY = safe.top + 42;
    this.barLeftAnchor = safe.left + 80;
    this.barTopAnchor = safe.top;
    this.topLeftPanelGfx.clear();
    // Sleek slanted obsidian glass tactical backing plate behind portrait & status bars
    drawChamferedRect(
      this.topLeftPanelGfx,
      safe.left + 196,
      safe.top + 45,
      284,
      66,
      12,
      0x050d1c,
      0.58,
      0xe2f1ff,
      0.24,
      1.2
    );
    this.avatarBg.setPosition(avX, avY);
    this.avatarImg.setPosition(avX, avY);
    this.avatarRingOuter.setPosition(avX, avY);
    this.avatarRingInner.setPosition(avX, avY);
    this.avatarFrameImg?.setPosition(avX, avY);
    this.avatarMaskGfx.clear();
    this.avatarMaskGfx.fillStyle(0xffffff);
    this.avatarMaskGfx.fillCircle(avX, avY, 31);

    const barLeft = safe.left + 78;
    this.hpText.setPosition(barLeft + 2, safe.top + 10);
    this.hpBg.setPosition(barLeft + 126, safe.top + 40);
    this.hpFill.setPosition(barLeft + 2, safe.top + 40);

    this.energyBg.setPosition(barLeft + 108, safe.top + 56);
    this.energyFill.setPosition(barLeft + 2, safe.top + 56);
    this.energyText.setPosition(barLeft + 2, safe.top + 66);

    const resY = safe.top + 118;
    this.resAnchorX = barLeft + 2;
    this.resAnchorY = resY;
    this.qinBg.setPosition(barLeft + 56, resY);
    this.qinFill.setPosition(barLeft + 2, resY);
    this.qinText.setPosition(barLeft + 2, resY + 8);

    this.soulBg.setPosition(barLeft + 174, resY);
    this.soulFill.setPosition(barLeft + 120, resY);
    this.soulText.setPosition(barLeft + 120, resY + 8);

    this.intentBg.setPosition(barLeft + 114, resY);
    this.intentFill.setPosition(barLeft + 2, resY);
    this.intentText.setPosition(barLeft + 4, resY + 10);
    this.tianQingBadge.setPosition(barLeft + 2, resY + 28);
    this.outroBadge.setPosition(barLeft + 2, resY + 54);
    this.activeBuffBadge.setPosition(safe.left, resY + 28);

    // Top-right Sleek Wave Pill + Subtle Test Toggle + Rounded Pause Button
    const barY = safe.top + 34;
    const pauseX = width - safe.right - 23;
    this.pauseBtnBg.setPosition(pauseX, barY);
    this.pauseBtnLabel.setPosition(pauseX, barY);

    const testX = width - safe.right - 92;
    this.testBtnBg.setPosition(testX, barY);
    this.testBtnLabel.setPosition(testX, barY);

    const showDevPill = this.lastTestHasCheat;
    this.testBtnBg.setVisible(showDevPill);
    this.testBtnLabel.setVisible(showDevPill);
    const pillX = width - safe.right - (showDevPill ? 252 : 172);
    this.wavePillBg.setPosition(pillX, barY);
    this.wavePillTitle.setPosition(pillX, barY - 9);
    this.wavePillSub.setPosition(pillX, barY + 10);

    // Right-Edge Sleek Glass Tag-Switch Pill + Standby Circular Portrait
    const swX = width - safe.right - 96;
    const swY = safe.top + 106;
    const swAvX = swX + 66;
    const swAvY = swY;
    this.switchBtnBg.setPosition(swX, swY);
    this.switchAvatarBg.setPosition(swAvX, swAvY);
    this.switchAvatarImg.setPosition(swAvX, swAvY);
    this.switchAvatarRing.setPosition(swAvX, swAvY);
    this.switchAvatarFrameImg?.setPosition(swAvX, swAvY);
    this.switchAvatarMaskGfx.clear();
    this.switchAvatarMaskGfx.fillStyle(0xffffff);
    this.switchAvatarMaskGfx.fillCircle(swAvX, swAvY, 21.5);

    this.switchBtnLabel.setPosition(swX - 24, swY - 11);
    this.switchBtnSub.setPosition(swX - 24, swY + 7);
    this.switchHpBg.setPosition(swX - 24, swY + 21);
    this.switchHpFill.setPosition(swX - 24 - 54, swY + 21);

    this.redrawHudChrome();

    this.comboText.setPosition(width - safe.right - 20, safe.top + 152);
    this.controlsHint
      .setPosition(width / 2, height - safe.bottom - 4)
      .setVisible(!isTouchOnly);

    this.liveBorder
      .setPosition(width / 2, height / 2)
      .setSize(Math.max(40, width - 8), Math.max(40, height - 8));
    this.livePill.setPosition(width / 2, safe.top + 4);

    const pkY = safe.top + 40;
    this.pkBg.setPosition(width / 2, pkY);
    this.pkLeftFill.setPosition(width / 2 - 180, pkY);
    this.pkRightFill.setPosition(width / 2 + 180, pkY);
    this.bossBarContainer.setPosition(width / 2, safe.top + 38);
    this.pkLeftText.setPosition(width / 2 - 172, pkY);
    this.pkRightText.setPosition(width / 2 + 172, pkY);

    this.bannerText.setPosition(width / 2, safe.top + 88);

    this.joyDefaultX = safe.left + 132;
    this.joyDefaultY = height - safe.bottom - 128;
    if (this.joyPointerId === null) {
      this.joyOriginX = this.joyDefaultX;
      this.joyOriginY = this.joyDefaultY;
      this.syncJoystickVisuals(this.joyDefaultX, this.joyDefaultY, this.joyDefaultX, this.joyDefaultY);
    }
    const zoneW = width * 0.48;
    const zoneH = height - 120;
    this.leftZone.setPosition(0, 120).setSize(zoneW, zoneH);
    const leftHitArea = this.leftZone.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    leftHitArea?.setSize(zoneW, zoneH);

    for (const b of this.buttons) {
      const bx = width - safe.right - b.offsetX;
      const by = height - safe.bottom - b.offsetY;
      b.outerRing.setPosition(bx, by);
      b.frameImg?.setPosition(bx, by);
      b.circle.setPosition(bx, by);
      b.glowCircle.setPosition(bx, by);
      b.iconImg.setPosition(bx, by - Math.round(b.radius * 0.16));
      b.label.setPosition(bx, by + Math.round(b.radius * 0.56));
      const subY =
        b.action === 'skill1' || b.action === 'skill2'
          ? by - b.radius - 13
          : by + b.radius + 13;
      b.subLabel.setPosition(bx, subY);
    }

    this.miniMap.layout(width, height, safe.right, safe.top);
    this.testDrawer.layout(width, height);
    this.manualModal.layout(width, height);
  }

  private drawSlantedStatusBars(
    hpRatio: number,
    dmgTrailRatio: number,
    enRatio: number,
    themeColor: number,
    accentColor: number,
    ultReady: boolean
  ): void {
    const g = this.topLeftBarsGfx;
    g.clear();

    const x0 = this.barLeftAnchor;
    const hpY = this.barTopAnchor + 35;
    const hpW = 244;
    const hpH = 11;
    const slant = 7;

    const fillSlantQuad = (x: number, y: number, w: number, h: number, col: number, alpha: number) => {
      if (w <= 0.5) return;
      g.fillStyle(col, alpha);
      g.fillPoints(
        [
          new Phaser.Geom.Point(x + slant, y),
          new Phaser.Geom.Point(x + slant + w, y),
          new Phaser.Geom.Point(x + w, y + h),
          new Phaser.Geom.Point(x, y + h),
        ],
        true
      );
    };

    // 1) HP Track + Metallic Outer Slanted Rim + Delayed Coral Damage Trail
    fillSlantQuad(x0, hpY, hpW, hpH, 0x060f1e, 0.86);
    if (dmgTrailRatio > hpRatio + 0.004) {
      fillSlantQuad(x0, hpY, hpW * dmgTrailRatio, hpH, 0xfda4af, 0.88);
    }
    fillSlantQuad(x0, hpY, hpW * hpRatio, hpH, themeColor, 0.96);
    if (hpRatio > 0.02) {
      fillSlantQuad(x0 + 1.5, hpY + 1, Math.max(2, hpW * hpRatio - 2), 3.2, 0xffffff, 0.34);
    }
    g.lineStyle(1, 0x040a16, 0.52);
    for (const frac of [0.25, 0.5, 0.75]) {
      const nx = x0 + hpW * frac;
      g.lineBetween(nx + slant, hpY + 1, nx, hpY + hpH - 1);
    }
    g.lineStyle(1.4, 0xe2f1ff, 0.65);
    g.strokePoints(
      [
        new Phaser.Geom.Point(x0 + slant, hpY),
        new Phaser.Geom.Point(x0 + slant + hpW, hpY),
        new Phaser.Geom.Point(x0 + hpW, hpY + hpH),
        new Phaser.Geom.Point(x0, hpY + hpH),
      ],
      true,
      true
    );

    // 2) Resonance Energy Slanted Bar + Full-Energy Breathing Aura
    const enY = this.barTopAnchor + 52;
    const enW = 210;
    const enH = 6.5;
    const enSlant = 5;

    if (ultReady) {
      const pulse = 0.28 + 0.18 * Math.sin(this.time.now * 0.01);
      g.fillStyle(0xfef08a, pulse);
      g.fillPoints(
        [
          new Phaser.Geom.Point(x0 + enSlant - 3, enY - 2.5),
          new Phaser.Geom.Point(x0 + enSlant + enW + 4, enY - 2.5),
          new Phaser.Geom.Point(x0 + enW + 3, enY + enH + 2.5),
          new Phaser.Geom.Point(x0 - 4, enY + enH + 2.5),
        ],
        true
      );
    }

    g.fillStyle(0x060f1e, 0.86);
    g.fillPoints(
      [
        new Phaser.Geom.Point(x0 + enSlant, enY),
        new Phaser.Geom.Point(x0 + enSlant + enW, enY),
        new Phaser.Geom.Point(x0 + enW, enY + enH),
        new Phaser.Geom.Point(x0, enY + enH),
      ],
      true
    );

    if (enRatio > 0.005) {
      const fillCol = ultReady ? 0xfef08a : accentColor;
      g.fillStyle(fillCol, 0.98);
      g.fillPoints(
        [
          new Phaser.Geom.Point(x0 + enSlant, enY),
          new Phaser.Geom.Point(x0 + enSlant + enW * enRatio, enY),
          new Phaser.Geom.Point(x0 + enW * enRatio, enY + enH),
          new Phaser.Geom.Point(x0, enY + enH),
        ],
        true
      );
      g.fillStyle(0xffffff, ultReady ? 0.55 : 0.3);
      g.fillPoints(
        [
          new Phaser.Geom.Point(x0 + enSlant, enY + 0.6),
          new Phaser.Geom.Point(x0 + enSlant + enW * enRatio, enY + 0.6),
          new Phaser.Geom.Point(x0 + enSlant * 0.6 + enW * enRatio, enY + 2.4),
          new Phaser.Geom.Point(x0 + enSlant * 0.6, enY + 2.4),
        ],
        true
      );
    }

    g.lineStyle(1.2, ultReady ? 0xfef08a : 0x94a3b8, ultReady ? 0.96 : 0.55);
    g.strokePoints(
      [
        new Phaser.Geom.Point(x0 + enSlant, enY),
        new Phaser.Geom.Point(x0 + enSlant + enW, enY),
        new Phaser.Geom.Point(x0 + enW, enY + enH),
        new Phaser.Geom.Point(x0, enY + enH),
      ],
      true,
      true
    );
  }

  private redrawHudChrome(): void {
    const g = this.hudChromeGfx;
    g.clear();
    const safe = this.getSafeInsets(this.cachedH);
    const width = this.cachedW;
    const barY = safe.top + 34;

    const showDevPill = this.lastTestHasCheat;
    // 1. Top-right chamfered tactical wave capsule
    const pillX = width - safe.right - (showDevPill ? 252 : 172);
    drawChamferedRect(g, pillX, barY, 224, 46, 12, 0x071224, 0.72, 0x5eead4, 0.52, 1.4);

    // 2. Dev cheat badge only drawn when a test modifier is active
    if (showDevPill) {
      const testX = width - safe.right - 92;
      drawChamferedRect(g, testX, barY, 74, 46, 10, 0x071224, 0.72, 0x5eead4, 0.88, 1.4);
    }

    // 3. Rounded square pause button (matching stage1_battle_design_v2)
    const pauseX = width - safe.right - 23;
    g.fillStyle(0x071224, 0.66);
    g.fillRoundedRect(pauseX - 23, barY - 23, 46, 46, 12);
    g.lineStyle(1.3, 0xe2f1ff, 0.48);
    g.strokeRoundedRect(pauseX - 23, barY - 23, 46, 46, 12);

    // 4. Right-edge standby tag-switch glass pill
    const swX = width - safe.right - 96;
    const swY = safe.top + 106;
    const swAlpha = this.lastSwitchReady ? 0.66 : 0.36;
    g.fillStyle(0x071224, swAlpha);
    g.fillRoundedRect(swX - 96, swY - 28, 192, 56, 28);
    g.lineStyle(1.4, this.lastSwitchReady ? this.lastSwitchThemeColor : 0x64748b, this.lastSwitchReady ? 0.72 : 0.36);
    g.strokeRoundedRect(swX - 96, swY - 28, 192, 56, 28);
  }

  private syncJoystickVisuals(baseX: number, baseY: number, thumbX: number, thumbY: number): void {
    this.joyBase.setPosition(baseX, baseY);
    this.joyInnerRing.setPosition(baseX, baseY);
    this.joyThumb.setPosition(thumbX, thumbY);
  }

  private forceResetJoystick(): void {
    this.joyPointerId = null;
    if (this.joyBase?.scene) this.joyBase.setAlpha(0.75);
    if (this.joyInnerRing?.scene) this.joyInnerRing.setAlpha(0.75);
    if (this.joyThumb?.scene) this.joyThumb.setAlpha(0.8);
    if (this.joyBase?.scene && this.joyInnerRing?.scene && this.joyThumb?.scene) {
      this.syncJoystickVisuals(this.joyDefaultX, this.joyDefaultY, this.joyDefaultX, this.joyDefaultY);
    }
    this.game.events.emit('hud:move', 0);
    this.game.events.emit('hud:moveY', 0);
  }

  private createFloatingJoystick(): void {
    // Minimalist frosted-glass concentric joystick (matching stage1_battle_design_v2)
    this.joyBase = this.add
      .circle(this.joyDefaultX, this.joyDefaultY, this.joyRadius, 0x071224, 0.24)
      .setStrokeStyle(1.8, 0xe2f1ff, 0.45);
    this.joyInnerRing = this.add
      .circle(this.joyDefaultX, this.joyDefaultY, this.joyRadius - 18, 0x000000, 0)
      .setStrokeStyle(1, 0xe2f1ff, 0.2);
    this.joyThumb = this.add
      .circle(this.joyDefaultX, this.joyDefaultY, 30, 0xe2f1ff, 0.26)
      .setStrokeStyle(2, 0xf8fafc, 0.72);

    this.leftZone = this.add.zone(0, 120, 620, 600).setOrigin(0, 0).setInteractive();

    this.leftZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.testDrawer.isOpen() || this.manualModal.isOpen() || this.storyUi.isDialogueOpen() || this.miniMap.isModalOpen() || this.joyPointerId !== null) return;
      this.joyPointerId = pointer.id;
      const lsz = getLogicalHudSize(this);
      const px = pointer.x / RENDER_SCALE;
      const py = pointer.y / RENDER_SCALE;
      const maxX = lsz.width * 0.45;
      const maxY = lsz.height - 86;
      this.joyOriginX = Phaser.Math.Clamp(px, 86, maxX);
      this.joyOriginY = Phaser.Math.Clamp(py, 180, maxY);
      this.joyBase.setAlpha(0.95);
      this.joyInnerRing.setAlpha(0.95);
      this.joyThumb.setAlpha(1);
      this.syncJoystickVisuals(this.joyOriginX, this.joyOriginY, this.joyOriginX, this.joyOriginY);
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joyPointerId) return;
      const dx = pointer.x / RENDER_SCALE - this.joyOriginX;
      const dy = pointer.y / RENDER_SCALE - this.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, this.joyRadius);
      const angle = Math.atan2(dy, dx);

      this.joyThumb.setPosition(
        this.joyOriginX + Math.cos(angle) * clamped,
        this.joyOriginY + Math.sin(angle) * clamped
      );

      const rawNorm = dx / this.joyRadius;
      const normX = Math.abs(rawNorm) < 0.12 ? 0 : Phaser.Math.Clamp(rawNorm, -1, 1);
      this.game.events.emit('hud:move', normX);
      this.game.events.emit('hud:moveY', Phaser.Math.Clamp(dy / this.joyRadius, -1, 1));
    });

    const resetJoy = (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joyPointerId) return;
      this.forceResetJoystick();
    };

    this.input.on('pointerup', resetJoy);
    this.input.on('pointercancel', resetJoy);
    this.input.on('gameout', () => this.forceResetJoystick());
  }

  private createActionButtons(): void {
    // Harmonized frosted-glass circular buttons (matching stage1_battle_design_v2)
    const specs: Array<{
      action: ActionName;
      offsetX: number;
      offsetY: number;
      r: number;
      title: string;
      color: number;
    }> = [
      { action: 'attack', offsetX: 146, offsetY: 120, r: 68, title: '普攻', color: 0xe2f1ff },
      { action: 'dash', offsetX: 298, offsetY: 96, r: 48, title: '閃避', color: 0xe2f1ff },
      { action: 'skill1', offsetX: 282, offsetY: 226, r: 46, title: '戰技一', color: 0xe2f1ff },
      { action: 'skill2', offsetX: 186, offsetY: 304, r: 46, title: '戰技二', color: 0xe2f1ff },
      { action: 'jump', offsetX: 70, offsetY: 256, r: 46, title: '跳躍', color: 0xe2f1ff },
      { action: 'ult', offsetX: 74, offsetY: 390, r: 48, title: '絕招', color: 0xf3e4bc },
    ];

    for (const spec of specs) {
      const isUlt = spec.action === 'ult';
      const outerRing = this.add
        .circle(0, 0, spec.r + 5, 0x000000, 0)
        .setStrokeStyle(isUlt ? 1.8 : 1.1, isUlt ? FUSION_COLORS.gold : 0xe2f1ff, isUlt ? 0.65 : 0.28);

      const frameKey = isUlt ? 'ui_frame_ult_btn' : 'ui_frame_skill_btn';
      const hasPaintedFrame = this.textures.exists(frameKey);
      const frameImg = hasPaintedFrame
        ? this.add
            .image(0, 0, frameKey)
            .setDisplaySize(
              Math.round(spec.r * (isUlt ? 2.42 : 2.26)),
              Math.round(spec.r * (isUlt ? 2.42 : 2.26))
            )
        : undefined;

      const circle = this.add
        .circle(0, 0, spec.r, 0x081326, hasPaintedFrame ? 0.001 : 0.52)
        .setStrokeStyle(
          spec.action === 'attack' ? 2.4 : 1.8,
          spec.color,
          hasPaintedFrame ? 0 : 0.82
        )
        .setInteractive({ useHandCursor: true });

      const glowCircle = this.add.circle(0, 0, spec.r - 3, spec.color, 0);

      const iconImg = this.add.image(0, 0, '__WHITE').setVisible(false);

      const label = this.add
        .text(0, 0, spec.title, {
          fontFamily: FONT_TITLE,
          fontSize: spec.action === 'attack' ? '18px' : '15px',
          fontStyle: 'bold',
          color: '#f8fafc',
          stroke: '#050b18',
          strokeThickness: 3,
        })
        .setOrigin(0.5);

      const subLabel = this.add
        .text(0, 0, '', {
          fontFamily: FONT_MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f1f5f9',
          stroke: '#050b18',
          strokeThickness: 2.5,
        })
        .setOrigin(0.5);

      const ref: ActionButtonRef = {
        action: spec.action,
        offsetX: spec.offsetX,
        offsetY: spec.offsetY,
        baseColor: spec.color,
        radius: spec.r,
        outerRing,
        circle,
        frameImg,
        glowCircle,
        iconImg,
        label,
        subLabel,
        lastIconId: '',
        pointerId: null,
      };

      circle.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.testDrawer.isOpen() || this.manualModal.isOpen() || this.storyUi.isDialogueOpen() || this.miniMap.isModalOpen() || ref.pointerId !== null) return;
        ref.pointerId = pointer.id;
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(isUlt ? [16, 12, 24] : 7);
          }
        } catch {
          // ignore
        }
        if (frameImg) {
          frameImg.setTint(isUlt ? 0xfff6cc : 0xbaf2ff);
        } else {
          circle.setFillStyle(isUlt ? 0xf3e4bc : 0x38bdf8, 0.42);
        }
        this.tweens.killTweensOf([iconImg, label]);
        iconImg.setScale(iconImg.scaleX * 0.88);
        label.setScale(0.9);
        this.game.events.emit('hud:action', spec.action);
      });

      this.buttons.push(ref);
    }

    const releasePointerButtons = (pointer: Phaser.Input.Pointer) => {
      for (const b of this.buttons) {
        if (b.pointerId !== pointer.id) continue;
        b.pointerId = null;
        if (b.frameImg) {
          b.frameImg.clearTint();
        } else {
          b.circle.setFillStyle(0x081326, 0.52);
        }
        this.tweens.add({
          targets: b.label,
          scale: 1,
          duration: 140,
          ease: 'Back.easeOut',
        });
        if (b.iconImg.visible) {
          const useAtlas =
            this.textures.exists('skill_icons_atlas') &&
            this.textures.get('skill_icons_atlas').has(b.lastIconId);
          const iconSize = Math.round(b.radius * (useAtlas ? 1.18 : 1.12));
          b.iconImg.setDisplaySize(iconSize, iconSize);
        }
        if (b.action === 'attack') {
          this.game.events.emit('hud:attackRelease');
        } else if (b.action === 'skill1') {
          this.game.events.emit('hud:skill1Release');
        } else if (b.action === 'skill2') {
          this.game.events.emit('hud:skill2Release');
        } else if (b.action === 'dash') {
          this.game.events.emit('hud:dashRelease');
        }
      }
    };

    this.input.on('pointerup', releasePointerButtons);
    this.input.on('pointercancel', releasePointerButtons);
  }

  private applySnapshot(snap: HudSnapshot): void {
    const isTouch = this.isTouchEnvironment();

    // Data-driven Hi-DPI circular medallions (top-left active hero + right-edge standby partner)
    const activePortraitKey = `portrait_${snap.activeCharId}`;
    if (activePortraitKey !== this.lastActivePortraitKey && this.textures.exists(activePortraitKey)) {
      this.lastActivePortraitKey = activePortraitKey;
      const medKey = this.ensureCrispAvatarMedallion(activePortraitKey, snap.themeColor) ?? activePortraitKey;
      this.avatarImg.setTexture(medKey).setDisplaySize(70, 70);
    }
    this.avatarRingOuter.setStrokeStyle(2.0, 0xfef3c7, 0.88);
    this.avatarRingInner.setStrokeStyle(1.6, snap.themeColor, 0.92);

    const standbyPortraitKey = `portrait_${snap.standbyCharId}`;
    if (
      standbyPortraitKey !== this.lastStandbyPortraitKey &&
      this.textures.exists(standbyPortraitKey)
    ) {
      this.lastStandbyPortraitKey = standbyPortraitKey;
      const subMedKey =
        this.ensureCrispAvatarMedallion(standbyPortraitKey, snap.standbyThemeColor) ?? standbyPortraitKey;
      this.switchAvatarImg.setTexture(subMedKey).setDisplaySize(46, 46);
    }
    this.switchAvatarRing.setStrokeStyle(1.8, snap.standbyThemeColor, 0.92);

    const hpRatio = Phaser.Math.Clamp(snap.hp / Math.max(1, snap.maxHp), 0, 1);
    if (snap.activeCharId !== this.lastStatusBarCharId) {
      this.lastStatusBarCharId = snap.activeCharId;
      this.displayedDamageHpRatio = hpRatio;
    } else if (hpRatio < this.displayedDamageHpRatio) {
      this.displayedDamageHpRatio = Math.max(hpRatio, this.displayedDamageHpRatio - 0.012);
    } else {
      this.displayedDamageHpRatio = hpRatio;
    }

    const godSuffix = snap.testState?.godMode ? '  ✦無敵' : '';
    this.hpText.setText(`${snap.activeName}   ${snap.hp} / ${snap.maxHp}${godSuffix}`);

    const enRatio = Phaser.Math.Clamp(snap.energy / Math.max(1, snap.maxEnergy), 0, 1);
    const ultReady = snap.energy >= snap.maxEnergy;
    const ultText = isTouch ? snap.ultReadyText.replace(/\s*\(O\)/g, '') : snap.ultReadyText;
    this.energyText
      .setColor(ultReady ? '#fef08a' : '#f3e4bc')
      .setText(
        ultReady
          ? `✦ ${ultText}`
          : `共鳴 ${Math.floor(snap.energy)} / ${Math.round(snap.maxEnergy)}`
      );

    this.drawSlantedStatusBars(hpRatio, this.displayedDamageHpRatio, enRatio, snap.themeColor, snap.accentColor, ultReady);

    const switchReady = snap.switchRemainMs <= 0;
    let chromeDirty = false;
    if (switchReady !== this.lastSwitchReady || snap.standbyThemeColor !== this.lastSwitchThemeColor) {
      this.lastSwitchReady = switchReady;
      this.lastSwitchThemeColor = snap.standbyThemeColor;
      chromeDirty = true;
    }
    this.switchBtnLabel.setText(`⇄ ${snap.standbyName}`).setAlpha(switchReady ? 1 : 0.6);
    const keyHint = isTouch ? '' : ' (Q)';
    this.switchBtnSub.setText(
      switchReady
        ? `HP ${snap.standbyHp}${keyHint}`
        : `CD ${(snap.switchRemainMs / 1000).toFixed(1)}s`
    );
    const standbyRatio = Phaser.Math.Clamp(
      snap.standbyHp / Math.max(1, snap.standbyMaxHp),
      0,
      1
    );
    this.switchHpFill
      .setSize(Math.round(108 * standbyRatio), 5)
      .setFillStyle(snap.standbyThemeColor);

    const inStream = snap.livestreamUi.active;
    this.liveBorder.setVisible(inStream);
    this.livePill.setVisible(inStream);
    this.pkBg.setVisible(inStream);
    this.pkLeftFill.setVisible(inStream);
    this.pkRightFill.setVisible(inStream);
    this.pkLeftText.setVisible(inStream);
    this.pkRightText.setVisible(inStream);

    if (inStream) {
      const nextBorder = snap.livestreamUi.borderColor ?? snap.themeColor;
      if (nextBorder !== this.lastLiveBorderColor) {
        this.lastLiveBorderColor = nextBorder;
        this.liveBorder.setStrokeStyle(5, nextBorder, 0.86);
      }
      const nextLabel = snap.livestreamUi.label ?? '● LIVE';
      if (nextLabel !== this.lastLiveLabel) {
        this.lastLiveLabel = nextLabel;
        this.livePill.setText(nextLabel);
      }
      const nextBg = snap.livestreamUi.pillBgColor ?? '#111827';
      if (nextBg !== this.lastLiveBg) {
        this.lastLiveBg = nextBg;
        this.livePill.setBackgroundColor(nextBg);
      }
      const ratio = Phaser.Math.Clamp(
        0.56 + (snap.livestreamUi.stacks / snap.livestreamUi.maxStacks) * 0.36,
        0.56,
        0.92
      );
      const leftW = Math.round(360 * ratio);
      const rightW = Math.max(20, 360 - leftW);
      this.pkLeftFill.setSize(leftW, 20);
      this.pkRightFill.setSize(rightW, 20);
      const pop = snap.livestreamUi.popularity;
      this.pkLeftText.setText(`🔥 火星花 ${pop >= 9999 ? '9999+' : pop}`);
    }

    if (snap.wave) {
      const multSuffix = snap.streakMult > 1 ? ` · ×${snap.streakMult}` : '';
      const waveTag = snap.wave.waveLabel ?? `W${snap.wave.waveIndex}`;
      this.wavePillTitle.setText(`${snap.stageTitle} · ${waveTag}${multSuffix}`);
      const subStr = snap.wave.statusOverride
        ? snap.wave.statusOverride
        : snap.wave.clearingInMs > 0
          ? `清場 ${(snap.wave.clearingInMs / 1000).toFixed(1)}s`
          : snap.wave.boss
          ? snap.wave.boss.badgeLabel
            ? snap.wave.boss.subtitle
            : `BOSS 戰 · P${snap.wave.boss.phase}`
          : `存活 ${snap.wave.aliveCount}/${snap.wave.totalCount}`;
      this.wavePillSub.setText(subStr);

      const boss = snap.wave.boss;
      if (boss && (boss.hp > 0 || boss.badgeLabel)) {
        this.bossBarContainer.setVisible(true);
        const safeTop = this.getSafeInsets(this.cachedH).top;
        this.bossBarContainer.setY(inStream ? safeTop + 82 : safeTop + 38);
        this.bossNameText.setText(`${boss.name} · ${boss.subtitle}`);
        this.bossHpText.setText(`${Math.ceil(boss.hp)} / ${boss.maxHp}`);
        const hpRatio = Phaser.Math.Clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
        const toughRatio = Phaser.Math.Clamp(
          boss.toughness / Math.max(1, boss.maxToughness),
          0,
          1
        );
        this.bossHpFill
          .setDisplaySize(Math.max(0, this.bossBarInnerW * hpRatio), 10)
          .setFillStyle(boss.hpColor ?? (boss.phase === 2 ? 0xdc2626 : 0xf43f5e), 1);
        this.bossToughFill
          .setDisplaySize(Math.max(0, this.bossBarInnerW * toughRatio), 5)
          .setFillStyle(boss.isBroken ? 0x64748b : 0xfbbf24, 1);
        if (boss.badgeLabel) {
          this.bossPhaseBadge.setText(boss.badgeLabel).setColor(boss.badgeColor ?? '#99f6e4');
        } else if (boss.isBroken) {
          this.bossPhaseBadge.setText('破韌!').setColor('#fde047');
        } else if (boss.phase === 2) {
          this.bossPhaseBadge.setText('P2 狂暴').setColor('#fca5a5');
        } else {
          this.bossPhaseBadge.setText('P1').setColor('#99f6e4');
        }
      } else {
        this.bossBarContainer.setVisible(false);
      }
    }

    if (snap.testState) {
      const hasCheat = snap.testState.godMode || snap.testState.enemyAiFrozen;
      if (hasCheat !== this.lastTestHasCheat) {
        this.lastTestHasCheat = hasCheat;
        chromeDirty = true;
      }
      this.testBtnLabel
        .setText(hasCheat ? '測試 ●' : '測試')
        .setColor(hasCheat ? '#99f6e4' : '#e2e8f0');
    }

    if (chromeDirty) {
      this.redrawHudChrome();
    }

    this.miniMap.sync(snap.roomMap);
    this.testDrawer.sync(snap);

    const showSpecial = snap.specialBar.visible;
    const useCustomDual = !showSpecial && snap.resourceGaugeStyle === 'qin_sword_wave';
    const useCustomSword = showSpecial && snap.specialBarStyle === 'jade_sword';

    const gaugeKey = useCustomSword
      ? `s|${this.resAnchorX}|${this.resAnchorY}|${snap.specialBar.value}|${snap.specialBar.max}|${snap.specialBar.color}`
      : useCustomDual
        ? `d|${this.resAnchorX}|${this.resAnchorY}|${snap.primaryGauge.value}|${snap.primaryGauge.max}|${snap.secondaryGauge.value}|${snap.secondaryGauge.max}`
        : 'none';
    const redrawGauge = gaugeKey !== this.lastGaugeKey;
    if (redrawGauge) {
      this.lastGaugeKey = gaugeKey;
      this.customGaugeGfx.clear();
    }

    this.qinBg.setVisible(!showSpecial && !useCustomDual);
    this.qinFill.setVisible(!showSpecial && !useCustomDual);
    this.qinText.setVisible(!showSpecial);
    this.soulBg.setVisible(!showSpecial && !useCustomDual);
    this.soulFill.setVisible(!showSpecial && !useCustomDual);
    this.soulText.setVisible(!showSpecial);

    this.intentBg.setVisible(showSpecial && !useCustomSword);
    this.intentFill.setVisible(showSpecial && !useCustomSword);
    this.intentText.setVisible(showSpecial);

    if (useCustomSword) {
      if (redrawGauge) this.drawJadeSwordGauge(this.resAnchorX, this.resAnchorY, snap.specialBar);
      this.intentText.setText(snap.specialBar.displayText);
    } else if (showSpecial) {
      this.intentBg.setStrokeStyle(2, snap.specialBar.strokeColor, 0.95);
      this.intentFill
        .setFillStyle(snap.specialBar.color)
        .setSize(214 * Phaser.Math.Clamp(snap.specialBar.value / snap.specialBar.max, 0, 1), 8);
      this.intentText.setText(snap.specialBar.displayText);
    } else if (useCustomDual) {
      if (redrawGauge) {
        this.drawQinSwordWaveGauge(this.resAnchorX, this.resAnchorY, snap.primaryGauge, snap.secondaryGauge);
      }
      this.qinText
        .setOrigin(0.5, 1)
        .setPosition(this.resAnchorX + 49, this.resAnchorY - 12)
        .setColor('#e2f6ff')
        .setText(snap.primaryGauge.displayText);
      this.soulText
        .setOrigin(0.5, 1)
        .setPosition(this.resAnchorX + 165, this.resAnchorY - 12)
        .setColor('#e2f6ff')
        .setText(snap.secondaryGauge.displayText);
    } else {
      this.qinBg.setStrokeStyle(1.5, snap.primaryGauge.strokeColor, 0.7);
      this.qinFill
        .setFillStyle(snap.primaryGauge.color)
        .setSize(102 * Phaser.Math.Clamp(snap.primaryGauge.value / snap.primaryGauge.max, 0, 1), 6);
      this.qinText
        .setOrigin(0, 0)
        .setPosition(this.resAnchorX, this.resAnchorY + 8)
        .setColor('#f3e4bc')
        .setText(snap.primaryGauge.displayText);

      this.soulBg.setStrokeStyle(1.5, snap.secondaryGauge.strokeColor, 0.7);
      this.soulFill
        .setFillStyle(snap.secondaryGauge.color)
        .setSize(102 * Phaser.Math.Clamp(snap.secondaryGauge.value / snap.secondaryGauge.max, 0, 1), 6);
      this.soulText
        .setOrigin(0, 0)
        .setPosition(this.resAnchorX + 118, this.resAnchorY + 8)
        .setColor('#99f6e4')
        .setText(snap.secondaryGauge.displayText);
    }

    if (snap.statusBadge.visible) {
      this.tianQingBadge
        .setColor(snap.statusBadge.color)
        .setBackgroundColor(snap.statusBadge.backgroundColor)
        .setText(snap.statusBadge.text)
        .setVisible(true);
    } else {
      this.tianQingBadge.setVisible(false);
    }

    if (snap.outroBuffRemainMs > 0 && snap.outroBuffText) {
      this.outroBadge
        .setText(`${snap.outroBuffText} (${(snap.outroBuffRemainMs / 1000).toFixed(1)}s)`)
        .setVisible(true);
    } else {
      this.outroBadge.setVisible(false);
    }

    if (snap.activeBuffBadge) {
      this.activeBuffBadge.setText(snap.activeBuffBadge).setVisible(true);
    } else {
      this.activeBuffBadge.setVisible(false);
    }

    this.comboText.setText(snap.combo > 0 ? `${snap.combo} HIT` : '');
    if (snap.combo > this.lastCombo && snap.combo > 0) {
      this.tweens.killTweensOf(this.comboText);
      this.comboText.setScale(1.22);
      this.tweens.add({
        targets: this.comboText,
        scale: 1,
        duration: 140,
        ease: 'Back.easeOut',
      });
    }
    this.lastCombo = snap.combo;

    this.chargeArcGfx.clear();
    for (const b of this.buttons) {
      if (b.action === 'attack' && (snap.attackChargeRatio ?? 0) > 0) {
        const ratio = snap.attackChargeRatio ?? 0;
        this.chargeArcGfx.lineStyle(4.5, 0xfef08a, 0.96);
        this.chargeArcGfx.beginPath();
        this.chargeArcGfx.arc(
          b.circle.x,
          b.circle.y,
          b.radius + 8,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ratio,
          false
        );
        this.chargeArcGfx.strokePath();
      } else if (b.action === 'skill1' && (snap.skill1ChargeRatio ?? 0) > 0) {
        const ratio = snap.skill1ChargeRatio ?? 0;
        this.chargeArcGfx.lineStyle(5, snap.themeColor, 0.95);
        this.chargeArcGfx.beginPath();
        this.chargeArcGfx.arc(
          b.circle.x,
          b.circle.y,
          b.radius + 8,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ratio,
          false
        );
        this.chargeArcGfx.strokePath();
        this.chargeArcGfx.lineStyle(2, 0xfef08a, 0.98);
        this.chargeArcGfx.beginPath();
        this.chargeArcGfx.arc(
          b.circle.x,
          b.circle.y,
          b.radius + 11,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ratio,
          false
        );
        this.chargeArcGfx.strokePath();
      }

      if (b.action === 'attack') {
        this.syncButtonVisual(
          b,
          snap.buttons.attackIcon,
          Boolean(snap.buttons.attackHighlight),
          snap.buttons.attackGlowColor ?? 0x2dd4bf
        );
        if (snap.counterWindowRatio > 0) {
          b.label.setText('反擊!').setColor('#fef08a');
          b.subLabel.setText(`${(snap.counterWindowRatio * 1.5).toFixed(1)}s`).setColor('#fde047');
          const pulse = 1.05 + Math.sin(this.time.now * 0.022) * 0.05;
          if (b.pointerId === null) b.circle.setFillStyle(0x9a3412, 0.9);
          b.circle.setStrokeStyle(4, 0xfacc15, 1).setScale(pulse);
          b.outerRing.setStrokeStyle(1.8, 0xfef08a, 0.92).setScale(pulse);
          b.glowCircle.setFillStyle(0xfacc15, 0.36).setAlpha(1).setScale(pulse);
          this.counterArcGfx.clear();
          this.counterArcGfx.lineStyle(5, 0xfacc15, 0.96);
          this.counterArcGfx.beginPath();
          this.counterArcGfx.arc(
            b.circle.x,
            b.circle.y,
            b.circle.radius + 7,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * snap.counterWindowRatio,
            false
          );
          this.counterArcGfx.strokePath();
        } else {
          this.counterArcGfx.clear();
          b.label.setText(snap.buttons.attackLabel).setColor('#ffffff');
          b.subLabel.setText('');
          if (b.pointerId === null) b.circle.setFillStyle(0x081326, 0.52);
          const atkHi = Boolean(snap.buttons.attackHighlight);
          b.circle
            .setStrokeStyle(atkHi ? 3.2 : 2.4, atkHi ? (snap.buttons.attackGlowColor ?? 0x5eead4) : 0xe2f1ff, atkHi ? 0.98 : 0.82)
            .setScale(1);
          b.outerRing
            .setStrokeStyle(1.1, atkHi ? 0x99f6e4 : 0xe2f1ff, atkHi ? 0.78 : 0.28)
            .setScale(1);
          b.glowCircle.setScale(1);
        }
      } else if (b.action === 'dash') {
        this.syncButtonVisual(b, snap.buttons.dashIcon, false, b.baseColor);
        b.label.setText(snap.buttons.dashLabel);
        const dashAvail = snap.dashCharges > 0;
        b.circle.setAlpha(dashAvail ? 1 : 0.48);
        b.outerRing.setAlpha(dashAvail ? 1 : 0.3);
        b.iconImg.setAlpha(dashAvail ? 1 : 0.45);
        b.subLabel
          .setText(
            dashAvail
              ? `×${snap.dashCharges}`
              : `${((1 - snap.dashRechargeRatio) * 1.1).toFixed(1)}s`
          )
          .setColor(dashAvail ? '#99f6e4' : '#94a3b8');

        this.dashArcGfx.clear();
        const gap = 0.24;
        const arcRadius = b.circle.radius + 6;
        const segments: Array<{ start: number; span: number }> = [
          { start: Math.PI / 2 + gap, span: Math.PI - gap * 2 },
          { start: -Math.PI / 2 + gap, span: Math.PI - gap * 2 },
        ];
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          this.dashArcGfx.lineStyle(3.2, 0x334155, 0.55);
          this.dashArcGfx.beginPath();
          this.dashArcGfx.arc(b.circle.x, b.circle.y, arcRadius, seg.start, seg.start + seg.span, false);
          this.dashArcGfx.strokePath();

          if (i < snap.dashCharges) {
            this.dashArcGfx.lineStyle(3.8, 0x5eead4, 0.95);
            this.dashArcGfx.beginPath();
            this.dashArcGfx.arc(b.circle.x, b.circle.y, arcRadius, seg.start, seg.start + seg.span, false);
            this.dashArcGfx.strokePath();
          } else if (i === snap.dashCharges && snap.dashRechargeRatio > 0) {
            this.dashArcGfx.lineStyle(3.8, 0x7dd3fc, 0.88);
            this.dashArcGfx.beginPath();
            this.dashArcGfx.arc(
              b.circle.x,
              b.circle.y,
              arcRadius,
              seg.start,
              seg.start + seg.span * snap.dashRechargeRatio,
              false
            );
            this.dashArcGfx.strokePath();
          }
        }
      } else if (b.action === 'jump') {
        this.syncButtonVisual(b, snap.buttons.jumpIcon, false, b.baseColor);
        b.label.setText(snap.buttons.jumpLabel);
      } else if (b.action === 'skill1') {
        this.syncButtonVisual(
          b,
          snap.buttons.skill1Icon,
          snap.buttons.skill1Highlight,
          snap.buttons.skill1GlowColor ?? 0x5eead4
        );
        b.label.setText(snap.buttons.skill1Label);
        b.circle.setStrokeStyle(
          snap.buttons.skill1Highlight ? 3.2 : 1.8,
          snap.buttons.skill1Highlight ? (snap.buttons.skill1GlowColor ?? 0xf3e4bc) : 0xe2f1ff,
          snap.buttons.skill1Highlight ? 0.96 : 0.82
        );
        b.outerRing.setStrokeStyle(
          1.2,
          snap.buttons.skill1Highlight ? 0x99f6e4 : 0xe2f1ff,
          snap.buttons.skill1Highlight ? 0.82 : 0.28
        );
        b.subLabel.setText(snap.buttons.skill1SubText);
      } else if (b.action === 'skill2') {
        this.syncButtonVisual(
          b,
          snap.buttons.skill2Icon,
          snap.buttons.skill2Highlight,
          snap.buttons.skill2GlowColor ?? 0x5eead4
        );
        b.label.setText(snap.buttons.skill2Label);
        b.circle
          .setStrokeStyle(
            snap.buttons.skill2Highlight ? 3.2 : 1.8,
            snap.buttons.skill2Highlight ? (snap.buttons.skill2GlowColor ?? 0xf3e4bc) : 0xe2f1ff,
            snap.buttons.skill2Highlight ? 0.96 : 0.82
          )
          .setAlpha(snap.buttons.skill2Ready ? 1 : 0.52);
        b.outerRing
          .setStrokeStyle(
            1.2,
            snap.buttons.skill2Highlight ? 0x99f6e4 : 0xe2f1ff,
            snap.buttons.skill2Highlight ? 0.82 : 0.28
          )
          .setAlpha(snap.buttons.skill2Ready ? 1 : 0.28);
        b.iconImg.setAlpha(snap.buttons.skill2Ready ? 1 : 0.48);
        b.subLabel.setText(snap.buttons.skill2SubText);
      } else if (b.action === 'ult') {
        const ready = snap.energy >= snap.maxEnergy;
        this.syncButtonVisual(
          b,
          snap.buttons.ultIcon,
          ready,
          snap.buttons.ultGlowColor ?? 0xf3e4bc
        );
        b.label.setText(snap.buttons.ultLabel);
        b.circle
          .setStrokeStyle(ready ? 2.8 : 1.8, ready ? 0xfef08a : 0xf3e4bc, ready ? 0.98 : 0.55)
          .setAlpha(ready ? 1 : 0.48);
        b.outerRing.setAlpha(ready ? 0.95 : 0.28);
        b.iconImg.setAlpha(ready ? 1 : 0.48);
        b.label.setAlpha(ready ? 1 : 0.58);
      }
      if (b.frameImg) {
        const targetAlpha = b.circle.alpha;
        const baseSize = Math.round(b.radius * (b.action === 'ult' ? 2.42 : 2.26));
        b.frameImg
          .setAlpha(targetAlpha)
          .setDisplaySize(baseSize * b.circle.scaleX, baseSize * b.circle.scaleY);
        b.circle.setFillStyle(0x000000, 0.001).setStrokeStyle(0, 0x000000, 0);
      }
    }
  }

  private syncButtonVisual(
    b: ActionButtonRef,
    iconId: SkillIconId | undefined,
    highlight: boolean,
    glowColor: number
  ): void {
    if (iconId) {
      if (b.lastIconId !== iconId) {
        const useAtlas =
          this.textures.exists('skill_icons_atlas') &&
          this.textures.get('skill_icons_atlas').has(iconId);
        if (useAtlas) {
          b.iconImg.setTexture('skill_icons_atlas', iconId);
        } else {
          const texKey = ensureSkillIconTexture(this, iconId);
          b.iconImg.setTexture(texKey);
        }
        const iconSize = Math.round(b.radius * (useAtlas ? 1.18 : 1.12));
        b.iconImg.setDisplaySize(iconSize, iconSize).setVisible(true);
        b.lastIconId = iconId;
      }
    } else {
      b.iconImg.setVisible(false);
    }

    if (highlight) {
      const pulse = 0.28 + Math.sin(this.time.now * 0.009) * 0.12;
      b.glowCircle.setFillStyle(glowColor, pulse).setAlpha(1);
    } else {
      b.glowCircle.setAlpha(0);
    }
  }

  private drawQinSwordWaveGauge(
    ax: number,
    ay: number,
    leftGauge: HudSnapshot['primaryGauge'],
    rightGauge: HudSnapshot['secondaryGauge']
  ): void {
    const g = this.customGaugeGfx;
    const midX = ax + 107;
    const leftRatio = Phaser.Math.Clamp(leftGauge.value / Math.max(1, leftGauge.max), 0, 1);
    const rightRatio = Phaser.Math.Clamp(rightGauge.value / Math.max(1, rightGauge.max), 0, 1);
    const leftFull = leftRatio >= 1;
    const rightFull = rightRatio >= 1;
    const bothFull = leftFull && rightFull;

    // Ornate silver-cyan cloud-scroll bracket with upturned tips (matching official image.jpeg)
    const rimCol = bothFull ? 0x99f6e4 : 0xcbd5e1;
    g.lineStyle(1.6, rimCol, bothFull ? 0.96 : 0.78);
    g.lineBetween(ax, ay + 6, ax + 95, ay + 6);
    g.lineBetween(ax + 119, ay + 6, ax + 214, ay + 6);
    // Left upturned cloud curl
    g.lineBetween(ax, ay + 6, ax - 6, ay + 2);
    g.lineBetween(ax - 6, ay + 2, ax - 3, ay - 4);
    // Right upturned cloud curl
    g.lineBetween(ax + 214, ay + 6, ax + 220, ay + 2);
    g.lineBetween(ax + 220, ay + 2, ax + 217, ay - 4);
    // Inner V-accent flanking central jewel
    g.lineStyle(1.2, 0x5eead4, 0.72);
    g.lineBetween(ax + 86, ay + 6, midX - 9, ay + 11);
    g.lineBetween(ax + 128, ay + 6, midX + 9, ay + 11);

    // 10 symmetrical vertical soundwave bars per side (Left: emerald-jade, Right: sapphire-cyan)
    const bars = 10;
    const barW = 5.2;
    const step = 8.4;
    for (let i = 0; i < bars; i++) {
      const litL = i / bars < leftRatio;
      const distRatio = 1 - Math.abs(i - (bars - 1) * 0.5) / (bars * 0.5);
      const hL = leftFull ? 9 + Math.round(distRatio * 5) : litL ? 7 : 3.5;
      g.fillStyle(litL ? 0x5eead4 : 0x1e293b, litL ? (leftFull ? 1 : 0.92) : 0.62);
      g.fillRect(ax + 7 + i * step, ay + 4 - hL, barW, hL);

      const litR = i / bars < rightRatio;
      const hR = rightFull ? 9 + Math.round(distRatio * 5) : litR ? 7 : 3.5;
      g.fillStyle(litR ? 0x38bdf8 : 0x1e293b, litR ? (rightFull ? 1 : 0.92) : 0.62);
      g.fillRect(ax + 125 + i * step, ay + 4 - hR, barW, hR);
    }

    // Central luminous cyan teardrop-taiji resonance jewel
    g.fillStyle(bothFull ? 0x99f6e4 : 0x38bdf8, bothFull ? 1 : 0.88);
    g.fillPoints(
      [
        new Phaser.Geom.Point(midX, ay - 10),
        new Phaser.Geom.Point(midX + 7.5, ay + 1),
        new Phaser.Geom.Point(midX, ay + 10),
        new Phaser.Geom.Point(midX - 7.5, ay + 1),
      ],
      true
    );
    g.lineStyle(1.4, bothFull ? 0xffffff : 0x99f6e4, bothFull ? 0.98 : 0.72);
    g.strokeCircle(midX, ay + 1, 8.2);
  }

  private drawJadeSwordGauge(ax: number, ay: number, special: HudSnapshot['specialBar']): void {
    const g = this.customGaugeGfx;
    const ratio = Phaser.Math.Clamp(special.value / Math.max(1, special.max), 0, 1);
    const full = ratio >= 1;

    // Hilt & pommel on left
    g.fillStyle(0x94a3b8, 0.92);
    g.fillCircle(ax + 4, ay, 4.2);
    g.fillRect(ax + 7, ay - 2.2, 16, 4.4);
    // Winged jade-silver crossguard
    g.fillStyle(full ? 0xfef08a : 0x5eead4, 0.98);
    g.fillPoints(
      [
        new Phaser.Geom.Point(ax + 24, ay - 10),
        new Phaser.Geom.Point(ax + 31, ay - 4),
        new Phaser.Geom.Point(ax + 31, ay + 4),
        new Phaser.Geom.Point(ax + 24, ay + 10),
        new Phaser.Geom.Point(ax + 21, ay + 4),
        new Phaser.Geom.Point(ax + 21, ay - 4),
      ],
      true
    );

    // Tapered horizontal blade silhouette (x = ax+31 .. ax+216)
    const bladeStart = ax + 31;
    const bladeLen = 185;
    const bladeTip = bladeStart + bladeLen;
    g.fillStyle(0x0b1729, 0.9);
    g.fillPoints(
      [
        new Phaser.Geom.Point(bladeStart, ay - 4.8),
        new Phaser.Geom.Point(bladeTip - 18, ay - 4.2),
        new Phaser.Geom.Point(bladeTip, ay),
        new Phaser.Geom.Point(bladeTip - 18, ay + 4.2),
        new Phaser.Geom.Point(bladeStart, ay + 4.8),
      ],
      true
    );

    // Progressive blade energy fill from guard to tip
    if (ratio > 0) {
      const fillX = bladeStart + bladeLen * ratio;
      const tipCut = Math.min(fillX, bladeTip - 16);
      const pts: Phaser.Geom.Point[] = [
        new Phaser.Geom.Point(bladeStart, ay - 3.6),
        new Phaser.Geom.Point(tipCut, ay - 3.2),
      ];
      if (fillX > bladeTip - 16) {
        const tipFrac = (fillX - (bladeTip - 16)) / 16;
        pts.push(new Phaser.Geom.Point(fillX, ay - 3.2 * (1 - tipFrac)));
        pts.push(new Phaser.Geom.Point(fillX, ay + 3.2 * (1 - tipFrac)));
      }
      pts.push(new Phaser.Geom.Point(tipCut, ay + 3.2));
      pts.push(new Phaser.Geom.Point(bladeStart, ay + 3.6));

      g.fillStyle(full ? 0x5eead4 : special.color, 0.96);
      g.fillPoints(pts, true);
      // Center white glowing spine
      g.lineStyle(1.6, 0xffffff, full ? 0.98 : 0.72);
      g.lineBetween(bladeStart + 2, ay, Math.max(bladeStart + 4, fillX - 4), ay);
    }

    // Crisp outer jade blade rim
    g.lineStyle(1.4, full ? 0xfef08a : 0x5eead4, full ? 1 : 0.82);
    g.strokePoints(
      [
        new Phaser.Geom.Point(bladeStart, ay - 4.8),
        new Phaser.Geom.Point(bladeTip - 18, ay - 4.2),
        new Phaser.Geom.Point(bladeTip, ay),
        new Phaser.Geom.Point(bladeTip - 18, ay + 4.2),
        new Phaser.Geom.Point(bladeStart, ay + 4.8),
      ],
      true,
      true
    );
  }

  private showBanner(msg: string): void {
    this.tweens.killTweensOf(this.bannerText);
    this.bannerText.setText(msg).setAlpha(1).setScale(1.1);
    this.tweens.add({
      targets: this.bannerText,
      scale: 1,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
    });
  }

  private ensureCutinGradientTexture(bgColor: string, textSide: 'left' | 'right'): string {
    const key = `cutin_grad_${bgColor.replace('#', '')}_${textSide}`;
    if (this.textures.exists(key)) return key;

    const canvasTex = this.textures.createCanvas(key, 256, 8);
    if (canvasTex) {
      const col = Phaser.Display.Color.HexStringToColor(bgColor);
      const c2d = canvasTex.getContext();
      const grad =
        textSide === 'left'
          ? c2d.createLinearGradient(0, 0, 256, 0)
          : c2d.createLinearGradient(256, 0, 0, 0);

      grad.addColorStop(0.0, `rgba(${col.red},${col.green},${col.blue},1.0)`);
      grad.addColorStop(0.24, `rgba(${col.red},${col.green},${col.blue},0.96)`);
      grad.addColorStop(0.42, `rgba(${col.red},${col.green},${col.blue},0.42)`);
      grad.addColorStop(0.58, `rgba(${col.red},${col.green},${col.blue},0.08)`);
      grad.addColorStop(0.68, `rgba(${col.red},${col.green},${col.blue},0)`);
      grad.addColorStop(1.0, `rgba(${col.red},${col.green},${col.blue},0)`);

      c2d.fillStyle = grad;
      c2d.fillRect(0, 0, 256, 8);
      canvasTex.refresh();
    }

    return key;
  }

  private showUltCutIn(payload: CutinPayload): void {
    this.activeCutinCleanup?.();
    this.activeCutinCleanup = null;

    const { title, subtitle, textureKey, theme } = payload;
    const motion = theme.motion ?? { preset: 'none' as const };
    const durationMs = motion.durationMs ?? 1020;
    const fadeOutMs = motion.fadeOutMs ?? 240;
    const startScale = motion.startScale ?? 1.0;
    const endScale = motion.endScale ?? 1.0;
    const panX = motion.panX ?? 0;

    const lsz = getLogicalHudSize(this);
    const w = lsz.width;
    const h = lsz.height;
    const cy = Math.round(h * 0.45);
    const bandH = Math.round(Phaser.Math.Clamp(h * 0.44, 240, 320));
    const vpScale = Math.min(1, h / 640);

    const bgNum = hexToNumber(theme.bgColor);
    const topNum = hexToNumber(theme.topLineColor);
    const botNum = hexToNumber(theme.bottomLineColor);

    let cleanedUp = false;
    const timers: Phaser.Time.TimerEvent[] = [];
    const trackTimer = (delay: number, cb: () => void) => {
      const t = this.time.delayedCall(delay, () => {
        if (!cleanedUp && this.scene.isActive()) cb();
      });
      timers.push(t);
      return t;
    };

    const bandContainer = this.add.container(-w, 0).setDepth(50);
    const overflowContainer = this.add.container(0, 0).setDepth(52).setAlpha(0);

    // Fullscreen dark dramatic backdrop + initial high-contrast impact flash
    const fullDim = this.add.rectangle(w / 2, h / 2, w + 120, h + 120, 0x020617, 0.62);
    const impactFlash = this.add
      .rectangle(w / 2, h / 2, w + 120, h + 120, topNum, 0.34)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: impactFlash,
      alpha: 0,
      duration: 135,
      ease: 'Cubic.easeOut',
    });

    const slantY = 26;
    const bg = this.add.rectangle(w / 2, cy, w + 140, bandH + 64, bgNum, 0.96);
    const bandItems: Phaser.GameObjects.GameObject[] = [fullDim, bg, impactFlash];

    let maskGfx: Phaser.GameObjects.Graphics | null = this.make.graphics({});
    maskGfx.fillStyle(0xffffff);
    maskGfx.fillPoints(
      [
        new Phaser.Geom.Point(-40, cy - bandH / 2 + slantY),
        new Phaser.Geom.Point(w + 40, cy - bandH / 2 - slantY),
        new Phaser.Geom.Point(w + 40, cy + bandH / 2 - slantY),
        new Phaser.Geom.Point(-40, cy + bandH / 2 + slantY),
      ],
      true
    );
    const bandMask = maskGfx.createGeometryMask();
    bg.setMask(bandMask);

    const isLeftText = theme.textSide === 'left';
    const heightScale = bandH / 360;
    const coverScale = (w + Math.abs(panX) * 2 + 16) / 1280;

    // Layer 0 (Deep Counter-Parallax Faction Emblem Ring behind portrait)
    const emblemKey = theme.emblemKey;
    let bgEmblem: Phaser.GameObjects.Image | null = null;
    if (emblemKey && this.textures.exists(emblemKey)) {
      const emSrc = this.textures.get(emblemKey).getSourceImage() as { width?: number };
      const emSrcW = emSrc?.width || 512;
      const emX = isLeftText ? w * 0.26 : w * 0.74;
      bgEmblem = this.add
        .image(emX - panX * 0.6, cy, emblemKey)
        .setScale((bandH / emSrcW) * 1.38)
        .setAlpha(0.32)
        .setMask(bandMask);
      bandItems.push(bgEmblem);
      this.tweens.add({
        targets: bgEmblem,
        x: emX + panX * 0.45,
        angle: isLeftText ? 55 : -45,
        duration: Math.max(500, durationMs),
        ease: 'Sine.easeOut',
      });
    }

    // Layer 1 (Midground Hero Subject Layer)
    let art: Phaser.GameObjects.Image | null = null;
    let baseArtScale = 1;
    let artEndX = w / 2 + panX;
    if (this.textures.exists(textureKey)) {
      baseArtScale = Math.min(coverScale, heightScale * 1.12);
      const displayedEndW = 1280 * baseArtScale * endScale;
      artEndX = isLeftText
        ? Math.max(w / 2, w - displayedEndW / 2 + Math.abs(panX) + 6)
        : Math.min(w / 2, displayedEndW / 2 - Math.abs(panX) - 6);
      const artStartX = artEndX - panX * 1.35;
      art = this.add.image(artStartX, cy, textureKey);
      art.setScale(baseArtScale * Math.max(startScale, 1.11));
      art.setMask(bandMask);
      bandItems.push(art);
    }

    // Pre-wired optional muted MP4 clip slot (safe fallback to layered motion if uncached)
    let videoObj: Phaser.GameObjects.Video | null = null;
    if (payload.videoKey && this.cache.video.exists(payload.videoKey)) {
      videoObj = this.add.video(w / 2, cy, payload.videoKey);
      videoObj.setMute(true);
      if (videoObj.video) {
        videoObj.video.muted = true;
        videoObj.video.playsInline = true;
        videoObj.video.setAttribute('playsinline', 'true');
      }
      videoObj.setScale(Math.max(w / 960, bandH / 270));
      videoObj.setMask(bandMask);
      videoObj.play(false);
      bandItems.push(videoObj);
    }

    const textX = Math.round(w * (isLeftText ? 0.26 : 0.72));
    const gradKey = this.ensureCutinGradientTexture(theme.bgColor, theme.textSide);
    const scrim = this.add.image(w / 2, cy, gradKey).setDisplaySize(w + 80, bandH);
    bandItems.push(scrim);

    const slantRad = Math.atan2(-slantY * 2, w + 80);
    const lineThick = isLeftText ? 6 : 4.5;
    const topLine = this.add
      .rectangle(w / 2, cy - bandH / 2, w + 120, lineThick, topNum, 1)
      .setRotation(slantRad)
      .setScale(0.15, 1);
    const botLine = this.add
      .rectangle(w / 2, cy + bandH / 2, w + 120, lineThick, botNum, 1)
      .setRotation(slantRad)
      .setScale(0.15, 1);
    // Secondary parallax speed-lines Layer inside cut-in band
    const speedLinesGfx = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setMask(bandMask);
    for (let s = 0; s < 9; s++) {
      const ly = cy - bandH * 0.42 + (s / 8) * bandH * 0.84;
      const lx = isLeftText ? w * (0.04 + (s % 3) * 0.08) : w * (0.54 + (s % 3) * 0.08);
      const lw = 140 + (s % 4) * 75;
      speedLinesGfx.lineStyle(s % 2 === 0 ? 2.2 : 1.2, s % 2 === 0 ? topNum : botNum, 0.34);
      speedLinesGfx.lineBetween(lx, ly, lx + lw, ly + Math.tan(slantRad) * lw);
    }
    bandItems.push(speedLinesGfx);
    bandItems.push(topLine, botLine);

    const titleText = this.add
      .text(textX, cy - 16, title, {
        fontFamily: FONT_TITLE,
        fontSize: `${Math.round((isLeftText ? 36 : 40) * Math.max(0.84, vpScale + 0.16))}px`,
        fontStyle: 'bold',
        color: theme.titleColor,
        stroke: theme.strokeColor,
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScale(1.16)
      .setShadow(0, 4, '#000000', 10, true, true);

    const subText = this.add
      .text(textX, cy + 32, subtitle, {
        fontFamily: FONT_UI,
        fontSize: `${Math.round((isLeftText ? 16 : 18) * Math.max(0.84, vpScale + 0.14))}px`,
        color: theme.subtitleColor,
        stroke: theme.strokeColor,
        strokeThickness: 5,
        letterSpacing: isLeftText ? 2 : 3,
        wordWrap: { width: Math.round(w * 0.44), useAdvancedWrap: true },
        align: 'center',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#000000', 8, true, true);

    bandItems.push(titleText, subText);
    bandContainer.add(bandItems);

    // Layer 2 (Unmasked 3D Overflow Foreground Weapon/Card/Petal Layer + Specular Star Glint)
    const fgKey = payload.foregroundKey ?? motion.foregroundKey;
    if (fgKey && this.textures.exists(fgKey)) {
      const baseFgScale = art ? baseArtScale : Math.max(w / 1280, bandH / 360);
      const fgStartX = (art ? artEndX : w / 2) + (isLeftText ? 28 : -28);
      const fgEndX = (art ? artEndX : w / 2) + (isLeftText ? -18 : 18);
      const fgImg = this.add
        .image(fgStartX, cy + 4, fgKey)
        .setScale(baseFgScale * 1.05);
      overflowContainer.add(fgImg);
      this.tweens.add({
        targets: fgImg,
        x: fgEndX,
        y: cy - 7,
        scale: baseFgScale * 1.13,
        duration: Math.max(420, durationMs - fadeOutMs),
        ease: 'Cubic.easeOut',
      });
    }

    // Crisp 4-point anime eye/blade specular star flare on impact settle
    const glintX = isLeftText ? w * 0.72 : w * 0.28;
    const glintY = cy - bandH * 0.12;
    const glintGfx = this.add.graphics({ x: glintX, y: glintY }).setBlendMode(Phaser.BlendModes.ADD);
    glintGfx.fillStyle(topNum, 0.55);
    glintGfx.fillCircle(0, 0, 18);
    glintGfx.fillStyle(0xffffff, 0.98);
    glintGfx.fillPoints(
      [
        new Phaser.Geom.Point(0, -44),
        new Phaser.Geom.Point(5, -5),
        new Phaser.Geom.Point(56, 0),
        new Phaser.Geom.Point(5, 5),
        new Phaser.Geom.Point(0, 44),
        new Phaser.Geom.Point(-5, 5),
        new Phaser.Geom.Point(-56, 0),
        new Phaser.Geom.Point(-5, -5),
      ],
      true
    );
    glintGfx.setScale(0.15).setRotation(0.22);
    overflowContainer.add(glintGfx);
    this.tweens.add({
      targets: glintGfx,
      scale: 1.15,
      rotation: 0.68,
      alpha: 0,
      delay: 90,
      duration: 420,
      ease: 'Cubic.easeOut',
    });

    const phase2Key = payload.phase2TextureKey;
    const hasPhase2 = Boolean(art && phase2Key && this.textures.exists(phase2Key));
    const phase2Delay = payload.phase2DelayMs ?? 420;
    const settleDelay = Math.max(80, phase2Delay - 180);

    const focusX = w * (isLeftText ? 0.69 : 0.31);
    const activeMs = Math.max(
      450,
      durationMs - 180 - fadeOutMs,
      hasPhase2 ? settleDelay + 360 : 0
    );

    const spawnPresetOverflow = () => {
      if (motion.preset === 'sword_manifest') {
        // Two slender zero-blur cyan-gold outer-border light streaks + 8 drifting edge motes (never touching portrait!)
        const edgeGfx = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
        overflowContainer.add(edgeGfx);
        const streakState = { t: 0 };
        this.tweens.add({
          targets: streakState,
          t: 1,
          duration: Math.max(360, activeMs + 120),
          onUpdate: () => {
            if (cleanedUp || !edgeGfx.active) return;
            edgeGfx.clear();
            const p = streakState.t;
            const span = w * (0.28 + p * 0.42);
            const alpha = Math.sin(Math.min(1, p) * Math.PI) * 0.85;
            const topY = cy - bandH * 0.5 - 8;
            const botY = cy + bandH * 0.5 + 8;
            // Upper outer cyan streak
            edgeGfx.lineStyle(4, topNum, alpha * 0.42);
            edgeGfx.lineBetween(focusX - span * 0.45, topY, focusX + span * 0.72, topY - 10);
            edgeGfx.lineStyle(1.5, 0xffffff, alpha * 0.9);
            edgeGfx.lineBetween(focusX - span * 0.45, topY, focusX + span * 0.72, topY - 10);
            // Lower outer gold streak
            edgeGfx.lineStyle(4, botNum, alpha * 0.42);
            edgeGfx.lineBetween(focusX - span * 0.55, botY, focusX + span * 0.65, botY + 8);
            edgeGfx.lineStyle(1.5, 0xffffff, alpha * 0.9);
            edgeGfx.lineBetween(focusX - span * 0.55, botY, focusX + span * 0.65, botY + 8);
          },
        });

        for (let m = 0; m < 8; m++) {
          const isTop = m % 2 === 0;
          const mx = focusX + (m - 3.5) * (54 * vpScale + 18);
          const my = isTop ? cy - bandH * 0.5 - 6 : cy + bandH * 0.5 + 6;
          const moteColor = m % 3 === 0 ? 0xfef08a : m % 2 === 0 ? 0x5eead4 : 0xffffff;
          const mote = this.add
            .rectangle(mx, my, 5, 5, moteColor, 0.9)
            .setRotation(Math.PI / 4)
            .setBlendMode(Phaser.BlendModes.ADD);
          overflowContainer.add(mote);
          this.tweens.add({
            targets: mote,
            y: my + (isTop ? -1 : 1) * Phaser.Math.Between(18, 44),
            x: mx + Phaser.Math.Between(-28, 36),
            alpha: 0,
            scale: 0.4,
            duration: activeMs + 140,
            delay: m * 42,
            ease: 'Quad.easeOut',
          });
        }
      } else if (motion.preset === 'carnival_stage') {
        // Outer-border rose/gold accent edge streaks + 10 small corner/edge confetti away from portrait
        const edgeGfx = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
        overflowContainer.add(edgeGfx);
        const streakState = { t: 0 };
        this.tweens.add({
          targets: streakState,
          t: 1,
          duration: Math.max(360, activeMs + 120),
          onUpdate: () => {
            if (cleanedUp || !edgeGfx.active) return;
            edgeGfx.clear();
            const p = streakState.t;
            const span = w * (0.26 + p * 0.44);
            const alpha = Math.sin(Math.min(1, p) * Math.PI) * 0.85;
            const topY = cy - bandH * 0.5 - 8;
            const botY = cy + bandH * 0.5 + 8;
            edgeGfx.lineStyle(4, topNum, alpha * 0.45);
            edgeGfx.lineBetween(w * 0.5 - span * 0.65, topY, w * 0.5 + span * 0.5, topY - 6);
            edgeGfx.lineStyle(1.5, 0xffffff, alpha * 0.85);
            edgeGfx.lineBetween(w * 0.5 - span * 0.65, topY, w * 0.5 + span * 0.5, topY - 6);
            edgeGfx.lineStyle(4, botNum, alpha * 0.45);
            edgeGfx.lineBetween(w * 0.5 - span * 0.5, botY, w * 0.5 + span * 0.65, botY + 6);
            edgeGfx.lineStyle(1.5, 0xffffff, alpha * 0.85);
            edgeGfx.lineBetween(w * 0.5 - span * 0.5, botY, w * 0.5 + span * 0.65, botY + 6);
          },
        });

        const confColors = [0xfb7185, 0xfacc15, 0xffffff, 0x38bdf8];
        for (let c = 0; c < 10; c++) {
          const isTop = c % 2 === 0;
          // Concentrate strictly around left text margin & far right margin outside top/bottom borders
          const onFarRight = c >= 7;
          const sx = onFarRight
            ? w * Phaser.Math.FloatBetween(0.84, 0.95)
            : w * Phaser.Math.FloatBetween(0.08, 0.42);
          const sy = isTop ? cy - bandH * 0.5 - 6 : cy + bandH * 0.5 + 6;
          const piece = this.add
            .rectangle(sx, sy, 7, 11, confColors[c % confColors.length], 0.92)
            .setRotation(Phaser.Math.FloatBetween(0, Math.PI));
          overflowContainer.add(piece);
          this.tweens.add({
            targets: piece,
            x: sx + Phaser.Math.Between(-50, 50),
            y: sy + (isTop ? -1 : 1) * Phaser.Math.Between(18, 46),
            angle: Phaser.Math.Between(-240, 240),
            alpha: 0,
            duration: activeMs + 140,
            delay: c * 36,
            ease: 'Quad.easeOut',
          });
        }
      } else if (motion.preset === 'crimson_unravel') {
        // Outer crimson threads + horizontal edge cut accent framing Chisa without obscuring her face
        const gfx = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
        overflowContainer.add(gfx);
        const state = { tighten: 0 };
        this.tweens.add({
          targets: state,
          tighten: 1,
          duration: Math.max(360, activeMs),
          onUpdate: () => {
            if (cleanedUp || !gfx.active) return;
            gfx.clear();
            const tighten = state.tighten;
            const spanY = bandH * 0.84;
            for (let i = 0; i < 6; i++) {
              const t = i / 5;
              const x1 = w * (0.06 + t * 0.48);
              const y1 = cy - spanY + (i % 2) * 20;
              const x2 = x1 + (0.28 - t * 0.18) * w * (1 - tighten * 0.25);
              const y2 = cy + spanY - (i % 2) * 20;
              gfx.lineStyle(3.5, topNum, 0.35);
              gfx.lineBetween(x1, y1, x2, y2);
              gfx.lineStyle(1.2, 0xffffff, 0.8);
              gfx.lineBetween(x1, y1, x2, y2);
            }
          },
        });
        trackTimer(Math.max(180, activeMs - 140), () => {
          const flashLine = this.add
            .rectangle(w / 2, cy - bandH * 0.5 - 4, w + 40, 4, 0xffffff, 0.9)
            .setBlendMode(Phaser.BlendModes.ADD);
          overflowContainer.add(flashLine);
          this.tweens.add({
            targets: flashLine,
            scaleY: 0.1,
            alpha: 0,
            duration: 220,
            ease: 'Quad.easeOut',
          });
        });
      }
    };

    const cleanupAll = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      timers.forEach((t) => t.remove(false));
      timers.length = 0;
      this.tweens.killTweensOf(bandContainer);
      this.tweens.killTweensOf(overflowContainer);
      if (art) this.tweens.killTweensOf(art);
      this.tweens.killTweensOf([topLine, botLine, titleText]);
      if (videoObj) {
        try {
          videoObj.stop();
        } catch {
          // ignore video cleanup errors
        }
      }
      if (bandContainer.scene) bandContainer.destroy(true);
      if (overflowContainer.scene) overflowContainer.destroy(true);
      if (maskGfx) {
        maskGfx.destroy();
        maskGfx = null;
      }
      if (this.activeCutinCleanup === cleanupAll) {
        this.activeCutinCleanup = null;
      }
    };
    this.activeCutinCleanup = cleanupAll;

    // Slide-in banner (180ms), camera pull-back + unmasked overflow VFX, then smooth cross-fade handoff
    this.tweens.add({
      targets: bandContainer,
      x: 0,
      duration: 180,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (cleanedUp || !this.scene.isActive()) return;
        this.tweens.add({ targets: [topLine, botLine], scaleX: 1, duration: 220, ease: 'Cubic.easeOut' });
        this.tweens.add({ targets: titleText, scale: 1, duration: 220, ease: 'Back.easeOut' });

        if (art) {
          this.tweens.add({
            targets: art,
            scale: baseArtScale * endScale,
            x: artEndX,
            duration: Math.max(350, activeMs + fadeOutMs * 0.5),
            ease: 'Cubic.easeOut',
          });
        }

        if (hasPhase2 && art && phase2Key) {
          const cutinArt = art;
          const phase2TargetKey = phase2Key;
          trackTimer(settleDelay, () => {
            if (cleanedUp || !this.scene.isActive() || !cutinArt.active) return;
            this.tweens.killTweensOf(cutinArt);
            cutinArt.setTexture(phase2TargetKey);
            const curScale = cutinArt.scaleX;
            cutinArt.setScale(curScale * 1.035);
            this.tweens.add({
              targets: cutinArt,
              scale: baseArtScale * endScale,
              x: artEndX,
              duration: Math.max(260, activeMs - settleDelay + fadeOutMs * 0.5),
              ease: 'Cubic.easeOut',
            });

            const flashRect = this.add
              .rectangle(w / 2, cy, w + 80, bandH, 0xe0f2fe, 0.28)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setMask(bandMask);
            const artIdx = bandContainer.getIndex(cutinArt);
            bandContainer.addAt(flashRect, artIdx >= 0 ? artIdx + 1 : bandContainer.length);
            this.tweens.add({
              targets: flashRect,
              alpha: 0,
              duration: 150,
              ease: 'Cubic.easeOut',
              onComplete: () => {
                if (flashRect.scene) flashRect.destroy();
              },
            });
          });
        }

        overflowContainer.setAlpha(1);
        spawnPresetOverflow();

        trackTimer(activeMs, () => {
          this.tweens.add({
            targets: [bandContainer, overflowContainer],
            alpha: 0,
            duration: fadeOutMs,
            ease: 'Cubic.easeIn',
            onComplete: cleanupAll,
          });
        });
      },
    });
  }

  private createBossTacticalBar(): void {
    const panelW = this.bossBarInnerW + 28;
    const panelH = 56;
    this.bossBarContainer = this.add.container(640, 42).setDepth(32).setVisible(false);

    const frame = this.add.graphics();
    frame.fillStyle(0x020617, 0.9);
    frame.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 10);
    frame.lineStyle(2.2, 0xfacc15, 0.92);
    frame.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 10);
    frame.lineStyle(1.1, 0x5eead4, 0.55);
    frame.strokeRoundedRect(-panelW / 2 + 3, -panelH / 2 + 3, panelW - 6, panelH - 6, 7);

    const leftX = -this.bossBarInnerW / 2;
    this.bossNameText = this.add
      .text(leftX, -18, '天傀劫煞 · 無瑕的末途', {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#020617',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5);

    this.bossPhaseBadge = this.add
      .text(this.bossBarInnerW / 2 - 88, -18, 'P1', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#99f6e4',
      })
      .setOrigin(1, 0.5);

    this.bossHpText = this.add
      .text(this.bossBarInnerW / 2, -18, '3200 / 3200', {
        fontFamily: FONT_DISPLAY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(1, 0.5);

    const hpBg = this.add
      .rectangle(0, 2, this.bossBarInnerW, 12, 0x0f172a, 0.95)
      .setStrokeStyle(1, 0x475569, 0.9);
    this.bossHpFill = this.add
      .rectangle(leftX, 2, this.bossBarInnerW, 10, 0xf43f5e, 1)
      .setOrigin(0, 0.5);

    // 50% P2 phase threshold notch
    const p2Notch = this.add.rectangle(0, 2, 2, 14, 0xfacc15, 0.95);

    const toughBg = this.add
      .rectangle(0, 15, this.bossBarInnerW, 6, 0x0f172a, 0.95)
      .setStrokeStyle(1, 0x334155, 0.85);
    this.bossToughFill = this.add
      .rectangle(leftX, 15, this.bossBarInnerW, 5, 0xfbbf24, 1)
      .setOrigin(0, 0.5);

    this.bossBarContainer.add([
      frame,
      this.bossNameText,
      this.bossPhaseBadge,
      this.bossHpText,
      hpBg,
      this.bossHpFill,
      p2Notch,
      toughBg,
      this.bossToughFill,
    ]);
  }

  private clearActiveCeremony(): void {
    this.activeCeremonyCleanup?.();
    this.activeCeremonyCleanup = null;
  }

  private showStageIntro(payload: StageIntroPayload): void {
    this.clearActiveCeremony();

    const lsz = getLogicalHudSize(this);
    const w = lsz.width;
    const h = lsz.height;
    const accent = payload.accentColor ?? FUSION_COLORS.cyan;
    const accentHex = `#${accent.toString(16).padStart(6, '0')}`;
    const cx = w / 2;
    const cy = Math.round(h * 0.27);
    const ruleSpan = Math.min(440, Math.round(w * 0.44));

    const container = this.add.container(cx, cy).setDepth(36).setAlpha(0);

    const panelG = this.add.graphics();
    panelG.fillStyle(0x040916, 0.72);
    panelG.fillRoundedRect(-ruleSpan * 0.56, -42, ruleSpan * 1.12, 84, 12);
    panelG.lineStyle(1.6, accent, 0.9);
    panelG.lineBetween(-ruleSpan * 0.5, -24, -18, -24);
    panelG.lineBetween(18, -24, ruleSpan * 0.5, -24);
    panelG.lineStyle(1.4, FUSION_COLORS.gold, 0.85);
    panelG.lineBetween(-ruleSpan * 0.44, 28, ruleSpan * 0.44, 28);

    // Center Mengzhou diamond ornament
    panelG.fillStyle(FUSION_COLORS.goldBright, 0.96);
    panelG.fillPoints(
      [
        new Phaser.Geom.Point(0, -31),
        new Phaser.Geom.Point(8, -24),
        new Phaser.Geom.Point(0, -17),
        new Phaser.Geom.Point(-8, -24),
      ],
      true
    );

    const eyebrow = this.add
      .text(0, -34, 'STAGE BRIEFING · 戰域展開', {
        fontFamily: FONT_MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fef08a',
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    const title = this.add
      .text(0, -2, payload.title, {
        fontFamily: FONT_TITLE,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#030712',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#020617', 6, false, true);

    const sub = this.add
      .text(0, 22, payload.subtitle, {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: accentHex,
        stroke: '#030712',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    container.add([panelG, eyebrow, title, sub]);
    container.setScale(0.86, 0.94);

    let disposed = false;
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      this.tweens.killTweensOf(container);
      container.destroy(true);
    };
    this.activeCeremonyCleanup = cleanup;

    this.tweens.add({
      targets: container,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (disposed || !this.scene.isActive()) return;
        this.tweens.add({
          targets: container,
          alpha: 0,
          y: cy - 10,
          delay: 980,
          duration: 320,
          ease: 'Quad.easeIn',
          onComplete: () => {
            cleanup();
            if (this.activeCeremonyCleanup === cleanup) {
              this.activeCeremonyCleanup = null;
            }
          },
        });
      },
    });
  }

  private showWaveCard(payload: WaveCardPayload): void {
    this.clearActiveCeremony();

    const lsz = getLogicalHudSize(this);
    const w = lsz.width;
    const { top } = this.getSafeInsets(lsz.height);
    const cx = Math.round(w / 2);
    const targetY = Math.round(top + 56);
    const plaqueW = Math.min(430, Math.round(w * 0.46));

    const container = this.add.container(cx, targetY - 14).setDepth(35).setAlpha(0);

    const bg = this.add.graphics();
    drawChamferedRect(
      bg,
      0,
      0,
      plaqueW,
      58,
      12,
      0x060d1c,
      0.9,
      FUSION_COLORS.cyan,
      0.86,
      1.6
    );
    bg.lineStyle(1, FUSION_COLORS.gold, 0.55);
    bg.lineBetween(-plaqueW * 0.44, -22, plaqueW * 0.44, -22);

    const badgeText = `WAVE ${String(payload.waveIndex).padStart(2, '0')} / ${String(payload.totalWaves).padStart(2, '0')}`;
    const pill = this.add
      .text(-plaqueW * 0.44, -12, badgeText, {
        fontFamily: FONT_MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#07101f',
        backgroundColor: '#5eead4',
        padding: { x: 7, y: 2 },
      })
      .setOrigin(0, 0.5);

    const title = this.add
      .text(-plaqueW * 0.44 + 108, -12, payload.title, {
        fontFamily: FONT_TITLE,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#020617',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5);

    const sub = this.add
      .text(0, 14, payload.subtitle, {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#cbd5e1',
        maxLines: 1,
      })
      .setOrigin(0.5);

    container.add([bg, pill, title, sub]);

    let disposed = false;
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      this.tweens.killTweensOf(container);
      container.destroy(true);
    };
    this.activeCeremonyCleanup = cleanup;

    this.tweens.add({
      targets: container,
      alpha: 1,
      y: targetY,
      duration: 210,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (disposed || !this.scene.isActive()) return;
        this.tweens.add({
          targets: container,
          alpha: 0,
          y: targetY - 10,
          delay: 1220,
          duration: 260,
          ease: 'Quad.easeIn',
          onComplete: () => {
            cleanup();
            if (this.activeCeremonyCleanup === cleanup) {
              this.activeCeremonyCleanup = null;
            }
          },
        });
      },
    });
  }

  private showWaveClear(payload: WaveClearPayload): void {
    this.clearActiveCeremony();

    const lsz = getLogicalHudSize(this);
    const w = lsz.width;
    const h = lsz.height;
    const cx = Math.round(w / 2);
    const cy = Math.round(h * 0.31);

    const container = this.add.container(cx, cy).setDepth(36).setAlpha(0).setScale(1.18);

    const g = this.add.graphics();
    const span = Math.min(390, Math.round(w * 0.4));
    g.fillStyle(0x040916, 0.72);
    g.fillRoundedRect(-span * 0.55, -24, span * 1.1, 48, 10);
    g.lineStyle(2, FUSION_COLORS.goldBright, 0.92);
    g.lineBetween(-span * 0.52, -20, span * 0.52, -20);
    g.lineBetween(-span * 0.52, 20, span * 0.52, 20);

    const label = payload.isBossWave
      ? '✦ BOSS VANQUISHED · 首領討伐 ✦'
      : `✦ WAVE ${String(payload.waveIndex).padStart(2, '0')} CLEARED · 區域肅清 ✦`;

    const txt = this.add
      .text(0, 0, label, {
        fontFamily: FONT_DISPLAY,
        fontSize: '20px',
        fontStyle: 'bold italic',
        color: '#fef08a',
        stroke: '#030712',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#020617', 6, false, true);

    container.add([g, txt]);

    let disposed = false;
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      this.tweens.killTweensOf(container);
      container.destroy(true);
    };
    this.activeCeremonyCleanup = cleanup;

    this.tweens.add({
      targets: container,
      alpha: 1,
      scale: 1,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (disposed || !this.scene.isActive()) return;
        this.tweens.add({
          targets: container,
          alpha: 0,
          y: cy - 12,
          delay: payload.isBossWave ? 1050 : 720,
          duration: 260,
          ease: 'Quad.easeIn',
          onComplete: () => {
            cleanup();
            if (this.activeCeremonyCleanup === cleanup) {
              this.activeCeremonyCleanup = null;
            }
          },
        });
      },
    });
  }
}
