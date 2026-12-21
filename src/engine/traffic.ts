import {
  DIFFICULTY,
  LANE_CENTERS,
  OBSTACLES,
  ROAD,
  TRAFFIC,
  type ObstacleKind,
} from '../config';
import { laneShiftDistance, playerCapabilities, type CarCapabilities } from './capabilities';
import type { DifficultyParams } from './difficulty';
import { lerp, smoothstep, type Rng } from './math';
import type { Obstacle } from './types';

type Section = 'traffic' | 'work';

const MOVING_KINDS: ObstacleKind[] = ['sedan', 'coupe', 'truck'];
const LANES = LANE_CENTERS.map((_, i) => i);

function blankObstacle(id: number): Obstacle {
  return {
    id,
    active: false,
    kind: 'sedan',
    moving: true,
    lane: 0,
    x: 0,
    z: 0,
    speed: 0,
    halfWidth: 1,
    halfLength: 1,
    colorIndex: 0,
    variant: 0,
    passed: false,
    hit: false,
    laneChange: 'none',
    laneChangeT: 0,
    fromX: 0,
    toLane: 0,
  };
}

/** True when the obstacle occupies (or is moving into) the lane. */
export function occupiesLane(o: Obstacle, lane: number): boolean {
  return o.lane === lane || ((o.laneChange === 'blinking' || o.laneChange === 'moving') && o.toLane === lane);
}

/**
 * Owns the obstacle pool, spawns rows ahead of the player and guarantees
 * that every row (including rows that drift into each other because parked
 * hazards and moving traffic travel at different speeds) leaves a free lane.
 */
export class Traffic {
  readonly pool: Obstacle[];
  /** Static-frame z of the next row to spawn. */
  private cursor = 0;
  /** Static-frame z of the last spawned row. */
  private lastRowZ = 0;
  private lastFreeLane = 1;
  private section: Section = 'traffic';
  private rowsLeft = 0;

  private readonly rng: Rng;
  /** The player car the gaps are sized for (ADR-008). Set at run start. */
  private caps: CarCapabilities;

  constructor(rng: Rng, caps: CarCapabilities = playerCapabilities()) {
    this.rng = rng;
    this.caps = caps;
    this.pool = Array.from({ length: TRAFFIC.maxObstacles }, (_, i) => blankObstacle(i));
    this.reset();
  }

  get capabilities(): Readonly<CarCapabilities> {
    return this.caps;
  }

  /** Clears the road. Pass `caps` to size the next run's gaps for a different car. */
  reset(caps: CarCapabilities = this.caps) {
    this.caps = caps;
    for (const o of this.pool) o.active = false;
    this.cursor = -DIFFICULTY.graceDistance;
    this.lastRowZ = 0;
    this.lastFreeLane = Math.floor(ROAD.laneCount / 2);
    this.section = 'traffic';
    this.rowsLeft = this.rng.int(DIFFICULTY.sectionRowsMin, DIFFICULTY.sectionRowsMax);
  }

  activeCount() {
    let n = 0;
    for (const o of this.pool) if (o.active) n++;
    return n;
  }

  update(dt: number, playerSpeed: number, params: DifficultyParams, spawn: boolean) {
    for (const o of this.pool) {
      if (!o.active) continue;
      o.z += (playerSpeed - o.speed) * dt;
      if (o.z > TRAFFIC.despawnBehind || o.z < -ROAD.viewAhead * 3) o.active = false;
    }
    this.updateLaneChanges(dt);
    if (!spawn) return;

    // Row spacing is measured in the frame of what the section spawns:
    // moving traffic closes in at (player - flow), parked hazards at player speed.
    const frameSpeed = this.section === 'traffic' ? (params.twoWay ? -params.flowSpeed : params.flowSpeed) : 0;
    const closing = (playerSpeed - frameSpeed) * dt;
    this.cursor += closing;
    this.lastRowZ += closing;
    // A couple of rows per frame at most; enough even at nitro speed.
    for (let guard = 0; guard < 3 && this.cursor > -ROAD.viewAhead; guard++) {
      this.spawnRow(params);
    }
  }

  private allocate(): Obstacle | null {
    for (const o of this.pool) if (!o.active) return o;
    return null;
  }

  private spawnRow(params: DifficultyParams) {
    if (this.rowsLeft <= 0) {
      const toWork = this.section === 'traffic' && params.workZones && this.rng.chance(0.45);
      this.section = toWork ? 'work' : 'traffic';
      const rows = this.rng.int(DIFFICULTY.sectionRowsMin, DIFFICULTY.sectionRowsMax);
      this.rowsLeft = toWork ? Math.ceil(rows / 2) : rows;
    }

    let z = this.cursor;
    const minPlayerSpeed = params.flowSpeed * this.caps.minSpeedOverFlow;

    // Lanes that parked hazards may not leave free, because moving traffic
    // will drift alongside them before reaching the player.
    const conflicted = new Set<number>();
    if (this.section === 'work') {
      for (const o of this.pool) {
        if (!o.active || !o.moving || o.z <= z) continue;
        const meetZ = z + (minPlayerSpeed * (o.z - z)) / Math.max(o.speed, 0.1);
        if (meetZ < TRAFFIC.despawnBehind) {
          for (const lane of LANES) if (occupiesLane(o, lane)) conflicted.add(lane);
        }
      }
    }

    // Prefer a free lane adjacent to the previous one so the path stays drivable.
    const freeOptions = LANES.filter((l) => !conflicted.has(l));
    if (freeOptions.length === 0) {
      // Every lane is spoken for: wait and try a little further ahead.
      this.cursor -= 12;
      return;
    }
    const near = freeOptions.filter((l) => Math.abs(l - this.lastFreeLane) <= 1);
    const free = this.rng.pick(near.length > 0 ? near : freeOptions);

    // Moving the free lane needs room to steer across at the car's top speed.
    const shift = Math.abs(free - this.lastFreeLane);
    const neededGap = laneShiftDistance(this.caps, shift, ROAD.laneWidth) * TRAFFIC.laneShiftSafety;
    if (this.lastRowZ - z < neededGap) z = this.lastRowZ - neededGap;

    const others = LANES.filter((l) => l !== free);
    const blocked = this.rng.chance(params.doubleBlockChance) ? others : [this.rng.pick(others)];

    for (const lane of blocked) {
      if (this.section === 'traffic') this.spawnVehicle(lane, z, params);
      else this.spawnHazard(lane, z);
    }
    if (this.rng.chance(0.45)) {
      const coin = this.allocate();
      if (coin) this.place(coin, 'coin', free, z - this.rng.range(5, 14), 0);
    }

    this.lastFreeLane = free;
    this.lastRowZ = z;
    const jitter = 1 + this.rng.range(-DIFFICULTY.rowGapJitter, DIFFICULTY.rowGapJitter);
    this.cursor = z - params.rowGap * jitter;
    this.rowsLeft--;
  }

  private place(o: Obstacle, kind: ObstacleKind, lane: number, z: number, speed: number) {
    const spec = OBSTACLES[kind];
    o.active = true;
    o.kind = kind;
    o.moving = spec.moving;
    o.lane = lane;
    o.x = LANE_CENTERS[lane];
    o.z = z;
    o.speed = speed;
    o.halfWidth = spec.halfWidth;
    o.halfLength = spec.halfLength;
    o.colorIndex = this.rng.int(0, TRAFFIC.paintColors.length - 1);
    o.variant = this.rng.next();
    o.passed = false;
    o.hit = false;
    o.laneChange = 'none';
    o.laneChangeT = 0;
    o.fromX = o.x;
    o.toLane = lane;
  }

  private spawnVehicle(lane: number, z: number, params: DifficultyParams) {
    const o = this.allocate();
    if (!o) return;
    const kinds = params.trucks ? MOVING_KINDS : MOVING_KINDS.filter((k) => k !== 'truck');
    const kind = this.weightedPick(kinds);
    const oncoming = params.twoWay && this.rng.chance(0.34);
    this.place(o, kind, lane, z + this.rng.range(-1.5, 1.5), oncoming ? -params.flowSpeed : params.flowSpeed);
    if (params.laneChangers && kind !== 'truck' && this.rng.chance(params.laneChangeChance)) {
      o.laneChange = 'armed';
    }
  }

  private spawnHazard(lane: number, z: number) {
    if (this.rng.chance(0.45)) {
      const o = this.allocate();
      if (o) this.place(o, 'barrier', lane, z, 0);
      return;
    }
    for (let i = 0; i < TRAFFIC.conesPerRow; i++) {
      const o = this.allocate();
      if (!o) return;
      this.place(o, 'cone', lane, z - i * TRAFFIC.coneSpacing, 0);
      o.x += this.rng.range(-0.35, 0.35);
    }
  }

  private weightedPick(kinds: ObstacleKind[]): ObstacleKind {
    let total = 0;
    for (const k of kinds) total += OBSTACLES[k].weight;
    let r = this.rng.next() * total;
    for (const k of kinds) {
      r -= OBSTACLES[k].weight;
      if (r <= 0) return k;
    }
    return kinds[kinds.length - 1];
  }

  private laneClear(lane: number, z: number, except: Obstacle): boolean {
    for (const o of this.pool) {
      if (!o.active || o === except) continue;
      if (occupiesLane(o, lane) && Math.abs(o.z - z) < TRAFFIC.laneChangeClearance + o.halfLength) return false;
    }
    return true;
  }

  /**
   * Would moving `mover` into `lane` leave every lane blocked around it?
   * While changing lanes it occupies both its current and target lane.
   */
  private wouldWall(mover: Obstacle, lane: number): boolean {
    const used = new Set<number>([lane, mover.lane]);
    for (const o of this.pool) {
      if (!o.active || o === mover) continue;
      if (Math.abs(o.z - mover.z) < TRAFFIC.wallWindow + o.halfLength + mover.halfLength) {
        for (const l of LANES) if (occupiesLane(o, l)) used.add(l);
      }
    }
    return used.size >= ROAD.laneCount;
  }

  private updateLaneChanges(dt: number) {
    let parkedAhead = false;
    for (const o of this.pool) if (o.active && !o.moving && o.z < 0) parkedAhead = true;

    for (const o of this.pool) {
      if (!o.active || o.laneChange === 'none') continue;
      if (o.laneChange === 'armed') {
        if (o.z < TRAFFIC.laneChangeTriggerFar || o.z > TRAFFIC.laneChangeTriggerNear) continue;
        const options = [o.lane - 1, o.lane + 1].filter(
          (l) => l >= 0 && l < ROAD.laneCount && this.laneClear(l, o.z, o) && !this.wouldWall(o, l),
        );
        if (parkedAhead || options.length === 0) {
          o.laneChange = 'none';
          continue;
        }
        o.toLane = this.rng.pick(options);
        o.laneChange = 'blinking';
        o.laneChangeT = 0;
      } else if (o.laneChange === 'blinking') {
        o.laneChangeT += dt;
        if (o.laneChangeT >= TRAFFIC.blinkSeconds) {
          o.laneChange = 'moving';
          o.laneChangeT = 0;
          o.fromX = o.x;
        }
      } else if (o.laneChange === 'moving') {
        o.laneChangeT += dt;
        const t = smoothstep(o.laneChangeT / TRAFFIC.laneChangeSeconds);
        o.x = lerp(o.fromX, LANE_CENTERS[o.toLane], t);
        if (o.laneChangeT >= TRAFFIC.laneChangeSeconds) {
          o.lane = o.toLane;
          o.laneChange = 'none';
        }
      }
    }
  }
}
