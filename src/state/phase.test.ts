import { beforeEach, describe, expect, it } from 'vitest';
import { canTransition, TRANSITIONS, transition, type Phase } from './phase';
import { useGameStore } from './store';

const PHASES: Phase[] = ['menu', 'garage', 'playing', 'paused', 'over'];
const ALLOWED: [Phase, Phase][] = [
  ['menu', 'garage'],
  ['menu', 'playing'],
  ['garage', 'menu'],
  ['garage', 'playing'],
  ['playing', 'paused'],
  ['playing', 'over'],
  ['paused', 'playing'],
  ['paused', 'menu'],
  ['over', 'playing'],
  ['over', 'menu'],
];

describe('phase transitions', () => {
  it('allows exactly the documented transitions', () => {
    for (const from of PHASES) {
      for (const to of PHASES) {
        const expected = ALLOWED.some(([f, t]) => f === from && t === to);
        expect(canTransition(from, to), `${from} → ${to}`).toBe(expected);
        expect(transition(from, to)).toBe(expected ? to : from);
      }
    }
  });

  it('has a row for every phase and no self-transitions', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual([...PHASES].sort());
    for (const p of PHASES) expect(TRANSITIONS[p]).not.toContain(p);
  });
});

describe('store phase actions', () => {
  const initial = useGameStore.getState();
  const s = () => useGameStore.getState();
  const stats = { score: 10, distance: 100, topSpeed: 30, nearMisses: 0, bestCombo: 0, duration: 5 };
  beforeEach(() => useGameStore.setState(initial, true));

  it('menu → garage → menu → garage → playing', () => {
    s().toGarage();
    expect(s().phase).toBe('garage');
    s().toMenu();
    expect(s().phase).toBe('menu');
    s().toGarage();
    s().startRun();
    expect(s().phase).toBe('playing');
    expect(s().runId).toBe(initial.runId + 1);
  });

  it('refuses actions that are not allowed from the current phase', () => {
    s().pause(); // menu → paused
    s().resume(); // menu → playing without a run
    s().finishRun(stats); // menu → over
    expect(s().phase).toBe('menu');
    expect(s().lastRun).toBeNull();

    s().startRun();
    const runId = s().runId;
    s().startRun(); // playing → playing
    s().toMenu(); // playing → menu
    s().toGarage(); // playing → garage
    expect(s().phase).toBe('playing');
    expect(s().runId).toBe(runId);

    s().finishRun(stats);
    s().pause(); // over → paused
    s().toGarage(); // over → garage
    expect(s().phase).toBe('over');
  });

  it('tells a resume from a restart', () => {
    s().startRun();
    const runId = s().runId;
    s().pause();
    s().resume();
    expect(s().runId).toBe(runId);
    s().pause();
    s().startRun();
    expect(s().runId).toBe(runId + 1);
  });
});
