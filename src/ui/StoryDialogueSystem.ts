import Phaser from 'phaser';
import { CharacterId } from '../characters/types';
import { DialogueLine } from '../data/storyDialogues';
import { FUSION_COLORS, createObsidianNineSlicePanel, drawChamferedRect } from './FusionUI';
import { FONT_MONO, FONT_TITLE, FONT_UI } from './fonts';

/**
 * 3-Layer Lightweight Worldview Narrative UI (runs inside HUDScene logical 720p space):
 * - Layer 1: Skippable 15s Dual-Portrait Cinema Dialogue Bar (tap anywhere to advance, 1-tap Skip button)
 * - Layer 2: Non-intrusive Left-Edge Tactical Comms Bubble during gameplay events (zero control lock!)
 */
export class StoryDialogueSystem {
  private readonly scene: Phaser.Scene;
  private modalRoot: Phaser.GameObjects.Container | null = null;
  private chatterRoot: Phaser.GameObjects.Container | null = null;
  private chatterTimer: Phaser.Time.TimerEvent | null = null;
  private activeLines: DialogueLine[] = [];
  private lineIdx = 0;
  private onCompleteCb: (() => void) | null = null;
  private autoStepTimer: Phaser.Time.TimerEvent | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isDialogueOpen(): boolean {
    return this.modalRoot !== null;
  }

  public playDialogue(
    lines: DialogueLine[],
    logicalW: number,
    logicalH: number,
    onComplete?: () => void
  ): void {
    this.closeDialogue(false);
    if (lines.length === 0) {
      onComplete?.();
      return;
    }

    this.activeLines = lines;
    this.lineIdx = 0;
    this.onCompleteCb = onComplete ?? null;

    const root = this.scene.add.container(0, 0).setDepth(72);
    this.modalRoot = root;

    // Subtle lower-screen cinematic vignette + full-screen tap-to-advance catcher
    const hitZone = this.scene.add
      .rectangle(logicalW / 2, logicalH / 2, logicalW + 80, logicalH + 80, 0x020617, 0.34)
      .setInteractive({ useHandCursor: true });

    const boxW = Math.min(880, logicalW - 96);
    const boxH = 136;
    const boxX = logicalW / 2;
    const boxY = logicalH - 96;

    // Left & Right 7-head-tall Card / Bust Portrait slots rising above the dialogue plaque
    const leftPortrait = this.scene.add
      .image(boxX - boxW / 2 + 76, boxY - 38, '__WHITE')
      .setVisible(false);
    const rightPortrait = this.scene.add
      .image(boxX + boxW / 2 - 76, boxY - 38, '__WHITE')
      .setVisible(false);

    const panelNineSlice = createObsidianNineSlicePanel(
      this.scene,
      boxX,
      boxY,
      boxW,
      boxH,
      { alpha: 0.96, showCrest: false }
    );
    const panelGfx = this.scene.add.graphics();
    const speakerPillGfx = this.scene.add.graphics();

    const speakerTxt = this.scene.add
      .text(boxX - boxW / 2 + 162, boxY - 48, '', {
        fontFamily: FONT_TITLE,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#040814',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5);

    const bodyTxt = this.scene.add
      .text(boxX - boxW / 2 + 162, boxY - 14, '', {
        fontFamily: FONT_UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#f1f5f9',
        stroke: '#040814',
        strokeThickness: 2.5,
        wordWrap: { width: boxW - 220, useAdvancedWrap: true },
        lineSpacing: 5,
      })
      .setOrigin(0, 0);

    const nextHint = this.scene.add
      .text(boxX + boxW / 2 - 22, boxY + 46, '點擊繼續 ▾', {
        fontFamily: FONT_MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#99f6e4',
      })
      .setOrigin(1, 0.5);

    this.scene.tweens.add({
      targets: nextHint,
      alpha: { from: 0.45, to: 1 },
      duration: 520,
      yoyo: true,
      repeat: -1,
    });

    // Top-right 1-tap instant SKIP pill
    const skipX = logicalW - 92;
    const skipY = 44;
    const skipGfx = this.scene.add.graphics();
    drawChamferedRect(skipGfx, skipX, skipY, 124, 38, 9, 0x091224, 0.92, FUSION_COLORS.gold, 0.9, 1.6);
    const skipTxt = this.scene.add
      .text(skipX, skipY, '跳過劇情 ▸▸', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fef08a',
      })
      .setOrigin(0.5);
    const skipZone = this.scene.add
      .zone(skipX, skipY, 134, 48)
      .setInteractive({ useHandCursor: true });

    skipZone.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      ev: Phaser.Types.Input.EventData
    ) => {
      ev.stopPropagation();
      this.closeDialogue(true);
    });

    const renderCurrentLine = () => {
      if (!this.modalRoot) return;
      const line = this.activeLines[this.lineIdx];
      if (!line) {
        this.closeDialogue(true);
        return;
      }

      panelGfx.clear();
      panelGfx.lineStyle(1.4, line.accentColor, 0.72);
      panelGfx.lineBetween(boxX - boxW / 2 + 156, boxY - 30, boxX + boxW / 2 - 34, boxY - 30);

      const isLeft = line.side === 'left';
      const textLeft = isLeft ? boxX - boxW / 2 + 162 : boxX - boxW / 2 + 34;
      speakerPillGfx.clear();
      speakerTxt
        .setPosition(textLeft, boxY - 46)
        .setText(`${line.speakerName}  ·  ${line.speakerTitle}`)
        .setColor(`#${line.accentColor.toString(16).padStart(6, '0')}`);

      bodyTxt
        .setPosition(textLeft, boxY - 18)
        .setWordWrapWidth(boxW - 196)
        .setText(line.text);

      nextHint.setText(
        this.lineIdx >= this.activeLines.length - 1 ? '點擊開戰 ⚔' : `點擊繼續 (${this.lineIdx + 1}/${this.activeLines.length}) ▾`
      );

      // Prefer transparent RGBA stand/bust portraits over opaque rectangular JPG cards
      const standKey = line.speakerId !== 'director' ? `stand_${line.speakerId}` : '';
      const bustKey = line.speakerId !== 'director' ? `portrait_${line.speakerId}` : '';
      const chosenKey =
        standKey && this.scene.textures.exists(standKey)
          ? standKey
          : bustKey && this.scene.textures.exists(bustKey)
            ? bustKey
            : '';

      if (chosenKey) {
        const activeImg = isLeft ? leftPortrait : rightPortrait;
        const idleImg = isLeft ? rightPortrait : leftPortrait;
        const isStand = chosenKey.startsWith('stand_');
        activeImg
          .setTexture(chosenKey)
          .setDisplaySize(isStand ? 136 : 132, isStand ? 176 : 132)
          .setAlpha(1)
          .setTint(0xffffff)
          .setVisible(true);
        if (idleImg.visible) {
          idleImg.setAlpha(0.45).setTint(0x94a3b8);
        }
      }

      if (this.autoStepTimer) this.autoStepTimer.remove(false);
      this.autoStepTimer = this.scene.time.delayedCall(4600, () => {
        this.advanceLine(renderCurrentLine);
      });
    };

    hitZone.on('pointerdown', () => {
      this.advanceLine(renderCurrentLine);
    });

    root.add([
      hitZone,
      leftPortrait,
      rightPortrait,
      panelNineSlice,
      panelGfx,
      speakerPillGfx,
      speakerTxt,
      bodyTxt,
      nextHint,
      skipGfx,
      skipTxt,
      skipZone,
    ]);

    renderCurrentLine();
  }

  private advanceLine(renderFn: () => void): void {
    this.lineIdx += 1;
    if (this.lineIdx >= this.activeLines.length) {
      this.closeDialogue(true);
    } else {
      renderFn();
    }
  }

  public closeDialogue(fireCallback = true): void {
    if (this.autoStepTimer) {
      this.autoStepTimer.remove(false);
      this.autoStepTimer = null;
    }
    if (this.modalRoot) {
      if (this.modalRoot.scene) this.modalRoot.destroy(true);
      this.modalRoot = null;
    }
    const cb = this.onCompleteCb;
    this.onCompleteCb = null;
    this.activeLines = [];
    if (fireCallback && cb) {
      cb();
    }
  }

  /**
   * Layer 2: Non-intrusive Left-Edge Tactical Comms Bubble (3.4s auto-dismiss, never blocks touch input!)
   */
  public showSideChatter(
    speakerId: CharacterId,
    speakerName: string,
    themeColor: number,
    text: string,
    safeLeft: number,
    safeTop: number
  ): void {
    if (this.chatterTimer) {
      this.chatterTimer.remove(false);
      this.chatterTimer = null;
    }
    if (this.chatterRoot) {
      if (this.chatterRoot.scene) this.chatterRoot.destroy(true);
      this.chatterRoot = null;
    }

    const x = safeLeft + 12;
    const y = safeTop + 158;
    const w = 356;
    const h = 64;

    const root = this.scene.add.container(x - 28, y).setDepth(34).setAlpha(0);
    this.chatterRoot = root;

    const g = this.scene.add.graphics();
    drawChamferedRect(g, w / 2, h / 2, w, h, 10, 0x071020, 0.88, themeColor, 0.86, 1.5);
    g.fillStyle(themeColor, 0.95);
    g.fillRect(4, 10, 3.5, h - 20);

    const pKey = `portrait_${speakerId}`;
    const items: Phaser.GameObjects.GameObject[] = [g];
    if (this.scene.textures.exists(pKey)) {
      const av = this.scene.add.image(34, h / 2, pKey).setDisplaySize(44, 44);
      const ring = this.scene.add.circle(34, h / 2, 23, 0x000000, 0).setStrokeStyle(1.6, themeColor, 0.95);
      items.push(av, ring);
    }

    const head = this.scene.add
      .text(66, 15, `📡 ${speakerName} · 戰術通訊`, {
        fontFamily: FONT_TITLE,
        fontSize: '12px',
        fontStyle: 'bold',
        color: `#${themeColor.toString(16).padStart(6, '0')}`,
      })
      .setOrigin(0, 0.5);

    const body = this.scene.add
      .text(66, 26, text, {
        fontFamily: FONT_UI,
        fontSize: '12.5px',
        color: '#e2e8f0',
        wordWrap: { width: w - 78, useAdvancedWrap: true },
        lineSpacing: 2,
      })
      .setOrigin(0, 0);

    items.push(head, body);
    root.add(items);

    this.scene.tweens.add({
      targets: root,
      x,
      alpha: 1,
      duration: 210,
      ease: 'Cubic.easeOut',
    });

    this.chatterTimer = this.scene.time.delayedCall(3400, () => {
      this.chatterTimer = null;
      if (!root.scene) return;
      this.scene.tweens.add({
        targets: root,
        x: x - 20,
        alpha: 0,
        duration: 240,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (this.chatterRoot === root) this.chatterRoot = null;
          if (root.scene) root.destroy(true);
        },
      });
    });
  }

  public destroy(): void {
    this.closeDialogue(false);
    if (this.chatterTimer) {
      this.chatterTimer.remove(false);
      this.chatterTimer = null;
    }
    if (this.chatterRoot?.scene) {
      this.chatterRoot.destroy(true);
    }
    this.chatterRoot = null;
  }
}
