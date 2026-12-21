import { useEffect, useRef } from 'react';
import { ROSTER } from '../config';
import { useGameStore } from '../state/store';
import { GarageStats, PaintPicker } from './GarageOptions';
import { PlayIcon } from './icons';

export function GarageScreen() {
  const { selectedCar, selectCar, sceneReady, startRun, toMenu, spinning, rotation, loadError, loadProgress } = useGameStore();
  const index = ROSTER.findIndex(car => car.id === selectedCar);
  const drag = useRef<{ start: number; angle: number } | null>(null);
  const drive = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    drive.current?.focus();
    const change = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const s = useGameStore.getState();
      const i = ROSTER.findIndex(car => car.id === s.selectedCar);
      s.selectCar(ROSTER[(i + (event.key === 'ArrowLeft' ? -1 : 1) + ROSTER.length) % ROSTER.length].id);
    };
    window.addEventListener('keydown', change);
    return () => window.removeEventListener('keydown', change);
  }, []);
  const move = (step: number) => selectCar(ROSTER[(index + step + ROSTER.length) % ROSTER.length].id);
  return (
    <div className="screen showroom" role="dialog" aria-modal="true" aria-labelledby="garage-title">
      <header>
        <button onClick={toMenu} className="icon-btn">← Menu</button>
        <h2 id="garage-title">Garage</h2>
        <button className="icon-btn" aria-pressed={spinning} onClick={() => useGameStore.setState({ spinning: !spinning })}>
          {spinning ? 'Pause spin' : 'Auto spin'}
        </button>
      </header>
      <GarageStats id={selectedCar} />
      <div className="showroom-drag" title="Drag to rotate" onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { start: event.clientX, angle: rotation };
        useGameStore.setState({ spinning: false });
      }} onPointerMove={event => {
        if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const delta = (event.clientX - drag.current.start) / event.currentTarget.clientWidth;
        useGameStore.setState({ rotation: drag.current.angle + delta * Math.PI * 2 });
      }} onLostPointerCapture={() => { drag.current = null; }} />
      <footer>
        <div className="showroom-choice">
          <button className="icon-btn" aria-label="Previous car" onClick={() => move(-1)}>‹</button>
          <div aria-live="polite">
            <div className="eyebrow">{String(index + 1).padStart(2, '0')} / {String(ROSTER.length).padStart(2, '0')}</div>
            <h1>{ROSTER[index].name.split(' (Red Bull')[0]}</h1>
          </div>
          <button className="icon-btn" aria-label="Next car" onClick={() => move(1)}>›</button>
        </div>
        <PaintPicker />
        {loadError && <p role="alert">Load failed. Choose another car.</p>}
        <button ref={drive} className="primary" disabled={!sceneReady} onClick={startRun}>
          <PlayIcon /> {sceneReady ? 'Drive' : loadError ? 'Unavailable' : 'Loading ' + Math.round(loadProgress * 100) + '%'}
        </button>
      </footer>
    </div>
  );
}
