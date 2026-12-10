import Phaser from 'phaser';

class BootPreviewScene extends Phaser.Scene {
  constructor() {
    super('BootPreviewScene');
  }

  preload(): void {
    this.load.spritesheet('hero', 'assets/characters/hero/sprite-sheet-alpha.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
  }

  create(): void {
    this.input.addPointer(2);

    const { width, height } = this.scale;

    this.add
      .text(width / 2, 110, '跨界橫向動作 RPG — Phaser 3 + Vite 初始化完成', {
        fontFamily: 'system-ui, -apple-system, "Noto Sans TC", sans-serif',
        fontSize: '32px',
        color: '#f4f1ea',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 160, 'Hero Sprite Sheet (256x256) Preview', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#8aa4d6',
      })
      .setOrigin(0.5);

    this.anims.create({
      key: 'hero_side_idle',
      frames: this.anims.generateFrameNumbers('hero', { start: 16, end: 19 }),
      frameRate: 6,
      repeat: -1,
    });

    const hero = this.add.sprite(width / 2, height / 2 + 40, 'hero', 16);
    hero.play('hero_side_idle');

    this.setupOrientationPause();
  }

  private setupOrientationPause(): void {
    const checkOrientation = () => {
      const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
      const isPortrait = window.innerHeight > window.innerWidth;
      if (isCoarsePointer && isPortrait) {
        if (!this.scene.isPaused()) {
          this.scene.pause();
          this.sound.pauseAll();
        }
      } else if (this.scene.isPaused()) {
        this.scene.resume();
        this.sound.resumeAll();
      }
    };

    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    checkOrientation();
  }
}

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'app',
  width: 1280,
  height: 720,
  backgroundColor: '#111624',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: {
    activePointers: 3,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 1200 },
      debug: false,
    },
  },
  scene: [BootPreviewScene],
};

new Phaser.Game(config);
