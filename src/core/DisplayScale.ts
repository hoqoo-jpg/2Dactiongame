import Phaser from 'phaser';

/**
 * Dynamic Quasi-2K supersampling multiplier (1.0x on standard 1x desktop, up to 1.65x ~2112x1188..2570x1188
 * on Retina mobile displays). Delivers razor-sharp line art, UI chrome, and shaders while protecting
 * mobile WebGL fill-rate budgets.
 */
export const RENDER_SCALE: number =
  typeof window !== 'undefined'
    ? Math.min(1.65, Math.max(1, Number((window.devicePixelRatio || 1).toFixed(2))))
    : 1;

export const BASE_GAME_W = Math.round(1280 * RENDER_SCALE);
export const BASE_GAME_H = Math.round(720 * RENDER_SCALE);

export interface ScreenSpaceViewport {
  left: number;
  right: number;
  top: number;
  bottom: number;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

/**
 * Returns the exact visible local coordinate rectangle for `scrollFactor(0)` GameObjects
 * rendered on a centered camera whose base zoom is `baseZoom` (default `RENDER_SCALE`).
 * Under Phaser's centered camera matrix `screen = (pos - camSize/2) * zoom + camSize/2`,
 * placing `scrollFactor(0)` elements within `[left..right, top..bottom]` maps them flush to `[0..W, 0..H]`.
 */
export function getScreenSpaceViewport(
  scene: Phaser.Scene,
  baseZoom = RENDER_SCALE
): ScreenSpaceViewport {
  const rawW = scene.scale.width;
  const rawH = scene.scale.height;
  const z = Math.max(0.01, baseZoom);
  const visW = rawW / z;
  const visH = rawH / z;
  const cx = rawW * 0.5;
  const cy = rawH * 0.5;
  return {
    left: cx - visW * 0.5,
    right: cx + visW * 0.5,
    top: cy - visH * 0.5,
    bottom: cy + visH * 0.5,
    centerX: cx,
    centerY: cy,
    width: visW,
    height: visH,
  };
}

/**
 * Logical 720p-equivalent dimensions for `HUDScene` where `cameras.main.setOrigin(0,0).setZoom(RENDER_SCALE)`.
 */
export function getLogicalHudSize(scene: Phaser.Scene): { width: number; height: number } {
  return {
    width: scene.scale.width / RENDER_SCALE,
    height: scene.scale.height / RENDER_SCALE,
  };
}
