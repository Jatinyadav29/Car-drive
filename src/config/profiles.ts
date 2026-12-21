import { STARTER, type CarId } from './cars';
import { ENGINE } from './engine';
import { GEARBOX } from './gearbox';
import { HANDLING } from './handling';
import { PLAYER } from './physics';
import { RESISTANCE } from './resistance';
import { kmh } from './units';

// Preserve live debug controls for the M2 starter. Other profiles are independent
// calibrations, with the same units and arcade assists as the starter.
const starter = { engine: ENGINE, gearbox: GEARBOX, handling: HANDLING, resistance: RESISTANCE, player: PLAYER };

interface Tune {
  mass: number;
  radius: number;
  ratios: number[];
  finalDrive: number;
  shiftTime: number;
  curve: [number, number][];
  redline: number;
  dragArea: number;
  throttleKmh: number;
  boostKmh: number;
  brake: number;
  lateral: number;
  response: number;
  grip: number;
  roll: number;
}

function tune(t: Tune) {
  return {
    engine: { ...ENGINE, torqueCurve: t.curve, redlineRpm: t.redline, limiterRpm: t.redline + 300 },
    gearbox: {
      ...GEARBOX, mass: t.mass, wheelRadius: t.radius, ratios: t.ratios,
      finalDrive: t.finalDrive, shiftTime: t.shiftTime,
      upshiftRpm: t.redline - 150, downshiftRpm: Math.round(t.redline * 0.51),
    },
    resistance: { ...RESISTANCE, dragArea: t.dragArea },
    handling: {
      ...HANDLING, lateralGrip: t.grip, steerResponseHigh: t.response,
      rollPerAccel: HANDLING.rollPerAccel * t.roll,
    },
    player: {
      ...PLAYER, throttleSpeed: kmh(t.throttleKmh), nitroSpeed: kmh(t.boostKmh),
      brakeDecel: t.brake, lateralSpeedHigh: t.lateral,
    },
  };
}

export type DrivingProfile = typeof starter | ReturnType<typeof tune>;

export const PROFILES: Record<CarId, DrivingProfile> = {
  [STARTER.id]: starter,
  'bmw-m4': tune({
    mass: 1730, radius: 0.34, ratios: [4.1, 2.85, 2.14, 1.72, 1.39, 1.16, 1, 0.86],
    finalDrive: 3.45, shiftTime: 0.14, redline: 7200, dragArea: 0.74,
    curve: [[900, 310], [2000, 550], [2750, 650], [5500, 650], [7000, 515], [7500, 460]],
    throttleKmh: 265, boostKmh: 310, brake: 35, lateral: 16, response: 11, grip: 175, roll: 0.84,
  }),
  'audi-rs7-keyvany': tune({
    mass: 2070, radius: 0.36, ratios: [4.3, 3, 2.2, 1.75, 1.4, 1.15, 0.96, 0.82],
    finalDrive: 3.5, shiftTime: 0.16, redline: 6600, dragArea: 0.79,
    curve: [[900, 390], [2050, 800], [4500, 800], [6000, 700], [6900, 555]],
    throttleKmh: 275, boostKmh: 315, brake: 33, lateral: 15.5, response: 9, grip: 165, roll: 1.08,
  }),
  'porsche-930-turbo': tune({
    mass: 1195, radius: 0.32, ratios: [3.1, 1.94, 1.34, 1],
    finalDrive: 3, shiftTime: 0.24, redline: 6600, dragArea: 0.69,
    curve: [[900, 145], [2500, 210], [3500, 310], [4000, 343], [5500, 330], [6900, 240]],
    throttleKmh: 235, boostKmh: 270, brake: 31, lateral: 16, response: 10, grip: 148, roll: 1.04,
  }),
  'porsche-911-carrera-4s': tune({
    mass: 1565, radius: 0.34, ratios: [4.2, 2.85, 2.12, 1.67, 1.36, 1.15, 0.99, 0.86],
    finalDrive: 3.4, shiftTime: 0.1, redline: 7500, dragArea: 0.64,
    curve: [[900, 270], [2300, 530], [5000, 530], [6500, 485], [7800, 365]],
    throttleKmh: 290, boostKmh: 330, brake: 38, lateral: 17, response: 12, grip: 190, roll: 0.72,
  }),
  'lamborghini-revuelto': tune({
    mass: 1772, radius: 0.36, ratios: [4.1, 2.9, 2.25, 1.85, 1.55, 1.32, 1.13, 0.98],
    finalDrive: 3.5, shiftTime: 0.09, redline: 9500, dragArea: 0.77,
    curve: [[900, 420], [3000, 565], [5000, 660], [6750, 725], [9250, 640], [9800, 560]],
    throttleKmh: 350, boostKmh: 380, brake: 40, lateral: 18, response: 12, grip: 205, roll: 0.65,
  }),
  'mercedes-amg-gt3': tune({
    mass: 1285, radius: 0.33, ratios: [3.15, 2.25, 1.73, 1.4, 1.17, 0.98],
    finalDrive: 3.1, shiftTime: 0.08, redline: 8000, dragArea: 0.96,
    curve: [[900, 335], [3000, 550], [5000, 650], [6500, 590], [8000, 470], [8300, 415]],
    throttleKmh: 280, boostKmh: 320, brake: 43, lateral: 19, response: 14, grip: 225, roll: 0.46,
  }),
};
