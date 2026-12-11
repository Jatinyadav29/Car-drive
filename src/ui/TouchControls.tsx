import type { PointerEvent as ReactPointerEvent } from 'react';
import { input, type HoldControl } from '../engine/input';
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

/** On-screen hold buttons for touch devices; steering is swipe/tap. */
export function TouchControls() {
  return (
    <div className="touch-controls">
      <HoldButton control="brake" label="Brake" className="brake">
        <BrakeIcon width={26} height={26} />
        <span>Brake</span>
      </HoldButton>
      <p className="swipe-hint" aria-hidden="true">
        Swipe or tap a side to change lane
      </p>
      <HoldButton control="nitro" label="Nitro" className="nitro-btn">
        <BoltIcon width={28} height={28} />
        <span>Nitro</span>
      </HoldButton>
    </div>
  );
}
