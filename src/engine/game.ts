import {
  CAMERA,
  COINS,
  DAMAGE,
  MODES,
  PROFILES,
  STARTER,
  type CarId,
  LANE_CENTERS,
  LIVES,
  NITRO,
  PERFORMANCE,
  PLAYER,
  ROAD,
  ROAD_HALF_WIDTH,
  SCORING,
  WEATHER,
} from '../config';
import { lateralSpeedAt, playerCapabilities, type CarCapabilities } from './capabilities';
import { createDrivetrain, manualShift, stepDrivetrain, type Drivetrain, type ShiftMode } from './gearbox';
import { createBody, stepBody, stepLateral, steerResponseAt } from './handling';
import { frictionAt } from './motor';
import { holdThrottle, roadLoad } from './resistance';
import { difficultyAt, difficultyParams, type DifficultyParams } from './difficulty';
import { approach, clamp, createRng, damp, type Rng } from './math';
import { Traffic } from './traffic';
import { InputLog } from './inputLog';
import type { DifficultyPreset } from './difficulty';
import type { GameMode, Weather } from './types';
import type { GameEvent, InputState, Obstacle, PlayerState, RunStats, SimPhase } from './types';

type Listener = (event: GameEvent) => void;

export function comboTier(combo: number): 'Warmup' | 'Flow' | 'Surge' | 'Afterburn' {
  if (combo >= 12) return 'Afterburn';
  if (combo >= 8) return 'Surge';
  if (combo >= 4) return 'Flow';
  return 'Warmup';
}

/** Within this much above its target speed (m/s) the car holds the speed rather than lifting off. */
const HOLD_TOLERANCE = 0.05;

const freshPlayer = (): PlayerState => ({
  x: 0,
  vx: 0,
  speed: PLAYER.attractSpeed,
  steer: 0,
  nitro: 1,
  boosting: false,
  braking: false,
  lives: LIVES.max,
  damage: 0,
  invuln: 0,
  shake: 0,
  flash: 0,
  halfWidth: PLAYER.halfWidth,
  halfLength: PLAYER.halfLength,
  ax: 0,
  ay: 0,
  slip: 0,
  body: createBody(),
});

const freshStats = (): RunStats => ({
  score: 0,
  distance: 0,
  topSpeed: 0,
  nearMisses: 0,
  bestCombo: 0,
  duration: 0,
  coins: 0,
});

/**
 * The whole simulation: framework-free, allocation-free per frame, and
 * deterministic for a given seed and input sequence.
 */
export class Game {
  phase: SimPhase = 'menu';
  player: PlayerState = freshPlayer();
  stats: RunStats = freshStats();
  combo = 0;
  comboTimer = 0;
  multiplier = 1;
  /** Total time simulated (drives animation even in menus). */
  time = 0;
  /** Distance scrolled including attract mode, for scenery. */
  scroll = 0;
  level = 0;
  params: DifficultyParams = difficultyParams(0);
  preset: DifficultyPreset = 'normal';
  mode: GameMode = 'endless';
  weather: Weather = 'dry';
  readonly inputLog = new InputLog();
  runTick = 0;
  private accumulator = 0;
  readonly seed: number;
  /** Lane chosen by a swipe; null when steering manually. */
  laneTarget: number | null = null;
  /** Engine and gearbox (task 2.2). Runs in every phase, so rpm and gear are always live for the HUD and audio. */
  private activeId: CarId = STARTER.id;

  get profile() {
    return PROFILES[this.activeId];
  }

  /** Select physics only. The rendering layer owns meshes and measured bounds. */
  startCar(id: CarId) {
    if (this.activeId !== id) {
      this.activeId = id;
      this.drivetrain = createDrivetrain(this.profile.engine);
      this.player.speed = PLAYER.attractSpeed;
    }
    this.start();
  }

  drivetrain: Drivetrain = createDrivetrain(this.profile.engine);
  /**
   * The driver's gearbox choice (task 2.3). It applies only while a run is on:
   * the menu attract mode and the wreck after game over always shift by themselves.
   */
  shiftMode: ShiftMode = 'auto';
  /** A manual shift asked for mid-shift, made as soon as the clutch closes: 0 none, +1 up, -1 down. */
  private queuedShift: -1 | 0 | 1 = 0;
  /** Last gear announced to listeners (also catches automatic shifts). */
  private announcedGear = 1;
  private backfireCooldown = 0;

  private readonly rng: Rng;
  readonly traffic: Traffic;
  private listeners = new Set<Listener>();

  constructor(seed = Date.now()) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.traffic = new Traffic(this.rng);
  }

  get obstacles(): readonly Obstacle[] {
    return this.traffic.pool;
  }

  on(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: GameEvent) {
    for (const l of this.listeners) l(event);
  }

  /** Called once the car model is measured. */
  setCarSize(halfWidth: number, halfLength: number) {
    this.player.halfWidth = halfWidth;
    this.player.halfLength = halfLength;
  }

  /**
   * Starts a run. `caps` is the car being driven (ADR-008): it sets the
   * player's top speed, lateral speed and brake floor, and the spawner sizes
   * its gaps from the same values. Defaults to the active driving profile.
   */
  start(capsOrPreset: CarCapabilities | DifficultyPreset = playerCapabilities(this.profile), mode: GameMode = 'endless', weather: Weather = 'dry', upgradedCaps?: CarCapabilities) {
    const legacyCaps = typeof capsOrPreset === 'string' ? undefined : capsOrPreset;
    this.preset = typeof capsOrPreset === 'string' ? capsOrPreset : 'normal';
    this.mode = mode;
    this.weather = weather;
    const { halfWidth, halfLength } = this.player;
    this.player = { ...freshPlayer(), halfWidth, halfLength, speed: this.player.speed };
    this.stats = freshStats();
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.runTick = 0;
    this.accumulator = 0;
    this.inputLog.reset();
    this.laneTarget = null;
    this.queuedShift = 0;
    this.announcedGear = this.drivetrain.gear;
    this.backfireCooldown = 0;
    this.level = 0;
    this.params = difficultyParams(0, this.preset, this.mode === 'twoWay');
    this.traffic.reset(upgradedCaps ?? legacyCaps ?? playerCapabilities(this.profile));
    this.phase = 'playing';
  }

  toMenu() {
    this.traffic.reset();
    this.phase = 'menu';
    this.player.lives = LIVES.max;
    this.player.invuln = 0;
  }

  pause() {
    if (this.phase === 'playing') this.phase = 'paused';
  }

  resume() {
    if (this.phase === 'paused') this.phase = 'playing';
  }

  /** Swipe / tap lane change: -1 left, +1 right. */
  requestLane(direction: -1 | 1) {
    if (this.phase !== 'playing') return;
    const base = this.laneTarget ?? this.nearestLane(this.player.x);
    this.laneTarget = clamp(base + direction, 0, ROAD.laneCount - 1);
  }

  /**
   * Manual mode: one gear up (+1) or down (-1). Only during a run in manual
   * mode. Asked for mid-shift, it waits for the current shift to finish (one
   * request is kept). Returns whether the shift started or was queued.
   */
  requestShift(dir: -1 | 1): boolean {
    if (this.phase !== 'playing' || this.shiftMode !== 'manual') return false;
    if (this.drivetrain.shiftTimer > 0) {
      this.queuedShift = dir;
      return true;
    }
    const d = this.drivetrain;
    const from = d.gear;
    if (manualShift(d, this.profile.gearbox, this.profile.engine, this.player.speed, dir)) {
      this.announcedGear = d.gear;
      this.emit({ type: 'shift', from, to: d.gear, direction: dir });
      return true;
    }
    return false;
  }

  nearestLane(x: number) {
    let best = 0;
    for (let i = 1; i < LANE_CENTERS.length; i++) {
      if (Math.abs(LANE_CENTERS[i] - x) < Math.abs(LANE_CENTERS[best] - x)) best = i;
    }
    return best;
  }

  step(rawDt: number, input: InputState) {
    if (this.phase === 'paused') return;
    this.accumulator += Math.min(rawDt, PERFORMANCE.maxFrameDelta);
    while (this.accumulator + 1e-9 >= PERFORMANCE.simulationStep) {
      if (this.phase === 'playing') { this.inputLog.append(input); this.runTick++; }
      this.stepFrame(PERFORMANCE.simulationStep, input);
      this.accumulator = Math.max(0, this.accumulator - PERFORMANCE.simulationStep);
    }
  }

  private stepFrame(rawDt: number, input: InputState) {
    if (this.phase === 'paused') return;
    const dt = Math.min(rawDt, PERFORMANCE.maxFrameDelta);
    this.time += dt;
    this.backfireCooldown = Math.max(0, this.backfireCooldown - dt);

    if (this.phase === 'playing') {
      this.level = difficultyAt(this.stats.distance);
      this.params = difficultyParams(this.level, this.preset, this.mode === 'twoWay');
    }

    this.updatePlayer(dt, input);
    if (this.drivetrain.gear !== this.announcedGear) {
      const from = this.announcedGear;
      const to = this.drivetrain.gear;
      this.announcedGear = to;
      this.emit({ type: 'shift', from, to, direction: to > from ? 1 : -1 });
    }
    this.traffic.update(dt, this.player.speed, this.params, this.phase === 'playing');

    if (this.phase === 'playing') {
      this.resolveContacts();
      // The last hit may have ended the run: no score after the gameOver event.
      if (this.phase === 'playing') this.updateScore(dt);
      if (this.mode === 'timeAttack' && this.stats.duration >= MODES.timeAttackSeconds) {
        this.phase = 'over';
        this.emit({ type: 'gameOver' });
      }
    }
  }

  /** The car the current (or last) run was started with. */
  get capabilities(): Readonly<CarCapabilities> {
    return this.traffic.capabilities;
  }

  private minSpeed() {
    return this.params.flowSpeed * this.capabilities.minSpeedOverFlow;
  }

  /**
   * Throttle demand for a target speed: what it takes to hold the speed
   * against the road load (2.4), plus the gap over `throttleBand`, with a
   * floor of `minThrottle` while below target. At the target it just holds;
   * above it the foot is off (0).
   */
  private throttleDemand(speed: number, target: number) {
    if (speed > target + HOLD_TOLERANCE) return 0;
    const d = this.drivetrain;
    const { engine, gearbox, resistance } = this.profile;
    const load = roadLoad(resistance, gearbox.mass, speed);
    const hold = holdThrottle(gearbox, engine, frictionAt(engine, d.motor.rpm), d.gear, speed, load);
    if (speed >= target) return hold;
    return clamp(hold + (target - speed) / PLAYER.throttleBand, PLAYER.minThrottle, 1);
  }

  /**
   * Moves the car one step, then leans the body to the accelerations it
   * felt (2.5). The forward one comes from the speed change; the sideways
   * one is what the tyres gave during a run, and the change in `vx` otherwise.
   */
  private updatePlayer(dt: number, input: InputState) {
    const p = this.player;
    const speed0 = p.speed;
    const vx0 = p.vx;
    const tyreAccel = this.movePlayer(dt, input);
    p.ax = (p.speed - speed0) / dt;
    p.ay = tyreAccel ?? (p.vx - vx0) / dt;
    stepBody(p.body, this.profile.handling, p.ax, p.ay, dt);
  }

  /** Returns the sideways acceleration the tyres gave, or null outside a run. */
  private movePlayer(dt: number, input: InputState): number | null {
    const p = this.player;
    const { engine, gearbox, handling, resistance, player } = this.profile;
    p.invuln = Math.max(0, p.invuln - dt);
    p.flash = Math.max(0, p.flash - dt * 1.6);
    p.shake = Math.max(0, p.shake - dt * CAMERA.shakeDecay);

    if (this.phase === 'menu') {
      p.boosting = false;
      p.braking = false;
      this.drivetrain.mode = 'auto';
      stepDrivetrain(this.drivetrain, gearbox, engine, p.speed, this.throttleDemand(p.speed, PLAYER.attractSpeed), dt);
      p.speed = damp(p.speed, PLAYER.attractSpeed, 1.5, dt);
      const weave = Math.sin(this.time * Math.PI * 2 * PLAYER.attractWeaveHz) * PLAYER.attractWeave;
      const prevX = p.x;
      p.x = damp(p.x, weave, 2, dt);
      p.vx = (p.x - prevX) / dt;
      p.steer = damp(p.steer, clamp(p.vx * 0.5, -1, 1), 6, dt);
      p.slip = damp(p.slip, 0, handling.slipRecovery, dt);
      this.scroll += p.speed * dt;
      return null;
    }

    if (this.phase === 'over') {
      p.boosting = false;
      p.braking = true;
      this.drivetrain.mode = 'auto';
      stepDrivetrain(this.drivetrain, gearbox, engine, p.speed, 0, dt);
      p.speed = approach(p.speed, 0, PLAYER.wreckDecel * dt);
      p.vx = damp(p.vx, 0, 6, dt);
      p.x += p.vx * dt;
      p.steer = damp(p.steer, 0, 6, dt);
      p.slip = damp(p.slip, 0, handling.slipRecovery, dt);
      this.scroll += p.speed * dt;
      return null;
    }

    // Nitro: needs a little charge to start, then burns until released or empty.
    const canBoost = p.boosting ? p.nitro > 0 : p.nitro > NITRO.minToStart;
    p.boosting = input.nitro && canBoost;
    p.nitro = p.boosting
      ? Math.max(0, p.nitro - NITRO.drainPerSec * dt)
      : Math.min(1, p.nitro + NITRO.regenPerSec * dt);
    p.braking = input.brake && !p.boosting;

    const caps = this.capabilities;
    const target = p.boosting
      ? caps.topSpeed
      : p.braking
        ? this.minSpeed()
        : input.throttle
          ? Math.min(player.throttleSpeed, caps.topSpeed)
          : this.params.cruiseSpeed;
    const demand = p.boosting ? 1 : this.throttleDemand(p.speed, target);
    const d = this.drivetrain;
    d.mode = this.shiftMode;
    if (d.mode === 'auto') this.queuedShift = 0;
    else if (this.queuedShift !== 0 && d.shiftTimer <= 0) {
      manualShift(d, gearbox, engine, p.speed, this.queuedShift);
      this.queuedShift = 0;
    }
    // Nitro is extra crank torque (2.4): it goes through the gear and the rev
    // limiter cuts it, so a manual driver can't boost past a gear's top speed.
    const throttleBefore = d.motor.throttle;
    const driveAccel = stepDrivetrain(d, gearbox, engine, p.speed, demand, dt, p.boosting ? engine.nitroTorque : 0);
    if (
      this.backfireCooldown <= 0
      && throttleBefore > 0.3
      && d.motor.throttle < 0.05
      && d.motor.rpm > engine.redlineRpm * 0.72
      && !d.motor.limiter
    ) {
      this.backfireCooldown = 0.25;
      this.emit({ type: 'backfire' });
    }
    const loadDecel = roadLoad(resistance, gearbox.mass, p.speed) / gearbox.mass;
    const prevSpeed = p.speed;
    if (p.speed < target) {
      // Climb towards the target with the net force. Mid-shift or on the
      // limiter it is negative and the car loses a little speed.
      const net = driveAccel - loadDecel;
      p.speed = net > 0 ? approach(p.speed, target, net * dt) : p.speed + net * dt;
    } else {
      // Above the target: road load and engine braking, plus the brake or the arcade lift-off.
      const decel = (p.braking ? player.brakeDecel : PLAYER.liftOffDecel) + loadDecel - Math.min(0, driveAccel);
      p.speed = approach(p.speed, target, decel * dt);
    }
    // The car never drops below the brake floor by itself (ADR-008): traffic must keep falling back.
    p.speed = Math.max(p.speed, Math.min(prevSpeed, this.minSpeed()));
    // Top speed stays capped by the car's capabilities, which feed the spawner.
    p.speed = Math.min(p.speed, Math.max(prevSpeed, caps.topSpeed));

    // Steering: manual input wins; otherwise seek a swiped lane.
    let axis = clamp(input.steer, -1, 1);
    if (Math.abs(axis) > 0.01) {
      this.laneTarget = null;
    } else if (this.laneTarget !== null) {
      const dx = LANE_CENTERS[this.laneTarget] - p.x;
      axis = clamp(dx * PLAYER.laneSeekGain, -1, 1);
      if (Math.abs(dx) < PLAYER.laneSnapEpsilon) {
        p.x = LANE_CENTERS[this.laneTarget];
        axis = 0;
        p.vx = 0;
        this.laneTarget = null;
      }
    }
    // Speed-sensitive steering, limited by the tyres' grip (2.5).
    const lateralMax = lateralSpeedAt(caps, p.speed) * (this.weather === 'rain' ? WEATHER.wetLateralSpeed : 1);
    const response = steerResponseAt(handling, p.speed, caps.topSpeed);
    const grip = caps.lateralGrip * (this.weather === 'rain' ? WEATHER.wetGrip : 1);
    const tyreAccel = stepLateral(p, handling, grip, axis * lateralMax, response, dt);
    p.x += p.vx * dt;
    const limit = ROAD_HALF_WIDTH - p.halfWidth - PLAYER.edgeMargin;
    if (Math.abs(p.x) > limit) {
      p.x = Math.sign(p.x) * limit;
      p.vx = 0;
      p.slip = 0;
    }
    p.steer = damp(p.steer, axis, 10, dt);

    this.stats.distance += p.speed * dt;
    this.scroll += p.speed * dt;
    this.stats.topSpeed = Math.max(this.stats.topSpeed, p.speed);
    this.stats.duration += dt;
    return tyreAccel;
  }

  private resolveContacts() {
    const p = this.player;
    const hitHalfWidth = p.halfWidth * PLAYER.hitboxScale;
    for (const o of this.traffic.pool) {
      if (!o.active || o.passed) continue;
      const dz = Math.abs(o.z);
      const reachZ = p.halfLength + o.halfLength;
      const dx = Math.abs(o.x - p.x);
      if (o.kind === 'coin' && dz < reachZ && dx < p.halfWidth + o.halfWidth) {
        o.active = false;
        this.stats.coins = (this.stats.coins ?? 0) + COINS.value;
        this.emit({ type: 'coin', amount: COINS.value });
        continue;
      }
      if (!o.hit && dz < reachZ && dx < hitHalfWidth + o.halfWidth && p.invuln <= 0) {
        this.hit(o);
        if (this.phase !== 'playing') return;
        continue;
      }
      // Fully behind the car: decide near miss once.
      if (o.z > reachZ) {
        o.passed = true;
        const gap = dx - (p.halfWidth + o.halfWidth);
        if (o.hit || p.invuln > 0) continue;
        if (gap < SCORING.nearMissGap) this.nearMiss(o, false);
        else if (gap < SCORING.closePassGap && p.speed >= SCORING.closePassMinSpeed) this.nearMiss(o, true);
      }
    }
  }

  /** `close` is the wider, cheaper "close pass"; otherwise a true near miss. */
  private nearMiss(o: Obstacle, close: boolean) {
    this.combo += 1;
    this.comboTimer = SCORING.comboWindow;
    this.multiplier = Math.min(SCORING.maxMultiplier, 1 + this.combo * SCORING.comboStep);
    const base = SCORING.nearMissPoints * (close ? SCORING.closePassPointsFactor : 1);
    const points = Math.round(base * this.multiplier);
    this.stats.score += points;
    this.stats.nearMisses += 1;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    const tier = comboTier(this.combo);
    this.player.nitro = Math.min(1, this.player.nitro + (close ? NITRO.closePassRefill : NITRO.nearMissRefill));
    this.emit({
      type: 'nearMiss',
      close,
      points,
      combo: this.combo,
      multiplier: this.multiplier,
      tier,
      side: o.x < this.player.x ? -1 : 1,
    });
  }

  private endCombo() {
    if (this.combo > 0) this.emit({ type: 'comboEnd', combo: this.combo });
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
  }

  private hit(o: Obstacle) {
    const p = this.player;
    o.hit = true;
    const impactSpeed = Math.abs(p.speed - o.speed);
    const damage = Math.min(DAMAGE.maxPerImpact, DAMAGE.base + impactSpeed * DAMAGE.perMeterPerSecond);
    p.damage = Math.min(DAMAGE.max, p.damage + damage);
    p.lives -= 1;
    p.invuln = LIVES.invulnSeconds;
    p.speed = Math.max(this.minSpeed(), p.speed * LIVES.hitSpeedFactor);
    p.shake = 1;
    p.flash = 1;
    p.boosting = false;
    const away = Math.sign(p.x - o.x) || (this.rng.chance(0.5) ? 1 : -1);
    p.vx = away * LIVES.knockbackSpeed;
    // The knock slides the car and jolts the body: a nose dive and a roll away from the obstacle.
    p.slip = away * this.profile.handling.hitSlip;
    p.body.pitchRate += this.profile.handling.hitPitchKick;
    p.body.rollRate += away * this.profile.handling.hitRollKick;
    this.laneTarget = null;
    this.endCombo();
    this.emit({ type: 'hit', livesLeft: p.lives, damage, totalDamage: p.damage, impactSpeed });
    if (p.damage >= DAMAGE.wreckAt) {
      this.phase = 'over';
      this.emit({ type: 'gameOver' });
    }
  }

  private updateScore(dt: number) {
    this.stats.score += this.player.speed * dt * SCORING.pointsPerMeter * this.multiplier;
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.endCombo();
    }
  }
}

/** The single game instance shared by the renderer and the UI. */
export const game = new Game();
