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

const isStandalonePwa =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: fullscreen)').matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
if (isStandalonePwa) {
  document.body.classList.add('is-standalone');
}

const isMobileTouchDevice = (): boolean =>
  window.matchMedia('(pointer: coarse)').matches ||
  /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

/**
 * Reads the TRUE visible iOS / mobile viewport via `visualViewport` (never `Math.max(..., clientHeight)`,
 * which clings to the old 850px+ portrait height on iOS Safari after rotating into landscape).
 */
const getVisibleViewport = (): { w: number; h: number } => {
  const vv = window.visualViewport;
  const rawW = vv && vv.width > 0 ? vv.width : window.innerWidth || document.documentElement.clientWidth || 1280;
  const rawH = vv && vv.height > 0 ? vv.height : window.innerHeight || document.documentElement.clientHeight || 720;
  return {
    w: Math.max(1, Math.round(rawW)),
    h: Math.max(1, Math.round(rawH)),
  };
};

const appEl = document.getElementById('app');
let game: Phaser.Game | null = null;
let viewportTimers: number[] = [];
let lastLandscapeW = 0;
let lastLandscapeH = 0;

const ensureGameBooted = (landscapeW: number, landscapeH: number): void => {
  if (game) return;
  if (appEl) {
    appEl.style.width = `${landscapeW}px`;
    appEl.style.height = `${landscapeH}px`;
  }
  game = new Phaser.Game(config);
};

const applyViewportSync = (): void => {
  window.scrollTo(0, 0);
  if (window.visualViewport && appEl) {
    appEl.style.transform = `translate3d(${Math.round(window.visualViewport.offsetLeft)}px, ${Math.round(window.visualViewport.offsetTop)}px, 0)`;
  }

  const { w, h } = getVisibleViewport();
  const mobile = isMobileTouchDevice();
  const isPortrait = mobile && h > w;

  document.body.classList.toggle('is-mobile-portrait', isPortrait);

  if (isPortrait) {
    // Pause active gameplay & audio while portrait overlay is shown; NEVER resize WebGL canvas into a vertical skyscraper!
    if (game) {
      for (const s of game.scene.getScenes(true)) {
        if (!s.scene.isPaused()) {
          s.scene.pause();
        }
      }
      game.sound.pauseAll();
    }
    return;
  }

  // Landscape (or desktop): lock #app to true visible viewport and boot/refresh Phaser cleanly
  if (appEl) {
    appEl.style.width = `${w}px`;
    appEl.style.height = `${h}px`;
  }

  if (!game) {
    lastLandscapeW = w;
    lastLandscapeH = h;
    ensureGameBooted(w, h);
    return;
  }

  for (const s of game.scene.getScenes(false)) {
    if (s.scene.isPaused()) {
      s.scene.resume();
    }
  }
  game.sound.resumeAll();

  if (Math.abs(w - lastLandscapeW) >= 1 || Math.abs(h - lastLandscapeH) >= 1) {
    lastLandscapeW = w;
    lastLandscapeH = h;
  }
  game.scale.refresh();
};

// iOS Safari / Home Screen PWA animates address bar & safe-area over ~800ms after portrait->landscape rotation
const syncViewport = (): void => {
  for (const id of viewportTimers) {
    window.clearTimeout(id);
  }
  viewportTimers = [];

  applyViewportSync();
  window.requestAnimationFrame(applyViewportSync);
  for (const delayMs of [80, 200, 420, 720, 1100]) {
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
window.visualViewport?.addEventListener('scroll', applyViewportSync);

window.addEventListener(
  'pointerdown',
  () => {
    const { w, h } = getVisibleViewport();
    if (isMobileTouchDevice() && h > w) return;
    if (!game) {
      applyViewportSync();
      return;
    }
    const canvas = game.canvas;
    if (
      !appEl ||
      Math.abs(appEl.clientHeight - h) > 2 ||
      Math.abs(appEl.clientWidth - w) > 2 ||
      (canvas && (Math.abs(canvas.clientHeight - h) > 2 || Math.abs(canvas.clientWidth - w) > 2))
    ) {
      applyViewportSync();
    }
  },
  { passive: true }
);

syncViewport();
