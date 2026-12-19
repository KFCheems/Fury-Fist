import { gameConfig } from '../config/gameConfig';

const SFX_URLS: Record<string, string> = {
  attack: './assets/audio/bgm/attack.wav',
  hit: './assets/audio/bgm/hit.wav',
  hit_fly: './assets/audio/bgm/hit_fly.wav',
  jump: './assets/audio/bgm/jump.wav',
  catch: './assets/audio/bgm/catch.wav',
  final_blow: './assets/audio/bgm/final_blow.wav',
  knock_ground: './assets/audio/bgm/knockGround.wav',
  win: './assets/audio/bgm/win.wav',
  lost: './assets/audio/bgm/lost.wav',
  start01: './assets/audio/bgm/start01.wav',
  start02: './assets/audio/bgm/start02.wav',
  start03: './assets/audio/bgm/start03.wav',
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private sfxBuffers = new Map<string, AudioBuffer>();
  private bgmBuffers = new Map<string, AudioBuffer>();
  private currentBgmSource: AudioBufferSourceNode | null = null;
  private currentBgmPath = '';
  private unlocked = false;
  private muted = false;
  private paused = false;
  private preloadStarted = false;

  constructor() {
    gameConfig.subscribe(() => this.applyVolumes());
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 18000;

      this.bgmGain.connect(this.bgmFilter);
      this.bgmFilter.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    if (!this.preloadStarted) {
      this.preloadStarted = true;
      void this.preloadAllSfx();
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain) return;
    const cfg = gameConfig.get();
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : cfg.masterVolume, now, 0.025);
    this.bgmGain.gain.setTargetAtTime(this.paused ? cfg.bgmVolume * 0.18 : cfg.bgmVolume * 0.72, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(cfg.sfxVolume, now, 0.02);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyVolumes();
    if (this.ctx && this.bgmFilter) {
      this.bgmFilter.frequency.setTargetAtTime(paused ? 680 : 18000, this.ctx.currentTime, 0.08);
    }
  }

  setSlowMoDuck(active: boolean): void {
    if (!this.ctx || !this.bgmFilter || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    this.bgmFilter.frequency.setTargetAtTime(active ? 520 : this.paused ? 680 : 18000, now, 0.06);
    if (this.currentBgmSource) {
      this.currentBgmSource.playbackRate.setTargetAtTime(active ? 0.62 : 1.0, now, 0.06);
    }
  }

  private async preloadAllSfx(): Promise<void> {
    await Promise.all(
      Object.entries(SFX_URLS).map(async ([key, url]) => {
        try {
          const buf = await this.fetchAudioBuffer(url);
          if (buf) this.sfxBuffers.set(key, buf);
        } catch {
          // ignore
        }
      })
    );
  }

  private async fetchAudioBuffer(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return this.ctx.decodeAudioData(arr);
  }

  async playBgm(relPath: string, muteAudio = false): Promise<void> {
    if (muteAudio) {
      this.stopBgm();
      return;
    }
    this.currentBgmPath = relPath;
    if (!this.unlocked || !this.ctx || !this.bgmGain) return;
    const url = relPath.startsWith('./') ? relPath : `./${relPath}`;
    let buffer = this.bgmBuffers.get(url);
    if (!buffer) {
      try {
        const loaded = await this.fetchAudioBuffer(url);
        if (!loaded) return;
        buffer = loaded;
        this.bgmBuffers.set(url, buffer);
      } catch {
        return;
      }
    }
    if (this.currentBgmPath !== relPath) return;
    this.stopBgmSourceOnly();
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.bgmGain);
    src.start(0);
    this.currentBgmSource = src;
    this.setSlowMoDuck(false);
    this.applyVolumes();
  }

  resumePendingBgm(): void {
    if (this.currentBgmPath && !this.currentBgmSource) {
      void this.playBgm(this.currentBgmPath, false);
    }
  }

  private stopBgmSourceOnly(): void {
    if (this.currentBgmSource) {
      try {
        this.currentBgmSource.stop();
        this.currentBgmSource.disconnect();
      } catch {
        // ignore
      }
      this.currentBgmSource = null;
    }
  }

  stopBgm(): void {
    this.currentBgmPath = '';
    this.stopBgmSourceOnly();
  }

  playSfx(key: string, options?: { heavy?: boolean; pitchJitter?: number; gain?: number }): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain || this.muted) return;
    const buf = this.sfxBuffers.get(key);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const jitter = options?.pitchJitter ?? 0.05;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
      const g = this.ctx.createGain();
      g.gain.value = options?.gain ?? (options?.heavy ? 1.15 : 0.85);
      src.connect(g);
      g.connect(this.sfxGain);
      src.start(0);
    }
    if (options?.heavy || key === 'final_blow' || key === 'knock_ground') {
      this.playPunchThump(key === 'final_blow' ? 1.25 : 0.72);
    }
  }

  playPunchThump(intensity = 0.8): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 * Math.min(1.2, intensity), now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    g.gain.setValueAtTime(0.42 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playElectricZap(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
    osc2.frequency.setValueAtTime(1320, now);
    osc2.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    osc2.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.23);
    osc2.stop(now + 0.23);
  }

  playExplosion(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.55);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 1.8);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 0.5);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.75, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    noise.start(now);
    this.playPunchThump(1.5);
  }

  playUiTick(kind: 'hover' | 'confirm' | 'cancel' | 'select' = 'hover'): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = kind === 'confirm' ? 'triangle' : 'square';
    if (kind === 'hover') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.035);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (kind === 'select') {
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.07);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (kind === 'confirm') {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.11);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.07);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.095);
    }
    osc.connect(g);
    g.connect(this.sfxGain);
  }
}

export const audioEngine = new AudioEngine();
