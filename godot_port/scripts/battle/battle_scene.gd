extends Node2D
class_name BattleScene

signal exit_requested()

const FIGHTER_SCENE: PackedScene = preload("res://scenes/battle/Fighter.tscn")

@onready var background: Sprite2D = $StageRoot/Background
@onready var fighters_root: Node2D = $StageRoot/Fighters
@onready var camera: Camera2D = $StageRoot/Camera2D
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

var stage_data: Dictionary = {}
var session_data: Dictionary = {}
var stage_rect: Rect2 = Rect2()
var fighters: Array[Fighter] = []
var battle_finished: bool = false


func _ready() -> void:
	pass


func start_session(session: Dictionary) -> void:
	session_data = session
	battle_finished = false
	for child in fighters_root.get_children():
		child.queue_free()
	fighters.clear()
	_load_stage()
	_spawn_fighters()
	_configure_ui()


func _process(_delta: float) -> void:
	if fighters.size() >= 2:
		_update_camera()
		_check_battle_state()
	if Input.is_action_just_pressed("ui_cancel"):
		exit_requested.emit()


func _load_stage() -> void:
	stage_data = GameData.load_stage("default")
	var size_values: Array = stage_data.get("size", [1280, 510])
	var stage_size: Vector2 = Vector2(float(size_values[0]), float(size_values[1]))
	var texture: Texture2D = load("res://%s" % stage_data.get("background", ""))
	background.texture = texture
	background.position = stage_size / 2.0
	camera.position = Vector2(400.0, stage_size.y / 2.0)
	stage_rect = Rect2(
		Vector2(float(stage_data.get("land_origin", [20, 268])[0]), float(stage_data.get("land_origin", [20, 268])[1])),
		Vector2(float(stage_data.get("land_size", [1240, 242])[0]), float(stage_data.get("land_size", [1240, 242])[1]))
	)


func _spawn_fighters() -> void:
	var roster: Array[Dictionary] = []
	roster.append({
		"role_id": String(session_data.get("player_role_id", "kunio")),
		"mode": "human",
		"prefix": "p1",
	})
	for role_id in session_data.get("cpu_role_ids", []):
		roster.append({
			"role_id": String(role_id),
			"mode": "cpu",
			"prefix": "",
		})

	for entry in roster:
		var fighter: Fighter = FIGHTER_SCENE.instantiate() as Fighter
		fighters_root.add_child(fighter)
		fighter.setup(GameData.load_role(entry["role_id"]), stage_rect, entry["mode"], entry["prefix"])
		fighter.hp_changed.connect(_on_fighter_hp_changed.bind(fighter))
		fighter.defeated.connect(_on_fighter_defeated.bind(fighter))
		fighters.append(fighter)

	for fighter in fighters:
		var others: Array[Fighter] = []
		for other in fighters:
			if other != fighter:
				others.append(other)
		fighter.set_opponents(others)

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
	help_label.text = "WASD Move  Double Tap A/D Run  J Punch  K Kick  L Guard  Space Jump  Esc Menu"
	info_label.text = "4-Player Scuffle"
	for i in range(name_labels.size()):
		if i >= fighters.size():
			name_labels[i].text = ""
			hp_bars[i].visible = false
			continue
		hp_bars[i].visible = true
		var fighter: Fighter = fighters[i]
		var suffix: String = ""
		if fighter.control_mode == "cpu":
			suffix = " CPU"
		elif i == 0:
			suffix = " 1P"
		name_labels[i].text = "%s%s" % [fighter.role_data.get("name", "Role"), suffix]
		hp_bars[i].max_value = fighter.max_hp
		hp_bars[i].value = fighter.hp


func _on_fighter_hp_changed(current_hp: int, _max_hp: int, fighter: Fighter) -> void:
	var fighter_index: int = fighters.find(fighter)
	if fighter_index >= 0 and fighter_index < hp_bars.size():
		hp_bars[fighter_index].value = current_hp


func _on_fighter_defeated(_defeated_fighter: Fighter, fighter: Fighter) -> void:
	var fighter_index: int = fighters.find(fighter)
	if fighter_index >= 0 and fighter_index < name_labels.size():
		name_labels[fighter_index].modulate = Color(0.7, 0.4, 0.4, 1.0)


func _check_battle_state() -> void:
	if battle_finished:
		return
	var living: Array[Fighter] = []
	for fighter in fighters:
		if not fighter.is_defeated():
			living.append(fighter)
	if living.size() > 1:
		return
	battle_finished = true
	if living.is_empty():
		info_label.text = "Draw  |  Press Esc to return"
		return
	var winner: Fighter = living[0]
	var title: String = String(winner.role_data.get("name", "Winner"))
	if winner.control_mode == "cpu":
		title += " CPU"
	else:
		title += " 1P"
	info_label.text = "%s Wins  |  Press Esc to return" % title


func _update_camera() -> void:
	var living_positions: Array[float] = []
	for fighter in fighters:
		if not fighter.is_defeated():
			living_positions.append(fighter.ground_position.x)
	if living_positions.is_empty():
		return
	var target_x: float = 0.0
	for x in living_positions:
		target_x += x
	target_x /= living_positions.size()
	var viewport_size: Vector2 = get_viewport_rect().size
	var min_x: float = viewport_size.x / 2.0
	var max_x: float = float(stage_data.get("size", [1280, 510])[0]) - viewport_size.x / 2.0
	camera.position.x = clampf(target_x, min_x, max_x)
