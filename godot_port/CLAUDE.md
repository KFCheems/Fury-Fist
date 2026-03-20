# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Godot 4.6 port of **Punch And Kick**, a beat-em-up fighting game originally built with LCUI/C. This is a port-in-progress — not a frame-perfect remake. The game features 1P vs 3 CPU scuffle battles with five playable characters (kunio, riki, mike, ben, toraji), each with unique player types and skill sets.

## Running the Project

Open in Godot 4.6 editor and run. Main scene: `scenes/Main.tscn`. Viewport: 800x600, stretch mode `canvas_items`.

## Regenerating Game Data from Original Sources

From the **workspace root** (parent of `godot_port/`):
```powershell
py -3 godot_port\tools\build_port_assets.py
```
This extracts PNGs from `bin/*.data` and parses C source files to produce JSON data under `resources/data/`.

## Architecture

### Scene Flow

`Main.tscn` → `app_controller.gd`: Root scene handling main menu, submenu, role selection, and battle lifecycle. Instantiates `BattleScene.tscn` into `$BattleHost` when a battle starts; frees it on exit.

`BattleScene.tscn` → `battle_scene.gd`: Manages stage loading, fighter spawning (1 human + 3 CPU), HUD health bars, camera tracking, and win/draw detection. Emits `exit_requested` signal back to app controller.

`Fighter.tscn` → `fighter.gd`: The core gameplay class (~2500 lines). Each fighter instance handles its own state machine, animation, physics, AI, hit detection, and damage.

### Fighter State Machine

Fighter uses a string-based state machine (`current_state`) with ~60 states mapped to animation actions via `STATE_ACTION_MAP`. Key state categories:
- **Normal**: stance, walk, leftrun/rightrun, ready
- **Attack**: a_attack, b_attack, mach variants, sprint attacks, air attacks
- **Airborne**: jump, sjump, fall, spinhit, bombkick, kick
- **Hit reaction**: hit, hit_fly, hit_fly_fall, lying, tummy, rest
- **Grapple**: catch, be_catch, back_be_catch, ride, lift_stance, throw, push, and role-specific catch skills (hug_front_put, elbow, judo, etc.)

State transitions are driven by `_sync_data()` (input processing) → `_find_runnable_skill()` (priority-based skill resolution) → `_run_skill()` (execution). The skill system uses priority arrays for A-button, B-button, and utility skills.

### Pseudo-3D Movement

Fighters move in a pseudo-3D space: `ground_position` (Vector2 for x/y ground plane) + `z_height` (float for vertical/jump). Visual position is `(ground_position.x, ground_position.y - z_height)`. Z-ordering uses `ground_position.y`.

### Hit Detection

3D axis-aligned bounding boxes (attack_box vs hit_box) from frame data, expanded by `HITBOX_EXPAND_*` constants. Boxes are defined as `[x, y, z, width, depth, height]` in local space, converted to world space accounting for facing direction. A fallback distance check (`_fallback_attack_hits`) catches edge cases.

### Data Pipeline

- `GameData` (static class, `game_data.gd`): Loads and caches JSON from `resources/data/`. All role stats, actions, frame data, and stage config come from here.
- `resources/data/roles.json`: Character definitions (stats, skills, player_type, action_data path).
- `resources/data/actions/<role>.json`: Per-role action frame data (texture paths, durations, hit/attack boxes, offsets).
- `resources/data/stages.json`: Stage background and land bounds.
- Each role has a `player_type` (fighter, martial_artist, kung_fu, judo_master, tiger) that determines which grapple skills are available.

### Asset Organization

- `assets/extracted/roles/<role>/` — sprite frames per character
- `assets/extracted/main/` — UI textures (logo, waves, shadow, avatars)
- `assets/extracted/scenes/` — stage backgrounds
- Assets are loaded at runtime via `load("res://...")` with texture caching in fighter.

### Input Mapping

Player 1 inputs use prefix `p1_`: `p1_left/right/up/down` (WASD), `p1_attack_a` (J), `p1_attack_b` (K), `p1_defend` (L), `p1_jump` (Space). Double-tap left/right within `DOUBLE_TAP_WINDOW` triggers sprinting.

### Config System

`GameConfig` (autoload, `scripts/config/game_config.gd`): Persists key bindings and window mode to `user://config.cfg` using Godot's ConfigFile API. Remaps InputMap at runtime.

### Visual Effects

- `DamageNumber` (`scripts/battle/damage_number.gd`): Floating damage numbers using bitmap font sprites from `assets/extracted/font/`. Expand→shrink→hold→float+fade animation with damage accumulation.
- `LifeBar` (`scripts/ui/life_bar.gd`): Custom-drawn HP bar with 5-color cycling (red→orange→green→blue→purple), white flash overlay on damage, and shadow trail effect.
- `shaders/hit_flash.gdshader`: White flash on fighter sprites when hit.
- Screen shake on heavy hits via camera offset.

## Port Status

Ported: menu shell with full keyboard navigation (WASD/J/K/Enter/Esc), single-game + options + help submenus, role select with keyboard controls, stage rendering, sprite frames, role stats, action frame timing, hit/attack boxes, 1P vs 3 CPU battles, all grapple/throw/catch/ride/lift mechanics, role-specific catch skills, damage number floating text, life bar effects (color cycling/flash/shadow), hit flash shader, screen shake, ESC exit confirmation dialog, splash screen, demo battle behind menu, info windows (How to Play/About/License), config persistence (key bindings/window mode), quit confirmation.

Not yet ported: keyboard remapping UI (interactive key capture), LAN/network battle, 2v2 mode (not in original either), audio/sound effects.
