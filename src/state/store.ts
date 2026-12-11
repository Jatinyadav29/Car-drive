import { create } from 'zustand';
import { STORAGE_KEYS, type QualityTier } from '../config';
import { loadJSON, saveJSON } from '../engine/storage';
import type { Phase, RunStats } from '../engine/types';

export type CameraView = 'chase' | 'hood';
export type QualitySetting = 'auto' | QualityTier;

export interface Settings {
  muted: boolean;
  quality: QualitySetting;
  camera: CameraView;
  reducedMotion: boolean;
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
};

const EMPTY_BEST: BestRecord = { score: 0, distance: 0, topSpeed: 0, bestCombo: 0 };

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
  lastRun: RunStats | null;
  newBest: boolean;
  /** 0..1 model download progress. */
  loadProgress: number;
  sceneReady: boolean;
  loadError: string | null;
  autoTier: QualityTier;
  /** Bumped by every startRun, so the wiring can tell a restart from a resume. */
  runId: number;

  startRun: () => void;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  finishRun: (run: RunStats) => void;
  toMenu: () => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setLoadProgress: (p: number) => void;
  setSceneReady: () => void;
  setLoadError: (message: string) => void;
  downgradeQuality: () => void;
}

export const useGameStore = create<AppState>((set, get) => ({
  phase: 'menu',
  settings: loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS),
  best: loadJSON(STORAGE_KEYS.best, EMPTY_BEST),
  lastRun: null,
  newBest: false,
  loadProgress: 0,
  sceneReady: false,
  loadError: null,
  autoTier: detectTier(),
  runId: 0,

  // Phase actions only change UI state. app/wiring.ts applies them to the engine.
  startRun: () => set({ phase: 'playing', runId: get().runId + 1, lastRun: null, newBest: false }),
  pause: () => {
    if (get().phase === 'playing') set({ phase: 'paused' });
  },
  resume: () => {
    if (get().phase === 'paused') set({ phase: 'playing' });
  },
  togglePause: () => (get().phase === 'paused' ? get().resume() : get().pause()),
  finishRun: (stats) => {
    const run = { ...stats, score: Math.round(stats.score) };
    const prev = get().best;
    const newBest = run.score > prev.score;
    const best: BestRecord = {
      score: Math.max(prev.score, run.score),
      distance: Math.max(prev.distance, run.distance),
      topSpeed: Math.max(prev.topSpeed, run.topSpeed),
      bestCombo: Math.max(prev.bestCombo, run.bestCombo),
    };
    saveJSON(STORAGE_KEYS.best, best);
    set({ phase: 'over', lastRun: run, best, newBest });
  },
  toMenu: () => set({ phase: 'menu' }),
  updateSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    saveJSON(STORAGE_KEYS.settings, settings);
    set({ settings });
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

