export type AmbientParticleKind =
  | 'dust'
  | 'electric_spark'
  | 'ember'
  | 'sun_mote'
  | 'snow'
  | 'mist'
  | 'leaf_firefly';

export interface StageShaftConfig {
  xNorm: number; // 0..1 across stage width
  width: number;
  color: string;
  opacity: number;
  angle: number; // radians
}

export interface StageTheme {
  id: string;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  floorGlowColor: string;
  rimLightColor: string;
  rimLightStrength: number;
  ambientTint: string;
  keyLightColor: string;
  accentColor: string;
  particleKind: AmbientParticleKind;
  particleColor: string;
  particleColorAlt: string;
  particleCount: number;
  shafts: StageShaftConfig[];
  electricRails?: {
    leftX: number;
    rightX: number;
    topY: number;
    bottomY: number;
  };
  mines?: Array<{ x: number; y: number; radius: number }>;
  waterfall?: {
    mouthX: number;
    mouthY: number;
    leftStreamX: number;
    rightStreamX: number;
  };
  conveyorGlows?: Array<{ xNorm: number; yNorm: number; color: string }>;
  innerPaddingX?: number;
  reflectionStrength: number;
  reflectionRipple: number;
  reflectionTint: string;
}

export const STAGE_THEMES: Record<string, StageTheme> = {
  arena_1: {
    id: 'arena_1',
    skyTop: '#160908',
    skyBottom: '#3e1810',
    fogColor: '#210c09',
    floorGlowColor: '#e8792f',
    rimLightColor: '#ffbe6b',
    rimLightStrength: 0.42,
    ambientTint: '#fff2e2',
    keyLightColor: '#ffd48a',
    accentColor: '#ff7a33',
    particleKind: 'dust',
    particleColor: '#ffdf9e',
    particleColorAlt: '#ff8a4d',
    particleCount: 90,
    shafts: [
      { xNorm: 0.25, width: 140, color: '#ffca7a', opacity: 0.12, angle: 0.18 },
      { xNorm: 0.52, width: 220, color: '#ffd894', opacity: 0.15, angle: 0.08 },
      { xNorm: 0.78, width: 140, color: '#ff9652', opacity: 0.1, angle: -0.15 },
    ],
    innerPaddingX: 82,
    reflectionStrength: 0.34,
    reflectionRipple: 0.004,
    reflectionTint: '#ffcf96',
  },
  arena_2: {
    id: 'arena_2',
    skyTop: '#04131c',
    skyBottom: '#0b2d3c',
    fogColor: '#071c26',
    floorGlowColor: '#00f2ff',
    rimLightColor: '#4bf8ff',
    rimLightStrength: 0.58,
    ambientTint: '#e2fbff',
    keyLightColor: '#7afbff',
    accentColor: '#00e8ff',
    particleKind: 'electric_spark',
    particleColor: '#8dffff',
    particleColorAlt: '#ffe966',
    particleCount: 110,
    shafts: [
      { xNorm: 0.11, width: 95, color: '#00f5ff', opacity: 0.16, angle: 0.05 },
      { xNorm: 0.5, width: 210, color: '#6ff6ff', opacity: 0.08, angle: 0.0 },
      { xNorm: 0.89, width: 95, color: '#00f5ff', opacity: 0.16, angle: -0.05 },
    ],
    electricRails: {
      leftX: 74,
      rightX: 662,
      topY: 16,
      bottomY: 344,
    },
    innerPaddingX: 76,
    reflectionStrength: 0.52,
    reflectionRipple: 0.011,
    reflectionTint: '#7ef9ff',
  },
  arena_3: {
    id: 'arena_3',
    skyTop: '#14091d',
    skyBottom: '#2d1442',
    fogColor: '#190c26',
    floorGlowColor: '#b967ff',
    rimLightColor: '#86e8ff',
    rimLightStrength: 0.48,
    ambientTint: '#f2e8ff',
    keyLightColor: '#ffbf5e',
    accentColor: '#c978ff',
    particleKind: 'ember',
    particleColor: '#ffd466',
    particleColorAlt: '#e08cff',
    particleCount: 95,
    shafts: [
      { xNorm: 0.18, width: 120, color: '#ffad42', opacity: 0.11, angle: 0.22 },
      { xNorm: 0.72, width: 140, color: '#7cefff', opacity: 0.1, angle: -0.18 },
    ],
    conveyorGlows: [
      { xNorm: 0.78, yNorm: 0.34, color: '#ffbe3d' },
      { xNorm: 0.21, yNorm: 0.44, color: '#d26bff' },
    ],
    innerPaddingX: 38,
    reflectionStrength: 0.26,
    reflectionRipple: 0.006,
    reflectionTint: '#d5a8ff',
  },
  arena_4: {
    id: 'arena_4',
    skyTop: '#0d233d',
    skyBottom: '#356a99',
    fogColor: '#1a3859',
    floorGlowColor: '#ff7043',
    rimLightColor: '#ffe0a8',
    rimLightStrength: 0.38,
    ambientTint: '#f8fbff',
    keyLightColor: '#ffe7b3',
    accentColor: '#ff5238',
    particleKind: 'sun_mote',
    particleColor: '#fff2cc',
    particleColorAlt: '#ff8a5c',
    particleCount: 75,
    shafts: [
      { xNorm: 0.3, width: 180, color: '#fff3cf', opacity: 0.13, angle: 0.28 },
      { xNorm: 0.68, width: 160, color: '#ffe0a3', opacity: 0.11, angle: 0.26 },
    ],
    mines: [
      { x: 176, y: 245, radius: 26 },
      { x: 560, y: 245, radius: 26 },
      { x: 368, y: 277, radius: 26 },
      { x: 176, y: 309, radius: 26 },
      { x: 560, y: 309, radius: 26 },
    ],
    innerPaddingX: 84,
    reflectionStrength: 0.2,
    reflectionRipple: 0.003,
    reflectionTint: '#d6e4f2',
  },
  arena_5: {
    id: 'arena_5',
    skyTop: '#061a24',
    skyBottom: '#134254',
    fogColor: '#0c2936',
    floorGlowColor: '#66f0d8',
    rimLightColor: '#b3f6ff',
    rimLightStrength: 0.46,
    ambientTint: '#e6fffc',
    keyLightColor: '#9efffa',
    accentColor: '#56e3ff',
    particleKind: 'snow',
    particleColor: '#e8ffff',
    particleColorAlt: '#7ff2ff',
    particleCount: 150,
    shafts: [
      { xNorm: 0.22, width: 150, color: '#a8f8ff', opacity: 0.11, angle: 0.16 },
      { xNorm: 0.62, width: 180, color: '#78ffd6', opacity: 0.09, angle: -0.1 },
    ],
    innerPaddingX: 44,
    reflectionStrength: 0.56,
    reflectionRipple: 0.004,
    reflectionTint: '#a6f9ff',
  },
  arena_6: {
    id: 'arena_6',
    skyTop: '#091a16',
    skyBottom: '#1a4236',
    fogColor: '#0e241f',
    floorGlowColor: '#36c9ff',
    rimLightColor: '#8affea',
    rimLightStrength: 0.44,
    ambientTint: '#edfff8',
    keyLightColor: '#ffe099',
    accentColor: '#38d4ff',
    particleKind: 'mist',
    particleColor: '#c9f8ff',
    particleColorAlt: '#95ffca',
    particleCount: 140,
    shafts: [
      { xNorm: 0.36, width: 170, color: '#fff0bd', opacity: 0.13, angle: 0.24 },
      { xNorm: 0.64, width: 140, color: '#86f2ff', opacity: 0.12, angle: 0.14 },
    ],
    waterfall: {
      mouthX: 604,
      mouthY: 168,
      leftStreamX: 165,
      rightStreamX: 830,
    },
    innerPaddingX: 46,
    reflectionStrength: 0.62,
    reflectionRipple: 0.032,
    reflectionTint: '#7ae8ff',
  },
  arena_7: {
    id: 'arena_7',
    skyTop: '#1b0706',
    skyBottom: '#5a1d11',
    fogColor: '#2c0f09',
    floorGlowColor: '#ff9033',
    rimLightColor: '#ffbf66',
    rimLightStrength: 0.5,
    ambientTint: '#ffe8d4',
    keyLightColor: '#ffa952',
    accentColor: '#ff7d30',
    particleKind: 'leaf_firefly',
    particleColor: '#ffe375',
    particleColorAlt: '#ff7833',
    particleCount: 120,
    shafts: [
      { xNorm: 0.2, width: 150, color: '#ff9d4a', opacity: 0.13, angle: 0.24 },
      { xNorm: 0.56, width: 200, color: '#ffca75', opacity: 0.14, angle: 0.18 },
      { xNorm: 0.84, width: 130, color: '#ff6e38', opacity: 0.1, angle: -0.14 },
    ],
    innerPaddingX: 112,
    reflectionStrength: 0.34,
    reflectionRipple: 0.008,
    reflectionTint: '#ffbe7d',
  },
};

export function getStageTheme(stageId: string): StageTheme {
  return STAGE_THEMES[stageId] ?? STAGE_THEMES.arena_1;
}
