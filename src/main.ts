import Phaser from 'phaser';
import { BattleScene } from './scenes/BattleScene';
import { HUDScene } from './scenes/HUDScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'app',
  width: 1280,
  height: 720,
  backgroundColor: '#0b0d1b',
  scale: {
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: {
    activePointers: 3,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 1400 },
      debug: false,
    },
  },
  scene: [BattleScene, HUDScene],
};

const game = new Phaser.Game(config);

const handleOrientation = () => {
  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const isPortrait = window.innerHeight > window.innerWidth;
  if (isCoarsePointer && isPortrait) {
    for (const s of game.scene.getScenes(true)) {
      if (!s.scene.isPaused()) {
        s.scene.pause();
      }
    }
    game.sound.pauseAll();
  } else {
    for (const s of game.scene.getScenes(false)) {
      if (s.scene.isPaused()) {
        s.scene.resume();
      }
    }
    game.sound.resumeAll();
  }
};

window.addEventListener('resize', handleOrientation);
window.addEventListener('orientationchange', handleOrientation);
