extends Node2D
class_name Fighter

signal hp_changed(current_hp: int, max_hp: int)
signal defeated(fighter: Fighter)

const GRAVITY: float = 1500.0
const JUMP_SPEED: float = 500.0
const WALK_X_SPEED: float = 80.0
const WALK_Y_SPEED: float = 40.0
const RUN_SPEED: float = 300.0
const FLOOR_FRICTION: float = 2200.0
const AIR_FRICTION: float = 180.0
const DOUBLE_TAP_WINDOW: float = 0.25
const READY_TIME: float = 0.18
const DOWNED_TIME: float = 0.9
const LANDED_INPUT_TIME: float = 0.18
const HITSTUN_TIME: float = 0.28
const ATTACK_FALLBACK_X: float = 78.0
const ATTACK_FALLBACK_Y: float = 26.0
const ATTACK_FALLBACK_Z: float = 52.0
const HITBOX_EXPAND_X: float = 8.0
const HITBOX_EXPAND_Y: float = 6.0
const HITBOX_EXPAND_Z: float = 8.0
const XSPEED_SPINHIT: float = 600.0
const ZSPEED_SPINHIT: float = 200.0
const ZACC_SPINHIT: float = 550.0
const XSPEED_SPINHIT_2: float = 300.0
const ZSPEED_SPINHIT_2: float = 550.0
const ZACC_SPINHIT_2: float = 1000.0
const XSPEED_BOMBKICK: float = 800.0
const ZSPEED_BOMBKICK: float = 200.0
const ZACC_BOMBKICK: float = 800.0

const BASE_SKILLS: Array[String] = [
	"a_finalblow",
	"b_finalblow",
	"defense",
	"a_attack",
	"b_attack",
	"jump",
	"jump_a_attack",
	"jump_b_attack",
	"sprint_a_attack",
	"sprint_b_attack",
	"sprint_jump_a_attack",
	"sprint_jump_b_attack",
	"a_lift",
	"b_lift",
	"a_throw",
	"b_throw",
	"jump_elbow",
	"jump_tread",
	"ride",
	"ride_a_attack",
	"ride_b_attack",
	"catch",
	"push",
]

const NORMAL_ATTACK_STATES := [
	"ready",
	"stance",
	"walk",
	"defense",
	"solid_defense",
	"leftrun",
	"rightrun",
	"jump_done",
]

const AIR_ATTACK_STATES := [
	"jump",
	"sjump",
	"fall",
	"ride_jump",
	"jsquat",
	"ssquat",
	"aj_attack",
	"bj_attack",
	"maj_attack",
	"mbj_attack",
	"asj_attack",
	"bsj_attack",
	"spinhit",
	"kick",
	"big_elbow",
	"guillotine",
	"bombkick",
	"lift_jump",
	"lift_fall",
]

const DEFENSE_STATES := [
	"defense",
	"solid_defense",
]

const STATE_ACTION_MAP := {
	"start": "start",
	"lying_dying": "lying_dying",
	"tummy_dying": "tummy_dying",
	"ready": "ready",
	"be_lift_stance": "stance",
	"stance": "stance",
	"walk": "walk",
	"leftrun": "run",
	"rightrun": "run",
	"defense": "defense",
	"be_lift_defense": "defense",
	"solid_defense": "solid_defense",
	"be_lift_solid_defense": "solid_defense",
	"a_attack": "a_attack",
	"be_lift_a_attack": "a_attack",
	"b_attack": "b_attack",
	"be_lift_b_attack": "b_attack",
	"mach_a_attack": "mach_a_attack",
	"be_lift_mach_a_attack": "mach_a_attack",
	"mach_b_attack": "mach_b_attack",
	"be_lift_mach_b_attack": "mach_b_attack",
	"as_attack": "as_attack",
	"bs_attack": "bs_attack",
	"asj_attack": "asj_attack",
	"bsj_attack": "bsj_attack",
	"aj_attack": "aj_attack",
	"bj_attack": "bj_attack",
	"maj_attack": "jump_mach_a_attack",
	"mbj_attack": "jump_mach_b_attack",
	"final_blow": "final_blow",
	"squat": "squat",
	"be_lift_squat": "squat",
	"lift_squat": "squat",
	"jump_done": "squat",
	"jump": "jump",
	"sjump": "jump",
	"fall": "fall",
	"ride_jump": "fall",
	"jsquat": "squat",
	"ssquat": "squat",
	"hit": "hit",
	"hit_fly": "hit_fly",
	"hit_fly_fall": "hit_fly_fall",
	"lying": "lying",
	"be_lift_lying": "lying",
	"lying_hit": "lying_hit",
	"be_lift_lying_hit": "lying_hit",
	"tummy_hit_fly": "tummy_hit_fly",
	"tummy": "tummy",
	"be_lift_tummy": "tummy",
	"tummy_hit": "tummy_hit",
	"be_lift_tummy_hit": "tummy_hit",
	"rest": "rest",
	"roll_down": "roll_down",
	"roll_up": "roll_up",
	"f_roll": "f_roll",
	"b_roll": "b_roll",
	"kick": "kick",
	"spinhit": "spinhit",
	"bombkick": "bombkick",
	"mach_stomp": "mach_stomp",
	"jump_elbow": "jump_elbow",
	"jump_stomp": "jump_stomp",
	"big_elbow": "jump_elbow",
	"guillotine": "guillotine",
	"weak_run": "weak_run",
	"weak_run_attack": "weak_run",
	"catch": "catch",
	"be_catch": "be_catch",
	"back_be_catch": "back_be_catch",
	"catch_skill_fa": "catch_skill_fa",
	"catch_skill_ba": "catch_skill_ba",
	"catch_skill_bb": "catch_skill_bb",
	"catch_skill_fb": "catch_skill_fb",
	"be_push": "be_push",
	"half_lying": "half_lying",
	"half_stance": "half_stance",
	"throw": "throw",
	"lift_stance": "lift_stance",
	"lift_walk": "lift_walk",
	"lift_run": "lift_run",
	"lift_jump": "lift_jump",
	"lift_fall": "lift_fall",
	"ride": "ride",
	"ride_attack": "ride_attack",
}

@onready var shadow: Sprite2D = $Shadow
@onready var visual: Sprite2D = $Visual

var control_mode: String = "human"
var control_prefix: String = "p1"
var role_data: Dictionary = {}
var actions: Dictionary = {}
var opponents: Array[Fighter] = []
var battle_rect: Rect2 = Rect2(0.0, 0.0, 1240.0, 242.0)
var ground_position: Vector2 = Vector2.ZERO
var velocity: Vector3 = Vector3.ZERO
var z_height: float = 0.0
var facing: int = 1

var current_state: String = "stance"
var current_action: String = "stance"
var current_frames: Array = []
var current_frame_index: int = 0
var current_frame_elapsed: float = 0.0
var current_frame_data: Dictionary = {}
var current_attack_name: String = ""
var pending_state_on_descend: String = ""
var linked_fighter: Fighter = null
var skill_target: Fighter = null
var link_mode: String = ""
var catch_hold_timer: float = 0.0

var lock_action: bool = false
var lock_motion: bool = false
var hitstun: float = 0.0
var invulnerable_time: float = 0.0
var ready_timer: float = 0.0
var downed_timer: float = 0.0
var rest_timer: float = 0.0
var special_state_timer: float = 0.0
var landed_recent: float = 0.0
var sprint_attack_decel: float = 0.0
var sprint_recovery_timer: float = 0.0
var hp: int = 1
var max_hp: int = 1

var texture_cache: Dictionary = {}
var hit_targets: Dictionary = {}
var enabled_skills: Dictionary = {}
var rng: RandomNumberGenerator = RandomNumberGenerator.new()

var control_run: bool = false
var control_left_motion: bool = false
var control_right_motion: bool = false
var control_up_motion: bool = false
var control_down_motion: bool = false
var control_a_attack: bool = false
var control_b_attack: bool = false
var control_jump: bool = false
var control_defense: bool = false

var last_left_tap: float = -10.0
var last_right_tap: float = -10.0
var elapsed_time: float = 0.0

var ai_timer: float = 0.0
var ai_action: String = "observe"


func _ready() -> void:
	rng.randomize()
	shadow.texture = load("res://assets/extracted/main/shadow.png") as Texture2D
	shadow.position = Vector2(0.0, -4.0)
	shadow.z_index = -1


func setup(config: Dictionary, stage_rect: Rect2, mode: String, prefix: String) -> void:
	role_data = config
	actions = config.get("actions", {})
	control_mode = mode
	control_prefix = prefix
	battle_rect = stage_rect
	max_hp = int(role_data.get("stats", {}).get("max_hp", 1000))
	hp = max_hp
	_init_skills()
	_set_state(String(role_data.get("default_action", "stance")), true)
	hp_changed.emit(hp, max_hp)


func set_spawn_position(world_position: Vector2) -> void:
	ground_position = world_position
	_sync_scene_position()


func set_opponents(values: Array[Fighter]) -> void:
	opponents = values


func get_hp_ratio() -> float:
	if max_hp <= 0:
		return 0.0
	return float(hp) / float(max_hp)


func is_defeated() -> bool:
	return hp <= 0


func _physics_process(delta: float) -> void:
	if actions.is_empty():
		return
	elapsed_time += delta
	hitstun = maxf(hitstun - delta, 0.0)
	invulnerable_time = maxf(invulnerable_time - delta, 0.0)
	ready_timer = maxf(ready_timer - delta, 0.0)
	downed_timer = maxf(downed_timer - delta, 0.0)
	rest_timer = maxf(rest_timer - delta, 0.0)
	special_state_timer = maxf(special_state_timer - delta, 0.0)
	landed_recent = maxf(landed_recent - delta, 0.0)
	sprint_recovery_timer = maxf(sprint_recovery_timer - delta, 0.0)
	ai_timer = maxf(ai_timer - delta, 0.0)
	catch_hold_timer = maxf(catch_hold_timer - delta, 0.0)

	if is_defeated():
		_update_animation(delta)
		_simulate_vertical(delta)
		_sync_scene_position()
		return

	if link_mode.begins_with("target_"):
		_update_animation(delta)
		_sync_scene_position()
		return

	if control_mode == "cpu":
		_update_ai()
	else:
		_sync_key_control()

	_update_facing()
	_sync_data()
	_update_motion(delta)
	_update_sprint_attack_state()
	_update_special_state()
	_simulate_vertical(delta)
	_update_linked_state(delta)
	_update_animation(delta)
	if _frame_has_attack_box():
		_try_attack()
	_sync_scene_position()

	if downed_timer <= 0.0 and current_state == "lying" and not is_defeated():
		_start_rest()
	if rest_timer <= 0.0 and current_state == "rest" and not is_defeated():
		_set_ready()
	if catch_hold_timer <= 0.0 and current_state == "catch" and linked_fighter != null:
		_release_catch(true)


func _init_skills() -> void:
	enabled_skills.clear()
	for skill_id in BASE_SKILLS:
		enabled_skills[skill_id] = true
	var role_skills: Array = role_data.get("skills", [])
	for entry in role_skills:
		var skill_name: String = String(entry)
		enabled_skills[skill_name] = true
		if skill_name == "mach_a_attack":
			enabled_skills["jump_mach_a_attack"] = true
		elif skill_name == "mach_b_attack":
			enabled_skills["jump_mach_b_attack"] = true
	match String(role_data.get("player_type", "")):
		"fighter":
			enabled_skills["hug_front_put"] = true
			enabled_skills["hug_back_put"] = true
		"martial_artist":
			enabled_skills["elbow"] = true
			enabled_skills["kneehit"] = true
		"kung_fu":
			enabled_skills["hug_jump"] = true
			enabled_skills["lift_jump"] = true
		"judo_master":
			enabled_skills["judo"] = true
			enabled_skills["back_judo"] = true
		"tiger":
			enabled_skills["spin_drill"] = true


func _sync_key_control() -> void:
	control_left_motion = Input.is_action_pressed("%s_left" % control_prefix)
	control_right_motion = Input.is_action_pressed("%s_right" % control_prefix)
	control_up_motion = Input.is_action_pressed("%s_up" % control_prefix)
	control_down_motion = Input.is_action_pressed("%s_down" % control_prefix)
	control_defense = Input.is_action_pressed("%s_defend" % control_prefix)

	var now: float = elapsed_time
	if Input.is_action_just_pressed("%s_left" % control_prefix):
		if sprint_recovery_timer <= 0.0 and now - last_left_tap <= DOUBLE_TAP_WINDOW:
			control_run = true
		last_left_tap = now
	if Input.is_action_just_pressed("%s_right" % control_prefix):
		if sprint_recovery_timer <= 0.0 and now - last_right_tap <= DOUBLE_TAP_WINDOW:
			control_run = true
		last_right_tap = now

	control_a_attack = Input.is_action_just_pressed("%s_attack_a" % control_prefix)
	control_b_attack = Input.is_action_just_pressed("%s_attack_b" % control_prefix)
	control_jump = Input.is_action_just_pressed("%s_jump" % control_prefix)

	if not control_left_motion and not control_right_motion and not ["leftrun", "rightrun", "sjump", "ssquat", "as_attack", "bs_attack"].has(current_state):
		control_run = false
	elif sprint_recovery_timer > 0.0:
		control_run = false


func _update_ai() -> void:
	control_left_motion = false
	control_right_motion = false
	control_up_motion = false
	control_down_motion = false
	control_a_attack = false
	control_b_attack = false
	control_jump = false
	control_defense = false

	var target: Fighter = _get_primary_target()
	if target == null or is_defeated():
		control_run = false
		return

	var dx: float = target.ground_position.x - ground_position.x
	var dy: float = target.ground_position.y - ground_position.y
	var abs_dx: float = absf(dx)
	var abs_dy: float = absf(dy)
	var on_same_lane: bool = abs_dy <= 22.0
	var attack_close: bool = abs_dx <= 92.0 and abs_dy <= 30.0
	var sprint_close: bool = abs_dx <= 132.0 and abs_dy <= 30.0

	if current_state == "catch" and linked_fighter != null:
		if _has_skill("hug_front_put") or _has_skill("elbow") or _has_skill("hug_jump") or _has_skill("judo") or _has_skill("spin_drill"):
			control_a_attack = true
		elif _has_skill("hug_back_put") or _has_skill("kneehit") or _has_skill("lift_jump") or _has_skill("back_judo"):
			control_a_attack = true
		else:
			control_b_attack = true
		return
	if _is_in_lift_state() and linked_fighter != null and ai_timer <= 0.0:
		if rng.randf() > 0.5:
			control_a_attack = true
		else:
			control_b_attack = true
		return
	if current_state == "ride" and linked_fighter != null and ai_timer <= 0.0:
		if rng.randf() > 0.35:
			control_a_attack = true
		else:
			control_b_attack = true
		return

	if target.current_state == "rest" and attack_close:
		_set_ai_horizontal(dx)
		return
	if ["lying", "lying_hit", "rest"].has(target.current_state) and attack_close and ai_timer <= 0.0:
		if rng.randf() > 0.55:
			control_a_attack = true
		else:
			control_up_motion = true
		return

	if current_state in ["sjump", "ssquat"]:
		if _has_skill("jump_spinkick") and attack_close and rng.randf() > 0.7:
			control_down_motion = true
		elif attack_close:
			if _has_skill("jump_mach_a_attack") and rng.randf() > 0.62:
				control_a_attack = true
			elif _has_skill("jump_mach_b_attack") and rng.randf() > 0.62:
				control_b_attack = true
			elif rng.randf() > 0.5:
				control_a_attack = true
			else:
				control_b_attack = true
		return

	if current_state == "jump_done" and attack_close:
		if _has_skill("spinhit") and rng.randf() > 0.45:
			control_a_attack = true
		elif _has_skill("bombkick"):
			control_b_attack = true
		_set_ai_horizontal(dx)
		return

	if velocity.z < -10.0 and attack_close:
		if _has_skill("big_elbow") and rng.randf() > 0.6:
			control_a_attack = true
			return
		if _has_skill("guillotine") and rng.randf() > 0.6:
			control_b_attack = true
			return

	if target.current_state in ["a_attack", "b_attack", "mach_a_attack", "mach_b_attack", "as_attack", "bs_attack"] and attack_close and rng.randf() > 0.72:
		control_defense = true
		return

	if attack_close and ai_timer <= 0.0:
		if _has_skill("mach_a_attack") and rng.randf() > 0.68:
			control_a_attack = true
		elif _has_skill("mach_b_attack") and rng.randf() > 0.68:
			control_b_attack = true
		elif rng.randf() > 0.46:
			control_a_attack = true
		else:
			control_b_attack = true
		_set_ai_horizontal(dx)
		ai_timer = rng.randf_range(0.12, 0.24)
		return

	if sprint_close and on_same_lane and ai_timer <= 0.0:
		if abs_dx > 74.0:
			control_run = true
			_set_ai_horizontal(dx)
			if rng.randf() > 0.78:
				if _has_skill("sprint_jump_b_attack") and rng.randf() > 0.55:
					control_jump = true
					ai_timer = 0.12
				elif rng.randf() > 0.5:
					control_a_attack = true
					ai_timer = 0.14
				else:
					control_b_attack = true
					ai_timer = 0.14
			return

	if abs_dx > 110.0:
		control_run = true
		ai_action = "run_close"
	else:
		control_run = false
		ai_action = "walk_close"
	_set_ai_horizontal(dx)
	_set_ai_vertical(dy)

	if _has_skill("bombkick") and landed_recent > 0.0 and rng.randf() > 0.75:
		control_b_attack = true
	elif _has_skill("spinhit") and landed_recent > 0.0 and rng.randf() > 0.75:
		control_a_attack = true
	elif abs_dx > 84.0 and abs_dx < 150.0 and on_same_lane and rng.randf() > 0.9:
		control_jump = true


func _set_ai_horizontal(dx: float) -> void:
	control_left_motion = false
	control_right_motion = false
	if dx < -8.0:
		control_left_motion = true
	elif dx > 8.0:
		control_right_motion = true


func _set_ai_vertical(dy: float) -> void:
	control_up_motion = false
	control_down_motion = false
	if dy < -14.0:
		control_up_motion = true
	elif dy > 14.0:
		control_down_motion = true


func _update_facing() -> void:
	var target: Fighter = _get_primary_target()
	if control_mode == "cpu" and target != null and absf(target.ground_position.x - ground_position.x) > 8.0 and not lock_action:
		facing = 1 if target.ground_position.x >= ground_position.x else -1
		return
	if control_left_motion and not lock_action:
		facing = -1
	elif control_right_motion and not lock_action:
		facing = 1


func _sync_data() -> void:
	var stop_xmotion: bool = false
	var stop_ymotion: bool = false

	if control_left_motion:
		_set_left_motion()
	else:
		if control_right_motion:
			_set_right_motion()
		else:
			stop_xmotion = true
			if current_state in ["leftrun", "rightrun"]:
				_stop_run()
			else:
				_stop_x_walk()

	if control_up_motion:
		_set_up_motion()
	else:
		if control_down_motion:
			_set_down_motion()
		else:
			stop_ymotion = true
			if current_state in ["leftrun", "rightrun", "walk", "ready", "stance", "defense", "solid_defense"]:
				_stop_y_motion()

	if stop_xmotion and stop_ymotion and current_state == "walk":
		_set_state("stance")

	if not _has_any_control() and not DEFENSE_STATES.has(current_state):
		_reset_transient_controls()
		return

	var skill_name: String = _find_runnable_skill()
	if not skill_name.is_empty():
		_run_skill(skill_name)
		_reset_attack_controls()
		return

	_reset_attack_controls()
	if current_state in DEFENSE_STATES and not lock_action and not control_defense:
		lock_motion = false
		_set_ready()


func _set_left_motion() -> void:
	if lock_motion:
		if current_state in ["jump", "sjump", "fall", "ride_jump", "squat", "ssquat", "jump_done", "hit_fly", "hit_fly_fall", "lift_jump", "lift_fall"]:
			facing = -1
		elif current_state == "catch" and linked_fighter != null and linked_fighter.current_state == "back_be_catch":
			facing = -1
			linked_fighter.facing = -1
			_update_catch_alignment()
		return
	var walk_speed: float = WALK_X_SPEED * _speed_scale()
	var run_speed: float = RUN_SPEED * _speed_scale()
	match current_state:
		"lift_stance", "lift_walk":
			facing = -1
			velocity.x = -run_speed if control_run else -walk_speed
			_set_state("lift_run" if control_run else "lift_walk")
		"ready", "stance", "defense", "solid_defense", "walk":
			facing = -1
			velocity.x = -run_speed if control_run else -walk_speed
			if control_run:
				_set_state("leftrun")
			else:
				_set_state("walk")
		"leftrun":
			velocity.x = -run_speed
		"rightrun":
			_stop_run()
		_:
			if z_height > 0.0:
				facing = -1


func _set_right_motion() -> void:
	if lock_motion:
		if current_state in ["jump", "sjump", "fall", "ride_jump", "squat", "ssquat", "jump_done", "hit_fly", "hit_fly_fall", "lift_jump", "lift_fall"]:
			facing = 1
		elif current_state == "catch" and linked_fighter != null and linked_fighter.current_state == "back_be_catch":
			facing = 1
			linked_fighter.facing = 1
			_update_catch_alignment()
		return
	var walk_speed: float = WALK_X_SPEED * _speed_scale()
	var run_speed: float = RUN_SPEED * _speed_scale()
	match current_state:
		"lift_stance", "lift_walk":
			facing = 1
			velocity.x = run_speed if control_run else walk_speed
			_set_state("lift_run" if control_run else "lift_walk")
		"ready", "stance", "defense", "solid_defense", "walk":
			facing = 1
			velocity.x = run_speed if control_run else walk_speed
			if control_run:
				_set_state("rightrun")
			else:
				_set_state("walk")
		"rightrun":
			velocity.x = run_speed
		"leftrun":
			_stop_run()
		_:
			if z_height > 0.0:
				facing = 1


func _set_up_motion() -> void:
	if lock_motion:
		return
	match current_state:
		"lift_stance", "lift_walk", "lift_run":
			_set_state("lift_walk")
		"ready", "stance", "defense", "solid_defense":
			_set_state("walk")
		"walk", "leftrun", "rightrun":
			pass
		_:
			return
	velocity.y = -WALK_Y_SPEED * _speed_scale()


func _set_down_motion() -> void:
	if lock_motion:
		return
	match current_state:
		"lift_stance", "lift_walk", "lift_run":
			_set_state("lift_walk")
		"ready", "stance", "defense", "solid_defense":
			_set_state("walk")
		"walk", "leftrun", "rightrun":
			pass
		_:
			return
	velocity.y = WALK_Y_SPEED * _speed_scale()


func _stop_run() -> void:
	control_run = false
	lock_motion = false
	velocity.x = move_toward(velocity.x, 0.0, 250.0)
	_set_ready()


func _stop_x_walk() -> void:
	if lock_motion:
		return
	if current_state in ["leftrun", "rightrun", "as_attack", "bs_attack", "ssquat", "sjump"]:
		return
	velocity.x = 0.0


func _stop_y_motion() -> void:
	velocity.y = 0.0


func _has_any_control() -> bool:
	return (
		control_a_attack or control_b_attack or control_jump or control_defense or
		control_left_motion or control_right_motion or control_up_motion or control_down_motion
	)


func _find_runnable_skill() -> String:
	var utility_priority: Array[String] = [
		"hug_front_put",
		"hug_back_put",
		"elbow",
		"kneehit",
		"hug_jump",
		"lift_jump",
		"judo",
		"back_judo",
		"spin_drill",
		"a_throw",
		"b_throw",
		"ride_a_attack",
		"ride_b_attack",
		"a_lift",
		"b_lift",
		"push",
		"catch",
		"ride",
	]
	for skill_name in utility_priority:
		if _has_skill(skill_name) and _can_use_skill(skill_name):
			return skill_name

	var a_priority: Array[String] = [
		"mach_stomp",
		"jump_elbow",
		"a_finalblow",
		"spinhit",
		"sprint_a_attack",
		"sprint_jump_a_attack",
		"big_elbow",
		"jump_mach_a_attack",
		"jump_a_attack",
		"mach_a_attack",
		"a_attack",
	]
	for skill_name in a_priority:
		if _has_skill(skill_name) and _can_use_skill(skill_name):
			return skill_name

	var b_priority: Array[String] = [
		"jump_tread",
		"b_finalblow",
		"bombkick",
		"sprint_b_attack",
		"sprint_jump_b_attack",
		"guillotine",
		"jump_mach_b_attack",
		"jump_b_attack",
		"mach_b_attack",
		"b_attack",
	]
	for skill_name in b_priority:
		if _has_skill(skill_name) and _can_use_skill(skill_name):
			return skill_name

	if _has_skill("jump_spinkick") and _can_use_skill("jump_spinkick"):
		return "jump_spinkick"
	if _has_skill("jump") and _can_use_skill("jump"):
		return "jump"
	if _has_skill("defense") and _can_use_skill("defense"):
		return "defense"
	return ""


func _has_skill(skill_name: String) -> bool:
	return bool(enabled_skills.get(skill_name, false))


func _can_use_skill(skill_name: String) -> bool:
	match skill_name:
		"a_attack":
			return not lock_action and control_a_attack and _can_normal_attack()
		"b_attack":
			return not lock_action and control_b_attack and _can_normal_attack()
		"mach_a_attack":
			return not lock_action and control_a_attack and _can_normal_attack() and _has_action("mach_a_attack")
		"mach_b_attack":
			return not lock_action and control_b_attack and _can_normal_attack() and _has_action("mach_b_attack")
		"jump_a_attack":
			return not lock_action and control_a_attack and _can_jump_attack()
		"jump_b_attack":
			return not lock_action and control_b_attack and _can_jump_attack()
		"jump_mach_a_attack":
			return not lock_action and control_a_attack and _can_jump_attack() and _has_action("jump_mach_a_attack")
		"jump_mach_b_attack":
			return not lock_action and control_b_attack and _can_jump_attack() and _has_action("jump_mach_b_attack")
		"sprint_a_attack":
			return not lock_action and control_a_attack and _can_sprint_attack()
		"sprint_b_attack":
			return not lock_action and control_b_attack and _can_sprint_attack()
		"sprint_jump_a_attack":
			return not lock_action and control_a_attack and _can_sprint_jump_attack()
		"sprint_jump_b_attack":
			return not lock_action and control_b_attack and _can_sprint_jump_attack()
		"jump":
			return _can_jump()
		"defense":
			return not lock_action and control_defense and _can_normal_attack()
		"jump_elbow":
			return control_a_attack and _can_attack_ground() and _has_action("jump_elbow")
		"jump_tread":
			return control_b_attack and _can_attack_ground() and _has_action("jump_stomp")
		"mach_stomp":
			return control_a_attack and _can_attack_ground() and _has_action("mach_stomp")
		"a_finalblow", "b_finalblow":
			return _can_use_final_blow()
		"spinhit":
			return current_state == "jump_done" and control_a_attack and _has_action("spinhit")
		"bombkick":
			return current_state == "jump_done" and control_b_attack and _has_action("bombkick")
		"big_elbow":
			return control_a_attack and _can_use_descend_attack() and _has_action("jump_elbow")
		"guillotine":
			return control_b_attack and _can_use_descend_attack() and _has_action("guillotine")
		"jump_spinkick":
			return not lock_action and current_state in ["sjump", "ssquat"] and control_down_motion and _has_action("kick")
		"catch":
			return _can_use_catch()
		"ride":
			return _can_use_ride()
		"a_lift":
			return control_a_attack and _can_use_lift()
		"b_lift":
			return control_b_attack and _can_use_lift()
		"a_throw":
			return not lock_action and control_a_attack and _can_use_throw(false)
		"b_throw":
			return not lock_action and control_b_attack and _can_use_throw(true)
		"push":
			return current_state == "catch" and linked_fighter != null and control_b_attack
		"ride_a_attack":
			return current_state == "ride" and linked_fighter != null and control_a_attack and _can_attack_ride_target()
		"ride_b_attack":
			return current_state == "ride" and linked_fighter != null and control_b_attack and _can_attack_ride_target()
		"hug_front_put":
			return _can_use_role_catch_skill("hug_front_put", "front", true)
		"hug_back_put":
			return _can_use_role_catch_skill("hug_back_put", "back", false)
		"elbow":
			return _can_use_role_catch_skill("elbow", "front", true)
		"kneehit":
			return _can_use_role_catch_skill("kneehit", "back", false)
		"hug_jump":
			return _can_use_role_catch_skill("hug_jump", "front", true)
		"lift_jump":
			return _can_use_role_catch_skill("lift_jump", "back", false)
		"judo":
			return _can_use_role_catch_skill("judo", "front", true)
		"back_judo":
			return _can_use_role_catch_skill("back_judo", "back", false)
		"spin_drill":
			return _can_use_role_catch_skill("spin_drill", "front", true, true)
		_:
			return false


func _can_normal_attack() -> bool:
	if hitstun > 0.0 or current_state == "lying":
		return false
	return current_state in NORMAL_ATTACK_STATES


func _can_jump_attack() -> bool:
	return current_state in ["jump", "sjump", "jsquat", "ssquat"]


func _can_sprint_attack() -> bool:
	return current_state in ["leftrun", "rightrun"]


func _can_sprint_jump_attack() -> bool:
	return current_state in ["sjump", "ssquat"]


func _can_jump() -> bool:
	if not control_jump:
		return false
	match current_state:
		"walk", "stance", "ready", "leftrun", "rightrun", "as_attack", "bs_attack", "lift_stance", "lift_walk", "lift_run":
			return not lock_action
		_:
			return false


func _can_use_descend_attack() -> bool:
	return current_state in ["jump", "sjump", "jsquat", "ssquat"] and velocity.z < 0.0


func _can_attack_ground() -> bool:
	if not _can_normal_attack():
		return false
	var target: Fighter = _get_ground_target()
	if target == null:
		return false
	var dx: float = target.ground_position.x - ground_position.x
	if facing < 0 and dx >= 0.0:
		return false
	if facing > 0 and dx <= 0.0:
		return false
	return true


func _can_use_final_blow() -> bool:
	if lock_action or not _has_action("final_blow"):
		return false
	if not _can_normal_attack():
		return false
	return _get_action_target("final_blow", ["rest"]) != null


func _can_use_catch() -> bool:
	if lock_motion:
		return false
	if not (control_left_motion or control_right_motion):
		return false
	if not ["ready", "stance", "walk"].has(current_state):
		return false
	return _get_rest_target_in_front() != null


func _can_use_ride() -> bool:
	if lock_motion:
		return false
	if not (control_up_motion or control_down_motion):
		return false
	if not _can_normal_attack():
		return false
	return _get_ground_target() != null


func _can_use_lift() -> bool:
	if lock_action:
		return false
	if not _can_normal_attack():
		return false
	return _get_ground_target() != null


func _can_use_throw(_upward: bool) -> bool:
	if linked_fighter == null:
		return false
	if not ["lift_stance", "lift_walk", "lift_run"].has(current_state):
		return false
	return not linked_fighter.is_defeated()


func _can_attack_ride_target() -> bool:
	if linked_fighter == null:
		return false
	return ["lying", "lying_hit", "rest", "half_lying"].has(linked_fighter.current_state)


func _can_use_role_catch_skill(skill_name: String, side: String, allow_direct: bool, allow_both: bool = false) -> bool:
	if not control_a_attack:
		return false
	if current_state == "catch" and linked_fighter != null:
		if allow_both:
			return ["be_catch", "back_be_catch"].has(linked_fighter.current_state)
		if side == "front":
			return linked_fighter.current_state == "be_catch"
		return linked_fighter.current_state == "back_be_catch"
	if not allow_direct:
		return false
	return _get_rush_catch_target(skill_name) != null


func _run_skill(skill_name: String) -> void:
	match skill_name:
		"a_attack":
			_start_ground_attack("a_attack", "a_attack")
		"b_attack":
			_start_ground_attack("b_attack", "b_attack")
		"mach_a_attack":
			_start_ground_attack("mach_a_attack", "mach_a_attack")
		"mach_b_attack":
			_start_ground_attack("mach_b_attack", "mach_b_attack")
		"a_finalblow", "b_finalblow":
			_start_ground_attack("final_blow", "final_blow")
		"jump_a_attack":
			_start_air_attack("aj_attack", "jump_a_attack")
		"jump_b_attack":
			_start_air_attack("bj_attack", "jump_b_attack")
		"jump_mach_a_attack":
			_start_air_attack("maj_attack", "jump_mach_a_attack")
		"jump_mach_b_attack":
			_start_air_attack("mbj_attack", "jump_mach_b_attack")
		"sprint_a_attack":
			_start_sprint_attack("as_attack", "sprint_a_attack")
		"sprint_b_attack":
			_start_sprint_attack("bs_attack", "sprint_b_attack")
		"sprint_jump_a_attack":
			_start_air_attack("asj_attack", "sprint_jump_a_attack")
		"sprint_jump_b_attack":
			_start_air_attack("bsj_attack", "sprint_jump_b_attack")
		"jump":
			_start_jump()
		"defense":
			_start_defense()
		"jump_elbow":
			_start_ground_attack("jump_elbow", "jump_elbow")
		"jump_tread":
			_start_ground_attack("jump_stomp", "jump_stomp")
		"mach_stomp":
			_start_ground_attack("mach_stomp", "mach_stomp")
		"spinhit":
			_start_spinhit()
		"bombkick":
			_start_bombkick()
		"big_elbow":
			_start_descend_attack("big_elbow", "big_elbow")
		"guillotine":
			_start_descend_attack("guillotine", "guillotine")
		"jump_spinkick":
			_start_jump_spinkick()
		"catch":
			_start_catch()
		"ride":
			_start_ride()
		"a_lift":
			_start_lift()
		"b_lift":
			_start_lift()
		"a_throw":
			_start_throw(false)
		"b_throw":
			_start_throw(true)
		"push":
			_start_push()
		"ride_a_attack":
			_start_ride_attack(false)
		"ride_b_attack":
			_start_ride_attack(true)
		"hug_front_put":
			_start_role_catch_skill("hug_front_put", "front", "catch_skill_fa", "normal")
		"hug_back_put":
			_start_role_catch_skill("hug_back_put", "back", "catch_skill_ba", "long_fly")
		"elbow":
			_start_role_catch_skill("elbow", "front", "catch_skill_fa", "normal")
		"kneehit":
			_start_role_catch_skill("kneehit", "back", "catch_skill_ba", "long_fly")
		"hug_jump":
			_start_role_catch_skill("hug_jump", "front", "catch_skill_fa", "long_fly")
		"lift_jump":
			_start_role_catch_skill("lift_jump", "back", "catch_skill_ba", "long_fly")
		"judo":
			_start_role_catch_skill("judo", "front", "catch_skill_fa", "long_fly")
		"back_judo":
			_start_role_catch_skill("back_judo", "back", "catch_skill_ba", "long_fly")
		"spin_drill":
			_start_role_catch_skill("spin_drill", "front", "catch_skill_fa", "long_fly")
		_:
			pass


func _start_ground_attack(state_name: String, attack_name: String) -> void:
	current_attack_name = attack_name
	lock_action = true
	lock_motion = true
	_stop_x_walk()
	_stop_y_motion()
	_set_state(state_name, true)


func _start_air_attack(state_name: String, attack_name: String) -> void:
	current_attack_name = attack_name
	lock_action = true
	_set_state(state_name, true)


func _start_sprint_attack(state_name: String, attack_name: String) -> void:
	current_attack_name = attack_name
	lock_action = true
	lock_motion = true
	velocity.y = 0.0
	velocity.x = facing * RUN_SPEED * _speed_scale() * 1.15
	sprint_attack_decel = absf(velocity.x) * 1.5
	_set_state(state_name, true)


func _start_jump() -> void:
	control_jump = false
	current_attack_name = ""
	hit_targets.clear()
	if current_state in ["leftrun", "rightrun", "as_attack", "bs_attack"]:
		lock_motion = true
		lock_action = true
		_set_state("ssquat", true)
		velocity.z = JUMP_SPEED
		z_height = maxf(z_height, 1.0)
		return
	if _is_in_lift_state():
		lock_motion = true
		lock_action = false
		velocity.z = JUMP_SPEED
		z_height = maxf(z_height, 1.0)
		_set_state("lift_jump", true)
		return
	lock_motion = true
	lock_action = false
	velocity.z = JUMP_SPEED
	z_height = maxf(z_height, 1.0)
	_set_state("jump", true)


func _start_defense() -> void:
	current_attack_name = ""
	lock_motion = true
	_stop_x_walk()
	_stop_y_motion()
	if _has_skill("solid_defense") and _has_action("solid_defense"):
		_set_state("solid_defense", true)
	else:
		_set_state("defense", true)


func _start_spinhit() -> void:
	current_attack_name = "spinhit"
	lock_action = true
	lock_motion = true
	_set_state("spinhit", true)
	velocity.z = ZSPEED_SPINHIT
	if control_left_motion:
		velocity.x = -XSPEED_SPINHIT
		facing = -1
	elif control_right_motion:
		velocity.x = XSPEED_SPINHIT
		facing = 1
	else:
		velocity.x = float(facing) * XSPEED_SPINHIT
	velocity.y = 0.0


func _start_second_spinhit() -> void:
	current_attack_name = "tornado_attack"
	lock_action = true
	lock_motion = true
	_set_state("spinhit", true)
	velocity.z = ZSPEED_SPINHIT_2
	velocity.x = float(facing) * XSPEED_SPINHIT_2
	velocity.y = 0.0


func _start_bombkick() -> void:
	current_attack_name = "bombkick"
	lock_action = true
	lock_motion = true
	_set_state("bombkick", true)
	velocity.z = ZSPEED_BOMBKICK
	if control_left_motion:
		velocity.x = -XSPEED_BOMBKICK
		facing = -1
	elif control_right_motion:
		velocity.x = XSPEED_BOMBKICK
		facing = 1
	else:
		velocity.x = float(facing) * XSPEED_BOMBKICK
	velocity.y = 0.0


func _start_descend_attack(state_name: String, attack_name: String) -> void:
	current_attack_name = attack_name
	lock_action = true
	lock_motion = true
	_set_state(state_name, true)
	velocity.y = 0.0
	velocity.x = move_toward(velocity.x, 0.0, 80.0)


func _start_jump_spinkick() -> void:
	current_attack_name = "jump_spinkick"
	lock_action = true
	lock_motion = true
	velocity.z += JUMP_SPEED
	if velocity.z < JUMP_SPEED:
		velocity.z = JUMP_SPEED
	_set_state("spinhit", true)
	pending_state_on_descend = "kick"


func _start_catch() -> void:
	var target: Fighter = _get_rest_target_in_front()
	if target == null:
		return
	_link_with(target, "catch")
	current_attack_name = ""
	catch_hold_timer = 2.0
	lock_action = true
	lock_motion = true
	target.lock_action = true
	target.lock_motion = true
	target.velocity = Vector3.ZERO
	_set_state("catch", true)
	_update_catch_alignment()


func _start_lift() -> void:
	var target: Fighter = _get_ground_target()
	if target == null:
		return
	_link_with(target, "lift")
	current_attack_name = ""
	lock_action = false
	lock_motion = false
	target.lock_action = true
	target.lock_motion = true
	target.velocity = Vector3.ZERO
	target.current_attack_name = ""
	target._set_state("half_lying" if ["lying", "lying_hit", "rest", "half_lying"].has(target.current_state) else "half_stance", true)
	_set_state("lift_stance", true)
	_update_lift_alignment()


func _start_throw(upward: bool) -> void:
	if linked_fighter == null:
		return
	var target: Fighter = linked_fighter
	current_attack_name = "b_throw" if upward else "a_throw"
	lock_action = true
	lock_motion = true
	_set_state("throw", true)
	target.lock_action = true
	target.lock_motion = true
	target.invulnerable_time = 0.18
	var damage: int = _get_common_throw_damage(upward)
	target.hp = max(target.hp - damage, 0)
	target.hp_changed.emit(target.hp, target.max_hp)
	if upward:
		target._set_state("hit_fly_fall", true)
		target.velocity.x = float(facing) * 420.0
		target.velocity.z = JUMP_SPEED * 1.1
	else:
		target._set_state("lying_hit", true)
		target.velocity.x = float(facing) * 360.0
		target.velocity.z = JUMP_SPEED * 0.4
	target.linked_fighter = null
	target.link_mode = ""
	linked_fighter = null
	link_mode = ""
	catch_hold_timer = 0.0
	if target.hp <= 0:
		target._handle_defeat(self)


func _start_ride() -> void:
	var target: Fighter = _get_ground_target()
	if target == null:
		return
	_link_with(target, "ride")
	current_attack_name = ""
	lock_action = false
	lock_motion = true
	target.lock_action = true
	target.lock_motion = true
	target.velocity = Vector3.ZERO
	_set_state("ride", true)
	_update_ride_alignment()


func _start_ride_attack(is_jump: bool) -> void:
	if linked_fighter == null:
		return
	current_attack_name = "ride_b_attack" if is_jump else "ride_a_attack"
	lock_action = true
	lock_motion = true
	_set_state("ride_attack", true)
	var target: Fighter = linked_fighter
	var effect_type: String = "long_fly" if is_jump else "normal"
	var damage: int = _get_ride_attack_damage(is_jump, target)
	_apply_grapple_damage(target, damage, effect_type)
	if not is_jump:
		target._set_state("lying_hit", true)
	if is_jump:
		target._set_state("hit_fly_fall", true)
		target.velocity.x = float(facing) * 240.0
		target.velocity.z = JUMP_SPEED * 0.7
		_release_ride(false, false)


func _start_push() -> void:
	if linked_fighter == null:
		return
	var target: Fighter = linked_fighter
	current_attack_name = "push"
	lock_action = true
	lock_motion = true
	var action_state: String = "catch_skill_bb" if target.current_state == "back_be_catch" else "catch_skill_fb"
	_set_state(action_state, true)
	target.lock_action = true
	target.lock_motion = true
	target.special_state_timer = 0.4
	target._set_state("weak_run", true)
	target.velocity.x = float(facing) * 200.0
	target.velocity.y = 0.0
	_release_catch(false, false, false)


func _start_role_catch_skill(skill_name: String, _side: String, action_state: String, effect_type: String) -> void:
	if linked_fighter == null:
		var rush_target: Fighter = _get_rush_catch_target(skill_name)
		if rush_target != null:
			_link_with(rush_target, "catch")
			rush_target.lock_action = true
			rush_target.lock_motion = true
			_update_catch_alignment()
	if linked_fighter == null:
		return
	var target: Fighter = linked_fighter
	skill_target = target
	current_attack_name = skill_name
	lock_action = true
	lock_motion = true
	_set_state(action_state, true)
	var base_damage: int = _get_role_grapple_damage(skill_name, target)
	_apply_grapple_damage(target, base_damage, effect_type)
	target.lock_action = true
	target.lock_motion = true
	if effect_type == "long_fly":
		target._set_state("half_lying", true)
		target.velocity.x = float(facing) * 260.0
		target.velocity.z = JUMP_SPEED * 0.55
		target.special_state_timer = 0.25
	else:
		target.special_state_timer = 0.2
		target._set_state("lying_hit", true)
		target.velocity.x = float(facing) * 160.0
	if target.hp <= 0:
		target._handle_defeat(self)
	_release_catch(false, false, false)


func _set_ready() -> void:
	lock_action = false
	lock_motion = false
	current_attack_name = ""
	skill_target = null
	sprint_attack_decel = 0.0
	catch_hold_timer = 0.0
	rest_timer = 0.0
	ready_timer = READY_TIME
	_set_state("ready", true)


func _start_rest() -> void:
	lock_action = true
	lock_motion = true
	current_attack_name = ""
	sprint_attack_decel = 0.0
	downed_timer = 0.0
	rest_timer = 0.75
	special_state_timer = 0.0
	velocity = Vector3.ZERO
	_set_state("rest", true)


func _set_state(state_name: String, force: bool = false) -> void:
	if not force and lock_action:
		return
	if state_name.is_empty():
		return
	current_state = state_name
	var action_name: String = String(STATE_ACTION_MAP.get(state_name, state_name))
	if not _has_action(action_name):
		if action_name != "stance" and _has_action("stance"):
			action_name = "stance"
		else:
			return
	play_action(action_name, true)


func _has_action(action_name: String) -> bool:
	if not actions.has(action_name):
		return false
	var action_data: Dictionary = actions.get(action_name, {})
	var frames: Array = action_data.get("frames", [])
	return not frames.is_empty()


func _update_motion(delta: float) -> void:
	if hitstun > 0.0:
		velocity.x = move_toward(velocity.x, 0.0, FLOOR_FRICTION * delta)
		velocity.y = move_toward(velocity.y, 0.0, FLOOR_FRICTION * delta)
	elif current_state in ["catch", "ride", "ride_attack"]:
		velocity.x = 0.0
		velocity.y = 0.0
	elif current_state in ["weak_run", "be_push"]:
		velocity.x = move_toward(velocity.x, 0.0, 120.0 * delta)
		velocity.y = move_toward(velocity.y, 0.0, FLOOR_FRICTION * delta)
	elif current_state in ["as_attack", "bs_attack"]:
		var sprint_drag: float = sprint_attack_decel if sprint_attack_decel > 0.0 else FLOOR_FRICTION
		velocity.x = move_toward(velocity.x, 0.0, sprint_drag * delta)
		velocity.y = move_toward(velocity.y, 0.0, FLOOR_FRICTION * delta)
	elif z_height <= 0.0:
		if not ["walk", "leftrun", "rightrun", "lift_walk", "lift_run"].has(current_state):
			velocity.x = move_toward(velocity.x, 0.0, FLOOR_FRICTION * delta)
		if not ["walk", "lift_walk"].has(current_state):
			velocity.y = move_toward(velocity.y, 0.0, FLOOR_FRICTION * delta)
	else:
		velocity.x = move_toward(velocity.x, 0.0, AIR_FRICTION * delta)
		velocity.y = move_toward(velocity.y, 0.0, AIR_FRICTION * delta)

	ground_position.x += velocity.x * delta
	ground_position.y += velocity.y * delta
	ground_position.x = clampf(ground_position.x, battle_rect.position.x, battle_rect.position.x + battle_rect.size.x)
	ground_position.y = clampf(ground_position.y, battle_rect.position.y, battle_rect.position.y + battle_rect.size.y)


func _update_sprint_attack_state() -> void:
	if not ["as_attack", "bs_attack"].has(current_state):
		return
	if z_height > 0.0:
		return
	if absf(velocity.x) > 12.0 or absf(velocity.y) > 8.0:
		return
	lock_action = false
	lock_motion = false
	velocity.x = 0.0
	velocity.y = 0.0
	sprint_attack_decel = 0.0
	sprint_recovery_timer = 0.16
	control_run = false
	_set_ready()


func _update_special_state() -> void:
	if current_state in ["weak_run", "be_push"]:
		if special_state_timer > 0.0 and absf(velocity.x) > 12.0:
			return
		_start_rest()
		return
	if current_state == "half_lying" and z_height <= 0.0 and special_state_timer <= 0.0:
		lock_action = true
		lock_motion = true
		_set_state("lying", true)
		downed_timer = DOWNED_TIME


func _finish_spin_drill() -> void:
	var target: Fighter = skill_target
	skill_target = null
	var launch_direction: float = float(facing)
	current_attack_name = ""
	lock_action = true
	lock_motion = true
	facing = -facing
	velocity.x = launch_direction * 150.0
	velocity.y = 0.0
	velocity.z = 550.0
	z_height = maxf(z_height, 1.0)
	_set_state("jump", true)
	if target == null or target.is_defeated():
		return
	target.linked_fighter = null
	target.link_mode = ""
	target.lock_action = true
	target.lock_motion = true
	target.current_attack_name = ""
	target.hitstun = HITSTUN_TIME
	target.facing = facing
	target._set_state("hit_fly_fall", true)
	target.velocity.x = launch_direction * 150.0
	target.velocity.y = 0.0
	target.velocity.z = 550.0
	target.z_height = maxf(target.z_height, 1.0)


func _simulate_vertical(delta: float) -> void:
	if pending_state_on_descend == "kick" and velocity.z <= 0.0:
		pending_state_on_descend = ""
		_set_state("kick", true)

	if z_height <= 0.0 and velocity.z <= 0.0:
		z_height = 0.0
		velocity.z = 0.0
		return

	if current_state == "bombkick":
		velocity.z -= ZACC_BOMBKICK * delta
	elif current_state == "spinhit":
		velocity.z -= ZACC_SPINHIT * delta
	else:
		velocity.z -= GRAVITY * delta

	z_height += velocity.z * delta
	if z_height > 0.0:
		return

	z_height = 0.0
	velocity.z = 0.0
	_on_landed()


func _on_landed() -> void:
	if current_state in ["hit_fly", "hit_fly_fall"]:
		lock_action = true
		lock_motion = true
		_set_state("lying", true)
		downed_timer = DOWNED_TIME
		current_attack_name = ""
		return

	if current_state in ["lift_jump", "lift_fall"]:
		lock_action = false
		lock_motion = false
		_set_state("lift_stance", true)
		return

	if current_state in AIR_ATTACK_STATES or current_state in ["jump", "sjump"]:
		lock_action = false
		lock_motion = false
		_set_state("jump_done", true)
		lock_action = true
		lock_motion = true
		landed_recent = LANDED_INPUT_TIME
		return

	if current_state == "kick":
		lock_action = false
		lock_motion = false
		_set_ready()


func _update_animation(delta: float) -> void:
	if current_frames.is_empty():
		return
	current_frame_elapsed += delta
	var duration: float = float(current_frame_data.get("duration_sec", 0.1))
	if current_frame_elapsed < duration:
		visual.modulate = Color(1.0, 1.0, 1.0, 1.0)
		if invulnerable_time > 0.0 and int(Time.get_ticks_msec() / 60.0) % 2 == 0:
			visual.modulate = Color(1.0, 1.0, 1.0, 0.5)
		return
	current_frame_elapsed = 0.0
	current_frame_index += 1
	if current_frame_index >= current_frames.size():
		if _should_loop_action():
			current_frame_index = 0
		elif _should_hold_last_frame():
			current_frame_index = current_frames.size() - 1
			return
		else:
			_finish_action()
			return
	_apply_frame()


func _should_loop_action() -> bool:
	if current_state in ["defense", "solid_defense"]:
		return control_defense
	if current_attack_name == "spin_drill" and current_state == "catch_skill_fa":
		return false
	return bool(actions.get(current_action, {}).get("replay", false))


func _should_hold_last_frame() -> bool:
	if current_frames.is_empty():
		return false
	if z_height <= 0.0:
		return false
	if current_state in ["jump", "sjump", "fall", "ride_jump", "hit_fly", "hit_fly_fall", "lift_jump", "lift_fall"]:
		return not _should_loop_action()
	if current_attack_name == "":
		return false
	return current_state in AIR_ATTACK_STATES and not _should_loop_action()


func _finish_action() -> void:
	match current_state:
		"ready":
			if ready_timer <= 0.0:
				_set_state("stance", true)
			else:
				play_action("ready", true)
		"walk", "stance", "leftrun", "rightrun", "defense", "solid_defense", "lying", "tummy", "rest", "be_catch", "back_be_catch", "half_lying", "half_stance":
			if current_state in ["defense", "solid_defense"] and not control_defense:
				_set_ready()
			return
		"lying_hit", "tummy_hit":
			lock_action = true
			lock_motion = true
			_set_state("tummy" if _is_tummy_state() else "lying", true)
			downed_timer = DOWNED_TIME
		"lying_dying", "tummy_dying":
			lock_action = true
			lock_motion = true
			play_action(current_action, true)
		"ssquat":
			lock_action = false
			lock_motion = true
			if z_height > 0.0 or velocity.z > 0.0:
				_set_state("sjump", true)
			else:
				_set_ready()
		"catch":
			if linked_fighter == null:
				lock_action = false
				lock_motion = false
				_set_ready()
			else:
				play_action("catch", true)
		"throw":
			lock_action = false
			lock_motion = false
			_set_ready()
		"ride":
			if linked_fighter == null:
				lock_action = false
				lock_motion = false
				_set_ready()
			else:
				play_action("ride", true)
		"ride_attack":
			lock_action = false
			lock_motion = true
			if linked_fighter != null:
				_set_state("ride", true)
			else:
				lock_motion = false
				_set_ready()
		"lift_stance", "lift_walk", "lift_run":
			if linked_fighter == null:
				lock_action = false
				lock_motion = false
				_set_ready()
			else:
				play_action(current_action, true)
		"catch_skill_fa", "catch_skill_ba", "catch_skill_bb", "catch_skill_fb":
			if current_attack_name == "spin_drill":
				_finish_spin_drill()
				return
			_break_links()
			lock_action = false
			lock_motion = false
			_set_ready()
		"weak_run", "weak_run_attack", "be_push":
			lock_action = false
			lock_motion = false
			_set_ready()
		"jump_done":
			lock_action = false
			lock_motion = false
			_set_ready()
		"a_attack", "b_attack", "mach_a_attack", "mach_b_attack", "as_attack", "bs_attack", "jump_elbow", "jump_stomp", "mach_stomp":
			lock_action = false
			lock_motion = false
			if current_state in ["as_attack", "bs_attack"]:
				velocity.x = 0.0
				velocity.y = 0.0
				sprint_attack_decel = 0.0
				sprint_recovery_timer = 0.16
				control_run = false
			_set_ready()
		"aj_attack", "bj_attack", "maj_attack", "mbj_attack", "asj_attack", "bsj_attack", "big_elbow", "guillotine":
			lock_action = false
			if z_height > 0.0:
				_set_state("sjump" if current_state in ["asj_attack", "bsj_attack"] else "jump", true)
			else:
				_set_ready()
		"spinhit", "bombkick", "kick", "roll_down", "roll_up", "f_roll", "b_roll":
			if z_height <= 0.0:
				lock_action = false
				lock_motion = false
				_set_ready()
		"hit":
			lock_action = false
			lock_motion = false
			_set_ready()
		"hit_fly", "hit_fly_fall":
			lock_action = true
			lock_motion = true
			_set_state("lying", true)
			downed_timer = DOWNED_TIME
		_:
			lock_action = false
			lock_motion = false
			_set_ready()


func play_action(action_name: String, reset_locks: bool = false) -> void:
	var action_data: Dictionary = actions.get(action_name, {})
	if action_data.is_empty():
		if action_name != "stance" and actions.has("stance"):
			play_action("stance", reset_locks)
		return
	if reset_locks:
		hit_targets.clear()
	current_action = action_name
	current_frames = action_data.get("frames", [])
	current_frame_index = 0
	current_frame_elapsed = 0.0
	_apply_frame()


func _apply_frame() -> void:
	if current_frames.is_empty():
		return
	current_frame_data = current_frames[current_frame_index]
	var texture_path: String = "res://%s" % String(current_frame_data.get("texture", ""))
	var texture: Texture2D = _load_texture(texture_path)
	visual.texture = texture
	var frame_flip: bool = bool(current_frame_data.get("horiz_flip", false))
	var final_flip: bool = (facing < 0) != frame_flip
	if texture != null:
		var offset: Array = current_frame_data.get("offset", [0, 0])
		var root_offset: Vector2 = Vector2(float(offset[0]), float(offset[1]))
		var visual_x: float = -root_offset.x
		if final_flip:
			visual_x = root_offset.x
		visual.position = Vector2(visual_x, -texture.get_height() / 2.0 - root_offset.y)
	visual.flip_h = final_flip
	if _frame_has_attack_box() or bool(current_frame_data.get("new_attack", false)):
		_try_attack()


func _sync_scene_position() -> void:
	position = Vector2(ground_position.x, ground_position.y - z_height)
	z_index = int(ground_position.y)
	shadow.scale = Vector2.ONE * lerpf(0.55, 1.0, clampf(1.0 - z_height / 220.0, 0.0, 1.0))


func _load_texture(path: String) -> Texture2D:
	if texture_cache.has(path):
		return texture_cache[path] as Texture2D
	var texture: Texture2D = load(path)
	texture_cache[path] = texture
	return texture


func _try_attack() -> void:
	var valid_targets: Array[Fighter] = _get_active_targets()
	if valid_targets.is_empty():
		return
	var attack_box: Array = current_frame_data.get("attack_box", [])
	if attack_box.size() < 6 or int(attack_box[3]) <= 0:
		return
	var own_box: Dictionary = _box_to_world(attack_box, true)
	for target in valid_targets:
		var target_key: String = str(target.get_instance_id())
		if hit_targets.has(target_key):
			continue
		var target_box: Dictionary = target._box_to_world(target.current_frame_data.get("hit_box", [0, 0, 0, 32, 12, 56]), false)
		if _boxes_overlap(own_box, target_box) or _fallback_attack_hits(target):
			hit_targets[target_key] = true
			var damage: int = _get_attack_damage()
			var effect_type: String = _get_attack_effect()
			target.receive_hit(damage, self, effect_type)
			if current_attack_name == "sprint_jump_b_attack" and _has_skill("tornado_attack"):
				_start_second_spinhit()
			break


func _frame_has_attack_box() -> bool:
	var attack_box: Array = current_frame_data.get("attack_box", [])
	return attack_box.size() >= 6 and float(attack_box[3]) > 0.0


func receive_hit(damage: int, attacker: Fighter, effect_type: String = "normal") -> void:
	if invulnerable_time > 0.0 or is_defeated():
		return
	skill_target = null
	_break_links()
	var is_facing_attacker: bool = false
	if attacker != null:
		is_facing_attacker = int(sign(attacker.position.x - position.x)) == facing
	var blocking: bool = current_state in DEFENSE_STATES and is_facing_attacker
	var defense_value: int = int(role_data.get("stats", {}).get("defense", 100))
	var mitigated: int = max(1, damage - int(defense_value * 0.35))
	if blocking:
		mitigated = max(1, int(mitigated * 0.28))
		if current_state != "solid_defense":
			velocity.x = float(attacker.facing if attacker != null else 0) * 80.0
	else:
		match effect_type:
			"long_fly":
				lock_action = true
				lock_motion = true
				velocity.x = float(attacker.facing if attacker != null else facing) * 260.0
				velocity.z = JUMP_SPEED * 0.85
				_set_state("hit_fly", true)
			"short_fly":
				lock_action = true
				lock_motion = true
				velocity.x = float(attacker.facing if attacker != null else facing) * 180.0
				velocity.z = JUMP_SPEED * 0.45
				_set_state("hit_fly", true)
			_:
				velocity.x = float(attacker.facing if attacker != null else facing) * 220.0
				hitstun = HITSTUN_TIME
				lock_action = true
				lock_motion = true
				_set_state("hit", true)
	invulnerable_time = 0.12
	hp = max(hp - mitigated, 0)
	hp_changed.emit(hp, max_hp)
	if hp <= 0:
		_handle_defeat(attacker)


func _handle_defeat(attacker: Fighter) -> void:
	hp = 0
	skill_target = null
	_break_links()
	lock_action = true
	lock_motion = true
	velocity = Vector3.ZERO
	if attacker != null:
		facing = -attacker.facing
	var defeat_state: String = "tummy_dying" if _is_tummy_state() and _has_action("tummy_dying") else "lying_dying"
	if not _has_action(defeat_state):
		defeat_state = "tummy" if _is_tummy_state() and _has_action("tummy") else "lying"
	_set_state(defeat_state, true)
	defeated.emit(self)


func _is_tummy_state(state_name: String = "") -> bool:
	var probe_state: String = state_name if not state_name.is_empty() else current_state
	return probe_state in [
		"tummy",
		"tummy_hit",
		"tummy_hit_fly",
		"tummy_dying",
		"be_lift_tummy",
		"be_lift_tummy_hit",
	]


func _get_attack_damage() -> int:
	var stats: Dictionary = role_data.get("stats", {})
	var punch: int = int(stats.get("punch", 60))
	var kick: int = int(stats.get("kick", 90))
	var throw_value: int = int(stats.get("throw", 80))
	match current_attack_name:
		"mach_a_attack", "jump_mach_a_attack":
			return int(round(punch * 1.18))
		"mach_b_attack", "jump_mach_b_attack":
			return int(round(kick * 1.15))
		"sprint_a_attack":
			return int(round(punch * 1.25))
		"sprint_b_attack", "sprint_jump_b_attack":
			return int(round(kick * 1.3))
		"sprint_jump_a_attack":
			return int(round(punch * 1.28))
		"bombkick":
			return int(round(kick * 1.45))
		"spinhit", "tornado_attack":
			return int(round(punch * 1.35))
		"jump_spinkick":
			return int(round(kick * 1.5))
		"jump_elbow", "big_elbow":
			return int(round(punch * 1.4))
		"jump_stomp", "guillotine", "mach_stomp":
			return int(round(kick * 1.4))
		"ride_a_attack":
			return int(round(punch * 0.95))
		"ride_b_attack":
			return int(round(kick * 1.35))
		"throw":
			return int(round(float(throw_value) * 1.5))
		"final_blow":
			return int(round(float(punch + kick) * 0.5))
		"a_throw", "b_throw":
			return int(round(float(throw_value) * 1.25))
		"jump_a_attack", "a_attack":
			return punch
		_:
			return kick if current_attack_name.contains("b") or current_attack_name.contains("kick") else punch


func _get_common_throw_damage(upward: bool) -> int:
	var throw_value: float = float(role_data.get("stats", {}).get("throw", 80))
	var base_damage: float = 20.0 + throw_value * 0.5
	if upward:
		base_damage += 10.0
	return int(round(base_damage))


func _get_ride_attack_damage(is_jump: bool, _target: Fighter) -> int:
	var stats: Dictionary = role_data.get("stats", {})
	var punch: float = float(stats.get("punch", 60))
	var kick: float = float(stats.get("kick", 90))
	if is_jump:
		return int(round(20.0 + (punch + kick) * 0.125))
	return int(round(10.0 + punch * 0.125))


func _get_role_grapple_damage(skill_name: String, target: Fighter) -> int:
	var stats: Dictionary = role_data.get("stats", {})
	var punch: float = float(stats.get("punch", 60))
	var kick: float = float(stats.get("kick", 90))
	var throw_value: float = float(stats.get("throw", 80))
	var max_hp_value: float = float(stats.get("max_hp", max_hp))
	var missing_hp_ratio: float = 0.0
	if max_hp_value > 0.0:
		missing_hp_ratio = (max_hp_value - float(hp)) / max_hp_value
	var target_max_hp: float = float(target.max_hp)
	var target_hp: float = float(target.hp)
	var target_defense: float = float(target.role_data.get("stats", {}).get("defense", 100))
	match skill_name:
		"hug_front_put":
			return int(round(throw_value + target_max_hp * 0.05))
		"hug_back_put":
			var hug_back_damage: float = throw_value + target_max_hp * 0.05
			hug_back_damage += hug_back_damage * missing_hp_ratio
			return int(round(hug_back_damage))
		"elbow":
			return int(round(20.0 + punch * 0.2 + punch * missing_hp_ratio + punch / 3.0))
		"kneehit":
			return int(round(kick * missing_hp_ratio + kick * 0.2 + throw_value * 0.5))
		"hug_jump":
			return int(round(target_defense + target_max_hp * 0.05))
		"lift_jump":
			return int(round(target_defense + target_max_hp * 0.05 + throw_value))
		"judo":
			return int(round(punch + throw_value))
		"back_judo":
			return int(round((punch + kick) * 0.5 + throw_value))
		"spin_drill":
			return int(clampf(target_hp * 0.5, 100.0, 800.0))
		_:
			return int(round(throw_value))


func _get_attack_effect() -> String:
	match current_attack_name:
		"bombkick", "spinhit", "jump_spinkick", "guillotine", "big_elbow", "jump_stomp", "final_blow":
			return "long_fly"
		"sprint_a_attack", "sprint_b_attack", "sprint_jump_a_attack", "sprint_jump_b_attack":
			return "short_fly"
		_:
			return "normal"


func _box_to_world(box: Array, is_attack: bool) -> Dictionary:
	return _box_to_world_with_pose(box, is_attack, ground_position, z_height, facing)


func _box_to_world_with_pose(box: Array, is_attack: bool, origin: Vector2, origin_z: float, orientation: int) -> Dictionary:
	var x: float = float(box[0])
	var y: float = float(box[1])
	var z: float = float(box[2])
	var width: float = float(box[3])
	var depth: float = float(box[4])
	var height: float = float(box[5])
	var min_x: float = origin.x + x
	if orientation < 0:
		min_x = origin.x - x - width
	if not is_attack and width <= 0.0:
		width = 32.0
	if depth <= 0.0:
		depth = 12.0
	if height <= 0.0:
		height = 56.0
	return {
		"min_x": min_x,
		"max_x": min_x + width,
		"min_y": origin.y + y,
		"max_y": origin.y + y + depth,
		"min_z": origin_z + z,
		"max_z": origin_z + z + height,
	}


func _boxes_overlap(a: Dictionary, b: Dictionary) -> bool:
	return (
		float(a["min_x"]) - HITBOX_EXPAND_X < float(b["max_x"]) and
		float(a["max_x"]) + HITBOX_EXPAND_X > float(b["min_x"]) and
		float(a["min_y"]) - HITBOX_EXPAND_Y < float(b["max_y"]) and
		float(a["max_y"]) + HITBOX_EXPAND_Y > float(b["min_y"]) and
		float(a["min_z"]) - HITBOX_EXPAND_Z < float(b["max_z"]) and
		float(a["max_z"]) + HITBOX_EXPAND_Z > float(b["min_z"])
	)


func _get_active_targets() -> Array[Fighter]:
	var targets: Array[Fighter] = []
	for target in opponents:
		if target != null and target != self and not target.is_defeated():
			targets.append(target)
	return targets


func _get_action_target(action_name: String, required_states: Array = []) -> Fighter:
	if not _has_action(action_name):
		return null
	var frames: Array = actions.get(action_name, {}).get("frames", [])
	if frames.is_empty():
		return null
	for target in _get_active_targets():
		if target.linked_fighter != null:
			continue
		if not required_states.is_empty() and not required_states.has(target.current_state):
			continue
		var target_box: Dictionary = target._box_to_world(target.current_frame_data.get("hit_box", [0, 0, 0, 32, 12, 56]), false)
		for frame_data in frames:
			var attack_box: Array = frame_data.get("attack_box", [])
			if attack_box.size() < 6 or float(attack_box[3]) <= 0.0:
				continue
			var own_box: Dictionary = _box_to_world_with_pose(attack_box, true, ground_position, z_height, facing)
			if _boxes_overlap(own_box, target_box):
				return target
	return null


func _get_primary_target() -> Fighter:
	var best_target: Fighter = null
	var best_distance: float = INF
	for target in _get_active_targets():
		var distance: float = ground_position.distance_squared_to(target.ground_position)
		if distance < best_distance:
			best_distance = distance
			best_target = target
	return best_target


func _get_ground_target() -> Fighter:
	for target in _get_active_targets():
		if target.linked_fighter != null:
			continue
		if absf(target.z_height - z_height) > 16.0:
			continue
		if target.current_state in ["lying", "lying_hit", "rest", "half_lying"] and ground_position.distance_to(target.ground_position) < 36.0:
			return target
	return null


func _get_rest_target_in_front() -> Fighter:
	for target in _get_active_targets():
		if target.linked_fighter != null:
			continue
		if target.current_state != "rest":
			continue
		if absf(target.z_height - z_height) > 15.0:
			continue
		var dx: float = target.ground_position.x - ground_position.x
		if facing < 0 and dx > -10.0:
			continue
		if facing > 0 and dx < 10.0:
			continue
		if absf(dx) > 42.0:
			continue
		if absf(target.ground_position.y - ground_position.y) > 18.0:
			continue
		return target
	return null


func _get_rush_catch_target(skill_name: String = "") -> Fighter:
	if not ["ready", "stance", "walk"].has(current_state):
		return null
	for target in _get_active_targets():
		if not ["as_attack", "bs_attack", "weak_run"].has(target.current_state):
			continue
		if target.linked_fighter != null:
			continue
		if target.facing == facing:
			continue
		if absf(target.z_height - z_height) > 15.0:
			continue
		if absf(target.ground_position.x - ground_position.x) > 42.0:
			continue
		if absf(target.ground_position.y - ground_position.y) > 18.0:
			continue
		if skill_name == "spin_drill":
			return target
		if skill_name in ["hug_front_put", "elbow", "hug_jump", "judo"]:
			return target
		return target
	return null


func _is_in_lift_state() -> bool:
	return ["lift_stance", "lift_walk", "lift_run", "lift_jump", "lift_fall"].has(current_state)


func _update_linked_state(_delta: float) -> void:
	if linked_fighter == null:
		return
	if linked_fighter.is_defeated():
		_break_links()
		return
	if link_mode == "catch":
		_update_catch_alignment()
	elif link_mode == "lift":
		_update_lift_alignment()
	elif link_mode == "ride":
		if not _can_attack_ride_target():
			_release_ride(false)
			return
		_update_ride_alignment()


func _update_catch_alignment() -> void:
	if linked_fighter == null:
		return
	var offset_x: float = 30.0 * float(facing)
	var caught_back: bool = linked_fighter.facing == facing
	if caught_back:
		offset_x = 25.0 * float(facing)
		linked_fighter._set_state("back_be_catch", true)
	else:
		linked_fighter._set_state("be_catch", true)
	linked_fighter.ground_position = Vector2(ground_position.x + offset_x, ground_position.y)
	linked_fighter.velocity = Vector3.ZERO
	linked_fighter.z_height = z_height
	linked_fighter.lock_action = true
	linked_fighter.lock_motion = true


func _update_lift_alignment() -> void:
	if linked_fighter == null:
		return
	linked_fighter.ground_position = ground_position
	linked_fighter.velocity = Vector3.ZERO
	linked_fighter.z_height = z_height + 56.0
	linked_fighter.lock_action = true
	linked_fighter.lock_motion = true
	linked_fighter.facing = facing


func _update_ride_alignment() -> void:
	if linked_fighter == null:
		return
	ground_position = linked_fighter.ground_position
	z_height = linked_fighter.z_height + 18.0
	velocity = Vector3.ZERO
	lock_motion = true
	linked_fighter.lock_action = true
	linked_fighter.lock_motion = true


func _link_with(target: Fighter, mode: String) -> void:
	_break_links()
	target._break_links()
	linked_fighter = target
	link_mode = mode
	target.linked_fighter = self
	target.link_mode = "target_" + mode
	catch_hold_timer = 2.0 if mode == "catch" else 0.0


func _release_catch(set_target_rest: bool, unlock_self: bool = true, unlock_target: bool = true) -> void:
	if linked_fighter == null:
		link_mode = ""
		catch_hold_timer = 0.0
		return
	var target: Fighter = linked_fighter
	linked_fighter = null
	link_mode = ""
	catch_hold_timer = 0.0
	if unlock_self:
		lock_action = false
		lock_motion = false
	target.linked_fighter = null
	target.link_mode = ""
	if unlock_target:
		target.lock_action = false
		target.lock_motion = false
	if set_target_rest and not target.is_defeated():
		target._set_state("rest", true)


func _release_ride(set_target_rest: bool, unlock_self: bool = true) -> void:
	if linked_fighter == null:
		link_mode = ""
		return
	var target: Fighter = linked_fighter
	linked_fighter = null
	link_mode = ""
	if unlock_self:
		lock_motion = false
	target.linked_fighter = null
	target.link_mode = ""
	target.lock_action = false
	target.lock_motion = false
	if set_target_rest and not target.is_defeated():
		target._set_state("rest", true)


func _break_links() -> void:
	skill_target = null
	if linked_fighter == null:
		link_mode = ""
		catch_hold_timer = 0.0
		return
	var target: Fighter = linked_fighter
	linked_fighter = null
	link_mode = ""
	catch_hold_timer = 0.0
	if target.linked_fighter == self:
		target.linked_fighter = null
		target.link_mode = ""
		target.lock_action = false
		target.lock_motion = false


func _apply_grapple_damage(target: Fighter, damage: int, effect_type: String) -> void:
	target.invulnerable_time = 0.12
	target.current_attack_name = ""
	target.hitstun = HITSTUN_TIME
	target.hp = max(target.hp - damage, 0)
	target.hp_changed.emit(target.hp, target.max_hp)
	match effect_type:
		"long_fly":
			target.velocity.x = float(facing) * 240.0
			target.velocity.z = JUMP_SPEED * 0.7
		"short_fly":
			target.velocity.x = float(facing) * 160.0
			target.velocity.z = JUMP_SPEED * 0.35
		_:
			target.velocity.x = float(facing) * 120.0
	if target.hp <= 0:
		target._handle_defeat(self)


func _fallback_attack_hits(target: Fighter) -> bool:
	var dx: float = target.ground_position.x - ground_position.x
	var dy: float = absf(target.ground_position.y - ground_position.y)
	var dz: float = absf(target.z_height - z_height)
	if sign(dx) != facing and absf(dx) > 18.0:
		return false
	if current_attack_name.contains("jump") and dz > ATTACK_FALLBACK_Z * 1.6:
		return false
	return absf(dx) <= ATTACK_FALLBACK_X and dy <= ATTACK_FALLBACK_Y and dz <= ATTACK_FALLBACK_Z


func _speed_scale() -> float:
	return float(role_data.get("stats", {}).get("speed", 100)) / 100.0


func _reset_attack_controls() -> void:
	control_a_attack = false
	control_b_attack = false
	control_jump = false


func _reset_transient_controls() -> void:
	_reset_attack_controls()
	if not control_left_motion and not control_right_motion:
		control_run = false
