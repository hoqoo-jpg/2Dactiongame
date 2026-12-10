import Phaser from 'phaser';
import { ActionName } from '../input/InputManager';
import { HudSnapshot } from './BattleScene';

interface ActionButtonRef {
  action: ActionName;
  offsetX: number;
  offsetY: number;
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
  private comboText!: Phaser.GameObjects.Text;
  private controlsHint!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;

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
    this.hpBg = this.add.rectangle(180, 38, 300, 18, 0x0b0d14, 0.85).setStrokeStyle(2, 0x4a5568);
    this.hpFill = this.add.rectangle(32, 38, 296, 14, 0x06d6a0).setOrigin(0, 0.5);
    this.hpText = this.add.text(36, 20, 'HP 100 / 100', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#f4f1ea',
    });

    this.energyBg = this.add.rectangle(160, 66, 260, 14, 0x0b0d14, 0.85).setStrokeStyle(2, 0x4a5568);
    this.energyFill = this.add.rectangle(32, 66, 0, 10, 0xffd166).setOrigin(0, 0.5);
    this.energyText = this.add.text(36, 78, 'ULT 30 / 100', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#ffd166',
    });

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
        'PC: A/D移動 | Space二段跳 | J普攻(長按重擊) | K閃避 | U/I技能 | O必殺',
        {
          fontFamily: 'system-ui, "Noto Sans TC", sans-serif',
          fontSize: '13px',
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
  }

  private getSafeInsets(): { left: number; right: number; top: number; bottom: number } {
    const style = getComputedStyle(document.documentElement);
    const parsePx = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
    return {
      left: Math.max(24, parsePx('--safe-left')),
      right: Math.max(24, parsePx('--safe-right')),
      top: Math.max(20, parsePx('--safe-top')),
      bottom: Math.max(16, parsePx('--safe-bottom')),
    };
  }

  private layoutHUD(width: number, height: number): void {
    const safe = this.getSafeInsets();
    const isTouchOnly = window.matchMedia('(pointer: coarse)').matches;

    this.hpText.setPosition(safe.left + 4, safe.top - 2);
    this.hpBg.setPosition(safe.left + 150, safe.top + 26);
    this.hpFill.setPosition(safe.left + 2, safe.top + 26);

    this.energyBg.setPosition(safe.left + 130, safe.top + 52);
    this.energyFill.setPosition(safe.left + 2, safe.top + 52);
    this.energyText.setPosition(safe.left + 4, safe.top + 64);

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
      b.label.setPosition(bx, by - 4);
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
    // Offsets from bottom-right corner (width - offsetX, height - offsetY)
    const specs: Array<{
      action: ActionName;
      offsetX: number;
      offsetY: number;
      r: number;
      title: string;
      color: number;
    }> = [
      { action: 'attack', offsetX: 165, offsetY: 135, r: 60, title: 'ATK', color: 0xe63946 },
      { action: 'dash', offsetX: 310, offsetY: 105, r: 44, title: 'DASH', color: 0x4cc9f0 },
      { action: 'jump', offsetX: 80, offsetY: 260, r: 44, title: 'JUMP', color: 0x06d6a0 },
      { action: 'skill1', offsetX: 295, offsetY: 220, r: 40, title: 'S1', color: 0x3a86ff },
      { action: 'skill2', offsetX: 205, offsetY: 290, r: 40, title: 'S2', color: 0xb5179e },
      { action: 'ult', offsetX: 90, offsetY: 375, r: 44, title: 'ULT', color: 0xffd166 },
    ];

    for (const spec of specs) {
      const circle = this.add
        .circle(0, 0, spec.r, spec.color, 0.3)
        .setStrokeStyle(3, spec.color, 0.9)
        .setInteractive({ useHandCursor: true });

      const label = this.add
        .text(0, 0, spec.title, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: spec.action === 'attack' ? '22px' : '16px',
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
        circle.setFillStyle(spec.color, 0.3);
        if (spec.action === 'attack') {
          this.game.events.emit('hud:attackRelease');
        }
      };

      circle.on('pointerup', onRelease);
      circle.on('pointerout', onRelease);

      this.buttons.push({
        action: spec.action,
        offsetX: spec.offsetX,
        offsetY: spec.offsetY,
        circle,
        label,
        subLabel,
      });
    }
  }

  private applySnapshot(snap: HudSnapshot): void {
    const hpRatio = Phaser.Math.Clamp(snap.hp / snap.maxHp, 0, 1);
    this.hpFill.setSize(296 * hpRatio, 14);
    this.hpText.setText(`HP ${snap.hp} / ${snap.maxHp}`);

    const enRatio = Phaser.Math.Clamp(snap.energy / snap.maxEnergy, 0, 1);
    this.energyFill.setSize(256 * enRatio, 10);
    this.energyText.setText(
      snap.energy >= snap.maxEnergy ? 'ULT READY! (O)' : `ULT ${snap.energy} / ${snap.maxEnergy}`
    );

    this.comboText.setText(snap.combo > 0 ? `${snap.combo} HIT` : '');

    for (const b of this.buttons) {
      if (b.action === 'skill1') {
        b.subLabel.setText(
          snap.s1RemainMs > 0 ? `${(snap.s1RemainMs / 1000).toFixed(1)}s` : ''
        );
      } else if (b.action === 'skill2') {
        b.subLabel.setText(
          snap.s2RemainMs > 0 ? `${(snap.s2RemainMs / 1000).toFixed(1)}s` : ''
        );
      } else if (b.action === 'ult') {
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
}
