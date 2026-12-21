import { useEffect, useRef, useState } from 'react';
import menuArt from '../../generated_images/aftershift-mountain-menu.webp';
import { ROSTER, STARTER } from '../config/cars';
import { useGameStore } from '../state/store';
import { formatKm, formatKmh, formatScore } from './format';
import { useIsTouch } from './hooks';
import { HomeIcon, PlayIcon, RestartIcon } from './icons';
import { Settings } from './Settings';
import { CrashReplay } from './CrashReplay';

function Controls() {
  const touch = useIsTouch();
  return touch ? (
    <ul className="controls">
      <li><kbd>Swipe</kbd> or <kbd>tap a side</kbd> change lane</li>
      <li><kbd>Hold ⚡</kbd> nitro · <kbd>Hold ■</kbd> brake</li>
      <li><kbd>−</kbd><kbd>+</kbd> shift gears (manual gearbox)</li>
      <li>Pass traffic closely for <b>near-miss</b> combos</li>
    </ul>
  ) : (
    <ul className="controls">
      <li><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd> steer · <kbd>Q</kbd><kbd>E</kbd> hop lane</li>
      <li><kbd>W</kbd> throttle · <kbd>S</kbd> brake · <kbd>Space</kbd> nitro</li>
      <li><kbd>Z</kbd><kbd>X</kbd> shift down / up (manual gearbox)</li>
      <li><kbd>Esc</kbd> pause · <kbd>M</kbd> mute · <kbd>C</kbd> camera</li>
    </ul>
  );
}

function CreditsDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="credit">
      Personal project · <button type="button" className="credits-button" onClick={() => dialog.current?.showModal()}>Credits</button>
      <dialog ref={dialog} className="credits-dialog" aria-labelledby="credits-title"
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="credits-dialog-card">
          <form method="dialog">
            <h2 id="credits-title">Credits</h2>
            <button className="primary" type="submit">Close</button>
          </form>
          <p>Personal, non-commercial project. The Bentley was compressed for the web. The other six models were simplified, rescaled and reoriented, with wheels separated and textures compressed.</p>
          <ul className="credits-list">
            {ROSTER.map(({ id, name, credit }) => (
              <li key={id}>
                <a href={credit.source} title={credit.title} target="_blank" rel="noreferrer">{name}</a>
                {id === STARTER.id && ' · Starter'}
                <br />
                <a href={credit.authorUrl} target="_blank" rel="noreferrer">{credit.author}</a>
                {' · '}<a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </div>
  );
}

export function StartScreen() {
  const { selectedCar, toGarage, sceneReady, loadProgress, loadError, best, startRun } = useGameStore();
  const play = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sceneReady) play.current?.focus();
  }, [sceneReady]);

  return (
    <div className="screen start-screen">
      <div className="menu-art" style={{ backgroundImage: `url(${menuArt})` }} aria-hidden="true" />
      <div className="start-card">
        <div className="menu-kicker"><span className="menu-kicker-line" /> NIGHT DRIVE · EST. 1930</div>
        <div className="menu-wordmark">
          <h1>AFTERSHIFT</h1>
          <p className="menu-subtitle">The road is yours after dark.</p>
        </div>
        {loadError ? (
          <p className="error" role="alert">
            Couldn't load the car ({loadError}). Check your connection and reload.
          </p>
        ) : (
          <button
            ref={play}
            type="button"
            className="primary big"
            disabled={!sceneReady}
            onClick={(e) => {
              e.currentTarget.blur();
              startRun();
            }}
          >
            {sceneReady ? (
              <>
                <PlayIcon /> Quick Play
              </>
            ) : (
              <span className="loading">
                Warming up {Math.round(loadProgress * 100)}%
                <i style={{ transform: `scaleX(${loadProgress})` }} />
              </span>
            )}
          </button>
        )}
        {best.score > 0 && (
          <p className="best-line">
            Personal Best <b>{formatScore(best.score)}</b><span>{formatKm(best.distance)} km · {formatKmh(best.topSpeed)} km/h</span>
          </p>
        )}
        <div className="menu-secondary">
          <button type="button" className="menu-link" onClick={toGarage}>Garage <span aria-hidden="true">↗</span></button>
          <span className="menu-divider" />
          <span className="menu-car">{ROSTER.find(car => car.id === selectedCar)?.name ?? 'Selected car'}</span>
        </div>
        <div className="menu-settings"><span className="menu-section-label">DRIVE SETTINGS</span><Settings /></div>
        <details className="menu-controls">
          <summary>Controls <span aria-hidden="true">＋</span></summary>
          <Controls />
        </details>
      </div>
      <CreditsDialog />
    </div>
  );
}

export function PauseMenu() {
  const { resume, startRun, toMenu } = useGameStore();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="screen modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="modal-card">
        <p className="eyebrow">Race control · run suspended</p>
        <h2 id="pause-title">Paused</h2>
        <p className="modal-copy">Your run is held. Ready when you are.</p>
        <div className="button-row">
          <button ref={first} type="button" className="primary" onClick={resume}>
            <PlayIcon /> Resume
          </button>
          <button type="button" onClick={startRun}>
            <RestartIcon /> Restart
          </button>
          <button type="button" onClick={toMenu}>
            <HomeIcon /> Menu
          </button>
        </div>
        <section className="modal-settings" aria-labelledby="pause-settings-title">
          <div className="modal-section-heading">
            <h3 id="pause-settings-title">Session settings</h3>
            <span>Changes save automatically</span>
          </div>
          <Settings />
        </section>
      </div>
    </div>
  );
}

export function GameOver() {
  const { lastRun, newBest, best, startRun, toMenu, settings, crashReplay } = useGameStore();
  const [showReplay, setShowReplay] = useState(false);
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Wait for the card's entrance animation before taking focus.
    const t = setTimeout(() => again.current?.focus(), settings.reducedMotion ? 0 : 900);
    return () => clearTimeout(t);
  }, [settings.reducedMotion]);
  if (!lastRun) return null;
  return (
    <div className="screen modal game-over" role="dialog" aria-modal="true" aria-labelledby="over-title">
      <div className="modal-card">
        <p className="eyebrow">Aftershift · night run complete</p>
        <h2 id="over-title">Run over</h2>
        <div className="results-score">
          <span className="results-label">RUN SCORE</span>
          <div className="final-score">
            {formatScore(lastRun.score)}
            {newBest && <span className="badge">New best</span>}
          </div>
        </div>
        {!newBest && <p className="best-line">Best {formatScore(best.score)}</p>}
        <dl className="stats">
          <div>
            <dt>Distance</dt>
            <dd>{formatKm(lastRun.distance)} km</dd>
          </div>
          <div>
            <dt>Top speed</dt>
            <dd>{formatKmh(lastRun.topSpeed)} km/h</dd>
          </div>
          <div>
            <dt>Near misses</dt>
            <dd>{lastRun.nearMisses}</dd>
          </div>
          <div>
            <dt>Best combo</dt>
            <dd>{lastRun.bestCombo}</dd>
          </div>
          <div><dt>Coins</dt><dd>{lastRun.coins ?? 0}</dd></div>
        </dl>
        {crashReplay && <button type="button" onClick={() => setShowReplay(true)}>Crash replay</button>}
        <div className="button-row">
          <button ref={again} type="button" className="primary" onClick={startRun}>
            <RestartIcon /> Drive again
          </button>
          <button type="button" onClick={toMenu}>
            <HomeIcon /> Menu
          </button>
        </div>
        <small className="hint">Enter or R to restart</small>
      </div>
      {showReplay && crashReplay && <CrashReplay record={crashReplay} onClose={() => setShowReplay(false)} />}
    </div>
  );
}
