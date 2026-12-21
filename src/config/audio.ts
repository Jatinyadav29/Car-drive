/** Synthesized audio levels and pitches. */

export const AUDIO = {
  masterVolume: 0.5,
  engineBaseHz: 38,
  /** Engine fundamental rises with crank RPM, not road speed. */
  engineHzPerRpm: 0.0125,
  engineNitroHz: 38,
  windGainMax: 0.22,
  ambientGain: 0.07,
  fadeSeconds: 0.06,
  /** Engine loudness by state. */
  engineMenu: 0.08,
  engineDriving: 0.16,
  engineNitroExtra: 0.06,
  engineWrecked: 0.05,
  engineFilterBaseHz: 300,
  engineFilterRpmHz: 1000,
  engineFilterNitroHz: 900,
  shiftGain: 0.12,
  backfireGain: 0.28,
  uiClickGain: 0.06,
} as const;
