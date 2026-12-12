export const FONT_UI = '"Chakra Petch", "Noto Sans TC", system-ui, sans-serif';
export const FONT_TITLE = '"Noto Serif TC", "Noto Sans TC", serif';
export const FONT_DISPLAY = '"Chakra Petch", "Noto Serif TC", sans-serif';
export const FONT_MONO = '"Chakra Petch", ui-monospace, monospace';

const FONT_WARM_FACES = [
  '700 20px "Noto Serif TC"',
  '900 32px "Noto Serif TC"',
  '500 14px "Noto Sans TC"',
  '700 16px "Noto Sans TC"',
  '700 18px "Chakra Petch"',
  'italic 700 28px "Chakra Petch"',
] as const;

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
