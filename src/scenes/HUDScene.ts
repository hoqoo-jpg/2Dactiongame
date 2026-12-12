import Phaser from 'phaser';
import { ActionName } from '../input/InputManager';
import { CutinPayload, HudSnapshot, hexToNumber } from '../characters/types';
import { MobileTestDrawer } from './MobileTestDrawer';

interface ActionButtonRef {
  action: ActionName;
  offsetX: number;
  offsetY: number;
  baseColor: number;
  circle: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  subLabel: Phaser.GameObjects.Text;
  pointerId: number | null;
}

export class HUDScene extends Phaser.Scene {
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

  // Right-edge thumb Tag-Switch card + standby HP micro bar
  private switchBtnBg!: Phaser.GameObjects.Rectangle;
  private switchBtnLabel!: Phaser.GameObjects.Text;
  private switchBtnSub!: Phaser.GameObjects.Text;
  private switchHpBg!: Phaser.GameObjects.Rectangle;
  private switchHpFill!: Phaser.GameObjects.Rectangle;

  private comboText!: Phaser.GameObjects.Text;
  private controlsHint!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;
  private liveBorder!: Phaser.GameObjects.Rectangle;
  private livePill!: Phaser.GameObjects.Text;
  private pkBg!: Phaser.GameObjects.Rectangle;
  private pkLeftFill!: Phaser.GameObjects.Rectangle;
  private pkRightFill!: Phaser.GameObjects.Rectangle;
  private pkLeftText!: Phaser.GameObjects.Text;
  private pkRightText!: Phaser.GameObjects.Text;

  // Top-right mobile compact wave status + collapsible test drawer trigger
  private wavePillBg!: Phaser.GameObjects.Rectangle;
  private wavePillTitle!: Phaser.GameObjects.Text;
  private wavePillSub!: Phaser.GameObjects.Text;
  private testBtnBg!: Phaser.GameObjects.Rectangle;
  private testBtnLabel!: Phaser.GameObjects.Text;
  private testDrawer!: MobileTestDrawer;

  private joyBase!: Phaser.GameObjects.Arc;
  private joyThumb!: Phaser.GameObjects.Arc;
  private joyLeftHint!: Phaser.GameObjects.Text;
  private joyRightHint!: Phaser.GameObjects.Text;
  private leftZone!: Phaser.GameObjects.Zone;
  private joyPointerId: number | null = null;
  private joyDefaultX = 160;
  private joyDefaultY = 575;
  private joyOriginX = 160;
  private joyOriginY = 575;
  private readonly joyRadius = 72;

  private buttons: ActionButtonRef[] = [];
  private activeCutinCleanup: (() => void) | null = null;

  constructor() {
    super('HUDScene');
  }

  create(): void {
    this.input.addPointer(3);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.activeCutinCleanup?.();
      this.activeCutinCleanup = null;
    });

    // Top-left HP & ULT Energy
    this.hpBg = this.add.rectangle(180, 38, 300, 16, 0x0b0d14, 0.85).setStrokeStyle(2, 0x4a5568);
    this.hpFill = this.add.rectangle(32, 38, 296, 12, 0x06d6a0).setOrigin(0, 0.5);
    this.hpText = this.add.text(36, 16, '清宵  HP 1000 / 1000', {
      fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#f4f1ea',
    });

    this.energyBg = this.add.rectangle(160, 62, 260, 12, 0x0b0d14, 0.85).setStrokeStyle(2, 0x4a5568);
    this.energyFill = this.add.rectangle(32, 62, 0, 8, 0xffd166).setOrigin(0, 0.5);
    this.energyText = this.add.text(36, 71, '共鳴能量 45 / 100', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#ffd166',
    });

    // Dual resource bars
    this.qinBg = this.add.rectangle(0, 0, 124, 10, 0x0b0d14, 0.85).setStrokeStyle(1.5, 0xfef08a, 0.7);
    this.qinFill = this.add.rectangle(0, 0, 0, 6, 0xfef08a).setOrigin(0, 0.5);
    this.qinText = this.add.text(0, 0, '', {
      fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
      fontSize: '11px',
      color: '#fef08a',
    });

    this.soulBg = this.add.rectangle(0, 0, 124, 10, 0x0b0d14, 0.85).setStrokeStyle(1.5, 0x5eead4, 0.7);
    this.soulFill = this.add.rectangle(0, 0, 0, 6, 0x5eead4).setOrigin(0, 0.5);
    this.soulText = this.add.text(0, 0, '', {
      fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
      fontSize: '11px',
      color: '#5eead4',
    });

    // Special mode gauge
    this.intentBg = this.add
      .rectangle(0, 0, 260, 12, 0x0b0d14, 0.9)
      .setStrokeStyle(2, 0xfef08a, 0.95)
      .setVisible(false);
    this.intentFill = this.add.rectangle(0, 0, 0, 8, 0x38bdf8).setOrigin(0, 0.5).setVisible(false);
    this.intentText = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fef08a',
      })
      .setVisible(false);

    this.tianQingBadge = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#7dd3fc',
        backgroundColor: '#0c233a',
        padding: { x: 6, y: 2 },
      })
      .setVisible(false);

    this.outroBadge = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fef08a',
        backgroundColor: '#2d1424',
        padding: { x: 6, y: 2 },
      })
      .setVisible(false);

    // Right-Edge Mobile Thumb Tag-Switch Card (164x62)
    this.switchBtnBg = this.add
      .rectangle(0, 0, 164, 62, 0x161b2e, 0.9)
      .setStrokeStyle(2.5, 0xfb7185, 0.95)
      .setInteractive({ useHandCursor: true });
    this.switchBtnLabel = this.add
      .text(0, 0, '⇄ 切換', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.switchBtnSub = this.add
      .text(0, 0, 'HP 960', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#fda4af',
      })
      .setOrigin(0.5);
    this.switchHpBg = this.add.rectangle(0, 0, 136, 5, 0x090d16, 0.95);
    this.switchHpFill = this.add.rectangle(0, 0, 136, 5, 0xfb7185).setOrigin(0, 0.5);

    this.switchBtnBg.on('pointerdown', () => {
      if (this.testDrawer.isOpen()) return;
      this.switchBtnBg.setScale(0.94);
      this.game.events.emit('hud:action', 'switch');
    });
    this.switchBtnBg.on('pointerup', () => this.switchBtnBg.setScale(1));
    this.switchBtnBg.on('pointerout', () => this.switchBtnBg.setScale(1));

    // Full-screen neon livestream overlay
    this.liveBorder = this.add
      .rectangle(640, 360, 1272, 712, 0x000000, 0)
      .setStrokeStyle(6, 0xfb7185, 0.92)
      .setDepth(1)
      .setVisible(false);
    this.livePill = this.add
      .text(640, 18, '● LIVE  火星花連線中', {
        fontFamily: 'system-ui, -apple-system, "Noto Sans TC", sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#e11d48',
        padding: { x: 12, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setDepth(5)
      .setVisible(false);
    this.tweens.add({
      targets: this.livePill,
      alpha: { from: 1, to: 0.65 },
      duration: 550,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.pkBg = this.add
      .rectangle(640, 56, 364, 24, 0x18181b, 0.92)
      .setStrokeStyle(2, 0xfb7185, 0.95)
      .setDepth(5)
      .setVisible(false);
    this.pkLeftFill = this.add
      .rectangle(460, 56, 210, 18, 0xfb7185, 0.95)
      .setOrigin(0, 0.5)
      .setDepth(6)
      .setVisible(false);
    this.pkRightFill = this.add
      .rectangle(820, 56, 150, 18, 0x475569, 0.85)
      .setOrigin(1, 0.5)
      .setDepth(6)
      .setVisible(false);
    this.pkLeftText = this.add
      .text(468, 56, '🔥 火星花 1200', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#881337',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5)
      .setDepth(7)
      .setVisible(false);
    this.pkRightText = this.add
      .text(812, 56, '0 人氣 / 涼了', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '11px',
        color: '#cbd5e1',
      })
      .setOrigin(1, 0.5)
      .setDepth(7)
      .setVisible(false);

    this.bannerText = this.add
      .text(640, 110, '', {
        fontFamily: 'system-ui, -apple-system, "Noto Sans TC", sans-serif',
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#000000',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setAlpha(0);

    this.comboText = this.add
      .text(1080, 110, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#4cc9f0',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(1, 0);

    this.controlsHint = this.add
      .text(
        640,
        714,
        'PC: A/D移動 | Space跳 | J攻(長按重擊) | K閃避 | U技1 | I技2 | O大招 | Q切人 | 1-5切波',
        {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '11px',
          color: '#cbd5e1',
          backgroundColor: 'rgba(11,13,20,0.68)',
          padding: { x: 10, y: 4 },
        }
      )
      .setOrigin(0.5, 1);

    // Top-right Mobile Compact Wave Pill + Collapsible Test UI Button
    this.wavePillBg = this.add
      .rectangle(0, 0, 208, 52, 0x0b0d14, 0.88)
      .setStrokeStyle(1.8, 0x38bdf8, 0.85)
      .setInteractive({ useHandCursor: true });
    this.wavePillTitle = this.add
      .text(0, 0, 'W1 · 蜂群圍攻', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);
    this.wavePillSub = this.add
      .text(0, 0, '存活 4/4 · 點擊切波', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '11px',
        color: '#7dd3fc',
      })
      .setOrigin(0.5);
    this.wavePillBg.on('pointerdown', () => {
      this.wavePillBg.setScale(0.95);
      this.testDrawer.toggle();
    });
    this.wavePillBg.on('pointerup', () => this.wavePillBg.setScale(1));
    this.wavePillBg.on('pointerout', () => this.wavePillBg.setScale(1));

    this.testBtnBg = this.add
      .rectangle(0, 0, 134, 52, 0x0f172a, 0.94)
      .setStrokeStyle(2.2, 0xfacc15, 0.95)
      .setInteractive({ useHandCursor: true });
    this.testBtnLabel = this.add
      .text(0, 0, '🧪 測試', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fef08a',
      })
      .setOrigin(0.5);
    this.testBtnBg.on('pointerdown', () => {
      this.testBtnBg.setScale(0.94);
      this.testDrawer.toggle();
    });
    this.testBtnBg.on('pointerup', () => this.testBtnBg.setScale(1));
    this.testBtnBg.on('pointerout', () => this.testBtnBg.setScale(1));

    this.createFloatingJoystick();
    this.createActionButtons();
    this.testDrawer = new MobileTestDrawer(this);

    this.layoutHUD(this.scale.width, this.scale.height);
    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      this.layoutHUD(gameSize.width, gameSize.height);
    });

    this.game.events.on('hud:update', (snap: HudSnapshot) => this.applySnapshot(snap));
    this.game.events.on('hud:banner', (msg: string) => this.showBanner(msg));
    this.game.events.on('hud:cutin', (payload: CutinPayload) => this.showUltCutIn(payload));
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

  private isTouchEnvironment(): boolean {
    return window.matchMedia('(pointer: coarse)').matches;
  }

  private layoutHUD(width: number, height: number): void {
    const safe = this.getSafeInsets(height);
    const isTouchOnly = window.matchMedia('(pointer: coarse)').matches;

    this.hpText.setPosition(safe.left + 4, safe.top - 2);
    this.hpBg.setPosition(safe.left + 150, safe.top + 24);
    this.hpFill.setPosition(safe.left + 2, safe.top + 24);

    this.energyBg.setPosition(safe.left + 130, safe.top + 46);
    this.energyFill.setPosition(safe.left + 2, safe.top + 46);
    this.energyText.setPosition(safe.left + 4, safe.top + 55);

    const resY = safe.top + 80;
    this.qinBg.setPosition(safe.left + 62, resY);
    this.qinFill.setPosition(safe.left + 2, resY);
    this.qinText.setPosition(safe.left + 2, resY + 8);

    this.soulBg.setPosition(safe.left + 198, resY);
    this.soulFill.setPosition(safe.left + 138, resY);
    this.soulText.setPosition(safe.left + 138, resY + 8);

    this.intentBg.setPosition(safe.left + 130, resY);
    this.intentFill.setPosition(safe.left + 2, resY);
    this.intentText.setPosition(safe.left + 4, resY + 9);
    this.tianQingBadge.setPosition(safe.left + 2, resY + 26);
    this.outroBadge.setPosition(safe.left + 2, resY + 46);

    // Top-right Compact Wave Pill + Test UI Drawer Toggle
    const barY = safe.top + 38;
    const testX = width - safe.right - 67;
    this.testBtnBg.setPosition(testX, barY);
    this.testBtnLabel.setPosition(testX, barY);

    const pillX = width - safe.right - 248;
    this.wavePillBg.setPosition(pillX, barY);
    this.wavePillTitle.setPosition(pillX, barY - 9);
    this.wavePillSub.setPosition(pillX, barY + 10);

    // Right-Edge Mobile Thumb Tag-Switch Card
    const swX = width - safe.right - 82;
    const swY = safe.top + 114;
    this.switchBtnBg.setPosition(swX, swY);
    this.switchBtnLabel.setPosition(swX, swY - 12);
    this.switchBtnSub.setPosition(swX, swY + 6);
    this.switchHpBg.setPosition(swX, swY + 21);
    this.switchHpFill.setPosition(swX - 68, swY + 21);

    this.comboText.setPosition(width - safe.right - 184, safe.top + 96);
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
      b.circle.setPosition(bx, by);
      b.label.setPosition(bx, by - 5);
      b.subLabel.setPosition(bx, by + 18);
    }

    this.testDrawer.layout(width, height);
  }

  private syncJoystickVisuals(baseX: number, baseY: number, thumbX: number, thumbY: number): void {
    this.joyBase.setPosition(baseX, baseY);
    this.joyThumb.setPosition(thumbX, thumbY);
    this.joyLeftHint.setPosition(baseX - 48, baseY);
    this.joyRightHint.setPosition(baseX + 48, baseY);
  }

  private createFloatingJoystick(): void {
    this.joyBase = this.add
      .circle(this.joyDefaultX, this.joyDefaultY, this.joyRadius, 0xffffff, 0.08)
      .setStrokeStyle(2.2, 0xffffff, 0.34);
    this.joyLeftHint = this.add
      .text(this.joyDefaultX - 48, this.joyDefaultY, '◀', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setAlpha(0.7);
    this.joyRightHint = this.add
      .text(this.joyDefaultX + 48, this.joyDefaultY, '▶', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setAlpha(0.7);
    this.joyThumb = this.add
      .circle(this.joyDefaultX, this.joyDefaultY, 32, 0xffffff, 0.28)
      .setStrokeStyle(2.2, 0x4cc9f0, 0.85);

    this.leftZone = this.add.zone(0, 120, 620, 600).setOrigin(0, 0).setInteractive();

    this.leftZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.testDrawer.isOpen() || this.joyPointerId !== null) return;
      this.joyPointerId = pointer.id;
      const maxX = this.scale.width * 0.45;
      const maxY = this.scale.height - 86;
      this.joyOriginX = Phaser.Math.Clamp(pointer.x, 86, maxX);
      this.joyOriginY = Phaser.Math.Clamp(pointer.y, 180, maxY);
      this.joyBase.setAlpha(1);
      this.joyThumb.setAlpha(1);
      this.joyLeftHint.setAlpha(0.9);
      this.joyRightHint.setAlpha(0.9);
      this.syncJoystickVisuals(this.joyOriginX, this.joyOriginY, this.joyOriginX, this.joyOriginY);
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joyPointerId) return;
      const dx = pointer.x - this.joyOriginX;
      const dy = pointer.y - this.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, this.joyRadius);
      const angle = Math.atan2(dy, dx);

      this.joyThumb.setPosition(
        this.joyOriginX + Math.cos(angle) * clamped,
        this.joyOriginY + Math.sin(angle) * clamped
      );

      this.game.events.emit('hud:move', Phaser.Math.Clamp(dx / this.joyRadius, -1, 1));
    });

    const resetJoy = (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyBase.setAlpha(0.78);
      this.joyThumb.setAlpha(0.78);
      this.joyLeftHint.setAlpha(0.65);
      this.joyRightHint.setAlpha(0.65);
      this.syncJoystickVisuals(this.joyDefaultX, this.joyDefaultY, this.joyDefaultX, this.joyDefaultY);
      this.game.events.emit('hud:move', 0);
    };

    this.input.on('pointerup', resetJoy);
    this.input.on('pointercancel', resetJoy);
  }

  private createActionButtons(): void {
    const specs: Array<{
      action: ActionName;
      offsetX: number;
      offsetY: number;
      r: number;
      title: string;
      color: number;
    }> = [
      { action: 'attack', offsetX: 148, offsetY: 122, r: 68, title: '普攻', color: 0x38bdf8 },
      { action: 'dash', offsetX: 296, offsetY: 98, r: 48, title: '閃避', color: 0x4cc9f0 },
      { action: 'skill1', offsetX: 282, offsetY: 228, r: 46, title: '戰技一', color: 0x22d3ee },
      { action: 'skill2', offsetX: 186, offsetY: 304, r: 46, title: '戰技二', color: 0x34d399 },
      { action: 'jump', offsetX: 72, offsetY: 258, r: 46, title: '跳躍', color: 0x06d6a0 },
      { action: 'ult', offsetX: 76, offsetY: 392, r: 48, title: '絕招', color: 0xffd166 },
    ];

    for (const spec of specs) {
      const circle = this.add
        .circle(0, 0, spec.r, spec.color, 0.28)
        .setStrokeStyle(3, spec.color, 0.92)
        .setInteractive({ useHandCursor: true });

      const label = this.add
        .text(0, 0, spec.title, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: spec.action === 'attack' ? '26px' : '16px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0.5);

      const subLabel = this.add
        .text(0, 0, '', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#e2e8f0',
        })
        .setOrigin(0.5);

      const ref: ActionButtonRef = {
        action: spec.action,
        offsetX: spec.offsetX,
        offsetY: spec.offsetY,
        baseColor: spec.color,
        circle,
        label,
        subLabel,
        pointerId: null,
      };

      circle.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.testDrawer.isOpen() || ref.pointerId !== null) return;
        ref.pointerId = pointer.id;
        circle.setFillStyle(spec.color, 0.65);
        this.game.events.emit('hud:action', spec.action);
      });

      this.buttons.push(ref);
    }

    const releasePointerButtons = (pointer: Phaser.Input.Pointer) => {
      for (const b of this.buttons) {
        if (b.pointerId !== pointer.id) continue;
        b.pointerId = null;
        b.circle.setFillStyle(b.baseColor, 0.28);
        if (b.action === 'attack') {
          this.game.events.emit('hud:attackRelease');
        } else if (b.action === 'skill1') {
          this.game.events.emit('hud:skill1Release');
        }
      }
    };

    this.input.on('pointerup', releasePointerButtons);
    this.input.on('pointercancel', releasePointerButtons);
  }

  private applySnapshot(snap: HudSnapshot): void {
    const isTouch = this.isTouchEnvironment();
    const hpRatio = Phaser.Math.Clamp(snap.hp / snap.maxHp, 0, 1);
    this.hpFill.setSize(296 * hpRatio, 12).setFillStyle(snap.themeColor);
    const godSuffix = snap.testState?.godMode ? '  🛡無敵' : '';
    this.hpText.setText(`${snap.activeName}  HP ${snap.hp} / ${snap.maxHp}${godSuffix}`);

    const enRatio = Phaser.Math.Clamp(snap.energy / snap.maxEnergy, 0, 1);
    this.energyFill.setSize(256 * enRatio, 8).setFillStyle(snap.accentColor);
    const ultText = isTouch ? snap.ultReadyText.replace(/\s*\(O\)/g, '') : snap.ultReadyText;
    this.energyText.setText(
      snap.energy >= snap.maxEnergy ? ultText : `共鳴能量 ${snap.energy} / ${snap.maxEnergy}`
    );

    const switchReady = snap.switchRemainMs <= 0;
    this.switchBtnBg
      .setAlpha(switchReady ? 0.94 : 0.52)
      .setStrokeStyle(2.5, snap.standbyThemeColor, 0.96);
    this.switchBtnLabel.setText(`⇄ ${snap.standbyName}`);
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
      .setSize(Math.round(136 * standbyRatio), 5)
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
      const ratio = Phaser.Math.Clamp(
        0.56 + (snap.livestreamUi.stacks / snap.livestreamUi.maxStacks) * 0.36,
        0.56,
        0.92
      );
      const leftW = Math.round(360 * ratio);
      const rightW = Math.max(20, 360 - leftW);
      this.pkLeftFill.setSize(leftW, 18);
      this.pkRightFill.setSize(rightW, 18);
      const pop = snap.livestreamUi.popularity;
      this.pkLeftText.setText(`🔥 火星花 ${pop >= 9999 ? '9999+' : pop}`);
    }

    if (snap.wave) {
      this.wavePillTitle.setText(snap.wave.title);
      const subStr =
        snap.wave.clearingInMs > 0
          ? `清場! ${(snap.wave.clearingInMs / 1000).toFixed(1)}s後下波`
          : `存活 ${snap.wave.aliveCount}/${snap.wave.totalCount} · 點擊切波`;
      this.wavePillSub.setText(subStr);
    }

    if (snap.testState) {
      const hasCheat = snap.testState.godMode || snap.testState.enemyAiFrozen;
      this.testBtnBg.setStrokeStyle(2.2, hasCheat ? 0x34d399 : 0xfacc15, 0.96);
      this.testBtnLabel
        .setText(hasCheat ? '🧪 測試●' : '🧪 測試')
        .setColor(hasCheat ? '#a7f3d0' : '#fef08a');
    }

    this.testDrawer.sync(snap);

    const showSpecial = snap.specialBar.visible;
    this.qinBg.setVisible(!showSpecial);
    this.qinFill.setVisible(!showSpecial);
    this.qinText.setVisible(!showSpecial);
    this.soulBg.setVisible(!showSpecial);
    this.soulFill.setVisible(!showSpecial);
    this.soulText.setVisible(!showSpecial);

    this.intentBg.setVisible(showSpecial);
    this.intentFill.setVisible(showSpecial);
    this.intentText.setVisible(showSpecial);

    if (showSpecial) {
      this.intentBg.setStrokeStyle(2, snap.specialBar.strokeColor, 0.95);
      this.intentFill
        .setFillStyle(snap.specialBar.color)
        .setSize(256 * Phaser.Math.Clamp(snap.specialBar.value / snap.specialBar.max, 0, 1), 8);
      this.intentText.setText(snap.specialBar.displayText);
    } else {
      this.qinBg.setStrokeStyle(1.5, snap.primaryGauge.strokeColor, 0.7);
      this.qinFill
        .setFillStyle(snap.primaryGauge.color)
        .setSize(120 * Phaser.Math.Clamp(snap.primaryGauge.value / snap.primaryGauge.max, 0, 1), 6);
      this.qinText.setText(snap.primaryGauge.displayText);

      this.soulBg.setStrokeStyle(1.5, snap.secondaryGauge.strokeColor, 0.7);
      this.soulFill
        .setFillStyle(snap.secondaryGauge.color)
        .setSize(120 * Phaser.Math.Clamp(snap.secondaryGauge.value / snap.secondaryGauge.max, 0, 1), 6);
      this.soulText.setText(snap.secondaryGauge.displayText);
    }

    if (snap.statusBadge.visible) {
      this.tianQingBadge
        .setStyle({
          color: snap.statusBadge.color,
          backgroundColor: snap.statusBadge.backgroundColor,
        })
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

    this.comboText.setText(snap.combo > 0 ? `${snap.combo} HIT` : '');

    for (const b of this.buttons) {
      if (b.action === 'attack') {
        b.label.setText(snap.buttons.attackLabel);
      } else if (b.action === 'dash') {
        b.label.setText(snap.buttons.dashLabel);
      } else if (b.action === 'jump') {
        b.label.setText(snap.buttons.jumpLabel);
      } else if (b.action === 'skill1') {
        b.label.setText(snap.buttons.skill1Label);
        b.circle.setStrokeStyle(
          snap.buttons.skill1Highlight ? 4 : 3,
          snap.buttons.skill1Highlight ? 0xfacc15 : b.baseColor,
          0.95
        );
        b.subLabel.setText(snap.buttons.skill1SubText);
      } else if (b.action === 'skill2') {
        b.label.setText(snap.buttons.skill2Label);
        b.circle
          .setStrokeStyle(
            snap.buttons.skill2Highlight ? 4 : 3,
            snap.buttons.skill2Highlight ? 0xfacc15 : b.baseColor,
            0.95
          )
          .setAlpha(snap.buttons.skill2Ready ? 1 : 0.55);
        b.subLabel.setText(snap.buttons.skill2SubText);
      } else if (b.action === 'ult') {
        b.label.setText(snap.buttons.ultLabel);
        const ready = snap.energy >= snap.maxEnergy;
        b.circle.setAlpha(ready ? 1 : 0.45);
        b.label.setAlpha(ready ? 1 : 0.6);
      }
    }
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

    const w = this.scale.width;
    const h = this.scale.height;
    const cy = h * 0.44;
    const bandH = Math.min(220, Math.round(h * 0.44));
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

    const bg = this.add.rectangle(w / 2, cy, w + 80, bandH, bgNum, 0.94);
    const bandItems: Phaser.GameObjects.GameObject[] = [bg];

    let maskGfx: Phaser.GameObjects.Graphics | null = this.make.graphics({});
    maskGfx.fillStyle(0xffffff);
    maskGfx.fillRect(0, cy - bandH / 2, w, bandH);
    const bandMask = maskGfx.createGeometryMask();

    let art: Phaser.GameObjects.Image | null = null;
    let baseArtScale = 1;
    if (this.textures.exists(textureKey)) {
      art = this.add.image(w / 2, cy, textureKey);
      baseArtScale = Math.max(w / 1280, bandH / 360);
      art.setScale(baseArtScale * startScale);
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

    const isLeftText = theme.textSide === 'left';
    const textX = Math.round(w * (isLeftText ? 0.29 : 0.7));
    if (isLeftText) {
      // Translucent neon scrim on left blank space keeping right-side face clear
      const scrim = this.add.rectangle(w * 0.27, cy, w * 0.52, bandH - 12, bgNum, 0.58);
      bandItems.push(scrim);
    }

    const lineThick = isLeftText ? 6 : 4;
    const topLine = this.add.rectangle(w / 2, cy - bandH / 2, w + 80, lineThick, topNum, 1).setScale(0.15, 1);
    const botLine = this.add.rectangle(w / 2, cy + bandH / 2, w + 80, lineThick, botNum, 1).setScale(0.15, 1);
    bandItems.push(topLine, botLine);

    const titleText = this.add
      .text(textX, cy - 16, title, {
        fontFamily: 'system-ui, "Noto Sans TC", serif',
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
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: `${Math.round((isLeftText ? 16 : 18) * Math.max(0.84, vpScale + 0.14))}px`,
        color: theme.subtitleColor,
        stroke: theme.strokeColor,
        strokeThickness: 5,
        letterSpacing: isLeftText ? 2 : 3,
        wordWrap: { width: Math.round(w * 0.44) },
        align: 'center',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#000000', 8, true, true);

    bandItems.push(titleText, subText);
    bandContainer.add(bandItems);

    const fgKey = payload.foregroundKey ?? motion.foregroundKey;
    if (fgKey && this.textures.exists(fgKey)) {
      const fgImg = this.add
        .image(w / 2, cy, fgKey)
        .setScale(Math.max(w / 1280, bandH / 360) * 1.04);
      overflowContainer.add(fgImg);
      this.tweens.add({
        targets: fgImg,
        scale: fgImg.scaleX * 1.08,
        y: cy - 6,
        duration: Math.max(400, durationMs - fadeOutMs),
        ease: 'Sine.easeOut',
      });
    }

    const focusX = w * (isLeftText ? 0.69 : 0.31);
    const activeMs = Math.max(450, durationMs - 180 - fadeOutMs);

    const spawnPresetOverflow = () => {
      if (motion.preset === 'sword_manifest') {
        const ringKey = motion.primaryVfxKey;
        if (ringKey && this.textures.exists(ringKey)) {
          const ring = this.add.image(focusX, cy, ringKey).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
          const ringScale = (bandH * 1.44) / Math.max(1, ring.width);
          ring.setScale(ringScale * 0.22);
          overflowContainer.add(ring);
          this.tweens.add({
            targets: ring,
            alpha: 0.92,
            scale: ringScale,
            angle: 55,
            duration: 380,
            ease: 'Back.easeOut',
            onComplete: () => {
              if (!cleanedUp && ring.active) {
                this.tweens.add({
                  targets: ring,
                  angle: 118,
                  scale: ringScale * 1.08,
                  duration: Math.max(300, activeMs + fadeOutMs - 320),
                });
              }
            },
          });
        }

        // Zero-blur crisp cyan-white sword streaks breaking outside top & bottom banner bounds
        const beamGfx = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
        overflowContainer.add(beamGfx);
        const beamState = { t: 0 };
        this.tweens.add({
          targets: beamState,
          t: 1,
          duration: Math.max(400, activeMs),
          onUpdate: () => {
            if (cleanedUp || !beamGfx.active) return;
            beamGfx.clear();
            const p = beamState.t;
            const reach = bandH * (0.72 + p * 0.44);
            for (let k = -1; k <= 1; k++) {
              const bx = focusX + k * (34 * vpScale + 12);
              beamGfx.lineStyle(8, topNum, 0.26 * (1 - p * 0.25));
              beamGfx.lineBetween(bx - 16, cy + reach * 0.52, bx + 28, cy - reach * 0.86);
              beamGfx.lineStyle(3, 0xffffff, 0.85 * (1 - p * 0.2));
              beamGfx.lineBetween(bx - 16, cy + reach * 0.52, bx + 28, cy - reach * 0.86);
            }
          },
        });

        const swordKey = motion.secondaryVfxKey;
        if (swordKey && this.textures.exists(swordKey)) {
          for (let i = 0; i < 6; i++) {
            trackTimer(90 + i * 72, () => {
              const col = i - 2.5;
              const sx = focusX + col * (40 * vpScale + 14);
              const sy = cy - bandH * 0.3;
              const isGold = i % 2 === 0;
              const sw = this.add
                .image(sx, sy + 24, swordKey)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setTint(isGold ? 0xfef08a : 0x5eead4)
                .setAlpha(0)
                .setRotation(-Math.PI / 2 + 0.28 + col * 0.14);
              const swTargetScale = ((bandH * 0.92) / Math.max(1, sw.width)) * (isGold ? 1.12 : 0.96);
              sw.setScale(swTargetScale * 0.22);
              overflowContainer.add(sw);
              this.tweens.add({
                targets: sw,
                alpha: 0.96,
                scale: swTargetScale,
                y: sy - bandH * 0.24 - Math.abs(col) * 8,
                duration: 240,
                ease: 'Back.easeOut',
                onComplete: () => {
                  if (!cleanedUp && sw.active) {
                    this.tweens.add({
                      targets: sw,
                      y: sw.y - 36,
                      x: sw.x + 22 + col * 10,
                      rotation: sw.rotation + 0.14,
                      duration: Math.max(280, activeMs + fadeOutMs - 240),
                      ease: 'Sine.easeInOut',
                    });
                  }
                },
              });
            });
          }
        }
      } else if (motion.preset === 'carnival_stage') {
        const spotA = this.add
          .triangle(focusX - 70, 0, 0, 0, -135, h, 135, h, topNum, 0.2)
          .setOrigin(0, 0)
          .setBlendMode(Phaser.BlendModes.ADD);
        const spotB = this.add
          .triangle(focusX + 70, 0, 0, 0, -125, h, 125, h, botNum, 0.18)
          .setOrigin(0, 0)
          .setBlendMode(Phaser.BlendModes.ADD);
        overflowContainer.add([spotA, spotB]);
        this.tweens.add({ targets: spotA, angle: -18, duration: activeMs + fadeOutMs, ease: 'Sine.easeInOut' });
        this.tweens.add({ targets: spotB, angle: 18, duration: activeMs + fadeOutMs, ease: 'Sine.easeInOut' });

        const cardKey = motion.primaryVfxKey;
        if (cardKey && this.textures.exists(cardKey)) {
          for (let i = 0; i < 4; i++) {
            trackTimer(60 + i * 85, () => {
              const offset = i - 1.5;
              const cx = focusX + offset * (46 * vpScale + 14);
              const startY = cy + bandH * 0.36;
              const card = this.add.image(cx, startY, cardKey).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
              const cardScale = (bandH * 0.42) / Math.max(1, card.width);
              card.setScale(cardScale);
              overflowContainer.add(card);
              this.tweens.add({
                targets: card,
                alpha: 0.96,
                y: cy - bandH * 0.65 - (i % 2) * 22,
                x: cx + offset * 28,
                angle: (i % 2 === 0 ? 1 : -1) * 380,
                duration: 620,
                ease: 'Cubic.easeOut',
              });
            });
          }
        }

        const burstKey = motion.secondaryVfxKey;
        const spots = [
          { x: focusX - 95 * vpScale - 24, y: cy - bandH * 0.48 },
          { x: focusX + 85 * vpScale + 20, y: cy + bandH * 0.46 },
        ];
        spots.forEach((pt, idx) => {
          trackTimer(140 + idx * 170, () => {
            if (!burstKey || !this.textures.exists(burstKey)) return;
            const tex = this.textures.get(burstKey);
            const hasFrames = tex.frameTotal > 2;
            const fw = this.add
              .image(pt.x, pt.y, burstKey, hasFrames ? 0 : undefined)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setAlpha(0.95);
            const fwScale = (bandH * 0.95) / Math.max(1, fw.width);
            fw.setScale(fwScale * 0.45);
            overflowContainer.add(fw);
            this.tweens.add({
              targets: fw,
              scale: fwScale,
              angle: idx === 0 ? -18 : 22,
              duration: 360,
              ease: 'Back.easeOut',
            });
            if (hasFrames) {
              const maxFrame = tex.frameTotal - 2;
              for (let f = 1; f <= Math.min(3, maxFrame); f++) {
                trackTimer(140 + idx * 170 + f * 90, () => {
                  if (fw.active) fw.setFrame(f);
                });
              }
            }
          });
        });

        const confColors = [0xfb7185, 0xfacc15, 0xffffff, 0x38bdf8];
        for (let c = 0; c < 14; c++) {
          const sx = focusX + Phaser.Math.Between(-170, 170);
          const sy = cy + Phaser.Math.Between(-Math.round(bandH * 0.25), Math.round(bandH * 0.25));
          const piece = this.add
            .rectangle(sx, sy, 8, 12, confColors[c % confColors.length], 0.92)
            .setRotation(Phaser.Math.FloatBetween(0, Math.PI));
          overflowContainer.add(piece);
          this.tweens.add({
            targets: piece,
            x: sx + Phaser.Math.Between(-85, 85),
            y:
              sy +
              (c % 2 === 0 ? -1 : 1) *
                Phaser.Math.Between(Math.round(bandH * 0.45), Math.round(bandH * 0.85)),
            angle: Phaser.Math.Between(-260, 260),
            duration: activeMs + 160,
            ease: 'Quad.easeOut',
          });
        }
      } else if (motion.preset === 'crimson_unravel') {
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
            const spanY = bandH * 0.85;
            for (let i = 0; i < 8; i++) {
              const t = i / 7;
              const x1 = w * (0.1 + t * 0.85);
              const y1 = cy - spanY + (i % 2) * 28;
              const x2 = focusX + (t - 0.5) * 220 * (1 - tighten * 0.35);
              const y2 = cy + spanY - (i % 2) * 24;
              gfx.lineStyle(4, topNum, 0.35);
              gfx.lineBetween(x1, y1, x2, y2);
              gfx.lineStyle(1.5, 0xffffff, 0.85);
              gfx.lineBetween(x1, y1, x2, y2);
            }
            const r = (24 + tighten * 26) * Math.max(0.75, vpScale + 0.15);
            gfx.lineStyle(2.5, 0xe879f9, 0.85);
            gfx.strokeCircle(focusX - 18, cy - 12, r);
            gfx.lineStyle(1.5, 0xffffff, 0.95);
            gfx.strokeCircle(focusX - 18, cy - 12, r * 0.56);
          },
        });
        trackTimer(Math.max(200, activeMs - 140), () => {
          const flashLine = this.add
            .rectangle(w / 2, cy, w + 40, 6, 0xffffff, 0.95)
            .setBlendMode(Phaser.BlendModes.ADD);
          overflowContainer.add(flashLine);
          this.tweens.add({
            targets: flashLine,
            scaleY: 0.1,
            alpha: 0,
            duration: 240,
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
            x: w / 2 + panX,
            duration: Math.max(350, activeMs + fadeOutMs * 0.5),
            ease: 'Cubic.easeOut',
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
}
