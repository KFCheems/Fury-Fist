import {
  AIR_ATTACK_STATES,
  AIR_FRICTION,
  ATTACK_CHAIN_REST_THRESHOLD,
  ATTACK_FALLBACK_X,
  ATTACK_FALLBACK_Y,
  ATTACK_FALLBACK_Z,
  BASE_SKILLS,
  BE_LIFT_REST_TIME,
  BE_THROW_DOWNED_TIME,
  DEFENSE_STATES,
  DOUBLE_TAP_WINDOW,
  FIGHTER_ACCENT_COLORS,
  FLOOR_FRICTION,
  GRAVITY,
  HITBOX_EXPAND_X,
  HITBOX_EXPAND_Y,
  HITBOX_EXPAND_Z,
  HITSTUN_TIME,
  INPUT_BUFFER_WINDOW,
  JUMP_SPEED,
  LANDED_INPUT_TIME,
  LONG_REST_TIME,
  NORMAL_ATTACK_STATES,
  READY_TIME,
  RIDE_HIT_DOWNED_TIME,
  RUN_SPEED,
  SHORT_REST_TIME,
  STATE_ACTION_MAP,
  WALK_X_SPEED,
  WALK_Y_SPEED,
  WEAK_RUN_TIME,
  XSPEED_BE_PUSH,
  XSPEED_BOMBKICK,
  XSPEED_HIT_FLY,
  XSPEED_S_HIT_FLY,
  XSPEED_SKILL_BOUNCE,
  XSPEED_SPIN_DRILL_BOUNCE,
  XSPEED_SPINHIT,
  XSPEED_SPINHIT_2,
  XSPEED_THROWDOWN_FLY,
  XSPEED_THROWUP_FLY,
  XSPEED_X_HIT_FLY,
  XSPEED_X_HIT_FLY2,
  ZACC_BOMBKICK,
  ZACC_HUG_JUMP,
  ZACC_JUMP_SPINKICK_ASCEND,
  ZACC_JUMP_SPINKICK_DESCEND,
  ZACC_SKILL_BOUNCE,
  ZACC_SPIN_DRILL,
  ZACC_SPIN_DRILL_BOUNCE,
  ZACC_SPINHIT,
  ZACC_XF_HIT_FLY2,
  ZSPEED_BE_PUSH,
  ZSPEED_BOMBKICK,
  ZSPEED_HIT_FLY,
  ZSPEED_HUG_JUMP,
  ZSPEED_JUMP_SPINKICK,
  ZSPEED_S_HIT_FLY,
  ZSPEED_SKILL_BOUNCE,
  ZSPEED_SPIN_DRILL,
  ZSPEED_SPIN_DRILL_BOUNCE,
  ZSPEED_SPINHIT,
  ZSPEED_SPINHIT_2,
  ZSPEED_THROWUP_FLY,
  ZSPEED_XB_HIT_FLY,
  ZSPEED_XF_HIT_FLY,
  ZSPEED_XF_HIT_FLY2,
} from './constants';
import type {
  ActionData,
  ActionFrameData,
  AiDifficulty,
  BattleVfxEvent,
  ControlMode,
  DummyMode,
  HitEffectType,
  InputSnapshot,
  LoadedRole,
  StageRect,
  WorldBox,
} from '../types';

function moveToward(cur: number, target: number, maxDelta: number): number {
  if (Math.abs(target - cur) <= maxDelta) return target;
  return cur + Math.sign(target - cur) * maxDelta;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

const DEFAULT_HIT_BOX = [0, 0, 0, 32, 12, 56];

const SPECIAL_AURA_STATES = new Set([
  'spinhit',
  'bombkick',
  'mach_a_attack',
  'mach_b_attack',
  'final_blow',
  'big_elbow',
  'guillotine',
  'kick',
  'catch_skill_fa',
  'catch_skill_ba',
  'as_attack',
  'bs_attack',
  'asj_attack',
  'bsj_attack',
  'mach_stomp',
]);

export type EventEmitter = (ev: BattleVfxEvent) => void;

export class Fighter {
  readonly id: number;
  readonly role: LoadedRole;
  readonly actions: Record<string, ActionData>;
  readonly accentColor: string;
  controlMode: ControlMode;
  controlSlot: number; // 1, 2, or 0
  aiDifficulty: AiDifficulty = 'normal';
  dummyBehavior: DummyMode = 'stand';
  teamId = -1;
  opponents: Fighter[] = [];
  battleRect: StageRect;

  groundX = 0;
  groundY = 0;
  zHeight = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  facing = 1;

  currentState = 'stance';
  currentAction = 'stance';
  currentFrames: ActionFrameData[] = [];
  currentFrameIndex = 0;
  currentFrameElapsed = 0;
  currentFrameData: ActionFrameData = { texture: '' };
  currentAttackName = '';
  private attackSfxHitCount = 0;
  private pendingStateOnDescend = '';

  linkedFighter: Fighter | null = null;
  skillTarget: Fighter | null = null;
  linkMode = '';
  catchHoldTimer = 0;
  private roleSkillEventFrame = -1;
  private roleSkillTimer = 0;
  airborneScript = '';
  airborneScriptSource: Fighter | null = null;
  pendingThrowAttacker: Fighter | null = null;

  lockAction = false;
  lockMotion = false;
  hitstun = 0;
  invulnerableTime = 0;
  readyTimer = 0;
  downedTimer = 0;
  restTimer = 0;
  beThrowStandTimer = 0;
  beLiftStandTimer = 0;
  specialStateTimer = 0;
  landedRecent = 0;
  sprintAttackDecel = 0;
  sprintRecoveryTimer = 0;
  attackChainCount = 0;
  attackChainTimeout = 0;
  machStompLoopsLeft = 0;
  stateScriptTimer = 0;
  pendingLandingState = '';
  returnToBeLiftStanceAfterAttack = false;
  bufferUnlockAfterMotion = false;

  hp: number;
  maxHp: number;
  lastDamageAttackName = '';

  // Visual / juice state read by Three.js renderer
  hitFlash = 0;
  squashX = 1;
  squashY = 1;
  tiltAngle = 0;
  auraStrength = 0;
  private afterimageTimer = 0;
  private stepDustTimer = 0;

  // Match stats
  damageDealt = 0;
  kos = 0;
  maxCombo = 0;
  currentCombo = 0;
  comboTimer = 0;

  private hitTargets = new Set<string>();
  private enabledSkills = new Set<string>();
  private emitEvent: EventEmitter;

  // Input state + buffers for buttery feel
  private ctrlRun = false;
  private ctrlLeft = false;
  private ctrlRight = false;
  private ctrlUp = false;
  private ctrlDown = false;
  private ctrlA = false;
  private ctrlB = false;
  private ctrlJump = false;
  private ctrlDef = false;
  private bufATimer = 0;
  private bufBTimer = 0;
  private bufJumpTimer = 0;

  private lastLeftTap = -10;
  private lastRightTap = -10;
  elapsedTime = 0;

  private aiTimer = 0;
  private aiDecisionDelay = 0;
  private hazardCooldown = 0;

  constructor(
    id: number,
    role: LoadedRole,
    stageRect: StageRect,
    controlMode: ControlMode,
    controlSlot: number,
    teamId: number,
    aiDifficulty: AiDifficulty,
    emitEvent: EventEmitter
  ) {
    this.id = id;
    this.role = role;
    this.actions = role.actions;
    this.accentColor = FIGHTER_ACCENT_COLORS[role.id] ?? '#ff9d4d';
    this.battleRect = { ...stageRect };
    this.controlMode = controlMode;
    this.controlSlot = controlSlot;
    this.teamId = teamId;
    this.aiDifficulty = aiDifficulty;
    this.emitEvent = emitEvent;

    this.maxHp = controlMode === 'dummy' ? 99999 : role.stats.max_hp || 1800;
    this.hp = this.maxHp;

    this.initSkills();
    this.setState(role.default_action || 'stance', true);
  }

  private initSkills(): void {
    this.enabledSkills.clear();
    for (const s of BASE_SKILLS) this.enabledSkills.add(s);
    for (const s of this.role.skills) {
      this.enabledSkills.add(s);
      if (s === 'mach_a_attack') this.enabledSkills.add('jump_mach_a_attack');
      else if (s === 'mach_b_attack') this.enabledSkills.add('jump_mach_b_attack');
    }
    switch (this.role.player_type) {
      case 'fighter':
        this.enabledSkills.add('hug_front_put');
        this.enabledSkills.add('hug_back_put');
        break;
      case 'martial_artist':
        this.enabledSkills.add('elbow');
        this.enabledSkills.add('kneehit');
        break;
      case 'kung_fu':
        this.enabledSkills.add('hug_jump');
        this.enabledSkills.add('lift_jump');
        break;
      case 'judo_master':
        this.enabledSkills.add('judo');
        this.enabledSkills.add('back_judo');
        break;
      case 'tiger':
        this.enabledSkills.add('spin_drill');
        break;
    }
  }

  setSpawn(x: number, y: number, facing: number): void {
    this.groundX = x;
    this.groundY = y;
    this.facing = facing;
    this.zHeight = 0;
  }

  isDefeated(): boolean {
    return this.hp <= 0;
  }

  getHpRatio(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  canReceiveHazard(): boolean {
    return !this.isDefeated() && this.hazardCooldown <= 0;
  }

  applyHazardShock(side: -1 | 1, damage: number): void {
    if (!this.canReceiveHazard()) return;
    this.hazardCooldown = 0.95;
    if (this.controlMode === 'dummy') {
      this.hitFlash = 1;
      return;
    }
    this.invulnerableTime = 0.45;
    this.hitFlash = 1.0;
    this.squashX = 1.32;
    this.squashY = 0.72;
    this.breakLinks();
    this.clearAirborneSkillState();
    this.lockAction = true;
    this.lockMotion = true;
    this.pendingLandingState = '';
    this.attackChainCount = 0;
    this.vx = -side * 340;
    this.vy = 0;
    this.vz = 420;
    this.zHeight = Math.max(this.zHeight, 4);
    this.setState('hit_fly', true);
    this.hp = Math.max(this.hp - damage, 0);
    this.emitEvent({
      type: 'electric_zap',
      x: this.groundX,
      y: this.groundY,
      z: this.zHeight + 28,
      side,
      targetId: this.id,
      damage,
    });
    if (this.hp <= 0) {
      this.handleDefeat(null);
    }
  }

  applyHazardBlast(originX: number, originY: number, damage: number): void {
    if (this.isDefeated()) return;
    if (this.controlMode === 'dummy') {
      this.hitFlash = 1;
      return;
    }
    this.hazardCooldown = 0.4;
    this.invulnerableTime = 0.35;
    this.hitFlash = 1.0;
    this.squashX = 1.35;
    this.squashY = 0.68;
    this.breakLinks();
    this.clearAirborneSkillState();
    this.lockAction = true;
    this.lockMotion = true;
    this.pendingLandingState = '';
    this.attackChainCount = 0;
    const dx = this.groundX - originX;
    const pushDir = Math.abs(dx) < 6 ? (this.facing >= 0 ? -1 : 1) : Math.sign(dx);
    const dy = this.groundY - originY;
    this.vx = pushDir * 440;
    this.vy = clamp(dy * 2.2, -90, 90);
    this.vz = 680;
    this.zHeight = Math.max(this.zHeight, 6);
    this.facing = -pushDir;
    this.setState('hit_fly', true);
    this.hp = Math.max(this.hp - damage, 0);
    this.emitEvent({
      type: 'hit',
      x: this.groundX,
      y: this.groundY,
      z: this.zHeight + 24,
      damage,
      effect: 'long_fly',
      attackName: 'mine_blast',
      facing: pushDir,
      attackerColor: '#ff7033',
      targetId: this.id,
      attackerId: -1,
      isCrit: true,
    });
    if (this.hp <= 0) {
      this.handleDefeat(null);
    }
  }

  registerComboHit(): void {
    this.currentCombo += 1;
    this.comboTimer = 2.4;
    if (this.currentCombo > this.maxCombo) {
      this.maxCombo = this.currentCombo;
    }
  }

  isSpecialVisualState(): boolean {
    return SPECIAL_AURA_STATES.has(this.currentState) || SPECIAL_AURA_STATES.has(this.currentAttackName);
  }

  tickVisualOnly(dt: number): void {
    this.hitFlash = Math.max(this.hitFlash - dt * 6.5, 0);
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 16);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 16);
    this.tiltAngle += (0 - this.tiltAngle) * Math.min(1, dt * 12);
    const targetAura = this.isSpecialVisualState() && !this.isDefeated() ? 1 : 0;
    this.auraStrength += (targetAura - this.auraStrength) * Math.min(1, dt * 10);
  }

  step(dt: number, input: InputSnapshot | null): void {
    if (Object.keys(this.actions).length === 0) return;

    this.elapsedTime += dt;
    this.hitstun = Math.max(this.hitstun - dt, 0);
    this.invulnerableTime = Math.max(this.invulnerableTime - dt, 0);
    this.readyTimer = Math.max(this.readyTimer - dt, 0);
    this.downedTimer = Math.max(this.downedTimer - dt, 0);
    this.restTimer = Math.max(this.restTimer - dt, 0);
    this.beThrowStandTimer = Math.max(this.beThrowStandTimer - dt, 0);
    this.beLiftStandTimer = Math.max(this.beLiftStandTimer - dt, 0);
    this.specialStateTimer = Math.max(this.specialStateTimer - dt, 0);
    this.landedRecent = Math.max(this.landedRecent - dt, 0);
    this.sprintRecoveryTimer = Math.max(this.sprintRecoveryTimer - dt, 0);
    this.aiTimer = Math.max(this.aiTimer - dt, 0);
    this.aiDecisionDelay = Math.max(this.aiDecisionDelay - dt, 0);
    this.catchHoldTimer = Math.max(this.catchHoldTimer - dt, 0);
    this.roleSkillTimer = Math.max(this.roleSkillTimer - dt, 0);
    this.attackChainTimeout = Math.max(this.attackChainTimeout - dt, 0);
    this.stateScriptTimer = Math.max(this.stateScriptTimer - dt, 0);
    this.hazardCooldown = Math.max(this.hazardCooldown - dt, 0);
    this.bufATimer = Math.max(this.bufATimer - dt, 0);
    this.bufBTimer = Math.max(this.bufBTimer - dt, 0);
    this.bufJumpTimer = Math.max(this.bufJumpTimer - dt, 0);
    this.comboTimer = Math.max(this.comboTimer - dt, 0);
    if (this.comboTimer <= 0) this.currentCombo = 0;

    if (this.attackChainTimeout <= 0 && this.attackChainCount > 0) {
      this.attackChainCount = 0;
    }

    // Spring-back visual juice
    this.tickVisualOnly(dt);

    // Emit slick afterimages during sprints, special attacks, and throws
    const emitTrail =
      this.isSpecialVisualState() ||
      this.currentState === 'leftrun' ||
      this.currentState === 'rightrun' ||
      this.currentState === 'hit_fly' ||
      this.airborneScript === 'throw_down_slam';
    if (emitTrail && !this.isDefeated()) {
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = this.isSpecialVisualState() ? 0.042 : 0.075;
        this.emitEvent({
          type: 'afterimage',
          fighterId: this.id,
          color: this.accentColor,
          duration: this.isSpecialVisualState() ? 0.24 : 0.16,
        });
      }
    }

    // Footstep dust
    if (
      this.zHeight <= 0 &&
      (this.currentState === 'leftrun' || this.currentState === 'rightrun' || this.currentState === 'walk')
    ) {
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        const sprinting = this.currentState === 'leftrun' || this.currentState === 'rightrun';
        this.stepDustTimer = sprinting ? 0.11 : 0.28;
        this.emitEvent({
          type: 'step',
          x: this.groundX,
          y: this.groundY,
          facing: this.facing,
          sprinting,
        });
      }
    }

    // Training dummy slowly heals back up if not hit recently
    if (this.controlMode === 'dummy' && this.hp < this.maxHp && this.hitstun <= 0 && this.zHeight <= 0) {
      if (this.currentState === 'ready' || this.currentState === 'stance') {
        this.hp = Math.min(this.maxHp, this.hp + Math.round(dt * 450));
      }
    }

    this.updateBeThrowRecovery();
    this.updateBeLiftRecovery();

    if (this.isDefeated()) {
      this.updateAnimation(dt);
      this.simulateVertical(dt);
      return;
    }

    if (this.linkMode.startsWith('target_') && this.linkMode !== 'target_lift') {
      if (this.linkMode === 'target_ride' && this.downedTimer <= 0 && this.stateScriptTimer <= 0) {
        this.startStand();
        this.updateAnimation(dt);
        return;
      }
      this.updateAnimation(dt);
      return;
    }

    if (this.controlMode === 'cpu') {
      this.updateAi();
    } else if (this.controlMode === 'dummy') {
      this.ctrlLeft = false;
      this.ctrlRight = false;
      this.ctrlUp = false;
      this.ctrlDown = false;
      this.ctrlA = false;
      this.ctrlB = false;
      this.ctrlJump = false;
      this.ctrlDef = false;
      this.ctrlRun = false;
      if (this.dummyBehavior === 'guard') {
        this.ctrlDef = true;
      } else if (this.dummyBehavior === 'attack') {
        this.updateAi();
      }
    } else if (input) {
      this.syncKeyControl(input);
    }

    this.updateFacing();
    this.syncData();
    this.updateMotion(dt);
    this.updateSprintAttackState();
    this.updateSpecialState();
    this.simulateVertical(dt);
    this.updateJumpTouch();
    this.updateCommonLiftJumpState();
    this.updateLinkedState();
    this.updateAnimation(dt);
    this.updateRoleSkillState();
    this.updateThrowBodyHits();
    this.updateWeakRunAttackHits();
    if (this.frameHasAttackBox()) {
      this.tryAttack();
    }

    if (this.downedTimer <= 0 && this.beThrowStandTimer <= 0 && this.currentState === 'lying' && !this.isDefeated()) {
      this.startStand();
    }
    if (this.restTimer <= 0 && this.currentState === 'rest' && !this.isDefeated()) {
      this.attackChainCount = 0;
      this.attackChainTimeout = 0;
      this.setReady();
    }
    if (this.catchHoldTimer <= 0 && this.currentState === 'catch' && this.linkedFighter) {
      this.finishCatchTimeout();
    }
  }

  private syncKeyControl(input: InputSnapshot): void {
    this.ctrlLeft = input.left;
    this.ctrlRight = input.right;
    this.ctrlUp = input.up;
    this.ctrlDown = input.down;
    this.ctrlDef = input.defense;

    const now = this.elapsedTime;
    if (input.leftJustPressed) {
      if (this.sprintRecoveryTimer <= 0 && now - this.lastLeftTap <= DOUBLE_TAP_WINDOW) {
        this.ctrlRun = true;
      }
      this.lastLeftTap = now;
    }
    if (input.rightJustPressed) {
      if (this.sprintRecoveryTimer <= 0 && now - this.lastRightTap <= DOUBLE_TAP_WINDOW) {
        this.ctrlRun = true;
      }
      this.lastRightTap = now;
    }

    if (input.attackA) this.bufATimer = INPUT_BUFFER_WINDOW;
    if (input.attackB) this.bufBTimer = INPUT_BUFFER_WINDOW;
    if (input.jump) this.bufJumpTimer = INPUT_BUFFER_WINDOW;

    this.ctrlA = input.attackA || this.bufATimer > 0;
    this.ctrlB = input.attackB || this.bufBTimer > 0;
    this.ctrlJump = input.jump || this.bufJumpTimer > 0;

    if (
      !this.ctrlLeft &&
      !this.ctrlRight &&
      !['leftrun', 'rightrun', 'sjump', 'ssquat', 'as_attack', 'bs_attack'].includes(this.currentState)
    ) {
      this.ctrlRun = false;
    } else if (this.sprintRecoveryTimer > 0) {
      this.ctrlRun = false;
    }
  }

  private updateAi(): void {
    this.ctrlLeft = false;
    this.ctrlRight = false;
    this.ctrlUp = false;
    this.ctrlDown = false;
    this.ctrlA = false;
    this.ctrlB = false;
    this.ctrlJump = false;
    this.ctrlDef = false;

    const aggr = this.aiDifficulty === 'easy' ? 0.78 : this.aiDifficulty === 'hard' ? 1.24 : 1.0;
    const punish = this.aiDifficulty === 'easy' ? 0.74 : this.aiDifficulty === 'hard' ? 1.28 : 1.0;
    const def = this.aiDifficulty === 'easy' ? 0.88 : this.aiDifficulty === 'hard' ? 1.15 : 1.0;

    const target = this.getPrimaryTarget();
    if (!target || this.isDefeated()) {
      this.ctrlRun = false;
      return;
    }

    const dx = target.groundX - this.groundX;
    const dy = target.groundY - this.groundY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const laneThreshold = 24 - 3 * (def - 1);
    const onSameLane = absDy <= laneThreshold;
    const attackClose = absDx <= 128 * aggr && absDy <= 30;
    const walkClose = absDx <= 156 * aggr && absDy <= 26;
    const sprintClose = absDx <= 215 * aggr && absDy <= 30;
    const targetVulnerable = ['rest', 'lying', 'lying_hit', 'half_lying', 'tummy', 'tummy_hit'].includes(
      target.currentState
    );
    const targetIsResting = target.currentState === 'rest';
    const shouldSpaceOut = onSameLane && absDx < 52 / aggr && !targetVulnerable;

    if (this.currentState === 'catch' && this.linkedFighter) {
      if (this.aiDecisionDelay <= 0) {
        if (
          this.hasSkill('hug_front_put') ||
          this.hasSkill('elbow') ||
          this.hasSkill('hug_jump') ||
          this.hasSkill('judo') ||
          this.hasSkill('spin_drill') ||
          this.hasSkill('hug_back_put') ||
          this.hasSkill('kneehit') ||
          this.hasSkill('lift_jump') ||
          this.hasSkill('back_judo')
        ) {
          this.ctrlA = true;
        } else {
          this.ctrlB = true;
        }
        this.aiDecisionDelay = 0.08;
      }
      return;
    }

    if (this.isInLiftState() && this.linkedFighter && this.aiTimer <= 0) {
      if (Math.random() > 0.5) this.ctrlA = true;
      else this.ctrlB = true;
      return;
    }

    if (this.currentState === 'ride' && this.linkedFighter && this.aiTimer <= 0) {
      if (Math.random() > 0.35) this.ctrlA = true;
      else this.ctrlB = true;
      return;
    }

    if (targetVulnerable) {
      if (absDx > 116 / punish || absDy > 16) {
        this.ctrlRun = absDx > 94 / punish;
        this.setAiHorizontal(dx);
        this.setAiVertical(dy);
        return;
      }
      this.setAiHorizontal(dx);
      if (this.aiTimer <= 0) {
        if (targetIsResting && this.getGroundTarget()) {
          if (this.hasSkill('jump_tread')) this.ctrlB = true;
          else this.ctrlA = true;
        } else if (['lying', 'lying_hit', 'tummy', 'tummy_hit', 'half_lying'].includes(target.currentState)) {
          if (this.getGroundTarget() && this.hasSkill('mach_stomp')) this.ctrlA = true;
          else if (this.getGroundTarget() && this.hasSkill('jump_tread')) this.ctrlB = true;
          else if (this.getGroundTarget() && this.hasSkill('jump_elbow')) this.ctrlA = true;
          else if (this.getLiftTarget()) this.ctrlA = true;
          else if (this.getRideTarget()) this.ctrlUp = true;
          else this.ctrlA = true;
        }
        this.aiTimer = randRange(0.08, 0.18) / punish;
      }
      return;
    }

    if (this.currentState === 'sjump' || this.currentState === 'ssquat') {
      this.setAiHorizontal(dx);
      if (onSameLane && absDx <= 176) {
        if (this.hasSkill('jump_spinkick') && attackClose && Math.random() > 0.56) {
          this.ctrlDown = true;
        } else if (this.hasSkill('sprint_jump_b_attack')) {
          this.ctrlB = true;
        } else if (this.hasSkill('sprint_jump_a_attack')) {
          this.ctrlA = true;
        } else if (this.hasSkill('jump_mach_a_attack') && Math.random() > 0.35) {
          this.ctrlA = true;
        } else if (this.hasSkill('jump_mach_b_attack') && Math.random() > 0.35) {
          this.ctrlB = true;
        } else if (Math.random() > 0.45) {
          this.ctrlA = true;
        } else {
          this.ctrlB = true;
        }
      }
      return;
    }

    if (this.currentState === 'jump_done' && attackClose) {
      if (this.hasSkill('spinhit') && Math.random() > 0.25) this.ctrlA = true;
      else if (this.hasSkill('bombkick')) this.ctrlB = true;
      this.setAiHorizontal(dx);
      return;
    }

    if (this.vz < -10 && attackClose) {
      if (this.hasSkill('big_elbow') && Math.random() > 0.4) {
        this.ctrlA = true;
        return;
      }
      if (this.hasSkill('guillotine') && Math.random() > 0.4) {
        this.ctrlB = true;
        return;
      }
    }

    if (
      ['a_attack', 'b_attack', 'mach_a_attack', 'mach_b_attack', 'as_attack', 'bs_attack', 'jump_elbow', 'jump_stomp'].includes(
        target.currentState
      ) &&
      attackClose &&
      Math.random() > 0.66 - 0.14 * def
    ) {
      this.ctrlDef = true;
      return;
    }

    if (shouldSpaceOut && this.aiTimer <= 0) {
      this.ctrlRun = true;
      this.setAiHorizontal(-dx || -this.facing);
      return;
    }

    if (attackClose && this.aiTimer <= 0) {
      if (this.hasSkill('mach_a_attack') && Math.random() > 0.5) this.ctrlA = true;
      else if (this.hasSkill('mach_b_attack') && Math.random() > 0.5) this.ctrlB = true;
      else if (Math.random() > 0.44) this.ctrlA = true;
      else this.ctrlB = true;
      this.setAiHorizontal(dx);
      this.aiTimer = randRange(0.18, 0.34) / aggr;
      return;
    }

    if (sprintClose && onSameLane && this.aiTimer <= 0 && absDx > 86 / aggr) {
      this.ctrlRun = true;
      this.setAiHorizontal(dx);
      if (this.hasSkill('sprint_jump_b_attack') && Math.random() > 0.56 - 0.1 * aggr) {
        this.ctrlJump = true;
        this.aiTimer = 0.12 / aggr;
      } else if (Math.random() > 0.5 - 0.08 * aggr) {
        this.ctrlB = true;
        this.aiTimer = 0.12 / aggr;
      } else {
        this.ctrlA = true;
        this.aiTimer = 0.12 / aggr;
      }
      return;
    }

    if (walkClose) {
      this.ctrlRun = false;
      this.setAiHorizontal(dx);
      this.setAiVertical(dy);
      if (onSameLane && absDx > 84 / aggr && absDx < 148 * aggr && Math.random() > 0.88 - 0.08 * aggr) {
        this.ctrlJump = true;
      }
      return;
    }

    this.ctrlRun = absDx > 148 / aggr;
    this.setAiHorizontal(dx);
    this.setAiVertical(dy);

    if (this.hasSkill('bombkick') && this.landedRecent > 0 && Math.random() > 0.62) {
      this.ctrlB = true;
    } else if (this.hasSkill('spinhit') && this.landedRecent > 0 && Math.random() > 0.62) {
      this.ctrlA = true;
    } else if (absDx > 96 && absDx < 164 && onSameLane && Math.random() > 0.8) {
      this.ctrlJump = true;
    }
  }

  private setAiHorizontal(dx: number): void {
    this.ctrlLeft = dx < -8;
    this.ctrlRight = dx > 8;
  }

  private setAiVertical(dy: number): void {
    this.ctrlUp = dy < -14;
    this.ctrlDown = dy > 14;
  }

  private updateFacing(): void {
    const target = this.getPrimaryTarget();
    if (this.controlMode === 'cpu' && target && !this.lockAction) {
      const dx = target.groundX - this.groundX;
      if (Math.abs(dx) > 8) {
        this.facing = dx >= 0 ? 1 : -1;
      } else if (Math.abs(target.groundY - this.groundY) <= 18) {
        this.facing = target.facing !== 0 ? -target.facing : this.facing;
      }
      return;
    }
    if (this.ctrlLeft && !this.lockAction) this.facing = -1;
    else if (this.ctrlRight && !this.lockAction) this.facing = 1;
  }

  private syncData(): void {
    let stopX = false;
    let stopY = false;

    if (this.ctrlLeft) {
      this.setLeftMotion();
    } else if (this.ctrlRight) {
      this.setRightMotion();
    } else {
      stopX = true;
      if (this.currentState === 'leftrun' || this.currentState === 'rightrun') this.stopRun();
      else this.stopXWalk();
    }

    if (this.ctrlUp) {
      this.setUpMotion();
    } else if (this.ctrlDown) {
      this.setDownMotion();
    } else {
      stopY = true;
      if (['leftrun', 'rightrun', 'walk', 'ready', 'stance', 'defense', 'solid_defense'].includes(this.currentState)) {
        this.vy = 0;
      }
    }

    if (stopX && stopY && this.currentState === 'walk') {
      this.setReady();
    }

    if (!this.hasAnyControl() && !DEFENSE_STATES.has(this.currentState)) {
      this.resetTransientControls();
      return;
    }

    const skillName = this.findRunnableSkill();
    if (skillName) {
      this.runSkill(skillName);
      this.resetAttackControls();
      return;
    }

    this.resetAttackControls();
    if (DEFENSE_STATES.has(this.currentState) && !this.lockAction && !this.ctrlDef) {
      this.lockMotion = false;
      this.setReady();
    }
  }

  private setLeftMotion(): void {
    if (this.lockMotion) {
      if (
        ['jump', 'sjump', 'fall', 'ride_jump', 'squat', 'ssquat', 'jump_done', 'hit_fly', 'hit_fly_fall', 'lift_jump', 'lift_fall', 'be_lift_stance'].includes(
          this.currentState
        )
      ) {
        this.facing = -1;
      } else if (this.currentState === 'catch' && this.linkedFighter?.currentState === 'back_be_catch') {
        this.facing = -1;
        this.linkedFighter.facing = -1;
        this.updateCatchAlignment();
      }
      return;
    }
    const ws = WALK_X_SPEED * this.speedScale();
    const rs = RUN_SPEED * this.speedScale();
    if (this.currentState === 'lift_stance' || this.currentState === 'lift_walk') {
      this.facing = -1;
      this.vx = this.ctrlRun ? -rs : -ws;
      this.setState(this.ctrlRun ? 'lift_run' : 'lift_walk');
    } else if (['ready', 'stance', 'defense', 'solid_defense', 'walk'].includes(this.currentState)) {
      this.facing = -1;
      this.vx = this.ctrlRun ? -rs : -ws;
      this.setState(this.ctrlRun ? 'leftrun' : 'walk');
    } else if (this.currentState === 'leftrun') {
      this.vx = -rs;
    } else if (this.currentState === 'rightrun') {
      this.stopRun();
    } else if (this.zHeight > 0) {
      this.facing = -1;
    }
  }

  private setRightMotion(): void {
    if (this.lockMotion) {
      if (
        ['jump', 'sjump', 'fall', 'ride_jump', 'squat', 'ssquat', 'jump_done', 'hit_fly', 'hit_fly_fall', 'lift_jump', 'lift_fall', 'be_lift_stance'].includes(
          this.currentState
        )
      ) {
        this.facing = 1;
      } else if (this.currentState === 'catch' && this.linkedFighter?.currentState === 'back_be_catch') {
        this.facing = 1;
        this.linkedFighter.facing = 1;
        this.updateCatchAlignment();
      }
      return;
    }
    const ws = WALK_X_SPEED * this.speedScale();
    const rs = RUN_SPEED * this.speedScale();
    if (this.currentState === 'lift_stance' || this.currentState === 'lift_walk') {
      this.facing = 1;
      this.vx = this.ctrlRun ? rs : ws;
      this.setState(this.ctrlRun ? 'lift_run' : 'lift_walk');
    } else if (['ready', 'stance', 'defense', 'solid_defense', 'walk'].includes(this.currentState)) {
      this.facing = 1;
      this.vx = this.ctrlRun ? rs : ws;
      this.setState(this.ctrlRun ? 'rightrun' : 'walk');
    } else if (this.currentState === 'rightrun') {
      this.vx = rs;
    } else if (this.currentState === 'leftrun') {
      this.stopRun();
    } else if (this.zHeight > 0) {
      this.facing = 1;
    }
  }

  private setUpMotion(): void {
    if (this.lockMotion) return;
    if (['lift_stance', 'lift_walk', 'lift_run'].includes(this.currentState)) this.setState('lift_walk');
    else if (['ready', 'stance', 'defense', 'solid_defense'].includes(this.currentState)) this.setState('walk');
    else if (!['walk', 'leftrun', 'rightrun'].includes(this.currentState)) return;
    this.vy = -WALK_Y_SPEED * this.speedScale();
  }

  private setDownMotion(): void {
    if (this.lockMotion) return;
    if (['lift_stance', 'lift_walk', 'lift_run'].includes(this.currentState)) this.setState('lift_walk');
    else if (['ready', 'stance', 'defense', 'solid_defense'].includes(this.currentState)) this.setState('walk');
    else if (!['walk', 'leftrun', 'rightrun'].includes(this.currentState)) return;
    this.vy = WALK_Y_SPEED * this.speedScale();
  }

  private stopRun(): void {
    this.ctrlRun = false;
    this.lockMotion = false;
    this.vx = moveToward(this.vx, 0, 250);
    this.setReady();
  }

  private stopXWalk(): void {
    if (this.lockMotion) return;
    if (['leftrun', 'rightrun', 'as_attack', 'bs_attack', 'ssquat', 'sjump'].includes(this.currentState)) return;
    this.vx = 0;
  }

  private hasAnyControl(): boolean {
    return (
      this.ctrlA ||
      this.ctrlB ||
      this.ctrlJump ||
      this.ctrlDef ||
      this.ctrlLeft ||
      this.ctrlRight ||
      this.ctrlUp ||
      this.ctrlDown
    );
  }

  private findRunnableSkill(): string {
    const utilityPriority = [
      'a_throw',
      'b_throw',
      'ride_a_attack',
      'ride_b_attack',
      'a_lift',
      'b_lift',
      'push',
      'catch',
      'ride',
      'hug_front_put',
      'hug_back_put',
      'elbow',
      'kneehit',
      'hug_jump',
      'lift_jump',
      'judo',
      'back_judo',
      'spin_drill',
    ];
    for (const s of utilityPriority) if (this.hasSkill(s) && this.canUseSkill(s)) return s;

    const aPriority = [
      'a_finalblow',
      'mach_stomp',
      'jump_elbow',
      'spinhit',
      'sprint_a_attack',
      'sprint_jump_a_attack',
      'big_elbow',
      'jump_mach_a_attack',
      'jump_a_attack',
      'mach_a_attack',
      'a_attack',
    ];
    for (const s of aPriority) if (this.hasSkill(s) && this.canUseSkill(s)) return s;

    const bPriority = [
      'b_finalblow',
      'jump_tread',
      'bombkick',
      'sprint_b_attack',
      'sprint_jump_b_attack',
      'guillotine',
      'jump_mach_b_attack',
      'jump_b_attack',
      'mach_b_attack',
      'b_attack',
    ];
    for (const s of bPriority) if (this.hasSkill(s) && this.canUseSkill(s)) return s;

    if (this.hasSkill('jump_spinkick') && this.canUseSkill('jump_spinkick')) return 'jump_spinkick';
    if (this.hasSkill('jump') && this.canUseSkill('jump')) return 'jump';
    if (this.hasSkill('defense') && this.canUseSkill('defense')) return 'defense';
    return '';
  }

  private hasSkill(skillName: string): boolean {
    return this.enabledSkills.has(skillName);
  }

  private canUseSkill(skillName: string): boolean {
    switch (skillName) {
      case 'a_attack':
        return !this.lockAction && this.ctrlA && this.canNormalAttack();
      case 'b_attack':
        return !this.lockAction && this.ctrlB && this.canNormalAttack();
      case 'mach_a_attack':
        return !this.lockAction && this.ctrlA && this.canNormalAttack() && this.hasAction('mach_a_attack');
      case 'mach_b_attack':
        return !this.lockAction && this.ctrlB && this.canNormalAttack() && this.hasAction('mach_b_attack');
      case 'jump_a_attack':
        return !this.lockAction && this.ctrlA && this.canJumpAttack();
      case 'jump_b_attack':
        return !this.lockAction && this.ctrlB && this.canJumpAttack();
      case 'jump_mach_a_attack':
        return !this.lockAction && this.ctrlA && this.canJumpAttack() && this.hasAction('jump_mach_a_attack');
      case 'jump_mach_b_attack':
        return !this.lockAction && this.ctrlB && this.canJumpAttack() && this.hasAction('jump_mach_b_attack');
      case 'sprint_a_attack':
        return !this.lockAction && this.ctrlA && (this.currentState === 'leftrun' || this.currentState === 'rightrun');
      case 'sprint_b_attack':
        return !this.lockAction && this.ctrlB && (this.currentState === 'leftrun' || this.currentState === 'rightrun');
      case 'sprint_jump_a_attack':
        return !this.lockAction && this.ctrlA && (this.currentState === 'sjump' || this.currentState === 'ssquat');
      case 'sprint_jump_b_attack':
        return !this.lockAction && this.ctrlB && (this.currentState === 'sjump' || this.currentState === 'ssquat');
      case 'jump':
        return this.canJump();
      case 'defense':
        return !this.lockAction && this.ctrlDef && this.canNormalAttack();
      case 'jump_elbow':
        return this.ctrlA && this.canAttackGround() && this.hasAction('jump_elbow');
      case 'jump_tread':
        return this.ctrlB && this.canAttackGround() && this.hasAction('jump_stomp');
      case 'mach_stomp':
        return this.ctrlA && this.canAttackGround() && this.hasAction('mach_stomp');
      case 'a_finalblow':
      case 'b_finalblow':
        return (
          !this.lockAction &&
          this.hasAction('final_blow') &&
          (this.ctrlA || this.ctrlB) &&
          this.canNormalAttack() &&
          this.getActionTarget('final_blow', ['rest']) !== null
        );
      case 'spinhit':
        return this.currentState === 'jump_done' && this.ctrlA && this.hasAction('spinhit');
      case 'bombkick':
        return this.currentState === 'jump_done' && this.ctrlB && this.hasAction('bombkick');
      case 'big_elbow':
        return this.ctrlA && this.canUseDescendAttack() && this.hasAction('jump_elbow');
      case 'guillotine':
        return this.ctrlB && this.canUseDescendAttack() && this.hasAction('guillotine');
      case 'jump_spinkick':
        return (
          !this.lockAction &&
          (this.currentState === 'sjump' || this.currentState === 'ssquat') &&
          this.ctrlDown &&
          this.hasAction('kick')
        );
      case 'catch':
        return (
          !this.lockMotion &&
          (this.ctrlLeft || this.ctrlRight) &&
          ['ready', 'stance', 'walk'].includes(this.currentState) &&
          this.getRestTargetInFront() !== null
        );
      case 'ride':
        return !this.lockMotion && (this.ctrlUp || this.ctrlDown) && this.canNormalAttack() && this.getRideTarget() !== null;
      case 'a_lift':
        return !this.lockAction && this.ctrlA && this.canNormalAttack() && this.getLiftTarget() !== null;
      case 'b_lift':
        return !this.lockAction && this.ctrlB && this.canNormalAttack() && this.getLiftTarget() !== null;
      case 'a_throw':
        return !this.lockAction && this.ctrlA && this.canUseThrow();
      case 'b_throw':
        return !this.lockAction && this.ctrlB && this.canUseThrow();
      case 'push':
        return this.currentState === 'catch' && this.linkedFighter !== null && this.ctrlB;
      case 'ride_a_attack':
        return this.currentState === 'ride' && this.linkedFighter !== null && this.ctrlA && this.isRideableState(this.linkedFighter.currentState);
      case 'ride_b_attack':
        return this.currentState === 'ride' && this.linkedFighter !== null && this.ctrlB && this.isRideableState(this.linkedFighter.currentState);
      case 'hug_front_put':
        return this.canUseRoleCatchSkill('hug_front_put', 'front', true);
      case 'hug_back_put':
        return this.canUseRoleCatchSkill('hug_back_put', 'back', false);
      case 'elbow':
        return this.canUseRoleCatchSkill('elbow', 'front', true);
      case 'kneehit':
        return this.canUseRoleCatchSkill('kneehit', 'back', false);
      case 'hug_jump':
        return this.canUseRoleCatchSkill('hug_jump', 'front', true);
      case 'lift_jump':
        return this.canUseRoleCatchSkill('lift_jump', 'back', false);
      case 'judo':
        return this.canUseRoleCatchSkill('judo', 'front', true);
      case 'back_judo':
        return this.canUseRoleCatchSkill('back_judo', 'back', false);
      case 'spin_drill':
        return this.canUseRoleCatchSkill('spin_drill', 'front', true, true);
      default:
        return false;
    }
  }

  private canNormalAttack(): boolean {
    if (this.hitstun > 0 || this.currentState === 'lying') return false;
    return NORMAL_ATTACK_STATES.has(this.currentState) || this.currentState === 'be_lift_stance';
  }

  private canJumpAttack(): boolean {
    return this.currentState === 'jump' || this.currentState === 'jsquat';
  }

  private canJump(): boolean {
    if (!this.ctrlJump) return false;
    if (this.currentState === 'be_lift_squat' || this.currentState === 'be_lift_stance') return true;
    if (
      ['walk', 'stance', 'ready', 'leftrun', 'rightrun', 'as_attack', 'bs_attack', 'lift_stance', 'lift_walk', 'lift_run'].includes(
        this.currentState
      )
    ) {
      return !this.lockAction;
    }
    return false;
  }

  private canUseDescendAttack(): boolean {
    return (this.currentState === 'jump' || this.currentState === 'jsquat') && this.vz < 0;
  }

  private canAttackGround(): boolean {
    if (!NORMAL_ATTACK_STATES.has(this.currentState)) return false;
    const t = this.getGroundTarget();
    if (!t) return false;
    const dx = t.groundX - this.groundX;
    if (this.facing < 0 && dx >= 0) return false;
    if (this.facing > 0 && dx <= 0) return false;
    return true;
  }

  private canUseThrow(): boolean {
    if (!this.linkedFighter || this.linkedFighter.isDefeated()) return false;
    return ['lift_stance', 'lift_walk', 'lift_run', 'lift_jump', 'lift_fall'].includes(this.currentState);
  }

  private canUseRoleCatchSkill(skillName: string, side: 'front' | 'back', allowDirect: boolean, allowBoth = false): boolean {
    if (!this.ctrlA) return false;
    if (this.currentState === 'catch' && this.linkedFighter) {
      if (allowBoth) return this.linkedFighter.currentState === 'be_catch' || this.linkedFighter.currentState === 'back_be_catch';
      return side === 'front'
        ? this.linkedFighter.currentState === 'be_catch'
        : this.linkedFighter.currentState === 'back_be_catch';
    }
    if (!allowDirect) return false;
    return this.getRushCatchTarget(skillName) !== null;
  }

  private runSkill(skillName: string): void {
    switch (skillName) {
      case 'a_attack':
        this.startGroundAttack(this.currentState === 'be_lift_stance' ? 'be_lift_a_attack' : 'a_attack', 'a_attack');
        break;
      case 'b_attack':
        this.startGroundAttack(this.currentState === 'be_lift_stance' ? 'be_lift_b_attack' : 'b_attack', 'b_attack');
        break;
      case 'mach_a_attack':
        this.startGroundAttack(this.currentState === 'be_lift_stance' ? 'be_lift_mach_a_attack' : 'mach_a_attack', 'mach_a_attack');
        break;
      case 'mach_b_attack':
        this.startGroundAttack(this.currentState === 'be_lift_stance' ? 'be_lift_mach_b_attack' : 'mach_b_attack', 'mach_b_attack');
        break;
      case 'a_finalblow':
      case 'b_finalblow':
        this.startGroundAttack('final_blow', 'final_blow');
        break;
      case 'jump_a_attack':
        this.startAirAttack('aj_attack', 'jump_a_attack');
        break;
      case 'jump_b_attack':
        this.startAirAttack('bj_attack', 'jump_b_attack');
        break;
      case 'jump_mach_a_attack':
        this.startAirAttack('maj_attack', 'jump_mach_a_attack');
        break;
      case 'jump_mach_b_attack':
        this.startAirAttack('mbj_attack', 'jump_mach_b_attack');
        break;
      case 'sprint_a_attack':
        this.startSprintAttack('as_attack', 'sprint_a_attack');
        break;
      case 'sprint_b_attack':
        this.startSprintAttack('bs_attack', 'sprint_b_attack');
        break;
      case 'sprint_jump_a_attack':
        this.startAirAttack('asj_attack', 'sprint_jump_a_attack');
        break;
      case 'sprint_jump_b_attack':
        this.startAirAttack('bsj_attack', 'sprint_jump_b_attack');
        break;
      case 'jump':
        this.startJump();
        break;
      case 'defense':
        this.startDefense();
        break;
      case 'jump_elbow':
        this.startJumpElbow();
        break;
      case 'jump_tread':
        this.startJumpTread();
        break;
      case 'mach_stomp':
        this.startMachStomp();
        break;
      case 'spinhit':
        this.startSpinhit();
        break;
      case 'bombkick':
        this.startBombkick();
        break;
      case 'big_elbow':
        this.startDescendAttack('big_elbow', 'big_elbow');
        break;
      case 'guillotine':
        this.startDescendAttack('guillotine', 'guillotine');
        break;
      case 'jump_spinkick':
        this.startJumpSpinkick();
        break;
      case 'catch':
        this.startCatch();
        break;
      case 'ride':
        this.startRide();
        break;
      case 'a_lift':
      case 'b_lift':
        this.startLift();
        break;
      case 'a_throw':
        this.startThrow(false);
        break;
      case 'b_throw':
        this.startThrow(true);
        break;
      case 'push':
        this.startPush();
        break;
      case 'ride_a_attack':
        this.startRideAttack(false);
        break;
      case 'ride_b_attack':
        this.startRideAttack(true);
        break;
      case 'hug_front_put':
      case 'elbow':
      case 'hug_jump':
      case 'judo':
      case 'spin_drill':
        this.startRoleCatchSkill(skillName, 'catch_skill_fa');
        break;
      case 'hug_back_put':
      case 'kneehit':
      case 'lift_jump':
      case 'back_judo':
        this.startRoleCatchSkill(skillName, 'catch_skill_ba');
        break;
    }
  }

  private startGroundAttack(stateName: string, attackName: string): void {
    this.currentAttackName = attackName;
    this.attackSfxHitCount = 0;
    this.returnToBeLiftStanceAfterAttack = this.currentState === 'be_lift_stance' || this.currentState === 'be_lift_squat';
    this.lockAction = true;
    this.lockMotion = true;
    this.vx = 0;
    this.vy = 0;
    this.setState(stateName, true);
    this.squashX = 1.12;
    this.squashY = 0.92;
    if (attackName === 'final_blow') {
      this.emitEvent({ type: 'sfx', key: 'final_blow', heavy: true });
      this.emitEvent({
        type: 'special',
        x: this.groundX,
        y: this.groundY,
        z: this.zHeight + 28,
        facing: this.facing,
        color: '#ffd56f',
        attackName,
        fighterId: this.id,
      });
    } else if (attackName !== 'mach_a_attack' && attackName !== 'mach_b_attack') {
      this.emitEvent({ type: 'sfx', key: 'attack', pitchJitter: 0.08 });
    }
  }

  private startAirAttack(stateName: string, attackName: string): void {
    this.currentAttackName = attackName;
    this.attackSfxHitCount = 0;
    this.lockAction = true;
    this.setState(stateName, true);
    this.emitEvent({ type: 'sfx', key: 'attack', pitchJitter: 0.08 });
  }

  private startSprintAttack(stateName: string, attackName: string): void {
    this.currentAttackName = attackName;
    this.attackSfxHitCount = 0;
    this.lockAction = true;
    this.lockMotion = true;
    this.vy = 0;
    this.vx = this.facing * RUN_SPEED * this.speedScale() * 1.05;
    this.sprintAttackDecel = Math.abs(this.vx) * 2;
    this.tiltAngle = this.facing * 0.14;
    this.setState(stateName, true);
    this.emitEvent({ type: 'sfx', key: 'attack', pitchJitter: 0.06 });
    this.emitEvent({
      type: 'special',
      x: this.groundX,
      y: this.groundY,
      z: this.zHeight + 22,
      facing: this.facing,
      color: this.accentColor,
      attackName,
      fighterId: this.id,
    });
  }

  private startJump(): void {
    this.ctrlJump = false;
    this.bufJumpTimer = 0;
    this.currentAttackName = '';
    this.hitTargets.clear();
    this.emitEvent({ type: 'sfx', key: 'jump', pitchJitter: 0.07 });
    this.squashX = 0.82;
    this.squashY = 1.24;

    if (this.currentState === 'be_lift_squat' || this.currentState === 'be_lift_stance') {
      this.startActiveJumpOnBeLift();
      return;
    }
    const isSprint = ['leftrun', 'rightrun', 'as_attack', 'bs_attack'].includes(this.currentState);
    this.emitEvent({ type: 'jump', x: this.groundX, y: this.groundY, z: this.zHeight, facing: this.facing, isSprint });
    if (isSprint) {
      this.lockMotion = true;
      this.lockAction = true;
      this.setState('ssquat', true);
      this.vz = JUMP_SPEED;
      this.zHeight = Math.max(this.zHeight, 1);
      return;
    }
    if (this.isInLiftState()) {
      this.lockMotion = true;
      this.lockAction = false;
      this.vz = JUMP_SPEED;
      this.zHeight = Math.max(this.zHeight, 1);
      this.setState('lift_jump', true);
      return;
    }
    this.lockMotion = true;
    this.lockAction = false;
    this.vz = JUMP_SPEED;
    this.zHeight = Math.max(this.zHeight, 1);
    this.setState('jump', true);
  }

  private startActiveJumpOnBeLift(): void {
    const lifter = this.linkedFighter;
    this.beLiftStandTimer = 0;
    if (lifter && lifter.linkedFighter === this) {
      lifter.linkedFighter = null;
      lifter.linkMode = '';
      switch (lifter.currentState) {
        case 'lift_fall':
        case 'lift_jump':
          lifter.lockAction = true;
          lifter.lockMotion = true;
          lifter.setState('jump', true);
          break;
        case 'lift_stance':
          lifter.lockAction = false;
          lifter.lockMotion = false;
          lifter.setState('stance', true);
          break;
        case 'lift_walk':
          lifter.lockAction = false;
          lifter.lockMotion = false;
          lifter.setState('walk', true);
          break;
        case 'lift_run':
          lifter.lockAction = false;
          lifter.lockMotion = false;
          lifter.setState(lifter.facing < 0 ? 'leftrun' : 'rightrun', true);
          break;
        default:
          lifter.setReady();
      }
    }
    this.linkedFighter = null;
    this.linkMode = '';
    this.lockMotion = true;
    this.lockAction = false;
    this.vx = this.ctrlLeft ? -WALK_X_SPEED : this.ctrlRight ? WALK_X_SPEED : 0;
    if (this.ctrlLeft) this.facing = -1;
    else if (this.ctrlRight) this.facing = 1;
    this.vy = 0;
    this.vz = JUMP_SPEED;
    this.zHeight = Math.max(this.zHeight, 1);
    this.setState('jump', true);
  }

  private startDefense(): void {
    this.currentAttackName = '';
    this.lockMotion = true;
    this.vx = 0;
    this.vy = 0;
    const useSolid = this.hasSkill('solid_defense') && this.hasAction('solid_defense');
    if (this.currentState === 'be_lift_stance') {
      this.setState(useSolid ? 'be_lift_solid_defense' : 'be_lift_defense', true);
    } else {
      this.setState(useSolid ? 'solid_defense' : 'defense', true);
    }
  }

  private startSpinhit(): void {
    this.currentAttackName = 'spinhit';
    this.lockAction = true;
    this.lockMotion = true;
    this.setState('spinhit', true);
    this.vz = ZSPEED_SPINHIT;
    if (this.ctrlLeft) {
      this.vx = -XSPEED_SPINHIT;
      this.facing = -1;
    } else if (this.ctrlRight) {
      this.vx = XSPEED_SPINHIT;
      this.facing = 1;
    } else {
      this.vx = this.facing * XSPEED_SPINHIT;
    }
    this.vy = 0;
    this.emitEvent({ type: 'sfx', key: 'attack', heavy: true });
    this.emitEvent({ type: 'special', x: this.groundX, y: this.groundY, z: this.zHeight + 24, facing: this.facing, color: this.accentColor, attackName: 'spinhit', fighterId: this.id });
  }

  private startSecondSpinhit(): void {
    this.currentAttackName = 'tornado_attack';
    this.lockAction = true;
    this.lockMotion = true;
    this.setState('spinhit', true);
    this.vz = ZSPEED_SPINHIT_2;
    this.vx = this.facing * XSPEED_SPINHIT_2;
    this.vy = 0;
    this.emitEvent({ type: 'special', x: this.groundX, y: this.groundY, z: this.zHeight + 26, facing: this.facing, color: '#6eeeff', attackName: 'tornado_attack', fighterId: this.id });
  }

  private startBombkick(): void {
    this.currentAttackName = 'bombkick';
    this.lockAction = true;
    this.lockMotion = true;
    this.setState('bombkick', true);
    this.vz = ZSPEED_BOMBKICK;
    if (this.ctrlLeft) {
      this.vx = -XSPEED_BOMBKICK;
      this.facing = -1;
    } else if (this.ctrlRight) {
      this.vx = XSPEED_BOMBKICK;
      this.facing = 1;
    } else {
      this.vx = this.facing * XSPEED_BOMBKICK;
    }
    this.vy = 0;
    this.emitEvent({ type: 'sfx', key: 'attack', heavy: true });
    this.emitEvent({ type: 'special', x: this.groundX, y: this.groundY, z: this.zHeight + 24, facing: this.facing, color: '#ffb347', attackName: 'bombkick', fighterId: this.id });
  }

  private startDescendAttack(stateName: string, attackName: string): void {
    this.currentAttackName = attackName;
    this.lockAction = true;
    this.lockMotion = true;
    this.setState(stateName, true);
    this.vy = 0;
    this.vx = moveToward(this.vx, 0, 80);
    this.emitEvent({ type: 'sfx', key: 'attack', heavy: true });
    this.emitEvent({ type: 'special', x: this.groundX, y: this.groundY, z: this.zHeight + 22, facing: this.facing, color: this.accentColor, attackName, fighterId: this.id });
  }

  private startJumpSpinkick(): void {
    this.currentAttackName = 'jump_spinkick';
    this.lockAction = true;
    this.lockMotion = true;
    this.vz = ZSPEED_JUMP_SPINKICK;
    this.zHeight = Math.max(this.zHeight, 1);
    this.setState('spinhit', true);
    this.pendingStateOnDescend = 'kick';
    this.emitEvent({ type: 'sfx', key: 'jump', heavy: true });
    this.emitEvent({ type: 'special', x: this.groundX, y: this.groundY, z: this.zHeight + 24, facing: this.facing, color: '#ffdf66', attackName: 'jump_spinkick', fighterId: this.id });
  }

  private startJumpElbow(): void {
    this.currentAttackName = 'jump_elbow';
    this.lockAction = true;
    this.lockMotion = true;
    this.hitTargets.clear();
    this.vx = 0;
    this.vy = 0;
    this.vz = JUMP_SPEED;
    this.zHeight = Math.max(this.zHeight, 1);
    this.specialStateTimer = 0;
    this.setState('jump', true);
  }

  private startJumpTread(): void {
    this.currentAttackName = 'jump_stomp';
    this.lockAction = true;
    this.lockMotion = true;
    this.hitTargets.clear();
    this.vx = 0;
    this.vy = 0;
    this.vz = JUMP_SPEED;
    this.zHeight = Math.max(this.zHeight, 1);
    this.specialStateTimer = 0;
    this.setState('jump', true);
  }

  private startMachStomp(): void {
    this.currentAttackName = 'mach_stomp';
    this.machStompLoopsLeft = 5;
    this.lockAction = true;
    this.lockMotion = true;
    this.hitTargets.clear();
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.specialStateTimer = 0;
    this.setState('mach_stomp', true);
  }

  private startCatch(): void {
    const target = this.getRestTargetInFront();
    if (!target) return;
    this.linkWith(target, 'catch');
    this.currentAttackName = '';
    this.catchHoldTimer = 2.0;
    this.lockAction = true;
    this.lockMotion = true;
    target.lockAction = true;
    target.lockMotion = true;
    target.vx = 0;
    target.vy = 0;
    target.vz = 0;
    this.setState('catch', true);
    this.updateCatchAlignment();
    this.emitEvent({ type: 'sfx', key: 'catch' });
  }

  private startLift(): void {
    const target = this.getLiftTarget();
    if (!target) return;
    const beLiftState = this.getBeLiftStateForTarget(target.currentState);
    this.linkWith(target, 'lift');
    this.currentAttackName = '';
    this.vx = 0;
    this.vy = 0;
    this.lockAction = true;
    this.lockMotion = true;
    target.lockAction = true;
    target.lockMotion = true;
    target.vx = 0;
    target.vy = 0;
    target.vz = 0;
    target.currentAttackName = '';
    target.restTimer = 0;
    target.beThrowStandTimer = 0;
    target.beLiftStandTimer = this.isBeLiftProneState(beLiftState) ? BE_LIFT_REST_TIME : 0;
    target.setState(beLiftState, true);
    this.setState('lift_squat', true);
    this.updateLiftAlignment();
    this.emitEvent({ type: 'sfx', key: 'catch' });
  }

  private startThrow(upward: boolean): void {
    if (!this.linkedFighter) return;
    const target = this.linkedFighter;
    this.currentAttackName = upward ? 'b_throw' : 'a_throw';
    this.lockAction = true;
    this.lockMotion = true;
    if (this.currentState === 'lift_run') this.vx *= 0.5;
    this.setState('throw', true);
    target.linkedFighter = null;
    target.linkMode = '';
    this.linkedFighter = null;
    this.linkMode = '';
    this.catchHoldTimer = 0;
    this.startThrowFlight(target, upward);
    this.emitEvent({ type: 'sfx', key: 'hit_fly', heavy: true });
    this.emitEvent({ type: 'grapple_burst', x: this.groundX, y: this.groundY, z: this.zHeight + 48, color: this.accentColor, skillName: this.currentAttackName });
  }

  private startRide(): void {
    const target = this.getRideTarget();
    if (!target) return;
    this.linkWith(target, 'ride');
    this.currentAttackName = '';
    this.vx = 0;
    this.vy = 0;
    this.lockAction = false;
    this.lockMotion = true;
    target.lockAction = true;
    target.lockMotion = true;
    target.vx = 0;
    target.vy = 0;
    target.vz = 0;
    target.downedTimer = Number.POSITIVE_INFINITY;
    target.beThrowStandTimer = Number.POSITIVE_INFINITY;
    target.restTimer = 0;
    this.setState('ride', true);
    this.updateRideAlignment();
  }

  private startRideAttack(isJump: boolean): void {
    if (!this.linkedFighter) return;
    this.currentAttackName = isJump ? 'ride_b_attack' : 'ride_a_attack';
    const target = this.linkedFighter;
    if (isJump) {
      this.lockAction = true;
      this.lockMotion = true;
      this.vx = 0;
      this.vy = 0;
      this.vz = JUMP_SPEED;
      this.zHeight = Math.max(this.zHeight, 1);
      this.airborneScript = 'ride_jump';
      this.airborneScriptSource = target;
      this.setState('ride_jump', true);
      return;
    }
    this.lockAction = true;
    this.lockMotion = true;
    this.hitTargets.delete('ride_attack_applied');
    this.setState('ride_attack', true);
    if (this.isRideableState(target.currentState)) {
      this.hitTargets.add('ride_attack_applied');
      this.applyRideDamage(target, false);
    }
  }

  private startPush(): void {
    if (!this.linkedFighter) return;
    const target = this.linkedFighter;
    this.currentAttackName = 'push';
    this.lockAction = true;
    this.lockMotion = true;
    const isBack = target.currentState === 'back_be_catch';
    if (!isBack) {
      this.facing = target.facing;
      target.groundX = this.groundX + 30 * this.facing;
      target.groundY = this.groundY;
      target.zHeight = this.zHeight;
      target.vx = 0;
      target.vy = 0;
      target.vz = 0;
    }
    this.setState(isBack ? 'catch_skill_bb' : 'catch_skill_fb', true);
    target.lockAction = true;
    target.lockMotion = true;
    target.specialStateTimer = WEAK_RUN_TIME;
    target.setState(isBack ? 'weak_run' : 'weak_run_attack', true);
    target.vx = this.facing * 200;
    target.vy = 0;
    target.hitTargets.clear();
    this.releaseCatch(false, false, false);
    this.emitEvent({ type: 'sfx', key: 'attack', heavy: true });
  }

  private startThrowFlight(target: Fighter, upward: boolean): void {
    target.pendingThrowAttacker = this;
    target.beThrowStandTimer = 0;
    target.beLiftStandTimer = 0;
    target.currentAttackName = '';
    target.hitTargets.clear();
    target.restTimer = 0;
    target.lockAction = true;
    target.lockMotion = true;
    target.vy = 0;
    target.facing = -this.facing;
    target.airborneScriptSource = this;
    if (upward) {
      target.airborneScript = 'throw_up_fly';
      target.vx = this.facing * XSPEED_THROWUP_FLY + this.vx * 0.25;
      target.vz = ZSPEED_THROWUP_FLY;
      target.zHeight = Math.max(target.zHeight, this.zHeight + 24);
      target.setState('hit_fly_fall', true);
    } else {
      target.airborneScript = 'throw_down_slam';
      target.vx = this.facing * XSPEED_THROWDOWN_FLY + this.vx * 0.5;
      target.vz = -700;
      target.zHeight = Math.max(target.zHeight, this.zHeight + 96);
      target.setState('half_lying', true);
    }
  }

  private startRoleCatchSkill(skillName: string, actionState: string): void {
    if (!this.linkedFighter) {
      const rushTarget = this.getRushCatchTarget(skillName);
      if (rushTarget) {
        this.linkWith(rushTarget, 'catch');
        rushTarget.lockAction = true;
        rushTarget.lockMotion = true;
        this.updateCatchAlignment();
      }
    }
    if (!this.linkedFighter) return;
    const target = this.linkedFighter;
    this.skillTarget = target;
    this.currentAttackName = skillName;
    this.lockAction = true;
    this.lockMotion = true;
    this.roleSkillEventFrame = -1;
    this.setState(actionState, true);
    target.lockAction = true;
    target.lockMotion = true;
    target.vx = 0;
    target.vy = 0;
    target.vz = 0;
    this.emitEvent({ type: 'grapple_burst', x: this.groundX, y: this.groundY, z: this.zHeight + 32, color: this.accentColor, skillName });
    this.emitEvent({ type: 'sfx', key: 'catch', heavy: true });

    if (['hug_front_put', 'hug_back_put', 'elbow', 'kneehit', 'judo', 'back_judo'].includes(skillName)) {
      switch (skillName) {
        case 'hug_front_put':
          target.facing = -this.facing;
          this.placeSkillTarget(target, 30 * this.facing, 0, 'roll_down');
          break;
        case 'hug_back_put':
          target.facing = this.facing;
          this.updateCatchAlignment();
          break;
        case 'elbow':
          target.facing = -this.facing;
          this.placeSkillTarget(target, 28 * this.facing, 0, 'hit');
          break;
        case 'kneehit':
          target.facing = this.facing;
          this.placeSkillTarget(target, 0, 56, 'lying_hit');
          break;
        case 'judo':
          target.facing = -this.facing;
          this.placeSkillTarget(target, 0, 0, 'hit');
          break;
        case 'back_judo':
          target.facing = this.facing;
          this.updateCatchAlignment();
          break;
      }
      return;
    }

    if (skillName === 'hug_jump') {
      target.facing = -this.facing;
      target.pendingThrowAttacker = this;
      this.placeSkillTarget(target, 15 * this.facing, 0, 'roll_down');
      this.releaseCatch(false, false, false);
      this.airborneScript = 'hug_jump_prepare';
      this.roleSkillTimer = 0;
    } else if (skillName === 'lift_jump') {
      target.pendingThrowAttacker = this;
      target.setState('lying_hit', true);
      target.airborneScript = 'lift_jump_target';
      target.airborneScriptSource = this;
      this.releaseCatch(false, false, false);
      this.setState('lift_jump', true);
      this.airborneScript = 'lift_jump_up';
      this.roleSkillTimer = 0.1;
      this.vx = 0;
      this.vy = 0;
      this.vz = JUMP_SPEED;
      this.zHeight = Math.max(this.zHeight, 1);
    } else if (skillName === 'spin_drill') {
      target.setState('half_lying', true);
      target.groundX = this.groundX;
      target.groundY = this.groundY;
      target.vx = 0;
      target.vy = 0;
      target.pendingThrowAttacker = this;
      target.airborneScript = 'spin_drill_target_launch';
      target.airborneScriptSource = this;
      this.releaseCatch(false, false, false);
      this.airborneScript = 'spin_drill_launch';
      this.vx = 0;
      this.vy = 0;
      this.vz = ZSPEED_SPIN_DRILL;
      this.zHeight = Math.max(this.zHeight, 1);
      target.vz = ZSPEED_SPIN_DRILL;
      target.zHeight = Math.max(target.zHeight, 1);
    }
  }

  private placeSkillTarget(target: Fighter, offX: number, offZ: number, stateName = ''): void {
    target.groundX = this.groundX + offX;
    target.groundY = this.groundY;
    target.zHeight = Math.max(this.zHeight + offZ, 0);
    target.vx = 0;
    target.vy = 0;
    target.vz = 0;
    target.lockAction = true;
    target.lockMotion = true;
    if (stateName) target.setState(stateName, true);
  }

  private dealGrappleDamageOnly(target: Fighter, damage: number): void {
    const mitigated = target.reduceDamageForState(damage);
    target.lastDamageAttackName = this.currentAttackName;
    target.invulnerableTime = 0.08;
    target.currentAttackName = '';
    target.hitstun = HITSTUN_TIME;
    target.hitFlash = 1.0;
    target.hp = Math.max(target.hp - mitigated, 0);
    this.damageDealt += mitigated;
    this.registerComboHit();
    this.emitEvent({
      type: 'hit',
      x: target.groundX,
      y: target.groundY,
      z: target.zHeight + 26,
      damage: mitigated,
      effect: 'long_fly',
      attackName: this.currentAttackName,
      facing: this.facing,
      attackerColor: this.accentColor,
      targetId: target.id,
      attackerId: this.id,
      isCrit: true,
    });
    this.emitEvent({ type: 'sfx', key: 'hit_fly', heavy: true });
    if (target.hp <= 0) target.handleDefeat(this);
  }

  private finishStagedGrapple(target: Fighter, setRest = false): void {
    target.linkedFighter = null;
    target.linkMode = '';
    target.lockAction = true;
    if (target.airborneScript !== 'throw_down_slam' && target.airborneScript !== 'throw_up_fly') {
      target.lockMotion = false;
    }
    this.linkedFighter = null;
    this.linkMode = '';
    this.catchHoldTimer = 0;
    if (setRest && !target.isDefeated()) target.startRest();
    this.currentAttackName = '';
    this.lockAction = false;
    this.lockMotion = false;
    this.resetAttackControls();
    this.setReady();
  }

  private updateRoleSkillState(): void {
    if (this.airborneScript === 'lift_jump_target') {
      this.updateLiftJumpTargetFromSource();
    }
    if (this.currentState === 'ride_attack' && this.currentAttackName === 'ride_a_attack') {
      if (!this.hitTargets.has('ride_attack_applied') && this.linkedFighter && !this.linkedFighter.isDefeated()) {
        if (this.currentFrameIndex >= this.currentFrames.length - 1) {
          this.hitTargets.add('ride_attack_applied');
          this.applyRideDamage(this.linkedFighter, false);
        }
      }
    }
    if (['hug_front_put', 'hug_back_put', 'elbow', 'kneehit', 'judo', 'back_judo'].includes(this.currentAttackName)) {
      if (this.currentFrameIndex === this.roleSkillEventFrame) return;
      this.roleSkillEventFrame = this.currentFrameIndex;
      const target = this.skillTarget ?? this.linkedFighter;
      if (!target || target.isDefeated()) return;
      const f = this.currentFrameIndex;
      switch (this.currentAttackName) {
        case 'hug_front_put':
          if (f === 1) { target.facing = -this.facing; this.placeSkillTarget(target, 30 * this.facing, 20, 'hit_fly_fall'); }
          else if (f === 2) { target.facing = this.facing; this.placeSkillTarget(target, -15 * this.facing, 25, 'roll_up'); }
          else if (f === 3) { target.facing = -this.facing; this.placeSkillTarget(target, 25 * this.facing, 20, 'half_stance'); }
          else if (f === 4) { target.facing = this.facing; this.placeSkillTarget(target, -25 * this.facing, 15, 'roll_up'); }
          else if (f === 5) {
            target.facing = -this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, 40 * this.facing, 10, 'half_lying');
            this.dealGrappleDamageOnly(target, this.getRoleGrappleDamage('hug_front_put', target));
            target.vx = this.facing * 100;
            target.vz = 120;
            target.specialStateTimer = 0.35;
            this.finishStagedGrapple(target);
          }
          break;
        case 'hug_back_put':
          if (f === 2) { target.facing = this.facing; this.placeSkillTarget(target, -30 * this.facing, 30, 'lying_hit'); }
          else if (f === 4) {
            target.facing = this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, -35 * this.facing, 0, 'half_lying');
            this.dealGrappleDamageOnly(target, this.getRoleGrappleDamage('hug_back_put', target));
            target.vz = 100;
            target.specialStateTimer = 0.35;
            this.finishStagedGrapple(target);
          }
          break;
        case 'elbow': {
          const punch = this.role.stats.punch || 60;
          const miss = this.maxHp > 0 ? (this.maxHp - this.hp) / this.maxHp : 0;
          if (f === 1) {
            target.facing = -this.facing;
            this.placeSkillTarget(target, 28 * this.facing, 0, 'hit');
            this.dealGrappleDamageOnly(target, Math.round(20 + punch / 5));
          } else if (f === 2) { target.facing = -this.facing; this.placeSkillTarget(target, 30 * this.facing, 8, 'hit_fly'); }
          else if (f === 3) { target.facing = -this.facing; this.placeSkillTarget(target, 34 * this.facing, 4, 'lying_hit'); }
          else if (f === 4) {
            target.facing = -this.facing;
            this.placeSkillTarget(target, 38 * this.facing, 0, 'lying_hit');
            this.dealGrappleDamageOnly(target, Math.round(punch * miss + punch / 3));
          } else if (f === 5) {
            target.facing = -this.facing;
            this.placeSkillTarget(target, 42 * this.facing, 0, 'lying');
            target.downedTimer = 0;
            target.beThrowStandTimer = SHORT_REST_TIME;
            this.finishStagedGrapple(target);
          }
          break;
        }
        case 'kneehit': {
          const kick = this.role.stats.kick || 90;
          const throwV = this.role.stats.throw || 80;
          const miss = this.maxHp > 0 ? (this.maxHp - this.hp) / this.maxHp : 0;
          if (f === 1) {
            this.dealGrappleDamageOnly(target, Math.round(kick * miss + kick * 0.2));
            target.setState('lying_hit', true);
          } else if (f === 2) {
            target.zHeight = 24;
          } else if (f === 3) {
            this.dealGrappleDamageOnly(target, Math.round(throwV * 0.5));
            target.facing = -this.facing;
            target.pendingThrowAttacker = this;
            target.setState('lying', true);
            target.downedTimer = 0;
            target.beThrowStandTimer = SHORT_REST_TIME;
            this.finishStagedGrapple(target);
          }
          break;
        }
        case 'judo': {
          const throwV = this.role.stats.throw || 80;
          if (f === 0) {
            target.facing = this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, 24 * this.facing, 0, 'hit');
          } else if (f === 1) {
            target.facing = -this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, -42 * this.facing, 40, 'tummy_hit_fly');
            this.dealGrappleDamageOnly(target, Math.round(throwV * 0.45));
          } else if (f === 2) {
            target.facing = -this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, -42 * this.facing, 8, 'hit_fly_fall');
          } else if (f === 3) {
            target.facing = -this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, -46 * this.facing, 0, 'lying_hit');
          } else if (f === 4) {
            target.facing = -this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, -46 * this.facing, 0, 'lying_hit');
            target.vz = 140;
            target.vx = -this.facing * 120;
            this.dealGrappleDamageOnly(target, Math.round(throwV * 0.35));
            this.emitEvent({ type: 'slam', x: target.groundX, y: target.groundY, intensity: 1.0, color: this.accentColor });
            this.finishStagedGrapple(target);
          }
          break;
        }
        case 'back_judo':
          if (f === 1) target.setState('hit_fly', true);
          else if (f === 2) {
            target.facing = -this.facing;
            target.pendingThrowAttacker = this;
            this.placeSkillTarget(target, 0, 42, 'hit_fly');
          } else if (f === 4) {
            const throwDir = -this.facing;
            target.facing = -this.facing;
            target.linkedFighter = null;
            target.linkMode = '';
            target.pendingThrowAttacker = this;
            target.beThrowStandTimer = 0;
            target.beLiftStandTimer = 0;
            target.restTimer = 0;
            target.lockAction = true;
            target.lockMotion = true;
            target.currentAttackName = '';
            target.airborneScriptSource = this;
            target.airborneScript = 'throw_down_slam';
            target.groundX = this.groundX + throwDir * 12;
            target.groundY = this.groundY;
            target.vx = throwDir * XSPEED_THROWDOWN_FLY * 0.95;
            target.vy = 0;
            target.vz = 36;
            target.zHeight = Math.max(this.zHeight + 24, 24);
            target.hitTargets.clear();
            target.setState('hit_fly', true);
            this.emitEvent({ type: 'sfx', key: 'hit_fly', heavy: true });
            this.finishStagedGrapple(target);
          }
          break;
      }
      return;
    }

    if (this.currentAttackName === 'hug_jump' && this.airborneScript === 'hug_jump_prepare' && this.currentFrameIndex >= 2) {
      this.startHugJumpLaunch();
    } else if (this.currentAttackName === 'lift_jump') {
      if (this.airborneScript === 'lift_jump_up' && this.roleSkillTimer <= 0 && this.vz <= 0) {
        this.startLiftJumpSlam();
      }
    }
  }

  private startHugJumpLaunch(): void {
    const target = this.skillTarget;
    if (!target || target.isDefeated()) {
      this.currentAttackName = '';
      this.clearAirborneSkillState();
      this.lockAction = false;
      this.lockMotion = false;
      this.setReady();
      return;
    }
    this.airborneScript = 'hug_jump_rise';
    this.vx = 0;
    this.vy = 0;
    this.vz = ZSPEED_HUG_JUMP;
    this.zHeight = Math.max(this.zHeight, 1);
    target.lockAction = true;
    target.lockMotion = true;
    target.currentAttackName = '';
    target.pendingThrowAttacker = this;
    target.airborneScript = 'hug_jump_target_rise';
    target.airborneScriptSource = this;
    target.setState('half_lying', true);
    target.vx = 0;
    target.vy = 0;
    target.vz = ZSPEED_HUG_JUMP;
    target.zHeight = Math.max(target.zHeight, 1);
  }

  private startLiftJumpSlam(): void {
    this.airborneScript = 'lift_jump_slam';
    this.lockAction = true;
    this.lockMotion = true;
    this.vx = 0;
    this.vy = 0;
    this.vz = Math.min(this.vz, -JUMP_SPEED);
    this.setState('half_lying', true);
    const target = this.skillTarget;
    if (!target || target.isDefeated()) return;
    target.lockAction = true;
    target.lockMotion = true;
    target.groundX = this.groundX;
    target.groundY = this.groundY;
    target.zHeight = Math.max(this.zHeight - 28, 0);
    target.vx = 0;
    target.vy = 0;
    target.vz = this.vz;
    target.setState('lying_hit', true);
  }

  private updateLiftJumpTargetFromSource(): void {
    const src = this.airborneScriptSource;
    if (!src || src.isDefeated()) {
      this.clearAirborneSkillState();
      this.lockAction = false;
      this.lockMotion = false;
      return;
    }
    this.groundX = src.groundX;
    this.groundY = src.groundY;
    this.facing = src.facing;
    this.vx = src.vx;
    this.vy = src.vy;
    this.vz = src.vz;
    let carry = 28;
    if (src.airborneScript === 'lift_jump_up') carry = 56;
    else if (src.airborneScript === 'lift_jump_slam') {
      carry = 10;
      this.vx = 0;
      this.vy = 0;
    } else if (src.airborneScript === 'lift_jump_fall') carry = 30;
    this.zHeight = Math.max(src.zHeight + carry, 0);
  }

  private updateMotion(dt: number): void {
    if (this.hitstun > 0 && !['hit_fly', 'hit_fly_fall', 'fall'].includes(this.currentState)) {
      this.vx = moveToward(this.vx, 0, FLOOR_FRICTION * dt);
      this.vy = moveToward(this.vy, 0, FLOOR_FRICTION * dt);
    } else if (['catch', 'ride', 'ride_attack', 'rest'].includes(this.currentState)) {
      this.vx = 0;
      this.vy = 0;
    } else if (['weak_run', 'weak_run_attack', 'be_push'].includes(this.currentState)) {
      this.vy = moveToward(this.vy, 0, FLOOR_FRICTION * dt);
    } else if (this.currentState === 'f_roll' || this.currentState === 'b_roll') {
      const next = this.vx + -this.vx * 4 * dt;
      this.vx = Math.sign(this.vx) !== Math.sign(next) ? 0 : next;
      this.vy = moveToward(this.vy, 0, FLOOR_FRICTION * dt);
    } else if (this.currentState === 'as_attack' || this.currentState === 'bs_attack') {
      const drag = this.sprintAttackDecel > 0 ? this.sprintAttackDecel : FLOOR_FRICTION;
      this.vx = moveToward(this.vx, 0, drag * dt);
      this.vy = moveToward(this.vy, 0, FLOOR_FRICTION * dt);
    } else if (this.zHeight <= 0) {
      if (!['walk', 'leftrun', 'rightrun', 'lift_walk', 'lift_run'].includes(this.currentState)) {
        this.vx = moveToward(this.vx, 0, FLOOR_FRICTION * dt);
      }
      if (this.currentState !== 'walk' && this.currentState !== 'lift_walk') {
        this.vy = moveToward(this.vy, 0, FLOOR_FRICTION * dt);
      }
    } else {
      this.vx = moveToward(this.vx, 0, AIR_FRICTION * dt);
      this.vy = moveToward(this.vy, 0, AIR_FRICTION * dt);
    }

    this.groundX = clamp(this.groundX + this.vx * dt, this.battleRect.x, this.battleRect.x + this.battleRect.w);
    this.groundY = clamp(this.groundY + this.vy * dt, this.battleRect.y, this.battleRect.y + this.battleRect.h);
  }

  private updateSprintAttackState(): void {
    if (this.currentState !== 'as_attack' && this.currentState !== 'bs_attack') return;
    if (this.zHeight > 0 || Math.abs(this.vx) > 26 || Math.abs(this.vy) > 10) return;
    this.lockAction = false;
    this.lockMotion = false;
    this.vx = 0;
    this.vy = 0;
    this.sprintAttackDecel = 0;
    this.sprintRecoveryTimer = 0.16;
    this.ctrlRun = false;
    this.setReady();
  }

  private updateSpecialState(): void {
    if (this.currentState === 'weak_run' || this.currentState === 'weak_run_attack') {
      if (this.specialStateTimer > 0) return;
      this.startRollState(this.pendingLandingState || 'f_roll');
      return;
    }
    if (this.isBeLiftState() && !this.linkedFighter && this.currentAttackName !== 'be_lift_passive_jump') {
      this.cancelStateAtLift();
      return;
    }
    if (this.bufferUnlockAfterMotion) {
      if (Math.abs(this.vx) > 12 || Math.abs(this.vy) > 8) return;
      this.bufferUnlockAfterMotion = false;
      this.specialStateTimer = 0;
      this.lockAction = false;
      this.lockMotion = false;
      return;
    }
    if (this.currentState === 'half_lying' && this.currentAttackName === 'lift_jump_recover') {
      if (this.stateScriptTimer > 0) return;
      this.currentAttackName = '';
      this.setReady();
      return;
    }
    if (this.currentState === 'hit' && this.specialStateTimer > 0) {
      if (Math.abs(this.vx) > 12) return;
      this.specialStateTimer = 0;
      this.setReady();
      return;
    }
    if (this.currentState === 'squat' && this.currentAttackName === 'landing_done') {
      if (this.specialStateTimer > 0) return;
      this.lockAction = true;
      this.lockMotion = true;
      this.currentAttackName = '';
      this.setState('jump_done', true);
      return;
    }
    if (this.currentState === 'f_roll' || this.currentState === 'b_roll') {
      if (this.stateScriptTimer > 0) return;
      this.lockAction = true;
      this.lockMotion = true;
      this.vx = 0;
      this.vy = 0;
      this.setState(this.currentState === 'f_roll' ? 'tummy' : 'lying', true);
      this.downedTimer = 0;
      this.beThrowStandTimer = LONG_REST_TIME;
      return;
    }
    if (this.currentState === 'half_lying' && this.zHeight <= 0 && this.specialStateTimer <= 0) {
      this.lockAction = true;
      this.lockMotion = true;
      this.setState('lying', true);
      this.downedTimer = 0;
      this.beThrowStandTimer = SHORT_REST_TIME;
    }
  }

  private simulateVertical(dt: number): void {
    if (this.pendingStateOnDescend === 'kick' && this.vz <= 0) {
      this.pendingStateOnDescend = '';
      this.setState('kick', true);
    }

    if (this.zHeight <= 0 && this.vz <= 0) {
      this.zHeight = 0;
      this.vz = 0;
      return;
    }

    if (this.currentAttackName === 'jump_spinkick') {
      this.vz -= (this.vz > 0 ? ZACC_JUMP_SPINKICK_ASCEND : ZACC_JUMP_SPINKICK_DESCEND) * dt;
    } else if (this.currentState === 'bombkick') {
      this.vz -= ZACC_BOMBKICK * dt;
    } else if (this.currentState === 'spinhit') {
      this.vz -= ZACC_SPINHIT * dt;
    } else if (this.airborneScript === 'hug_jump_rise' || this.airborneScript === 'hug_jump_target_rise') {
      this.vz -= ZACC_HUG_JUMP * dt;
    } else if (this.airborneScript === 'hug_jump_self_bounce' || this.airborneScript === 'hug_jump_target_bounce') {
      this.vz -= ZACC_SKILL_BOUNCE * dt;
    } else if (this.airborneScript === 'spin_drill_launch' || this.airborneScript === 'spin_drill_target_launch') {
      this.vz -= ZACC_SPIN_DRILL * dt;
    } else if (this.airborneScript === 'spin_drill_self_bounce' || this.airborneScript === 'spin_drill_target_bounce') {
      this.vz -= ZACC_SPIN_DRILL_BOUNCE * dt;
    } else if (this.airborneScript === 'lift_jump_slam') {
      this.vz -= GRAVITY * 5 * dt;
    } else if (this.airborneScript === 'long_hit_fly_front_bounce') {
      this.vz -= ZACC_XF_HIT_FLY2 * dt;
    } else {
      this.vz -= GRAVITY * dt;
    }

    if (this.airborneScript === 'long_hit_fly_front') {
      if (this.currentState === 'hit_fly' && this.vz <= 20) this.setState('lying_hit', true);
      else if (this.currentState === 'lying_hit' && this.vz <= -20) this.setState('hit_fly_fall', true);
    }

    this.zHeight += this.vz * dt;
    if (this.zHeight > 0) return;

    this.zHeight = 0;
    this.vz = 0;
    this.onLanded();
  }

  private onLanded(): void {
    switch (this.airborneScript) {
      case 'be_push_bounce_1':
        this.airborneScript = 'be_push_bounce_2';
        this.vz = ZSPEED_BE_PUSH;
        this.zHeight = 1;
        return;
      case 'be_push_bounce_2':
        this.airborneScript = 'be_push_bounce_3';
        this.vz = ZSPEED_BE_PUSH;
        this.zHeight = 1;
        return;
      case 'be_push_bounce_3':
        this.clearAirborneSkillState();
        this.startRollState(this.pendingLandingState || 'f_roll');
        return;
      case 'hug_jump_rise': {
        const t = this.skillTarget;
        if (t && !t.isDefeated()) this.dealGrappleDamageOnly(t, this.getRoleGrappleDamage('hug_jump', t));
        this.emitEvent({ type: 'slam', x: this.groundX, y: this.groundY, intensity: 1.2, color: this.accentColor });
        this.airborneScript = 'hug_jump_self_bounce';
        this.currentAttackName = '';
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = 0;
        this.vy = 0;
        this.vz = ZSPEED_SKILL_BOUNCE;
        this.zHeight = 1;
        this.setState('squat', true);
        return;
      }
      case 'hug_jump_self_bounce':
        this.skillTarget = null;
        this.clearAirborneSkillState();
        this.startStand();
        return;
      case 'hug_jump_target_rise': {
        const bf = this.airborneScriptSource ? this.airborneScriptSource.facing : this.facing;
        this.airborneScript = 'hug_jump_target_bounce';
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = bf * XSPEED_SKILL_BOUNCE;
        this.vy = 0;
        this.vz = ZSPEED_SKILL_BOUNCE;
        this.zHeight = 1;
        return;
      }
      case 'hug_jump_target_bounce':
        this.clearAirborneSkillState();
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = 0;
        this.vy = 0;
        this.setState('lying', true);
        this.downedTimer = 0;
        this.beThrowStandTimer = SHORT_REST_TIME;
        return;
      case 'lift_jump_up':
      case 'lift_jump_fall':
      case 'lift_jump_slam': {
        const target = this.skillTarget;
        this.clearAirborneSkillState();
        this.emitEvent({ type: 'slam', x: this.groundX, y: this.groundY, intensity: 1.35, color: this.accentColor });
        this.emitEvent({ type: 'sfx', key: 'knock_ground', heavy: true });
        if (target) target.finishLiftJumpTarget(this);
        this.skillTarget = null;
        this.currentAttackName = 'lift_jump_recover';
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = 0;
        this.vy = 0;
        this.vz = 0;
        this.stateScriptTimer = 0.1;
        this.setState('half_lying', true);
        return;
      }
      case 'spin_drill_launch': {
        const t = this.skillTarget;
        if (t && !t.isDefeated()) this.dealGrappleDamageOnly(t, this.getRoleGrappleDamage('spin_drill', t));
        this.emitEvent({ type: 'slam', x: this.groundX, y: this.groundY, intensity: 1.6, color: '#ff4b6e' });
        this.emitEvent({ type: 'shake', amount: 1.1 });
        this.skillTarget = null;
        this.currentAttackName = '';
        this.airborneScript = 'spin_drill_self_bounce';
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = -this.facing * XSPEED_SPIN_DRILL_BOUNCE;
        this.vy = 0;
        this.vz = ZSPEED_SPIN_DRILL_BOUNCE;
        this.zHeight = 1;
        this.setState('fall', true);
        return;
      }
      case 'spin_drill_self_bounce':
        this.clearAirborneSkillState();
        this.startStand();
        return;
      case 'spin_drill_target_launch': {
        const sf = this.airborneScriptSource ? this.airborneScriptSource.facing : -this.facing;
        this.airborneScript = 'spin_drill_target_bounce';
        this.currentAttackName = '';
        this.lockAction = true;
        this.lockMotion = true;
        this.facing = -sf;
        this.vx = sf * XSPEED_SPIN_DRILL_BOUNCE;
        this.vy = 0;
        this.vz = ZSPEED_SPIN_DRILL_BOUNCE;
        this.zHeight = 1;
        this.setState('lying_hit', true);
        return;
      }
      case 'spin_drill_target_bounce':
        this.clearAirborneSkillState();
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = 0;
        this.vy = 0;
        this.setState('lying', true);
        this.downedTimer = 0;
        this.beThrowStandTimer = BE_THROW_DOWNED_TIME;
        return;
      case 'throw_up_fly':
        this.hitTargets.clear();
        this.currentAttackName = '';
        this.dealDirectDamageFrom(this.pendingThrowAttacker, this.pendingThrowAttacker ? this.pendingThrowAttacker.getCommonThrowDamage() : 60);
        this.emitEvent({ type: 'slam', x: this.groundX, y: this.groundY, intensity: 1.0, color: '#ffbd59' });
        this.emitEvent({ type: 'sfx', key: 'knock_ground', heavy: true });
        if (this.isDefeated()) return;
        this.airborneScript = 'throw_up_bounce';
        this.vx *= 0.5;
        this.vy = 0;
        this.vz = ZSPEED_XF_HIT_FLY2;
        this.zHeight = 1;
        return;
      case 'throw_up_bounce':
        this.clearAirborneSkillState();
        this.pendingThrowAttacker = null;
        this.lockAction = true;
        this.lockMotion = true;
        this.currentAttackName = '';
        this.vx = 0;
        this.vy = 0;
        this.setState('lying', true);
        this.downedTimer = 0;
        this.beThrowStandTimer = BE_THROW_DOWNED_TIME;
        this.hitTargets.clear();
        return;
      case 'throw_down_slam': {
        const next = this.getGroundedReactionState();
        this.hitTargets.clear();
        this.currentAttackName = '';
        this.setState(next, true);
        this.dealDirectDamageFrom(this.pendingThrowAttacker, this.pendingThrowAttacker ? this.pendingThrowAttacker.getCommonThrowDamage() : 70);
        this.emitEvent({ type: 'slam', x: this.groundX, y: this.groundY, intensity: 1.35, color: '#ff7043' });
        this.emitEvent({ type: 'sfx', key: 'knock_ground', heavy: true });
        if (this.isDefeated()) return;
        this.airborneScript = 'throw_down_bounce';
        this.vx *= 0.2;
        this.vy = 0;
        this.vz = ZSPEED_XF_HIT_FLY2;
        this.zHeight = 1;
        return;
      }
      case 'throw_down_bounce':
        this.clearAirborneSkillState();
        this.pendingThrowAttacker = null;
        this.lockAction = true;
        this.lockMotion = true;
        this.currentAttackName = '';
        this.vx = 0;
        this.vy = 0;
        this.setState(this.getGroundedReactionState(), true);
        this.downedTimer = 0;
        this.beThrowStandTimer = BE_THROW_DOWNED_TIME;
        this.hitTargets.clear();
        return;
      case 'long_hit_fly_front':
        this.airborneScript = 'long_hit_fly_front_bounce';
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = -this.facing * XSPEED_X_HIT_FLY2;
        this.vy = 0;
        this.vz = ZSPEED_XF_HIT_FLY2;
        this.zHeight = 1;
        this.setState('lying_hit', true);
        this.emitEvent({ type: 'slam', x: this.groundX, y: this.groundY, intensity: 0.75, color: '#fff2cc' });
        this.emitEvent({ type: 'sfx', key: 'knock_ground' });
        return;
      case 'long_hit_fly_front_bounce':
        this.clearAirborneSkillState();
        this.lockAction = true;
        this.lockMotion = true;
        this.vx = 0;
        this.vy = 0;
        this.vz = 0;
        this.setState('lying', true);
        this.downedTimer = 0;
        this.beThrowStandTimer = SHORT_REST_TIME;
        return;
      case 'ride_jump':
        this.finishRideJump();
        return;
    }

    if (this.currentState === 'hit_fly' || this.currentState === 'hit_fly_fall') {
      this.emitEvent({ type: 'sfx', key: 'knock_ground', heavy: !this.pendingLandingState });
      this.emitEvent({ type: 'land', x: this.groundX, y: this.groundY, z: 0, heavy: true });
      if (this.pendingLandingState) {
        this.startRollState(this.pendingLandingState);
        return;
      }
      this.lockAction = true;
      this.lockMotion = true;
      this.setState('lying', true);
      this.downedTimer = 0;
      this.beThrowStandTimer = SHORT_REST_TIME;
      this.currentAttackName = '';
      this.attackChainCount = 0;
      this.attackChainTimeout = 0;
      return;
    }

    if (this.currentState === 'lift_jump' || this.currentState === 'lift_fall') {
      this.lockAction = false;
      this.lockMotion = false;
      this.setState('lift_stance', true);
      return;
    }
    if (this.currentState === 'throw') {
      this.startStand();
      return;
    }
    if (this.currentState === 'be_push') {
      this.startRollState(this.pendingLandingState || 'f_roll');
      return;
    }
    if (AIR_ATTACK_STATES.has(this.currentState) || ['jump', 'sjump', 'fall'].includes(this.currentState)) {
      this.squashX = 1.24;
      this.squashY = 0.78;
      this.emitEvent({ type: 'land', x: this.groundX, y: this.groundY, z: 0, heavy: this.currentAttackName === 'guillotine' || this.currentAttackName === 'big_elbow' });
      this.startLandingSquat();
      this.landedRecent = LANDED_INPUT_TIME;
      return;
    }
    if (this.currentState === 'kick') {
      this.setReady();
    }
  }

  private finishLiftJumpTarget(attacker: Fighter): void {
    this.clearAirborneSkillState();
    this.currentAttackName = '';
    this.lockAction = true;
    this.lockMotion = true;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.pendingThrowAttacker = attacker;
    if (!this.isDefeated()) {
      const dmg = this.reduceDamageForState(attacker.getRoleGrappleDamage('lift_jump', this));
      this.invulnerableTime = 0.08;
      this.hitstun = HITSTUN_TIME;
      this.hitFlash = 1.0;
      this.hp = Math.max(this.hp - dmg, 0);
      attacker.damageDealt += dmg;
      attacker.registerComboHit();
      this.emitEvent({
        type: 'hit',
        x: this.groundX,
        y: this.groundY,
        z: 24,
        damage: dmg,
        effect: 'long_fly',
        attackName: 'lift_jump',
        facing: attacker.facing,
        attackerColor: attacker.accentColor,
        targetId: this.id,
        attackerId: attacker.id,
        isCrit: true,
      });
      if (this.hp <= 0) this.handleDefeat(attacker);
    }
    if (this.isDefeated()) return;
    this.setState('lying_hit', true);
    this.stateScriptTimer = 0.12;
    this.downedTimer = 0;
    this.beThrowStandTimer = SHORT_REST_TIME;
  }

  private finishRideJump(): void {
    const target = this.linkedFighter;
    this.clearAirborneSkillState();
    this.lockMotion = true;
    this.hitTargets.delete('ride_attack_applied');
    if (!target || target.isDefeated()) {
      this.startStand();
      return;
    }
    if (!this.isRideableState(target.currentState)) {
      this.releaseRide(false);
      this.startStand();
      return;
    }
    this.applyRideDamage(target, true);
    if (!this.linkedFighter || target.isDefeated()) {
      this.releaseRide(false);
      this.startStand();
      return;
    }
    this.startRideAttack(false);
  }

  private updateJumpTouch(): void {
    if (this.currentState === 'jump' && this.vz <= 0) {
      if (this.currentAttackName === 'jump_stomp') {
        this.hitTargets.clear();
        this.setState('jump_stomp', true);
      } else if (this.currentAttackName === 'jump_elbow') {
        this.hitTargets.clear();
        this.setState('jump_elbow', true);
      }
    }
    if (this.linkedFighter) return;
    if (this.currentState !== 'jump' && this.currentState !== 'sjump') return;
    if (this.vz > -10 || this.zHeight <= 0) return;

    const ownBox = this.boxToWorld(this.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
    const footBox: WorldBox = {
      minX: ownBox.minX + 5,
      maxX: ownBox.maxX - 5,
      minY: ownBox.minY,
      maxY: ownBox.maxY,
      minZ: ownBox.minZ,
      maxZ: ownBox.minZ + 5,
    };

    for (const target of this.getActiveTargets()) {
      if (target.linkedFighter) continue;
      const carrier = this.getBeLiftCarrierState(target.currentState);
      if (!carrier) continue;
      if (target.zHeight + 15 < this.zHeight - 72) continue;
      const tb = target.boxToWorld(target.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
      const headBox: WorldBox = {
        minX: tb.minX + 5,
        maxX: tb.maxX - 5,
        minY: tb.minY,
        maxY: tb.maxY,
        minZ: tb.maxZ - 5,
        maxZ: tb.maxZ,
      };
      if (!boxesOverlap(footBox, headBox)) continue;
      this.breakLinks();
      target.breakLinks();
      target.linkedFighter = this;
      target.linkMode = 'lift';
      this.linkedFighter = target;
      this.linkMode = 'target_lift';
      target.setState(carrier, true);
      target.lockAction = false;
      target.lockMotion = false;
      this.groundX = target.groundX;
      this.groundY = target.groundY;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.zHeight = Math.max(target.zHeight + 56, 1);
      this.lockAction = true;
      this.lockMotion = true;
      this.setState('be_lift_squat', true);
      target.updateLiftAlignment();
      break;
    }
  }

  private updateCommonLiftJumpState(): void {
    if (this.currentAttackName === 'lift_jump') return;
    if (this.currentState !== 'lift_jump' && this.currentState !== 'lift_fall') return;
    if (!this.linkedFighter) {
      if (this.zHeight > 0) this.setState(this.vz > 0 ? 'jump' : 'fall', true);
      return;
    }
    if (this.currentState === 'lift_jump' && this.vz <= 0 && this.hasAction('lift_fall')) {
      this.setState('lift_fall', true);
    }
  }

  private updateAnimation(dt: number): void {
    if (this.currentFrames.length === 0) return;
    this.currentFrameElapsed += dt;
    const duration = this.currentFrameData.duration_sec ?? 0.1;
    if (this.currentFrameElapsed < duration) return;
    this.currentFrameElapsed = 0;
    if (this.currentState === 'mach_stomp' && this.machStompLoopsLeft <= 0 && this.currentFrameData.new_attack) {
      this.finishAction();
      return;
    }
    this.currentFrameIndex += 1;
    if (this.currentFrameIndex >= this.currentFrames.length) {
      if (this.shouldLoopAction()) {
        this.currentFrameIndex = 0;
      } else if (this.shouldHoldLastFrame()) {
        this.currentFrameIndex = this.currentFrames.length - 1;
        return;
      } else {
        this.finishAction();
        return;
      }
    }
    this.applyFrame();
  }

  private shouldLoopAction(): boolean {
    if (DEFENSE_STATES.has(this.currentState)) return this.ctrlDef;
    if (this.currentState === 'mach_stomp') return this.machStompLoopsLeft > 0;
    if (this.currentAttackName === 'spin_drill' && this.currentState === 'catch_skill_fa') return false;
    return Boolean(this.actions[this.currentAction]?.replay);
  }

  private shouldHoldLastFrame(): boolean {
    if (this.currentFrames.length === 0) return false;
    if (
      ['hug_jump_self_bounce', 'hug_jump_target_bounce', 'spin_drill_self_bounce', 'spin_drill_target_bounce', 'long_hit_fly_front_bounce'].includes(
        this.airborneScript
      )
    ) {
      return true;
    }
    if ((this.currentState === 'f_roll' || this.currentState === 'b_roll') && this.stateScriptTimer > 0) return true;
    if (this.zHeight <= 0) return false;
    if (['jump', 'sjump', 'fall', 'ride_jump', 'hit_fly', 'hit_fly_fall', 'lift_jump', 'lift_fall', 'throw'].includes(this.currentState)) {
      return !this.shouldLoopAction();
    }
    if (['hug_jump', 'lift_jump', 'spin_drill'].includes(this.currentAttackName) && ['catch_skill_fa', 'catch_skill_ba', 'catch_skill_bb', 'catch_skill_fb'].includes(this.currentState)) {
      return true;
    }
    if (!this.currentAttackName) return false;
    return AIR_ATTACK_STATES.has(this.currentState) && !this.shouldLoopAction();
  }

  private finishAction(): void {
    switch (this.currentState) {
      case 'ready':
        if (this.readyTimer <= 0) this.setState('stance', true);
        else { this.currentFrameIndex = 0; this.currentFrameElapsed = 0; this.applyFrame(); }
        return;
      case 'walk':
      case 'stance':
      case 'leftrun':
      case 'rightrun':
      case 'defense':
      case 'solid_defense':
      case 'lying':
      case 'tummy':
      case 'rest':
      case 'be_catch':
      case 'back_be_catch':
      case 'half_lying':
      case 'half_stance':
      case 'be_lift_lying':
      case 'be_lift_tummy':
      case 'be_lift_stance':
        if ((this.currentState === 'defense' || this.currentState === 'solid_defense') && !this.ctrlDef) this.setReady();
        else if (this.currentState === 'be_lift_stance' && !this.linkedFighter) this.setReady();
        else this.playAction(this.currentAction, true);
        return;
      case 'be_lift_defense':
      case 'be_lift_solid_defense':
        if (!this.linkedFighter) this.setReady();
        else if (!this.ctrlDef) { this.lockAction = false; this.setState('be_lift_stance', true); }
        else this.playAction(this.currentAction, true);
        return;
      case 'lying_hit':
      case 'tummy_hit':
        if (this.stateScriptTimer > 0) { this.playAction(this.currentAction, true); return; }
        this.lockAction = true;
        this.lockMotion = true;
        this.setState(this.isTummyState() ? 'tummy' : 'lying', true);
        this.downedTimer = Math.max(this.downedTimer, 0.22);
        return;
      case 'be_lift_lying_hit':
      case 'be_lift_tummy_hit':
        if (this.stateScriptTimer > 0) { this.playAction(this.currentAction, true); return; }
        this.lockAction = true;
        this.lockMotion = true;
        this.setState(this.isTummyState() ? 'be_lift_tummy' : 'be_lift_lying', true);
        return;
      case 'lying_dying':
      case 'tummy_dying':
        this.lockAction = true;
        this.lockMotion = true;
        this.playAction(this.currentAction, true);
        return;
      case 'ssquat':
        this.lockAction = false;
        this.lockMotion = true;
        if (this.zHeight > 0 || this.vz > 0) this.setState('sjump', true);
        else this.setReady();
        return;
      case 'squat':
        if (this.currentAttackName === 'landing_done' && this.specialStateTimer > 0) {
          this.playAction(this.currentAction, true);
          return;
        }
        if (this.currentAttackName === 'landing_done') {
          this.lockAction = true;
          this.lockMotion = true;
          this.currentAttackName = '';
          this.setState('jump_done', true);
          return;
        }
        this.lockAction = false;
        this.lockMotion = false;
        if (this.currentAttackName === 'stand_up') {
          this.currentAttackName = '';
          this.resetAttackControls();
        }
        this.setReady();
        return;
      case 'lift_squat':
        this.lockAction = false;
        this.lockMotion = false;
        if (!this.linkedFighter) this.setReady();
        else this.setState('lift_stance', true);
        return;
      case 'be_lift_squat':
        this.lockMotion = true;
        if (this.linkedFighter && this.isBeLiftState()) {
          this.lockAction = false;
          if (this.currentAttackName === 'be_lift_stand_up') {
            this.currentAttackName = '';
            this.resetAttackControls();
          }
          this.setState('be_lift_stance', true);
        } else if (this.zHeight > 0 || this.vz > 0) {
          this.lockAction = false;
          this.currentAttackName = '';
          this.clearAirborneSkillState();
          this.setState('sjump', true);
        } else {
          this.setReady();
        }
        return;
      case 'catch':
        if (!this.linkedFighter) this.setReady();
        else this.playAction('catch', true);
        return;
      case 'throw':
        if (this.zHeight > 0) { this.lockAction = true; this.lockMotion = false; return; }
        this.setReady();
        return;
      case 'ride':
        if (!this.linkedFighter) { this.hitTargets.delete('ride_attack_applied'); this.setReady(); }
        else { this.currentAttackName = ''; this.playAction('ride', true); }
        return;
      case 'ride_attack':
        this.lockAction = false;
        this.lockMotion = true;
        this.hitTargets.delete('ride_attack_applied');
        this.currentAttackName = '';
        if (this.linkedFighter) this.setState('ride', true);
        else this.setReady();
        return;
      case 'be_lift_a_attack':
      case 'be_lift_b_attack':
      case 'be_lift_mach_a_attack':
      case 'be_lift_mach_b_attack':
        this.lockAction = false;
        this.lockMotion = true;
        this.currentAttackName = '';
        if (this.linkedFighter) this.setState('be_lift_stance', true);
        else this.setReady();
        return;
      case 'lift_stance':
      case 'lift_walk':
      case 'lift_run':
        if (!this.linkedFighter) this.setReady();
        else this.playAction(this.currentAction, true);
        return;
      case 'catch_skill_fa':
      case 'catch_skill_ba':
      case 'catch_skill_bb':
      case 'catch_skill_fb':
        if (['hug_jump', 'lift_jump', 'spin_drill'].includes(this.currentAttackName)) {
          this.playAction(this.currentAction, true);
          return;
        }
        this.breakLinks();
        this.setReady();
        return;
      case 'weak_run':
      case 'weak_run_attack':
      case 'be_push':
        if (this.currentState === 'be_push' && (this.zHeight > 0 || this.stateScriptTimer > 0)) {
          this.playAction(this.currentAction, true);
          return;
        }
        if (this.currentState === 'weak_run' || this.currentState === 'weak_run_attack') {
          this.playAction(this.currentAction, true);
          return;
        }
        this.setReady();
        return;
      case 'jump_done':
        this.setReady();
        return;
      case 'a_attack':
      case 'b_attack':
      case 'mach_a_attack':
      case 'mach_b_attack':
      case 'as_attack':
      case 'bs_attack':
      case 'jump_elbow':
      case 'jump_stomp':
      case 'mach_stomp':
        this.lockAction = false;
        this.lockMotion = false;
        if (this.currentState === 'as_attack' || this.currentState === 'bs_attack') {
          this.vx = 0;
          this.vy = 0;
          this.sprintAttackDecel = 0;
          this.sprintRecoveryTimer = 0.16;
          this.ctrlRun = false;
        }
        if (this.currentState === 'mach_stomp') {
          this.currentAttackName = '';
          this.machStompLoopsLeft = 0;
          this.specialStateTimer = 0;
        }
        if (this.returnToBeLiftStanceAfterAttack && this.linkedFighter) {
          this.returnToBeLiftStanceAfterAttack = false;
          this.lockMotion = true;
          this.setState('be_lift_stance', true);
          return;
        }
        this.setReady();
        return;
      case 'final_blow':
        this.lockAction = false;
        this.lockMotion = false;
        if (this.returnToBeLiftStanceAfterAttack && this.linkedFighter) {
          this.returnToBeLiftStanceAfterAttack = false;
          this.lockMotion = true;
          this.currentAttackName = '';
          this.setState('be_lift_stance', true);
          return;
        }
        this.setReady();
        return;
      case 'aj_attack':
      case 'bj_attack':
      case 'maj_attack':
      case 'mbj_attack':
      case 'asj_attack':
      case 'bsj_attack':
      case 'big_elbow':
      case 'guillotine':
        this.lockAction = false;
        if (this.zHeight > 0) this.setState(this.currentState === 'asj_attack' || this.currentState === 'bsj_attack' ? 'sjump' : 'jump', true);
        else this.setReady();
        return;
      case 'spinhit':
      case 'bombkick':
      case 'kick':
      case 'roll_down':
      case 'roll_up':
      case 'f_roll':
      case 'b_roll':
        if (this.zHeight <= 0) {
          if ((this.currentState === 'f_roll' || this.currentState === 'b_roll') && this.stateScriptTimer > 0) {
            this.playAction(this.currentAction, true);
            return;
          }
          this.setReady();
        }
        return;
      case 'hit':
        if (this.specialStateTimer > 0 && Math.abs(this.vx) > 12) {
          this.playAction(this.currentAction, true);
          return;
        }
        this.lockAction = false;
        this.lockMotion = false;
        if (this.attackChainCount >= ATTACK_CHAIN_REST_THRESHOLD) this.startRest();
        else this.setReady();
        return;
      case 'hit_fly':
      case 'hit_fly_fall':
        if (this.zHeight > 0) { this.lockAction = true; this.lockMotion = true; return; }
        this.lockAction = true;
        this.lockMotion = true;
        this.setState('lying', true);
        this.downedTimer = 0;
        this.beThrowStandTimer = SHORT_REST_TIME;
        return;
      default:
        this.setReady();
    }
  }

  private setReady(): void {
    this.lockAction = false;
    this.lockMotion = false;
    this.currentAttackName = '';
    this.skillTarget = null;
    this.pendingThrowAttacker = null;
    this.beThrowStandTimer = 0;
    this.beLiftStandTimer = 0;
    this.clearAirborneSkillState();
    this.stateScriptTimer = 0;
    this.pendingLandingState = '';
    this.returnToBeLiftStanceAfterAttack = false;
    this.bufferUnlockAfterMotion = false;
    this.sprintAttackDecel = 0;
    this.catchHoldTimer = 0;
    this.restTimer = 0;
    this.machStompLoopsLeft = 0;
    this.readyTimer = READY_TIME;
    this.vx = 0;
    this.vy = 0;
    this.playAction('ready', true);
    this.currentState = 'ready';
  }

  private startStand(): void {
    if (this.isDefeated()) return;
    if (this.linkedFighter) {
      const other = this.linkedFighter;
      if (other.currentState === 'lift_squat') return;
      if (other.currentState === 'ride' || other.currentState === 'ride_attack') {
        if (other.linkedFighter === this) {
          other.linkedFighter = null;
          other.linkMode = '';
        }
        this.linkedFighter = null;
        this.linkMode = '';
        other.startStand();
      }
    }
    this.lockAction = true;
    this.lockMotion = true;
    this.currentAttackName = 'stand_up';
    this.skillTarget = null;
    this.pendingThrowAttacker = null;
    this.beThrowStandTimer = 0;
    this.beLiftStandTimer = 0;
    this.clearAirborneSkillState();
    this.stateScriptTimer = 0;
    this.pendingLandingState = '';
    this.returnToBeLiftStanceAfterAttack = false;
    this.bufferUnlockAfterMotion = false;
    this.sprintAttackDecel = 0;
    this.catchHoldTimer = 0;
    this.restTimer = 0;
    this.readyTimer = 0;
    this.downedTimer = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    if (this.ctrlLeft) this.facing = -1;
    else if (this.ctrlRight) this.facing = 1;
    this.setState('squat', true);
  }

  private startLandingSquat(): void {
    this.lockAction = true;
    this.lockMotion = true;
    this.currentAttackName = 'landing_done';
    this.stateScriptTimer = 0;
    this.specialStateTimer = 0.1;
    this.resetAttackControls();
    this.vx = 0;
    this.vy = 0;
    if (this.ctrlLeft) this.facing = -1;
    else if (this.ctrlRight) this.facing = 1;
    this.setState('squat', true);
  }

  private startBeLiftStand(): void {
    if (!this.linkedFighter || !this.isBeLiftState()) return;
    this.lockAction = true;
    this.lockMotion = true;
    this.currentAttackName = 'be_lift_stand_up';
    this.beLiftStandTimer = 0;
    this.pendingThrowAttacker = null;
    this.resetAttackControls();
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.setState('be_lift_squat', true);
  }

  private startRest(): void {
    this.lockAction = true;
    this.lockMotion = true;
    this.currentAttackName = '';
    this.pendingThrowAttacker = null;
    this.beThrowStandTimer = 0;
    this.beLiftStandTimer = 0;
    this.clearAirborneSkillState();
    this.stateScriptTimer = 0;
    this.pendingLandingState = '';
    this.returnToBeLiftStanceAfterAttack = false;
    this.bufferUnlockAfterMotion = false;
    this.sprintAttackDecel = 0;
    this.downedTimer = 0;
    this.restTimer = SHORT_REST_TIME;
    this.specialStateTimer = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.setState('rest', true);
  }

  private setState(stateName: string, force = false): void {
    if (!force && this.lockAction) return;
    if (!stateName) return;
    if (!force && this.currentState === stateName) return;
    this.currentState = stateName;
    let actionName = STATE_ACTION_MAP[stateName] ?? stateName;
    if (!this.hasAction(actionName)) {
      if (actionName !== 'stance' && this.hasAction('stance')) actionName = 'stance';
      else return;
    }
    this.playAction(actionName, true);
  }

  private hasAction(actionName: string): boolean {
    const a = this.actions[actionName];
    return Boolean(a && a.frames && a.frames.length > 0);
  }

  private playAction(actionName: string, resetLocks = false): void {
    const action = this.actions[actionName];
    if (!action || !action.frames || action.frames.length === 0) {
      if (actionName !== 'stance' && this.hasAction('stance')) this.playAction('stance', resetLocks);
      return;
    }
    if (resetLocks) this.hitTargets.clear();
    this.currentAction = actionName;
    this.currentFrames = action.frames;
    this.currentFrameIndex = 0;
    this.currentFrameElapsed = 0;
    this.roleSkillEventFrame = -1;
    this.applyFrame();
  }

  private applyFrame(): void {
    if (this.currentFrames.length === 0) return;
    this.currentFrameData = this.currentFrames[this.currentFrameIndex];
    const isNewAttack = Boolean(this.currentFrameData.new_attack);
    let skipAttackFrame = false;
    if (isNewAttack) {
      if (this.currentState === 'mach_stomp') {
        if (this.machStompLoopsLeft <= 0) skipAttackFrame = true;
        else this.machStompLoopsLeft -= 1;
      }
      if (!skipAttackFrame) {
        this.hitTargets.clear();
        if ((this.currentAttackName === 'mach_a_attack' || this.currentAttackName === 'mach_b_attack') && this.attackSfxHitCount < 2) {
          this.emitEvent({ type: 'sfx', key: 'attack', pitchJitter: 0.1 });
          this.attackSfxHitCount += 1;
        }
      }
    }
    if (!skipAttackFrame && (this.frameHasAttackBox() || isNewAttack)) {
      this.tryAttack();
    }
  }

  private frameHasAttackBox(): boolean {
    const box = this.currentFrameData.attack_box;
    return Boolean(box && box.length >= 6 && box[3] > 0);
  }

  private tryAttack(): void {
    const targets = this.getActiveTargets();
    if (targets.length === 0) return;
    const attackBox = this.currentFrameData.attack_box;
    if (!attackBox || attackBox.length < 6 || attackBox[3] <= 0) return;
    const ownBox = this.boxToWorld(attackBox, true);
    for (const target of targets) {
      const key = String(target.id);
      if (this.hitTargets.has(key)) continue;
      const tb = target.boxToWorld(target.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
      if (boxesOverlap(ownBox, tb) || this.fallbackAttackHits(target)) {
        this.hitTargets.add(key);
        const dmg = this.getAttackDamage();
        const eff = this.getAttackEffect(target);
        target.receiveHit(dmg, this, eff);
        if (this.currentAttackName === 'sprint_jump_b_attack' && this.hasSkill('tornado_attack')) {
          this.startSecondSpinhit();
        }
        break;
      }
    }
  }

  receiveHit(damage: number, attacker: Fighter | null, effectType: HitEffectType = 'normal'): void {
    if (this.invulnerableTime > 0 || this.isDefeated()) return;
    this.skillTarget = null;
    const preserveProneTimer =
      ['normal', 'normal2', 'long_fly'].includes(effectType) &&
      ['lying', 'lying_hit', 'tummy', 'tummy_hit', 'be_lift_lying', 'be_lift_lying_hit', 'be_lift_tummy', 'be_lift_tummy_hit'].includes(
        this.currentState
      );
    if (!preserveProneTimer) {
      this.beThrowStandTimer = 0;
      this.beLiftStandTimer = 0;
    }
    this.returnToBeLiftStanceAfterAttack = false;
    this.clearAirborneSkillState();
    const preserveBeLiftProneLink = ['normal', 'normal2', 'long_fly'].includes(effectType) && this.isBeLiftProneState();
    if (!preserveProneTimer && !preserveBeLiftProneLink) {
      this.cancelLinkedCombatState();
      this.breakLinks();
    }

    const defended = DEFENSE_STATES.has(this.currentState);
    const mitigated = this.reduceDamageForState(damage);
    const attackName = attacker?.currentAttackName ?? '';
    const isFinalBlow = attackName === 'final_blow';
    const isHeavy = isFinalBlow || effectType === 'long_fly' || effectType === 'short_fly' || effectType === 'touch_hit_fly' || effectType === 'bump_to_fly';

    this.lastDamageAttackName = attackName;
    this.hitFlash = defended ? 0.55 : 1.0;
    this.squashX = isHeavy ? 1.32 : 1.18;
    this.squashY = isHeavy ? 0.72 : 0.86;
    this.tiltAngle = (attacker ? attacker.facing : -this.facing) * (isHeavy ? 0.28 : 0.12);

    switch (effectType) {
      case 'long_fly':
        this.applyLongHitFly(attacker);
        this.emitEvent({ type: 'sfx', key: 'hit_fly', heavy: true });
        break;
      case 'short_fly':
        this.applyShortHitFly(attacker, '');
        this.emitEvent({ type: 'sfx', key: 'hit_fly', heavy: true });
        break;
      case 'touch_hit_fly':
        this.applyTouchHitFly(attacker);
        this.emitEvent({ type: 'sfx', key: 'hit_fly', heavy: true });
        break;
      case 'bump_to_fly':
        this.applyBumpToFly(attacker);
        this.emitEvent({ type: 'sfx', key: 'hit_fly', heavy: true });
        break;
      case 'normal2':
        this.applyNormal2Effect(attacker);
        this.emitEvent({ type: 'sfx', key: 'hit', heavy: false, pitchJitter: 0.08 });
        break;
      default:
        this.applyNormalEffect(attacker);
        this.emitEvent({ type: 'sfx', key: 'hit', heavy: false, pitchJitter: 0.08 });
        break;
    }

    this.invulnerableTime = 0.12;
    this.hp = Math.max(this.hp - mitigated, 0);
    if (attacker) {
      attacker.damageDealt += mitigated;
      attacker.registerComboHit();
    }

    this.emitEvent({
      type: 'hit',
      x: this.groundX,
      y: this.groundY,
      z: this.zHeight + 28,
      damage: mitigated,
      effect: effectType,
      attackName,
      facing: attacker ? attacker.facing : -this.facing,
      attackerColor: attacker ? attacker.accentColor : '#ffd56f',
      targetId: this.id,
      attackerId: attacker ? attacker.id : -1,
      isCrit: isHeavy || mitigated >= 120,
      isDefended: defended,
      isFinalBlow,
    });

    if (this.hp <= 0) this.handleDefeat(attacker);
  }

  private handleDefeat(attacker: Fighter | null): void {
    this.hp = 0;
    this.skillTarget = null;
    this.pendingThrowAttacker = null;
    this.beThrowStandTimer = 0;
    this.beLiftStandTimer = 0;
    this.clearAirborneSkillState();
    this.breakLinks();
    this.attackChainCount = 0;
    this.attackChainTimeout = 0;
    this.stateScriptTimer = 0;
    this.pendingLandingState = '';
    this.returnToBeLiftStanceAfterAttack = false;
    this.bufferUnlockAfterMotion = false;
    this.lockAction = true;
    this.lockMotion = true;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    if (attacker) {
      this.facing = -attacker.facing;
      attacker.kos += 1;
    }
    let defeatState = this.isTummyState() && this.hasAction('tummy_dying') ? 'tummy_dying' : 'lying_dying';
    if (!this.hasAction(defeatState)) {
      defeatState = this.isTummyState() && this.hasAction('tummy') ? 'tummy' : 'lying';
    }
    this.setState(defeatState, true);
    this.emitEvent({
      type: 'ko',
      x: this.groundX,
      y: this.groundY,
      z: this.zHeight + 24,
      loserId: this.id,
      winnerColor: attacker ? attacker.accentColor : '#ff8a3d',
    });
  }

  private isTummyState(stateName = ''): boolean {
    const s = stateName || this.currentState;
    return ['tummy', 'tummy_hit', 'tummy_hit_fly', 'tummy_dying', 'be_lift_tummy', 'be_lift_tummy_hit'].includes(s);
  }

  private getAttackDamage(): number {
    const punch = this.role.stats.punch || 60;
    const kick = this.role.stats.kick || 90;
    const throwV = this.role.stats.throw || 80;
    switch (this.currentAttackName) {
      case 'mach_a_attack':
      case 'jump_mach_a_attack':
        return Math.round(punch / 20);
      case 'mach_b_attack':
        return Math.round(kick / 20);
      case 'jump_b_attack':
      case 'jump_mach_b_attack':
        return Math.round(kick / 10);
      case 'sprint_a_attack':
      case 'sprint_jump_a_attack':
        return Math.round(punch / 3);
      case 'sprint_b_attack':
        return Math.round(kick / 3);
      case 'sprint_jump_b_attack':
        return Math.round(kick / 2);
      case 'bombkick':
        return Math.round(50 + kick / 4);
      case 'spinhit':
      case 'tornado_attack':
        return Math.round(30 + punch / 4 + kick / 4);
      case 'jump_spinkick':
        return Math.round(40 + kick / 4);
      case 'jump_elbow':
        return Math.round(punch / 6);
      case 'big_elbow':
        return Math.round(20 + punch / 3);
      case 'jump_stomp':
      case 'mach_stomp':
        return Math.round(kick / 6);
      case 'guillotine':
        return Math.round(20 + kick / 3);
      case 'ride_a_attack':
        return Math.round(10 + punch / 8);
      case 'ride_b_attack':
        return Math.round(20 + (punch + kick) / 8);
      case 'throw':
      case 'a_throw':
      case 'b_throw':
        return Math.round(20 + throwV / 2);
      case 'final_blow':
        return Math.round((punch / 4 + kick / 4) * 2);
      case 'a_attack':
        return Math.round(punch / 10);
      case 'jump_a_attack':
        return Math.round(punch / 20);
      case 'b_attack':
        return Math.round(kick / 10);
      default:
        return Math.round(this.currentAttackName.includes('kick') ? kick / 6 : punch / 10);
    }
  }

  private getCommonThrowDamage(): number {
    return Math.round(20 + (this.role.stats.throw || 80) * 0.5);
  }

  private dealDirectDamageFrom(attacker: Fighter | null, damage: number): void {
    if (this.isDefeated()) return;
    const mitigated = this.reduceDamageForState(damage);
    this.lastDamageAttackName = attacker?.currentAttackName ?? '';
    this.invulnerableTime = Math.max(this.invulnerableTime, 0.12);
    this.hitFlash = 0.9;
    this.hp = Math.max(this.hp - mitigated, 0);
    if (attacker) {
      attacker.damageDealt += mitigated;
      attacker.registerComboHit();
    }
    this.emitEvent({
      type: 'hit',
      x: this.groundX,
      y: this.groundY,
      z: this.zHeight + 22,
      damage: mitigated,
      effect: 'long_fly',
      attackName: attacker?.currentAttackName ?? 'throw',
      facing: attacker ? attacker.facing : this.facing,
      attackerColor: attacker ? attacker.accentColor : '#ffd56f',
      targetId: this.id,
      attackerId: attacker ? attacker.id : -1,
      isCrit: mitigated >= 70,
    });
    if (this.hp <= 0) this.handleDefeat(attacker);
  }

  private reduceDamageForState(damage: number): number {
    if (damage <= 0) return 0;
    const def = this.role.stats.defense || 100;
    let reduce = 1 - 100 / (def + 100);
    const s = this.currentState;
    if (s === 'solid_defense') reduce += 0.4;
    else if (['defense', 'tummy', 'tummy_hit', 'lying', 'lying_hit', 'be_lift_tummy', 'be_lift_tummy_hit', 'be_lift_lying', 'be_lift_lying_hit'].includes(s)) reduce += 0.2;
    else if (s === 'f_roll' || s === 'b_roll') reduce += 0.1;
    reduce = Math.min(reduce, 0.95);
    return Math.max(damage - Math.floor(damage * reduce), 0);
  }

  private getGroundedReactionState(): string {
    return this.isTummyState() ? 'tummy_hit' : 'lying_hit';
  }

  private applyRideDamage(target: Fighter, isJump: boolean): void {
    const react = target.getGroundedReactionState();
    target.beThrowStandTimer = RIDE_HIT_DOWNED_TIME;
    target.beLiftStandTimer = 0;
    target.restTimer = 0;
    target.currentAttackName = '';
    target.lockAction = true;
    target.lockMotion = true;
    target.setState(react, true);
    const punch = this.role.stats.punch || 60;
    const kick = this.role.stats.kick || 90;
    const dmg = isJump ? Math.round(20 + (punch + kick) * 0.125) : Math.round(10 + punch * 0.125);
    target.dealDirectDamageFrom(this, dmg);
    if (target.isDefeated()) return;
    target.stateScriptTimer = isJump ? 0.12 : 0.08;
    target.downedTimer = RIDE_HIT_DOWNED_TIME;
  }

  private getBumpedDamage(attacker: Fighter | null): number {
    return Math.round(50 + (attacker ? attacker.role.stats.defense || 100 : 100) * 0.5);
  }

  private getRoleGrappleDamage(skillName: string, target: Fighter): number {
    const punch = this.role.stats.punch || 60;
    const kick = this.role.stats.kick || 90;
    const throwV = this.role.stats.throw || 80;
    const miss = this.maxHp > 0 ? (this.maxHp - this.hp) / this.maxHp : 0;
    const tMax = target.maxHp;
    const tDef = target.role.stats.defense || 100;
    switch (skillName) {
      case 'hug_front_put':
        return Math.round(throwV + tMax * 0.05);
      case 'hug_back_put': {
        const base = throwV + tMax * 0.05;
        return Math.round(base + base * miss);
      }
      case 'elbow':
        return Math.round(20 + punch * 0.2 + punch * miss + punch / 3);
      case 'kneehit':
        return Math.round(kick * miss + kick * 0.2 + throwV * 0.5);
      case 'hug_jump':
        return Math.round(tDef + tMax * 0.05);
      case 'lift_jump':
        return Math.round(tDef + tMax * 0.05 + throwV);
      case 'judo':
        return Math.round(punch + throwV);
      case 'back_judo':
        return Math.round((punch + kick) * 0.5 + throwV);
      case 'spin_drill':
        return Math.round(clamp(target.hp * 0.5, 100, 800));
      default:
        return Math.round(throwV);
    }
  }

  private getAttackEffect(target: Fighter | null): HitEffectType {
    switch (this.currentAttackName) {
      case 'jump_a_attack':
      case 'jump_b_attack':
      case 'jump_mach_a_attack':
      case 'jump_mach_b_attack':
      case 'jump_elbow':
      case 'jump_stomp':
      case 'mach_stomp':
        return 'normal2';
      case 'sprint_a_attack':
      case 'sprint_b_attack':
        if (target && ['lying', 'lying_hit', 'tummy', 'tummy_hit', 'rest', 'half_lying'].includes(target.currentState)) {
          return 'normal';
        }
        return 'bump_to_fly';
      case 'bombkick':
      case 'spinhit':
      case 'jump_spinkick':
      case 'guillotine':
      case 'big_elbow':
      case 'final_blow':
        return 'long_fly';
      case 'sprint_jump_a_attack':
      case 'sprint_jump_b_attack':
        return 'short_fly';
      default:
        return 'normal';
    }
  }

  private boxToWorld(box: number[], isAttack: boolean): WorldBox {
    return this.boxToWorldWithPose(box, isAttack, this.groundX, this.groundY, this.zHeight, this.facing);
  }

  private boxToWorldWithPose(box: number[], isAttack: boolean, ox: number, oy: number, oz: number, orient: number): WorldBox {
    const x = box[0] ?? 0;
    const y = box[1] ?? 0;
    const z = box[2] ?? 0;
    let w = box[3] ?? 0;
    let d = box[4] ?? 0;
    let h = box[5] ?? 0;
    let minX = ox + x;
    if (orient < 0) minX = ox - x - w;
    if (!isAttack && w <= 0) w = 32;
    if (d <= 0) d = 12;
    if (h <= 0) h = 56;
    return { minX, maxX: minX + w, minY: oy + y, maxY: oy + y + d, minZ: oz + z, maxZ: oz + z + h };
  }

  private getActiveTargets(): Fighter[] {
    return this.opponents.filter((o) => o !== this && !o.isDefeated());
  }

  private getActionTarget(actionName: string, requiredStates: string[] = []): Fighter | null {
    if (!this.hasAction(actionName)) return null;
    const frames = this.actions[actionName].frames;
    for (const target of this.getActiveTargets()) {
      if (target.linkedFighter) continue;
      if (requiredStates.length > 0 && !requiredStates.includes(target.currentState)) continue;
      const tb = target.boxToWorld(target.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
      for (const fr of frames) {
        if (!fr.attack_box || fr.attack_box.length < 6 || fr.attack_box[3] <= 0) continue;
        const own = this.boxToWorldWithPose(fr.attack_box, true, this.groundX, this.groundY, this.zHeight, this.facing);
        if (boxesOverlap(own, tb)) return target;
      }
    }
    return null;
  }

  private getPrimaryTarget(): Fighter | null {
    let best: Fighter | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const t of this.getActiveTargets()) {
      const dx = t.groundX - this.groundX;
      const dy = t.groundY - this.groundY;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist) {
        bestDist = d2;
        best = t;
      }
    }
    return best;
  }

  private getGroundTarget(): Fighter | null {
    for (const t of this.getActiveTargets()) {
      if (t.linkedFighter) continue;
      if (Math.abs(t.zHeight - this.zHeight) > 18) continue;
      if (['lying', 'lying_hit', 'tummy', 'tummy_hit', 'rest', 'half_lying'].includes(t.currentState)) {
        const d = Math.hypot(t.groundX - this.groundX, t.groundY - this.groundY);
        if (d < 52) return t;
      }
    }
    return null;
  }

  private getLiftTarget(): Fighter | null {
    for (const t of this.getActiveTargets()) {
      if (t.linkedFighter) continue;
      if (Math.abs(this.groundX - t.groundX) >= 22) continue;
      if (Math.abs(this.groundY - t.groundY) > 10) continue;
      if (Math.abs(t.zHeight - this.zHeight) > 18) continue;
      if (['lying', 'lying_hit', 'tummy', 'tummy_hit'].includes(t.currentState)) return t;
    }
    return null;
  }

  private getRideTarget(): Fighter | null {
    for (const t of this.getActiveTargets()) {
      if (t.linkedFighter) continue;
      if (Math.abs(this.groundX - t.groundX) >= 22) continue;
      if (Math.abs(this.groundY - t.groundY) > 10) continue;
      if (Math.abs(t.zHeight - this.zHeight) > 18) continue;
      if (this.isRideableState(t.currentState)) return t;
    }
    return null;
  }

  private isRideableState(s: string): boolean {
    return ['lying', 'lying_hit', 'tummy', 'tummy_hit'].includes(s);
  }

  private getRestTargetInFront(): Fighter | null {
    for (const t of this.getActiveTargets()) {
      if (t.linkedFighter || t.currentState !== 'rest') continue;
      if (t.zHeight < this.zHeight || t.zHeight > this.zHeight + 72) continue;
      const dx = t.groundX - this.groundX;
      if (this.facing < 0 && (dx > -8 || dx < -24)) continue;
      if (this.facing > 0 && (dx < 8 || dx > 24)) continue;
      if (Math.abs(t.groundY - this.groundY) > 10) continue;
      return t;
    }
    return null;
  }

  private getRushCatchTarget(_skillName = ''): Fighter | null {
    if (!['ready', 'stance', 'walk'].includes(this.currentState)) return null;
    for (const t of this.getActiveTargets()) {
      if (!['as_attack', 'bs_attack', 'weak_run'].includes(t.currentState)) continue;
      if (t.linkedFighter || t.facing === this.facing) continue;
      if (Math.abs(t.zHeight - this.zHeight) > 15) continue;
      if (Math.abs(t.groundX - this.groundX) > 42) continue;
      if (Math.abs(t.groundY - this.groundY) > 18) continue;
      return t;
    }
    return null;
  }

  private getBeLiftStateForTarget(s: string): string {
    switch (s) {
      case 'lying_hit':
      case 'be_lift_lying_hit': return 'be_lift_lying_hit';
      case 'lying':
      case 'rest':
      case 'half_lying':
      case 'be_lift_lying': return 'be_lift_lying';
      case 'tummy_hit':
      case 'tummy_hit_fly':
      case 'be_lift_tummy_hit': return 'be_lift_tummy_hit';
      case 'tummy':
      case 'be_lift_tummy': return 'be_lift_tummy';
      case 'defense':
      case 'be_lift_defense': return 'be_lift_defense';
      case 'solid_defense':
      case 'be_lift_solid_defense': return 'be_lift_solid_defense';
      case 'squat':
      case 'be_lift_squat': return 'be_lift_squat';
      default: return 'be_lift_stance';
    }
  }

  private getBeLiftCarrierState(s: string): string {
    if (s === 'ready' || s === 'stance') return 'lift_stance';
    if (s === 'walk') return 'lift_walk';
    if (s === 'leftrun' || s === 'rightrun') return 'lift_run';
    return '';
  }

  private isInLiftState(): boolean {
    return ['lift_squat', 'lift_stance', 'lift_walk', 'lift_run', 'lift_jump', 'lift_fall'].includes(this.currentState);
  }

  private isBeLiftState(s = ''): boolean {
    const p = s || this.currentState;
    return [
      'be_lift_lying',
      'be_lift_lying_hit',
      'be_lift_tummy',
      'be_lift_tummy_hit',
      'be_lift_squat',
      'be_lift_stance',
      'be_lift_defense',
      'be_lift_solid_defense',
      'be_lift_a_attack',
      'be_lift_b_attack',
      'be_lift_mach_a_attack',
      'be_lift_mach_b_attack',
    ].includes(p);
  }

  private isBeLiftProneState(s = ''): boolean {
    const p = s || this.currentState;
    return ['be_lift_lying', 'be_lift_lying_hit', 'be_lift_tummy', 'be_lift_tummy_hit'].includes(p);
  }

  private isStagedGrappleActive(): boolean {
    return ['hug_front_put', 'hug_back_put', 'elbow', 'kneehit', 'judo', 'back_judo'].includes(this.currentAttackName);
  }

  private updateLinkedState(): void {
    if (!this.linkedFighter) return;
    if (this.linkedFighter.isDefeated()) {
      this.breakLinks();
      return;
    }
    if (this.linkMode === 'catch') {
      if (!this.isStagedGrappleActive()) this.updateCatchAlignment();
    } else if (this.linkMode === 'lift') {
      this.updateLiftAlignment();
    } else if (this.linkMode === 'ride') {
      if (
        !this.isRideableState(this.linkedFighter.currentState) &&
        !(['lying', 'tummy', 'rest', 'half_lying'].includes(this.linkedFighter.currentState) && this.linkedFighter.linkMode === 'target_ride')
      ) {
        this.releaseRide(false);
        return;
      }
      if (this.currentState === 'ride_jump') {
        this.groundX = this.linkedFighter.groundX;
        this.groundY = this.linkedFighter.groundY;
        this.vx = 0;
        this.vy = 0;
        return;
      }
      this.updateRideAlignment();
    }
  }

  private updateCatchAlignment(): void {
    if (!this.linkedFighter) return;
    const caughtBack = this.linkedFighter.facing === this.facing;
    const offX = (caughtBack ? 25 : 30) * this.facing;
    const tState = caughtBack ? 'back_be_catch' : 'be_catch';
    if (this.linkedFighter.currentState !== tState) this.linkedFighter.setState(tState, true);
    this.linkedFighter.groundX = this.groundX + offX;
    this.linkedFighter.groundY = this.groundY;
    this.linkedFighter.vx = 0;
    this.linkedFighter.vy = 0;
    this.linkedFighter.vz = 0;
    this.linkedFighter.zHeight = this.zHeight;
    this.linkedFighter.lockAction = true;
    this.linkedFighter.lockMotion = true;
  }

  private updateLiftAlignment(): void {
    if (!this.linkedFighter) return;
    const carry = this.currentState === 'lift_squat' ? 20 : 56;
    const ts = this.linkedFighter.currentState;
    this.linkedFighter.groundX = this.groundX;
    this.linkedFighter.groundY = this.groundY;
    this.linkedFighter.vx = 0;
    this.linkedFighter.vy = 0;
    this.linkedFighter.vz = 0;
    this.linkedFighter.zHeight = this.zHeight + carry;
    this.linkedFighter.lockMotion = true;
    if (['be_lift_stance', 'be_lift_defense', 'be_lift_solid_defense'].includes(ts)) {
      this.linkedFighter.lockAction = false;
    } else if (!['be_lift_a_attack', 'be_lift_b_attack', 'be_lift_mach_a_attack', 'be_lift_mach_b_attack'].includes(ts)) {
      this.linkedFighter.lockAction = true;
    }
  }

  private updateRideAlignment(): void {
    if (!this.linkedFighter) return;
    this.groundX = this.linkedFighter.groundX;
    this.groundY = this.linkedFighter.groundY;
    this.zHeight = this.linkedFighter.zHeight + 18;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.lockMotion = true;
    this.linkedFighter.lockAction = true;
    this.linkedFighter.lockMotion = true;
    this.linkedFighter.linkedFighter = this;
    this.linkedFighter.linkMode = 'target_ride';
  }

  private linkWith(target: Fighter, mode: string): void {
    this.breakLinks();
    target.breakLinks();
    this.linkedFighter = target;
    this.linkMode = mode;
    target.linkedFighter = this;
    target.linkMode = 'target_' + mode;
    this.catchHoldTimer = mode === 'catch' ? 2.0 : 0;
  }

  private finishCatchTimeout(): void {
    const target = this.linkedFighter;
    this.linkedFighter = null;
    this.linkMode = '';
    this.catchHoldTimer = 0;
    this.setReady();
    if (target) {
      target.linkedFighter = null;
      target.linkMode = '';
      target.lockAction = false;
      target.lockMotion = true;
      if (!target.isDefeated()) target.startRest();
    }
  }

  private releaseCatch(setRest: boolean, unlockSelf = true, unlockTarget = true): void {
    const target = this.linkedFighter;
    this.linkedFighter = null;
    this.linkMode = '';
    this.catchHoldTimer = 0;
    if (unlockSelf) {
      this.lockAction = false;
      this.lockMotion = false;
    }
    if (!target) return;
    target.linkedFighter = null;
    target.linkMode = '';
    if (unlockTarget) {
      target.lockAction = false;
      target.lockMotion = false;
    }
    if (setRest && !target.isDefeated()) target.startRest();
  }

  private releaseRide(setRest: boolean): void {
    const target = this.linkedFighter;
    this.linkedFighter = null;
    this.linkMode = '';
    this.lockMotion = false;
    if (!target) return;
    target.linkedFighter = null;
    target.linkMode = '';
    target.lockAction = false;
    target.lockMotion = false;
    if (!Number.isFinite(target.downedTimer)) target.downedTimer = 0.18;
    if (!Number.isFinite(target.beThrowStandTimer)) target.beThrowStandTimer = 0;
    if (setRest && !target.isDefeated()) target.startRest();
  }

  private breakLinks(): void {
    this.skillTarget = null;
    this.beThrowStandTimer = 0;
    this.beLiftStandTimer = 0;
    this.returnToBeLiftStanceAfterAttack = false;
    this.bufferUnlockAfterMotion = false;
    this.clearAirborneSkillState();
    const target = this.linkedFighter;
    this.linkedFighter = null;
    this.linkMode = '';
    this.catchHoldTimer = 0;
    if (target && target.linkedFighter === this) {
      target.linkedFighter = null;
      target.linkMode = '';
      target.beThrowStandTimer = 0;
      target.beLiftStandTimer = 0;
      target.clearAirborneSkillState();
      target.lockAction = false;
      target.lockMotion = false;
    }
  }

  private cancelLinkedCombatState(): void {
    const target = this.linkedFighter;
    if (!target) return;
    if (this.currentState === 'catch') {
      target.linkedFighter = null;
      target.linkMode = '';
      this.linkedFighter = null;
      this.linkMode = '';
      this.catchHoldTimer = 0;
      target.lockAction = true;
      target.lockMotion = true;
      if (!target.isDefeated()) target.startRest();
      return;
    }
    if (['catch_skill_fa', 'catch_skill_ba', 'catch_skill_bb', 'catch_skill_fb'].includes(this.currentState)) {
      target.linkedFighter = null;
      target.linkMode = '';
      this.linkedFighter = null;
      this.linkMode = '';
      this.catchHoldTimer = 0;
      target.lockAction = true;
      target.lockMotion = true;
      if (!target.isDefeated()) {
        target.startRest();
        target.applyShortHitFly(this, '');
      }
      return;
    }
    if (this.currentState === 'be_catch' || this.currentState === 'back_be_catch') {
      const catcher = this.linkedFighter;
      if (!catcher) return;
      catcher.linkedFighter = null;
      catcher.linkMode = '';
      catcher.catchHoldTimer = 0;
      this.linkedFighter = null;
      this.linkMode = '';
      if (catcher.currentState === 'catch') {
        catcher.setReady();
      } else {
        catcher.startRest();
        this.applyShortHitFly(catcher, '');
      }
      return;
    }
    this.cancelStateAtLift();
  }

  private cancelStateAtLift(): void {
    if (this.isBeLiftState()) {
      const lifter = this.linkedFighter;
      this.linkedFighter = null;
      this.linkMode = '';
      this.beLiftStandTimer = 0;
      if (!lifter) {
        this.lockAction = true;
        this.lockMotion = true;
        this.currentAttackName = '';
        this.vy = 0;
        this.vz = Math.max(this.vz, 120);
        this.zHeight = Math.max(this.zHeight, 1);
        this.setState('fall', true);
        return;
      }
      this.lockAction = false;
      this.lockMotion = false;
      if (lifter.linkedFighter === this) {
        lifter.linkedFighter = null;
        lifter.linkMode = '';
        if (lifter.currentState === 'lift_fall') lifter.setState('fall', true);
        else if (lifter.currentState === 'lift_jump') lifter.setState('jump', true);
        else if (lifter.currentState === 'lift_run') { lifter.lockAction = false; lifter.lockMotion = false; lifter.setState(lifter.facing < 0 ? 'leftrun' : 'rightrun', true); }
        else if (lifter.currentState === 'lift_walk') { lifter.lockAction = false; lifter.lockMotion = false; lifter.setState('walk', true); }
        else if (lifter.currentState === 'lift_stance') lifter.setReady();
        else if (lifter.currentState === 'lift_squat') this.startStand();
      }
      return;
    }
    if (!this.linkedFighter || !this.isInLiftState() || this.currentState === 'throw') return;
    const t = this.linkedFighter;
    t.linkedFighter = null;
    t.linkMode = '';
    this.linkedFighter = null;
    this.linkMode = '';
    t.lockAction = false;
    t.lockMotion = false;
    t.beLiftStandTimer = 0;
    t.currentAttackName = '';
    t.vx = this.vx;
    t.vy = 0;
    if (this.zHeight > 0 || t.zHeight > 0 || this.vz > 0) {
      t.vz = Math.max(this.vz, 120);
      t.zHeight = Math.max(t.zHeight, this.zHeight + 24);
      t.setState('fall', true);
      return;
    }
    if (this.isTummyState(t.currentState)) t.setState('tummy', true);
    else if (['half_lying', 'lying', 'lying_hit', 'rest', 'be_lift_lying', 'be_lift_lying_hit'].includes(t.currentState)) t.setState('lying', true);
    else t.setReady();
  }

  private fallbackAttackHits(target: Fighter): boolean {
    const dx = target.groundX - this.groundX;
    const dy = Math.abs(target.groundY - this.groundY);
    const dz = Math.abs(target.zHeight - this.zHeight);
    if (Math.sign(dx) !== this.facing && Math.abs(dx) > 18) return false;
    if (this.currentAttackName.includes('jump') && dz > ATTACK_FALLBACK_Z * 1.6) return false;
    return Math.abs(dx) <= ATTACK_FALLBACK_X && dy <= ATTACK_FALLBACK_Y && dz <= ATTACK_FALLBACK_Z;
  }

  private getThrowBodySource(): Fighter | null {
    if (!['throw_up_fly', 'throw_up_bounce', 'throw_down_slam'].includes(this.airborneScript)) return null;
    return this.pendingThrowAttacker ?? this.airborneScriptSource;
  }

  private updateThrowBodyHits(): void {
    const attacker = this.getThrowBodySource();
    if (!attacker) return;
    const ownBox = this.boxToWorld(this.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
    for (const target of this.getActiveTargets()) {
      if (target === attacker) continue;
      const key = String(target.id);
      if (this.hitTargets.has(key)) continue;
      const tb = target.boxToWorld(target.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
      if (!boxesOverlap(ownBox, tb)) continue;
      this.hitTargets.add(key);
      target.attackChainCount = 0;
      target.attackChainTimeout = 0;
      target.receiveHit(this.getBumpedDamage(attacker), attacker, 'touch_hit_fly');
    }
  }

  private updateWeakRunAttackHits(): void {
    if (this.currentState !== 'weak_run_attack') return;
    const ownBox = this.boxToWorld(this.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
    for (const target of this.getActiveTargets()) {
      const key = String(target.id);
      if (this.hitTargets.has(key)) continue;
      const dx = target.groundX - this.groundX;
      if (this.facing < 0 && dx > -10) continue;
      if (this.facing > 0 && dx < 10) continue;
      const tb = target.boxToWorld(target.currentFrameData.hit_box ?? DEFAULT_HIT_BOX, false);
      if (!boxesOverlap(ownBox, tb)) continue;
      this.hitTargets.add(key);
      this.applyShortHitFly(null, '', -this.facing);
      this.attackChainCount = 0;
      if (target.facing === this.facing && target.canReceiveAttackEffect()) target.applyBePush();
      else target.applyShortHitFly(this, '');
      target.attackChainCount = 0;
      const bumpDmg = this.getBumpedDamage(this);
      target.dealDirectDamageFrom(this, bumpDmg);
      this.dealDirectDamageFrom(target, bumpDmg);
      this.hitTargets.clear();
      this.specialStateTimer = 0;
      break;
    }
  }

  private updateBeLiftRecovery(): void {
    if (this.beLiftStandTimer > 0) return;
    if (!this.linkedFighter) {
      this.beLiftStandTimer = 0;
      if (this.isBeLiftProneState()) this.startStand();
      return;
    }
    if (!this.isBeLiftState() || !this.isBeLiftProneState()) {
      this.beLiftStandTimer = 0;
      return;
    }
    this.startBeLiftStand();
  }

  private updateBeThrowRecovery(): void {
    if (this.beThrowStandTimer > 0) return;
    if (!['lying', 'lying_hit', 'tummy', 'tummy_hit'].includes(this.currentState)) {
      this.beThrowStandTimer = 0;
      return;
    }
    if (this.currentState === 'lying_hit' || this.currentState === 'tummy_hit') return;
    if (this.pendingThrowAttacker || this.getThrowBodySource()) return;
    this.beThrowStandTimer = 0;
    this.startStand();
  }

  private applyNormalEffect(attacker: Fighter | null): void {
    if (attacker && ['a_attack', 'b_attack', 'mach_a_attack', 'mach_b_attack'].includes(this.currentState) && attacker.facing === this.facing) {
      this.attackChainCount = 0;
      this.attackChainTimeout = 0;
      this.applyBePush();
      return;
    }
    this.attackChainCount += 1;
    this.attackChainTimeout = 2.0;
    this.applyBasicHit(attacker);
  }

  private applyNormal2Effect(attacker: Fighter | null): void {
    if (!this.canReceiveAttackEffect()) {
      this.applyBasicHit(attacker);
      return;
    }
    if (this.attackChainCount >= ATTACK_CHAIN_REST_THRESHOLD || this.currentState === 'rest') {
      this.attackChainCount = 0;
      this.attackChainTimeout = 0;
      if (this.linkedFighter) {
        this.cancelLinkedCombatState();
        this.breakLinks();
      }
      this.applyShortHitFly(attacker, '');
      return;
    }
    this.attackChainCount += 1;
    this.attackChainTimeout = SHORT_REST_TIME;
    this.applyBasicHit(attacker);
  }

  private applyBasicHit(attacker: Fighter | null): void {
    this.pendingLandingState = '';
    if (this.currentState === 'be_lift_lying' || this.currentState === 'be_lift_lying_hit') {
      this.attackChainCount = 0;
      this.lockAction = true;
      this.lockMotion = true;
      this.setState('be_lift_lying_hit', true);
      return;
    }
    if (this.currentState === 'lying' || this.currentState === 'lying_hit') {
      this.attackChainCount = 0;
      this.lockAction = true;
      this.lockMotion = true;
      this.setState('lying_hit', true);
      this.downedTimer = Math.max(this.downedTimer, 0.18);
      return;
    }
    if (this.currentState === 'be_lift_tummy' || this.currentState === 'be_lift_tummy_hit') {
      this.attackChainCount = 0;
      this.lockAction = true;
      this.lockMotion = true;
      this.setState('be_lift_tummy_hit', true);
      return;
    }
    if (this.isTummyState()) {
      this.attackChainCount = 0;
      this.lockAction = true;
      this.lockMotion = true;
      this.setState('tummy_hit', true);
      this.downedTimer = Math.max(this.downedTimer, 0.18);
      return;
    }
    if (['f_roll', 'b_roll', 'hit_fly', 'hit_fly_fall', 'be_push', 'defense', 'solid_defense', 'be_lift_defense', 'be_lift_solid_defense'].includes(this.currentState)) {
      this.attackChainCount = 0;
      return;
    }
    this.vx = (attacker ? attacker.facing : this.facing) * 80;
    this.vy = 0;
    this.hitstun = HITSTUN_TIME;
    this.lockAction = true;
    this.lockMotion = true;
    this.setState('hit', true);
  }

  private reduceAttackSourceSpeed(attacker: Fighter | null, ratio = 0.5): void {
    if (!attacker) return;
    if ((attacker.vx > 0 && attacker.facing > 0) || (attacker.vx < 0 && attacker.facing < 0)) {
      attacker.vx *= ratio;
    }
  }

  private applyAttackEffectBuffer(speed: number): void {
    this.attackChainCount = 0;
    this.attackChainTimeout = 0;
    this.pendingLandingState = '';
    this.lockAction = true;
    this.lockMotion = true;
    this.bufferUnlockAfterMotion = true;
    this.specialStateTimer = Math.max(Math.abs(speed) / 500, 0.12);
    if (this.currentState === 'lying' || this.currentState === 'lying_hit') this.setState('lying_hit', true);
    else if (this.currentState === 'tummy' || this.currentState === 'tummy_hit') this.setState('tummy_hit', true);
    else if (this.currentState === 'be_lift_lying' || this.currentState === 'be_lift_lying_hit') this.setState('be_lift_lying_hit', true);
    else if (this.currentState === 'be_lift_tummy' || this.currentState === 'be_lift_tummy_hit') this.setState('be_lift_tummy_hit', true);
    this.vx = speed;
    this.vy = 0;
    this.hitstun = 0;
  }

  private applyBePush(): void {
    this.cancelStateAtLift();
    this.cancelLinkedCombatState();
    this.breakLinks();
    this.clearAirborneSkillState();
    this.lockAction = true;
    this.lockMotion = true;
    this.pendingLandingState = 'f_roll';
    this.stateScriptTimer = 0.08;
    this.specialStateTimer = 0.08;
    this.airborneScript = 'be_push_bounce_1';
    this.airborneScriptSource = null;
    this.vx = this.facing * XSPEED_BE_PUSH;
    this.vy = 0;
    this.vz = ZSPEED_BE_PUSH;
    this.zHeight = Math.max(this.zHeight, 1);
    this.setState('be_push', true);
  }

  private applyShortHitFly(attacker: Fighter | null, landState: string, forcedFacing = 0): void {
    if (!this.canReceiveAttackEffect()) {
      const bf = forcedFacing !== 0 ? forcedFacing : attacker ? attacker.facing : this.facing;
      this.applyAttackEffectBuffer(bf * XSPEED_HIT_FLY * 0.5 + this.vx);
      return;
    }
    this.cancelStateAtLift();
    this.cancelLinkedCombatState();
    this.breakLinks();
    this.clearAirborneSkillState();
    this.lockAction = true;
    this.lockMotion = true;
    this.attackChainCount = 0;
    this.attackChainTimeout = 0;
    this.pendingLandingState = landState;
    const hf = forcedFacing !== 0 ? forcedFacing : attacker ? attacker.facing : this.facing;
    if (forcedFacing === 0 && attacker) this.reduceAttackSourceSpeed(attacker);
    this.vx = hf * XSPEED_HIT_FLY;
    this.vy = 0;
    this.vz = ZSPEED_HIT_FLY;
    this.zHeight = Math.max(this.zHeight, 1);
    this.setState('hit_fly', true);
  }

  private applyTouchHitFly(attacker: Fighter | null): void {
    let hf = this.facing;
    if (attacker) {
      this.reduceAttackSourceSpeed(attacker);
      const dx = attacker.groundX - this.groundX;
      hf = dx > 5 ? -1 : dx < -5 ? 1 : -this.facing;
    }
    this.applyShortHitFly(attacker, '', hf);
  }

  private applyLongHitFly(attacker: Fighter | null): void {
    if (!this.canReceiveAttackEffect()) {
      const hf = attacker ? attacker.facing : this.facing;
      this.applyAttackEffectBuffer(hf * XSPEED_X_HIT_FLY * 0.5 + this.vx);
      return;
    }
    this.cancelStateAtLift();
    this.cancelLinkedCombatState();
    this.breakLinks();
    this.clearAirborneSkillState();
    let skipReduce = false;
    if (attacker && attacker.currentAttackName === 'spinhit' && attacker.hasSkill('tornado_attack')) {
      attacker.startSecondSpinhit();
      skipReduce = true;
    }
    if (!skipReduce) this.reduceAttackSourceSpeed(attacker);
    this.lockAction = true;
    this.lockMotion = true;
    this.attackChainCount = 0;
    this.attackChainTimeout = 0;
    this.pendingLandingState = '';
    const hf = attacker ? attacker.facing : this.facing;
    this.vx = hf * XSPEED_X_HIT_FLY;
    this.vy = 0;
    this.vz = ZSPEED_XB_HIT_FLY;
    this.airborneScript = '';
    if (this.facing !== hf) {
      this.vz = ZSPEED_XF_HIT_FLY;
      this.airborneScript = 'long_hit_fly_front';
    }
    this.zHeight = Math.max(this.zHeight, 1);
    this.setState('hit_fly', true);
  }

  private applyBumpToFly(attacker: Fighter | null): void {
    if (this.currentState === 'catch_skill_fa' && this.skillTarget === attacker) return;
    if (!this.canReceiveAttackEffect()) {
      this.applyAttackEffectBuffer(this.vx + (attacker ? attacker.vx : 0));
      return;
    }
    this.reduceAttackSourceSpeed(attacker);
    const roll = attacker && attacker.facing === this.facing ? 'f_roll' : 'b_roll';
    this.cancelStateAtLift();
    this.cancelLinkedCombatState();
    this.breakLinks();
    this.clearAirborneSkillState();
    this.lockAction = true;
    this.lockMotion = true;
    this.attackChainCount = 0;
    this.attackChainTimeout = 0;
    this.pendingLandingState = roll;
    const hf = attacker ? attacker.facing : this.facing;
    this.vx = hf * XSPEED_S_HIT_FLY;
    this.vy = 0;
    this.vz = ZSPEED_S_HIT_FLY;
    this.zHeight = Math.max(this.zHeight, 1);
    this.setState('hit_fly', true);
  }

  private startRollState(stateName: string): void {
    this.pendingLandingState = '';
    this.lockAction = true;
    this.lockMotion = true;
    this.stateScriptTimer = 0.2;
    this.vy = 0;
    if (Math.abs(this.vx) <= 1) this.vx = this.facing;
    if (stateName === 'f_roll' && Math.abs(this.vx) > 1) this.facing = Math.sign(this.vx);
    this.setState(stateName, true);
  }

  private canReceiveAttackEffect(): boolean {
    return ![
      'lying',
      'lying_hit',
      'tummy',
      'tummy_hit',
      'f_roll',
      'b_roll',
      'hit_fly',
      'hit_fly_fall',
      'defense',
      'solid_defense',
      'be_push',
    ].includes(this.currentState);
  }

  private speedScale(): number {
    return (this.role.stats.speed || 100) / 100;
  }

  private resetAttackControls(): void {
    this.ctrlA = false;
    this.ctrlB = false;
    this.ctrlJump = false;
    this.bufATimer = 0;
    this.bufBTimer = 0;
    this.bufJumpTimer = 0;
  }

  private resetTransientControls(): void {
    this.resetAttackControls();
    if (!this.ctrlLeft && !this.ctrlRight) this.ctrlRun = false;
  }

  private clearAirborneSkillState(): void {
    this.roleSkillEventFrame = -1;
    this.roleSkillTimer = 0;
    this.airborneScript = '';
    this.airborneScriptSource = null;
  }
}

function boxesOverlap(a: WorldBox, b: WorldBox): boolean {
  return (
    a.minX - HITBOX_EXPAND_X < b.maxX &&
    a.maxX + HITBOX_EXPAND_X > b.minX &&
    a.minY - HITBOX_EXPAND_Y < b.maxY &&
    a.maxY + HITBOX_EXPAND_Y > b.minY &&
    a.minZ - HITBOX_EXPAND_Z < b.maxZ &&
    a.maxZ + HITBOX_EXPAND_Z > b.minZ
  );
}
