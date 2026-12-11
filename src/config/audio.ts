/** Synthesized audio levels and pitches. */

export const AUDIO = {
  masterVolume: 0.5,
  engineBaseHz: 38,
  engineHzPerKmh: 0.55,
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
  engineFilterHzPerKmh: 6,
  engineFilterNitroHz: 900,
  uiClickGain: 0.06,
} as const;
