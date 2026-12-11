(function (global) {
  'use strict';

  const TacticalArena = (global.TacticalArena = global.TacticalArena || {});

  const PREVENT_CODES = new Set([
    'Space',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Slash',
    'Quote',
  ]);

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.justPressed = new Set();
      this.p1MouseAim = false;
      this.mouseX = 0;
      this.mouseY = 0;
      this.mouseDown = false;
      this.prevPadButtons = { 0: {}, 1: {} };

      this._onKeyDown = (e) => {
        if (PREVENT_CODES.has(e.code)) {
          e.preventDefault();
        }
        if (!this.keys.has(e.code)) {
          this.justPressed.add(e.code);
        }
        this.keys.add(e.code);
      };

      this._onKeyUp = (e) => {
        this.keys.delete(e.code);
      };

      this._onMouseMove = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.mouseX = e.clientX - rect.left;
        this.mouseY = e.clientY - rect.top;
      };

      this._onMouseDown = (e) => {
        if (e.button === 0) {
          this.mouseDown = true;
        }
      };

      this._onMouseUp = (e) => {
        if (e.button === 0) {
          this.mouseDown = false;
        }
      };

      this._onBlur = () => {
        this.keys.clear();
        this.justPressed.clear();
        this.mouseDown = false;
      };

      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);
      global.addEventListener('blur', this._onBlur);
      canvas.addEventListener('mousemove', this._onMouseMove);
      canvas.addEventListener('mousedown', this._onMouseDown);
      global.addEventListener('mouseup', this._onMouseUp);
    }

    setP1MouseAim(enabled) {
      this.p1MouseAim = Boolean(enabled);
    }

    endFrame() {
      this.justPressed.clear();
    }

    _padJustPressed(padIndex, pad, btnIdx) {
      const pressed = Boolean(pad.buttons[btnIdx] && pad.buttons[btnIdx].pressed);
      const prev = Boolean(this.prevPadButtons[padIndex][btnIdx]);
      this.prevPadButtons[padIndex][btnIdx] = pressed;
      return pressed && !prev;
    }

    getPlayerInput(playerId, p1ScreenPos) {
      let moveX = 0;
      let moveY = 0;
      let aimDelta = 0;
      let aimAngleOverride = null;
      let fire = false;
      let reload = false;
      let dash = false;
      let switchDelta = 0;
      let weaponSlot = null;

      if (playerId === 1) {
        if (this.keys.has('KeyA')) moveX -= 1;
        if (this.keys.has('KeyD')) moveX += 1;
        if (this.keys.has('KeyW')) moveY -= 1;
        if (this.keys.has('KeyS')) moveY += 1;

        if (this.p1MouseAim && p1ScreenPos) {
          const dx = this.mouseX - p1ScreenPos.x;
          const dy = this.mouseY - p1ScreenPos.y;
          if (dx * dx + dy * dy > 9) {
            aimAngleOverride = Math.atan2(dy, dx);
          }
          fire = this.mouseDown || this.keys.has('Space');
        } else {
          if (this.keys.has('KeyQ')) aimDelta -= 1;
          if (this.keys.has('KeyE')) aimDelta += 1;
          fire = this.keys.has('Space');
        }

        reload = this.justPressed.has('KeyR');
        dash = this.justPressed.has('ShiftLeft');

        if (this.justPressed.has('Digit1')) weaponSlot = 0;
        else if (this.justPressed.has('Digit2')) weaponSlot = 1;
        else if (this.justPressed.has('Digit3')) weaponSlot = 2;
        else if (this.justPressed.has('Digit4')) weaponSlot = 3;
      } else {
        if (this.keys.has('ArrowLeft')) moveX -= 1;
        if (this.keys.has('ArrowRight')) moveX += 1;
        if (this.keys.has('ArrowUp')) moveY -= 1;
        if (this.keys.has('ArrowDown')) moveY += 1;

        if (this.keys.has('Comma')) aimDelta -= 1;
        if (this.keys.has('Period')) aimDelta += 1;

        fire = this.keys.has('Enter') || this.keys.has('Slash');
        reload = this.justPressed.has('Quote');
        dash = this.justPressed.has('ShiftRight');

        if (this.justPressed.has('BracketLeft')) switchDelta = -1;
        if (this.justPressed.has('BracketRight')) switchDelta = 1;
      }

      // Gamepad support (Pad 0 -> P1, Pad 1 -> P2)
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const padIndex = playerId - 1;
      const pad = pads && pads[padIndex];
      if (pad && pad.connected) {
        const deadzone = 0.22;
        const lx = Math.abs(pad.axes[0] || 0) > deadzone ? pad.axes[0] : 0;
        const ly = Math.abs(pad.axes[1] || 0) > deadzone ? pad.axes[1] : 0;
        if (lx !== 0 || ly !== 0) {
          moveX = lx;
          moveY = ly;
        }

        const rx = pad.axes[2] || 0;
        const ry = pad.axes[3] || 0;
        if (rx * rx + ry * ry > 0.09) {
          aimAngleOverride = Math.atan2(ry, rx);
        }

        if (pad.buttons[7] && (pad.buttons[7].pressed || pad.buttons[7].value > 0.35)) {
          fire = true;
        }
        if (this._padJustPressed(padIndex, pad, 2)) reload = true; // X / Square
        if (this._padJustPressed(padIndex, pad, 4)) dash = true;   // LB / L1
        if (this._padJustPressed(padIndex, pad, 3)) switchDelta = 1; // Y / Triangle
      }

      // Normalize diagonal movement
      const len = Math.hypot(moveX, moveY);
      if (len > 1) {
        moveX /= len;
        moveY /= len;
      }

      return {
        moveX,
        moveY,
        aimDelta,
        aimAngleOverride,
        fire,
        reload,
        dash,
        switchDelta,
        weaponSlot,
      };
    }
  }

  TacticalArena.InputManager = InputManager;
})(window);
