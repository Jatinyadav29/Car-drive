import { PERFORMANCE, PLAYER } from '../config';
import { capabilitiesFor } from './capabilities';
import { Game } from './game';
import { decodeInputBytes, type GhostRecord } from './ghost';
import { InputLog } from './inputLog';
import type { ObstacleKind } from '../config';

export interface CrashObstacleFrame {
  kind: ObstacleKind;
  x: number;
  z: number;
  halfWidth: number;
  halfLength: number;
}

export interface CrashFrame {
  playerX: number;
  damage: number;
  obstacles: CrashObstacleFrame[];
}

/** Rebuild the final few seconds from the run seed and its exact fixed-tick inputs. */
export function simulateCrashFrames(record: GhostRecord, maxFrames = 300): CrashFrame[] {
  const bytes = decodeInputBytes(record.inputs);
  if (!bytes?.length) return [];
  const inputLog = InputLog.fromSnapshot(bytes);
  const simulation = new Game(record.seed);
  if (record.car) simulation.startCar(record.car);
  simulation.setCarSize(record.halfWidth ?? PLAYER.halfWidth, record.halfLength ?? PLAYER.halfLength);
  simulation.start(record.preset, record.mode, record.weather, capabilitiesFor(record.upgrades, simulation.profile));
  const start = Math.max(0, inputLog.length - maxFrames);

  for (let tick = 0; tick < start; tick++) {
    const input = inputLog.at(tick);
    if (!input) return [];
    simulation.step(PERFORMANCE.simulationStep, input);
    if (simulation.phase !== 'playing') return [];
  }

  const frames: CrashFrame[] = [];
  for (let tick = start; tick < inputLog.length; tick++) {
    const input = inputLog.at(tick);
    if (!input) break;
    simulation.step(PERFORMANCE.simulationStep, input);
    frames.push({
      playerX: simulation.player.x,
      damage: simulation.player.damage,
      obstacles: simulation.obstacles
        .filter((obstacle) => obstacle.active)
        .map(({ kind, x, z, halfWidth, halfLength }) => ({ kind, x, z, halfWidth, halfLength })),
    });
    if (simulation.phase !== 'playing') break;
  }
  return frames;
}
