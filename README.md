# CROSSFIRE // Arena

A zero-dependency, local 2-player **2D Top-Down Tactical Split-Screen Shooting Game** built with HTML5 Canvas, CSS, and the Web Audio API.

## Features

- **True Split-Screen Viewports**: Independent left (Player 1) and right (Player 2) cameras with smooth look-ahead, impact screen shake, military HUD, and per-viewport tactical minimaps.
- **Two Game Modes**:
  - **1v1 PvP Duel**: Best-of-5 rounds (first to 3 wins) with contested pickups and brief minimap radar pings on gunfire.
  - **2P Co-op Survival**: Defend against escalating waves of **Rifleman**, **Breacher**, and **Juggernaut** hostiles. If one operator goes down, they respawn on the next wave when their partner clears the current wave.
- **Two Tactical Arenas**:
  - **COMPOUND**: Open courtyard with concrete bunkers, destructible crates, and low sandbag cover.
  - **WAREHOUSE**: Tight close-quarters corridors and supply lanes.
- **Tactical Environment**:
  - Solid concrete walls block movement and bullets.
  - Destructible wooden crates absorb damage, crack visibly, and shatter into debris.
  - Low sandbag cover blocks movement while allowing bullets to pass over.
- **4-Weapon Arsenal**:
  1. **M4 TACTICAL** (Assault Rifle) — Balanced all-rounder with a 30-round magazine.
  2. **M870 BREACHER** (Shotgun) — 6-pellet close-range burst with a 6-round tube.
  3. **MP5 RECON** (SMG) — High fire rate, 35-round magazine, and faster movement speed.
  4. **MK14 MARKSMAN** (DMR) — High-damage, high-velocity precision rifle with a laser sight.
- **Procedural Web Audio SFX**: Synthesized gunshots, reloads, bullet impacts, crate breaks, dashes, and pickups (no external audio assets required).

---

## Controls

| Action | Player 1 (Left Screen) | Player 2 (Right Screen) | Gamepad (P1 / P2) |
| :--- | :--- | :--- | :--- |
| **Move** | `W` `A` `S` `D` | `Arrow Keys` | Left Stick |
| **Aim** | `Q` / `E` *(or Mouse Aim)* | `,` / `.` | Right Stick |
| **Fire** | `Space` *(or Left Click)* | `Enter` or `/` | `RT` (Right Trigger) |
| **Reload** | `R` | `'` (Quote) | `X` / Square |
| **Tactical Dash** | `Left Shift` | `Right Shift` | `LB` / L1 |
| **Switch Weapon** | `1` – `4` | `[` / `]` | `Y` / Triangle |

- **Optional P1 Mouse Aim**: Toggle **Mouse Aim + Left Click Fire** in the main menu to let Player 1 aim with the cursor on the left viewport while Player 2 uses the keyboard or a gamepad.
- **Shortcuts**: `Esc` or `P` to pause/resume · `M` to toggle sound effects.

---

## Running the Game

No build step or dependencies are required.

- **Direct Open**: Double-click `index.html` to open it in any modern browser.
- **Local Server (Optional)**:
  ```bash
  python -m http.server 8000
  ```
  Then open `http://localhost:8000` in your browser.

---

## Project Structure

```text
shooting_game/
├── index.html          # Entry point, canvas shell, and menu/pause/results overlays
├── styles.css          # Military HUD and overlay styling
├── README.md           # Documentation
└── src/
    ├── constants.js    # Weapons, enemies, pickups, and arena map layouts
    ├── audio.js        # Procedural Web Audio API sound synthesizer
    ├── input.js        # Keyboard, optional P1 Mouse Aim, and Gamepad API input
    ├── map.js          # Arena parser, destructible crates, collision, and raycasting
    ├── entities.js     # Player and Enemy AI classes
    ├── renderer.js     # Split-screen camera rendering, HUD, and minimaps
    └── game.js         # Core loop, physics, PvP rounds, and Co-op wave logic
```
