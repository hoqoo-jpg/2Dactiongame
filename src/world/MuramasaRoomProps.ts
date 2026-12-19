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
  gfx: Phaser.GameObjects.Graphics;
  labelTxt: Phaser.GameObjects.Text;
  subTxt: Phaser.GameObjects.Text;
}

/**
 * Renders & evaluates all Muramasa-style room elements inside a loaded RoomNodeSpec:
 * - Exit torii/beacon portals + Action-Keyed Dimensional Barriers:
 *   * `white_qi`: Shatters on heavy hit (damage >= 48)
 *   * `chisa_scissor`: Crimson Lifethread Wall — bounces off normal blades; severed cleanly by Chisa!
 *   * `huohua_beam`: Aha Glitch Graffiti Wall — blown open by Huohua's Spotlight Beam / Fireworks!
 * - Ambush Encounter Boundary Seals (left & right jade rune walls while combat is locked)
 * - Dual-World Tea Sanctuary Pavilion (`r04_sanctuary`)
 * - Ancient Xuanfang Sword-Stele Lore Tablet
 */
export class MuramasaRoomProps {
  private readonly scene: Phaser.Scene;
  private readonly room: RoomNodeSpec;
  private readonly groundY: number;
  private readonly callbacks: MuramasaPropsCallbacks;

  private readonly exits: ExitInstance[] = [];
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private ambushWallGfx: Phaser.GameObjects.Graphics;
  private sanctuaryUsed = false;
  private loreVisited = false;
  private clock = 0;
  private hintCooldownMs = 0;
  private exitLockoutMs = 520; // Prevent immediate bounce-back right after entering a room!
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
    const g = this.scene.add.graphics({ x: cx, y: cy }).setDepth(3.5);

    // Warm golden-jade sanctuary tea pavilion silhouette + floating lantern glow
    g.fillStyle(0x091826, 0.88);
    g.fillRect(-86, -138, 172, 12);
    g.fillStyle(0x132e38, 0.94);
    g.fillTriangle(-114, -126, 0, -176, 114, -126);
    g.lineStyle(2.5, 0xe8c77b, 0.95);
    g.strokeTriangle(-114, -126, 0, -176, 114, -126);
    // Pillars & tea counter
    g.fillStyle(0x3b2316, 0.95);
    g.fillRect(-74, -126, 10, 126);
    g.fillRect(64, -126, 10, 126);
    g.fillRect(-54, -38, 108, 38);
    g.lineStyle(1.6, 0x38f2d1, 0.85);
    g.strokeRect(-54, -38, 108, 38);

    const badge = this.scene.add
      .text(cx, cy - 192, '🍵 雙界茶寮 · 共鳴信標（靠近回滿全隊狀態）', {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fef08a',
        backgroundColor: 'rgba(7, 16, 30, 0.86)',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(14);

    this.objects.push(g, badge);
  }

  private buildLoreTablet(spec: RoomLoreTabletSpec): void {
    const g = this.scene.add.graphics({ x: spec.x, y: this.groundY }).setDepth(3.4);
    g.fillStyle(0x1e293b, 0.94);
    g.fillRoundedRect(-22, -74, 44, 74, 6);
    g.lineStyle(1.8, 0x5eead4, 0.85);
    g.strokeRoundedRect(-22, -74, 44, 74, 6);
    g.lineStyle(1.4, 0xfacc15, 0.8);
    g.lineBetween(0, -58, 0, -18);

    const lbl = this.scene.add
      .text(spec.x, this.groundY - 90, `📜 ${spec.title}`, {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#99f6e4',
        stroke: '#040a14',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(14);

    this.objects.push(g, lbl);
  }

  private buildExitNode(spec: RoomExitSpec): void {
    const worldX = spec.x;
    const worldY = this.groundY - (spec.heightAboveGround ?? 0);
    const alreadyUnlocked =
      spec.barrier === 'none' ||
      (spec.barrierKey ? gameState.unlockedBarriers.has(spec.barrierKey) : false);

    const maxHp = spec.barrier === 'white_qi' ? 1 : spec.barrier === 'chisa_scissor' ? 2 : 1;
    const container = this.scene.add.container(worldX, worldY).setDepth(14.2);
    const gfx = this.scene.add.graphics();

    const labelTxt = this.scene.add
      .text(0, -138, spec.label, {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f8fafc',
        backgroundColor: 'rgba(6, 13, 26, 0.84)',
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5);

    const subTxt = this.scene.add
      .text(0, -114, '', {
        fontFamily: FONT_MONO,
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#050a14',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    container.add([gfx, labelTxt, subTxt]);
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
      gfx,
      labelTxt,
      subTxt,
    };
    this.exits.push(inst);
    this.redrawExit(inst, false);
  }

  private redrawExit(ex: ExitInstance, ambushLocked: boolean): void {
    const g = ex.gfx;
    g.clear();
    const pulse = 0.72 + 0.28 * Math.sin(this.clock * 0.004 + ex.worldX * 0.01);

    if (ambushLocked) {
      ex.labelTxt.setAlpha(0.38);
      ex.subTxt.setText('🔒 遭遇結界封鎖中').setColor('#fca5a5').setVisible(true);
      g.lineStyle(3, 0xf43f5e, 0.55);
      g.lineBetween(0, 0, 0, -104);
      return;
    }

    ex.labelTxt.setAlpha(1);

    if (ex.unlocked) {
      // Open Muramasa glowing torii / wind-stream gateway!
      const col =
        ex.spec.targetRoomId === 'r05_den'
          ? 0xe11d48
          : ex.spec.targetRoomId === 'r08_boss'
            ? 0xfacc15
            : 0x38f2d1;
      ex.subTxt.setText('✦ 觸碰進入').setColor('#99f6e4').setVisible(true);
      g.fillStyle(col, 0.14 * pulse);
      g.fillRoundedRect(-28, -102, 56, 102, 18);
      g.lineStyle(2.6, col, 0.88 * pulse);
      g.strokeRoundedRect(-28, -102, 56, 102, 18);
      g.lineStyle(1.4, 0xffffff, 0.75 * pulse);
      g.lineBetween(0, -92, 0, -12);
      return;
    }

    // Locked Color / Action-Keyed Dimensional Barrier!
    const flash = ex.flashMs > 0;
    if (ex.spec.barrier === 'white_qi') {
      ex.subTxt.setText('⚪ 素白氣障（重擊／戰技擊破）').setColor('#e2e8f0').setVisible(true);
      g.fillStyle(flash ? 0xffffff : 0xcbd5e1, 0.24);
      g.fillRoundedRect(-26, -108, 52, 108, 12);
      g.lineStyle(3, 0xf8fafc, 0.9 * pulse);
      g.strokeRoundedRect(-26, -108, 52, 108, 12);
      for (let i = 0; i < 4; i++) {
        const y = -20 - i * 22;
        g.lineBetween(-22, y - 6, 22, y + 6);
      }
    } else if (ex.spec.barrier === 'chisa_scissor') {
      ex.subTxt.setText('✂ 猩紅命弦封印（需：千咲 裁斷）').setColor('#fda4af').setVisible(true);
      g.fillStyle(flash ? 0xffffff : 0x1f0610, 0.82);
      g.fillRoundedRect(-34, -110, 68, 110, 10);
      g.lineStyle(3, 0xe11d48, 0.96);
      g.strokeRoundedRect(-34, -110, 68, 110, 10);
      // Criss-crossing taut crimson fate threads stitching the rift shut!
      for (let i = 0; i < 7; i++) {
        const y0 = -10 - i * 15;
        const y1 = -104 + i * 15;
        g.lineStyle(i % 2 === 0 ? 2.4 : 1.5, flash ? 0xffffff : i % 3 === 0 ? 0xc084fc : 0xf43f5e, 0.92);
        g.lineBetween(-30, y0, 30, y1);
      }
    } else if (ex.spec.barrier === 'huohua_beam') {
      ex.subTxt.setText('🔥 愚戲塗鴉暗牆（需：火花 轟開）').setColor('#fef08a').setVisible(true);
      g.fillStyle(flash ? 0xffffff : 0x26081c, 0.84);
      g.fillRoundedRect(-34, -108, 68, 108, 10);
      g.lineStyle(3, 0xfb7185, 0.95);
      g.strokeRoundedRect(-34, -108, 68, 108, 10);
      g.lineStyle(2.2, 0xfacc15, 0.9 * pulse);
      g.strokeCircle(0, -58, 18);
      g.lineBetween(-10, -52, 10, -52);
    }
  }

  /**
   * Tests player melee / AOE / beam attacks against locked Action-Keyed Barriers!
   */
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
      const barCy = ex.worldY - 54;
      if (Math.abs(ex.worldX - cx) > radiusX + 38 || Math.abs(barCy - cy) > radiusY + 56) {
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
            '🔥 幻造塗鴉牆免疫普通斬擊！需【火花】煙火／聚光光束轟開',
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
      if (req === heroId && Math.abs(ex.worldX - playerX) <= 170 && Math.abs(ex.worldY - 45 - playerY) <= 130) {
        this.shatterBarrier(ex);
        return true;
      }
    }
    return false;
  }

  private shatterBarrier(ex: ExitInstance): void {
    ex.unlocked = true;
    ex.hp = 0;
    if (ex.spec.barrierKey) {
      gameState.unlockBarrier(ex.spec.barrierKey);
    }
    // Prevent instant walk-through on the exact frame the barrier shatters so player sees the severing VFX!
    this.exitLockoutMs = 460;
    this.redrawExit(ex, false);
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

    // 1) Ambush Jade Seal Boundary Walls on left & right edges
    this.ambushWallGfx.clear();
    if (ambushLocked) {
      const a = 0.45 + 0.2 * Math.sin(this.clock * 0.006);
      for (const wx of [44, this.room.width - 44]) {
        this.ambushWallGfx.fillStyle(0x38f2d1, a * 0.28);
        this.ambushWallGfx.fillRect(wx - 10, this.groundY - 340, 20, 340);
        this.ambushWallGfx.lineStyle(3, 0x5eead4, a);
        this.ambushWallGfx.lineBetween(wx, this.groundY, wx, this.groundY - 340);
      }
    }

    // 2) Tea Sanctuary auto-heal & buff when walking near central pavilion
    if (this.room.kind === 'sanctuary' && !this.sanctuaryUsed) {
      const cx = Math.round(this.room.width * 0.52);
      if (Math.abs(playerX - cx) <= 115) {
        this.sanctuaryUsed = true;
        this.callbacks.onSanctuaryHealed();
      }
    }

    // 3) Lore Sword-Stele proximity inspection
    if (this.room.loreTablet && !this.loreVisited) {
      if (Math.abs(playerX - this.room.loreTablet.x) <= 92 && Math.abs(this.groundY - playerBottomY) <= 45) {
        this.loreVisited = true;
        this.callbacks.onLoreInspected(this.room.loreTablet.title, this.room.loreTablet.lines);
      }
    }

    // 4) Update Exit Portals & Check Transition / Proximity Assist Prompt
    this.nearLockedHero = null;
    this.nearPromptText = '';

    for (const ex of this.exits) {
      if (ex.flashMs > 0) ex.flashMs = Math.max(0, ex.flashMs - delta);
      this.redrawExit(ex, ambushLocked);

      const dx = Math.abs(playerX - ex.worldX);
      const dy = Math.abs(playerBottomY - ex.worldY);

      if (!ambushLocked && !ex.unlocked && dx <= 150 && dy <= 110) {
        if (ex.spec.barrier === 'chisa_scissor' && activeCharId !== 'chisa') {
          this.nearLockedHero = 'chisa';
          this.nearPromptText = '✂ 點此喚出【千咲】剪開猩紅命弦封印';
        } else if (ex.spec.barrier === 'huohua_beam' && activeCharId !== 'huohua') {
          this.nearLockedHero = 'huohua';
          this.nearPromptText = '🔥 點此喚出【火花】轟開愚戲塗鴉暗牆';
        }
      }

      // Trigger room transition when stepping into an unlocked exit!
      if (!ambushLocked && ex.unlocked && this.exitLockoutMs <= 0 && dx <= 46 && dy <= 64) {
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
