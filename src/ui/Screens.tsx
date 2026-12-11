import { useEffect, useRef } from 'react';
import { useGameStore } from '../state/store';
import { formatKm, formatKmh, formatScore } from './format';
import { useIsTouch } from './hooks';
import { HomeIcon, PlayIcon, RestartIcon } from './icons';
import { Settings } from './Settings';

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

export function StartScreen() {
  const { sceneReady, loadProgress, loadError, best, startRun } = useGameStore();
  const play = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sceneReady) play.current?.focus();
  }, [sceneReady]);

  return (
    <div className="screen start-screen">
      <div className="start-card">
        <p className="eyebrow">Blue Train · 1930 Speed Six</p>
        <h1>
          Bentley <span>Night Run</span>
        </h1>
        <p className="lede">Thread an endless night highway. Shave past traffic to build a combo, burn nitro, and keep the bodywork in one piece.</p>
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
                <PlayIcon /> Drive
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
            Best <b>{formatScore(best.score)}</b> · {formatKm(best.distance)} km · {formatKmh(best.topSpeed)} km/h
          </p>
        )}
        <Controls />
        <Settings />
      </div>
      <p className="credit">
        Car model: “Vehicle Blue Train Bentley” by{' '}
        <a href="https://sketchfab.com/antonsereda" target="_blank" rel="noreferrer">
          Anton Sereda
        </a>{' '}
        (Sketchfab)
      </p>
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
        <h2 id="pause-title">Paused</h2>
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
        <Settings />
      </div>
    </div>
  );
}

export function GameOver() {
  const { lastRun, newBest, best, startRun, toMenu } = useGameStore();
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Wait for the card's entrance animation before taking focus.
    const t = setTimeout(() => again.current?.focus(), 900);
    return () => clearTimeout(t);
  }, []);
  if (!lastRun) return null;
  return (
    <div className="screen modal game-over" role="dialog" aria-modal="true" aria-labelledby="over-title">
      <div className="modal-card">
        <p className="eyebrow">Bodywork spent</p>
        <h2 id="over-title">Run over</h2>
        <div className="final-score">
          {formatScore(lastRun.score)}
          {newBest && <span className="badge">New best</span>}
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
        </dl>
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
    </div>
  );
}
