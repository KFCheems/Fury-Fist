# Punch And Kick Godot Port

This folder contains a playable Godot 4 port-in-progress built from the original LCUI project and the packaged `.data` resources in the workspace root.

## Included

- `tools/build_port_assets.py`
  - Extracts the original `bin/*.data` files into PNG assets.
  - Parses role stats and frame metadata from `upstream_source/src/*.c`.
  - Regenerates JSON data under `resources/data/`.
- `scenes/Main.tscn`
  - App root scene with main menu, submenu flow, role select panel, wave background, and battle handoff.
- `scenes/battle/BattleScene.tscn`
  - Loads the default stage, spawns one human fighter and three CPU fighters, shows four health bars, and supports returning to menu.
- `scripts/battle/fighter.gd`
  - Implements pseudo-3D lane movement (`x/y/z`), jumping, hit detection, damage, and simple CPU target selection.

## Flow And Controls

- Main menu:
  - mouse-driven for now
- Battle:
  - `WASD`: move
  - `J`: punch
  - `K`: kick
  - `L`: defend
  - `Space`: jump
  - `Esc`: return to menu

## Regenerate Imported Data

Run this from the workspace root:

```powershell
py -3 godot_port\tools\build_port_assets.py
```

## Current Scope

This is still not a frame-perfect remake of every original state and skill.

- Ported:
  - main menu shell
  - single game submenu
  - role selection panel
  - stage rendering
  - original sprite frames
  - role stats
  - action frame timing and hit/attack boxes
  - one human fighter vs three CPU fighters
- Not yet ported:
  - keyboard-driven menu navigation
  - all original grab / throw / special-skill transitions
  - original options/help/about windows
  - LAN / config / keyboard-remap UI from the LCUI version
