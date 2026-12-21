import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../state/store';
import { formatKm, formatKmh, formatScore, useIsTouch } from './hooks';
import { HomeIcon, PlayIcon, RestartIcon } from './icons';
import { Settings } from './Settings';
import { DIFFICULTY_PRESETS } from '../engine/difficulty';
import type { GameMode } from '../engine/types';
import { MODES } from '../config';
import { MAX_UPGRADE_LEVEL, upgradeCost, type UpgradeType } from '../engine/capabilities';
import { CrashReplay } from './CrashReplay';

const UPGRADE_OPTIONS: readonly { id: UpgradeType; title: string; detail: string }[] = [
  { id: 'engine', title: 'Engine', detail: 'Quicker acceleration and more speed' },
  { id: 'nitro', title: 'Nitro', detail: 'More boost and faster refill' },
  { id: 'handling', title: 'Handling', detail: 'More responsive lane changes' },
];

function UpgradeShop() {
  const wallet = useGameStore((s) => s.wallet);
  const upgrades = useGameStore((s) => s.upgrades);
  const purchaseUpgrade = useGameStore((s) => s.purchaseUpgrade);
  return (
    <section className="upgrade-shop" aria-labelledby="upgrade-title">
      <div className="upgrade-heading">
        <h2 id="upgrade-title">Performance upgrades</h2>
        <b>◉ {wallet}</b>
      </div>
      <div className="upgrade-options">
        {UPGRADE_OPTIONS.map((upgrade) => {
          const level = upgrades[upgrade.id];
          const maxed = level >= MAX_UPGRADE_LEVEL;
          const cost = upgradeCost(level);
          return (
            <button
              className="upgrade-card"
              key={upgrade.id}
              type="button"
              disabled={maxed || wallet < cost}
              onClick={() => purchaseUpgrade(upgrade.id)}
            >
              <span><b>{upgrade.title}</b><small>{upgrade.detail}</small></span>
              <span className="upgrade-level">LV {level}/{MAX_UPGRADE_LEVEL}</span>
              <strong>{maxed ? 'MAX' : `Upgrade · ${cost} ◉`}</strong>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const MODE_OPTIONS: readonly { id: GameMode; label: string; description: string }[] = [
  { id: 'endless', label: 'Endless', description: 'Survive as long as you can' },
  { id: 'timeAttack', label: 'Time Attack', description: 'Score in two minutes' },
  { id: 'twoWay', label: 'Two-Way', description: 'Oncoming traffic throughout' },
];

function Controls() {
  const touch = useIsTouch();
  return touch ? (
    <ul className="controls">
      <li><kbd>Swipe</kbd> or <kbd>tap a side</kbd> change lane</li>
      <li><kbd>Hold ⚡</kbd> nitro · <kbd>Hold ■</kbd> brake</li>
      <li>Pass traffic closely for <b>near-miss</b> combos</li>
    </ul>
  ) : (
    <ul className="controls">
      <li><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd> steer · <kbd>Q</kbd><kbd>E</kbd> hop lane</li>
      <li><kbd>W</kbd> throttle · <kbd>S</kbd> brake · <kbd>Space</kbd> nitro</li>
      <li><kbd>Esc</kbd> pause · <kbd>M</kbd> mute · <kbd>C</kbd> camera</li>
    </ul>
  );
}

export function StartScreen() {
  const { sceneReady, loadProgress, loadError, best, ghost, startRun, settings, selectDifficulty, selectMode } = useGameStore();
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
        <fieldset className="difficulty-picker">
          <legend>Choose difficulty</legend>
          <div className="difficulty-options">
            {DIFFICULTY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={settings.difficulty === preset.id ? 'selected' : ''}
                aria-pressed={settings.difficulty === preset.id}
                onClick={() => selectDifficulty(preset.id)}
              >
                <b>{preset.label}</b><small>{preset.description}</small>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="difficulty-picker mode-picker">
          <legend>Game mode</legend>
          <div className="mode-options">
            {MODE_OPTIONS.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={settings.mode === mode.id ? 'selected' : ''}
                aria-pressed={settings.mode === mode.id}
                onClick={() => selectMode(mode.id)}
              >
                <b>{mode.label}</b><small>{mode.description}</small>
              </button>
            ))}
          </div>
        </fieldset>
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
        {ghost && <p className="best-line ghost-ready">A translucent car will replay your best {settings.mode === 'timeAttack' ? 'Time Attack' : settings.mode === 'twoWay' ? 'Two-Way' : 'Endless'} run.</p>}
        <Controls />
        <UpgradeShop />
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
  const { lastRun, newBest, best, startRun, toMenu, settings, crashReplay } = useGameStore();
  const [replayOpen, setReplayOpen] = useState(false);
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Wait for the card's entrance animation before taking focus.
    const t = setTimeout(() => again.current?.focus(), 900);
    return () => clearTimeout(t);
  }, []);
  if (!lastRun) return null;
  const timeAttackOver = settings.mode === 'timeAttack' && lastRun.duration >= MODES.timeAttackSeconds;
  return (
    <div className="screen modal game-over" role="dialog" aria-modal="true" aria-labelledby="over-title">
      <div className="modal-card">
        <p className="eyebrow">{timeAttackOver ? 'Session complete' : 'Vehicle condition'}</p>
        <h2 id="over-title">{timeAttackOver ? "Time's up" : 'Run over'}</h2>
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
          <div>
            <dt>Coins</dt>
            <dd>◉ {lastRun.coins}</dd>
          </div>
        </dl>
        {replayOpen && crashReplay && <CrashReplay record={crashReplay} onClose={() => setReplayOpen(false)} />}
        <div className="button-row">
          <button ref={again} type="button" className="primary" onClick={startRun}>
            <RestartIcon /> Drive again
          </button>
          {crashReplay && <button type="button" onClick={() => setReplayOpen(true)}>Crash replay</button>}
          <button type="button" onClick={toMenu}>
            <HomeIcon /> Menu
          </button>
        </div>
        <small className="hint">Enter or R to restart</small>
      </div>
    </div>
  );
}
