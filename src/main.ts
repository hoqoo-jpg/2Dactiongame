import Phaser from 'phaser';
import { PreloadScene } from './scenes/PreloadScene';
import { TitleScene } from './scenes/TitleScene';
import { HubScene } from './scenes/HubScene';
import { BattleScene } from './scenes/BattleScene';
import { HUDScene } from './scenes/HUDScene';
import { ResultScene } from './scenes/ResultScene';
import { installCrispTextDefaults } from './ui/fonts';
import { BASE_GAME_H, BASE_GAME_W } from './core/DisplayScale';

installCrispTextDefaults();

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'app',
  width: BASE_GAME_W,
  height: BASE_GAME_H,
  backgroundColor: '#0b0d1b',
  render: {
    antialias: true,
    antialiasGL: true,
    mipmapFilter: 'LINEAR',
    roundPixels: false,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  },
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

const isStandalonePwa =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: fullscreen)').matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
if (isStandalonePwa) {
  document.body.classList.add('is-standalone');
}

const appEl = document.getElementById('app');
let viewportTimers: number[] = [];

const applyViewportSync = () => {
  window.scrollTo(0, 0);
  if (appEl) {
    // In iOS standalone PWA mode, the first portrait->landscape rotation can
    // leave `position: fixed; inset: 0` stuck at a stale height with a bottom gap.
    // Explicitly locking #app to the current viewport pixels forces WebKit to reflow flush.
    const w = Math.max(window.innerWidth, document.documentElement.clientWidth);
    const h = Math.max(window.innerHeight, document.documentElement.clientHeight);
    appEl.style.width = `${w}px`;
    appEl.style.height = `${h}px`;
  }
  handleOrientation();
  game.scale.refresh();
};

// iOS Safari / Home Screen PWA fires orientationchange before layout & safe-area
// settle (initial portrait->landscape rotation can take up to ~900ms).
const syncViewport = () => {
  for (const id of viewportTimers) {
    window.clearTimeout(id);
  }
  viewportTimers = [];

  applyViewportSync();
  window.requestAnimationFrame(applyViewportSync);
  for (const delayMs of [120, 320, 650, 1000]) {
    viewportTimers.push(window.setTimeout(applyViewportSync, delayMs));
  }
};

window.addEventListener('resize', syncViewport);
window.addEventListener('orientationchange', syncViewport);
window.screen.orientation?.addEventListener?.('change', syncViewport);
window.addEventListener('pageshow', syncViewport);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncViewport();
});
window.visualViewport?.addEventListener('resize', syncViewport);
// Self-heal if iOS finishes its standalone rotation animation after the timers.
window.addEventListener(
  'pointerdown',
  () => {
    if (!appEl) return;
    const canvas = game.canvas;
    const targetH = Math.max(window.innerHeight, document.documentElement.clientHeight);
    const targetW = Math.max(window.innerWidth, document.documentElement.clientWidth);
    if (
      Math.abs(appEl.clientHeight - targetH) > 2 ||
      Math.abs(appEl.clientWidth - targetW) > 2 ||
      (canvas && Math.abs(canvas.clientHeight - targetH) > 2)
    ) {
      applyViewportSync();
    }
  },
  { passive: true }
);
syncViewport();
