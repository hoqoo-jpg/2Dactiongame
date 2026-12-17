import Phaser from 'phaser';

const RIM_FRAG_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uMainSampler;
uniform vec2 uTexSize;
uniform vec4 uFrameBounds;
uniform float uFlipX;
uniform vec2 uLightDir;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uRimWidthPx;

varying vec2 outTexCoord;
varying float outTintEffect;
varying vec4 outTint;

void main() {
  vec4 texel = texture2D(uMainSampler, outTexCoord);

  // Preserve Phaser's native vertex alpha & tint / setTintFill(0xffffff) hit-flash behavior
  vec4 color = texel;
  if (outTintEffect == 0.0) {
    color = texel * outTint;
  } else if (outTintEffect == 1.0) {
    color.rgb = mix(texel.rgb, outTint.rgb * texel.a, texel.a);
    color.a = texel.a * outTint.a;
  }

  // Directional backlight silhouette thickness test (only on visible pixels when not solid-flashing)
  if (texel.a > 0.05 && outTintEffect < 0.5) {
    vec2 safeTex = max(uTexSize, vec2(1.0));
    // Compensate horizontal UV step by uFlipX so world-space light direction never flips when turning!
    vec2 localLightDir = vec2(uLightDir.x * uFlipX, uLightDir.y);
    vec2 uvStep = (localLightDir * uRimWidthPx) / safeTex;
    vec2 probeUv = clamp(outTexCoord + uvStep, uFrameBounds.xy, uFrameBounds.zw);
    float neighborAlpha = texture2D(uMainSampler, probeUv).a;

    // Secondary softer inner sample for crisp Vanillaware 2-step painterly rim falloff
    vec2 probeUv2 = clamp(outTexCoord + uvStep * 1.75, uFrameBounds.xy, uFrameBounds.zw);
    float neighborAlpha2 = texture2D(uMainSampler, probeUv2).a;

    float edge = clamp((texel.a - neighborAlpha) * 1.15 + (texel.a - neighborAlpha2) * 0.45, 0.0, 1.0);
    float rimMask = smoothstep(0.12, 0.88, edge) * texel.a * outTint.a;

    // Premultiplied-safe additive rim highlight
    color.rgb += uRimColor * (rimMask * uRimStrength);
  }

  gl_FragColor = color;
}
`;

export const HERO_RIM_PIPELINE_KEY = 'HeroRimLightPipeline';

export class HeroRimLightPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  private duskBlend = 0;
  private targetDusk = 0;
  private auraBoost = 0;
  private targetAura = 0;
  private elapsedSec = 0;
  private heroThemeRgb: [number, number, number] = [0.37, 0.92, 0.83];

  private curTexW = 2304;
  private curTexH = 3072;
  private curU0 = 0;
  private curV0 = 0;
  private curU1 = 1;
  private curV1 = 1;
  private curFlipX = 1;

  constructor(game: Phaser.Game) {
    super({
      game,
      name: HERO_RIM_PIPELINE_KEY,
      fragShader: RIM_FRAG_SHADER,
    });
  }

  public setState(duskActive: boolean, auraOverdrive: boolean, themeColorHex: number, deltaMs: number): void {
    const dt = Math.min(0.1, Math.max(0, deltaMs / 1000));
    this.elapsedSec += dt;
    this.targetDusk = duskActive ? 1 : 0;
    this.targetAura = auraOverdrive ? 1 : 0;

    this.duskBlend += (this.targetDusk - this.duskBlend) * Math.min(1, dt * 2.5);
    this.auraBoost += (this.targetAura - this.auraBoost) * Math.min(1, dt * 7.5);

    this.heroThemeRgb = [
      ((themeColorHex >> 16) & 0xff) / 255,
      ((themeColorHex >> 8) & 0xff) / 255,
      (themeColorHex & 0xff) / 255,
    ];
  }

  onBind(gameObject?: Phaser.GameObjects.GameObject): void {
    super.onBind(gameObject);
    if (gameObject && 'frame' in gameObject) {
      const sp = gameObject as Phaser.GameObjects.Sprite;
      const frame = sp.frame;
      const src = frame?.source;
      if (frame && src) {
        this.curTexW = src.width || 2304;
        this.curTexH = src.height || 3072;
        this.curU0 = frame.u0;
        this.curV0 = frame.v0;
        this.curU1 = frame.u1;
        this.curV1 = frame.v1;
      }
      this.curFlipX = sp.flipX ? -1 : 1;
    } else {
      this.curFlipX = 1;
      this.curU0 = 0;
      this.curV0 = 0;
      this.curU1 = 1;
      this.curV1 = 1;
    }

    // Flush per-sprite frame UV & flipX uniforms immediately
    this.set2f('uTexSize', this.curTexW, this.curTexH);
    this.set4f('uFrameBounds', this.curU0, this.curV0, this.curU1, this.curV1);
    this.set1f('uFlipX', this.curFlipX);
  }

  onPreRender(): void {
    super.onPreRender();
    // Dawn A-route: cool jade-sky backlight from upper-left (-0.68, -0.73)
    // Dusk B-route: warm Jieyan sunset backlight from upper-right (0.72, -0.69)
    const lx = Phaser.Math.Linear(-0.68, 0.72, this.duskBlend);
    const ly = Phaser.Math.Linear(-0.73, -0.69, this.duskBlend);

    // Blend base environmental rim color with hero's active elemental aura during overdrive
    const envR = Phaser.Math.Linear(0.72, 1.0, this.duskBlend);
    const envG = Phaser.Math.Linear(0.98, 0.58, this.duskBlend);
    const envB = Phaser.Math.Linear(0.95, 0.36, this.duskBlend);

    const auraMix = this.auraBoost * 0.58;
    const r = Phaser.Math.Linear(envR, Math.min(1, this.heroThemeRgb[0] * 1.25 + 0.15), auraMix);
    const g = Phaser.Math.Linear(envG, Math.min(1, this.heroThemeRgb[1] * 1.25 + 0.15), auraMix);
    const b = Phaser.Math.Linear(envB, Math.min(1, this.heroThemeRgb[2] * 1.25 + 0.15), auraMix);

    const pulse = 0.92 + 0.08 * Math.sin(this.elapsedSec * 5.2);
    const strength = (0.46 + this.auraBoost * 0.36) * pulse;
    const widthPx = 1.85 + this.auraBoost * 0.95;

    this.set2f('uLightDir', lx, ly);
    this.set3f('uRimColor', r, g, b);
    this.set1f('uRimStrength', strength);
    this.set1f('uRimWidthPx', widthPx);
    this.set2f('uTexSize', this.curTexW, this.curTexH);
    this.set4f('uFrameBounds', this.curU0, this.curV0, this.curU1, this.curV1);
    this.set1f('uFlipX', this.curFlipX);
  }
}
