import Phaser from 'phaser';

const isMobileTouch =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));

const maxSafeScale = isMobileTouch ? 1.25 : 1.5;

export const RENDER_SCALE: number =
  typeof window !== 'undefined'
    ? Math.min(maxSafeScale, Math.max(1, Number((window.devicePixelRatio || 1).toFixed(2))))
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

export function getLogicalHudSize(scene: Phaser.Scene): { width: number; height: number } {
  return {
    width: scene.scale.width / RENDER_SCALE,
    height: scene.scale.height / RENDER_SCALE,
  };
}
