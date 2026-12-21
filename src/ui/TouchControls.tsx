import type { PointerEvent as ReactPointerEvent } from 'react';
import { input, type HoldControl, type InputAction } from '../engine/input';
import { useGameStore } from '../state/store';
import { BoltIcon, BrakeIcon } from './icons';

function HoldButton({ control, label, className, children }: { control: HoldControl; label: string; className: string; children: React.ReactNode }) {
  const press = (on: boolean) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    // Keep the gesture from also counting as a swipe/tap on the play area.
    e.stopPropagation();
    if (on) e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.toggle('pressed', on);
    input.setHold(control, on);
  };
  return (
    <button
      type="button"
      className={`hold-btn ${className}`}
      aria-label={label}
      onPointerDown={press(true)}
      onPointerUp={press(false)}
      onPointerCancel={press(false)}
      onLostPointerCapture={press(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** A paddle-style gear button: acts on touch-down, so a shift never waits for the finger to lift. */
function ShiftButton({ action, label, children }: { action: InputAction; label: string; children: React.ReactNode }) {
  const pressed = (on: boolean) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.classList.toggle('pressed', on);
  };
  return (
    <button
      type="button"
      className={`shift-btn ${action === 'shiftUp' ? 'up' : 'down'}`}
      aria-label={label}
      onPointerDown={(e) => {
        pressed(true)(e);
        input.trigger(action);
      }}
      onPointerUp={pressed(false)}
      onPointerCancel={pressed(false)}
      onPointerLeave={pressed(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/**
 * On-screen buttons for touch devices; steering is swipe/tap. In manual mode
 * a − / + gear pair sits above Brake and Nitro, like paddles behind a wheel.
 */
export function TouchControls() {
  const manual = useGameStore((s) => s.settings.transmission === 'manual');
  return (
    <div className="touch-controls">
      <div className="touch-column">
        {manual && (
          <ShiftButton action="shiftDown" label="Shift down">
            −
          </ShiftButton>
        )}
        <HoldButton control="brake" label="Brake" className="brake">
          <BrakeIcon width={26} height={26} />
          <span>Brake</span>
        </HoldButton>
      </div>
      <p className="swipe-hint" aria-hidden="true">
        Swipe or tap a side to change lane
      </p>
      <div className="touch-column">
        {manual && (
          <ShiftButton action="shiftUp" label="Shift up">
            +
          </ShiftButton>
        )}
        <HoldButton control="nitro" label="Nitro" className="nitro-btn">
          <BoltIcon width={28} height={28} />
          <span>Nitro</span>
        </HoldButton>
      </div>
    </div>
  );
}
