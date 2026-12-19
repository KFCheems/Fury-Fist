export type Locale = 'zh_CN' | 'en';
export type BattleMode = 'ffa' | '2v2' | '1v1' | 'local2p' | 'training' | 'online';
export type DummyMode = 'stand' | 'guard' | 'attack';
export type AiDifficulty = 'easy' | 'normal' | 'hard';
export type BloomQuality = 'high' | 'balanced' | 'off';
export type ControlMode = 'human' | 'cpu' | 'dummy';
export type HitEffectType = 'normal' | 'normal2' | 'long_fly' | 'short_fly' | 'touch_hit_fly' | 'bump_to_fly';

export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'attack_a'
  | 'attack_b'
  | 'defend'
  | 'jump';

export type KeyBindings = Record<InputAction, string>;

export interface GameConfigData {
  language: Locale;
  aiDifficulty: AiDifficulty;
  p1Keys: KeyBindings;
  p2Keys: KeyBindings;
  masterVolume: number;
  bgmVolume: number;
  sfxVolume: number;
  bloomQuality: BloomQuality;
  stageHazards: boolean;
  cameraTilt: boolean;
  showKeyHints: boolean;
}

export interface RoleStats {
  max_hp: number;
  cur_hp: number;
  punch: number;
  kick: number;
  speed: number;
  throw: number;
  defense: number;
}

export interface ActionFrameData {
  texture: string;
  graph_name?: string;
  duration_ticks?: number;
  duration_sec?: number;
  offset?: [number, number];
  new_attack?: boolean;
  horiz_flip?: boolean;
  hit_box?: number[];
  attack_box?: number[];
}

export interface ActionData {
  source_action?: string;
  replay?: boolean;
  frames: ActionFrameData[];
}

export interface RoleDefinition {
  id: string;
  source_role: string;
  name: string;
  player_type: string;
  stats: RoleStats;
  skills: string[];
  total_skill: number;
  action_data: string;
  portrait: string;
  default_action: string;
}

export interface LoadedRole extends RoleDefinition {
  actions: Record<string, ActionData>;
}

export interface StageDefinition {
  id: string;
  name: string;
  background: string;
  bgm: string;
  size: [number, number];
  land_origin: [number, number];
  land_size: [number, number];
  anim_frames: number;
  anim_pattern?: string;
  anim_interval?: number;
}

export interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WorldBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface BattleSession {
  mode: BattleMode;
  stageId: string;
  playerRoleId: string;
  player2RoleId?: string;
  partnerRoleId?: string;
  enemyRoleIds?: string[];
  cpuRoleIds?: string[];
  aiDifficulty: AiDifficulty;
  isDemo?: boolean;
  muteAudio?: boolean;
  loopDemo?: boolean;
  stageHazards?: boolean;
  onlineRole?: 'host' | 'guest';
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  leftJustPressed: boolean;
  rightJustPressed: boolean;
  attackA: boolean;
  attackB: boolean;
  jump: boolean;
  defense: boolean;
}

export interface FighterHudSnapshot {
  id: number;
  roleId: string;
  name: string;
  tag: string;
  hp: number;
  maxHp: number;
  hpRatio: number;
  teamId: number;
  controlMode: ControlMode;
  controlSlot: number; // 1 = P1, 2 = P2, 0 = CPU/Dummy
  defeated: boolean;
  state: string;
  accentColor: string;
  damageDealt: number;
  kos: number;
  maxCombo: number;
  currentCombo: number;
}

export interface DamageNumberEvent {
  id: number;
  targetId: number;
  amount: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  isCrit: boolean;
  isFinalBlow: boolean;
  isHazard?: boolean;
}

export interface BannerEvent {
  textKey: string;
  textOverride?: string;
  subText?: string;
  tone: 'gold' | 'crimson' | 'cyan' | 'emerald';
  duration: number;
}

export interface BattleStatsSummary {
  winnerName: string;
  winnerRoleId: string;
  winnerTag: string;
  isDraw: boolean;
  isPlayerWin: boolean;
  elapsedSec: number;
  stageId: string;
  mode: BattleMode;
  fighters: FighterHudSnapshot[];
}

export interface BattleHudSnapshot {
  phase: 'intro' | 'fighting' | 'ko' | 'finished';
  mode: BattleMode;
  stageId: string;
  elapsedSec: number;
  paused: boolean;
  isDemo: boolean;
  fighters: FighterHudSnapshot[];
  activeCombo: {
    fighterId: number;
    fighterName: string;
    count: number;
    accentColor: string;
    timerRatio: number;
  } | null;
  banner: BannerEvent | null;
  result: BattleStatsSummary | null;
  training?: TrainingTelemetry | null;
  netPingMs?: number | null;
  netRole?: 'host' | 'guest' | null;
}

export type BattleVfxEvent =
  | {
      type: 'hit';
      x: number;
      y: number;
      z: number;
      damage: number;
      effect: HitEffectType;
      attackName: string;
      facing: number;
      attackerColor: string;
      targetId: number;
      attackerId: number;
      isCrit: boolean;
      isDefended?: boolean;
      isFinalBlow?: boolean;
    }
  | {
      type: 'sfx';
      key: string;
      heavy?: boolean;
      pitchJitter?: number;
    }
  | {
      type: 'jump';
      x: number;
      y: number;
      z: number;
      facing: number;
      isSprint: boolean;
    }
  | {
      type: 'land';
      x: number;
      y: number;
      z: number;
      heavy: boolean;
    }
  | {
      type: 'step';
      x: number;
      y: number;
      facing: number;
      sprinting: boolean;
    }
  | {
      type: 'special';
      x: number;
      y: number;
      z: number;
      facing: number;
      color: string;
      attackName: string;
      fighterId: number;
    }
  | {
      type: 'afterimage';
      fighterId: number;
      color: string;
      duration: number;
    }
  | {
      type: 'slam';
      x: number;
      y: number;
      intensity: number;
      color: string;
    }
  | {
      type: 'electric_zap';
      x: number;
      y: number;
      z: number;
      side: -1 | 1;
      targetId: number;
      damage: number;
    }
  | {
      type: 'mine_arm';
      mineIndex: number;
      x: number;
      y: number;
      progress: number;
    }
  | {
      type: 'mine_explode';
      mineIndex: number;
      x: number;
      y: number;
    }
  | {
      type: 'ko';
      x: number;
      y: number;
      z: number;
      loserId: number;
      winnerColor: string;
    }
  | {
      type: 'grapple_burst';
      x: number;
      y: number;
      z: number;
      color: string;
      skillName: string;
    }
  | {
      type: 'shake';
      amount: number;
      dirX?: number;
      dirY?: number;
    }
  | {
      type: 'chromatic';
      amount: number;
    }
  | {
      type: 'flash';
      amount: number;
      color: string;
    };

export interface MoveLogEntry {
  id: number;
  label: string;
  damage: number;
  kind: 'input' | 'hit' | 'special' | 'ko';
  color: string;
}

export interface TrainingTelemetry {
  showHitboxes: boolean;
  showFrameData: boolean;
  dummyMode: DummyMode;
  comboHits: number;
  comboDamage: number;
  maxCombo: number;
  lastMove: string;
  p1State: string;
  p1Frame: string;
  fps: number;
  moveLog: MoveLogEntry[];
}

export interface RenderFighterView {
  id: number;
  accentColor: string;
  controlMode: ControlMode;
  controlSlot: number;
  teamId: number;
  groundX: number;
  groundY: number;
  zHeight: number;
  facing: number;
  squashX: number;
  squashY: number;
  tiltAngle: number;
  hitFlash: number;
  auraStrength: number;
  invulnerableTime: number;
  currentFrameData: ActionFrameData;
  isDefeated(): boolean;
}

export interface MineRuntimeState {
  x: number;
  y: number;
  radius: number;
  state: 'idle' | 'armed' | 'cooldown';
  timer: number;
  armDuration: number;
  cooldownDuration: number;
}
