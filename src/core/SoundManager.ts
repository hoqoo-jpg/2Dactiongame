import { CharacterConfig, CharacterId, SoundProfile } from '../characters/types';
import rawCharactersData from '../data/characters.json';

const charactersData = rawCharactersData as unknown as Record<string, CharacterConfig>;

type SampleBankKey =
  | 'blade_whoosh'
  | 'hit_light'
  | 'hit_heavy'
  | 'parry_clang'
  | 'break_shatter'
  | 'guqin_strum'
  | 'carnival_boom'
  | 'tag_switch'
  | 'ult_activate';

const SAMPLE_PATHS: Record<SampleBankKey, string> = {
  blade_whoosh: 'assets/audio/sfx_blade_whoosh.wav',
  hit_light: 'assets/audio/sfx_hit_light.wav',
  hit_heavy: 'assets/audio/sfx_hit_heavy.wav',
  parry_clang: 'assets/audio/sfx_parry_clang.wav',
  break_shatter: 'assets/audio/sfx_break_shatter.wav',
  guqin_strum: 'assets/audio/sfx_guqin_strum.wav',
  carnival_boom: 'assets/audio/sfx_carnival_boom.wav',
  tag_switch: 'assets/audio/sfx_tag_switch.wav',
  ult_activate: 'assets/audio/sfx_ult_activate.wav',
};

export type BgmMood = 'none' | 'mengzhou_calm' | 'mengzhou_dusk' | 'boss_climax';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;

  private profile: SoundProfile = 'xianxia_guqin';
  private buffers = new Map<SampleBankKey, AudioBuffer>();
  private loadingStarted = false;

  private bgmMood: BgmMood = 'none';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private lastVoiceMs = 0;

  public setProfile(profile: SoundProfile): void {
    this.profile = profile;
  }

  public getProfile(): SoundProfile {
    return this.profile;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.92, this.ctx.currentTime);

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-10, this.ctx.currentTime);
      comp.knee.setValueAtTime(12, this.ctx.currentTime);
      comp.ratio.setValueAtTime(4, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
      comp.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.95, this.ctx.currentTime);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.setValueAtTime(0.28, this.ctx.currentTime);

      this.sfxGain.connect(this.masterGain);
      this.bgmGain.connect(this.masterGain);
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      this.preloadSampleBank(this.ctx);
    }
    return this.ctx;
  }

  private preloadSampleBank(ctx: AudioContext): void {
    const entries = Object.entries(SAMPLE_PATHS) as Array<[SampleBankKey, string]>;
    for (const [key, relPath] of entries) {
      fetch(relPath)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          this.buffers.set(key, decoded);
        })
        .catch(() => {
          // Graceful procedural fallback if offline
        });
    }
  }

  private playSample(
    key: SampleBankKey,
    volume = 0.65,
    rate = 1.0,
    pan = 0,
    delaySec = 0
  ): boolean {
    const ctx = this.ensureContext();
    const buf = this.buffers.get(key);
    if (!ctx || !buf || !this.sfxGain) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, ctx.currentTime + delaySec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime + delaySec);

    if (typeof ctx.createStereoPanner === 'function' && pan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), ctx.currentTime + delaySec);
      src.connect(gain).connect(panner).connect(this.sfxGain);
    } else {
      src.connect(gain).connect(this.sfxGain);
    }

    src.start(ctx.currentTime + delaySec);
    return true;
  }

  public unlock(): void {
    this.ensureContext();
  }

  /** Mobile haptic feedback helper (silently ignored on unsupported browsers) */
  public vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore WebView restrictions
    }
  }

  // ==================== Adaptive Dynamic Stage BGM ====================

  public setBgmMood(mood: BgmMood): void {
    if (this.bgmMood === mood) return;
    this.bgmMood = mood;
    if (mood === 'none') {
      if (this.bgmTimer !== null && typeof window !== 'undefined') {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      return;
    }
    this.ensureContext();
    if (this.bgmTimer === null && typeof window !== 'undefined') {
      this.bgmStep = 0;
      this.bgmTimer = window.setInterval(() => this.tickBgmStep(), 240);
    }
  }

  private tickBgmStep(): void {
    if (this.bgmMood === 'none' || typeof document !== 'undefined' && document.hidden) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.bgmGain) return;

    const now = ctx.currentTime;
    const step = this.bgmStep % 16;
    this.bgmStep += 1;

    const isBoss = this.bgmMood === 'boss_climax';
    const isDusk = this.bgmMood === 'mengzhou_dusk';

    // D minor pentatonic / Dorian xianxia-astral progression
    const scale = isBoss
      ? [146.83, 174.61, 220.0, 233.08, 293.66, 349.23, 440.0, 587.33]
      : isDusk
        ? [146.83, 164.81, 220.0, 261.63, 293.66, 329.63, 440.0, 523.25]
        : [146.83, 196.0, 220.0, 261.63, 293.66, 392.0, 440.0, 587.33];

    // Deep sub pulse on downbeats
    if (step === 0 || (isBoss && (step === 6 || step === 10 || step === 12)) || (isDusk && step === 8)) {
      const subOsc = ctx.createOscillator();
      const subG = ctx.createGain();
      subOsc.type = 'sine';
      const root = step >= 8 ? scale[0] * 0.89 : scale[0] * 0.5;
      subOsc.frequency.setValueAtTime(root * (isBoss ? 1.35 : 1.0), now);
      subOsc.frequency.exponentialRampToValueAtTime(root * 0.72, now + 0.36);
      subG.gain.setValueAtTime(isBoss ? 0.34 : 0.22, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      subOsc.connect(subG).connect(this.bgmGain);
      subOsc.start(now);
      subOsc.stop(now + 0.44);
    }

    // Taiko / tactical percussion accent during Dusk & Boss waves
    if ((isBoss && step % 2 === 0) || (isDusk && step % 4 === 2)) {
      const hitVol = step % 4 === 0 ? 0.2 : 0.1;
      this.playBgmPerc(ctx, now, isBoss ? 1500 : 1050, hitVol);
    }

    // Ethereal pentatonic motif pluck
    const melodyPattern = [0, -1, 4, -1, 5, 4, -1, 2, 3, -1, 6, -1, 7, 5, 4, -1];
    const noteIdx = melodyPattern[step];
    if (noteIdx >= 0) {
      const freq = scale[noteIdx % scale.length];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isBoss ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(isBoss ? 0.14 : 0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(g).connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  private playBgmPerc(ctx: AudioContext, startTime: number, freq: number, vol: number): void {
    if (!this.bgmGain) return;
    const count = Math.floor(ctx.sampleRate * 0.06);
    const buf = ctx.createBuffer(1, count, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < count; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (count * 0.35));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(freq, startTime);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, startTime);
    src.connect(flt).connect(g).connect(this.bgmGain);
    src.start(startTime);
  }

  // ==================== Character Combat Voice Callouts ====================

  public speakBattleLine(line: string, characterId: CharacterId, priority = false): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const wallNow = performance.now();
    if (!priority && wallNow - this.lastVoiceMs < 2200) return;
    this.lastVoiceMs = wallNow;

    try {
      const synth = window.speechSynthesis;
      if (priority) synth.cancel();
      const utter = new SpeechSynthesisUtterance(line);
      utter.lang = 'zh-TW';
      utter.volume = 0.82;
      const v = charactersData[characterId]?.voice;
      utter.rate = v?.rate ?? 1.06;
      utter.pitch = v?.pitch ?? 0.96;
      synth.speak(utter);
    } catch {
      // Ignore TTS restrictions on silent mobile WebViews
    }
  }

  // ==================== Combat & UI SFX ====================

  public playSlash(step: number): void {
    if (this.profile === 'carnival_pop') {
      this.playClap(step);
      return;
    }
    if (this.profile === 'scissor_chainsaw') {
      this.playScissorSnip(step >= 3);
      return;
    }
    const pitch = 0.92 + step * 0.06 + (Math.random() - 0.5) * 0.04;
    if (this.playSample('blade_whoosh', 0.62, pitch)) {
      if (step === 1 || step === 4) {
        this.playSample('guqin_strum', 0.32, step === 4 ? 1.15 : 0.98);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, now, 0.09, 1400 + step * 350, 0.14);
  }

  public playHit(heavy = false): void {
    this.vibrate(heavy ? [18, 24, 28] : 10);
    const jitter = 0.95 + Math.random() * 0.1;

    if (this.profile === 'carnival_pop') {
      if (heavy && this.playSample('carnival_boom', 0.72, jitter)) return;
      if (this.playSample(heavy ? 'hit_heavy' : 'hit_light', heavy ? 0.68 : 0.52, jitter * 1.08)) {
        return;
      }
    } else if (this.playSample(heavy ? 'hit_heavy' : 'hit_light', heavy ? 0.78 : 0.58, jitter)) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 195 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.16 : 0.095));
    gain.gain.setValueAtTime(heavy ? 0.3 : 0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.17 : 0.105));
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playParry(): void {
    this.vibrate([25, 20, 45]);
    if (this.playSample('parry_clang', 0.88, 0.98 + Math.random() * 0.05)) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    for (const freq of [1320, 1980, 2640]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.32);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  public playBreak(): void {
    this.vibrate([30, 25, 55]);
    if (this.playSample('break_shatter', 0.88, 1.0)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoise(ctx, ctx.currentTime, 0.22, 2400, 0.2);
  }

  public playDash(): void {
    this.vibrate(8);
    if (this.playSample('blade_whoosh', 0.42, this.profile === 'carnival_pop' ? 1.32 : 0.82)) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoise(ctx, ctx.currentTime, 0.11, 900, 0.12);
  }

  public playPerfectDodge(): void {
    this.vibrate([16, 18, 32]);
    this.playSample('tag_switch', 0.72, 1.18);
  }

  public playTagSwitch(): void {
    this.vibrate([15, 15, 26]);
    if (this.playSample('tag_switch', 0.82, 1.0)) return;
    this.playSortieLaunch();
  }

  public playSwordSummon(): void {
    if (this.profile === 'carnival_pop') {
      this.playLikeDing();
      return;
    }
    if (this.playSample('guqin_strum', 0.72, 1.02)) return;
  }

  public playUltimate(line?: string, speakerId?: CharacterId): void {
    this.vibrate([35, 25, 65]);
    this.playSample('ult_activate', 0.92, 1.0);
    if (this.profile === 'carnival_pop') {
      this.playSample('carnival_boom', 0.75, 0.96, 0, 0.12);
    } else if (this.profile === 'scissor_chainsaw') {
      this.playSample('parry_clang', 0.86, 0.84, 0, 0.08);
    } else {
      this.playSample('guqin_strum', 0.78, 1.06, 0, 0.1);
    }
    if (line && speakerId) {
      this.speakBattleLine(line, speakerId, true);
    }
  }

  /** Crisp metallic twin-blade scissor snip / space-sever clang for Chisa */
  public playScissorSnip(heavy = false): void {
    this.vibrate(heavy ? [18, 14, 28] : 9);
    const rate = (heavy ? 0.86 : 1.16) + (Math.random() - 0.5) * 0.06;
    this.playSample('blade_whoosh', heavy ? 0.68 : 0.52, rate);
    this.playSample('parry_clang', heavy ? 0.64 : 0.36, heavy ? 1.12 : 1.48, 0, 0.02);
  }

  /** High-RPM mechanical buzzsaw tooth bite tick for Chisa's Chainsaw Mode */
  public playBuzzsawTick(heavyFinisher = false): void {
    if (heavyFinisher) {
      this.vibrate([24, 18, 38]);
      this.playSample('hit_heavy', 0.84, 0.88);
      this.playSample('break_shatter', 0.62, 1.14, 0, 0.03);
      return;
    }
    this.vibrate(6);
    if (!this.playSample('hit_light', 0.44, 1.38 + Math.random() * 0.16)) {
      const ctx = this.ensureContext();
      if (ctx) this.playNoise(ctx, ctx.currentTime, 0.045, 1850, 0.14);
    }
  }

  public playClap(step = 1): void {
    this.playSample('hit_light', 0.42, 1.22 + step * 0.06);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, now, 0.05, 2100 + step * 180, 0.13);
  }

  public playCardThrow(): void {
    if (this.playSample('blade_whoosh', 0.48, 1.45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoise(ctx, ctx.currentTime, 0.065, 3200, 0.12);
  }

  public playPopper(): void {
    if (this.playSample('carnival_boom', 0.72, 1.04)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoise(ctx, ctx.currentTime, 0.12, 2850, 0.18);
  }

  public playLikeDing(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [1318.51, 1975.53].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playFireworkCrackle(): void {
    if (this.playSample('carnival_boom', 0.56, 1.16 + Math.random() * 0.12)) return;
  }

  public playUiTap(): void {
    this.vibrate(6);
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1560, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playSortieLaunch(): void {
    this.vibrate([14, 18, 28]);
    if (this.playSample('tag_switch', 0.72, 0.92)) {
      this.playSample('guqin_strum', 0.55, 1.0, 0, 0.05);
      return;
    }
  }

  public playStageIntro(): void {
    this.playSample('guqin_strum', 0.68, 0.88);
  }

  public playWaveStart(): void {
    this.playSample('blade_whoosh', 0.45, 0.85);
  }

  public playWaveClear(): void {
    this.playSample('guqin_strum', 0.62, 1.18);
  }

  private playNoise(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterFreq: number,
    volume: number
  ): void {
    if (!this.sfxGain) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(1.4, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter).connect(gain).connect(this.sfxGain);
    src.start(startTime);
    src.stop(startTime + duration);
  }
}

export const uiSound = new SoundManager();
