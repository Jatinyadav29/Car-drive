import { useEffect, useRef } from 'react';
import { useGameStore } from '../state/store';
import { HomeIcon, PlayIcon } from './icons';

/**
 * Placeholder for the garage phase (task 1.3). The showroom scene, car picker and stats
 * come in tasks 3.3–3.4; until then this only proves the menu ⇄ garage → playing flow.
 */
export function GarageScreen() {
  const { sceneReady, startRun, toMenu } = useGameStore();
  const drive = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sceneReady) drive.current?.focus();
  }, [sceneReady]);
  return (
    <div className="screen modal garage-screen" role="dialog" aria-modal="true" aria-labelledby="garage-title">
      <div className="modal-card">
        <h2 id="garage-title">Garage</h2>
        <p className="best-line">Car selection arrives with the showroom.</p>
        <div className="button-row">
          <button ref={drive} type="button" className="primary" disabled={!sceneReady} onClick={startRun}>
            <PlayIcon /> Drive
          </button>
          <button type="button" onClick={toMenu}>
            <HomeIcon /> Menu
          </button>
        </div>
        <small className="hint">Enter to drive · Esc for the menu</small>
      </div>
    </div>
  );
}
