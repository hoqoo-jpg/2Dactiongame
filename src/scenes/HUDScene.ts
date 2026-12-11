import Phaser from 'phaser';
import { ActionName } from '../input/InputManager';
import { HudSnapshot } from './BattleScene';

interface ActionButtonRef {
  action: ActionName;
  offsetX: number;
  offsetY: number;
  baseColor: number;
  circle: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  subLabel: Phaser.GameObjects.Text;
}

export class HUDScene extends Phaser.Scene {
  private hpBg!: Phaser.GameObjects.Rectangle;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;

  private energyBg!: Phaser.GameObjects.Rectangle;
  private energyFill!: Phaser.GameObjects.Rectangle;
  private energyText!: Phaser.GameObjects.Text;

  // Dual gauges: 琴心 (qinHeart) + 劍魄 (swordSoul) / Immortal mode: 心劍意 (heartSwordIntent)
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

  private switchBtnBg!: Phaser.GameObjects.Rectangle;
  private switchBtnLabel!: Phaser.GameObjects.Text;
  private switchBtnSub!: Phaser.GameObjects.Text;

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

  private joyBase!: Phaser.GameObjects.Arc;
  private joyThumb!: Phaser.GameObjects.Arc;
  private leftZone!: Phaser.GameObjects.Zone;
  private joyPointerId: number | null = null;
  private joyDefaultX = 160;
  private joyDefaultY = 575;
  private joyOriginX = 160;
  private joyOriginY = 575;
  private readonly joyRadius = 64;

  private buttons: ActionButtonRef[] = [];

  constructor() {
    super('HUDScene');
  }

  create(): void {
    this.input.addPointer(2);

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
    this.energyText = this.add.text(36, 71, '共鳴能量 40 / 100', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#ffd166',
    });

    // Dual Guqin & Sword gauges: 琴心 (gold) + 劍魄 (cyan)
    this.qinBg = this.add.rectangle(0, 0, 124, 10, 0x0b0d14, 0.85).setStrokeStyle(1.5, 0xfef08a, 0.7);
    this.qinFill = this.add.rectangle(0, 0, 0, 6, 0xfef08a).setOrigin(0, 0.5);
    this.qinText = this.add.text(0, 0, '琴心 0', {
      fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
      fontSize: '11px',
      color: '#fef08a',
    });

    this.soulBg = this.add.rectangle(0, 0, 124, 10, 0x0b0d14, 0.85).setStrokeStyle(1.5, 0x5eead4, 0.7);
    this.soulFill = this.add.rectangle(0, 0, 0, 6, 0x5eead4).setOrigin(0, 0.5);
    this.soulText = this.add.text(0, 0, '劍韻 0', {
      fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
      fontSize: '11px',
      color: '#5eead4',
    });

    // Immortal mode gauge: 心劍意 (visible only during 曇體仙身)
    this.intentBg = this.add
      .rectangle(0, 0, 260, 12, 0x0b0d14, 0.9)
      .setStrokeStyle(2, 0xfef08a, 0.95)
      .setVisible(false);
    this.intentFill = this.add.rectangle(0, 0, 0, 8, 0x38bdf8).setOrigin(0, 0.5).setVisible(false);
    this.intentText = this.add
      .text(0, 0, '心劍意 0 / 100', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fef08a',
      })
      .setVisible(false);

    this.tianQingBadge = this.add
      .text(0, 0, '✦ 天清：下次重擊 / 弦劍 / 天鈞蕩煞 +100%', {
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

    // Interactive Tag-Team Switch Pill (touchable on iPhone + Q/E on PC)
    this.switchBtnBg = this.add
      .rectangle(0, 0, 128, 44, 0x161b2e, 0.88)
      .setStrokeStyle(2.5, 0xfb7185, 0.95)
      .setInteractive({ useHandCursor: true });
    this.switchBtnLabel = this.add
      .text(0, 0, '⇄ 切換 火花', {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.switchBtnSub = this.add
      .text(0, 0, 'Q 變奏切人', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#fda4af',
      })
      .setOrigin(0.5);
    this.switchBtnBg.on('pointerdown', () => {
      this.switchBtnBg.setScale(0.93);
      this.game.events.emit('hud:action', 'switch');
    });
    this.switchBtnBg.on('pointerup', () => this.switchBtnBg.setScale(1));
    this.switchBtnBg.on('pointerout', () => this.switchBtnBg.setScale(1));

    // Full-screen neon livestream border frame (Huohua S1 火星花連線)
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

    // Livestream PK Popularity Bar (左紅粉暴漲至 9999+ vs 右灰條 0 人氣 / 涼了)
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

    // Top-center Banner
    this.bannerText = this.add
      .text(640, 110, '', {
        fontFamily: 'system-ui, -apple-system, "Noto Sans TC", sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#000000',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setAlpha(0);

    // Top-right Combo & Controls Guide
    this.comboText = this.add
      .text(1240, 32, '', {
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
        1240,
        74,
        'PC: A/D移動 | Space跳 | J攻(長按重擊) | K閃避 | U技1 | I技2 | O大招 | Q切人',
        {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '12px',
          color: '#cbd5e1',
          backgroundColor: 'rgba(11,13,20,0.65)',
          padding: { x: 8, y: 4 },
        }
      )
      .setOrigin(1, 0);

    this.createFloatingJoystick();
    this.createActionButtons();

    this.layoutHUD(this.scale.width, this.scale.height);
    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      this.layoutHUD(gameSize.width, gameSize.height);
    });

    this.game.events.on('hud:update', (snap: HudSnapshot) => this.applySnapshot(snap));
    this.game.events.on('hud:banner', (msg: string) => this.showBanner(msg));
    this.game.events.on(
      'hud:cutin',
      (title: string, subtitle: string, textureKey?: string) =>
        this.showUltCutIn(title, subtitle, textureKey)
    );
  }

  private getSafeInsets(): { left: number; right: number; top: number; bottom: number } {
    const style = getComputedStyle(document.documentElement);
    const parsePx = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
    return {
      left: Math.max(24, parsePx('--safe-left')),
      right: Math.max(24, parsePx('--safe-right')),
      top: Math.max(18, parsePx('--safe-top')),
      bottom: Math.max(16, parsePx('--safe-bottom')),
    };
  }

  private layoutHUD(width: number, height: number): void {
    const safe = this.getSafeInsets();
    const isTouchOnly = window.matchMedia('(pointer: coarse)').matches;

    this.hpText.setPosition(safe.left + 4, safe.top - 2);
    this.hpBg.setPosition(safe.left + 150, safe.top + 24);
    this.hpFill.setPosition(safe.left + 2, safe.top + 24);

    this.energyBg.setPosition(safe.left + 130, safe.top + 46);
    this.energyFill.setPosition(safe.left + 2, safe.top + 46);
    this.energyText.setPosition(safe.left + 4, safe.top + 55);

    // Dual resource bars below energy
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

    const swX = safe.left + 382;
    const swY = safe.top + 32;
    this.switchBtnBg.setPosition(swX, swY);
    this.switchBtnLabel.setPosition(swX, swY - 6);
    this.switchBtnSub.setPosition(swX, swY + 11);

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
    this.comboText.setPosition(width - safe.right, safe.top + 10);
    this.controlsHint.setPosition(width - safe.right, safe.top + 52).setVisible(!isTouchOnly);

    this.joyDefaultX = safe.left + 115;
    this.joyDefaultY = height - safe.bottom - 115;
    if (this.joyPointerId === null) {
      this.joyOriginX = this.joyDefaultX;
      this.joyOriginY = this.joyDefaultY;
      this.joyBase.setPosition(this.joyDefaultX, this.joyDefaultY);
      this.joyThumb.setPosition(this.joyDefaultX, this.joyDefaultY);
    }
    this.leftZone.setPosition(0, 100).setSize(width * 0.5, height - 100);

    for (const b of this.buttons) {
      const bx = width - safe.right - b.offsetX;
      const by = height - safe.bottom - b.offsetY;
      b.circle.setPosition(bx, by);
      b.label.setPosition(bx, by - 5);
      b.subLabel.setPosition(bx, by + 17);
    }
  }

  private createFloatingJoystick(): void {
    this.joyBase = this.add
      .circle(this.joyDefaultX, this.joyDefaultY, this.joyRadius, 0xffffff, 0.08)
      .setStrokeStyle(2, 0xffffff, 0.3);
    this.joyThumb = this.add
      .circle(this.joyDefaultX, this.joyDefaultY, 28, 0xffffff, 0.25)
      .setStrokeStyle(2, 0x4cc9f0, 0.75);

    this.leftZone = this.add.zone(0, 100, 620, 620).setOrigin(0, 0).setInteractive();

    this.leftZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.joyPointerId !== null) return;
      this.joyPointerId = pointer.id;
      const maxX = this.scale.width * 0.45;
      const maxY = this.scale.height - 80;
      this.joyOriginX = Phaser.Math.Clamp(pointer.x, 80, maxX);
      this.joyOriginY = Phaser.Math.Clamp(pointer.y, 180, maxY);
      this.joyBase.setPosition(this.joyOriginX, this.joyOriginY).setAlpha(1);
      this.joyThumb.setPosition(this.joyOriginX, this.joyOriginY).setAlpha(1);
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
      this.joyBase.setPosition(this.joyDefaultX, this.joyDefaultY).setAlpha(0.75);
      this.joyThumb.setPosition(this.joyDefaultX, this.joyDefaultY).setAlpha(0.75);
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
      { action: 'attack', offsetX: 165, offsetY: 135, r: 60, title: '弦劍', color: 0x38bdf8 },
      { action: 'dash', offsetX: 310, offsetY: 105, r: 44, title: '疾行', color: 0x4cc9f0 },
      { action: 'jump', offsetX: 80, offsetY: 260, r: 44, title: '御劍', color: 0x06d6a0 },
      { action: 'skill1', offsetX: 295, offsetY: 220, r: 40, title: '浮聲', color: 0x22d3ee },
      { action: 'skill2', offsetX: 205, offsetY: 290, r: 40, title: '仙身', color: 0x34d399 },
      { action: 'ult', offsetX: 90, offsetY: 375, r: 44, title: '滄瀾', color: 0xffd166 },
    ];

    for (const spec of specs) {
      const circle = this.add
        .circle(0, 0, spec.r, spec.color, 0.28)
        .setStrokeStyle(3, spec.color, 0.9)
        .setInteractive({ useHandCursor: true });

      const label = this.add
        .text(0, 0, spec.title, {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: spec.action === 'attack' ? '24px' : '16px',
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

      circle.on('pointerdown', () => {
        circle.setFillStyle(spec.color, 0.65);
        this.game.events.emit('hud:action', spec.action);
      });

      const onRelease = () => {
        circle.setFillStyle(spec.color, 0.28);
        if (spec.action === 'attack') {
          this.game.events.emit('hud:attackRelease');
        } else if (spec.action === 'skill1') {
          this.game.events.emit('hud:skill1Release');
        }
      };

      circle.on('pointerup', onRelease);
      circle.on('pointerout', onRelease);

      this.buttons.push({
        action: spec.action,
        offsetX: spec.offsetX,
        offsetY: spec.offsetY,
        baseColor: spec.color,
        circle,
        label,
        subLabel,
      });
    }
  }

  private applySnapshot(snap: HudSnapshot): void {
    const isHuohua = snap.activeCharId === 'huohua';
    const hpRatio = Phaser.Math.Clamp(snap.hp / snap.maxHp, 0, 1);
    this.hpFill.setSize(296 * hpRatio, 12);
    this.hpFill.setFillStyle(isHuohua ? 0xfb7185 : 0x06d6a0);
    this.hpText.setText(`${snap.activeName}  HP ${snap.hp} / ${snap.maxHp}`);

    const enRatio = Phaser.Math.Clamp(snap.energy / snap.maxEnergy, 0, 1);
    this.energyFill.setSize(256 * enRatio, 8);
    this.energyText.setText(
      snap.energy >= snap.maxEnergy
        ? isHuohua
          ? '萬我狂歡 READY! (O)'
          : '天光雲影滄瀾興 READY! (O)'
        : `共鳴能量 ${snap.energy} / ${snap.maxEnergy}`
    );

    // Tag-Team switch button state
    const switchReady = snap.switchRemainMs <= 0;
    this.switchBtnBg
      .setAlpha(switchReady ? 0.92 : 0.5)
      .setStrokeStyle(2.5, snap.standbyCharId === 'huohua' ? 0xfb7185 : 0x5eead4, 0.95);
    this.switchBtnLabel.setText(`⇄ ${snap.standbyName}`);
    this.switchBtnSub.setText(
      switchReady
        ? `HP ${snap.standbyHp} (Q)`
        : `${(snap.switchRemainMs / 1000).toFixed(1)}s`
    );

    const inImmortal = !isHuohua && snap.spiritRemainMs > 0;
    const inStream = isHuohua && snap.livestreamActive;
    const showSpecialBar = inImmortal || inStream;

    this.liveBorder.setVisible(inStream);
    this.livePill.setVisible(inStream);
    this.pkBg.setVisible(inStream);
    this.pkLeftFill.setVisible(inStream);
    this.pkRightFill.setVisible(inStream);
    this.pkLeftText.setVisible(inStream);
    this.pkRightText.setVisible(inStream);

    if (inStream) {
      const ratio = Phaser.Math.Clamp(0.56 + (snap.trapStacks / 20) * 0.36, 0.56, 0.92);
      const leftW = Math.round(360 * ratio);
      const rightW = Math.max(20, 360 - leftW);
      this.pkLeftFill.setSize(leftW, 18);
      this.pkRightFill.setSize(rightW, 18);
      const popVal = 1200 + snap.trapStacks * 460;
      this.pkLeftText.setText(`🔥 火星花 ${popVal >= 9999 ? '9999+' : popVal}`);
    }

    this.qinBg.setVisible(!showSpecialBar);
    this.qinFill.setVisible(!showSpecialBar);
    this.qinText.setVisible(!showSpecialBar);
    this.soulBg.setVisible(!showSpecialBar);
    this.soulFill.setVisible(!showSpecialBar);
    this.soulText.setVisible(!showSpecialBar);

    this.intentBg.setVisible(showSpecialBar);
    this.intentFill.setVisible(showSpecialBar);
    this.intentText.setVisible(showSpecialBar);

    if (inImmortal) {
      this.intentFill.setFillStyle(0x38bdf8);
      this.intentFill.setSize(256 * Phaser.Math.Clamp(snap.heartSwordIntent / 100, 0, 1), 8);
      this.intentText.setText(
        snap.heartSwordIntent >= 100
          ? '心劍意滿！按 蕩煞 / 長按斬 施放天鈞蕩煞'
          : `曇體仙身 ${(snap.spiritRemainMs / 1000).toFixed(1)}s  |  心劍意 ${snap.heartSwordIntent}/100`
      );
    } else if (inStream) {
      this.intentFill.setFillStyle(0xfb7185);
      this.intentFill.setSize(256 * Phaser.Math.Clamp(snap.trapStacks / 20, 0, 1), 8);
      this.intentText.setText(
        `火星花連線中  |  互動 ${snap.trapStacks}/20  爆點 ${snap.sparkPoint}  (按百花結算)`
      );
    } else if (isHuohua) {
      this.qinFill.setFillStyle(0xfb7185);
      this.qinFill.setSize(120 * Phaser.Math.Clamp(snap.punchline / 20, 0, 1), 6);
      this.qinText.setText(`笑點 ${snap.punchline}/20`);
      this.soulFill.setFillStyle(0xfacc15);
      this.soulFill.setSize(120 * Phaser.Math.Clamp(snap.sparkPoint / 4, 0, 1), 6);
      this.soulText.setText(`爆點 ${snap.sparkPoint}/4`);
    } else {
      this.qinFill.setFillStyle(0xfef08a);
      this.qinFill.setSize(120 * Phaser.Math.Clamp(snap.qinHeart / 100, 0, 1), 6);
      this.qinText.setText(`琴心 ${snap.qinHeart}`);
      this.soulFill.setFillStyle(0x5eead4);
      this.soulFill.setSize(120 * Phaser.Math.Clamp(snap.swordSoul / 100, 0, 1), 6);
      this.soulText.setText(
        snap.qinHeart >= 100 && snap.swordSoul >= 100
          ? '劍韻 100 (長按弦劍變身!)'
          : `劍韻 ${snap.swordSoul}`
      );
    }

    if (isHuohua && snap.certifiedBanger) {
      this.tianQingBadge
        .setStyle({ color: '#fde047', backgroundColor: '#3b0724' })
        .setText('✦ 好活當賞：百花齊放＆大招追加幕後花手煙火')
        .setVisible(true);
    } else if (!isHuohua && snap.tianQingBuff) {
      this.tianQingBadge
        .setStyle({ color: '#7dd3fc', backgroundColor: '#0c233a' })
        .setText('✦ 天清：下次重擊 / 弦劍 / 天鈞蕩煞 +100%')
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
        b.label.setText(inStream ? '百花' : snap.hudLabels.attackLabel);
      } else if (b.action === 'dash') {
        b.label.setText(snap.hudLabels.dashLabel);
      } else if (b.action === 'jump') {
        b.label.setText(snap.hudLabels.jumpLabel);
      } else if (b.action === 'skill1') {
        b.label.setText(inStream ? '互動' : snap.hudLabels.skill1Label);
        b.circle.setStrokeStyle(inStream ? 4 : 3, inStream ? 0xfacc15 : b.baseColor, 0.95);
        b.subLabel.setText(
          inStream
            ? `${snap.trapStacks}/20`
            : snap.s1RemainMs > 0
              ? `${(snap.s1RemainMs / 1000).toFixed(1)}s`
              : ''
        );
      } else if (b.action === 'skill2') {
        if (isHuohua) {
          b.label.setText(snap.hudLabels.skill2Label);
          const ready = snap.punchline >= 10 || snap.s2RemainMs <= 0;
          b.circle.setStrokeStyle(snap.punchline >= 10 ? 4 : 3, snap.punchline >= 10 ? 0xfacc15 : b.baseColor, 0.95);
          b.circle.setAlpha(ready ? 1 : 0.55);
          b.subLabel.setText(
            snap.punchline >= 10 ? '返場!' : snap.s2RemainMs > 0 ? `${(snap.s2RemainMs / 1000).toFixed(1)}s` : ''
          );
        } else if (inImmortal) {
          b.label.setText(snap.hudLabels.skill2ActiveLabel);
          b.subLabel.setText(
            snap.heartSwordIntent >= 100 ? 'READY' : `${(snap.spiritRemainMs / 1000).toFixed(0)}s`
          );
          b.circle.setStrokeStyle(4, 0xfef08a, 1);
          b.circle.setAlpha(1);
        } else {
          b.label.setText(snap.hudLabels.skill2Label);
          const dualReady = snap.qinHeart >= 100 && snap.swordSoul >= 100;
          const cdReady = snap.s2RemainMs <= 0;
          const canActivate = dualReady || cdReady;
          b.circle.setStrokeStyle(dualReady ? 4 : 3, dualReady ? 0xfef08a : b.baseColor, 0.95);
          b.circle.setAlpha(canActivate ? 1 : 0.55);
          b.subLabel.setText(
            dualReady ? '滿槽!' : snap.s2RemainMs > 0 ? `${(snap.s2RemainMs / 1000).toFixed(1)}s` : ''
          );
        }
      } else if (b.action === 'ult') {
        b.label.setText(snap.hudLabels.ultLabel);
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

  private showUltCutIn(title: string, subtitle: string, textureKey = 'cutin_qingxiao_ult'): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const cy = h * 0.44;
    const bandH = Math.min(220, Math.round(h * 0.44));

    const container = this.add.container(-w, 0).setDepth(50);

    const bg = this.add.rectangle(w / 2, cy, w + 40, bandH, 0x071422, 0.94);
    const items: Phaser.GameObjects.GameObject[] = [bg];

    let maskGfx: Phaser.GameObjects.Graphics | null = null;
    if (this.textures.exists(textureKey)) {
      const art = this.add.image(w / 2, cy, textureKey);
      const scale = Math.max(w / 1280, bandH / 360);
      art.setScale(scale);
      maskGfx = this.make.graphics({});
      maskGfx.fillStyle(0xffffff);
      maskGfx.fillRect(0, cy - bandH / 2, w, bandH);
      art.setMask(maskGfx.createGeometryMask());
      items.push(art);
    }

    const topLine = this.add.rectangle(w / 2, cy - bandH / 2, w + 40, 4, 0x5eead4, 1);
    const botLine = this.add.rectangle(w / 2, cy + bandH / 2, w + 40, 4, 0xffd166, 1);
    items.push(topLine, botLine);

    const titleText = this.add
      .text(w * 0.7, cy - 14, title, {
        fontFamily: 'system-ui, "Noto Sans TC", serif',
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#042f2e',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setShadow(0, 4, '#000000', 10, true, true);

    const subText = this.add
      .text(w * 0.7, cy + 32, subtitle, {
        fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
        fontSize: '18px',
        color: '#ccfbf1',
        stroke: '#042f2e',
        strokeThickness: 5,
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#000000', 8, true, true);

    items.push(titleText, subText);
    container.add(items);

    this.tweens.add({
      targets: container,
      x: 0,
      duration: 180,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.time.delayedCall(620, () => {
          this.tweens.add({
            targets: container,
            x: w,
            alpha: 0,
            duration: 220,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              container.destroy();
              maskGfx?.destroy();
            },
          });
        });
      },
    });
  }
}
