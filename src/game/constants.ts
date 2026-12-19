export const GRAVITY = 1500.0;
export const JUMP_SPEED = 500.0;
export const WALK_X_SPEED = 90.0;
export const WALK_Y_SPEED = 45.0;
export const RUN_SPEED = 300.0;
export const FLOOR_FRICTION = 2200.0;
export const AIR_FRICTION = 180.0;
export const DOUBLE_TAP_WINDOW = 0.25;
export const READY_TIME = 1.0;
export const DOWNED_TIME = 0.9;
export const RIDE_HIT_DOWNED_TIME = 0.72;
export const LANDED_INPUT_TIME = 0.18;
export const HITSTUN_TIME = 0.28;
export const ATTACK_FALLBACK_X = 78.0;
export const ATTACK_FALLBACK_Y = 26.0;
export const ATTACK_FALLBACK_Z = 52.0;
export const HITBOX_EXPAND_X = 8.0;
export const HITBOX_EXPAND_Y = 6.0;
export const HITBOX_EXPAND_Z = 8.0;

export const XSPEED_SPINHIT = 600.0;
export const ZSPEED_SPINHIT = 200.0;
export const ZACC_SPINHIT = 550.0;
export const ZSPEED_JUMP_SPINKICK = 900.0;
export const ZACC_JUMP_SPINKICK_ASCEND = 3250.0;
export const ZACC_JUMP_SPINKICK_DESCEND = 4700.0;
export const XSPEED_SPINHIT_2 = 300.0;
export const ZSPEED_SPINHIT_2 = 550.0;
export const ZACC_SPINHIT_2 = 1000.0;
export const XSPEED_BOMBKICK = 800.0;
export const ZSPEED_BOMBKICK = 200.0;
export const ZACC_BOMBKICK = 800.0;
export const ZSPEED_HUG_JUMP = 400.0;
export const ZACC_HUG_JUMP = 1000.0;
export const XSPEED_SKILL_BOUNCE = 100.0;
export const ZSPEED_SKILL_BOUNCE = 100.0;
export const ZACC_SKILL_BOUNCE = 500.0;
export const XSPEED_X_HIT_FLY = 500.0;
export const ZSPEED_XB_HIT_FLY = 300.0;
export const ZSPEED_XF_HIT_FLY = 800.0;
export const XSPEED_X_HIT_FLY2 = 100.0;
export const ZSPEED_XF_HIT_FLY2 = 200.0;
export const ZACC_XF_HIT_FLY2 = 1000.0;
export const XSPEED_HIT_FLY = 200.0;
export const ZSPEED_HIT_FLY = 600.0;
export const XSPEED_S_HIT_FLY = 500.0;
export const ZSPEED_S_HIT_FLY = 200.0;
export const ZACC_S_HIT_FLY = 1000.0;
export const XSPEED_BE_PUSH = 100.0;
export const ZSPEED_BE_PUSH = 100.0;
export const ZSPEED_SPIN_DRILL = 1400.0;
export const ZACC_SPIN_DRILL = 2000.0;
export const XSPEED_SPIN_DRILL_BOUNCE = 150.0;
export const ZSPEED_SPIN_DRILL_BOUNCE = 550.0;
export const ZACC_SPIN_DRILL_BOUNCE = 1500.0;
export const XSPEED_THROWUP_FLY = 400.0;
export const XSPEED_THROWDOWN_FLY = 1000.0;
export const ZSPEED_THROWUP_FLY = 500.0;
export const ZSPEED_THROWDOWN_FLY = 1000.0;
export const ZACC_THROWUP_FLY = 2000.0;
export const ZACC_THROWDOWN_FLY = 2000.0;

export const BE_THROW_DOWNED_TIME = 2.0;
export const BE_LIFT_REST_TIME = 4.5;
export const SHORT_REST_TIME = 2.0;
export const LONG_REST_TIME = 3.0;
export const WEAK_RUN_TIME = 2.5;
export const ATTACK_CHAIN_REST_THRESHOLD = 4;

export const INPUT_BUFFER_WINDOW = 0.12;
export const COMBO_TIMEOUT = 2.4;

export const BASE_SKILLS: string[] = [
  'a_finalblow',
  'b_finalblow',
  'defense',
  'a_attack',
  'b_attack',
  'jump',
  'jump_a_attack',
  'jump_b_attack',
  'sprint_a_attack',
  'sprint_b_attack',
  'sprint_jump_a_attack',
  'sprint_jump_b_attack',
  'a_lift',
  'b_lift',
  'a_throw',
  'b_throw',
  'jump_elbow',
  'jump_tread',
  'ride',
  'ride_a_attack',
  'ride_b_attack',
  'catch',
  'push',
];

export const NORMAL_ATTACK_STATES = new Set(['ready', 'stance', 'walk', 'defense']);

export const AIR_ATTACK_STATES = new Set([
  'jump',
  'sjump',
  'fall',
  'ride_jump',
  'jsquat',
  'ssquat',
  'aj_attack',
  'bj_attack',
  'maj_attack',
  'mbj_attack',
  'asj_attack',
  'bsj_attack',
  'jump_elbow',
  'jump_stomp',
  'spinhit',
  'kick',
  'big_elbow',
  'guillotine',
  'bombkick',
  'lift_jump',
  'lift_fall',
]);

export const DEFENSE_STATES = new Set([
  'defense',
  'solid_defense',
  'be_lift_defense',
  'be_lift_solid_defense',
]);

export const STATE_ACTION_MAP: Record<string, string> = {
  start: 'start',
  lying_dying: 'lying_dying',
  tummy_dying: 'tummy_dying',
  ready: 'ready',
  be_lift_stance: 'stance',
  stance: 'stance',
  walk: 'walk',
  leftrun: 'run',
  rightrun: 'run',
  defense: 'defense',
  be_lift_defense: 'defense',
  solid_defense: 'solid_defense',
  be_lift_solid_defense: 'solid_defense',
  a_attack: 'a_attack',
  be_lift_a_attack: 'a_attack',
  b_attack: 'b_attack',
  be_lift_b_attack: 'b_attack',
  mach_a_attack: 'mach_a_attack',
  be_lift_mach_a_attack: 'mach_a_attack',
  mach_b_attack: 'mach_b_attack',
  be_lift_mach_b_attack: 'mach_b_attack',
  as_attack: 'as_attack',
  bs_attack: 'bs_attack',
  asj_attack: 'asj_attack',
  bsj_attack: 'bsj_attack',
  aj_attack: 'aj_attack',
  bj_attack: 'bj_attack',
  maj_attack: 'jump_mach_a_attack',
  mbj_attack: 'jump_mach_b_attack',
  final_blow: 'final_blow',
  squat: 'squat',
  be_lift_squat: 'squat',
  lift_squat: 'squat',
  jump_done: 'squat',
  jump: 'jump',
  sjump: 'jump',
  fall: 'fall',
  ride_jump: 'fall',
  jsquat: 'squat',
  ssquat: 'squat',
  hit: 'hit',
  hit_fly: 'hit_fly',
  hit_fly_fall: 'hit_fly_fall',
  lying: 'lying',
  be_lift_lying: 'lying',
  lying_hit: 'lying_hit',
  be_lift_lying_hit: 'lying_hit',
  tummy_hit_fly: 'tummy_hit_fly',
  tummy: 'tummy',
  be_lift_tummy: 'tummy',
  tummy_hit: 'tummy_hit',
  be_lift_tummy_hit: 'tummy_hit',
  rest: 'rest',
  roll_down: 'roll_down',
  roll_up: 'roll_up',
  f_roll: 'f_roll',
  b_roll: 'b_roll',
  kick: 'kick',
  spinhit: 'spinhit',
  bombkick: 'bombkick',
  mach_stomp: 'mach_stomp',
  jump_elbow: 'jump_elbow',
  jump_stomp: 'jump_stomp',
  big_elbow: 'jump_elbow',
  guillotine: 'guillotine',
  weak_run: 'weak_run',
  weak_run_attack: 'weak_run',
  catch: 'catch',
  be_catch: 'be_catch',
  back_be_catch: 'back_be_catch',
  catch_skill_fa: 'catch_skill_fa',
  catch_skill_ba: 'catch_skill_ba',
  catch_skill_bb: 'catch_skill_bb',
  catch_skill_fb: 'catch_skill_fb',
  be_push: 'be_push',
  half_lying: 'half_lying',
  half_stance: 'half_stance',
  throw: 'throw',
  lift_stance: 'lift_stance',
  lift_walk: 'lift_walk',
  lift_run: 'lift_run',
  lift_jump: 'lift_jump',
  lift_fall: 'lift_fall',
  ride: 'ride',
  ride_attack: 'ride_attack',
};

export const ACTION_ALIASES: Record<string, string> = {
  leftrun: 'run',
  rightrun: 'run',
  ssquat: 'squat',
  jsquat: 'squat',
  lift_squat: 'squat',
  jump_done: 'squat',
  sjump: 'jump',
  ride_jump: 'fall',
  be_lift_stance: 'stance',
  be_lift_squat: 'squat',
  be_lift_lying: 'lying',
  be_lift_lying_hit: 'lying_hit',
  be_lift_tummy: 'tummy',
  be_lift_tummy_hit: 'tummy_hit',
  be_lift_defense: 'defense',
  be_lift_solid_defense: 'solid_defense',
  be_lift_a_attack: 'a_attack',
  be_lift_b_attack: 'b_attack',
  be_lift_mach_a_attack: 'mach_a_attack',
  be_lift_mach_b_attack: 'mach_b_attack',
  catch_skill_ba: 'catch_skill_fa',
};

export const FIGHTER_ACCENT_COLORS: Record<string, string> = {
  kunio: '#FF6B3D',
  riki: '#4CC9FF',
  mike: '#FFD152',
  ben: '#59E28C',
  toraji: '#FF4B6E',
};

export const FIGHTER_SIGNATURE_SKILLS: Record<string, string[]> = {
  kunio: ['hug_front_put', 'hug_back_put'],
  riki: ['elbow', 'kneehit'],
  mike: ['hug_jump', 'lift_jump'],
  ben: ['judo', 'back_judo'],
  toraji: ['spin_drill'],
};

export const ROLE_ORDER = ['kunio', 'riki', 'mike', 'ben', 'toraji'];
