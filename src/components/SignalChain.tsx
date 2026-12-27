import React from 'react';
import {
  Activity,
  AudioWaveform,
  Guitar,
  Music,
  Power,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  EditorTabId,
  getModelingTypesForCategory,
  GR55_DATA,
  GR55Patch,
  LineRoute,
} from '../core/patchModel';

interface SignalChainProps {
  patch: GR55Patch;
  selectedTab: EditorTabId;
  onSelectTab: (tab: EditorTabId) => void;
  onSetStructure: (structure: 1 | 2) => void;
  onToggleSource: (source: 'pcm1' | 'pcm2' | 'modeling' | 'normalPu') => void;
  onChangeSourceRoute: (source: 'pcm1' | 'pcm2' | 'modeling' | 'normalPu', route: LineRoute) => void;
  onToggleEffect: (fx: 'amp' | 'mod' | 'mfx' | 'delay' | 'reverb' | 'chorus' | 'eq') => void;
}

const FX_META: Record<
  'amp' | 'mod' | 'mfx' | 'delay' | 'reverb' | 'chorus' | 'eq',
  {
    label: string;
    color: string;
    glow: string;
    Icon: React.FC<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  amp: { label: 'AMP', color: '#f97316', glow: 'rgba(249,115,22,0.34)', Icon: Radio },
  mod: { label: 'MOD', color: '#06b6d4', glow: 'rgba(6,182,212,0.34)', Icon: Activity },
  mfx: { label: 'MFX', color: '#f59e0b', glow: 'rgba(245,158,11,0.34)', Icon: SlidersHorizontal },
  delay: { label: 'DLY', color: '#10b981', glow: 'rgba(16,185,129,0.34)', Icon: AudioWaveform },
  reverb: { label: 'REV', color: '#8b5cf6', glow: 'rgba(139,92,246,0.34)', Icon: Sparkles },
  chorus: { label: 'CHO', color: '#3b82f6', glow: 'rgba(59,130,246,0.34)', Icon: Waves },
  eq: { label: 'EQ', color: '#eab308', glow: 'rgba(234,179,8,0.34)', Icon: Volume2 },
};

const ROUTE_COLORS: Record<LineRoute, string> = {
  BYPS: '#64748b',
  AMP: '#f97316',
  MFX: '#f59e0b',
};

export const SignalChain: React.FC<SignalChainProps> = React.memo(({
  patch,
  selectedTab,
  onSelectTab,
  onSetStructure,
  onToggleSource,
  onChangeSourceRoute,
  onToggleEffect,
}) => {
  const pcm1Tone = GR55_DATA.pcmTones[patch.pcm1.toneIndex]?.name ?? '001 St.Piano 1';
  const pcm2Tone = GR55_DATA.pcmTones[patch.pcm2.toneIndex]?.name ?? '001 St.Piano 1';
  const modList = getModelingTypesForCategory(patch.modeling.category);
  const modName = modList[patch.modeling.type] ?? modList[0] ?? 'Modeling';

  const getFxSublabel = (fx: keyof typeof FX_META): string => {
    switch (fx) {
      case 'amp':
        return GR55_DATA.ampModels[patch.amp.type] ?? 'Boss Clean';
      case 'mod':
        return GR55_DATA.modTypes[patch.mod.type] ?? 'OD/DS';
      case 'mfx':
        return GR55_DATA.mfxTypes[patch.mfx.type] ?? 'EQ';
      case 'delay':
        return GR55_DATA.delayTypes[patch.delay.type] ?? 'Single';
      case 'reverb':
        return GR55_DATA.reverbTypes[patch.reverb.type] ?? 'Room';
      case 'chorus':
        return GR55_DATA.chorusTypes[patch.chorus.type] ?? 'Stereo';
      case 'eq':
        return 'Master EQ';
    }
  };

  const getFxLevel = (fx: keyof typeof FX_META): number => {
    if (fx === 'eq') return Math.min(100, Math.max(0, 50 + patch.eq.level * 2));
    if (fx === 'delay') return Math.min(100, Math.round((patch.delay.level / 120) * 100));
    return patch[fx].level;
  };

  const renderFxCard = (fx: keyof typeof FX_META, extraBadge?: string, heightClass = 'h-[66px]') => {
    const meta = FX_META[fx];
    const enabled = patch[fx].enabled;
    const selected = selectedTab === fx;
    const lvl = getFxLevel(fx);

    return (
      <div
        onClick={() => onSelectTab(fx)}
        className={`rounded-xl border transition cursor-pointer flex flex-col justify-between px-2.5 py-1.5 min-w-[96px] ${heightClass} ${
          selected ? 'bg-[#1f2738]' : 'bg-[#171c26] hover:bg-[#1c222f]'
        }`}
        style={{
          borderColor: selected ? meta.color : enabled ? `${meta.color}66` : '#283040',
          boxShadow: selected ? `0 0 18px ${meta.glow}` : 'none',
        }}
      >
        <div className={`flex flex-col justify-between flex-1 min-h-0 ${enabled ? '' : 'opacity-45'}`}>
          <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <meta.Icon className="w-3.5 h-3.5 shrink-0" style={{ color: enabled ? meta.color : '#64748b' }} />
            <span
              className="text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: enabled ? meta.color : '#64748b' }}
            >
              {meta.label}
            </span>
            {extraBadge && (
              <span className="text-[8px] font-mono-num px-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {extraBadge}
              </span>
            )}
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleEffect(fx);
            }}
            className="p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
            title={`Turn ${meta.label} ${enabled ? 'OFF' : 'ON'}`}
          >
            <Power className="w-3 h-3" style={{ color: enabled ? meta.color : '#475569' }} />
          </button>
        </div>

        <div className="text-[10px] text-slate-300 truncate font-medium leading-tight">
          {getFxSublabel(fx)}
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`text-[8px] font-bold px-1 py-0.5 rounded leading-none ${
              enabled ? 'bg-white/10 text-slate-100' : 'bg-[#0d1016] text-slate-500'
            }`}
          >
            {enabled ? 'ON' : 'OFF'}
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-[#0d1016] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${enabled ? lvl : 0}%`, backgroundColor: meta.color }}
            />
          </div>
        </div>
        </div>
      </div>
    );
  };

  const sources: Array<{
    key: 'pcm1' | 'pcm2' | 'modeling' | 'normalPu';
    tab: EditorTabId;
    label: string;
    sub: string;
    enabled: boolean;
    route: LineRoute;
    color: string;
    y: number;
    Icon: React.FC<{ className?: string }>;
  }> = [
    {
      key: 'pcm1',
      tab: 'pcm1',
      label: 'PCM 1',
      sub: pcm1Tone,
      enabled: patch.pcm1.enabled,
      route: patch.pcm1.route,
      color: '#06b6d4',
      y: 24,
      Icon: Music,
    },
    {
      key: 'pcm2',
      tab: 'pcm2',
      label: 'PCM 2',
      sub: pcm2Tone,
      enabled: patch.pcm2.enabled,
      route: patch.pcm2.route,
      color: '#8b5cf6',
      y: 80,
      Icon: Music,
    },
    {
      key: 'modeling',
      tab: 'modeling',
      label: 'MODELING',
      sub: modName,
      enabled: patch.modeling.enabled,
      route: patch.modeling.route,
      color: '#f97316',
      y: 136,
      Icon: Guitar,
    },
    {
      key: 'normalPu',
      tab: 'normalPu',
      label: 'NORMAL PU',
      sub: 'Magnetic Pickups',
      enabled: patch.normalPuEnabled,
      route: patch.normalPuRoute,
      color: '#eab308',
      y: 192,
      Icon: Radio,
    },
  ];

  // Exact destination Y coordinates matching Column 3 (h=216px, p=8px, justify-between: 66/66/24)
  const destY = (route: LineRoute): number => {
    if (route === 'MFX') return 41;
    if (route === 'AMP') return 129;
    return 196;
  };

  return (
    <section className="bg-[#141821] border border-[#283040] rounded-xl p-3 shrink-0">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-slate-200">
            Signal Routing & Structure
          </span>
          <span className="text-[10px] text-slate-400 hidden md:inline">
            {patch.structure === 1
              ? '• Structure 1 (Parallel): MFX  ∥  AMP → MOD  →  DLY/REV/CHO  →  EQ'
              : '• Structure 2 (Series): AMP → MOD → MFX  →  DLY/REV/CHO  →  EQ'}
          </span>
        </div>

        <div className="flex items-center bg-[#0d1016] border border-[#283040] rounded-md p-0.5">
          {([1, 2] as const).map((s) => (
            <button
              key={s}
              onClick={() => onSetStructure(s)}
              className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                patch.structure === s
                  ? 'bg-orange-500/25 text-orange-300 border border-orange-500/50 shadow-[0_0_10px_rgba(249,115,22,0.2)]'
                  : 'text-slate-500 hover:text-slate-300 border border-transparent'
              }`}
            >
              Structure {s}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Routing Canvas */}
      <div className="flex items-center overflow-x-auto pb-1">
        {/* Column 1: 4 Sound Sources with 3-way Line Select (BYPS | AMP | MFX) */}
        <div className="flex flex-col justify-between h-[216px] shrink-0 w-[262px]">
          {sources.map((src) => {
            const active = selectedTab === src.tab;
            return (
              <div
                key={src.key}
                onClick={() => onSelectTab(src.tab)}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border transition cursor-pointer h-[48px] ${
                  active
                    ? 'bg-[#1f2738] border-slate-400'
                    : 'bg-[#181d28] border-[#283040] hover:border-slate-600'
                }`}
              >
                <div className={`flex items-center gap-2 flex-1 min-w-0 ${src.enabled ? '' : 'opacity-45'}`}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSource(src.key);
                  }}
                  title={`Turn ${src.label} ${src.enabled ? 'OFF' : 'ON'}`}
                  className="p-1 rounded hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <Power
                    className="w-3.5 h-3.5"
                    style={{ color: src.enabled ? src.color : '#475569' }}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold tracking-wider text-slate-200 leading-tight">
                    {src.label}
                  </div>
                  <div className="text-[9px] text-slate-400 truncate leading-tight">
                    {src.sub}
                  </div>
                </div>
                </div>

                <div
                  className="flex items-center bg-[#0d1016] border border-[#262f40] rounded p-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {(['BYPS', 'AMP', 'MFX'] as LineRoute[]).map((rt) => {
                    const isRt = src.route === rt;
                    return (
                      <button
                        key={rt}
                        onClick={() => onChangeSourceRoute(src.key, rt)}
                        className={`px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wider transition cursor-pointer ${
                          isRt ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                        }`}
                        style={isRt ? { backgroundColor: `${ROUTE_COLORS[rt]}dd` } : undefined}
                        title={`Route ${src.label} to ${rt}`}
                      >
                        {rt}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Column 2: LIVE Dynamic SVG Routing Cables (labels rendered on top in pills) */}
        <svg width="92" height="216" className="shrink-0 overflow-visible" aria-hidden="true">
          {/* Dynamic Bezier cables per source */}
          {sources.map((src) => {
            const y1 = src.y;
            const y2 = destY(src.route);
            const active = src.enabled;
            const stroke = active ? src.color : '#2e384b';
            return (
              <g key={src.key}>
                <path
                  d={`M 0 ${y1} C 38 ${y1}, 46 ${y2}, 88 ${y2}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={active ? 2.4 : 1.2}
                  strokeOpacity={active ? 0.92 : 0.45}
                  style={active ? { filter: `drop-shadow(0 0 4px ${src.color}88)` } : undefined}
                />
                <circle cx="2" cy={y1} r="2.6" fill={stroke} />
              </g>
            );
          })}

          {/* Destination bus anchor dots & clean labels above connection point */}
          {(['MFX', 'AMP', 'BYPS'] as LineRoute[]).map((rt) => {
            const y = destY(rt);
            const hasActive = sources.some((s) => s.enabled && s.route === rt);
            return (
              <g key={rt}>
                <circle
                  cx="88"
                  cy={y}
                  r={hasActive ? 4 : 3}
                  fill={hasActive ? ROUTE_COLORS[rt] : '#283040'}
                />
                <text
                  x="84"
                  y={y - 7}
                  textAnchor="end"
                  fontSize="8.5"
                  fontFamily="monospace"
                  fontWeight="700"
                  fill={hasActive ? ROUTE_COLORS[rt] : '#64748b'}
                >
                  {rt}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Column 3: Processing Engine (fixed X thirds: 1/3 AMP, 2/3 MOD, 3/3 MFX & fixed Y) */}
        <div className="flex-1 min-w-[380px] flex flex-col justify-between h-[216px] bg-[#0f131b] border border-[#222938] rounded-xl py-2 pl-0 pr-7 relative">
          {/* Output merge bus INSIDE the processing box -> exits at right edge (y=108) */}
          <svg
            viewBox="0 0 28 216"
            className="absolute right-0 top-0 w-7 h-full pointer-events-none"
            aria-hidden="true"
          >
            {patch.structure === 1 && (
              <path
                d="M 0 41 C 14 41, 14 108, 28 108"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.8"
                strokeOpacity="0.7"
              />
            )}
            <path
              d="M 0 129 C 14 129, 14 108, 28 108"
              fill="none"
              stroke="#06b6d4"
              strokeWidth="1.8"
              strokeOpacity="0.65"
            />
            <path
              d="M 0 196 C 14 196, 14 108, 28 108"
              fill="none"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeOpacity="0.6"
            />
          </svg>
          {patch.structure === 1 ? (
            <>
              {/* Upper Parallel Lane (fixed h-[66px]): MFX centered in 3/3 */}
              <div className="relative grid grid-cols-3 items-center h-[66px]">
                <div className="col-span-3 absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-amber-500/70">
                  <span className="absolute -top-3.5 left-[33%] -translate-x-1/2 text-[8px] font-mono-num text-amber-400/85 whitespace-nowrap">
                    MFX →
                  </span>
                </div>
                <div />
                <div />
                <div className="relative z-10 flex justify-center">
                  <div className="w-[116px] shrink-0">{renderFxCard('mfx')}</div>
                </div>
              </div>

              {/* Middle Parallel Lane (fixed h-[66px]): AMP in 1/3, MOD in 2/3 */}
              <div className="relative grid grid-cols-3 items-center h-[66px]">
                <div className="absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-[2px] bg-orange-500/75" />
                <div className="absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-cyan-500/55" />
                <div className="relative z-10 flex justify-center">
                  <div className="w-[116px] shrink-0">{renderFxCard('amp')}</div>
                </div>
                <div className="relative z-10 flex justify-center">
                  <div className="w-[116px] shrink-0">
                    {renderFxCard('mod', patch.mod.ns.enabled ? 'NS' : undefined)}
                  </div>
                </div>
                <div />
              </div>

              {/* Bottom Bypass Lane (fixed h-[24px]) */}
              <div className="relative flex items-center h-[24px]">
                <div className="flex-1 h-[2px] bg-slate-500/60 relative">
                  <span className="absolute -top-0.5 left-3 -translate-y-full text-[8px] font-mono-num uppercase text-slate-400">
                    BYPS Dry Path → Sends / EQ
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Upper Lane (fixed h-[66px]): MFX direct input runs across 1/3 + 2/3 and drops at left of 3/3 */}
              <div className="relative h-[66px]">
                <div className="absolute left-0 right-[33.333%] top-1/2 -translate-y-1/2 h-[2px] bg-amber-500/80">
                  <span className="absolute -top-0.5 left-3 -translate-y-full text-[8px] font-mono-num text-amber-400">
                    MFX Direct Input →
                  </span>
                </div>
                <div className="absolute left-[66.666%] -translate-x-1/2 top-1/2 w-[2px] h-[88px] bg-amber-500/85" />
              </div>

              {/* Middle Series Lane (fixed h-[66px] — exact same X thirds & Y as Structure 1!) */}
              <div className="relative grid grid-cols-3 items-center h-[66px]">
                <div className="absolute left-0 right-[33.333%] top-1/2 -translate-y-1/2 h-[2px] bg-orange-500/80" />
                <div className="absolute left-[66.666%] right-0 top-1/2 -translate-y-1/2 h-[2px] bg-amber-500/80" />
                <span
                  className="absolute left-[66.666%] -translate-x-1/2 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_6px_#f59e0b] z-20"
                  title="MFX direct input joins here (between MOD and MFX)"
                />
                <div className="relative z-10 flex justify-center">
                  <div className="w-[116px] shrink-0">{renderFxCard('amp')}</div>
                </div>
                <div className="relative z-10 flex justify-center">
                  <div className="w-[116px] shrink-0">
                    {renderFxCard('mod', patch.mod.ns.enabled ? 'NS' : undefined)}
                  </div>
                </div>
                <div className="relative z-10 flex justify-center">
                  <div className="w-[116px] shrink-0">{renderFxCard('mfx')}</div>
                </div>
              </div>

              {/* Bottom Bypass Lane (fixed h-[24px]) */}
              <div className="relative flex items-center h-[24px]">
                <div className="flex-1 h-[2px] bg-slate-500/60 relative">
                  <span className="absolute -top-0.5 left-3 -translate-y-full text-[8px] font-mono-num uppercase text-slate-400">
                    BYPS Dry Path → Sends / EQ
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Connector from single exit dot (outside right border) to parallel sends (DLY / REV / CHO) */}
        <svg width="28" height="216" className="shrink-0 overflow-visible" aria-hidden="true">
          <path d="M 4 108 C 12 108, 12 34, 28 34" fill="none" stroke="#10b981" strokeWidth="1.5" strokeOpacity="0.6" />
          <path d="M 4 108 L 28 108" fill="none" stroke="#8b5cf6" strokeWidth="1.5" strokeOpacity="0.6" />
          <path d="M 4 108 C 12 108, 12 182, 28 182" fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeOpacity="0.6" />
          <circle cx="3" cy="108" r="3.5" fill="#94a3b8" />
        </svg>

        {/* Column 4: Parallel Ambience Sends (DLY | REV | CHO) */}
        <div className="flex flex-col justify-between gap-2 shrink-0 w-[116px] h-[216px]">
          {renderFxCard('delay', undefined, 'h-[66px]')}
          {renderFxCard('reverb', undefined, 'h-[66px]')}
          {renderFxCard('chorus', undefined, 'h-[66px]')}
        </div>

        {/* Connector to Master EQ */}
        <svg width="24" height="216" className="shrink-0" aria-hidden="true">
          <path d="M 0 34 C 14 34, 14 108, 24 108" fill="none" stroke="#10b981" strokeWidth="1.5" strokeOpacity="0.6" />
          <path d="M 0 108 L 24 108" fill="none" stroke="#8b5cf6" strokeWidth="1.5" strokeOpacity="0.6" />
          <path d="M 0 182 C 14 182, 14 108, 24 108" fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeOpacity="0.6" />
        </svg>

        {/* Column 5: Final Master EQ */}
        <div className="shrink-0 w-[116px] flex items-center">{renderFxCard('eq', undefined, 'h-[84px]')}</div>
      </div>
    </section>
  );
});
