extends Control

const BATTLE_SCENE: PackedScene = preload("res://scenes/battle/BattleScene.tscn")

@onready var tiled_background: TextureRect = $Background
@onready var logo: TextureRect = $MenuLayer/Logo
@onready var main_menu: VBoxContainer = $MenuLayer/MainMenu
@onready var submenu_panel: Panel = $MenuLayer/SubmenuPanel
@onready var submenu_title: Label = $MenuLayer/SubmenuPanel/Title
@onready var submenu_buttons: VBoxContainer = $MenuLayer/SubmenuPanel/Buttons
@onready var footer_label: Label = $MenuLayer/FooterLabel
@onready var front_wave_a: Sprite2D = $MenuLayer/FrontWaveA
@onready var front_wave_b: Sprite2D = $MenuLayer/FrontWaveB
@onready var back_wave_a: Sprite2D = $MenuLayer/BackWaveA
@onready var back_wave_b: Sprite2D = $MenuLayer/BackWaveB
@onready var role_select: Panel = $RoleSelectLayer/RoleSelect
@onready var role_name: Label = $RoleSelectLayer/RoleSelect/Info/RoleName
@onready var role_preview: TextureRect = $RoleSelectLayer/RoleSelect/Info/PreviewBox/Preview
@onready var hp_value: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/HpValue
@onready var punch_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/PunchBar
@onready var kick_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/KickBar
@onready var defense_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/DefenseBar
@onready var throw_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/ThrowBar
@onready var speed_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/SpeedBar
@onready var skill_list: Label = $RoleSelectLayer/RoleSelect/Skills/SkillList
@onready var message_dialog: AcceptDialog = $MessageDialog
@onready var battle_host: Node = $BattleHost

var _selected_role_index: int = 0
var _role_ids: Array[String] = []
var _preview_frames: Array = []
var _preview_index: int = 0
var _preview_elapsed: float = 0.0
var _front_wave_width: float = 0.0
var _back_wave_width: float = 0.0
var _current_submenu: String = ""
var _current_battle: BattleScene


func _ready() -> void:
	_role_ids = GameData.get_role_ids()
	tiled_background.texture = load("res://assets/extracted/main/background-image.png") as Texture2D
	logo.texture = load("res://assets/extracted/main/main-logo.png") as Texture2D
	front_wave_a.texture = load("res://assets/extracted/main/front-wave-img.png") as Texture2D
	front_wave_b.texture = front_wave_a.texture
	back_wave_a.texture = load("res://assets/extracted/main/back-wave-img.png") as Texture2D
	back_wave_b.texture = back_wave_a.texture
	_front_wave_width = front_wave_a.texture.get_width()
	_back_wave_width = back_wave_a.texture.get_width()
	_reset_waves()
	footer_label.text = "Powered By LCUI"
	role_select.visible = false
	submenu_panel.visible = false
	_setup_main_menu()
	_setup_role_select()


func _process(delta: float) -> void:
	_animate_waves(delta)
	_advance_role_preview(delta)


func _setup_main_menu() -> void:
	for child in main_menu.get_children():
		if child is Button:
			child.pressed.connect(_on_main_menu_pressed.bind(child.name))
	for child in submenu_buttons.get_children():
		if child is Button:
			child.pressed.connect(_on_submenu_pressed.bind(child.name))


func _setup_role_select() -> void:
	$RoleSelectLayer/RoleSelect/Buttons/PrevButton.pressed.connect(_on_prev_role)
	$RoleSelectLayer/RoleSelect/Buttons/NextButton.pressed.connect(_on_next_role)
	$RoleSelectLayer/RoleSelect/Buttons/SelectButton.pressed.connect(_on_confirm_role)
	$RoleSelectLayer/RoleSelect/Buttons/BackButton.pressed.connect(_on_cancel_role)
	for bar in [punch_bar, kick_bar, defense_bar, throw_bar, speed_bar]:
		bar.max_value = 300
	_update_role_selection()


func _on_main_menu_pressed(action: String) -> void:
	match action:
		"SingleGame":
			_current_submenu = "single"
			submenu_title.text = "Single Game"
			submenu_panel.visible = true
			_set_submenu_buttons(true, true, false, false)
		"NetworkBattle":
			_show_message("Network battle is not implemented yet.")
		"Options":
			_show_message("Options UI is not implemented yet.")
		"Help":
			_show_message("Help and about windows are not implemented yet.")
		"Quit":
			get_tree().quit()


func _on_submenu_pressed(action: String) -> void:
	match action:
		"Mode2v2":
			_show_message("2v2 mode was not implemented in the original build either.")
		"Scuffle":
			_show_role_select()
		"Back":
			submenu_panel.visible = false
			_current_submenu = ""


func _set_submenu_buttons(show_2v2: bool, show_scuffle: bool, show_placeholder_a: bool, show_placeholder_b: bool) -> void:
	$MenuLayer/SubmenuPanel/Buttons/Mode2v2.visible = show_2v2
	$MenuLayer/SubmenuPanel/Buttons/Scuffle.visible = show_scuffle
	$MenuLayer/SubmenuPanel/Buttons/UnusedA.visible = show_placeholder_a
	$MenuLayer/SubmenuPanel/Buttons/UnusedB.visible = show_placeholder_b
	$MenuLayer/SubmenuPanel/Buttons/Back.visible = true


func _show_role_select() -> void:
	role_select.visible = true
	submenu_panel.visible = false
	_selected_role_index = 0
	_update_role_selection()


func _on_prev_role() -> void:
	_selected_role_index = wrapi(_selected_role_index - 1, 0, _role_ids.size())
	_update_role_selection()


func _on_next_role() -> void:
	_selected_role_index = wrapi(_selected_role_index + 1, 0, _role_ids.size())
	_update_role_selection()


func _on_confirm_role() -> void:
	role_select.visible = false
	_start_battle(_role_ids[_selected_role_index])


func _on_cancel_role() -> void:
	role_select.visible = false
	submenu_panel.visible = true


func _update_role_selection() -> void:
	if _role_ids.is_empty():
		return
	var role_id: String = _role_ids[_selected_role_index]
	var role_data: Dictionary = GameData.load_role(role_id)
	role_name.text = String(role_data.get("name", role_id))
	var stats: Dictionary = role_data.get("stats", {})
	hp_value.text = str(stats.get("max_hp", 0))
	punch_bar.value = float(stats.get("punch", 0))
	kick_bar.value = float(stats.get("kick", 0))
	defense_bar.value = float(stats.get("defense", 0))
	throw_bar.value = float(stats.get("throw", 0))
	speed_bar.value = float(stats.get("speed", 0))
	var skill_lines: Array[String] = []
	for skill_id in role_data.get("skills", []):
		skill_lines.append(GameData.get_skill_label(String(skill_id)))
	skill_list.text = "\n".join(skill_lines)
	_preview_frames = role_data.get("actions", {}).get("start", {}).get("frames", [])
	_preview_index = 0
	_preview_elapsed = 0.0
	_apply_preview_frame()


func _apply_preview_frame() -> void:
	if _preview_frames.is_empty():
		role_preview.texture = null
		return
	var frame: Dictionary = _preview_frames[_preview_index]
	role_preview.texture = load("res://%s" % frame.get("texture", ""))


func _advance_role_preview(delta: float) -> void:
	if not role_select.visible or _preview_frames.is_empty():
		return
	_preview_elapsed += delta
	var duration: float = float(_preview_frames[_preview_index].get("duration_sec", 0.1))
	if _preview_elapsed < duration:
		return
	_preview_elapsed = 0.0
	_preview_index = (_preview_index + 1) % _preview_frames.size()
	_apply_preview_frame()


func _start_battle(player_role_id: String) -> void:
	main_menu.visible = false
	submenu_panel.visible = false
	footer_label.visible = false
	logo.visible = false
	var cpu_roles: Array[String] = _pick_unique_cpu_roles(player_role_id, 3)
	_current_battle = BATTLE_SCENE.instantiate() as BattleScene
	battle_host.add_child(_current_battle)
	_current_battle.exit_requested.connect(_on_battle_exit_requested)
	_current_battle.start_session({
		"player_role_id": player_role_id,
		"cpu_role_ids": cpu_roles,
	})
	$MenuLayer.visible = false
	$BattleHost.visible = true


func _on_battle_exit_requested() -> void:
	if _current_battle != null:
		_current_battle.queue_free()
		_current_battle = null
	$BattleHost.visible = false
	$MenuLayer.visible = true
	main_menu.visible = true
	footer_label.visible = true
	logo.visible = true
	submenu_panel.visible = false
	role_select.visible = false


func _pick_unique_cpu_roles(player_role_id: String, amount: int) -> Array[String]:
	var choices: Array[String] = []
	for role_id in _role_ids:
		if role_id != player_role_id:
			choices.append(role_id)
	choices.shuffle()
	var result: Array[String] = []
	for i in range(min(amount, choices.size())):
		result.append(choices[i])
	return result


func _animate_waves(delta: float) -> void:
	var front_speed: float = 48.0 * delta
	var back_speed: float = 18.0 * delta
	front_wave_a.position.x -= front_speed
	front_wave_b.position.x -= front_speed
	back_wave_a.position.x -= back_speed
	back_wave_b.position.x -= back_speed
	if front_wave_a.position.x <= -_front_wave_width:
		front_wave_a.position.x = front_wave_b.position.x + _front_wave_width
	if front_wave_b.position.x <= -_front_wave_width:
		front_wave_b.position.x = front_wave_a.position.x + _front_wave_width
	if back_wave_a.position.x <= -_back_wave_width:
		back_wave_a.position.x = back_wave_b.position.x + _back_wave_width
	if back_wave_b.position.x <= -_back_wave_width:
		back_wave_b.position.x = back_wave_a.position.x + _back_wave_width


func _reset_waves() -> void:
	front_wave_a.position = Vector2(0.0, 515.0)
	front_wave_b.position = Vector2(_front_wave_width, 515.0)
	back_wave_a.position = Vector2(0.0, 500.0)
	back_wave_b.position = Vector2(_back_wave_width, 500.0)


func _show_message(text: String) -> void:
	message_dialog.dialog_text = text
	message_dialog.popup_centered()
