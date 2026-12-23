import React from 'react';
import { GR55_DATA, GR55Patch, PcmChannelState } from '../core/patchModel';
import { RotaryKnob } from './RotaryKnob';

interface QuickToneStripProps {
  patch: GR55Patch;
  onUpdatePcm: (channel: 'pcm1' | 'pcm2', next: Partial<PcmChannelState>) => void;
  onOpenPcmTab: (channel: 'pcm1' | 'pcm2') => void;
}

const AdsrMini: React.FC<{ attack: number; decay: number; release: number; color: string }> = ({
  attack,
  decay,
  release,
  color,
}) => {
  const x1 = 4 + (attack / 100) * 26;
  const x2 = x1 + 6 + (decay / 100) * 22;
  const x3 = 74;
  const x4 = Math.min(96, x3 + 6 + (release / 100) * 18);
  const path = `M 2 34 L ${x1} 6 L ${x2} 18 L ${x3} 18 L ${x4} 34`;

  return (
    <svg width="98" height="38" className="bg-[#0d1016] rounded-md border border-[#242c3b] shrink-0">
      <line x1="0" y1="20" x2="98" y2="20" stroke="#1e2636" strokeDasharray="2 2" />
      <path d={path} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx={x1} cy={6} r="2.2" fill={color} />
      <circle cx={x2} cy={18} r="2.2" fill={color} />
    </svg>
  );
};

export const QuickToneStrip: React.FC<QuickToneStripProps> = ({
  patch,
  onUpdatePcm,
  onOpenPcmTab,
}) => {
  const items: Array<{ key: 'pcm1' | 'pcm2'; label: string; color: string }> = [
    { key: 'pcm1', label: 'PCM 1', color: '#06b6d4' },
    { key: 'pcm2', label: 'PCM 2', color: '#8b5cf6' },
  ];

  return (
    <div className="border-t border-[#283040] bg-[#11151d] px-4 py-2.5 shrink-0">
      <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500 mb-2">
        PCM 1 & PCM 2 Quick Tone Strip
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {items.map(({ key, label, color }) => {
          const ch = patch[key];
          const tone = GR55_DATA.pcmTones[ch.toneIndex]?.name ?? '001 St.Piano 1';
          return (
            <div
              key={key}
              className="flex items-center gap-3 bg-[#171c26] border border-[#252d3c] rounded-lg px-3 py-1.5"
            >
              <button
                onClick={() => onOpenPcmTab(key)}
                className="min-w-0 flex-1 text-left cursor-pointer group"
                title={`Open ${label} editor`}
              >
                <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color }}>
                  {label}:
                </div>
                <div className="text-xs font-semibold text-slate-100 truncate group-hover:text-white">
                  {tone}
                </div>
              </button>

              <div className="flex flex-col w-24 shrink-0">
                <div className="flex justify-between text-[9px] text-slate-500 uppercase">
                  <span>Volume</span>
                  <span className="font-mono-num text-slate-300">{ch.level}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ch.level}
                  onChange={(e) => onUpdatePcm(key, { level: Number(e.target.value) })}
                  className="studio-slider mt-1"
                />
              </div>

              <RotaryKnob
                label="Pan"
                value={ch.pan}
                size={38}
                color={color}
                displayValue={ch.pan === 50 ? 'C' : ch.pan < 50 ? `L${50 - ch.pan}` : `R${ch.pan - 50}`}
                onChange={(v) => onUpdatePcm(key, { pan: v })}
              />

              <RotaryKnob
                label="Filter"
                value={ch.cutoff}
                size={38}
                color="#f59e0b"
                onChange={(v) => onUpdatePcm(key, { cutoff: v })}
              />

              <AdsrMini attack={ch.attack} decay={ch.decay} release={ch.release} color={color} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
