import Phaser from 'phaser';
import { FONT_UI } from '../ui/fonts';

interface PlatformSpec {
  x: number;
  heightAboveGround: number;
  width: number;
}

interface PlatformEntry {
  visual: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  bodyRect: Phaser.GameObjects.Rectangle;
  baseY: number;
}

interface JadeStone {
  x: number;
  hits: number;
  broken: boolean;
  respawnsLeft: number;
  respawnInMs: number;
  flashMs: number;
  sprite: Phaser.GameObjects.Image | null;
  crackGfx: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Ellipse;
}

export interface Stage1InteractableCallbacks {
  onJadeStoneShattered: (x: number, y: number) => void;
}

export class Stage1Interactables {
  public readonly platforms: Phaser.Physics.Arcade.StaticGroup;

  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly callbacks: Stage1InteractableCallbacks;
  private readonly visuals: Phaser.GameObjects.GameObject[] = [];
  private readonly platformEntries: PlatformEntry[] = [];
  private readonly stones: JadeStone[] = [];
  private readonly dormantTags: Phaser.GameObjects.Text[] = [];
  private readonly STONE_HITS = 3;
  private floatingActive: boolean;
  private stoneRedrawAccum = 99;
  private clock = 0;

  private static readonly PLATFORM_SPECS: PlatformSpec[] = [
    { x: 560, heightAboveGround: 150, width: 240 },
    { x: 1200, heightAboveGround: 250, width: 260 },
    { x: 1840, heightAboveGround: 150, width: 240 },
  ];

  private static readonly STONE_XS = [980, 1480];

  constructor(
    scene: Phaser.Scene,
    groundY: number,
    callbacks: Stage1InteractableCallbacks,
    customPlatforms?: readonly PlatformSpec[],
    customStoneXs?: readonly number[],
    startDormant = false
  ) {
    this.scene = scene;
    this.groundY = groundY;
    this.callbacks = callbacks;
    this.platforms = scene.physics.add.staticGroup();

    const plats = customPlatforms ?? Stage1Interactables.PLATFORM_SPECS;
    const stones = customStoneXs ?? Stage1Interactables.STONE_XS;
    this.floatingActive = !(startDormant && stones.length > 0);

    for (const spec of plats) {
      this.buildPlatform(spec);
    }
    stones.forEach((x, idx) => {
      this.buildStone(x, !this.floatingActive && idx === 0 && plats.length > 0);
    });
  }

  public isFloatingActive(): boolean {
    return this.floatingActive;
  }

  /**
   * Awakens all dormant floating platforms in the room when a Jade Resonance Crystal is shattered!
   */
  public activateFloatingPlatforms(): boolean {
    if (this.floatingActive) return false;
    this.floatingActive = true;

    for (const tag of this.dormantTags) {
      tag.setVisible(false);
    }

    for (const entry of this.platformEntries) {
      const sb = entry.bodyRect.body as Phaser.Physics.Arcade.StaticBody | null;
      if (sb) {
        sb.enable = true;
        sb.updateFromGameObject();
      }
      entry.visual.setVisible(true);
      this.scene.tweens.killTweensOf(entry.visual);
      if (entry.visual instanceof Phaser.GameObjects.Image) {
        entry.visual.setY(entry.baseY + 18).setAlpha(0.2);
        this.scene.tweens.add({
          targets: entry.visual,
          y: entry.baseY,
          alpha: 1,
          duration: 380,
          ease: 'Back.easeOut',
        });
      } else {
        entry.visual.setAlpha(1);
      }
    }
    return this.platformEntries.length > 0;
  }

  private buildPlatform(spec: PlatformSpec): void {
    const topY = this.groundY - spec.heightAboveGround;
    const w = spec.width;
    let visual: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
    const baseY = topY - 4;

    if (this.scene.textures.exists('stage1_floating_platform')) {
      visual = this.scene.add
        .image(spec.x, baseY, 'stage1_floating_platform')
        .setOrigin(0.5, 0)
        .setDisplaySize(w + 22, 52)
        .setAlpha(this.floatingActive ? 1 : 0.16)
        .setDepth(4);
    } else {
      const half = w / 2;
      const g = this.scene.add.graphics().setDepth(4);
      g.fillStyle(0x3a5252, 1);
      g.fillRoundedRect(spec.x - half, topY, w, 22, 5);
      g.lineStyle(2, 0xc9a35a, 0.95);
      g.strokeRoundedRect(spec.x - half, topY, w, 22, 5);
      g.setAlpha(this.floatingActive ? 1 : 0.16);
      visual = g;
    }
    this.visuals.push(visual);

    const body = this.scene.add.rectangle(spec.x, topY + 7, w, 14, 0x000000, 0);
    this.scene.physics.add.existing(body, true);
    const sb = body.body as Phaser.Physics.Arcade.StaticBody;
    sb.checkCollision.down = false;
    sb.checkCollision.left = false;
    sb.checkCollision.right = false;
    sb.enable = this.floatingActive;
    this.platforms.add(body);
    this.visuals.push(body);

    this.platformEntries.push({ visual, bodyRect: body, baseY });
  }

  private buildStone(x: number, showTriggerHint: boolean): void {
    const shadow = this.scene.add
      .ellipse(x, this.groundY + 1, 74, 14, 0x020617, 0.42)
      .setDepth(1);

    const sprite = this.scene.textures.exists('stage1_jade_obelisk')
      ? this.scene.add
          .image(x, this.groundY + 4, 'stage1_jade_obelisk')
          .setOrigin(0.5, 1)
          .setDisplaySize(78, 106)
          .setDepth(5)
      : null;

    if (showTriggerHint) {
      const tag = this.scene.add
        .text(x, this.groundY - 118, '✦ 擊破啟動浮空陣', {
          fontFamily: FONT_UI,
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#99f6e4',
          stroke: '#041019',
          strokeThickness: 3.5,
        })
        .setOrigin(0.5)
        .setDepth(14);
      this.dormantTags.push(tag);
      this.visuals.push(tag);
    }

    const crackGfx = this.scene.add.graphics().setDepth(5.2).setPosition(x, this.groundY);
    const stone: JadeStone = {
      x,
      hits: this.STONE_HITS,
      broken: false,
      respawnsLeft: 1,
      respawnInMs: 0,
      flashMs: 0,
      sprite,
      crackGfx,
      shadow,
    };
    this.stones.push(stone);
    if (sprite) this.visuals.push(sprite);
    this.visuals.push(shadow, crackGfx);
    this.drawStone(stone);
  }

  private drawStone(stone: JadeStone): void {
    const g = stone.crackGfx;
    g.clear();
    if (stone.broken) {
      stone.sprite?.setVisible(false);
      g.fillStyle(0x2a3f44, 0.86);
      g.fillTriangle(-18, 0, -5, -13, 4, 0);
      g.fillTriangle(2, 0, 11, -10, 20, 0);
      g.lineStyle(1.2, 0xc9a35a, 0.72);
      g.lineBetween(-20, -1, 20, -1);
      return;
    }

    const t = this.clock * 0.001;
    const bob = Math.sin(t * 2.1 + stone.x) * 2.0;
    const flash = stone.flashMs > 0;
    const crack = this.STONE_HITS - stone.hits;

    if (stone.sprite) {
      stone.sprite.setVisible(true).setY(this.groundY + 4 + bob * 0.35);
      if (flash) {
        stone.sprite.setTintFill(0xffffff);
      } else {
        stone.sprite.clearTint();
      }
    } else {
      g.fillStyle(flash ? 0xffffff : 0x2aa999, 1);
      g.fillTriangle(-20, -12, 0, -86 + bob, 20, -12);
    }

    if (crack >= 1) {
      g.lineStyle(1.8, 0x06151c, 0.92);
      g.lineBetween(-9, -26, 4, -48);
      g.lineBetween(4, -48, -3, -68);
      g.lineStyle(1, 0x99f6e4, 0.85);
      g.lineBetween(-8, -26, 5, -48);
    }
    if (crack >= 2) {
      g.lineStyle(1.8, 0x06151c, 0.92);
      g.lineBetween(11, -24, 1, -40);
      g.lineBetween(-5, -56, 7, -76);
      g.lineStyle(1, 0xfef08a, 0.9);
      g.lineBetween(-4, -56, 8, -76);
    }

    for (let i = 0; i < 3; i++) {
      const k = (t * 0.65 + i / 3) % 1;
      g.fillStyle(0x99f6e4, 0.72 * Math.sin(k * Math.PI));
      g.fillCircle(-12 + i * 12, -24 - k * 70, 2);
    }
  }

  public hitBreakablesInBox(
    cx: number,
    cy: number,
    radiusX: number,
    radiusY: number,
    damage: number
  ): boolean {
    let any = false;
    for (const stone of this.stones) {
      if (stone.broken) continue;
      const stoneCy = this.groundY - 48;
      if (Math.abs(stone.x - cx) > radiusX + 26 || Math.abs(stoneCy - cy) > radiusY + 46) continue;
      any = true;
      stone.hits -= damage >= 110 ? this.STONE_HITS : 1;
      stone.flashMs = 90;
      const shakeTargets: Phaser.GameObjects.GameObject[] = [stone.crackGfx];
      if (stone.sprite) shakeTargets.push(stone.sprite);
      this.scene.tweens.add({
        targets: shakeTargets,
        x: stone.x + Phaser.Math.Between(-3, 3),
        duration: 40,
        yoyo: true,
        onComplete: () => {
          stone.crackGfx.setX(stone.x);
          stone.sprite?.setX(stone.x);
        },
      });
      if (stone.hits <= 0) {
        stone.broken = true;
        stone.hits = 0;
        stone.respawnInMs = stone.respawnsLeft > 0 ? 20000 : 0;
        this.spawnShards(stone.x, stoneCy);
        this.callbacks.onJadeStoneShattered(stone.x, stoneCy);
      }
      this.drawStone(stone);
    }
    return any;
  }

  private spawnShards(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const shard = this.scene.add
        .triangle(x, y, 0, 0, 8, 2, 3, 10, i % 2 === 0 ? 0x7ee8d6 : 0xe8c77b, 1)
        .setDepth(16);
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const dist = 60 + Math.random() * 70;
      this.scene.tweens.add({
        targets: shard,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist * 0.6 - 30,
        angle: Phaser.Math.Between(-240, 240),
        alpha: 0,
        duration: 520,
        ease: 'Cubic.easeOut',
        onComplete: () => shard.destroy(),
      });
    }
  }

  public update(delta: number): void {
    this.clock += delta;
    let needsRedraw = false;
    for (const stone of this.stones) {
      if (stone.flashMs > 0) {
        stone.flashMs = Math.max(0, stone.flashMs - delta);
        needsRedraw = true;
      }
      if (stone.broken && stone.respawnInMs > 0) {
        stone.respawnInMs -= delta;
        if (stone.respawnInMs <= 0) {
          stone.respawnInMs = 0;
          stone.respawnsLeft -= 1;
          stone.broken = false;
          stone.hits = this.STONE_HITS;
          if (stone.sprite) {
            stone.sprite.setVisible(true).setDisplaySize(24, 32).setAlpha(0);
            this.scene.tweens.add({
              targets: stone.sprite,
              displayWidth: 78,
              displayHeight: 106,
              alpha: 1,
              duration: 380,
              ease: 'Back.easeOut',
            });
          }
          needsRedraw = true;
        }
      }
    }
    this.stoneRedrawAccum += delta;
    if (needsRedraw || this.stoneRedrawAccum >= 50) {
      this.stoneRedrawAccum = 0;
      for (const stone of this.stones) this.drawStone(stone);
    }
  }

  public destroy(): void {
    for (const entry of this.platformEntries) {
      this.scene.tweens.killTweensOf(entry.visual);
    }
    for (const stone of this.stones) {
      this.scene.tweens.killTweensOf(stone.crackGfx);
      if (stone.sprite) this.scene.tweens.killTweensOf(stone.sprite);
    }
    for (const obj of this.visuals) {
      if (obj && obj.scene) obj.destroy();
    }
    this.visuals.length = 0;
    this.platformEntries.length = 0;
    this.dormantTags.length = 0;
    this.stones.length = 0;
    this.platforms.destroy(false);
  }
}
