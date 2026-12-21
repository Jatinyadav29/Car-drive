import { CONTROLS } from '../config';
import type { InputState } from './types';

export type InputAction =
  | 'pause'
  | 'mute'
  | 'camera'
  | 'confirm'
  | 'restart'
  | 'laneLeft'
  | 'laneRight'
  | 'shiftUp'
  | 'shiftDown';
export type HoldControl = 'brake' | 'nitro' | 'throttle';

const actionFor = (code: string): InputAction | null => {
  for (const action of ['pause', 'mute', 'camera', 'confirm', 'restart', 'laneLeft', 'laneRight', 'shiftUp', 'shiftDown'] as const) {
    if ((CONTROLS[action] as readonly string[]).includes(code)) return action;
  }
  return null;
};

const GAME_KEYS = new Set<string>([
  ...CONTROLS.left,
  ...CONTROLS.right,
  ...CONTROLS.throttle,
  ...CONTROLS.brake,
  ...CONTROLS.nitro,
]);

/** Elements that take typed text: game keys are ignored while one has focus. */
const TEXT_ENTRY =
  'select, textarea, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"])';

/**
 * Merges keyboard, swipe/tap gestures and on-screen hold buttons into one
 * InputState. Gestures are emitted as discrete lane actions.
 */
export class InputController {
  private keys = new Set<string>();
  private holds: Record<HoldControl, boolean> = { brake: false, nitro: false, throttle: false };
  private readonly state: InputState = { steer: 0, throttle: false, brake: false, nitro: false };
  private listeners = new Set<(action: InputAction) => void>();
  private gesture: { id: number; x: number; y: number; t: number; moved: boolean } | null = null;
  /** Whether the last interaction was touch (drives which hints we show). */
  usingTouch = false;

  onAction(listener: (action: InputAction) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(action: InputAction) {
    for (const l of this.listeners) l(action);
  }

  /** On-screen buttons that act once per press (the touch gear buttons). */
  trigger(action: InputAction) {
    this.usingTouch = true;
    this.emit(action);
  }

  setHold(control: HoldControl, active: boolean) {
    this.holds[control] = active;
  }

  private anyKey(codes: readonly string[]) {
    for (const c of codes) if (this.keys.has(c)) return true;
    return false;
  }

  /** Current input; returns the same object every frame (no allocation). */
  sample(): InputState {
    const s = this.state;
    s.steer = (this.anyKey(CONTROLS.right) ? 1 : 0) - (this.anyKey(CONTROLS.left) ? 1 : 0);
    s.throttle = this.anyKey(CONTROLS.throttle) || this.holds.throttle;
    s.brake = this.anyKey(CONTROLS.brake) || this.holds.brake;
    s.nitro = this.anyKey(CONTROLS.nitro) || this.holds.nitro;
    return s;
  }

  clear() {
    this.keys.clear();
    this.holds.brake = this.holds.nitro = this.holds.throttle = false;
    this.gesture = null;
  }

  /** Keyboard on window, gestures on the play surface. Returns a cleanup. */
  attach(surface: HTMLElement) {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Typing into a text field (e.g. the dev panel) never drives the car.
      if (target?.closest(TEXT_ENTRY)) return;
      const inControl = target?.closest('button, input, select, [role="slider"]');
      if (GAME_KEYS.has(e.code) && !inControl) e.preventDefault();
      this.usingTouch = false;
      this.keys.add(e.code);
      if (e.repeat) return;
      const action = actionFor(e.code);
      // Let Enter activate focused buttons natively.
      if (action && !(action === 'confirm' && inControl)) this.emit(action);
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const onBlur = () => this.clear();

    const swipeThreshold = () =>
      Math.max(CONTROLS.swipeMinPx, window.innerWidth * CONTROLS.swipeFraction);

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Buttons (pause, nitro, brake…) are not gestures.
      if ((e.target as HTMLElement | null)?.closest('button, a, input')) return;
      this.usingTouch = e.pointerType === 'touch';
      this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    };
    const onPointerMove = (e: PointerEvent) => {
      const g = this.gesture;
      if (!g || g.id !== e.pointerId) return;
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (Math.abs(dx) > swipeThreshold() && Math.abs(dx) > Math.abs(dy)) {
        this.emit(dx < 0 ? 'laneLeft' : 'laneRight');
        // Re-anchor so one long drag can hop several lanes.
        g.x = e.clientX;
        g.y = e.clientY;
        g.moved = true;
      } else if (Math.hypot(dx, dy) > CONTROLS.tapMaxPx) {
        g.moved = true;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      const g = this.gesture;
      if (!g || g.id !== e.pointerId) return;
      this.gesture = null;
      const quick = performance.now() - g.t < CONTROLS.tapMaxMs;
      if (!g.moved && quick && e.pointerType !== 'mouse') {
        // Tap on a side of the screen hops a lane that way.
        this.emit(e.clientX < window.innerWidth / 2 ? 'laneLeft' : 'laneRight');
      }
    };
    const onPointerCancel = () => {
      this.gesture = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    surface.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      surface.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      this.clear();
    };
  }
}

export const input = new InputController();
