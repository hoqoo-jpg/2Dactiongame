import Phaser from 'phaser';

const FRAG_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uMainSampler;
uniform vec2 uResolution;
uniform float uBloomStrength;
uniform float uSharpness;
uniform float uChroma;
uniform float uDuskFactor;
uniform float uBulletTime;
uniform float uQualityTier;

varying vec2 outTexCoord;

vec3 extractBright(vec3 c) {
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = smoothstep(0.91, 0.995, lum);
  return c * knee;
}

void main() {
  vec2 uv = outTexCoord;
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  vec2 fromCenter = uv - vec2(0.5);
  float radialDist = length(fromCenter);

  vec3 baseCol;
  if (uChroma > 0.0002) {
    vec2 caOffset = fromCenter * uChroma * (0.35 + radialDist * 1.35);
    float r = texture2D(uMainSampler, clamp(uv + caOffset, 0.0, 1.0)).r;
    float g = texture2D(uMainSampler, uv).g;
    float b = texture2D(uMainSampler, clamp(uv - caOffset, 0.0, 1.0)).b;
    baseCol = vec3(r, g, b);
  } else {
    baseCol = texture2D(uMainSampler, uv).rgb;
  }

  vec3 n = texture2D(uMainSampler, uv + vec2(0.0, -texel.y)).rgb;
  vec3 s = texture2D(uMainSampler, uv + vec2(0.0,  texel.y)).rgb;
  vec3 w = texture2D(uMainSampler, uv + vec2(-texel.x, 0.0)).rgb;
  vec3 e = texture2D(uMainSampler, uv + vec2( texel.x, 0.0)).rgb;

  vec3 minCol = min(min(min(n, s), min(w, e)), baseCol);
  vec3 maxCol = max(max(max(n, s), max(w, e)), baseCol);
  vec3 contrastWeight = sqrt(clamp(1.0 - (maxCol - minCol), 0.0, 1.0));
  vec3 avgCross = (n + s + w + e) * 0.25;
  vec3 color = clamp(baseCol + (baseCol - avgCross) * (uSharpness * contrastWeight), 0.0, 1.0);

  if (uQualityTier > 0.5 && uBloomStrength > 0.01) {
    vec2 r1 = texel * 2.6;
    vec3 bloom = extractBright(baseCol) * 0.24;
    bloom += extractBright(texture2D(uMainSampler, uv + vec2( r1.x,  r1.y)).rgb) * 0.14;
    bloom += extractBright(texture2D(uMainSampler, uv + vec2(-r1.x,  r1.y)).rgb) * 0.14;
    bloom += extractBright(texture2D(uMainSampler, uv + vec2( r1.x, -r1.y)).rgb) * 0.14;
    bloom += extractBright(texture2D(uMainSampler, uv + vec2(-r1.x, -r1.y)).rgb) * 0.14;

    if (uQualityTier > 1.5) {
      vec2 r2 = texel * 6.2;
      bloom += extractBright(texture2D(uMainSampler, uv + vec2( r2.x,  0.0)).rgb) * 0.08;
      bloom += extractBright(texture2D(uMainSampler, uv + vec2(-r2.x,  0.0)).rgb) * 0.08;
      bloom += extractBright(texture2D(uMainSampler, uv + vec2( 0.0,  r2.y)).rgb) * 0.08;
      bloom += extractBright(texture2D(uMainSampler, uv + vec2( 0.0, -r2.y)).rgb) * 0.08;
    }
    color += bloom * uBloomStrength;
  }

  float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
  vec3 shadowTintA = vec3(0.92, 0.96, 1.05);
  vec3 highlightTintA = vec3(1.03, 1.02, 0.98);
  vec3 shadowTintB = vec3(1.06, 0.90, 0.92);
  vec3 highlightTintB = vec3(1.08, 0.99, 0.90);

  vec3 shTint = mix(shadowTintA, shadowTintB, uDuskFactor);
  vec3 hiTint = mix(highlightTintA, highlightTintB, uDuskFactor);
  color *= mix(shTint, hiTint, smoothstep(0.18, 0.78, lum));

  if (uBulletTime > 0.01) {
    vec3 coolMono = vec3(lum) * vec3(0.86, 0.97, 1.12);
    color = mix(color, coolMono, uBulletTime * 0.36);
  }

  float vig = smoothstep(0.92, 0.34, radialDist);
  color *= mix(0.84, 1.0, vig);

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

export const BATTLE_POSTFX_KEY = 'BattlePostFXPipeline';

export class BattlePostFXPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  private baseBloom = 0.16;
  private bloomBoost = 0;
  private bloomDecayPerSec = 1.8;

  private chromaStrength = 0;
  private chromaDecayPerSec = 0.032;

  private sharpness = 0.34;
  private duskFactor = 0;
  private targetDusk = 0;

  private bulletTimeFactor = 0;
  private targetBulletTime = 0;

  private qualityTier = 2;
  private slowFrameAccumMs = 0;

  constructor(game: Phaser.Game) {
    super({
      game,
      name: BATTLE_POSTFX_KEY,
      fragShader: FRAG_SHADER,
    });
  }

  onPreRender(): void {
    this.set2f('uResolution', this.renderer.width, this.renderer.height);
    this.set1f('uBloomStrength', this.baseBloom + this.bloomBoost);
    this.set1f('uSharpness', this.sharpness);
    this.set1f('uChroma', this.chromaStrength);
    this.set1f('uDuskFactor', this.duskFactor);
    this.set1f('uBulletTime', this.bulletTimeFactor);
    this.set1f('uQualityTier', this.qualityTier);
  }

  public pulseImpact(chroma = 0.0055, bloomBoost = 0.28, durationMs = 150): void {
    this.chromaStrength = Math.max(this.chromaStrength, chroma);
    this.chromaDecayPerSec = chroma / Math.max(0.05, durationMs / 1000);
    this.bloomBoost = Math.max(this.bloomBoost, bloomBoost);
    this.bloomDecayPerSec = bloomBoost / Math.max(0.08, (durationMs * 1.35) / 1000);
  }

  public setDuskMood(active: boolean): void {
    this.targetDusk = active ? 1 : 0;
  }

  public setBulletTimeActive(active: boolean): void {
    this.targetBulletTime = active ? 1 : 0;
  }

  public step(deltaMs: number): void {
    const dt = Math.min(0.1, Math.max(0, deltaMs / 1000));

    if (this.chromaStrength > 0) {
      this.chromaStrength = Math.max(0, this.chromaStrength - this.chromaDecayPerSec * dt);
    }
    if (this.bloomBoost > 0) {
      this.bloomBoost = Math.max(0, this.bloomBoost - this.bloomDecayPerSec * dt);
    }

    const moodLerp = Math.min(1, dt * 2.4);
    this.duskFactor += (this.targetDusk - this.duskFactor) * moodLerp;

    const btLerp = Math.min(1, dt * 8.5);
    this.bulletTimeFactor += (this.targetBulletTime - this.bulletTimeFactor) * btLerp;

    if (deltaMs > 21.5 && deltaMs < 120) {
      this.slowFrameAccumMs += deltaMs;
      if (this.slowFrameAccumMs >= 2500 && this.qualityTier > 0) {
        this.qualityTier -= 1;
        this.slowFrameAccumMs = 0;
      }
    } else {
      this.slowFrameAccumMs = Math.max(0, this.slowFrameAccumMs - deltaMs * 0.5);
    }
  }
}
