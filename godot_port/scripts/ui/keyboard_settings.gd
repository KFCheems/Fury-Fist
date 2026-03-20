extends Window

signal closed()

const ACTION_LABELS: Dictionary = {
	"p1_left": "Left",
	"p1_right": "Right",
	"p1_up": "Up",
	"p1_down": "Down",
	"p1_jump": "Jump",
	"p1_defend": "Guard",
	"p1_attack_a": "Punch",
	"p1_attack_b": "Kick",
}

const ACTION_ORDER: Array[String] = [
	"p1_left", "p1_right", "p1_up", "p1_down",
	"p1_attack_a", "p1_attack_b", "p1_defend", "p1_jump",
]

var _key_buttons: Dictionary = {}  # action_name -> Button
var _capturing_action: String = ""
var _capture_overlay: Panel = null
var _capture_label: Label = null


func _ready() -> void:
	title = "Keyboard Settings"
	size = Vector2i(380, 340)
	unresizable = true
	close_requested.connect(_on_close)
	_build_ui()
	_refresh_labels()
	call_deferred("_focus_initial_button")


func _build_ui() -> void:
	var root: VBoxContainer = VBoxContainer.new()
	root.anchor_right = 1.0
	root.anchor_bottom = 1.0
	root.offset_left = 16.0
	root.offset_top = 16.0
	root.offset_right = -16.0
	root.offset_bottom = -16.0
	add_child(root)

	var title_label: Label = Label.new()
	title_label.text = "Click a button, then press the new key"
	title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(title_label)

	root.add_child(HSeparator.new())

	var grid: GridContainer = GridContainer.new()
	grid.columns = 2
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	root.add_child(grid)

	for action_name in ACTION_ORDER:
		var label: Label = Label.new()
		label.text = ACTION_LABELS.get(action_name, action_name)
		label.custom_minimum_size.x = 80.0
		grid.add_child(label)

		var btn: Button = Button.new()
		btn.custom_minimum_size = Vector2(120.0, 36.0)
		btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn.pressed.connect(_on_key_button_pressed.bind(action_name))
		btn.focus_mode = Control.FOCUS_ALL
		grid.add_child(btn)
		_key_buttons[action_name] = btn

	root.add_child(HSeparator.new())

	var btn_row: HBoxContainer = HBoxContainer.new()
	btn_row.alignment = BoxContainer.ALIGNMENT_CENTER
	root.add_child(btn_row)

	var defaults_btn: Button = Button.new()
	defaults_btn.text = "Restore Defaults"
	defaults_btn.pressed.connect(_on_restore_defaults)
	defaults_btn.focus_mode = Control.FOCUS_ALL
	btn_row.add_child(defaults_btn)

	var spacer: Control = Control.new()
	spacer.custom_minimum_size.x = 20.0
	btn_row.add_child(spacer)

	var ok_btn: Button = Button.new()
	ok_btn.text = "OK"
	ok_btn.custom_minimum_size.x = 60.0
	ok_btn.pressed.connect(_on_close)
	ok_btn.focus_mode = Control.FOCUS_ALL
	btn_row.add_child(ok_btn)

	# Capture overlay (hidden by default)
	_capture_overlay = Panel.new()
	_capture_overlay.anchor_right = 1.0
	_capture_overlay.anchor_bottom = 1.0
	_capture_overlay.visible = false
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.0, 0.0, 0.0, 0.75)
	_capture_overlay.add_theme_stylebox_override("panel", style)
	add_child(_capture_overlay)

	_capture_label = Label.new()
	_capture_label.text = "Press the key to use..."
	_capture_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_capture_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_capture_label.anchor_right = 1.0
	_capture_label.anchor_bottom = 1.0
	_capture_overlay.add_child(_capture_label)


func _refresh_labels() -> void:
	var config: Node = get_node_or_null("/root/GameConfig")
	if config == null:
		return
	for action_name in _key_buttons.keys():
		var key_code: int = int(config.key_bindings.get(action_name, 0))
		var btn: Button = _key_buttons[action_name]
		btn.text = _get_key_display(key_code)


func _on_key_button_pressed(action_name: String) -> void:
	_capturing_action = action_name
	_capture_label.text = "Press the key for [%s]..." % ACTION_LABELS.get(action_name, action_name)
	_capture_overlay.visible = true


func _unhandled_key_input(event: InputEvent) -> void:
	if _capturing_action.is_empty():
		return
	if not (event is InputEventKey and event.pressed and not event.echo):
		return
	var key_event: InputEventKey = event as InputEventKey
	var key_code: int = int(key_event.keycode)

	# Validate: only accept printable keys, arrows, space, numpad
	if not _is_valid_key(key_code):
		_capture_label.text = "Invalid key! Try again..."
		get_viewport().set_input_as_handled()
		return

	var config: Node = get_node_or_null("/root/GameConfig")
	if config != null:
		config.set_key_binding(_capturing_action, key_code)

	_capturing_action = ""
	_capture_overlay.visible = false
	_refresh_labels()
	get_viewport().set_input_as_handled()


func _is_valid_key(key_code: int) -> bool:
	# Letters A-Z
	if key_code >= KEY_A and key_code <= KEY_Z:
		return true
	# Digits 0-9
	if key_code >= KEY_0 and key_code <= KEY_9:
		return true
	# Arrow keys
	if key_code in [KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT]:
		return true
	# Space, shift, ctrl, etc.
	if key_code in [KEY_SPACE, KEY_SHIFT, KEY_CTRL, KEY_TAB, KEY_BACKSPACE]:
		return true
	# Numpad
	if key_code >= KEY_KP_0 and key_code <= KEY_KP_9:
		return true
	# Punctuation
	if key_code in [KEY_COMMA, KEY_PERIOD, KEY_SLASH, KEY_SEMICOLON, KEY_APOSTROPHE, KEY_BRACKETLEFT, KEY_BRACKETRIGHT, KEY_MINUS, KEY_EQUAL]:
		return true
	return false


func _get_key_display(key_code: int) -> String:
	match key_code:
		KEY_SPACE:
			return "Space"
		KEY_UP:
			return "Up"
		KEY_DOWN:
			return "Down"
		KEY_LEFT:
			return "Left"
		KEY_RIGHT:
			return "Right"
		KEY_SHIFT:
			return "Shift"
		KEY_CTRL:
			return "Ctrl"
		KEY_TAB:
			return "Tab"
		_:
			var label: String = OS.get_keycode_string(key_code as Key)
			if label.is_empty():
				return "Key %d" % key_code
			return label


func _focus_initial_button() -> void:
	if _key_buttons.has(ACTION_ORDER[0]):
		(_key_buttons[ACTION_ORDER[0]] as Button).grab_focus()


func _on_restore_defaults() -> void:
	var config: Node = get_node_or_null("/root/GameConfig")
	if config != null:
		config.reset_to_defaults()
	_refresh_labels()


func _on_close() -> void:
	closed.emit()
	queue_free()
