import React, { useId, useMemo } from 'react';
import {
  computeEqResponseDb,
  ParametricEqCurveConfig,
  sampleEqCurve,
} from '../core/eqResponse';

interface ParametricEqGraphProps {
  config: ParametricEqCurveConfig;
  accent?: string;
}

const VIEW_W = 420;
const VIEW_H = 165;
const PAD_L = 32;
const PAD_R = 12;
const PAD_T = 14;
const PAD_B = 22;
const PLOT_W = VIEW_W - PAD_L - PAD_R;
const PLOT_H = VIEW_H - PAD_T - PAD_B;
const LOG_MIN = Math.log10(20);
const LOG_MAX = Math.log10(20000);

const MAJOR_FREQS: ReadonlyArray<{ hz: number; label: string }> = [
  { hz: 50, label: '50' },
  { hz: 100, label: '100' },
  { hz: 250, label: '250' },
  { hz: 500, label: '500' },
  { hz: 1000, label: '1k' },
  { hz: 2000, label: '2k' },
  { hz: 5000, label: '5k' },
  { hz: 10000, label: '10k' },
];

const MINOR_FREQS: readonly number[] = [
  30, 40, 60, 80, 200, 300, 400, 600, 800, 3000, 4000, 6000, 8000,
];

function freqToX(hz: number): number {
  const clamped = Math.max(20, Math.min(20000, hz));
  return PAD_L + ((Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * PLOT_W;
}

function fmtFreq(hz: number): string {
  return hz >= 1000 ? `${+(hz / 1000).toFixed(hz % 1000 === 0 ? 0 : 2)}kHz` : `${hz}Hz`;
}

function fmtDb(db: number): string {
  const rounded = Math.round(db * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}dB`;
}

export const ParametricEqGraph: React.FC<ParametricEqGraphProps> = ({
  config,
  accent = '#22d3ee',
}) => {
  const rawId = useId();
  const safeId = rawId.replace(/[:]/g, '');
  const gradId = `eq-grad-${safeId}`;
  const clipId = `eq-clip-${safeId}`;

  const maxDb = Math.max(1, config.maxDb);
  const dbToY = (db: number) => PAD_T + ((maxDb - db) / (2 * maxDb)) * PLOT_H;
  const clampY = (y: number) => Math.max(PAD_T, Math.min(PAD_T + PLOT_H, y));

  const { linePath, areaPath, dots, dbGridLines } = useMemo(() => {
    const pts = sampleEqCurve(config, 140);
    const line = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${freqToX(pt.freqHz).toFixed(1)} ${clampY(dbToY(pt.db)).toFixed(1)}`)
      .join(' ');
    const baseBottom = PAD_T + PLOT_H;
    const area = `${line} L ${PAD_L + PLOT_W} ${baseBottom} L ${PAD_L} ${baseBottom} Z`;

    const half = Math.round(maxDb / 2);
    const grid = [maxDb, half, 0, -half, -maxDb];

    const bandDots = [
      {
        key: 'low',
        hz: config.lowShelfHz,
        title: `Low Shelf: ${fmtFreq(config.lowShelfHz)} · ${fmtDb(config.lowGainDb)}`,
      },
      {
        key: 'mid1',
        hz: config.mid1.freqHz,
        title: `Mid 1: ${fmtFreq(config.mid1.freqHz)} · ${fmtDb(config.mid1.gainDb)} · Q ${config.mid1.q}`,
      },
      {
        key: 'mid2',
        hz: config.mid2.freqHz,
        title: `Mid 2: ${fmtFreq(config.mid2.freqHz)} · ${fmtDb(config.mid2.gainDb)} · Q ${config.mid2.q}`,
      },
      {
        key: 'high',
        hz: config.highShelfHz,
        title: `High Shelf: ${fmtFreq(config.highShelfHz)} · ${fmtDb(config.highGainDb)}`,
      },
    ].map((b) => ({
      ...b,
      x: freqToX(b.hz),
      y: clampY(dbToY(computeEqResponseDb(b.hz, config))),
    }));

    return { linePath: line, areaPath: area, dots: bandDots, dbGridLines: grid };
  }, [config, maxDb]);

  return (
    <div className="bg-[#0d1016] border border-[#242c3b] rounded-xl p-2.5 flex flex-col justify-between h-full w-full min-h-0 overflow-hidden">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full block"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.03" />
          </linearGradient>
          <clipPath id={clipId}>
            <rect x={PAD_L} y={PAD_T} width={PLOT_W} height={PLOT_H} />
          </clipPath>
        </defs>

        {/* Horizontal dB grid */}
        {dbGridLines.map((val) => {
          const y = dbToY(val);
          const isZero = val === 0;
          return (
            <g key={val}>
              <line
                x1={PAD_L}
                y1={y}
                x2={PAD_L + PLOT_W}
                y2={y}
                stroke={isZero ? '#2e3b52' : '#1b2332'}
                strokeWidth={isZero ? 1.2 : 1}
              />
              <text
                x={PAD_L - 5}
                y={y + 3}
                textAnchor="end"
                fontSize="8"
                fill={isZero ? '#94a3b8' : '#475569'}
                fontFamily="monospace"
              >
                {val > 0 ? `+${val}` : `${val}`}
              </text>
            </g>
          );
        })}

        {/* Minor logarithmic frequency ticks */}
        {MINOR_FREQS.map((hz) => {
          const x = freqToX(hz);
          return (
            <line
              key={hz}
              x1={x}
              y1={PAD_T}
              x2={x}
              y2={PAD_T + PLOT_H}
              stroke="#141b27"
              strokeWidth="1"
            />
          );
        })}

        {/* Major logarithmic frequency grid + labels */}
        {MAJOR_FREQS.map((g) => {
          const x = freqToX(g.hz);
          return (
            <g key={g.label}>
              <line
                x1={x}
                y1={PAD_T}
                x2={x}
                y2={PAD_T + PLOT_H}
                stroke="#1c2434"
                strokeDasharray="2 3"
              />
              <text
                x={x}
                y={VIEW_H - 6}
                textAnchor="middle"
                fontSize="8"
                fill="#475569"
                fontFamily="monospace"
              >
                {g.label}
              </text>
            </g>
          );
        })}

        {/* Active Lo-Cut / Hi-Cut vertical markers */}
        {config.lowCutHz && (
          <line
            x1={freqToX(config.lowCutHz)}
            y1={PAD_T}
            x2={freqToX(config.lowCutHz)}
            y2={PAD_T + PLOT_H}
            stroke="#94a3b8"
            strokeOpacity="0.45"
            strokeDasharray="3 3"
          />
        )}
        {config.highCutHz && (
          <line
            x1={freqToX(config.highCutHz)}
            y1={PAD_T}
            x2={freqToX(config.highCutHz)}
            y2={PAD_T + PLOT_H}
            stroke="#94a3b8"
            strokeOpacity="0.45"
            strokeDasharray="3 3"
          />
        )}

        {/* Plot border */}
        <rect
          x={PAD_L}
          y={PAD_T}
          width={PLOT_W}
          height={PLOT_H}
          fill="none"
          stroke="#222b3b"
          strokeWidth="1"
        />

        {/* Response curve fill & stroke */}
        <g clipPath={`url(#${clipId})`}>
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={accent}
            strokeWidth="2.1"
            strokeLinejoin="round"
            style={{ filter: `drop-shadow(0 0 4px ${accent}88)` }}
          />
        </g>

        {/* Band dots */}
        {dots.map((pt) => (
          <circle
            key={pt.key}
            cx={pt.x}
            cy={pt.y}
            r="3.8"
            fill={accent}
            stroke="#0d1016"
            strokeWidth="1.4"
          >
            <title>{pt.title}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
};
