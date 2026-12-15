import Phaser from 'phaser';

interface PlatformSpec {
  x: number;
  heightAboveGround: number;
  width: number;
}

interface JadeStone {
  x: number;
  hits: number;
  broken: boolean;
  respawnsLeft: number;
  respawnInMs: number;
  flashMs: number;
  gfx: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Ellipse;
}

export interface Stage1InteractableCallbacks {
  /** Stone shattered: BattleScene applies the 180px blast + party energy refill */
  onJadeStoneShattered: (x: number, y: number) => void;
}

/**
 * Stage 1 收尾地形與場景機關（docs/stage1_finale_spec.md §4）：
 * - 玄方浮空石階：3 組單向平台（僅由上方落下時碰撞，「下＋跳」可穿落）；地面系敵人不上平台。
 * - 天工部青玉機關陣石：可擊碎（3 次普攻或 1 次重擊／戰技），爆波傷敵＋全隊充能，20 秒後重生 1 次。
 */
export class Stage1Interactables {
  public readonly platforms: Phaser.Physics.Arcade.StaticGroup;

  private readonly scene: Phaser.Scene;
  private readonly groundY: number;
  private readonly callbacks: Stage1InteractableCallbacks;
  private readonly visuals: Phaser.GameObjects.GameObject[] = [];
  private readonly stones: JadeStone[] = [];
  private readonly STONE_HITS = 3;
  private stoneRedrawAccum = 99;
  private clock = 0;

  private static readonly PLATFORM_SPECS: PlatformSpec[] = [
    { x: 560, heightAboveGround: 150, width: 240 },
    { x: 1200, heightAboveGround: 250, width: 260 },
    { x: 1840, heightAboveGround: 150, width: 240 },
  ];

  private static readonly STONE_XS = [980, 1480];

  constructor(scene: Phaser.Scene, groundY: number, callbacks: Stage1InteractableCallbacks) {
    this.scene = scene;
    this.groundY = groundY;
    this.callbacks = callbacks;
    this.platforms = scene.physics.add.staticGroup();

    for (const spec of Stage1Interactables.PLATFORM_SPECS) {
      this.buildPlatform(spec);
    }
    for (const x of Stage1Interactables.STONE_XS) {
      this.buildStone(x);
    }
  }

  private buildPlatform(spec: PlatformSpec): void {
    const topY = this.groundY - spec.heightAboveGround;
    const w = spec.width;
    const half = w / 2;

    // Ground contact shadow
    this.visuals.push(
      this.scene.add
        .ellipse(spec.x, this.groundY - 2, w * 0.8, 18, 0x020617, 0.28)
        .setDepth(1)
    );

    // 青玉白瓷石階 slab with dark-gold cloud trim (drawn once, zero runtime cost)
    const g = this.scene.add.graphics().setDepth(4);
    const thick = 22;
    g.fillStyle(0x6f8f8a, 1);
    g.fillRect(spec.x - half + 6, topY + thick - 2, w - 12, 10);
    g.fillStyle(0xa9c6c0, 1);
    g.fillRect(spec.x - half, topY + 6, w, thick - 6);
    g.fillStyle(0xe7f4f0, 1);
    g.fillRect(spec.x - half, topY, w, 7);
    g.lineStyle(2, 0xc9a35a, 0.95);
    g.strokeRect(spec.x - half, topY, w, thick);
    g.lineStyle(1, 0xffffff, 0.7);
    g.lineBetween(spec.x - half + 4, topY + 2, spec.x + half - 4, topY + 2);
    // Cloud-scroll motifs on the front face
    g.lineStyle(1.6, 0xc9a35a, 0.85);
    for (let cx = spec.x - half + 26; cx < spec.x + half - 16; cx += 44) {
      g.beginPath();
      g.arc(cx, topY + 15, 5, Math.PI, Math.PI * 2.4, false);
      g.strokePath();
      g.lineBetween(cx + 5, topY + 15, cx + 14, topY + 15);
    }
    // Floating jade under-glow ticks (resonance anchors)
    g.fillStyle(0x38f2d1, 0.75);
    g.fillCircle(spec.x - half + 18, topY + thick + 10, 3);
    g.fillCircle(spec.x + half - 18, topY + thick + 10, 3);
    this.visuals.push(g);

    // One-way static body: only the top face collides
    const body = this.scene.add.rectangle(spec.x, topY + 7, w, 14, 0x000000, 0);
    this.scene.physics.add.existing(body, true);
    const sb = body.body as Phaser.Physics.Arcade.StaticBody;
    sb.checkCollision.down = false;
    sb.checkCollision.left = false;
    sb.checkCollision.right = false;
    this.platforms.add(body);
    this.visuals.push(body);
  }

  private buildStone(x: number): void {
    const shadow = this.scene.add
      .ellipse(x, this.groundY - 2, 74, 14, 0x020617, 0.4)
      .setDepth(1);
    const gfx = this.scene.add.graphics().setDepth(5).setPosition(x, this.groundY);
    const stone: JadeStone = {
      x,
      hits: this.STONE_HITS,
      broken: false,
      respawnsLeft: 1,
      respawnInMs: 0,
      flashMs: 0,
      gfx,
      shadow,
    };
    this.stones.push(stone);
    this.visuals.push(shadow, gfx);
    this.drawStone(stone);
  }

  private drawStone(stone: JadeStone): void {
    const g = stone.gfx;
    g.clear();
    if (stone.broken) {
      // Shattered stump (hint of where it will regrow)
      g.fillStyle(0x6f8f8a, 0.8);
      g.fillTriangle(-20, 0, -6, -16, 4, 0);
      g.fillTriangle(2, 0, 12, -12, 22, 0);
      return;
    }
    const t = this.clock * 0.001;
    const bob = Math.sin(t * 2 + stone.x) * 2;
    const flash = stone.flashMs > 0;
    const crack = this.STONE_HITS - stone.hits;
    // Bronze plinth
    g.fillStyle(0x3a2d1a, 1);
    g.fillRect(-26, -12, 52, 12);
    g.lineStyle(1.4, 0xe8c77b, 0.9);
    g.strokeRect(-26, -12, 52, 12);
    // Jade obelisk with 天工部 rune groove
    const top = -86 + bob;
    g.fillStyle(flash ? 0xffffff : 0x2aa999, 1);
    g.fillTriangle(-20, -12, 0, top, 0, -12);
    g.fillStyle(flash ? 0xf1f5f9 : 0x7ee8d6, 1);
    g.fillTriangle(0, top, 20, -12, 0, -12);
    g.lineStyle(1.8, 0xe8c77b, 0.95);
    g.strokeTriangle(-20, -12, 0, top, 20, -12);
    g.lineStyle(1.4, 0xfef3c7, 0.85);
    g.strokeCircle(0, -42 + bob * 0.5, 7);
    g.lineBetween(0, -49 + bob * 0.5, 0, -35 + bob * 0.5);
    // Crack lines as it takes hits
    if (crack >= 1) {
      g.lineStyle(1.6, 0x0b1c24, 0.9);
      g.lineBetween(-8, -20, 4, -40);
      g.lineBetween(4, -40, -2, -58);
    }
    if (crack >= 2) {
      g.lineBetween(10, -18, 2, -32);
      g.lineBetween(-4, -50, 6, -66);
    }
    // Resonance motes
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.7 + i / 3) % 1;
      g.fillStyle(0x99f6e4, 0.8 * Math.sin(k * Math.PI));
      g.fillCircle(-12 + i * 12, -20 - k * 70, 2);
    }
  }

  /**
   * Player attack overlap test for breakable stones.
   * Heavy hits (damage >= 110) shatter instantly; normal hits take 3.
   */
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
      const stoneCy = this.groundY - 46;
      if (Math.abs(stone.x - cx) > radiusX + 24 || Math.abs(stoneCy - cy) > radiusY + 40) continue;
      any = true;
      stone.hits -= damage >= 110 ? this.STONE_HITS : 1;
      stone.flashMs = 90;
      this.scene.tweens.add({
        targets: stone.gfx,
        x: stone.x + Phaser.Math.Between(-3, 3),
        duration: 40,
        yoyo: true,
        onComplete: () => stone.gfx.setX(stone.x),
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
          stone.gfx.setScale(0.3).setAlpha(0);
          this.scene.tweens.add({
            targets: stone.gfx,
            scale: 1,
            alpha: 1,
            duration: 380,
            ease: 'Back.easeOut',
          });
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
    for (const stone of this.stones) {
      this.scene.tweens.killTweensOf(stone.gfx);
    }
    for (const obj of this.visuals) {
      if (obj && obj.scene) obj.destroy();
    }
    this.visuals.length = 0;
    this.stones.length = 0;
    this.platforms.destroy(false);
  }
}
