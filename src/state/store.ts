import { create } from 'zustand';
import { DAMAGE, STORAGE_KEYS, type QualityTier } from '../config';
import { game } from '../engine/game';
import { loadJSON, saveJSON } from '../engine/storage';
import type { Phase, RunStats } from '../engine/types';
import type { DifficultyPreset } from '../engine/difficulty';
import type { GameMode, Weather } from '../engine/types';
import { encodeInputBytes, type GhostRecord } from '../engine/ghost';
import { capabilitiesFor, DEFAULT_UPGRADES, MAX_UPGRADE_LEVEL, upgradeCost, type UpgradeLevels, type UpgradeType } from '../engine/capabilities';

export type CameraView = 'chase' | 'hood';
export type QualitySetting = 'auto' | QualityTier;

export interface Settings {
  muted: boolean;
  quality: QualitySetting;
  camera: CameraView;
  reducedMotion: boolean;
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
  difficulty: 'normal',
  mode: 'endless',
  weather: 'dry',
};

const EMPTY_BEST: BestRecord = { score: 0, distance: 0, topSpeed: 0, bestCombo: 0 };
type BestRecords = Record<DifficultyPreset, BestRecord>;
type GhostRecords = Record<string, GhostRecord>;
const EMPTY_BESTS: BestRecords = { easy: EMPTY_BEST, normal: EMPTY_BEST, hard: EMPTY_BEST, insane: EMPTY_BEST };
function loadBests(): BestRecords {
  const records = loadJSON(STORAGE_KEYS.best, EMPTY_BESTS);
  const legacy = loadJSON(STORAGE_KEYS.legacyBest, EMPTY_BEST);
  if (!records.normal?.score && legacy.score) {
    const migrated = { ...EMPTY_BESTS, normal: legacy };
    saveJSON(STORAGE_KEYS.best, migrated);
    return migrated;
  }
  return records;
}
const initialBests = loadBests();
const initialGhosts = loadJSON<GhostRecords>(STORAGE_KEYS.ghosts, {});
const savedUpgradeLevels = loadJSON(STORAGE_KEYS.upgrades, DEFAULT_UPGRADES);
const initialUpgrades: UpgradeLevels = {
  engine: Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(savedUpgradeLevels.engine || 0))),
  nitro: Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(savedUpgradeLevels.nitro || 0))),
  handling: Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(savedUpgradeLevels.handling || 0))),
};
const initialWallet = Math.max(0, Math.floor(loadJSON(STORAGE_KEYS.wallet, { balance: 0 }).balance || 0));
const loadedSettings = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
const validDifficulty: DifficultyPreset[] = ['easy', 'normal', 'hard', 'insane'];
const validModes: GameMode[] = ['endless', 'timeAttack', 'twoWay'];
const validWeather: Weather[] = ['dry', 'rain'];
const initialSettings: Settings = {
  ...DEFAULT_SETTINGS,
  ...loadedSettings,
  difficulty: validDifficulty.includes(loadedSettings.difficulty) ? loadedSettings.difficulty : 'normal',
  mode: validModes.includes(loadedSettings.mode) ? loadedSettings.mode : 'endless',
  weather: validWeather.includes(loadedSettings.weather) ? loadedSettings.weather : 'dry',
};
const ghostKey = (settings: Settings) => `${settings.mode}:${settings.difficulty}:${settings.weather}`;
const selectedGhost = (settings: Settings, ghosts: GhostRecords) => ghosts[ghostKey(settings)] ?? null;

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
  bests: BestRecords;
  ghosts: GhostRecords;
  ghost: GhostRecord | null;
  crashReplay: GhostRecord | null;
  wallet: number;
  upgrades: UpgradeLevels;
  lastRun: RunStats | null;
  newBest: boolean;
  /** 0..1 model download progress. */
  loadProgress: number;
  sceneReady: boolean;
  loadError: string | null;
  autoTier: QualityTier;

  startRun: () => void;
  selectDifficulty: (difficulty: DifficultyPreset) => void;
  selectMode: (mode: GameMode) => void;
  addCoins: (amount: number) => void;
  purchaseUpgrade: (upgrade: UpgradeType) => void;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  finishRun: () => void;
  toMenu: () => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setLoadProgress: (p: number) => void;
  setSceneReady: () => void;
  setLoadError: (message: string) => void;
  downgradeQuality: () => void;
}

export const useGameStore = create<AppState>((set, get) => ({
  phase: 'menu',
  settings: initialSettings,
  best: initialBests[initialSettings.difficulty],
  bests: initialBests,
  ghosts: initialGhosts,
  ghost: selectedGhost(initialSettings, initialGhosts),
  crashReplay: null,
  wallet: initialWallet,
  upgrades: initialUpgrades,
  lastRun: null,
  newBest: false,
  loadProgress: 0,
  sceneReady: false,
  loadError: null,
  autoTier: detectTier(),

  startRun: () => {
    const settings = get().settings;
    game.start(settings.difficulty, settings.mode, settings.weather, capabilitiesFor(get().upgrades));
    set({ phase: 'playing', lastRun: null, newBest: false, crashReplay: null });
  },
  selectDifficulty: (difficulty) => get().updateSettings({ difficulty }),
  selectMode: (mode) => get().updateSettings({ mode }),
  addCoins: (amount) => {
    const wallet = get().wallet + Math.max(0, Math.floor(amount));
    saveJSON(STORAGE_KEYS.wallet, { balance: wallet });
    set({ wallet });
  },
  purchaseUpgrade: (upgrade) => {
    const state = get();
    if (state.phase !== 'menu') return;
    const level = state.upgrades[upgrade];
    if (level >= MAX_UPGRADE_LEVEL) return;
    const cost = upgradeCost(level);
    if (state.wallet < cost) return;
    const upgrades = { ...state.upgrades, [upgrade]: level + 1 };
    const wallet = state.wallet - cost;
    saveJSON(STORAGE_KEYS.upgrades, upgrades);
    saveJSON(STORAGE_KEYS.wallet, { balance: wallet });
    set({ upgrades, wallet });
  },
  pause: () => {
    if (get().phase !== 'playing') return;
    game.pause();
    set({ phase: 'paused' });
  },
  resume: () => {
    if (get().phase !== 'paused') return;
    game.resume();
    set({ phase: 'playing' });
  },
  togglePause: () => (get().phase === 'paused' ? get().resume() : get().pause()),
  finishRun: () => {
    const run = { ...game.stats, score: Math.round(game.stats.score) };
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
    const runInputs = encodeInputBytes(game.inputLog.snapshot());
    const currentGhost = selectedGhost(state.settings, state.ghosts);
    let ghosts = state.ghosts;
    if (!currentGhost || run.score > currentGhost.score) {
      ghosts = {
        ...state.ghosts,
        [ghostKey(state.settings)]: {
          seed: game.seed,
          preset: state.settings.difficulty,
          mode: state.settings.mode,
          weather: state.settings.weather,
          upgrades: state.upgrades,
          halfWidth: game.player.halfWidth,
          halfLength: game.player.halfLength,
          score: run.score,
          inputs: runInputs,
        },
      };
      saveJSON(STORAGE_KEYS.ghosts, ghosts);
    }
    saveJSON(STORAGE_KEYS.best, bests);
    const crashReplay: GhostRecord | null = game.player.damage >= DAMAGE.wreckAt ? {
      seed: game.seed,
      preset: state.settings.difficulty,
      mode: state.settings.mode,
      weather: state.settings.weather,
      upgrades: state.upgrades,
      halfWidth: game.player.halfWidth,
      halfLength: game.player.halfLength,
      score: run.score,
      inputs: runInputs,
    } : null;
    set({ phase: 'over', lastRun: run, best, bests, ghosts, ghost: selectedGhost(state.settings, ghosts), newBest, crashReplay });
  },
  toMenu: () => {
    game.toMenu();
    set({ phase: 'menu', crashReplay: null });
  },
  updateSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    saveJSON(STORAGE_KEYS.settings, settings);
    set({
      settings,
      ...(patch.difficulty ? { best: get().bests[patch.difficulty] } : {}),
      ...(patch.difficulty || patch.mode || patch.weather ? { ghost: selectedGhost(settings, get().ghosts) } : {}),
    });
  },
  setLoadProgress: (p) => set({ loadProgress: Math.max(get().loadProgress, p) }),
  setSceneReady: () => set({ sceneReady: true, loadProgress: 1 }),
  setLoadError: (message) => set({ loadError: message }),
  downgradeQuality: () => {
    const order: QualityTier[] = ['high', 'medium', 'low'];
    const i = order.indexOf(get().autoTier);
    if (i < order.length - 1) set({ autoTier: order[i + 1] });
  },
}));

/** Effective quality tier after applying the user's setting. */
export const selectTier = (s: AppState): QualityTier =>
  s.settings.quality === 'auto' ? s.autoTier : s.settings.quality;

// The engine reports the end of a run; the store turns it into UI state.
game.on((event) => {
  if (event.type === 'gameOver') useGameStore.getState().finishRun();
  else if (event.type === 'coin') useGameStore.getState().addCoins(event.amount);
});
