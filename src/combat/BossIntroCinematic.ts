import Phaser from 'phaser';
import { RENDER_SCALE, getScreenSpaceViewport } from '../core/DisplayScale';
import { EnemyUnit } from '../entities/EnemyUnit';
import { FONT_DISPLAY, FONT_TITLE, FONT_UI } from '../ui/fonts';

export interface BossIntroOptions {
  eyebrow: string;
  title: string;
  subtitle: string;
  accentColor?: number;
  onComplete: () => void;
}

/**
 * Reusable 3-beat Boss Encounter Cinematic (2.35s, skippable on any tap/key):
 *  Beat 1 (0.00–0.85s): 7.5% gold-trimmed letterbox + dim backdrop + camera zoomTo(1.18) on Boss drop-in
 *  Beat 2 (0.85–1.85s): Impact shockwave + camera shake + bottom deep-indigo/gold tactical nameplate
 *  Beat 3 (1.85–2.35s): Camera zoom back to 1.0 + 0.14s white flash -> combat start
 */
export class BossIntroCinematic {
  private readonly scene: Phaser.Scene;
  private readonly boss: EnemyUnit;
  private readonly opts: BossIntroOptions;

  private active = true;
  private readonly timers: Phaser.Time.TimerEvent[] = [];
  private readonly uiObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly dropProxy = { offsetY: -380, alpha: 0.15 };
  private topBar!: Phaser.GameObjects.Rectangle;
  private bottomBar!: Phaser.GameObjects.Rectangle;
  private topTrim!: Phaser.GameObjects.Rectangle;
  private bottomTrim!: Phaser.GameObjects.Rectangle;
  private veil!: Phaser.GameObjects.Rectangle;
  private cardContainer!: Phaser.GameObjects.Container;
  private skipText!: Phaser.GameObjects.Text;
  private readonly onSkipPointer: () => void;
  private readonly onSkipKey: () => void;
  private readonly targetY: number;

  constructor(scene: Phaser.Scene, boss: EnemyUnit, opts: BossIntroOptions) {
    this.scene = scene;
    this.boss = boss;
    this.opts = opts;
    this.boss.snapToGround();
    this.targetY = boss.sprite.y;

    this.onSkipPointer = () => this.finish(true);
    this.onSkipKey = () => this.finish(true);

    this.start();
  }

  public isActive(): boolean {
    return this.active;
  }

  private start(): void {
    const cam = this.scene.cameras.main;
    const vp = getScreenSpaceViewport(this.scene);
    const barH = Math.max(44, Math.round(vp.height * 0.078));
    const accent = this.opts.accentColor ?? 0x5eead4;

    // 1. Subtle dim veil (behind boss/hero depth 10-11, centered with +80 margin)
    this.veil = this.scene.add
      .rectangle(vp.centerX, vp.centerY, vp.width + 120, vp.height + 120, 0x020617, 0)
      .setScrollFactor(0)
      .setDepth(8);
    this.uiObjects.push(this.veil);
    this.scene.tweens.add({
      targets: this.veil,
      fillAlpha: 0.42,
      duration: 280,
      ease: 'Sine.easeOut',
    });

    // 2. Top & bottom 7.5% letterbox bars with 2px faction/gold trim
    this.topBar = this.scene.add
      .rectangle(vp.centerX, vp.top - barH / 2, vp.width + 120, barH, 0x020617, 0.96)
      .setScrollFactor(0)
      .setDepth(90);
    this.bottomBar = this.scene.add
      .rectangle(vp.centerX, vp.bottom + barH / 2, vp.width + 120, barH, 0x020617, 0.96)
      .setScrollFactor(0)
      .setDepth(90);
    this.topTrim = this.scene.add
      .rectangle(vp.centerX, vp.top, vp.width + 120, 2, 0xfacc15, 0.85)
      .setScrollFactor(0)
      .setDepth(91);
    this.bottomTrim = this.scene.add
      .rectangle(vp.centerX, vp.bottom, vp.width + 120, 2, 0xfacc15, 0.85)
      .setScrollFactor(0)
      .setDepth(91);
    this.uiObjects.push(this.topBar, this.bottomBar, this.topTrim, this.bottomTrim);

    this.scene.tweens.add({
      targets: this.topBar,
      y: vp.top + barH / 2,
      duration: 240,
      ease: 'Cubic.easeOut',
    });
    this.scene.tweens.add({
      targets: this.topTrim,
      y: vp.top + barH,
      duration: 240,
      ease: 'Cubic.easeOut',
    });
    this.scene.tweens.add({
      targets: this.bottomBar,
      y: vp.bottom - barH / 2,
      duration: 240,
      ease: 'Cubic.easeOut',
    });
    this.scene.tweens.add({
      targets: this.bottomTrim,
      y: vp.bottom - barH,
      duration: 240,
      ease: 'Cubic.easeOut',
    });

    // 3. Bottom tactical Boss nameplate card (hidden until landing beat)
    const cardW = Math.min(540, vp.width - 72);
    const cardH = 92;
    this.cardContainer = this.scene.add
      .container(vp.centerX, vp.bottom - barH - cardH / 2 - 18)
      .setScrollFactor(0)
      .setDepth(92)
      .setAlpha(0);
    this.uiObjects.push(this.cardContainer);

    const cardGfx = this.scene.add.graphics();
    cardGfx.fillStyle(0x020617, 0.92);
    cardGfx.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
    cardGfx.lineStyle(2.5, 0xfacc15, 0.95);
    cardGfx.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
    cardGfx.lineStyle(1.3, accent, 0.78);
    cardGfx.strokeRoundedRect(-cardW / 2 + 4, -cardH / 2 + 4, cardW - 8, cardH - 8, 7);

    const eyebrowTxt = this.scene.add
      .text(0, -27, this.opts.eyebrow, {
        fontFamily: FONT_DISPLAY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#facc15',
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    const titleTxt = this.scene.add
      .text(0, 1, this.opts.title, {
        fontFamily: FONT_TITLE,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#020617',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const subTxt = this.scene.add
      .text(0, 27, this.opts.subtitle, {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#99f6e4',
      })
      .setOrigin(0.5);

    this.cardContainer.add([cardGfx, eyebrowTxt, titleTxt, subTxt]);

    // 4. Persistent bottom-right skip prompt
    this.skipText = this.scene.add
      .text(vp.right - 22, vp.bottom - Math.round(barH / 2), '點擊任意處跳過 ▸', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#e2e8f0',
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(95);
    this.uiObjects.push(this.skipText);

    // Delay skip listener slightly (180ms) so the click that triggered wave switch doesn't insta-skip
    this.timers.push(
      this.scene.time.delayedCall(180, () => {
        if (!this.active) return;
        this.scene.input.once('pointerdown', this.onSkipPointer);
        this.scene.input.keyboard?.once('keydown', this.onSkipKey);
      })
    );

    // Beat 1 (0.00–0.85s): Boss sky drop via visual intro offset (collider remains parked on groundY)
    this.dropProxy.offsetY = -380;
    this.dropProxy.alpha = 0.15;
    this.boss.setIntroState(true, this.dropProxy.offsetY, this.dropProxy.alpha);

    cam.pan(this.boss.sprite.x, this.targetY - 40, 760, 'Sine.easeInOut', true);
    cam.zoomTo(1.18 * RENDER_SCALE, 760, 'Sine.easeInOut', true);

    this.scene.tweens.add({
      targets: this.dropProxy,
      offsetY: 0,
      alpha: 1,
      duration: 780,
      ease: 'Expo.easeIn',
      onUpdate: () => {
        if (!this.active) return;
        this.boss.setIntroState(true, this.dropProxy.offsetY, this.dropProxy.alpha);
      },
    });

    // Beat 2 (0.85s): Landing shockwave + squash + shake + tactical nameplate reveal
    this.timers.push(
      this.scene.time.delayedCall(820, () => {
        if (!this.active) return;
        this.boss.setIntroState(true, 0, 1);
        this.boss.triggerSquash(-0.14);
        cam.shake(260, 0.014);
        this.spawnLandingShockwave(this.boss.sprite.x, this.boss.body.bottom - 2);

        this.cardContainer.setScale(0.94);
        this.scene.tweens.add({
          targets: this.cardContainer,
          alpha: 1,
          scale: 1,
          duration: 240,
          ease: 'Back.easeOut',
        });
      })
    );

    // Beat 3 (1.85–2.35s): Camera zoom back + 0.14s white flash -> combat start
    this.timers.push(
      this.scene.time.delayedCall(1860, () => {
        if (!this.active) return;
        cam.zoomTo(RENDER_SCALE, 380, 'Cubic.easeOut', true);
        this.scene.tweens.add({
          targets: [this.cardContainer, this.veil],
          alpha: 0,
          duration: 320,
          ease: 'Quad.easeOut',
        });
      })
    );

    this.timers.push(
      this.scene.time.delayedCall(2240, () => {
        if (!this.active) return;
        cam.flash(140, 255, 255, 255, false);
        this.finish(false);
      })
    );
  }

  private spawnLandingShockwave(x: number, y: number): void {
    const outer = this.scene.add
      .ellipse(x, y, 72, 22, 0xfacc15, 0)
      .setStrokeStyle(5, 0xfacc15, 0.96)
      .setDepth(19);
    const inner = this.scene.add
      .ellipse(x, y, 42, 14, 0xffffff, 0)
      .setStrokeStyle(3, 0xffffff, 0.95)
      .setDepth(20);
    this.scene.tweens.add({
      targets: outer,
      scaleX: 5.2,
      scaleY: 3.4,
      alpha: 0,
      duration: 460,
      ease: 'Cubic.easeOut',
      onComplete: () => outer.destroy(),
    });
    this.scene.tweens.add({
      targets: inner,
      scaleX: 3.8,
      scaleY: 2.6,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.easeOut',
      onComplete: () => inner.destroy(),
    });
  }

  public finish(skipped: boolean): void {
    if (!this.active) return;
    this.active = false;

    this.scene.input.off('pointerdown', this.onSkipPointer);
    this.scene.input.keyboard?.off('keydown', this.onSkipKey);

    for (const t of this.timers) {
      t.remove(false);
    }
    this.timers.length = 0;

    this.scene.tweens.killTweensOf(this.dropProxy);
    if (this.boss.sprite.active) {
      this.boss.setIntroState(false, 0, 1);
      this.boss.snapToGround();
    }

    const cam = this.scene.cameras.main;
    if (skipped) {
      cam.zoomTo(RENDER_SCALE, 180, 'Quad.easeOut', true);
    }

    for (const obj of this.uiObjects) {
      obj.destroy();
    }
    this.uiObjects.length = 0;

    this.opts.onComplete();
  }

  public destroy(): void {
    this.finish(true);
  }
}
