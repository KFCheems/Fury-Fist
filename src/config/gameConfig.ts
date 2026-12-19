import type { AiDifficulty, BloomQuality, GameConfigData, InputAction, KeyBindings, Locale } from '../types';
import { setLocale } from '../i18n/localization';

const STORAGE_KEY = 'fury_fist_hd2d_config_v1';

export const DEFAULT_P1_KEYS: KeyBindings = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  attack_a: 'KeyJ',
  attack_b: 'KeyK',
  defend: 'KeyL',
  jump: 'Space',
};

export const DEFAULT_P2_KEYS: KeyBindings = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  attack_a: 'Comma',
  attack_b: 'Period',
  defend: 'Slash',
  jump: 'ShiftRight',
};

export const INPUT_ACTIONS: InputAction[] = [
  'left',
  'right',
  'up',
  'down',
  'attack_a',
  'attack_b',
  'defend',
  'jump',
];

type Listener = (config: GameConfigData) => void;

class GameConfigStore {
  private config: GameConfigData;
  private listeners = new Set<Listener>();

  constructor() {
    this.config = this.load();
    setLocale(this.config.language);
  }

  private defaultConfig(): GameConfigData {
    return {
      language: 'zh_CN',
      aiDifficulty: 'normal',
      p1Keys: { ...DEFAULT_P1_KEYS },
      p2Keys: { ...DEFAULT_P2_KEYS },
      masterVolume: 0.78,
      bgmVolume: 0.45,
      sfxVolume: 0.9,
      bloomQuality: 'high',
      stageHazards: true,
      cameraTilt: true,
      showKeyHints: true,
    };
  }

  private load(): GameConfigData {
    const base = this.defaultConfig();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<GameConfigData>;
      if (parsed.language === 'en' || parsed.language === 'zh_CN') {
        base.language = parsed.language;
      }
      if (parsed.aiDifficulty === 'easy' || parsed.aiDifficulty === 'normal' || parsed.aiDifficulty === 'hard') {
        base.aiDifficulty = parsed.aiDifficulty;
      }
      if (parsed.bloomQuality === 'high' || parsed.bloomQuality === 'balanced' || parsed.bloomQuality === 'off') {
        base.bloomQuality = parsed.bloomQuality;
      }
      if (typeof parsed.masterVolume === 'number') base.masterVolume = clamp01(parsed.masterVolume);
      if (typeof parsed.bgmVolume === 'number') base.bgmVolume = clamp01(parsed.bgmVolume);
      if (typeof parsed.sfxVolume === 'number') base.sfxVolume = clamp01(parsed.sfxVolume);
      if (typeof parsed.stageHazards === 'boolean') base.stageHazards = parsed.stageHazards;
      if (typeof parsed.cameraTilt === 'boolean') base.cameraTilt = parsed.cameraTilt;
      if (typeof parsed.showKeyHints === 'boolean') base.showKeyHints = parsed.showKeyHints;
      if (parsed.p1Keys) {
        for (const action of INPUT_ACTIONS) {
          if (typeof parsed.p1Keys[action] === 'string' && parsed.p1Keys[action].length > 0) {
            base.p1Keys[action] = parsed.p1Keys[action];
          }
        }
      }
      if (parsed.p2Keys) {
        for (const action of INPUT_ACTIONS) {
          if (typeof parsed.p2Keys[action] === 'string' && parsed.p2Keys[action].length > 0) {
            base.p2Keys[action] = parsed.p2Keys[action];
          }
        }
      }
    } catch {
      // ignore invalid stored config
    }
    return base;
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
    } catch {
      // ignore storage errors
    }
    this.listeners.forEach((fn) => fn(this.get()));
  }

  get(): GameConfigData {
    return {
      ...this.config,
      p1Keys: { ...this.config.p1Keys },
      p2Keys: { ...this.config.p2Keys },
    };
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setLanguage(locale: Locale): void {
    this.config.language = locale;
    setLocale(locale);
    this.save();
  }

  toggleLanguage(): void {
    this.setLanguage(this.config.language === 'zh_CN' ? 'en' : 'zh_CN');
  }

  setAiDifficulty(diff: AiDifficulty): void {
    this.config.aiDifficulty = diff;
    this.save();
  }

  setBloomQuality(quality: BloomQuality): void {
    this.config.bloomQuality = quality;
    this.save();
  }

  setVolume(channel: 'masterVolume' | 'bgmVolume' | 'sfxVolume', value: number): void {
    this.config[channel] = clamp01(value);
    this.save();
  }

  setFlag(flag: 'stageHazards' | 'cameraTilt' | 'showKeyHints', value: boolean): void {
    this.config[flag] = value;
    this.save();
  }

  setP1Key(action: InputAction, code: string): void {
    const prev = this.config.p1Keys[action];
    const conflict = INPUT_ACTIONS.find((a) => a !== action && this.config.p1Keys[a] === code);
    this.config.p1Keys[action] = code;
    if (conflict) {
      this.config.p1Keys[conflict] = prev;
    }
    this.save();
  }

  restoreDefaultKeys(): void {
    this.config.p1Keys = { ...DEFAULT_P1_KEYS };
    this.config.p2Keys = { ...DEFAULT_P2_KEYS };
    this.save();
  }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  switch (code) {
    case 'Space':
      return 'SPACE';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'ShiftLeft':
      return 'L-SHIFT';
    case 'ShiftRight':
      return 'R-SHIFT';
    case 'ControlLeft':
      return 'L-CTRL';
    case 'ControlRight':
      return 'R-CTRL';
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '/';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'Enter':
      return 'ENTER';
    default:
      return code.replace(/^Numpad/, 'NUM');
  }
}

export const gameConfig = new GameConfigStore();
