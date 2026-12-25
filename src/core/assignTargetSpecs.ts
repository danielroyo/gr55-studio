import { GR55_DATA } from './patchModel';

export interface AssignTargetSpec {
  min: number;
  max: number;
  formatValue: (val: number) => string;
}

const DELAY_BPM_NOTES = [
  '1/16',
  '1/8T',
  '1/8',
  '1/4T',
  '1/8.',
  '1/4',
  '1/2T',
  '1/4.',
  '1/2',
  '1/1',
] as const;

const fmtSigned = (v: number) => (v > 0 ? `+${v}` : `${v}`);

/**
 * Resolve real hardware range and display formatter for a GR-55 Assign Target (0..534).
 */
export function resolveAssignTargetSpec(
  targetIndex: number,
  currentMin = 0,
  currentMax = 100
): AssignTargetSpec {
  const name = GR55_DATA.assignTargets[targetIndex] ?? '';
  const lower = name.toLowerCase();

  if (lower.includes('switch') || /\bsw$/.test(lower) || lower.includes('bright') || lower.includes('solo switch')) {
    return {
      min: 0,
      max: 1,
      formatValue: (v) => (v >= 1 ? 'ON' : 'OFF'),
    };
  }

  if (lower.includes('tone number')) {
    const maxTone = Math.max(0, GR55_DATA.pcmTones.length - 1);
    return {
      min: 0,
      max: maxTone,
      formatValue: (v) => {
        const idx = Math.max(0, Math.min(maxTone, v));
        return `${idx + 1}`;
      },
    };
  }

  if (lower.includes('delay time')) {
    return {
      min: 1,
      max: 3410,
      formatValue: (v) =>
        v > 3400
          ? DELAY_BPM_NOTES[Math.max(0, Math.min(9, v - 3401))] ?? 'BPM'
          : `${v}ms`,
    };
  }

  if (lower.includes('patch level')) {
    return { min: 0, max: 200, formatValue: (v) => `${v}` };
  }

  if (lower.includes('patch tempo')) {
    return { min: 20, max: 250, formatValue: (v) => `${v} BPM` };
  }

  if (lower.includes('octave')) {
    return { min: 0, max: 6, formatValue: (v) => fmtSigned(v - 3) };
  }

  if (lower.includes('pan')) {
    return {
      min: 0,
      max: 100,
      formatValue: (v) => (v === 50 ? 'C' : v < 50 ? `L${50 - v}` : `R${v - 50}`),
    };
  }

  if (lower.includes('amp') && lower.includes('type')) {
    const max = Math.max(0, GR55_DATA.ampModels.length - 1);
    return { min: 0, max, formatValue: (v) => `${v + 1}` };
  }

  if (lower.includes('gain') && !lower.includes('eq') && !lower.includes('low') && !lower.includes('mid') && !lower.includes('high')) {
    return { min: 0, max: 120, formatValue: (v) => `${v}` };
  }

  if (lower.includes('eq') && (lower.includes('gain') || lower.includes('level'))) {
    return { min: 0, max: 40, formatValue: (v) => `${fmtSigned(v - 20)}dB` };
  }

  if (lower.includes('reverb') && lower.includes('time')) {
    return { min: 0, max: 99, formatValue: (v) => `${((v + 1) / 10).toFixed(1)}s` };
  }

  const safeMax = Math.min(4095, Math.max(127, currentMin, currentMax));
  return {
    min: 0,
    max: safeMax,
    formatValue: (v) => `${v}`,
  };
}
