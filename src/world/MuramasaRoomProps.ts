import Phaser from 'phaser';
import { CharacterId } from '../characters/types';
import { gameState } from '../core/GameState';
import {
  BarrierKind,
  RoomExitSpec,
  RoomLoreTabletSpec,
  RoomNodeSpec,
} from '../data/stage1RoomGraph';
import { FONT_MONO, FONT_TITLE, FONT_UI } from '../ui/fonts';

export interface MuramasaPropsCallbacks {
  onExitTriggered: (exit: RoomExitSpec) => void;
  onBarrierBroken: (exit: RoomExitSpec, barrier: BarrierKind) => void;
  onSanctuaryHealed: () => void;
  onLoreInspected: (title: string, lines: [string, string]) => void;
  onWrongBarrierHint: (msg: string, requiredHero?: CharacterId) => void;
}

interface ExitInstance {
  spec: RoomExitSpec;
  worldX: number;
  worldY: number;
  unlocked: boolean;
  hp: number;
  maxHp: number;
  flashMs: number;
  container: Phaser.GameObjects.Container;
  frameImg: Phaser.GameObjects.Image | null;
  coreSprite: Phaser.GameObjects.Sprite | null;
  baseGlow: Phaser.GameObjects.Ellipse;
  fallbackGfx: Phaser.GameObjects.Graphics;
  labelTxt: Phaser.GameObjects.Text;
  subTxt: Phaser.GameObjects.Text;
  lastStateSig: string;
}

export function ensureStage1PropAnims(scene: Phaser.Scene): void {
  const defs: Array<{ animKey: string; texKey: string; fps: number }> = [
    { animKey: 'prop_portal_vortex_loop', texKey: 'prop_portal_vortex_strip', fps: 13 },
    { animKey: 'prop_tea_steam_loop', texKey: 'prop_tea_steam_strip', fps: 10 },
    { animKey: 'prop_barrier_chisa_loop', texKey: 'prop_barrier_chisa_strip', fps: 13 },
    { animKey: 'prop_barrier_huohua_loop', texKey: 'prop_barrier_huohua_strip', fps: 12 },
    { animKey: 'prop_barrier_white_qi_loop', texKey: 'prop_barrier_white_qi_strip', fps: 12 },
  ];
  for (const d of defs) {
    if (!scene.anims.exists(d.animKey) && scene.textures.exists(d.texKey)) {
      scene.anims.create({
        key: d.animKey,
        frames: scene.anims.generateFrameNumbers(d.texKey, { start: 0, end: 3 }),
        frameRate: d.fps,
        repeat: -1,
      });
    }
  }
}

export class MuramasaRoomProps {
  private readonly scene: Phaser.Scene;
  private readonly room: RoomNodeSpec;
  private readonly groundY: number;
  private readonly callbacks: MuramasaPropsCallbacks;

  private readonly exits: ExitInstance[] = [];
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private ambushWallGfx: Phaser.GameObjects.Graphics;
  private steleGlow: Phaser.GameObjects.Ellipse | null = null;
  private teaHearthGlow: Phaser.GameObjects.Arc | null = null;
  private sanctuaryUsed = false;
  private loreVisited = false;
  private clock = 0;
  private hintCooldownMs = 0;
  private exitLockoutMs = 520;
  private nearLockedHero: CharacterId | null = null;
  private nearPromptText = '';

  constructor(
    scene: Phaser.Scene,
    room: RoomNodeSpec,
    groundY: number,
    callbacks: MuramasaPropsCallbacks
  ) {
    this.scene = scene;
    this.room = room;
    this.groundY = groundY;
    this.callbacks = callbacks;

    ensureStage1PropAnims(scene);

    this.ambushWallGfx = scene.add.graphics().setDepth(14.5);
    this.objects.push(this.ambushWallGfx);

    if (room.kind === 'sanctuary') {
      this.buildSanctuaryPavilion();
    }
    if (room.loreTablet) {
      this.buildLoreTablet(room.loreTablet);
    }
    for (const ex of room.exits) {
      this.buildExitNode(ex);
    }
  }

  public getNearLockedRequiredHero(): CharacterId | null {
    return this.nearLockedHero;
  }

  public getNearPromptText(): string {
    return this.nearPromptText;
  }

  private buildSanctuaryPavilion(): void {
    const cx = Math.round(this.room.width * 0.52);
    const cy = this.groundY;

    const shadow = this.scene.add
      .ellipse(cx, cy + 4, 310, 32, 0x020617, 0.48)
      .setDepth(2.8);
    this.objects.push(shadow);

    if (this.scene.textures.exists('prop_tea_pavilion')) {
      const pav = this.scene.add
        .image(cx, cy + 10, 'prop_tea_pavilion')
        .setOrigin(0.5, 1)
        .setDisplaySize(320, 304)
        .setDepth(3.5);
      this.objects.push(pav);

      const leftLanternGlow = this.scene.add
        .circle(cx - 118, cy - 158, 28, 0xfb923c, 0.22)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(3.6);
      const rightLanternGlow = this.scene.add
        .circle(cx + 118, cy - 158, 28, 0xfb923c, 0.22)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(3.6);
      this.teaHearthGlow = this.scene.add
        .circle(cx + 88, cy - 42, 26, 0xff7a3d, 0.28)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(3.65);
      this.objects.push(leftLanternGlow, rightLanternGlow, this.teaHearthGlow);

      if (
        this.scene.textures.exists('prop_tea_steam_strip') &&
        this.scene.anims.exists('prop_tea_steam_loop')
      ) {
        const potSteam = this.scene.add
          .sprite(cx - 24, cy - 108, 'prop_tea_steam_strip', 0)
          .setDisplaySize(76, 86)
          .setAlpha(0.72)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(3.7);
        potSteam.play('prop_tea_steam_loop');

        const stoveSteam = this.scene.add
          .sprite(cx + 88, cy - 92, 'prop_tea_steam_strip', 2)
          .setDisplaySize(68, 82)
          .setAlpha(0.68)
          .setTint(0xffedd5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(3.7);
        stoveSteam.play({ key: 'prop_tea_steam_loop', startFrame: 2 });

        this.objects.push(potSteam, stoveSteam);
      }
    }

    const badge = this.scene.add
      .text(cx, cy - 306, '🍵 雙界茶寮 · 共鳴信標（靠近自動品茗回滿狀態）', {
        fontFamily: FONT_TITLE,
        fontSize: '13.5px',
        fontStyle: 'bold',
        color: '#fef08a',
        backgroundColor: 'rgba(7, 16, 30, 0.84)',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(14);

    this.objects.push(badge);
  }

  private buildLoreTablet(spec: RoomLoreTabletSpec): void {
    const shadow = this.scene.add
      .ellipse(spec.x, this.groundY + 2, 92, 18, 0x020617, 0.45)
      .setDepth(3.2);
    this.steleGlow = this.scene.add
      .ellipse(spec.x, this.groundY - 56, 74, 118, 0x38f2d1, 0.16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3.3);
    this.objects.push(shadow, this.steleGlow);

    if (this.scene.textures.exists('prop_sword_stele')) {
      const stele = this.scene.add
        .image(spec.x, this.groundY + 4, 'prop_sword_stele')
        .setOrigin(0.5, 1)
        .setDisplaySize(82, 152)
        .setDepth(3.45);
      this.objects.push(stele);
    }

    const lbl = this.scene.add
      .text(spec.x, this.groundY - 162, `📜 ${spec.title}`, {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#99f6e4',
        stroke: '#040a14',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5)
      .setDepth(14);

    this.objects.push(lbl);
  }

  private buildExitNode(spec: RoomExitSpec): void {
    const worldX = spec.x;
    const worldY = this.groundY - (spec.heightAboveGround ?? 0);
    const alreadyUnlocked =
      spec.barrier === 'none' ||
      (spec.barrierKey ? gameState.unlockedBarriers.has(spec.barrierKey) : false);

    const maxHp = spec.barrier === 'white_qi' ? 1 : spec.barrier === 'chisa_scissor' ? 2 : 1;
    const isPortal = spec.side === 'portal';
    const gateW = isPortal ? 204 : 164;
    const gateH = isPortal ? 208 : 182;

    const container = this.scene.add.container(worldX, worldY).setDepth(4.4);

    const baseGlow = this.scene.add
      .ellipse(0, -2, gateW * 0.78, 22, 0x38f2d1, 0.22)
      .setBlendMode(Phaser.BlendModes.ADD);

    let coreSprite: Phaser.GameObjects.Sprite | null = null;
    if (this.scene.textures.exists('prop_portal_vortex_strip')) {
      coreSprite = this.scene.add
        .sprite(0, -gateH * 0.43, 'prop_portal_vortex_strip', 0)
        .setDisplaySize(gateW * 0.62, gateH * 0.66)
        .setBlendMode(Phaser.BlendModes.ADD);
    }

    let frameImg: Phaser.GameObjects.Image | null = null;
    if (this.scene.textures.exists('prop_paifang_hollow')) {
      frameImg = this.scene.add
        .image(0, 6, 'prop_paifang_hollow')
        .setOrigin(0.5, 1)
        .setDisplaySize(gateW, gateH);
    }

    const fallbackGfx = this.scene.add.graphics();

    const labelTxt = this.scene.add
      .text(0, -gateH - 24, spec.label, {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f8fafc',
        backgroundColor: 'rgba(6, 13, 26, 0.84)',
        padding: { x: 9, y: 3 },
      })
      .setOrigin(0.5);

    const subTxt = this.scene.add
      .text(0, -gateH - 2, '', {
        fontFamily: FONT_MONO,
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#050a14',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [baseGlow];
    if (coreSprite) children.push(coreSprite);
    if (frameImg) children.push(frameImg);
    children.push(fallbackGfx, labelTxt, subTxt);
    container.add(children);
    this.objects.push(container);

    const inst: ExitInstance = {
      spec,
      worldX,
      worldY,
      unlocked: alreadyUnlocked,
      hp: alreadyUnlocked ? 0 : maxHp,
      maxHp,
      flashMs: 0,
      container,
      frameImg,
      coreSprite,
      baseGlow,
      fallbackGfx,
      labelTxt,
      subTxt,
      lastStateSig: '',
    };
    this.exits.push(inst);
    this.syncExitVisual(inst, false);
  }

  private syncExitVisual(ex: ExitInstance, ambushLocked: boolean): void {
    const pulse = 0.78 + 0.22 * Math.sin(this.clock * 0.004 + ex.worldX * 0.01);
    const flash = ex.flashMs > 0;
    const stateSig = `${ambushLocked ? 'L' : 'O'}|${ex.unlocked ? 'U' : ex.spec.barrier}`;

    if (ex.coreSprite) {
      ex.coreSprite.setAlpha(flash ? 1 : 0.84 + 0.14 * pulse);
    }
    ex.baseGlow.setAlpha(0.18 * pulse);
    if (ex.frameImg) {
      ex.frameImg.setTint(flash ? 0xffffff : ambushLocked ? 0x94a3b8 : 0xffffff);
    }

    if (stateSig === ex.lastStateSig) return;
    ex.lastStateSig = stateSig;
    ex.fallbackGfx.clear();

    if (ambushLocked) {
      ex.labelTxt.setAlpha(0.42);
      ex.subTxt.setText('🔒 遭遇結界封鎖中').setColor('#fca5a5').setVisible(true);
      ex.baseGlow.setFillStyle(0xf43f5e, 0.2);
      if (ex.coreSprite) {
        if (this.scene.anims.exists('prop_barrier_chisa_loop')) {
          ex.coreSprite.play('prop_barrier_chisa_loop', true);
        }
        ex.coreSprite.setTint(0xf43f5e).setVisible(true);
      }
      return;
    }

    ex.labelTxt.setAlpha(1);

    if (ex.unlocked) {
      const col =
        ex.spec.targetRoomId === 'r05_den'
          ? 0xf43f5e
          : ex.spec.targetRoomId === 'r08_boss'
            ? 0xfacc15
            : ex.spec.targetRoomId === 'r06b_aha_vault'
              ? 0xfb7185
              : 0x38f2d1;
      ex.subTxt.setText('✦ 觸碰躍遷').setColor('#99f6e4').setVisible(true);
      ex.baseGlow.setFillStyle(col, 0.24);
      if (ex.coreSprite) {
        if (this.scene.anims.exists('prop_portal_vortex_loop')) {
          ex.coreSprite.play('prop_portal_vortex_loop', true);
        }
        ex.coreSprite
          .setTint(
            ex.spec.targetRoomId === 'r05_den'
              ? 0xff6b8b
              : ex.spec.targetRoomId === 'r08_boss'
                ? 0xfef08a
                : 0xffffff
          )
          .setVisible(true);
      }
      return;
    }

    if (ex.spec.barrier === 'white_qi') {
      ex.subTxt.setText('⚪ 素白氣障（重擊／戰技擊破）').setColor('#e2e8f0').setVisible(true);
      ex.baseGlow.setFillStyle(0xe2e8f0, 0.24);
      if (ex.coreSprite && this.scene.anims.exists('prop_barrier_white_qi_loop')) {
        ex.coreSprite.clearTint().setVisible(true).play('prop_barrier_white_qi_loop', true);
      }
    } else if (ex.spec.barrier === 'chisa_scissor') {
      ex.subTxt.setText('✂ 猩紅命弦封印（需：千咲 裁斷）').setColor('#fda4af').setVisible(true);
      ex.baseGlow.setFillStyle(0xe11d48, 0.3);
      if (ex.coreSprite && this.scene.anims.exists('prop_barrier_chisa_loop')) {
        ex.coreSprite.clearTint().setVisible(true).play('prop_barrier_chisa_loop', true);
      }
    } else if (ex.spec.barrier === 'huohua_beam') {
      ex.subTxt.setText('🔥 愚戲霓虹封條（需：火花 轟開）').setColor('#fef08a').setVisible(true);
      ex.baseGlow.setFillStyle(0xfb7185, 0.3);
      if (ex.coreSprite && this.scene.anims.exists('prop_barrier_huohua_loop')) {
        ex.coreSprite.clearTint().setVisible(true).play('prop_barrier_huohua_loop', true);
      }
    }
  }

  public tryHitBarriers(
    cx: number,
    cy: number,
    radiusX: number,
    radiusY: number,
    damage: number,
    activeCharId: CharacterId,
    ambushLocked: boolean
  ): boolean {
    if (ambushLocked) return false;
    let hitAny = false;

    for (const ex of this.exits) {
      if (ex.unlocked) continue;
      const barCy = ex.worldY - 64;
      if (Math.abs(ex.worldX - cx) > radiusX + 46 || Math.abs(barCy - cy) > radiusY + 66) {
        continue;
      }
      hitAny = true;

      if (ex.spec.barrier === 'white_qi') {
        if (damage >= 42) {
          this.shatterBarrier(ex);
        } else if (this.hintCooldownMs <= 0) {
          this.hintCooldownMs = 1100;
          this.callbacks.onWrongBarrierHint('⚪ 素白氣障：請使用【長按重擊】或【戰技】擊破！');
        }
      } else if (ex.spec.barrier === 'chisa_scissor') {
        if (activeCharId === 'chisa' && damage >= 52) {
          ex.hp = 0;
          this.shatterBarrier(ex);
        } else if (activeCharId === 'chisa') {
          ex.flashMs = 110;
          ex.hp -= 1;
          if (ex.hp <= 0) this.shatterBarrier(ex);
        } else if (this.hintCooldownMs <= 0) {
          this.hintCooldownMs = 1300;
          ex.flashMs = 90;
          this.callbacks.onWrongBarrierHint(
            '✂ 刀刃被猩紅命弦彈開！需【千咲】剪斷（點上方提示可臨時喚出千咲破障）',
            'chisa'
          );
        }
      } else if (ex.spec.barrier === 'huohua_beam') {
        if (activeCharId === 'huohua' && damage >= 28) {
          this.shatterBarrier(ex);
        } else if (this.hintCooldownMs <= 0) {
          this.hintCooldownMs = 1300;
          ex.flashMs = 90;
          this.callbacks.onWrongBarrierHint(
            '🔥 歡愉霓虹封條免疫普通斬擊！需【火花】煙火／聚光光束轟開',
            'huohua'
          );
        }
      }
    }
    return hitAny;
  }

  public forceUnlockNearbyBarrierForHero(heroId: CharacterId, playerX: number, playerY: number): boolean {
    for (const ex of this.exits) {
      if (ex.unlocked) continue;
      const req: CharacterId | null =
        ex.spec.barrier === 'chisa_scissor'
          ? 'chisa'
          : ex.spec.barrier === 'huohua_beam'
            ? 'huohua'
            : null;
      if (req === heroId && Math.abs(ex.worldX - playerX) <= 175 && Math.abs(ex.worldY - 50 - playerY) <= 135) {
        this.shatterBarrier(ex);
        return true;
      }
    }
    return false;
  }

  private shatterBarrier(ex: ExitInstance): void {
    ex.unlocked = true;
    ex.hp = 0;
    ex.lastStateSig = '';
    if (ex.spec.barrierKey) {
      gameState.unlockBarrier(ex.spec.barrierKey);
    }
    this.exitLockoutMs = 460;
    this.syncExitVisual(ex, false);
    this.callbacks.onBarrierBroken(ex.spec, ex.spec.barrier);
  }

  public update(
    delta: number,
    playerX: number,
    playerBottomY: number,
    activeCharId: CharacterId,
    ambushLocked: boolean
  ): void {
    this.clock += delta;
    if (this.hintCooldownMs > 0) this.hintCooldownMs = Math.max(0, this.hintCooldownMs - delta);
    if (this.exitLockoutMs > 0) this.exitLockoutMs = Math.max(0, this.exitLockoutMs - delta);

    if (this.steleGlow) {
      this.steleGlow.setAlpha(0.14 + 0.08 * Math.sin(this.clock * 0.0035));
    }
    if (this.teaHearthGlow) {
      this.teaHearthGlow.setAlpha(0.22 + 0.1 * Math.sin(this.clock * 0.008));
    }

    this.ambushWallGfx.clear();
    if (ambushLocked) {
      const a = 0.45 + 0.2 * Math.sin(this.clock * 0.006);
      for (const wx of [44, this.room.width - 44]) {
        this.ambushWallGfx.fillStyle(0x38f2d1, a * 0.24);
        this.ambushWallGfx.fillRect(wx - 8, this.groundY - 320, 16, 320);
        this.ambushWallGfx.lineStyle(2.6, 0x5eead4, a);
        this.ambushWallGfx.lineBetween(wx, this.groundY, wx, this.groundY - 320);
      }
    }

    if (this.room.kind === 'sanctuary' && !this.sanctuaryUsed) {
      const cx = Math.round(this.room.width * 0.52);
      if (Math.abs(playerX - cx) <= 125) {
        this.sanctuaryUsed = true;
        this.callbacks.onSanctuaryHealed();
      }
    }

    if (this.room.loreTablet && !this.loreVisited) {
      if (Math.abs(playerX - this.room.loreTablet.x) <= 95 && Math.abs(this.groundY - playerBottomY) <= 48) {
        this.loreVisited = true;
        this.callbacks.onLoreInspected(this.room.loreTablet.title, this.room.loreTablet.lines);
      }
    }

    this.nearLockedHero = null;
    this.nearPromptText = '';

    for (const ex of this.exits) {
      if (ex.flashMs > 0) ex.flashMs = Math.max(0, ex.flashMs - delta);
      this.syncExitVisual(ex, ambushLocked);

      const dx = Math.abs(playerX - ex.worldX);
      const dy = Math.abs(playerBottomY - ex.worldY);

      if (!ambushLocked && !ex.unlocked && dx <= 155 && dy <= 115) {
        if (ex.spec.barrier === 'chisa_scissor' && activeCharId !== 'chisa') {
          this.nearLockedHero = 'chisa';
          this.nearPromptText = '✂ 點此喚出【千咲】剪開猩紅命弦封印';
        } else if (ex.spec.barrier === 'huohua_beam' && activeCharId !== 'huohua') {
          this.nearLockedHero = 'huohua';
          this.nearPromptText = '🔥 點此喚出【火花】轟開歡愉霓虹封條';
        }
      }

      if (!ambushLocked && ex.unlocked && this.exitLockoutMs <= 0 && dx <= 52 && dy <= 68) {
        this.exitLockoutMs = 9999;
        this.callbacks.onExitTriggered(ex.spec);
        return;
      }
    }
  }

  public destroy(): void {
    for (const obj of this.objects) {
      if (obj && obj.scene) obj.destroy();
    }
    this.objects.length = 0;
    this.exits.length = 0;
  }
}
