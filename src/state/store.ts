import { create } from 'zustand';
import { readGarage, saveGarage, validPaint, type Paints } from './garage';
import { type CarId, STORAGE_KEYS, type QualityTier } from '../config';
import { loadJSON, saveJSON } from '../engine/storage';
import type { RunStats } from '../engine/types';
import { transition, type Phase } from './phase';
import type { DifficultyPreset } from '../engine/difficulty';
import type { GameMode, Weather } from '../engine/types';
import type { GhostRecord } from '../engine/ghost';
import { DEFAULT_UPGRADES, MAX_UPGRADE_LEVEL, upgradeCost, type UpgradeLevels, type UpgradeType } from '../engine/capabilities';

export type { Phase } from './phase';

export type CameraView = 'chase' | 'hood';
export type QualitySetting = 'auto' | QualityTier;
export type Transmission = 'auto' | 'manual';

export interface Settings {
  muted: boolean;
  quality: QualitySetting;
  camera: CameraView;
  reducedMotion: boolean;
  /** Gearbox mode (task 2.3). Older saved settings lack it and get the default. */
  transmission: Transmission;
  difficulty: DifficultyPreset;
  mode: GameMode;
  weather: Weather;
}

export interface BestRecord {
  score: number;
  distance: number;
  topSpeed: number;
  bestCombo: number;
}

const prefersReducedMotion =
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const DEFAULT_SETTINGS: Settings = {
  muted: false,
  quality: 'auto',
  camera: 'chase',
  reducedMotion: prefersReducedMotion,
  transmission: 'auto',
  difficulty: 'normal',
  mode: 'endless',
  weather: 'dry',
};

const EMPTY_BEST: BestRecord = { score: 0, distance: 0, topSpeed: 0, bestCombo: 0 };
const PRESETS: DifficultyPreset[] = ['easy', 'normal', 'hard', 'insane'];
const loadBests = (): Record<DifficultyPreset, BestRecord> => {
  const saved = loadJSON<Partial<Record<DifficultyPreset, BestRecord>>>(STORAGE_KEYS.best, {});
  const legacy = loadJSON<BestRecord>(STORAGE_KEYS.legacyBest, EMPTY_BEST);
  return Object.fromEntries(PRESETS.map((id) => [id, saved[id] ?? (id === 'normal' ? legacy : EMPTY_BEST)])) as Record<DifficultyPreset, BestRecord>;
};
const initialBests = loadBests();
const loadedSettings = loadJSON<Partial<Settings>>(STORAGE_KEYS.settings, {});
const initialSettings: Settings = {
  ...DEFAULT_SETTINGS,
  ...loadedSettings,
  difficulty: PRESETS.includes(loadedSettings.difficulty ?? 'normal') ? (loadedSettings.difficulty ?? 'normal') : 'normal',
  mode: ['endless', 'timeAttack', 'twoWay'].includes(loadedSettings.mode ?? 'endless') ? (loadedSettings.mode ?? 'endless') as GameMode : 'endless',
  weather: loadedSettings.weather === 'rain' ? 'rain' : 'dry',
};

/** Initial automatic tier: phones and low-memory devices start at medium. */
function detectTier(): QualityTier {
  if (typeof window === 'undefined') return 'high';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (memory <= 2) return 'low';
  if (coarse || memory <= 4) return 'medium';
  return 'high';
}

interface AppState {
  phase: Phase;
  settings: Settings;
  best: BestRecord;
  bests: Record<DifficultyPreset, BestRecord>;
  ghosts: Record<string, GhostRecord>;
  ghost: GhostRecord | null;
  crashReplay: GhostRecord | null;
  wallet: number;
  upgrades: UpgradeLevels;
  purchaseUpgrade: (upgrade: UpgradeType) => void;
  lastRun: RunStats | null;
  newBest: boolean;
  /** 0..1 model download progress. */
  loadProgress: number;
  spinning: boolean;
  rotation: number;
  selectedCar: CarId;
  paints: Paints;
  setPaint: (color: string | null) => void;
  selectCar: (id: CarId) => void;
  sceneReady: boolean;
  loadError: string | null;
  autoTier: QualityTier;
  /** Bumped by every startRun, so the wiring can tell a restart from a resume. */
  runId: number;

  /** Starts a fresh run (from the menu, the garage, or as a restart from paused / over). */
  startRun: () => void;
  toGarage: () => void;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  finishRun: (run: RunStats, record?: GhostRecord) => void;
  toMenu: () => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setLoadProgress: (p: number) => void;
  setSceneReady: () => void;
  setLoadError: (message: string) => void;
  downgradeQuality: () => void;
}

export const useGameStore = create<AppState>((set, get) => {
  /** Every phase change goes through the transition table. Returns false if it was refused. */
  const go = (to: Phase, patch: Partial<AppState> = {}) => {
    const from = get().phase;
    if (transition(from, to) === from) return false;
    set({ ...patch, phase: to });
    return true;
  };

  return {
    phase: 'menu',
    settings: initialSettings,
    bests: initialBests,
    best: initialBests[initialSettings.difficulty],
    ghosts: loadJSON(STORAGE_KEYS.ghosts, {}),
    ghost: loadJSON<Record<string, GhostRecord>>(STORAGE_KEYS.ghosts, {})[`${initialSettings.mode}:${initialSettings.difficulty}:${initialSettings.weather}`] ?? null,
    crashReplay: null,
    wallet: loadJSON(STORAGE_KEYS.wallet, { balance: 0 }).balance,
    upgrades: loadJSON(STORAGE_KEYS.upgrades, DEFAULT_UPGRADES),
    lastRun: null,
    newBest: false,
    loadProgress: 0,
    spinning: false,
    rotation: 0,
    ...readGarage(),
    setPaint: color => {
      const { selectedCar, phase, paints } = get();
      if (phase !== 'garage' || (color !== null && !validPaint(color))) return;
      const updated = { ...paints };
      if (color === null) delete updated[selectedCar];
      else updated[selectedCar] = color;
      saveGarage(selectedCar, updated);
      set({ paints: updated });
    },
    selectCar: (id) => {
      const s = get();
      if ((s.phase !== 'menu' && s.phase !== 'garage') || id === s.selectedCar) return;
      saveGarage(id, s.paints);
      set({ selectedCar: id, sceneReady: false, loadProgress: 0, loadError: null });
    },
    sceneReady: false,
    loadError: null,
    autoTier: detectTier(),
    runId: 0,

    // Phase actions only change UI state, through state/phase.ts. app/wiring.ts applies them to the engine.
    startRun: () => {
      go('playing', { runId: get().runId + 1, lastRun: null, newBest: false });
    },
    toGarage: () => {
      go('garage', { rotation: 0, spinning: !get().settings.reducedMotion });
    },
    pause: () => {
      go('paused');
    },
    resume: () => {
      // paused → playing is also a restart; only a resume keeps the runId.
      if (get().phase === 'paused') go('playing');
    },
    togglePause: () => (get().phase === 'paused' ? get().resume() : get().pause()),
    finishRun: (stats, record) => {
      const run = { ...stats, score: Math.round(stats.score) };
      const state = get();
      const prev = state.bests[state.settings.difficulty];
      const newBest = run.score > prev.score;
      const best: BestRecord = {
        score: Math.max(prev.score, run.score),
        distance: Math.max(prev.distance, run.distance),
        topSpeed: Math.max(prev.topSpeed, run.topSpeed),
        bestCombo: Math.max(prev.bestCombo, run.bestCombo),
      };
      const bests = { ...state.bests, [state.settings.difficulty]: best };
      const ghosts = newBest && record ? { ...state.ghosts, [`${state.settings.mode}:${state.settings.difficulty}:${state.settings.weather}`]: { ...record, score: run.score } } : state.ghosts;
      const wallet = state.wallet + (run.coins ?? 0);
      if (!go('over', { lastRun: run, best, bests, newBest, ghosts, ghost: ghosts[`${state.settings.mode}:${state.settings.difficulty}:${state.settings.weather}`] ?? null, crashReplay: record ?? null, wallet })) return;
      saveJSON(STORAGE_KEYS.best, bests);
      saveJSON(STORAGE_KEYS.ghosts, ghosts);
      saveJSON(STORAGE_KEYS.wallet, { balance: wallet });
    },
    purchaseUpgrade: (upgrade) => {
      const state = get();
      const level = state.upgrades[upgrade];
      const cost = upgradeCost(level);
      if (level >= MAX_UPGRADE_LEVEL || state.wallet < cost) return;
      const upgrades = { ...state.upgrades, [upgrade]: level + 1 };
      const wallet = state.wallet - cost;
      saveJSON(STORAGE_KEYS.upgrades, upgrades);
      saveJSON(STORAGE_KEYS.wallet, { balance: wallet });
      set({ upgrades, wallet });
    },
    toMenu: () => {
      go('menu');
    },
    updateSettings: (patch) => {
      const settings = { ...get().settings, ...patch };
      saveJSON(STORAGE_KEYS.settings, settings);
      const state = get();
      set({ settings, ...(patch.difficulty ? { best: state.bests[patch.difficulty] } : {}), ...(patch.difficulty || patch.mode || patch.weather ? { ghost: state.ghosts[`${settings.mode}:${settings.difficulty}:${settings.weather}`] ?? null } : {}) });
    },
    setLoadProgress: (p) => set({ loadProgress: Math.max(get().loadProgress, p) }),
    setSceneReady: () => set({ sceneReady: true, loadProgress: 1 }),
    setLoadError: (message) => set({ loadError: message }),
    downgradeQuality: () => {
      const order: QualityTier[] = ['high', 'medium', 'low'];
      const i = order.indexOf(get().autoTier);
      if (i < order.length - 1) set({ autoTier: order[i + 1] });
    },
  };
});

/** Effective quality tier after applying the user's setting. */
export const selectTier = (s: AppState): QualityTier =>
  s.settings.quality === 'auto' ? s.autoTier : s.settings.quality;
