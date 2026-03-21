extends SceneTree

const FIGHTER_SCENE := preload("res://scenes/battle/Fighter.tscn")
const ROLES_PATH := "res://resources/data/roles.json"

func _initialize() -> void:
	var roles_file := FileAccess.open(ROLES_PATH, FileAccess.READ)
	if roles_file == null:
		print("ASSERT FAIL: roles.json missing")
		return
	var parsed: Variant = JSON.parse_string(roles_file.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		print("ASSERT FAIL: roles.json parse failed")
		return
	var role_entry: Dictionary = {}
	for entry_variant in parsed.get("roles", []):
		var entry: Dictionary = entry_variant
		if String(entry.get("id", "")) == "kunio":
			role_entry = entry.duplicate(true)
			break
	if role_entry.is_empty():
		print("ASSERT FAIL: kunio role missing")
		return
	var action_path := "res://" + String(role_entry.get("action_data", "")).trim_prefix("res://")
	var action_file := FileAccess.open(action_path, FileAccess.READ)
	if action_file == null:
		print("ASSERT FAIL: action data missing")
		return
	var actions_parsed: Variant = JSON.parse_string(action_file.get_as_text())
	if typeof(actions_parsed) != TYPE_DICTIONARY:
		print("ASSERT FAIL: action data parse failed")
		return
	role_entry["actions"] = actions_parsed.get("actions", {})

	var victim: Fighter = FIGHTER_SCENE.instantiate()
	var attacker: Fighter = FIGHTER_SCENE.instantiate()
	root.add_child(victim)
	root.add_child(attacker)
	victim.setup(role_entry, Rect2(-1000, -1000, 2000, 2000), "cpu", "p1_")
	attacker.setup(role_entry, Rect2(-1000, -1000, 2000, 2000), "cpu", "p2_")
	victim.current_state = "lying"
	victim.play_action("lying", true)
	victim.be_throw_stand_timer = 1.5
	victim.downed_timer = 0.0
	victim.receive_hit(10, attacker, "normal")
	if victim.be_throw_stand_timer < 1.0:
		print("ASSERT FAIL: prone hit cleared be_throw_stand_timer: %s" % victim.be_throw_stand_timer)
	else:
		print("ASSERT PASS: prone hit preserved be_throw_stand_timer: %s" % victim.be_throw_stand_timer)
