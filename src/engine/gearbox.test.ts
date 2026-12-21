import { describe, expect, it } from 'vitest';
import { ENGINE, GEARBOX, PLAYER } from '../config';
import { playerCapabilities } from './capabilities';
import { Game } from './game';
import {
  autoGear,
  createDrivetrain,
  gearedTopSpeed,
  manualShift,
  rpmAtSpeed,
  shiftPoints,
  shiftTo,
  speedAtRpm,
  stepDrivetrain,
  topGear,
  wheelForce,
  type GearboxSpec,
} from './gearbox';
import { frictionAt, torqueAt } from './motor';

const DT = 1 / 60;
const spec: GearboxSpec = GEARBOX;
const kmh = (v: number) => v / 3.6;

/** Flat-out run from `from` m/s, as the target-speed model would drive it, capped at `cap`. */
function launch(from: number, seconds: number, cap = Infinity) {
  const d = createDrivetrain(ENGINE);
  let speed = from;
  const gears: number[] = [];
  const rpms: number[] = [];
  for (let t = 0; t < seconds; t += DT) {
    speed = Math.min(cap, speed + stepDrivetrain(d, spec, ENGINE, speed, 1, DT) * DT);
    gears.push(d.gear);
    rpms.push(d.motor.rpm);
  }
  return { d, speed, gears, rpms };
}

describe('gearbox config', () => {
  it('has ratios that get taller gear by gear', () => {
    for (let i = 1; i < spec.ratios.length; i++) expect(spec.ratios[i]).toBeLessThan(spec.ratios[i - 1]);
  });

  it('can reach the nitro speed before the limiter in top gear', () => {
    expect(gearedTopSpeed(spec, ENGINE)).toBeGreaterThanOrEqual(PLAYER.nitroSpeed);
    expect(playerCapabilities().topSpeed).toBe(PLAYER.nitroSpeed);
  });

  it('upshifts at or below redline and kicks down below the upshift point', () => {
    expect(spec.upshiftRpm).toBeLessThanOrEqual(ENGINE.redlineRpm);
    expect(spec.cruiseUpshiftRpm).toBeGreaterThan(spec.cruiseDownshiftRpm);
    expect(spec.cruiseDownshiftRpm).toBeGreaterThan(ENGINE.idleRpm);
  });

  // No gear hunting: after an upshift the engine must sit above the downshift
  // point, and after a one-gear downshift below the upshift point. Both shift
  // points are linear in demand, so checking the ends covers every demand.
  it.each([0, 1])('has no shift hunting at demand %d', (demand) => {
    const { up, down } = shiftPoints(spec, demand);
    for (let g = 1; g < topGear(spec); g++) {
      const step = spec.ratios[g] / spec.ratios[g - 1];
      expect(up * step).toBeGreaterThan(down);
      expect(down / step).toBeLessThan(up);
    }
  });

  it('always makes net drive torque at the minimum throttle below the limiter', () => {
    const t = PLAYER.minThrottle;
    for (let rpm = ENGINE.idleRpm; rpm < ENGINE.limiterRpm; rpm += 50) {
      expect(t * torqueAt(ENGINE, rpm) - (1 - t) * frictionAt(ENGINE, rpm)).toBeGreaterThan(0);
    }
  });
});

describe('drivetrain maths', () => {
  it('converts speed to rpm and back', () => {
    for (let g = 1; g <= topGear(spec); g++) {
      expect(speedAtRpm(spec, g, rpmAtSpeed(spec, g, 40))).toBeCloseTo(40);
    }
  });

  it('gives more rpm and more wheel force in lower gears', () => {
    expect(rpmAtSpeed(spec, 1, 20)).toBeGreaterThan(rpmAtSpeed(spec, 2, 20));
    expect(wheelForce(spec, 1, 500)).toBeGreaterThan(wheelForce(spec, 2, 500));
  });
});

describe('shifting', () => {
  it('refuses a shift mid-shift, to the same gear, or out of range', () => {
    const d = createDrivetrain(ENGINE);
    expect(shiftTo(d, spec, 1)).toBe(false);
    expect(shiftTo(d, spec, 0)).toBe(false);
    expect(shiftTo(d, spec, topGear(spec) + 1)).toBe(false);
    expect(shiftTo(d, spec, 2)).toBe(true);
    expect(shiftTo(d, spec, 3)).toBe(false);
    expect(d.gear).toBe(2);
  });

  it('cuts drive for the shift time, then re-engages at the wheels’ rpm', () => {
    const d = createDrivetrain(ENGINE);
    d.mode = 'manual';
    shiftTo(d, spec, 2);
    let open = 0;
    while (stepDrivetrain(d, spec, ENGINE, 20, 1, DT) === 0) open++;
    expect(open * DT).toBeCloseTo(spec.shiftTime, 1);
    expect(d.motor.rpm).toBeCloseTo(rpmAtSpeed(spec, 2, 20));
  });

  it('lifts during an upshift and blips the throttle during a downshift', () => {
    const d = createDrivetrain(ENGINE);
    d.mode = 'manual';
    d.gear = 3;
    stepDrivetrain(d, spec, ENGINE, 30, 1, DT);
    shiftTo(d, spec, 4);
    stepDrivetrain(d, spec, ENGINE, 30, 1, DT);
    expect(d.motor.throttle).toBe(0);
    d.shiftTimer = 0;
    shiftTo(d, spec, 2);
    stepDrivetrain(d, spec, ENGINE, 30, 1, DT);
    expect(d.motor.throttle).toBe(1);
  });

  it('auto mode: upshifts one gear at a time, kicks down several at once', () => {
    const fast = speedAtRpm(spec, 2, spec.upshiftRpm + 10);
    expect(autoGear(spec, 2, fast, 1)).toBe(3);
    // Cruising in top gear at 100 km/h, then flooring it: straight to the
    // highest gear above the kickdown point, not one step at a time.
    const g = autoGear(spec, topGear(spec), kmh(100), 1);
    expect(g).toBeLessThan(topGear(spec) - 1);
    expect(rpmAtSpeed(spec, g, kmh(100))).toBeGreaterThanOrEqual(spec.downshiftRpm);
    expect(rpmAtSpeed(spec, g + 1, kmh(100))).toBeLessThan(spec.downshiftRpm);
    // Crawling: first gear.
    expect(autoGear(spec, 4, 1, 1)).toBe(1);
  });

  it('auto mode: short-shifts when cruising and holds a gear at a steady speed', () => {
    expect(autoGear(spec, 3, speedAtRpm(spec, 3, 3500), 0)).toBe(4);
    expect(autoGear(spec, 3, speedAtRpm(spec, 3, 5000), 1)).toBe(3);
    expect(autoGear(spec, 4, speedAtRpm(spec, 4, 2500), 0)).toBe(4);
  });
});

describe('acceleration through the gears', () => {
  it('runs up through every gear without passing the limiter', () => {
    const { gears, rpms, speed } = launch(0, 30);
    expect(new Set(gears).size).toBe(topGear(spec));
    for (let i = 1; i < gears.length; i++) expect(gears[i]).toBeGreaterThanOrEqual(gears[i - 1]);
    // At most one 60 Hz frame past the limiter before the fuel cut bites.
    expect(Math.max(...rpms)).toBeLessThan(ENGINE.limiterRpm + 20);
    expect(speed).toBeLessThanOrEqual(gearedTopSpeed(spec, ENGINE) + 0.5);
  });

  it('pulls hardest in first gear and keeps pulling at the nitro speed', () => {
    const d = createDrivetrain(ENGINE);
    const first = stepDrivetrain(d, spec, ENGINE, 10, 1, DT);
    d.gear = topGear(spec);
    const top = stepDrivetrain(d, spec, ENGINE, PLAYER.nitroSpeed - 1, 1, DT);
    expect(first).toBeGreaterThan(top);
    expect(top).toBeGreaterThan(0);
  });

  it('keeps the arcade pace: 70 → 150 km/h in under 4 s at full throttle', () => {
    expect(launch(kmh(70), 4).speed).toBeGreaterThan(kmh(150));
  });

  it('is deterministic', () => {
    expect(launch(5, 8).rpms).toEqual(launch(5, 8).rpms);
  });
});

describe('in the game', () => {
  it('cruises in a high gear and kicks down on throttle', () => {
    const g = new Game(1);
    g.start();
    for (const o of g.obstacles) o.active = false;
    const idle = { steer: 0, throttle: false, brake: false, nitro: false };
    for (let i = 0; i < 600; i++) g.step(DT, idle);
    const cruiseGear = g.drivetrain.gear;
    expect(cruiseGear).toBeGreaterThanOrEqual(4);
    g.step(DT, { ...idle, throttle: true });
    expect(g.drivetrain.gear).toBeLessThan(cruiseGear);
    for (let i = 0; i < 600; i++) {
      g.player.lives = 99;
      g.player.damage = 0;
      for (const o of g.obstacles) o.active = false;
      g.step(DT, { ...idle, throttle: true });
      expect(g.drivetrain.motor.rpm).toBeLessThan(Math.max(g.profile.engine.limiterRpm, ENGINE.limiterRpm + 120) + 1);
    }
    expect(g.player.speed).toBeCloseTo(PLAYER.throttleSpeed, 0);
  });

  it('drops to first gear as the car stops after a crash', () => {
    const g = new Game(1);
    g.start();
    g.phase = 'over';
    for (let i = 0; i < 60 * 15; i++) g.step(DT, { steer: 0, throttle: false, brake: false, nitro: false });
    expect(g.player.speed).toBe(0);
    expect(g.drivetrain.gear).toBe(1);
    expect(Math.abs(g.drivetrain.motor.rpm - ENGINE.idleRpm)).toBeLessThan(50);
  });
});

describe('manual mode (2.3)', () => {
  const idleInput = { steer: 0, throttle: false, brake: false, nitro: false };
  const full = { ...idleInput, throttle: true };
  /** A run in progress with the traffic cleared, so nothing can hit the car. */
  function manualRun(mode: 'auto' | 'manual' = 'manual') {
    const g = new Game(3);
    g.shiftMode = mode;
    g.start();
    return g;
  }
  const settle = (g: Game, input = idleInput) => {
    for (let i = 0; i < 30; i++) {
      g.step(DT, input);
      for (const o of g.obstacles) o.active = false;
    }
  };

  it('refuses a downshift that would pass the rev limiter', () => {
    const d = createDrivetrain(ENGINE);
    d.gear = 4;
    const fast = speedAtRpm(spec, 3, ENGINE.limiterRpm) + 1;
    expect(manualShift(d, spec, ENGINE, fast, -1)).toBe(false);
    expect(d.gear).toBe(4);
    expect(manualShift(d, spec, ENGINE, fast - 2, -1)).toBe(true);
    expect(d.gear).toBe(3);
  });

  it('shifts one gear per request and stays in range', () => {
    const d = createDrivetrain(ENGINE);
    expect(manualShift(d, spec, ENGINE, 0, -1)).toBe(false);
    expect(manualShift(d, spec, ENGINE, 0, 1)).toBe(true);
    expect(d.gear).toBe(2);
    d.gear = topGear(spec);
    d.shiftTimer = 0;
    expect(manualShift(d, spec, ENGINE, 0, 1)).toBe(false);
  });

  it('never shifts by itself, even on the limiter', () => {
    const g = manualRun();
    const gear = g.drivetrain.gear;
    for (let i = 0; i < 300; i++) {
      g.step(DT, full);
      for (const o of g.obstacles) o.active = false;
    }
    expect(g.drivetrain.mode).toBe('manual');
    expect(g.drivetrain.gear).toBe(gear);
    // Holds at the limiter (a small bounce past it is the limiter's hysteresis).
    expect(g.drivetrain.motor.limiter).toBe(true);
    expect(g.drivetrain.motor.rpm).toBeLessThan(ENGINE.limiterRpm + 50);
  });

  it('cannot boost past the top speed of the gear', () => {
    const g = manualRun();
    g.drivetrain.gear = 2;
    for (let i = 0; i < 300; i++) {
      g.player.nitro = 1;
      g.step(DT, { ...full, nitro: true });
      for (const o of g.obstacles) o.active = false;
    }
    expect(g.player.boosting).toBe(true);
    expect(g.player.speed).toBeLessThan(speedAtRpm(spec, 2, ENGINE.limiterRpm + 50));
  });

  it('takes shift requests only during a run in manual mode', () => {
    const auto = manualRun('auto');
    expect(auto.requestShift(1)).toBe(false);
    const menu = new Game(3);
    menu.shiftMode = 'manual';
    expect(menu.requestShift(1)).toBe(false);
    const g = manualRun();
    settle(g);
    g.pause();
    expect(g.requestShift(1)).toBe(false);
    g.resume();
    const gear = g.drivetrain.gear;
    expect(g.requestShift(1)).toBe(true);
    expect(g.drivetrain.gear).toBe(gear + 1);
  });

  it('keeps one request made mid-shift and makes it when the clutch closes', () => {
    const g = manualRun();
    g.drivetrain.gear = 2;
    settle(g);
    expect(g.requestShift(1)).toBe(true);
    expect(g.drivetrain.gear).toBe(3);
    expect(g.requestShift(1)).toBe(true); // queued
    expect(g.drivetrain.gear).toBe(3);
    settle(g);
    expect(g.drivetrain.gear).toBe(4);
  });

  it('hands the box back to auto in the menu and after game over', () => {
    const g = manualRun();
    g.drivetrain.gear = 6;
    g.player.speed = kmh(40);
    g.toMenu();
    settle(g);
    expect(g.drivetrain.mode).toBe('auto');
    expect(g.drivetrain.gear).toBeLessThan(6);
  });

  it('pulls harder in the right gear than in too tall a gear', () => {
    const run = (gear: number) => {
      const g = manualRun();
      g.player.speed = kmh(90);
      g.drivetrain.gear = gear;
      settle(g, full);
      return g.player.speed;
    };
    expect(run(3)).toBeGreaterThan(run(6));
  });
});
