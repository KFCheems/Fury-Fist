import { gameConfig } from '../config/gameConfig';
import type { InputAction, InputSnapshot, KeyBindings } from '../types';

export class InputManager {
  private held = new Set<string>();
  private justPressed = new Set<string>();
  private prevGamepadButtons: Record<number, Record<InputAction, boolean>> = {};
  private captureCallback: ((code: string) => void) | null = null;
  private enabled = true;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.held.clear();
      this.justPressed.clear();
    }
  }

  startKeyCapture(cb: (code: string) => void): void {
    this.captureCallback = cb;
  }

  cancelKeyCapture(): void {
    this.captureCallback = null;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.captureCallback) {
      if (e.code === 'Escape') {
        this.captureCallback = null;
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const cb = this.captureCallback;
      this.captureCallback = null;
      cb(e.code);
      return;
    }

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (!e.repeat && !this.held.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.held.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private onBlur = (): void => {
    this.held.clear();
    this.justPressed.clear();
  };

  private readGamepad(slotIndex: number): Partial<InputSnapshot> {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = pads[slotIndex];
    if (!pad || !pad.connected) return {};

    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const btn = (i: number) => Boolean(pad.buttons[i]?.pressed);

    const cur: Record<InputAction, boolean> = {
      left: ax < -0.45 || btn(14),
      right: ax > 0.45 || btn(15),
      up: ay < -0.45 || btn(12),
      down: ay > 0.45 || btn(13),
      attack_a: btn(2) || btn(0), // X / A
      attack_b: btn(3) || btn(1), // Y / B
      defend: btn(5) || btn(7),   // RB / RT
      jump: btn(4) || btn(6),     // LB / LT
    };

    const prev = this.prevGamepadButtons[slotIndex] ?? {
      left: false,
      right: false,
      up: false,
      down: false,
      attack_a: false,
      attack_b: false,
      defend: false,
      jump: false,
    };
    this.prevGamepadButtons[slotIndex] = cur;

    return {
      left: cur.left,
      right: cur.right,
      up: cur.up,
      down: cur.down,
      leftJustPressed: cur.left && !prev.left,
      rightJustPressed: cur.right && !prev.right,
      attackA: cur.attack_a && !prev.attack_a,
      attackB: cur.attack_b && !prev.attack_b,
      jump: cur.jump && !prev.jump,
      defense: cur.defend,
    };
  }

  sampleSlot(slot: 1 | 2): InputSnapshot {
    const cfg = gameConfig.get();
    const keys: KeyBindings = slot === 1 ? cfg.p1Keys : cfg.p2Keys;
    const pad = this.readGamepad(slot - 1);

    if (!this.enabled) {
      return {
        left: false,
        right: false,
        up: false,
        down: false,
        leftJustPressed: false,
        rightJustPressed: false,
        attackA: false,
        attackB: false,
        jump: false,
        defense: false,
      };
    }

    return {
      left: this.held.has(keys.left) || Boolean(pad.left),
      right: this.held.has(keys.right) || Boolean(pad.right),
      up: this.held.has(keys.up) || Boolean(pad.up),
      down: this.held.has(keys.down) || Boolean(pad.down),
      leftJustPressed: this.justPressed.has(keys.left) || Boolean(pad.leftJustPressed),
      rightJustPressed: this.justPressed.has(keys.right) || Boolean(pad.rightJustPressed),
      attackA: this.justPressed.has(keys.attack_a) || Boolean(pad.attackA),
      attackB: this.justPressed.has(keys.attack_b) || Boolean(pad.attackB),
      jump: this.justPressed.has(keys.jump) || Boolean(pad.jump),
      defense: this.held.has(keys.defend) || Boolean(pad.defense),
    };
  }

  consumeEdgeInputs(): void {
    this.justPressed.clear();
  }
}
