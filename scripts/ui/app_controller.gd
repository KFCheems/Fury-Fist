extends Control

const BATTLE_SCENE: PackedScene = preload("res://scenes/battle/BattleScene.tscn")
const UI_THEME: Theme = preload("res://resources/retro_arcade_theme.tres")

const SPLASH_FADE_IN: float = 1.0
const SPLASH_HOLD: float = 1.0
const SPLASH_FADE_OUT: float = 0.5
const MENU_BUTTON_BASE_FONT_COLOR: Color = Color(0.94902, 0.960784, 0.988235, 1.0)
const MENU_BUTTON_HOVER_FONT_COLOR: Color = Color(1.0, 0.94902, 0.705882, 1.0)
const MENU_BUTTON_FOCUS_FONT_COLOR: Color = Color(1.0, 0.890196, 0.498039, 1.0)
const MENU_BUTTON_FOCUS_HOVER_COLOR: Color = Color(1.0, 0.968627, 0.776471, 1.0)



@onready var tiled_background: TextureRect = $Background
@onready var background_shade: ColorRect = $BackgroundShade
@onready var logo: TextureRect = $MenuLayer/Logo
@onready var main_menu: VBoxContainer = $MenuLayer/MainMenu
@onready var submenu_panel: Panel = $MenuLayer/SubmenuPanel
@onready var submenu_title: Label = $MenuLayer/SubmenuPanel/Title
@onready var submenu_buttons: VBoxContainer = $MenuLayer/SubmenuPanel/Buttons
@onready var single_game_button: Button = $MenuLayer/MainMenu/SingleGame
@onready var network_battle_button: Button = $MenuLayer/MainMenu/NetworkBattle
@onready var options_button: Button = $MenuLayer/MainMenu/Options
@onready var help_button: Button = $MenuLayer/MainMenu/Help
@onready var quit_button: Button = $MenuLayer/MainMenu/Quit

@onready var front_wave_a: Sprite2D = $MenuLayer/FrontWaveA
@onready var front_wave_b: Sprite2D = $MenuLayer/FrontWaveB
@onready var back_wave_a: Sprite2D = $MenuLayer/BackWaveA
@onready var back_wave_b: Sprite2D = $MenuLayer/BackWaveB
@onready var role_select: Panel = $RoleSelectLayer/RoleSelect
@onready var role_select_title: Label = $RoleSelectLayer/RoleSelect/Title
@onready var role_name: Label = $RoleSelectLayer/RoleSelect/Info/RoleName
@onready var role_preview: TextureRect = $RoleSelectLayer/RoleSelect/Info/PreviewBox/Preview
@onready var hp_label: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/HpLabel
@onready var hp_value: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/HpValue
@onready var punch_label: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/PunchLabel
@onready var punch_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/PunchBar
@onready var kick_label: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/KickLabel
@onready var kick_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/KickBar
@onready var defense_label: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/DefenseLabel
@onready var defense_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/DefenseBar
@onready var throw_label: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/ThrowLabel
@onready var throw_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/ThrowBar
@onready var speed_label: Label = $RoleSelectLayer/RoleSelect/Info/StatsGrid/SpeedLabel
@onready var speed_bar: ProgressBar = $RoleSelectLayer/RoleSelect/Info/StatsGrid/SpeedBar
@onready var skill_title: Label = $RoleSelectLayer/RoleSelect/Skills/SkillTitle
@onready var skill_list: RichTextLabel = $RoleSelectLayer/RoleSelect/Skills/SkillList
@onready var prev_role_button: Button = $RoleSelectLayer/RoleSelect/Buttons/PrevButton
@onready var next_role_button: Button = $RoleSelectLayer/RoleSelect/Buttons/NextButton
@onready var select_role_button: Button = $RoleSelectLayer/RoleSelect/Buttons/SelectButton
@onready var back_role_button: Button = $RoleSelectLayer/RoleSelect/Buttons/BackButton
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

# Splash state
var _splash_phase: int = -1  # -1=not started, 0=fade_in, 1=hold, 2=fade_out, 3=done
var _splash_timer: float = 0.0
var _splash_logo: TextureRect = null

# Menu focus
var _menu_focus_index: int = 0
var _active_menu: String = "none"  # "none", "main", "submenu", "role_select"
var _menu_buttons: Array[Button] = []

# Demo battle
var _demo_battle: BattleScene = null

# Menu BGM
var _menu_bgm_player: AudioStreamPlayer = null
var _menu_bgm_index: int = 0
const MENU_BGM_PATHS: Array[String] = [
	"res://assets/audio/bgm/start01.wav",
	"res://assets/audio/bgm/start02.wav",
	"res://assets/audio/bgm/start03.wav",
]


func _ready() -> void:
	_role_ids = GameData.get_role_ids()
	_connect_language_signal()
	tiled_background.texture = load("res://assets/extracted/main/background-image.png") as Texture2D
	front_wave_a.texture = load("res://assets/extracted/main/front-wave-img.png") as Texture2D
	front_wave_b.texture = front_wave_a.texture
	back_wave_a.texture = load("res://assets/extracted/main/back-wave-img.png") as Texture2D
	back_wave_b.texture = back_wave_a.texture
	_front_wave_width = front_wave_a.texture.get_width()
	_back_wave_width = back_wave_a.texture.get_width()
	_reset_waves()
	logo.texture = load("res://assets/branding/fury_fist_logo.svg") as Texture2D

	role_select.visible = false
	submenu_panel.visible = false
	_setup_main_menu()
	_setup_role_select()
	_refresh_localized_text()
	_menu_bgm_player = AudioStreamPlayer.new()
	_menu_bgm_player.bus = "Master"
	_menu_bgm_player.volume_db = -6.0
	add_child(_menu_bgm_player)
	_start_splash()


func _process(delta: float) -> void:
	if _splash_phase >= 0 and _splash_phase < 3:
		_update_splash(delta)
		return
	_animate_waves(delta)
	_advance_role_preview(delta)


func _input(event: InputEvent) -> void:
	if _current_battle == null:
		return
	if not (event is InputEventKey and event.pressed and not event.echo):
		return
	var key_event: InputEventKey = event as InputEventKey
	if key_event.keycode != KEY_ESCAPE and key_event.physical_keycode != KEY_ESCAPE and not key_event.is_action_pressed("ui_cancel"):
		return
	if _current_battle.request_exit_confirm():
		get_viewport().set_input_as_handled()


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_WINDOW_FOCUS_IN:
		_update_menu_focus()


func _unhandled_input(event: InputEvent) -> void:
	if _splash_phase >= 0 and _splash_phase < 3:
		if event is InputEventKey and event.pressed:
			_finish_splash()
		return
	if not (event is InputEventKey and event.pressed):
		return
	var key_event: InputEventKey = event as InputEventKey
	match _active_menu:
		"main":
			_handle_menu_keys(key_event)
		"submenu":
			_handle_menu_keys(key_event)
		"role_select":
			_handle_role_select_keys(key_event)


func _setup_main_menu() -> void:
	for child in main_menu.get_children():
		if child is Button:
			child.pressed.connect(_on_main_menu_pressed.bind(child.name))
			_apply_menu_button_theme(child as Button)
	for child in submenu_buttons.get_children():
		if child is Button:
			child.pressed.connect(_on_submenu_pressed.bind(child.name))
			_apply_menu_button_theme(child as Button)


func _setup_role_select() -> void:
	$RoleSelectLayer/RoleSelect/Buttons/PrevButton.pressed.connect(_on_prev_role)
	$RoleSelectLayer/RoleSelect/Buttons/NextButton.pressed.connect(_on_next_role)
	$RoleSelectLayer/RoleSelect/Buttons/SelectButton.pressed.connect(_on_confirm_role)
	$RoleSelectLayer/RoleSelect/Buttons/BackButton.pressed.connect(_on_cancel_role)
	for button in [prev_role_button, next_role_button, select_role_button, back_role_button]:
		_apply_menu_button_theme(button)
	for bar in [punch_bar, kick_bar, defense_bar, throw_bar, speed_bar]:
		bar.max_value = 300
	_update_role_selection()


func _apply_menu_button_theme(button: Button) -> void:
	if button == null:
		return
	button.theme = UI_THEME
	button.focus_mode = Control.FOCUS_NONE
	button.flat = false


func _connect_language_signal() -> void:
	var config: Node = get_node_or_null("/root/GameConfig")
	if config == null or not config.has_signal("language_changed"):
		return
	if not config.language_changed.is_connected(_on_language_changed):
		config.language_changed.connect(_on_language_changed)


func _on_language_changed(_locale: String) -> void:
	_refresh_localized_text()


func _refresh_localized_text() -> void:
	single_game_button.text = Localization.text("menu.single_game")
	network_battle_button.text = Localization.text("menu.network_battle")
	options_button.text = Localization.text("menu.options")
	help_button.text = Localization.text("menu.help")
	quit_button.text = Localization.text("menu.quit")
	message_dialog.title = Localization.text("menu.notice")
	message_dialog.ok_button_text = Localization.text("dialog.ok")
	role_select_title.text = Localization.text("menu.role_select")
	hp_label.text = Localization.text("role.stats.hp")
	punch_label.text = Localization.text("role.stats.punch")
	kick_label.text = Localization.text("role.stats.kick")
	defense_label.text = Localization.text("role.stats.defense")
	throw_label.text = Localization.text("role.stats.throw")
	speed_label.text = Localization.text("role.stats.speed")
	skill_title.text = Localization.text("role.skills")
	prev_role_button.text = Localization.text("role.prev")
	next_role_button.text = Localization.text("role.next")
	select_role_button.text = Localization.text("role.select")
	back_role_button.text = Localization.text("menu.back")
	_refresh_submenu_text()
	if role_select.visible:
		_update_role_selection()


func _refresh_submenu_text() -> void:
	var back_btn: Button = submenu_buttons.get_node_or_null("Back") as Button
	if back_btn != null:
		back_btn.text = Localization.text("menu.back")
	match _current_submenu:
		"single":
			_apply_single_game_submenu()
		"options":
			_apply_options_submenu()
		"help":
			_apply_help_submenu()
		_:
			var mode_2v2_btn: Button = submenu_buttons.get_node_or_null("Mode2v2") as Button
			if mode_2v2_btn != null:
				mode_2v2_btn.text = Localization.text("menu.mode_2v2")
			var scuffle_btn: Button = submenu_buttons.get_node_or_null("Scuffle") as Button
			if scuffle_btn != null:
				scuffle_btn.text = Localization.text("menu.mode_scuffle")


# --- Splash Screen ---

func _start_splash() -> void:
	_set_menu_overlay_visible(false)
	_splash_logo = TextureRect.new()
	_splash_logo.texture = load("res://assets/branding/fury_fist_logo.svg") as Texture2D
	_splash_logo.stretch_mode = TextureRect.STRETCH_KEEP_CENTERED
	_splash_logo.anchor_right = 1.0
	_splash_logo.anchor_bottom = 1.0
	_splash_logo.modulate = Color(1.0, 1.0, 1.0, 0.0)
	add_child(_splash_logo)
	logo.texture = _splash_logo.texture
	_splash_phase = 0
	_splash_timer = 0.0


func _update_splash(delta: float) -> void:
	_splash_timer += delta
	match _splash_phase:
		0:  # Fade in
			var t: float = minf(_splash_timer / SPLASH_FADE_IN, 1.0)
			_splash_logo.modulate.a = t
			if _splash_timer >= SPLASH_FADE_IN:
				_splash_phase = 1
				_splash_timer = 0.0
		1:  # Hold
			if _splash_timer >= SPLASH_HOLD:
				_splash_phase = 2
				_splash_timer = 0.0
		2:  # Fade out
			var t: float = minf(_splash_timer / SPLASH_FADE_OUT, 1.0)
			_splash_logo.modulate.a = 1.0 - t
			if _splash_timer >= SPLASH_FADE_OUT:
				_finish_splash()


func _finish_splash() -> void:
	_splash_phase = 3
	if _splash_logo != null:
		_splash_logo.queue_free()
		_splash_logo = null
	_set_menu_overlay_visible(true)
	_start_demo_battle()
	_activate_menu("main")
	_start_menu_bgm()


# --- Demo Battle ---

func _start_demo_battle() -> void:
	if _demo_battle != null:
		return
	_demo_battle = BATTLE_SCENE.instantiate() as BattleScene
	_demo_battle.z_index = -10
	_demo_battle.modulate = Color(0.5, 0.5, 0.5, 0.4)
	battle_host.add_child(_demo_battle)
	$BattleHost.visible = true
	(_demo_battle.get_node("Camera2D") as Camera2D).enabled = false
	var demo_hud: CanvasLayer = _demo_battle.get_node_or_null("HUD") as CanvasLayer
	if demo_hud != null:
		demo_hud.visible = false
	var demo_overlay: CanvasItem = _demo_battle.get_node_or_null("HUD/Overlay") as CanvasItem
	if demo_overlay != null:
		demo_overlay.visible = false
	var demo_panel: CanvasItem = _demo_battle.get_node_or_null("HUD/Panel") as CanvasItem
	if demo_panel != null:
		demo_panel.visible = false
	# Run a muted looping CPU-vs-CPU battle behind the menu.
	_demo_battle.start_session({
		"player_role_id": "kunio",
		"player_mode": "cpu",
		"cpu_role_ids": ["riki"],
		"mute_audio": true,
		"loop_demo": true,
	})
	if demo_hud != null:
		demo_hud.visible = false
	if demo_overlay != null:
		demo_overlay.visible = false
	if demo_panel != null:
		demo_panel.visible = false


func _pause_demo_battle() -> void:
	if _demo_battle != null:
		_demo_battle.process_mode = Node.PROCESS_MODE_DISABLED
		_demo_battle.visible = false


func _resume_demo_battle() -> void:
	if _demo_battle != null:
		_demo_battle.process_mode = Node.PROCESS_MODE_INHERIT
		_demo_battle.visible = true
		var demo_hud: CanvasLayer = _demo_battle.get_node_or_null("HUD") as CanvasLayer
		if demo_hud != null:
			demo_hud.visible = false


func _start_menu_bgm() -> void:
	if _menu_bgm_player == null or MENU_BGM_PATHS.is_empty():
		return
	if not _menu_bgm_player.finished.is_connected(_on_menu_bgm_finished):
		_menu_bgm_player.finished.connect(_on_menu_bgm_finished)
	_play_menu_bgm_track()


func _play_menu_bgm_track() -> void:
	var path: String = MENU_BGM_PATHS[_menu_bgm_index % MENU_BGM_PATHS.size()]
	var stream: AudioStream = load(path) as AudioStream
	if stream == null:
		return
	_menu_bgm_player.stream = stream
	_menu_bgm_player.play()


func _on_menu_bgm_finished() -> void:
	_menu_bgm_index = (_menu_bgm_index + 1) % MENU_BGM_PATHS.size()
	_play_menu_bgm_track()


func _stop_menu_bgm() -> void:
	if _menu_bgm_player != null:
		_menu_bgm_player.stop()


# --- Menu Keyboard Navigation ---

func _activate_menu(menu_name: String) -> void:
	_active_menu = menu_name
	_menu_buttons.clear()
	_menu_focus_index = 0
	match menu_name:
		"main":
			for child in main_menu.get_children():
				if child is Button and child.visible:
					_menu_buttons.append(child as Button)
		"submenu":
			for child in submenu_buttons.get_children():
				if child is Button and child.visible:
					_menu_buttons.append(child as Button)
	_update_menu_focus()


func _update_menu_focus() -> void:
	for i in range(_menu_buttons.size()):
		var btn: Button = _menu_buttons[i]
		if i == _menu_focus_index:
			btn.add_theme_color_override("font_color", MENU_BUTTON_FOCUS_FONT_COLOR)
			btn.add_theme_color_override("font_hover_color", MENU_BUTTON_FOCUS_HOVER_COLOR)
			btn.add_theme_color_override("font_pressed_color", MENU_BUTTON_FOCUS_FONT_COLOR)
			btn.add_theme_color_override("font_focus_color", MENU_BUTTON_FOCUS_FONT_COLOR)
		else:
			btn.add_theme_color_override("font_color", MENU_BUTTON_BASE_FONT_COLOR)
			btn.add_theme_color_override("font_hover_color", MENU_BUTTON_HOVER_FONT_COLOR)
			btn.add_theme_color_override("font_pressed_color", MENU_BUTTON_BASE_FONT_COLOR)
			btn.add_theme_color_override("font_focus_color", MENU_BUTTON_BASE_FONT_COLOR)


func _handle_menu_keys(event: InputEventKey) -> void:
	if _menu_buttons.is_empty():
		return
	match event.keycode:
		KEY_W, KEY_UP:
			_menu_focus_index = wrapi(_menu_focus_index - 1, 0, _menu_buttons.size())
			_update_menu_focus()
			get_viewport().set_input_as_handled()
		KEY_S, KEY_DOWN:
			_menu_focus_index = wrapi(_menu_focus_index + 1, 0, _menu_buttons.size())
			_update_menu_focus()
			get_viewport().set_input_as_handled()
		KEY_J, KEY_D, KEY_ENTER, KEY_KP_ENTER:
			if _menu_focus_index < _menu_buttons.size():
				_menu_buttons[_menu_focus_index].emit_signal("pressed")
			get_viewport().set_input_as_handled()
		KEY_K, KEY_A, KEY_ESCAPE:
			if _active_menu == "submenu":
				submenu_panel.visible = false
				_current_submenu = ""
				_activate_menu("main")
			get_viewport().set_input_as_handled()


func _handle_role_select_keys(event: InputEventKey) -> void:
	match event.keycode:
		KEY_A, KEY_LEFT:
			_on_prev_role()
			get_viewport().set_input_as_handled()
		KEY_D, KEY_RIGHT:
			_on_next_role()
			get_viewport().set_input_as_handled()
		KEY_J, KEY_ENTER, KEY_KP_ENTER:
			_on_confirm_role()
			get_viewport().set_input_as_handled()
		KEY_K, KEY_ESCAPE:
			_on_cancel_role()
			get_viewport().set_input_as_handled()


# --- Menu Actions ---

func _on_main_menu_pressed(action: String) -> void:
	match action:
		"SingleGame":
			_show_single_game_submenu()
		"NetworkBattle":
			_show_message(Localization.text("menu.network_unavailable"))
		"Options":
			_show_options_submenu()
		"Help":
			_show_help_submenu()
		"Quit":
			_show_quit_confirm()


func _on_submenu_pressed(action: String) -> void:
	match action:
		"Mode2v2":
			_show_role_select_2v2()
		"Scuffle":
			_show_role_select()
		"TrainingDummy":
			_show_role_select(true)
		"KeyboardSettings":
			_open_keyboard_settings()
		"WindowToggle":
			var config: Node = get_node_or_null("/root/GameConfig")
			if config != null and config.has_method("toggle_window_mode"):
				config.call("toggle_window_mode")
			else:
				var is_fullscreen: bool = DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
				DisplayServer.window_set_mode(
					DisplayServer.WINDOW_MODE_WINDOWED
					if is_fullscreen
					else DisplayServer.WINDOW_MODE_FULLSCREEN
				)
		"LanguageToggle":
			var config: Node = get_node_or_null("/root/GameConfig")
			if config != null and config.has_method("toggle_language"):
				config.call("toggle_language")
			else:
				Localization.set_locale(Localization.get_next_locale(TranslationServer.get_locale()))
				_refresh_localized_text()
		"HowToPlay":
			_show_info_window(Localization.text("help.title"), Localization.text("help.body"))
		"Back":
			submenu_panel.visible = false
			_current_submenu = ""
			_activate_menu("main")


func _show_single_game_submenu() -> void:
	_current_submenu = "single"
	_apply_single_game_submenu()
	submenu_panel.visible = true
	_activate_menu("submenu")


func _show_options_submenu() -> void:
	_current_submenu = "options"
	_apply_options_submenu()
	submenu_panel.visible = true
	_activate_menu("submenu")


func _show_help_submenu() -> void:
	_current_submenu = "help"
	_apply_help_submenu()
	submenu_panel.visible = true
	_activate_menu("submenu")


func _apply_single_game_submenu() -> void:
	submenu_title.text = Localization.text("menu.single_game")
	_set_submenu_buttons(true, true, false, false)
	var training_btn: Button = _find_or_create_submenu_button("TrainingDummy", Localization.text("menu.training_dummy"))
	training_btn.visible = true
	var mode_2v2_btn: Button = submenu_buttons.get_node_or_null("Mode2v2") as Button
	if mode_2v2_btn != null:
		mode_2v2_btn.text = Localization.text("menu.mode_2v2")
	var scuffle_btn: Button = submenu_buttons.get_node_or_null("Scuffle") as Button
	if scuffle_btn != null:
		scuffle_btn.text = Localization.text("menu.mode_scuffle")
	var back_btn: Button = submenu_buttons.get_node_or_null("Back") as Button
	if back_btn != null:
		back_btn.text = Localization.text("menu.back")
		_move_button_before(training_btn, back_btn)


func _apply_options_submenu() -> void:
	submenu_title.text = Localization.text("menu.options")
	for child in submenu_buttons.get_children():
		if child is Button:
			child.visible = false
	var btn_keyboard: Button = _find_or_create_submenu_button("KeyboardSettings", Localization.text("menu.keyboard_settings"))
	btn_keyboard.visible = true
	var btn_window: Button = _find_or_create_submenu_button("WindowToggle", Localization.text("menu.window_toggle"))
	btn_window.visible = true
	var btn_language: Button = _find_or_create_submenu_button("LanguageToggle", _get_language_toggle_text())
	btn_language.visible = true
	var back_btn: Button = submenu_buttons.get_node_or_null("Back") as Button
	if back_btn != null:
		back_btn.visible = true
		back_btn.text = Localization.text("menu.back")


func _apply_help_submenu() -> void:
	submenu_title.text = Localization.text("menu.help")
	for child in submenu_buttons.get_children():
		if child is Button:
			child.visible = false
	var btn_usage: Button = _find_or_create_submenu_button("HowToPlay", Localization.text("menu.how_to_play"))
	btn_usage.visible = true
	var back_btn: Button = submenu_buttons.get_node_or_null("Back") as Button
	if back_btn != null:
		back_btn.visible = true
		back_btn.text = Localization.text("menu.back")


func _find_or_create_submenu_button(btn_name: String, btn_text: String) -> Button:
	var existing: Node = submenu_buttons.get_node_or_null(btn_name)
	if existing != null and existing is Button:
		(existing as Button).text = btn_text
		_apply_menu_button_theme(existing as Button)
		return existing as Button
	var btn: Button = Button.new()
	btn.name = btn_name
	btn.text = btn_text
	_apply_menu_button_theme(btn)
	btn.custom_minimum_size = Vector2(220.0, 42.0)
	btn.pressed.connect(_on_submenu_pressed.bind(btn_name))
	# Insert before Back button
	var back_btn: Node = submenu_buttons.get_node_or_null("Back")
	if back_btn != null:
		submenu_buttons.add_child(btn)
		submenu_buttons.move_child(btn, back_btn.get_index())
	else:
		submenu_buttons.add_child(btn)
	return btn


func _move_button_before(button: Button, anchor_button: Button) -> void:
	if button == null or anchor_button == null or button == anchor_button:
		return
	var anchor_index: int = anchor_button.get_index()
	var target_index: int = anchor_index
	if button.get_index() < anchor_index:
		target_index -= 1
	if button.get_index() == target_index:
		return
	submenu_buttons.move_child(button, max(target_index, 0))


func _get_language_toggle_text() -> String:
	var config: Node = get_node_or_null("/root/GameConfig")
	var current_locale: String = TranslationServer.get_locale()
	if config != null:
		current_locale = String(config.get("language"))
	return Localization.text(
		"menu.language_toggle",
		[Localization.get_locale_display_name(current_locale)]
	)


func _apply_dialog_theme(dialog: Window) -> void:
	if dialog == null:
		return
	dialog.theme = UI_THEME


func _focus_accept_dialog(dialog: AcceptDialog) -> void:
	if dialog == null:
		return
	_apply_dialog_theme(dialog)
	var ok_button: Button = dialog.get_ok_button()
	if ok_button == null:
		return
	ok_button.focus_mode = Control.FOCUS_ALL
	ok_button.call_deferred("grab_focus")


func _show_quit_confirm() -> void:
	var dialog: ConfirmationDialog = ConfirmationDialog.new()
	_apply_dialog_theme(dialog)
	dialog.dialog_text = Localization.text("menu.quit_confirm")
	dialog.ok_button_text = Localization.text("menu.quit_yes")
	dialog.cancel_button_text = Localization.text("menu.quit_no")
	dialog.min_size = Vector2i(460, 180)
	dialog.confirmed.connect(func(): get_tree().quit())
	dialog.canceled.connect(dialog.queue_free)
	dialog.close_requested.connect(dialog.queue_free)
	add_child(dialog)
	dialog.popup_centered(Vector2i(460, 180))
	_focus_accept_dialog(dialog)


func _show_info_window(title_text: String, body_text: String) -> void:
	var dialog: AcceptDialog = AcceptDialog.new()
	_apply_dialog_theme(dialog)
	dialog.title = title_text
	dialog.dialog_text = body_text
	dialog.ok_button_text = Localization.text("dialog.ok")
	dialog.min_size = Vector2i(660, 500)
	dialog.confirmed.connect(dialog.queue_free)
	dialog.canceled.connect(dialog.queue_free)
	dialog.close_requested.connect(dialog.queue_free)
	add_child(dialog)
	dialog.popup_centered(Vector2i(660, 500))
	_focus_accept_dialog(dialog)


func _open_keyboard_settings() -> void:
	var kb_script: GDScript = load("res://scripts/ui/keyboard_settings.gd") as GDScript
	var win: Window = Window.new()
	win.theme = UI_THEME
	win.set_script(kb_script)
	add_child(win)
	win.popup_centered(Vector2i(520, 420))


func _set_submenu_buttons(show_2v2: bool, show_scuffle: bool, show_placeholder_a: bool, show_placeholder_b: bool) -> void:
	# Hide all dynamic buttons first
	for child in submenu_buttons.get_children():
		if child is Button and child.name not in ["Mode2v2", "Scuffle", "UnusedA", "UnusedB", "Back"]:
			child.visible = false
	var node_2v2: Node = submenu_buttons.get_node_or_null("Mode2v2")
	if node_2v2 != null:
		node_2v2.visible = show_2v2
	var node_scuffle: Node = submenu_buttons.get_node_or_null("Scuffle")
	if node_scuffle != null:
		node_scuffle.visible = show_scuffle
	var node_a: Node = submenu_buttons.get_node_or_null("UnusedA")
	if node_a != null:
		node_a.visible = show_placeholder_a
	var node_b: Node = submenu_buttons.get_node_or_null("UnusedB")
	if node_b != null:
		node_b.visible = show_placeholder_b
	$MenuLayer/SubmenuPanel/Buttons/Back.visible = true


var _pending_training_dummy: bool = false
var _pending_2v2: bool = false

func _show_role_select(training_dummy: bool = false) -> void:
	_pending_training_dummy = training_dummy
	_pending_2v2 = false
	role_select.visible = true
	submenu_panel.visible = false
	_selected_role_index = 0
	_active_menu = "role_select"
	_update_role_selection()


func _show_role_select_2v2() -> void:
	_pending_training_dummy = false
	_pending_2v2 = true
	role_select.visible = true
	submenu_panel.visible = false
	_selected_role_index = 0
	_active_menu = "role_select"
	_update_role_selection()


func _on_prev_role() -> void:
	_selected_role_index = wrapi(_selected_role_index - 1, 0, _role_ids.size())
	_update_role_selection()


func _on_next_role() -> void:
	_selected_role_index = wrapi(_selected_role_index + 1, 0, _role_ids.size())
	_update_role_selection()


func _on_confirm_role() -> void:
	role_select.visible = false
	_active_menu = "none"
	var role_id: String = _role_ids[_selected_role_index]
	if _pending_2v2:
		_pending_2v2 = false
		_start_battle_2v2(role_id)
	else:
		_start_battle(role_id, _pending_training_dummy)
		_pending_training_dummy = false


func _on_cancel_role() -> void:
	role_select.visible = false
	_pending_training_dummy = false
	_pending_2v2 = false
	submenu_panel.visible = true
	_activate_menu("submenu")


func _update_role_selection() -> void:
	if _role_ids.is_empty():
		return
	var role_id: String = _role_ids[_selected_role_index]
	var role_data: Dictionary = GameData.load_role(role_id)
	role_name.text = GameData.get_role_display_name(role_data)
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
	skill_list.scroll_to_line(0)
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


func _start_battle(player_role_id: String, training_dummy: bool = false) -> void:
	_pause_demo_battle()
	_stop_menu_bgm()
	main_menu.visible = false
	submenu_panel.visible = false

	logo.visible = false
	var cpu_roles: Array[String] = []
	if training_dummy:
		cpu_roles = [player_role_id]
	else:
		cpu_roles = _pick_unique_cpu_roles(player_role_id, 3)
	_current_battle = BATTLE_SCENE.instantiate() as BattleScene
	battle_host.add_child(_current_battle)
	_current_battle.exit_requested.connect(_on_battle_exit_requested)
	_current_battle.start_session({
		"player_role_id": player_role_id,
		"cpu_role_ids": cpu_roles,
		"training_dummy": training_dummy,
	})
	_set_menu_overlay_visible(false)


func _start_battle_2v2(player_role_id: String) -> void:
	_pause_demo_battle()
	_stop_menu_bgm()
	main_menu.visible = false
	submenu_panel.visible = false
	logo.visible = false
	# Pick 1 random partner + 2 random enemies from remaining roles
	var others: Array[String] = []
	for role_id in _role_ids:
		if role_id != player_role_id:
			others.append(role_id)
	others.shuffle()
	var partner_id: String = others[0]
	var enemy_ids: Array[String] = [others[1], others[2]]
	_current_battle = BATTLE_SCENE.instantiate() as BattleScene
	battle_host.add_child(_current_battle)
	_current_battle.exit_requested.connect(_on_battle_exit_requested)
	_current_battle.start_session({
		"mode": "2v2",
		"player_role_id": player_role_id,
		"partner_role_id": partner_id,
		"enemy_role_ids": enemy_ids,
	})
	_set_menu_overlay_visible(false)


func _on_battle_exit_requested() -> void:
	if _current_battle != null:
		_current_battle.queue_free()
		_current_battle = null
	_set_menu_overlay_visible(true)
	main_menu.visible = true

	logo.visible = true
	submenu_panel.visible = false
	role_select.visible = false
	_resume_demo_battle()
	_activate_menu("main")
	_start_menu_bgm()


func _set_menu_overlay_visible(visible_state: bool) -> void:
	$MenuLayer.visible = visible_state
	background_shade.visible = visible_state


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
	_focus_accept_dialog(message_dialog)
