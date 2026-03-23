extends Node2D
class_name BattleScene

const Localization = preload("res://scripts/i18n/localization.gd")

signal exit_requested()

const FIGHTER_SCENE: PackedScene = preload("res://scenes/battle/Fighter.tscn")
const SHAKE_DECAY: float = 8.0
const SHAKE_INTENSITY: float = 6.0
const MAX_DAMAGE_NUMBERS: int = 16
const DEMO_RESTART_DELAY: float = 0.6

@onready var background: Sprite2D = $StageRoot/Background
@onready var fighters_root: Node2D = $StageRoot/Fighters
@onready var camera: Camera2D = $Camera2D
@onready var info_label: Label = $HUD/Overlay/InfoLabel
@onready var help_label: Label = $HUD/Overlay/HelpLabel
@onready var name_labels: Array[Label] = [
	$HUD/Panel/StatusRow1/Name,
	$HUD/Panel/StatusRow2/Name,
	$HUD/Panel/StatusRow3/Name,
	$HUD/Panel/StatusRow4/Name,
]
@onready var hp_bars: Array[ProgressBar] = [
	$HUD/Panel/StatusRow1/Bar,
	$HUD/Panel/StatusRow2/Bar,
	$HUD/Panel/StatusRow3/Bar,
	$HUD/Panel/StatusRow4/Bar,
]
@onready var avatars: Array[TextureRect] = [
	$HUD/Panel/StatusRow1/Avatar,
	$HUD/Panel/StatusRow2/Avatar,
	$HUD/Panel/StatusRow3/Avatar,
	$HUD/Panel/StatusRow4/Avatar,
]

var stage_data: Dictionary = {}
var session_data: Dictionary = {}
var stage_rect: Rect2 = Rect2()
var fighters: Array[Fighter] = []
var battle_finished: bool = false
var battle_mode: String = "ffa"  # "ffa" or "2v2"
var _paused: bool = false
var _confirm_dialog: AcceptDialog = null
var _shake_amount: float = 0.0
var _camera_base: Vector2 = Vector2.ZERO
var _shake_offset: Vector2 = Vector2.ZERO
var _damage_numbers: Array[DamageNumber] = []
var _damage_number_root: Node2D = null
var _hit_flash_material: ShaderMaterial = null
var _prev_hp: Dictionary = {}
var _bg_anim_frames: Array[Texture2D] = []
var _bg_anim_interval: float = 0.0
var _bg_anim_timer: float = 0.0
var _bg_anim_index: int = 0
var _bgm_player: AudioStreamPlayer = null
var _result_sfx_player: AudioStreamPlayer = null
var _mute_audio: bool = false
var _loop_demo: bool = false
var _demo_restart_timer: float = 0.0

const STAGE_BGM_PATHS: Array[String] = [
	"res://assets/audio/bgm/stage_1bgm.wav",
	"res://assets/audio/bgm/stage02.wav",
	"res://assets/audio/bgm/stage03.wav",
	"res://assets/audio/bgm/stage04.wav",
	"res://assets/audio/bgm/stage05.wav",
	"res://assets/audio/bgm/stage06.wav",
	"res://assets/audio/bgm/stage07.wav",
]


func _ready() -> void:
	_connect_language_signal()
	_damage_number_root = Node2D.new()
	_damage_number_root.name = "DamageNumbers"
	$StageRoot.add_child(_damage_number_root)
	var shader: Shader = load("res://shaders/hit_flash.gdshader") as Shader
	if shader != null:
		_hit_flash_material = ShaderMaterial.new()
		_hit_flash_material.shader = shader
	_bgm_player = AudioStreamPlayer.new()
	_bgm_player.bus = "Master"
	_bgm_player.volume_db = -6.0
	add_child(_bgm_player)
	_result_sfx_player = AudioStreamPlayer.new()
	_result_sfx_player.bus = "Master"
	add_child(_result_sfx_player)
	_refresh_localized_text()


func start_session(session: Dictionary) -> void:
	session_data = session
	battle_finished = false
	battle_mode = String(session.get("mode", "ffa"))
	_paused = false
	_mute_audio = bool(session.get("mute_audio", false))
	_loop_demo = bool(session.get("loop_demo", false))
	_demo_restart_timer = 0.0
	_shake_amount = 0.0
	_shake_offset = Vector2.ZERO
	$StageRoot.position = Vector2.ZERO
	camera.offset = Vector2.ZERO
	_stop_audio()
	for child in fighters_root.get_children():
		child.queue_free()
	fighters.clear()
	_prev_hp.clear()
	_load_stage()
	_spawn_fighters()
	_configure_ui()
	_start_bgm()
	if camera.enabled:
		camera.make_current()


func _connect_language_signal() -> void:
	var config: Node = get_node_or_null("/root/GameConfig")
	if config == null or not config.has_signal("language_changed"):
		return
	if not config.language_changed.is_connected(_on_language_changed):
		config.language_changed.connect(_on_language_changed)


func _on_language_changed(_locale: String) -> void:
	_refresh_localized_text()


func _refresh_localized_text() -> void:
	help_label.text = Localization.text("battle.help")
	_refresh_name_labels()
	_refresh_info_label()
	if _confirm_dialog != null:
		_confirm_dialog.dialog_text = Localization.text("battle.exit_confirm")
		_confirm_dialog.ok_button_text = Localization.text("battle.exit_yes")
		_confirm_dialog.cancel_button_text = Localization.text("battle.exit_no")


func _refresh_name_labels() -> void:
	var fallback_avatar: Texture2D = load("res://assets/extracted/main/avatar-unknown.png") as Texture2D
	for i in range(name_labels.size()):
		if i >= fighters.size():
			name_labels[i].text = ""
			hp_bars[i].visible = false
			if i < avatars.size():
				avatars[i].visible = false
			continue
		hp_bars[i].visible = true
		var fighter: Fighter = fighters[i]
		name_labels[i].text = "%s%s" % [fighter.role_data.get("name", "Role"), _get_fighter_tag(fighter, i)]
		hp_bars[i].max_value = fighter.max_hp
		hp_bars[i].value = fighter.hp
		if battle_mode == "2v2":
			if fighter.team_id == 0:
				name_labels[i].add_theme_color_override("font_color", Color(0.4, 0.8, 1.0))
			else:
				name_labels[i].add_theme_color_override("font_color", Color(1.0, 0.5, 0.4))
		else:
			name_labels[i].remove_theme_color_override("font_color")
		if i < avatars.size():
			avatars[i].visible = true
			var role_id: String = String(fighter.role_data.get("id", ""))
			var avatar_path: String = "res://assets/extracted/main/avatar-%s.png" % role_id
			var avatar_tex: Texture2D = load(avatar_path) as Texture2D
			avatars[i].texture = avatar_tex if avatar_tex != null else fallback_avatar


func _get_fighter_tag(fighter: Fighter, fighter_index: int) -> String:
	if battle_mode == "2v2":
		if fighter.control_mode == "human":
			return Localization.text("battle.tag.player")
		if fighter.team_id == 0:
			return Localization.text("battle.tag.ally")
		return Localization.text("battle.tag.enemy")
	if fighter.control_mode == "cpu":
		return Localization.text("battle.tag.cpu")
	if fighter_index == 0:
		return Localization.text("battle.tag.player")
	return ""


func _refresh_info_label() -> void:
	if fighters.is_empty():
		info_label.text = Localization.text("battle.mode.ffa")
		return
	if not battle_finished:
		info_label.text = Localization.text("battle.mode.team") if battle_mode == "2v2" else Localization.text("battle.mode.ffa")
		return
	if battle_mode == "2v2":
		info_label.text = _get_team_result_text()
	else:
		info_label.text = _get_ffa_result_text()


func _format_result_banner(message: String) -> String:
	return "%s  |  %s" % [message, Localization.text("battle.result.return_hint")]


func _get_ffa_result_text() -> String:
	var living: Array[Fighter] = []
	for fighter in fighters:
		if not fighter.is_defeated():
			living.append(fighter)
	if living.is_empty():
		return _format_result_banner(Localization.text("battle.result.draw"))
	var winner: Fighter = living[0]
	var title: String = String(winner.role_data.get("name", "Winner"))
	if winner.control_mode == "cpu":
		title += Localization.text("battle.tag.cpu")
	else:
		title += Localization.text("battle.tag.player")
	return _format_result_banner(Localization.text("battle.result.wins", [title]))


func _get_team_result_text() -> String:
	var team0_alive: bool = false
	var team1_alive: bool = false
	for fighter in fighters:
		if not fighter.is_defeated():
			if fighter.team_id == 0:
				team0_alive = true
			elif fighter.team_id == 1:
				team1_alive = true
	if not team0_alive and not team1_alive:
		return _format_result_banner(Localization.text("battle.result.draw"))
	if team0_alive:
		return _format_result_banner(Localization.text("battle.result.team_win"))
	return _format_result_banner(Localization.text("battle.result.team_lose"))


func _process(delta: float) -> void:
	if _paused:
		return
	if battle_finished and _loop_demo and _demo_restart_timer > 0.0:
		_demo_restart_timer = maxf(_demo_restart_timer - delta, 0.0)
		if _demo_restart_timer <= 0.0:
			start_session(session_data.duplicate(true))
		return
	if fighters.size() >= 2:
		_update_camera()
		_check_battle_state()
	_update_shake(delta)
	_update_hit_flash(delta)
	_update_bg_anim(delta)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.is_action_pressed("ui_cancel"):
		if request_exit_confirm():
			get_viewport().set_input_as_handled()


func request_exit_confirm() -> bool:
	if _paused or _confirm_dialog != null:
		return false
	_show_exit_confirm()
	return true


func _load_stage() -> void:
	var stage_id: String = String(session_data.get("stage_id", ""))
	if stage_id.is_empty():
		stage_id = _pick_random_stage()
	stage_data = GameData.load_stage(stage_id)
	if stage_data.is_empty():
		stage_data = GameData.load_stage("default")
	var size_values: Array = stage_data.get("size", [1280, 510])
	var stage_size: Vector2 = Vector2(float(size_values[0]), float(size_values[1]))
	var texture: Texture2D = load("res://%s" % stage_data.get("background", ""))
	background.texture = texture
	background.position = stage_size / 2.0
	$StageRoot.position = Vector2.ZERO
	_camera_base = Vector2(stage_size.x / 2.0, stage_size.y / 2.0)
	camera.position = _camera_base
	camera.offset = Vector2.ZERO
	stage_rect = Rect2(
		Vector2(float(stage_data.get("land_origin", [20, 268])[0]), float(stage_data.get("land_origin", [20, 268])[1])),
		Vector2(float(stage_data.get("land_size", [1240, 242])[0]), float(stage_data.get("land_size", [1240, 242])[1]))
	)
	_load_bg_anim()


func _spawn_fighters() -> void:
	var roster: Array[Dictionary] = []
	var training_dummy: bool = bool(session_data.get("training_dummy", false))
	var player_mode: String = String(session_data.get("player_mode", "human"))
	var player_prefix: String = "p1" if player_mode == "human" else ""

	if battle_mode == "2v2":
		# Team 0: player + partner, Team 1: two enemies
		roster.append({
			"role_id": String(session_data.get("player_role_id", "kunio")),
			"mode": player_mode, "prefix": player_prefix, "team": 0,
		})
		roster.append({
			"role_id": String(session_data.get("partner_role_id", "riki")),
			"mode": "cpu", "prefix": "", "team": 0,
		})
		for role_id in session_data.get("enemy_role_ids", []):
			roster.append({
				"role_id": String(role_id),
				"mode": "cpu", "prefix": "", "team": 1,
			})
	else:
		# FFA: all-vs-all
		roster.append({
			"role_id": String(session_data.get("player_role_id", "kunio")),
			"mode": player_mode, "prefix": player_prefix, "team": -1,
		})
		for role_id in session_data.get("cpu_role_ids", []):
			roster.append({
				"role_id": String(role_id),
				"mode": "dummy" if training_dummy else "cpu",
				"prefix": "", "team": -1,
			})

	for entry in roster:
		var fighter: Fighter = FIGHTER_SCENE.instantiate() as Fighter
		fighters_root.add_child(fighter)
		fighter.setup(GameData.load_role(entry["role_id"]), stage_rect, entry["mode"], entry["prefix"])
		fighter.team_id = int(entry["team"])
		fighter.hp_changed.connect(_on_fighter_hp_changed.bind(fighter))
		fighter.defeated.connect(_on_fighter_defeated.bind(fighter))
		fighters.append(fighter)
		_prev_hp[fighter.get_instance_id()] = fighter.max_hp
		if _hit_flash_material != null:
			fighter.visual.material = _hit_flash_material.duplicate() as ShaderMaterial

	# Set opponents: in 2v2 only enemy team, in FFA everyone else
	for fighter in fighters:
		var others: Array[Fighter] = []
		for other in fighters:
			if other == fighter:
				continue
			if battle_mode == "2v2":
				if other.team_id != fighter.team_id:
					others.append(other)
			else:
				others.append(other)
		fighter.set_opponents(others)
		if fighter.control_mode == "dummy":
			fighter.max_hp = 999999
			fighter.hp = fighter.max_hp
			fighter.hp_changed.emit(fighter.hp, fighter.max_hp)

	# Spawn positions: team 0 on left, team 1 on right
	var mid_x: float = stage_rect.position.x + stage_rect.size.x / 2.0
	var base_y: float = stage_rect.position.y + stage_rect.size.y / 2.0
	var spawn_points: Array[Vector2] = [
		Vector2(mid_x - 180.0, base_y - 55.0),
		Vector2(mid_x - 90.0, base_y + 25.0),
		Vector2(mid_x + 180.0, base_y - 55.0),
		Vector2(mid_x + 90.0, base_y + 25.0),
	]
	for i in range(min(spawn_points.size(), fighters.size())):
		fighters[i].set_spawn_position(spawn_points[i])


func _configure_ui() -> void:
	_refresh_localized_text()


func _on_fighter_hp_changed(current_hp: int, _max_hp: int, fighter: Fighter) -> void:
	var fighter_index: int = fighters.find(fighter)
	if fighter_index >= 0 and fighter_index < hp_bars.size():
		hp_bars[fighter_index].value = current_hp
	# Damage number
	var fid: int = fighter.get_instance_id()
	var old_hp: int = int(_prev_hp.get(fid, current_hp))
	_prev_hp[fid] = current_hp
	var damage: int = old_hp - current_hp
	if damage > 0:
		_spawn_damage_number(damage, fighter.position, fid)
	# Hit flash
	if damage > 0 and fighter.visual.material is ShaderMaterial:
		(fighter.visual.material as ShaderMaterial).set_shader_parameter("flash_amount", 1.0)
	# Screen shake only on final blow
	if damage > 0 and fighter.last_damage_attack_name == "final_blow":
		_shake_amount = SHAKE_INTENSITY


func _on_fighter_defeated(_defeated_fighter: Fighter, fighter: Fighter) -> void:
	var fighter_index: int = fighters.find(fighter)
	if fighter_index >= 0 and fighter_index < name_labels.size():
		name_labels[fighter_index].modulate = Color(0.7, 0.4, 0.4, 1.0)


func _check_battle_state() -> void:
	if battle_finished:
		return
	if battle_mode == "2v2":
		_check_team_battle_state()
	else:
		_check_ffa_battle_state()


func _check_ffa_battle_state() -> void:
	var living: Array[Fighter] = []
	for fighter in fighters:
		if not fighter.is_defeated():
			living.append(fighter)
	if living.size() > 1:
		return
	battle_finished = true
	if living.is_empty():
		info_label.text = _get_ffa_result_text()
		return
	var winner: Fighter = living[0]
	if winner.control_mode == "cpu":
		_play_result_sfx("lost")
	else:
		_play_result_sfx("win")
	info_label.text = _get_ffa_result_text()
	if _loop_demo:
		_demo_restart_timer = DEMO_RESTART_DELAY


func _check_team_battle_state() -> void:
	var team0_alive: bool = false
	var team1_alive: bool = false
	for fighter in fighters:
		if not fighter.is_defeated():
			if fighter.team_id == 0:
				team0_alive = true
			elif fighter.team_id == 1:
				team1_alive = true
	if team0_alive and team1_alive:
		return
	battle_finished = true
	if team0_alive:
		_play_result_sfx("win")
	elif team1_alive:
		_play_result_sfx("lost")
	info_label.text = _get_team_result_text()
	if _loop_demo:
		_demo_restart_timer = DEMO_RESTART_DELAY


func _update_camera() -> void:
	var delta: float = get_process_delta_time()
	var alive_xs: Array[float] = []
	for fighter in fighters:
		if not fighter.is_defeated():
			alive_xs.append(fighter.ground_position.x)
	if alive_xs.is_empty():
		return
	var min_alive_x: float = alive_xs[0]
	var max_alive_x: float = alive_xs[0]
	for x in alive_xs:
		min_alive_x = minf(min_alive_x, x)
		max_alive_x = maxf(max_alive_x, x)
	var target_x: float = (min_alive_x + max_alive_x) / 2.0
	var viewport_size: Vector2 = get_viewport_rect().size
	var half_vp: float = viewport_size.x / 2.0
	var camera_min_x: float = maxf(half_vp, stage_rect.position.x + half_vp)
	var camera_max_x: float = minf(
		float(stage_data.get("size", [1280, 510])[0]) - half_vp,
		stage_rect.position.x + stage_rect.size.x - half_vp
	)
	var desired_x: float = clampf(target_x, camera_min_x, maxf(camera_max_x, camera_min_x))
	var follow_speed: float = 1.0 - exp(-5.0 * delta)
	_camera_base.x = lerpf(_camera_base.x, desired_x, follow_speed)
	camera.position = _camera_base
	camera.offset = _shake_offset
	var cam_left: float = _camera_base.x - half_vp + 24.0
	var cam_right: float = _camera_base.x + half_vp - 24.0
	for fighter in fighters:
		if not fighter.is_defeated():
			fighter.ground_position.x = clampf(fighter.ground_position.x, cam_left, cam_right)


func _update_shake(delta: float) -> void:
	if _shake_amount <= 0.1:
		_shake_amount = 0.0
		_shake_offset = Vector2.ZERO
		camera.offset = Vector2.ZERO
		return
	_shake_amount = move_toward(_shake_amount, 0.0, SHAKE_DECAY * delta)
	_shake_offset = Vector2(
		randf_range(-_shake_amount, _shake_amount),
		randf_range(-_shake_amount, _shake_amount)
	)
	camera.offset = _shake_offset


func _update_hit_flash(delta: float) -> void:
	for fighter in fighters:
		if fighter.visual.material is ShaderMaterial:
			var mat: ShaderMaterial = fighter.visual.material as ShaderMaterial
			var current_flash: float = 0.0
			var flash_value: Variant = mat.get_shader_parameter("flash_amount")
			if flash_value is float or flash_value is int:
				current_flash = flash_value
			if current_flash > 0.0:
				mat.set_shader_parameter("flash_amount", maxf(current_flash - 10.0 * delta, 0.0))


func _spawn_damage_number(damage: int, world_pos: Vector2, target_id: int) -> void:
	# Try to accumulate on existing
	for dn in _damage_numbers:
		if dn.is_active() and dn.can_accumulate() and dn.get_target_id() == target_id:
			dn.accumulate(damage)
			return
	# Find or create
	var dn: DamageNumber = null
	for existing in _damage_numbers:
		if not existing.is_active():
			dn = existing
			break
	if dn == null:
		if _damage_numbers.size() >= MAX_DAMAGE_NUMBERS:
			dn = _damage_numbers[0]
		else:
			dn = DamageNumber.new()
			_damage_number_root.add_child(dn)
			_damage_numbers.append(dn)
	dn.show_damage(damage, world_pos, target_id)


func _show_exit_confirm() -> void:
	if _confirm_dialog != null:
		return
	_paused = true
	get_tree().paused = true
	_confirm_dialog = ConfirmationDialog.new()
	_confirm_dialog.dialog_text = Localization.text("battle.exit_confirm")
	_confirm_dialog.ok_button_text = Localization.text("battle.exit_yes")
	_confirm_dialog.cancel_button_text = Localization.text("battle.exit_no")
	_confirm_dialog.process_mode = Node.PROCESS_MODE_ALWAYS
	_confirm_dialog.confirmed.connect(_on_exit_confirmed)
	_confirm_dialog.canceled.connect(_on_exit_canceled)
	_confirm_dialog.close_requested.connect(_on_exit_canceled)
	add_child(_confirm_dialog)
	_confirm_dialog.popup_centered()


func _on_exit_confirmed() -> void:
	_cleanup_dialog()
	exit_requested.emit()


func _on_exit_canceled() -> void:
	_cleanup_dialog()


func _cleanup_dialog() -> void:
	get_tree().paused = false
	_paused = false
	if _confirm_dialog != null:
		_confirm_dialog.queue_free()
		_confirm_dialog = null


func _pick_random_stage() -> String:
	var all_stages: Array = GameData.get_stage_ids()
	if all_stages.is_empty():
		return "default"
	return all_stages[randi() % all_stages.size()]


func _start_bgm() -> void:
	if _mute_audio:
		return
	if STAGE_BGM_PATHS.is_empty():
		return
	var path: String = STAGE_BGM_PATHS[randi() % STAGE_BGM_PATHS.size()]
	var stream: AudioStream = load(path) as AudioStream
	if stream == null:
		return
	_bgm_player.stream = stream
	_bgm_player.play()


func _play_result_sfx(key: String) -> void:
	if _mute_audio:
		return
	_bgm_player.stop()
	var path: String = ""
	match key:
		"win":
			path = "res://assets/audio/bgm/win.wav"
		"lost":
			path = "res://assets/audio/bgm/lost.wav"
	if path.is_empty():
		return
	var stream: AudioStream = load(path) as AudioStream
	if stream == null:
		return
	_result_sfx_player.stream = stream
	_result_sfx_player.play()


func _stop_audio() -> void:
	if _bgm_player != null:
		_bgm_player.stop()
		_bgm_player.stream = null
	if _result_sfx_player != null:
		_result_sfx_player.stop()
		_result_sfx_player.stream = null


func _load_bg_anim() -> void:
	_bg_anim_frames.clear()
	_bg_anim_timer = 0.0
	_bg_anim_index = 0
	var frame_count: int = int(stage_data.get("anim_frames", 1))
	var pattern: String = String(stage_data.get("anim_pattern", ""))
	_bg_anim_interval = float(stage_data.get("anim_interval", 0.28))
	if frame_count <= 1 or pattern.is_empty():
		return
	for i in range(frame_count):
		var path: String = "res://%s" % (pattern % i)
		var tex: Texture2D = load(path) as Texture2D
		if tex != null:
			_bg_anim_frames.append(tex)


func _update_bg_anim(delta: float) -> void:
	if _bg_anim_frames.size() <= 1:
		return
	_bg_anim_timer += delta
	if _bg_anim_timer < _bg_anim_interval:
		return
	_bg_anim_timer = 0.0
	_bg_anim_index = (_bg_anim_index + 1) % _bg_anim_frames.size()
	background.texture = _bg_anim_frames[_bg_anim_index]
