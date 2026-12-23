# Fury Fist / 热血飞拳 — HD-2D WebGL Edition (`no-engine`)

![Fury Fist Logo](assets/branding/fury_fist_logo.svg)

![Three.js](https://img.shields.io/badge/Three.js-HD--2D%20WebGL2-049EF4?logo=three.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-2EA44F)
![Languages](https://img.shields.io/badge/Language-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87%20%7C%20English-FFB347)

> Zero-engine HD-2D arcade brawler rebuilt with **Three.js + TypeScript + Custom GLSL Shaders + Web Audio API**.
>
> 基于 **Three.js + TypeScript + 定制 GLSL 着色器 + Web Audio API** 重构的无引擎 HD-2D 街机乱斗游戏。
>
> *Looking for the original Godot 4.6 version? Switch to the `main` branch. / 如需原始 Godot 4.6 工程，请切换至 `main` 分支。*

## Fighters / 可选斗士

| Kunio / 国夫 | Riki / 力奇 | Mike / 麦克 | Ben / 本 | Toraji / 虎次 |
| :---: | :---: | :---: | :---: | :---: |
| ![Kunio](assets/extracted/main/avatar-kunio.png) | ![Riki](assets/extracted/main/avatar-riki.png) | ![Mike](assets/extracted/main/avatar-mike.png) | ![Ben](assets/extracted/main/avatar-ben.png) | ![Toraji](assets/extracted/main/avatar-toraji.png) |

## Highlights / 核心特色

- **Engine-Free HD-2D Renderer / 无引擎 HD-2D 渲染**：
  - Crisp `NearestFilter` pixel-art sprites with **1px dynamic silhouette rim lighting**, hit-flash, squash/stretch springs, special-move pulsing aura, and **afterimage ghost trails**.
  - Selective HDR **`UnrealBloomPass`** + `OutputPass` faithful sRGB colors + dynamic chromatic aberration + radial anime speed lines on Final Blow / K.O.
  - **7 themed arenas** with volumetric god-ray light shafts, tailored particle systems (dust, sparks, snow, waterfall mist, dusk fireflies), **real-time 3D electric rails** (Volt Substation), and **pixel-accurate interactive landmines** (Minefield Roof).
  - **Real-time planar floor reflection shader** with stage-specific ripples & gloss sheen (added in the follow-up polish wave).
- **Complete Arcade Combat / 完整街机战斗系统**：
  - All 5 fighters with 63–64 actions each, 3D `hit_box` / `attack_box` detection, **120ms input buffering**, **tiered hitstop freeze frames**, and **KO slow-motion zoom**.
  - Full combos, double-tap sprint, dash attacks, aerial specials, guard/solid defense, downed follow-ups, mount/ride, lift/throw bowling, and **all signature role grapples** (`hug_front_put`, `hug_back_put`, `elbow`, `kneehit`, `hug_jump`, `lift_jump`, `judo`, `back_judo`, `spin_drill`).
- **5+ Modes / 丰富模式**：
  - `4P Scuffle` / `2v2 Team` / `1v1 Duel` / `Local 2P` / `Training` (hitbox overlay, dummy behavior toggle, combo & move history log) / `Online Battle` (WebSocket room-code multiplayer).
- **Studio Web Audio & Controls / 音效与操控**：
  - All 7 looping `.ogg` stage BGMs + `.wav` SFX with randomized pitch jitter, synthesized punch sub-bass thump, electric zap, mine explosion, and slow-mo low-pass filter ducking.
  - Remappable keyboard bindings with automatic conflict swapping + **dual Gamepad API support** + persistent `localStorage` config.

## Quick Start / 快速开始

```bash
npm install
npm run dev
```

To build for production / 构建生产包：

```bash
npm run build
npm run preview
```

One-command production server (serves both the game UI and WebSocket relay on `http://localhost:8787`) / 一键启动生产服（同时托管前端与联机中继）：

```bash
npm run build && npm start
```

Prebuilt standalone and static web packages are available on the [Releases](https://github.com/KFCheems/Fury-Fist/releases) page. / 也可直接前往 Releases 页面下载预构建的开箱即用包与纯静态包。

To run the WebSocket relay server separately for LAN / online play / 独立启动联机中继服务器：

```bash
npm run server
```

## Controls / 操作说明

| Action / 操作 | P1 (Default / 默认) | P2 Local / 双人同屏 |
| --- | --- | --- |
| Move / 移动 | `W / A / S / D` | `Arrow Keys` |
| Sprint / 冲刺 | Double-tap `A` or `D` | Double-tap `←` or `→` |
| Punch (A) / 拳击 | `J` | `,` (Comma) |
| Kick (B) / 踢击 | `K` | `.` (Period) |
| Guard / 防御 | `L` | `/` (Slash) |
| Jump / 跳跃 | `Space` | `Right Shift` |
| Pause / 暂停 | `Esc` | `Esc` |

Gamepads are supported automatically (Stick/D-Pad Move, X/A Punch, Y/B Kick, RB/RT Guard, LB/LT Jump).

### Training Mode Shortcuts / 训练场快捷键

- `H` — Toggle 3D Hitbox / Attackbox overlay / 开关 3D 判定框与攻击框
- `T` — Cycle Dummy behavior (`Stand` / `Guard` / `Attack`) / 切换假人行为
- `F` — Toggle live Frame & State readout / 开关实时帧与状态面板
- `R` — Reset fighter positions & HP / 重置站位与体力

## Project Structure / 项目结构

- `index.html`, `vite.config.ts`, `tsconfig.json` — Vite + TypeScript setup & repo asset serving/bundling plugin
- `src/game/` — `fighter.ts`, `battleEngine.ts`, `renderer.ts`, `shaders.ts`, `constants.ts`
- `src/data/` — `gameData.ts`, `stageThemes.ts`
- `src/audio/` — `audioEngine.ts`
- `src/input/` — `inputManager.ts`
- `src/config/` — `gameConfig.ts`
- `src/i18n/` — `localization.ts`
- `src/ui/` — `app.ts`, `styles.css`
- `src/net/` — WebSocket multiplayer protocol & client (host-authoritative room-code relay)
- `server/` — Lightweight Node WebSocket relay server
- `assets/` & `resources/data/` — Committed runtime pixel sprites, stages, audio, branding, and JSON data

## License / 许可协议

Code is released under the MIT License. See [LICENSE](LICENSE). Please review the provenance and licensing of extracted upstream assets before redistributing publicly.
