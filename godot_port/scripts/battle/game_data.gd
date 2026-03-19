extends RefCounted
class_name GameData

static var _cache: Dictionary = {}

static var _role_name_fallbacks: Dictionary = {
	"kunio": "国夫",
	"riki": "阿力",
	"mike": "姬山",
	"ben": "御堂",
	"toraji": "寅",
}

static var _skill_labels: Dictionary = {
	"mach_a_attack": "高速拳",
	"mach_b_attack": "高速踢",
	"big_elbow": "肘压",
	"guillotine": "断头台",
	"tornado_attack": "龙卷攻击",
	"jump_spinkick": "高跳旋转落踢",
	"bombkick": "爆裂踢",
	"solid_defense": "磐石防御",
	"spinhit": "自旋击",
	"mach_stomp": "高速踩踏",
	"hug_front_put": "正面抱摔",
	"hug_back_put": "背面抱摔",
	"elbow": "肘击",
	"kneehit": "膝撞",
	"hug_jump": "抱跳摔",
	"lift_jump": "举跳摔",
	"judo": "柔道摔",
	"back_judo": "背摔",
	"final_blow": "终结一击",
	"a_finalblow": "终结一击",
	"b_finalblow": "终结一击",
}


static func _load_json(path: String) -> Variant:
	if _cache.has(path):
		return _cache[path]
	var file: FileAccess = FileAccess.open(path, FileAccess.READ)
	if file == null:
		push_error("Failed to open data file: %s" % path)
		return {}
	var parsed: Variant = JSON.parse_string(file.get_as_text())
	if parsed == null:
		push_error("Failed to parse JSON: %s" % path)
		return {}
	_cache[path] = parsed
	return parsed


static func _normalize_role(role: Dictionary) -> Dictionary:
	var result: Dictionary = role.duplicate(true)
	var role_id: String = String(result.get("id", ""))
	if _role_name_fallbacks.has(role_id):
		result["name"] = _role_name_fallbacks[role_id]
	return result


static func load_roles() -> Dictionary:
	var payload: Dictionary = _load_json("res://resources/data/roles.json")
	var normalized_roles: Array = []
	for role in payload.get("roles", []):
		normalized_roles.append(_normalize_role(role))
	return {"roles": normalized_roles}


static func load_stage(stage_id: String = "default") -> Dictionary:
	var stages: Dictionary = _load_json("res://resources/data/stages.json")
	for stage in stages.get("stages", []):
		if stage.get("id", "") == stage_id:
			return stage
	return {}


static func load_role(role_id: String) -> Dictionary:
	var roles: Dictionary = load_roles()
	for role in roles.get("roles", []):
		if role.get("id", "") == role_id:
			var action_path: String = "res://%s" % role.get("action_data", "")
			var action_data: Dictionary = _load_json(action_path)
			var result: Dictionary = role.duplicate(true)
			result["actions"] = action_data.get("actions", {})
			return result
	return {}


static func get_role_ids() -> Array[String]:
	var ids: Array[String] = []
	var roles: Dictionary = load_roles()
	for role in roles.get("roles", []):
		ids.append(String(role.get("id", "")))
	return ids


static func get_skill_label(skill_id: String) -> String:
	return String(_skill_labels.get(skill_id, skill_id))
