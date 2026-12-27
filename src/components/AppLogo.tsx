import React, { useId } from 'react';

interface AppLogoProps {
  className?: string;
}

const STRING_X = [14.5, 21.5, 28.5, 35.5, 42.5, 49.5] as const;
const WAVE_PATH =
  'M9 30.5 C14 30.5, 15.5 15.5, 21.5 15.5 C27.5 15.5, 28 42.5, 34 42.5 C40 42.5, 41 18.5, 46.5 18.5 C50.5 18.5, 51.5 30.5, 55 30.5';

export const AppLogo: React.FC<AppLogoProps> = ({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `gr55-logo-bg-${uid}`;
  const bevelId = `gr55-logo-bevel-${uid}`;
  const sheenId = `gr55-logo-sheen-${uid}`;
  const waveId = `gr55-logo-wave-${uid}`;
  const poleId = `gr55-logo-pole-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="GR-55 Studio Logo"
      role="img"
    >
      <defs>
        {/* Opaque anodized GR-55 petrol-blue metal */}
        <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e6f99" />
          <stop offset="55%" stopColor="#114b70" />
          <stop offset="100%" stopColor="#0a2f4a" />
        </linearGradient>

        {/* Crisp light 3D beveled metallic rim */}
        <linearGradient id={bevelId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a5dcf5" />
          <stop offset="50%" stopColor="#2e769e" />
          <stop offset="100%" stopColor="#0d3b59" />
        </linearGradient>

        {/* Subtle satin top sheen */}
        <linearGradient id={sheenId} x1="8" y1="2" x2="48" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        {/* Solid opaque raised synth wave */}
        <linearGradient id={waveId} x1="9" y1="16" x2="55" y2="43" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="48%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>

        {/* Solid satin 3D orange studs */}
        <linearGradient id={poleId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fdba74" />
          <stop offset="50%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
      </defs>

      {/* Base metallic emblem */}
      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${bgId})`} />
      <path
        d="M17 2H47C55.284 2 62 8.716 62 17V22C43 29 22 31 2 26V17C2 8.716 8.716 2 17 2Z"
        fill={`url(#${sheenId})`}
      />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="14.25"
        stroke={`url(#${bevelId})`}
        strokeWidth="1.5"
      />

      {/* 6 clean GK-3 string lines */}
      <g stroke="#bae6fd" strokeOpacity="0.28" strokeWidth="1.25" strokeLinecap="round">
        {STRING_X.map((x) => (
          <line key={x} x1={x} y1="12" x2={x} y2="48" />
        ))}
      </g>

      {/* Solid orange indicator stud (top-right) */}
      <circle cx="51.5" cy="12" r="2.2" fill={`url(#${poleId})`} />

      {/* Crisp opaque synth wave with whisper-light 3D bevel edge */}
      <g transform="translate(0, 0.8)">
        <path
          d={WAVE_PATH}
          stroke="#072236"
          strokeOpacity="0.24"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        d={WAVE_PATH}
        stroke={`url(#${waveId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(0, -0.6)">
        <path
          d="M10.5 30.5 C14.5 30.5, 16 16.4, 21.5 16.4 C27 16.4, 28.5 41.6, 34 41.6 C39.5 41.6, 41.5 19.4, 46.5 19.4 C50 19.4, 51.5 30.5, 53.8 30.5"
          stroke="#ffffff"
          strokeOpacity="0.5"
          strokeWidth="0.95"
          strokeLinecap="round"
        />
      </g>

      {/* 6 solid opaque GR-orange pickup studs (clean, no shadows/glow) */}
      <g>
        {STRING_X.map((x) => (
          <circle key={x} cx={x} cy="51.5" r="2.2" fill={`url(#${poleId})`} />
        ))}
      </g>
    </svg>
  );
};
