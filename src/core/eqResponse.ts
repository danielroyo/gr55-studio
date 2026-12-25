/**
 * Pure logarithmic parametric EQ response model for GR-55 visualizers.
 * Shared by Master EQ, MOD Equalizer, MFX Equalizer, and AMP tone stack.
 */

export const EQ_LOW_CUT_HZ: readonly (number | null)[] = [
  null, 55, 110, 165, 200, 280, 340, 400, 500, 630, 800,
];

export const EQ_HIGH_CUT_HZ: readonly (number | null)[] = [
  700, 1000, 1400, 2000, 3150, 4000, 6300, 8000, 11000, null,
];

export const EQ_MID_FREQ_HZ: readonly number[] = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160,
  200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600,
  2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000,
];

export const EQ_MID_Q_VALUES: readonly number[] = [0.5, 1, 2, 4, 8, 16];

export const MFX_LOW_FREQ_HZ: readonly number[] = [200, 400];
export const MFX_LOW_FREQ_LABELS = ['200Hz', '400Hz'] as const;
export const MFX_HIGH_FREQ_HZ: readonly number[] = [2000, 4000, 8000];
export const MFX_HIGH_FREQ_LABELS = ['2.0k', '4.0k', '8.0k'] as const;
export const MFX_MID_FREQ_HZ: readonly number[] = [
  200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600,
  2000, 2500, 3150, 4000, 5000, 6300, 8000,
];
export const MFX_MID_FREQ_LABELS = [
  '200Hz', '250Hz', '315Hz', '400Hz', '500Hz', '630Hz', '800Hz', '1.0k', '1.25k', '1.6k',
  '2.0k', '2.5k', '3.15k', '4.0k', '5.0k', '6.3k', '8.0k',
] as const;
export const MFX_MID_Q_VALUES: readonly number[] = [0.5, 1, 2, 4, 8];
export const MFX_MID_Q_LABELS = ['0.5', '1', '2', '4', '8'] as const;

export interface EqBandConfig {
  freqHz: number;
  gainDb: number;
  q: number;
}

export interface ParametricEqCurveConfig {
  maxDb: number;
  lowCutHz?: number | null;
  highCutHz?: number | null;
  lowShelfHz: number;
  lowGainDb: number;
  mid1: EqBandConfig;
  mid2: EqBandConfig;
  highShelfHz: number;
  highGainDb: number;
  levelDb?: number;
}

export function computeEqResponseDb(
  freqHz: number,
  cfg: ParametricEqCurveConfig
): number {
  const f = Math.max(1, freqHz);
  let db = cfg.levelDb ?? 0;

  // 2nd-order Butterworth HPF (12 dB/oct)
  if (cfg.lowCutHz && cfg.lowCutHz > 0) {
    const ratio = cfg.lowCutHz / f;
    db += -10 * Math.log10(1 + ratio ** 4);
  }

  // 2nd-order Butterworth LPF (12 dB/oct)
  if (cfg.highCutHz && cfg.highCutHz > 0) {
    const ratio = f / cfg.highCutHz;
    db += -10 * Math.log10(1 + ratio ** 4);
  }

  // Low shelf
  if (cfg.lowGainDb !== 0 && cfg.lowShelfHz > 0) {
    db += cfg.lowGainDb / (1 + Math.pow(2, 2 * Math.log2(f / cfg.lowShelfHz)));
  }

  // High shelf
  if (cfg.highGainDb !== 0 && cfg.highShelfHz > 0) {
    db += cfg.highGainDb / (1 + Math.pow(2, -2 * Math.log2(f / cfg.highShelfHz)));
  }

  // Mid 1 parametric bell
  if (cfg.mid1.gainDb !== 0 && cfg.mid1.freqHz > 0 && cfg.mid1.q > 0) {
    const x = cfg.mid1.q * (f / cfg.mid1.freqHz - cfg.mid1.freqHz / f);
    db += cfg.mid1.gainDb / (1 + x * x);
  }

  // Mid 2 parametric bell
  if (cfg.mid2.gainDb !== 0 && cfg.mid2.freqHz > 0 && cfg.mid2.q > 0) {
    const x = cfg.mid2.q * (f / cfg.mid2.freqHz - cfg.mid2.freqHz / f);
    db += cfg.mid2.gainDb / (1 + x * x);
  }

  return db;
}

export function sampleEqCurve(
  cfg: ParametricEqCurveConfig,
  numPoints = 140
): Array<{ freqHz: number; db: number }> {
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  const steps = Math.max(2, numPoints);
  const points: Array<{ freqHz: number; db: number }> = [];

  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const freqHz = Math.pow(10, minLog + t * (maxLog - minLog));
    points.push({ freqHz, db: computeEqResponseDb(freqHz, cfg) });
  }
  return points;
}
