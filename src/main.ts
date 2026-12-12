import Phaser from 'phaser';
import { PreloadScene } from './scenes/PreloadScene';
import { TitleScene } from './scenes/TitleScene';
import { HubScene } from './scenes/HubScene';
import { BattleScene } from './scenes/BattleScene';
import { HUDScene } from './scenes/HUDScene';
import { ResultScene } from './scenes/ResultScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'app',
  width: 1280,
  height: 720,
  backgroundColor: '#0b0d1b',
  scale: {
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.NO_CENTER,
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
  scene: [PreloadScene, TitleScene, HubScene, BattleScene, HUDScene, ResultScene],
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

// iOS Safari / Home Screen PWA fires orientationchange before visualViewport finishes animating;
// reset scroll & refresh Phaser scale immediately and after iOS animation settles.
const syncViewport = () => {
  window.scrollTo(0, 0);
  handleOrientation();
  game.scale.refresh();
  window.setTimeout(() => {
    window.scrollTo(0, 0);
    handleOrientation();
    game.scale.refresh();
  }, 160);
  window.setTimeout(() => {
    window.scrollTo(0, 0);
    handleOrientation();
    game.scale.refresh();
  }, 420);
};

window.addEventListener('resize', syncViewport);
window.addEventListener('orientationchange', syncViewport);
window.addEventListener('pageshow', syncViewport);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncViewport();
});
window.visualViewport?.addEventListener('resize', syncViewport);
syncViewport();
