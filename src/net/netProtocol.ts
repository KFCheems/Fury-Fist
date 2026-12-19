import type { BannerEvent, BattleStatsSummary, BattleVfxEvent, FighterHudSnapshot, InputSnapshot, MineRuntimeState } from '../types';

export interface NetFighterFrame {
  id: number;
  roleId: string;
  accentColor: string;
  teamId: number;
  controlSlot: number;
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
  hp: number;
  maxHp: number;
  defeated: boolean;
  state: string;
  texture: string;
  horizFlip: boolean;
  offsetX: number;
  offsetY: number;
  hitBox?: number[];
  attackBox?: number[];
}

export interface NetStatePacket {
  type: 'state';
  phase: 'intro' | 'fighting' | 'ko' | 'finished';
  elapsedSec: number;
  fighters: NetFighterFrame[];
  hudFighters: FighterHudSnapshot[];
  mines: MineRuntimeState[];
  activeCombo: {
    fighterId: number;
    fighterName: string;
    count: number;
    accentColor: string;
    timerRatio: number;
  } | null;
  banner: BannerEvent | null;
  result: BattleStatsSummary | null;
}

export interface NetLobbyState {
  code: string;
  hasGuest: boolean;
  hostRole: string;
  guestRole: string;
  stageId: string;
  hazards: boolean;
}

export type ServerMessage =
  | { type: 'pong'; ts: number }
  | { type: 'room_created'; code: string; role: 'host' }
  | { type: 'room_joined'; code: string; role: 'guest' }
  | ({ type: 'lobby_state' } & NetLobbyState)
  | { type: 'peer_left'; reason: string }
  | { type: 'error'; code: string; message: string }
  | { type: 'match_start'; code: string; hostRole: string; guestRole: string; stageId: string; hazards: boolean }
  | { type: 'rematch' }
  | { type: 'input'; seq: number; input: InputSnapshot }
  | NetStatePacket
  | { type: 'vfx'; event: BattleVfxEvent };

export function defaultWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}
