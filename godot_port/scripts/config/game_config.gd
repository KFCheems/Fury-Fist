extends Node

const CONFIG_PATH: String = "user://config.cfg"

const DEFAULT_KEYS: Dictionary = {
	"p1_left": KEY_A,
	"p1_right": KEY_D,
	"p1_up": KEY_W,
	"p1_down": KEY_S,
	"p1_attack_a": KEY_J,
	"p1_attack_b": KEY_K,
	"p1_defend": KEY_L,
	"p1_jump": KEY_SPACE,
}

var windowed: bool = true
var key_bindings: Dictionary = {}


func _ready() -> void:
	key_bindings = DEFAULT_KEYS.duplicate()
	_ensure_menu_actions()
	load_config()
	_apply_key_bindings()


func load_config() -> void:
	var config: ConfigFile = ConfigFile.new()
	if config.load(CONFIG_PATH) != OK:
		return
	windowed = config.get_value("display", "windowed", true)
	for action_name in DEFAULT_KEYS.keys():
		var key_code: int = config.get_value("keys", action_name, int(DEFAULT_KEYS[action_name]))
		key_bindings[action_name] = key_code


func save_config() -> void:
	var config: ConfigFile = ConfigFile.new()
	config.set_value("display", "windowed", windowed)
	for action_name in key_bindings.keys():
		config.set_value("keys", action_name, int(key_bindings[action_name]))
	config.save(CONFIG_PATH)


func set_key_binding(action_name: String, key_code: int) -> void:
	key_bindings[action_name] = key_code
	_remap_action(action_name, key_code)
	save_config()


func reset_to_defaults() -> void:
	key_bindings = DEFAULT_KEYS.duplicate()
	_apply_key_bindings()
	save_config()


func _apply_key_bindings() -> void:
	for action_name in key_bindings.keys():
		_remap_action(action_name, int(key_bindings[action_name]))


func _remap_action(action_name: String, key_code: int) -> void:
	if not InputMap.has_action(action_name):
		return
	InputMap.action_erase_events(action_name)
	var event: InputEventKey = InputEventKey.new()
	event.keycode = key_code as Key
	InputMap.action_add_event(action_name, event)


func _ensure_menu_actions() -> void:
	_ensure_action_has_key("ui_accept", KEY_ENTER)
	_ensure_action_has_key("ui_accept", KEY_KP_ENTER)
	_ensure_action_has_key("ui_cancel", KEY_ESCAPE)
	_ensure_action_has_key("ui_up", KEY_W)
	_ensure_action_has_key("ui_up", KEY_UP)
	_ensure_action_has_key("ui_down", KEY_S)
	_ensure_action_has_key("ui_down", KEY_DOWN)
	_ensure_action_has_key("ui_left", KEY_A)
	_ensure_action_has_key("ui_left", KEY_LEFT)
	_ensure_action_has_key("ui_right", KEY_D)
	_ensure_action_has_key("ui_right", KEY_RIGHT)


func _ensure_action_has_key(action_name: String, key_code: int) -> void:
	if not InputMap.has_action(action_name):
		InputMap.add_action(action_name)
	for existing in InputMap.action_get_events(action_name):
		if existing is InputEventKey:
			var key_event: InputEventKey = existing as InputEventKey
			if int(key_event.keycode) == key_code or int(key_event.physical_keycode) == key_code:
				return
	var event: InputEventKey = InputEventKey.new()
	event.keycode = key_code as Key
	event.physical_keycode = key_code as Key
	InputMap.action_add_event(action_name, event)


static func get_key_label(key_code: int) -> String:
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
		_:
			var label: String = OS.get_keycode_string(key_code as Key)
			if label.is_empty():
				return "Key %d" % key_code
			return label
