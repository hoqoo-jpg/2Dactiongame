import Phaser from 'phaser';

export const FONT_UI = '"Noto Sans TC", "PingFang TC", -apple-system, system-ui, sans-serif';
export const FONT_TITLE = '"Noto Serif TC", "Noto Sans TC", "PingFang TC", serif';
export const FONT_DISPLAY = '"Chakra Petch", "Noto Sans TC", "PingFang TC", sans-serif';
export const FONT_MONO = '"Chakra Petch", "Noto Sans TC", "PingFang TC", ui-monospace, monospace';

const FONT_WARM_FACES = [
  '700 20px "Noto Serif TC"',
  '900 32px "Noto Serif TC"',
  '500 16px "Noto Sans TC"',
  '700 18px "Noto Sans TC"',
  '700 18px "Chakra Petch"',
  'italic 700 28px "Chakra Petch"',
] as const;

export function getCrispTextResolution(): number {
  // The WebGL canvas itself renders at ~720p game pixels (Scale.EXPAND), so 2x text
  // backing canvases already supersample; 3x only multiplied memory & GPU uploads.
  if (typeof window === 'undefined') return 2;
  const dpr = window.devicePixelRatio || 2;
  return Math.min(3, Math.max(2, Math.ceil(dpr)));
}

let crispTextInstalled = false;

/**
 * Globally upgrades Phaser Text objects to render their offscreen backing
 * canvas at 2x resolution unless a caller explicitly sets
 * `style.resolution`, eliminating blurry CJK text on high-DPR mobile screens.
 *
 * Also guards `setColor` / `setBackgroundColor`: Phaser re-rasterizes the text
 * canvas and re-uploads its GPU texture on every call even when the value is
 * unchanged, which per-frame HUD syncs would otherwise trigger 60–120x/s.
 */
export function installCrispTextDefaults(): void {
  if (crispTextInstalled) return;
  crispTextInstalled = true;

  const styleProto = Phaser.GameObjects.TextStyle.prototype;
  const originalSetColor = styleProto.setColor;
  const originalSetBg = styleProto.setBackgroundColor;
  styleProto.setColor = function (
    this: Phaser.GameObjects.TextStyle,
    color: string | CanvasGradient | CanvasPattern
  ): Phaser.GameObjects.Text {
    if (this.color === color) return this.parent;
    return originalSetColor.call(this, color);
  };
  styleProto.setBackgroundColor = function (
    this: Phaser.GameObjects.TextStyle,
    color: string
  ): Phaser.GameObjects.Text {
    if (this.backgroundColor === color) return this.parent;
    return originalSetBg.call(this, color);
  };

  const factoryProto = Phaser.GameObjects.GameObjectFactory.prototype;
  const originalText = factoryProto.text;
  const resolution = getCrispTextResolution();

  factoryProto.text = function (
    this: Phaser.GameObjects.GameObjectFactory,
    x: number,
    y: number,
    text: string | string[],
    style?: Phaser.Types.GameObjects.Text.TextStyle
  ): Phaser.GameObjects.Text {
    const nextStyle: Phaser.Types.GameObjects.Text.TextStyle = style
      ? style.resolution !== undefined
        ? style
        : { ...style, resolution }
      : { resolution };
    return originalText.call(this, x, y, text, nextStyle);
  };
}

export async function ensureFontsLoaded(timeoutMs = 1600): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  try {
    const loads = Promise.allSettled(
      FONT_WARM_FACES.map((face) => document.fonts.load(face))
    ).then(() => document.fonts.ready);
    await Promise.race([
      loads,
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // Graceful fallback if offline or font API restricted
  }
}
