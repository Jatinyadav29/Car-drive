import GUI from 'lil-gui';
import { CAMERA, DIFFICULTY, EFFECTS, ENGINE, GEARBOX, HANDLING, LIVES, NITRO, PLAYER, RESISTANCE, SCORING, WORLD } from '../config';
import type { Game } from '../engine/game';

/** Config objects are `as const` for the app, but plain objects at runtime: the panel writes to them. */
type Tunable = Record<string, number>;
const tunable = (o: object) => o as unknown as Tunable;

/** [key, min, max, step]. Every key here is read each frame, so edits apply live. */
type Row = [key: string, min: number, max: number, step?: number];

/** Snapshot of every tuned object at load, to reset and to report what changed. */
const sections: { name: string; target: Tunable; rows: Row[]; kmh?: string[]; defaults: Tunable }[] = [];

function section(gui: GUI, name: string, obj: object, rows: Row[], kmh: string[] = []) {
  const target = tunable(obj);
  sections.push({ name, target, rows, kmh, defaults: { ...target } });
  const folder = gui.addFolder(name).close();
  for (const [key, min, max, step] of rows) {
    if (kmh.includes(key)) {
      // Speeds are stored in m/s but tuned in km/h.
      const proxy = {
        get [key]() {
          return Math.round(target[key] * 3.6);
        },
        set [key](v: number) {
          target[key] = v / 3.6;
        },
      };
      folder.add(proxy, key, min, max, step ?? 1).name(`${key} (km/h)`).listen();
    } else {
      folder.add(target, key, min, max, step).listen();
    }
  }
}

/** Only the values that differ from the defaults, in config units (m/s, not km/h). */
export function changedValues(): Record<string, Tunable> {
  const out: Record<string, Tunable> = {};
  for (const s of sections) {
    for (const [key] of s.rows) {
      if (s.target[key] !== s.defaults[key]) (out[s.name] ??= {})[key] = +s.target[key].toFixed(4);
    }
  }
  return out;
}

export function mountPanel(game: Game): () => void {
  const gui = new GUI({ title: 'Debug (config is live)', width: 300 });
  gui.domElement.classList.add('debug-gui');
  // The panel covers the right-hand HUD: start collapsed on narrow screens.
  if (window.innerWidth < 1000) gui.close();

  const cheats = {
    endlessLives: false,
    refillNitro: () => (game.player.nitro = 1),
    skip1km: () => (game.stats.distance += 1000),
    fullLives: () => (game.player.lives = LIVES.max),
    copyChanges: () => {
      const text = JSON.stringify(changedValues(), null, 2);
      console.info('[debug] changed config values\n' + text);
      void navigator.clipboard?.writeText(text).catch(() => {});
    },
    resetAll: () => {
      for (const s of sections) Object.assign(s.target, s.defaults);
    },
  };
  const run = gui.addFolder('Run');
  run.add(cheats, 'endlessLives').name('endless lives');
  run.add(cheats, 'refillNitro').name('refill nitro');
  run.add(cheats, 'fullLives').name('full lives');
  run.add(cheats, 'skip1km').name('skip 1 km (difficulty)');
  run.add(cheats, 'copyChanges').name('copy changed values');
  run.add(cheats, 'resetAll').name('reset all to defaults');

  section(gui, 'PLAYER', PLAYER, [
    ['cruiseSpeedStart', 50, 200], ['cruiseSpeedEnd', 80, 250], ['throttleSpeed', 120, 300],
    ['nitroSpeed', 180, 360], ['throttleBand', 0.5, 15, 0.5], ['minThrottle', 0, 1, 0.01],
    ['brakeDecel', 5, 60, 0.5], ['liftOffDecel', 0, 20, 0.5], ['lateralSpeedLow', 4, 25, 0.5],
    ['lateralSpeedHigh', 4, 30, 0.5], ['laneSeekGain', 0.5, 4, 0.1],
    ['hitboxScale', 0.5, 1.2, 0.01],
  ], ['cruiseSpeedStart', 'cruiseSpeedEnd', 'throttleSpeed', 'nitroSpeed']);
  // Engine and gearbox: rpm and torque apply live; top speed (and so the
  // spawner's gaps, ADR-008) is re-derived from the gearing at the next run.
  section(gui, 'ENGINE', ENGINE, [
    ['idleRpm', 500, 1500, 10], ['redlineRpm', 4000, 9000, 50], ['limiterRpm', 4000, 9500, 50],
    ['limiterHysteresis', 0, 1000, 10], ['frictionIdle', 0, 100, 1], ['frictionMax', 0, 300, 1],
    ['inertia', 0.1, 3, 0.05], ['nitroTorque', 0, 1500, 10],
  ]);
  section(gui, 'RESISTANCE', RESISTANCE, [
    ['airDensity', 0.5, 2, 0.01], ['dragArea', 0, 2, 0.01], ['rollingCoeff', 0, 0.05, 0.001],
  ]);
  // Handling: live, except that the spawner's gaps (ADR-008) take the
  // top-speed response and the grip from the next run.
  section(gui, 'HANDLING', HANDLING, [
    ['steerResponseLow', 2, 30, 0.5], ['steerResponseHigh', 2, 30, 0.5], ['lateralGrip', 20, 400, 5],
    ['slideRange', 0.1, 2, 0.05], ['slideGripLoss', 0, 0.9, 0.05], ['slipRise', 1, 40, 0.5],
    ['slipRecovery', 0.5, 10, 0.1], ['hitSlip', 0, 1, 0.05], ['pitchPerAccel', 0, 0.01, 0.0001],
    ['maxPitch', 0, 0.2, 0.005], ['rollPerAccel', 0, 0.003, 0.00005], ['maxRoll', 0, 0.2, 0.005],
    ['bodyFrequency', 0.5, 4, 0.05], ['bodyDamping', 0.1, 1.5, 0.05],
  ]);
  section(gui, 'GEARBOX', GEARBOX, [
    ['finalDrive', 2, 5, 0.01], ['efficiency', 0.5, 1, 0.01], ['wheelRadius', 0.25, 0.5, 0.005],
    ['mass', 600, 3000, 10], ['shiftTime', 0, 0.8, 0.01], ['upshiftRpm', 2000, 9000, 50],
    ['downshiftRpm', 1000, 7000, 50], ['cruiseUpshiftRpm', 1500, 6000, 50], ['cruiseDownshiftRpm', 900, 4000, 50],
  ]);
  section(gui, 'GEARBOX.ratios', GEARBOX.ratios, GEARBOX.ratios.map((_, i): Row => [String(i), 0.5, 5, 0.01]));
  section(gui, 'NITRO', NITRO, [
    ['drainPerSec', 0.05, 1, 0.01], ['regenPerSec', 0, 0.3, 0.005],
    ['nearMissRefill', 0, 0.5, 0.01], ['closePassRefill', 0, 0.5, 0.01],
  ]);
  section(gui, 'LIVES', LIVES, [
    ['invulnSeconds', 0, 5, 0.1], ['hitSpeedFactor', 0.1, 1, 0.05], ['knockbackSpeed', 0, 20, 0.5],
  ]);
  section(gui, 'SCORING', SCORING, [
    ['nearMissPoints', 0, 1000, 10], ['nearMissGap', 0.2, 2.5, 0.05], ['closePassGap', 0.5, 5, 0.1],
    ['comboStep', 0.05, 1, 0.05], ['maxMultiplier', 1, 10, 0.5], ['comboWindow', 1, 10, 0.5],
  ]);
  section(gui, 'DIFFICULTY', DIFFICULTY, [
    ['rampDistance', 1000, 20000, 500], ['rowGapStart', 20, 150, 1], ['rowGapEnd', 15, 100, 1],
    ['doubleBlockStart', 0, 1, 0.01], ['doubleBlockEnd', 0, 1, 0.01],
    ['flowSpeedStart', 20, 160], ['flowSpeedEnd', 20, 180],
    ['laneChangeStart', 0, 1, 0.01], ['laneChangeEnd', 0, 1, 0.01],
  ], ['flowSpeedStart', 'flowSpeedEnd']);
  section(gui, 'CAMERA', CAMERA, [
    ['fovBase', 35, 90, 1], ['fovSpeedBonus', 0, 30, 1], ['fovNitroBonus', 0, 25, 1],
    ['shakeAmount', 0, 1, 0.01], ['steerRoll', 0, 0.15, 0.005], ['speedJitter', 0, 0.05, 0.001],
  ]);
  section(gui, 'CAMERA.chase', CAMERA.chase, [
    ['height', 0.5, 8, 0.1], ['distance', 2, 15, 0.1], ['lookAhead', 0, 30, 0.5], ['follow', 1, 15, 0.5],
  ]);
  section(gui, 'EFFECTS', EFFECTS, [
    ['blurStart', 0, 1, 0.01], ['blurMax', 0, 1.5, 0.01], ['blurNitroBoost', 1, 3, 0.05],
    ['streakStart', 0, 1, 0.01], ['streakSpeedFactor', 0.5, 4, 0.1],
  ]);
  section(gui, 'WORLD', WORLD, [['headlightIntensity', 0, 200, 1]]);

  // Endless lives: hits still knock the car back and break the combo, but the run never ends.
  // (Topping up invulnerability instead would also switch off near-miss scoring.)
  let raf = 0;
  const loop = () => {
    if (cheats.endlessLives && game.phase === 'playing') game.player.lives = LIVES.max;
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    gui.destroy();
  };
}
