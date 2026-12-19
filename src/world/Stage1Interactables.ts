import Phaser from 'phaser';
import { FONT_UI } from '../ui/fonts';

export interface PlatformSpec {
  x: number;
  heightAboveGround: number;
  width: number;
  alwaysActive?: boolean;
}

interface PlatformEntry {
  visual: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  bodyRect: Phaser.GameObjects.Rectangle;
  baseY: number;
  active: boolean;
}

interface JadeStone {
  x: number;
  hits: number;
  broken: boolean;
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
    startDormant = false,
    hasDormantUpdrafts = false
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

    const anyDormantPlat = this.platformEntries.some((p) => !p.active);
    const shouldShowMechanismTag = !this.floatingActive && (anyDormantPlat || hasDormantUpdrafts);

    stones.forEach((x, idx) => {
      this.buildStone(x, shouldShowMechanismTag && idx === 0);
    });
  }

  public isFloatingActive(): boolean {
    return this.floatingActive;
  }

  /**
   * Awakens all dormant stepping-stone platforms when a Jade Resonance Crystal is shattered.
   * Platforms marked `alwaysActive` (such as platforms underneath mid-air portals) remain rock-steady.
   */
  public activateFloatingPlatforms(): boolean {
    if (this.floatingActive) return false;
    this.floatingActive = true;

    for (const tag of this.dormantTags) {
      tag.setVisible(false);
    }

    let awakenedCount = 0;
    for (const entry of this.platformEntries) {
      if (entry.active) continue;
      entry.active = true;
      awakenedCount += 1;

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
    return awakenedCount > 0;
  }

  private buildPlatform(spec: PlatformSpec): void {
    const topY = this.groundY - spec.heightAboveGround;
    const w = spec.width;
    const isActiveNow = this.floatingActive || Boolean(spec.alwaysActive);
    let visual: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
    const baseY = topY - 4;

    if (this.scene.textures.exists('stage1_floating_platform')) {
      visual = this.scene.add
        .image(spec.x, baseY, 'stage1_floating_platform')
        .setOrigin(0.5, 0)
        .setDisplaySize(w + 26, 54)
        .setAlpha(isActiveNow ? 1 : 0.18)
        .setDepth(4);
    } else {
      const half = w / 2;
      const g = this.scene.add.graphics().setDepth(4);
      g.fillStyle(0x3a5252, 1);
      g.fillRoundedRect(spec.x - half, topY, w, 22, 5);
      g.lineStyle(2, 0xc9a35a, 0.95);
      g.strokeRoundedRect(spec.x - half, topY, w, 22, 5);
      g.setAlpha(isActiveNow ? 1 : 0.18);
      visual = g;
    }
    this.visuals.push(visual);

    const body = this.scene.add.rectangle(spec.x, topY + 7, w, 14, 0x000000, 0);
    this.scene.physics.add.existing(body, true);
    const sb = body.body as Phaser.Physics.Arcade.StaticBody;
    sb.checkCollision.down = false;
    sb.checkCollision.left = false;
    sb.checkCollision.right = false;
    sb.enable = isActiveNow;
    this.platforms.add(body);
    this.visuals.push(body);

    this.platformEntries.push({ visual, bodyRect: body, baseY, active: isActiveNow });
  }

  private buildStone(x: number, showTriggerHint: boolean): void {
    const shadow = this.scene.add
      .ellipse(x, this.groundY + 2, 68, 14, 0x020617, 0.44)
      .setDepth(1);

    // Genuine painted 136x254 emerald-cyan bronze ring crystal obelisk -> crisp 66x124 in-game scale
    const sprite = this.scene.textures.exists('stage1_jade_obelisk')
      ? this.scene.add
          .image(x, this.groundY + 5, 'stage1_jade_obelisk')
          .setOrigin(0.5, 1)
          .setDisplaySize(66, 124)
          .setDepth(5)
      : null;

    if (showTriggerHint) {
      const tag = this.scene.add
        .text(x, this.groundY - 134, '✦ 擊破啟動浮空陣', {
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
      // Permanently shattered: clean floor, no auto-respawn, no grey geometric triangles!
      stone.sprite?.setVisible(false);
      stone.shadow.setVisible(false);
      return;
    }

    const t = this.clock * 0.001;
    const bob = Math.sin(t * 2.1 + stone.x) * 2.0;
    const flash = stone.flashMs > 0;
    const crack = this.STONE_HITS - stone.hits;

    if (stone.sprite) {
      stone.sprite.setVisible(true).setY(this.groundY + 5 + bob * 0.35);
      if (flash) {
        stone.sprite.setTintFill(0xffffff);
      } else {
        stone.sprite.clearTint();
      }
    }

    if (crack >= 1) {
      g.lineStyle(1.8, 0x06151c, 0.92);
      g.lineBetween(-8, -34, 4, -58);
      g.lineBetween(4, -58, -3, -82);
      g.lineStyle(1, 0x99f6e4, 0.85);
      g.lineBetween(-7, -34, 5, -58);
    }
    if (crack >= 2) {
      g.lineStyle(1.8, 0x06151c, 0.92);
      g.lineBetween(10, -30, 1, -48);
      g.lineBetween(-5, -66, 7, -92);
      g.lineStyle(1, 0xfef08a, 0.9);
      g.lineBetween(-4, -66, 8, -92);
    }

    for (let i = 0; i < 3; i++) {
      const k = (t * 0.65 + i / 3) % 1;
      g.fillStyle(0x99f6e4, 0.72 * Math.sin(k * Math.PI));
      g.fillCircle(-11 + i * 11, -28 - k * 78, 2);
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
      const stoneCy = this.groundY - 56;
      if (Math.abs(stone.x - cx) > radiusX + 28 || Math.abs(stoneCy - cy) > radiusY + 52) continue;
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
    }
    this.stoneRedrawAccum += delta;
    if (needsRedraw || this.stoneRedrawAccum >= 50) {
      this.stoneRedrawAccum = 0;
      for (const stone of this.stones) {
        if (!stone.broken) this.drawStone(stone);
      }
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
