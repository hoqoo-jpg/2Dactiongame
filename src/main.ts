import Phaser from 'phaser';

class BootPreviewScene extends Phaser.Scene {
  constructor() {
    super('BootPreviewScene');
  }

  preload(): void {
    this.load.aseprite(
      'hero',
      'assets/characters/hero/sprite-sheet-alpha.png',
      'assets/characters/hero/aseprite.json'
    );
  }

  create(): void {
    this.input.addPointer(2);

    const { width, height } = this.scale;

    this.add
      .text(width / 2, 110, '跨界橫向動作 RPG — Phaser 3 + Aseprite 圖集載入成功', {
        fontFamily: 'system-ui, -apple-system, "Noto Sans TC", sans-serif',
        fontSize: '30px',
        color: '#f4f1ea',
      })
      .setOrigin(0.5);

    const stateLabel = this.add
      .text(width / 2, 160, 'Hero Animation: idle (點擊畫面或按 1/2/3 切換)', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#8aa4d6',
      })
      .setOrigin(0.5);

    this.anims.createFromAseprite('hero');

    const hero = this.add.sprite(width / 2, height / 2 + 40, 'hero');
    hero.play({ key: 'idle', repeat: -1 });

    const states = ['idle', 'run', 'attack'] as const;
    let idx = 0;

    const playState = (nextIdx: number) => {
      idx = nextIdx % states.length;
      const key = states[idx];
      hero.play({ key, repeat: -1 });
      stateLabel.setText(`Hero Animation: ${key} (點擊畫面或按 1/2/3 切換)`);
    };

    this.input.on('pointerdown', () => playState(idx + 1));
    this.input.keyboard?.on('keydown-ONE', () => playState(0));
    this.input.keyboard?.on('keydown-TWO', () => playState(1));
    this.input.keyboard?.on('keydown-THREE', () => playState(2));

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
