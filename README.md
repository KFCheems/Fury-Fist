# Fury Fist / 热血飞拳

A playable Godot 4.6 beat-'em-up built from a port of the original **Punch And Kick** project.

**Fury Fist / 热血飞拳** is a fast arcade brawler featuring pseudo-3D lane movement, combo attacks, grapples, throws, 1P vs 3 CPU scuffle battles, and a 2v2 team battle mode.

## Highlights

- Godot 4.6 project, playable out of the box
- 5 playable fighters: Kunio, Riki, Mike, Ben, Toraji
- 2 battle modes:
  - **4-Player Scuffle**
  - **2v2 Team Battle**
- Pseudo-3D movement with jump height and lane depth
- Grapple / throw / lift / ride combat systems
- CPU opponents and AI teammate support
- Keyboard settings, fullscreen toggle, bilingual UI
- Damage numbers, animated life bars, hit flash, screen shake
- Built-in audio and stage/menu BGM

## Controls

### Battle
- `W / A / S / D` - Move
- `J` - Punch
- `K` - Kick
- `L` - Guard
- `Space` - Jump
- `Esc` - Exit battle / return

### Menu
- `W / S` or arrow keys - Move selection
- `Enter` - Confirm
- `Esc` - Back / cancel

## Run

Open the project in **Godot 4.6** and run:

- Main scene: `scenes/Main.tscn`
- Default window size: `800x600`
- Stretch mode: `canvas_items`

## Project Structure

- `project.godot` - Godot project settings
- `scenes/` - Main scene and battle scenes
- `scripts/` - Gameplay, UI, config, and localization logic
- `resources/data/` - Runtime role, action, and stage data
- `assets/` - Audio, extracted sprites, and branding assets
- `shaders/` - Visual effects shaders
- `tools/` - Maintainer utilities

## Current Status

### Implemented
- Splash screen and animated main menu
- Single battle flow and role selection
- 4-player scuffle mode
- 2v2 team battle mode
- Keyboard navigation and keybinding UI
- Language switching (English / 简体中文)
- Window mode toggle and saved config
- Damage numbers, life bars, hit flash, screen shake
- Audio playback and result sounds

### Not Implemented Yet
- Network / LAN battle
- Full upstream parity for every original menu/system feature
- Full maintainer automation for rebuilding all original source assets inside this public repo

## Asset Regeneration

This public repository is intended to be **playable as-is**.

The committed `assets/extracted/` and `resources/data/` contents are the runtime assets used by the game.

`tools/build_port_assets.py` is now considered a **maintainer-only utility**. It depends on original upstream resource files and source code that are **not part of the cleaned public repository layout**. If you are just playing, studying, or modifying the Godot port, you do not need to run it.

## Credits

- Original project basis: **Punch And Kick**
- Godot port and packaging: this repository

## License

Code in this repository is released under the MIT License. See [LICENSE](LICENSE).

If you plan to redistribute the project publicly, review the provenance and licensing status of any extracted upstream game assets before doing so.
