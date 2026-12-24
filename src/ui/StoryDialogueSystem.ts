import Phaser from 'phaser';
import { CharacterId } from '../characters/types';
import { DialogueLine } from '../data/storyDialogues';
import { ROSTER_CATALOG } from '../data/rosterCatalog';
import { FUSION_COLORS, createObsidianNineSlicePanel, drawChamferedRect } from './FusionUI';
import { FONT_MONO, FONT_TITLE, FONT_UI } from './fonts';

interface PortraitSlot {
  container: Phaser.GameObjects.Container;
  artImg: Phaser.GameObjects.Image;
  frameImg: Phaser.GameObjects.Image | null;
  baseY: number;
  hasSpeaker: boolean;
}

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

  private resolveSpeakerVisualKeys(speakerId: CharacterId | 'director'): {
    artKey: string;
    frameKey: string;
    isCard: boolean;
  } {
    if (speakerId === 'director') {
      return { artKey: '', frameKey: '', isCard: false };
    }
    const cardKey = `card_${speakerId}`;
    const bustKey = `portrait_${speakerId}`;
    const isHsr = ROSTER_CATALOG.find((e) => e.id === speakerId)?.faction === 'HSR';
    const frameKey = isHsr ? 'ui_frame_card_hsr' : 'ui_frame_card_wuwa';

    if (this.scene.textures.exists(cardKey)) {
      return { artKey: cardKey, frameKey, isCard: true };
    }
    if (this.scene.textures.exists(bustKey)) {
      return { artKey: bustKey, frameKey: 'ui_frame_avatar_ring', isCard: false };
    }
    return { artKey: '', frameKey: '', isCard: false };
  }

  private buildPortraitSlot(x: number, baseY: number): PortraitSlot {
    const container = this.scene.add.container(x, baseY).setVisible(false);
    const backing = this.scene.add
      .rectangle(0, 0, 114, 186, 0x050b18, 0.92)
      .setStrokeStyle(1.5, FUSION_COLORS.gold, 0.7);
    const artImg = this.scene.add.image(0, 0, '__WHITE').setDisplaySize(112, 184);
    const frameImg = this.scene.textures.exists('ui_frame_card_wuwa')
      ? this.scene.add.image(0, 0, 'ui_frame_card_wuwa').setDisplaySize(124, 196)
      : null;

    if (frameImg) {
      container.add([backing, artImg, frameImg]);
    } else {
      container.add([backing, artImg]);
    }
    return { container, artImg, frameImg, baseY, hasSpeaker: false };
  }

  private applySpeakerToSlot(slot: PortraitSlot, speakerId: CharacterId | 'director'): void {
    const { artKey, frameKey, isCard } = this.resolveSpeakerVisualKeys(speakerId);
    if (!artKey) return;
    slot.artImg
      .setTexture(artKey)
      .setDisplaySize(isCard ? 112 : 112, isCard ? 184 : 112);
    if (slot.frameImg && frameKey && this.scene.textures.exists(frameKey)) {
      slot.frameImg
        .setTexture(frameKey)
        .setDisplaySize(isCard ? 124 : 126, isCard ? 196 : 126)
        .setVisible(true);
    }
    slot.hasSpeaker = true;
    slot.container.setVisible(true);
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

    const hitZone = this.scene.add
      .rectangle(logicalW / 2, logicalH / 2, logicalW + 80, logicalH + 80, 0x020617, 0.34)
      .setInteractive({ useHandCursor: true });

    const boxW = Math.min(900, logicalW - 84);
    const boxH = 140;
    const boxX = logicalW / 2;
    const boxY = logicalH - 94;

    const panelNineSlice = createObsidianNineSlicePanel(
      this.scene,
      boxX,
      boxY,
      boxW,
      boxH,
      { alpha: 0.97, showCrest: false }
    );
    const panelGfx = this.scene.add.graphics();

    // Dual 7-head-tall framed portrait cards mounted IN FRONT OF the dialogue plaque corners!
    const leftSlot = this.buildPortraitSlot(boxX - boxW / 2 + 80, boxY - 32);
    const rightSlot = this.buildPortraitSlot(boxX + boxW / 2 - 80, boxY - 32);

    // Pre-populate both sides so both conversation partners appear face-to-face immediately
    const firstLeft = lines.find((l) => l.side === 'left');
    const firstRight = lines.find((l) => l.side === 'right');
    if (firstLeft) this.applySpeakerToSlot(leftSlot, firstLeft.speakerId);
    if (firstRight) this.applySpeakerToSlot(rightSlot, firstRight.speakerId);

    const textLeft = boxX - boxW / 2 + 160;
    const textRight = boxX + boxW / 2 - 160;
    const safeTextWidth = Math.max(260, textRight - textLeft);

    const speakerTxt = this.scene.add
      .text(textLeft, boxY - 46, '', {
        fontFamily: FONT_TITLE,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#040814',
        strokeThickness: 3.5,
      })
      .setOrigin(0, 0.5);

    const bodyTxt = this.scene.add
      .text(textLeft, boxY - 18, '', {
        fontFamily: FONT_UI,
        fontSize: '15.5px',
        fontStyle: 'bold',
        color: '#f1f5f9',
        stroke: '#040814',
        strokeThickness: 2.5,
        wordWrap: { width: safeTextWidth, useAdvancedWrap: true },
        lineSpacing: 5,
      })
      .setOrigin(0, 0);

    const nextHint = this.scene.add
      .text(textRight, boxY + 44, '點擊繼續 ▾', {
        fontFamily: FONT_MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#99f6e4',
        stroke: '#040814',
        strokeThickness: 2.5,
      })
      .setOrigin(1, 0.5);

    this.scene.tweens.add({
      targets: nextHint,
      alpha: { from: 0.45, to: 1 },
      duration: 520,
      yoyo: true,
      repeat: -1,
    });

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

    const setSlotActive = (slot: PortraitSlot, active: boolean) => {
      if (!slot.hasSpeaker) return;
      slot.container.setY(active ? slot.baseY - 6 : slot.baseY + 2);
      slot.container.setScale(active ? 1.03 : 0.96);
      slot.container.setAlpha(active ? 1 : 0.52);
      slot.artImg.setTint(active ? 0xffffff : 0x94a3b8);
      slot.frameImg?.setTint(active ? 0xffffff : 0x94a3b8);
    };

    const renderCurrentLine = () => {
      if (!this.modalRoot) return;
      const line = this.activeLines[this.lineIdx];
      if (!line) {
        this.closeDialogue(true);
        return;
      }

      panelGfx.clear();
      panelGfx.lineStyle(1.4, line.accentColor, 0.72);
      panelGfx.lineBetween(textLeft, boxY - 28, textRight, boxY - 28);

      const isLeft = line.side === 'left';
      const activeSlot = isLeft ? leftSlot : rightSlot;
      const idleSlot = isLeft ? rightSlot : leftSlot;

      this.applySpeakerToSlot(activeSlot, line.speakerId);
      setSlotActive(activeSlot, true);
      setSlotActive(idleSlot, false);

      speakerTxt
        .setText(`${line.speakerName}  ·  ${line.speakerTitle}`)
        .setColor(`#${line.accentColor.toString(16).padStart(6, '0')}`);

      bodyTxt.setText(line.text);

      nextHint.setText(
        this.lineIdx >= this.activeLines.length - 1
          ? '點擊開戰 ⚔'
          : `點擊繼續 (${this.lineIdx + 1}/${this.activeLines.length}) ▾`
      );

      if (this.autoStepTimer) this.autoStepTimer.remove(false);
      this.autoStepTimer = this.scene.time.delayedCall(4600, () => {
        this.advanceLine(renderCurrentLine);
      });
    };

    hitZone.on('pointerdown', () => {
      this.advanceLine(renderCurrentLine);
    });

    // Z-order: panelNineSlice FIRST, then leftSlot & rightSlot IN FRONT OF the panel!
    root.add([
      hitZone,
      panelNineSlice,
      panelGfx,
      leftSlot.container,
      rightSlot.container,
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
