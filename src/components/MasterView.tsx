import React from 'react';
import { EMPTY_SYX, GR55_DATA, GR55Patch, readSyxByte } from '../core/patchModel';
import { SystemOverrideInfo } from '../core/systemModel';
import { encodeNibblePair } from '../core/sysex';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

interface MasterViewProps {
  patch: GR55Patch;
  onUpdatePatch: (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: [number, number, number[]]) => void;
  systemOverrides?: SystemOverrideInfo;
}

const VLINK_CTRL_OPTS = ['OFF', 'Color Cb', 'Color Cr', 'Bright', 'Play Speed'] as const;

export const MasterView: React.FC<MasterViewProps> = ({ patch, onUpdatePatch, systemOverrides }) => {
  const buf = patch.rawSyx ?? EMPTY_SYX;
  const readB = (off: number, fb = 0) => readSyxByte(buf, 0x02, off, fb);
  const sendB = (off: number, val: number) => onUpdatePatch((p) => p, [0x02, off, [val]]);

  return (
    <div className="flex-1 overflow-y-auto space-y-4 pr-1">
      {/* Main Master Controls */}
      <div className="flex flex-wrap items-stretch gap-3">
        <div className="w-fit bg-[#141821] border border-[#283040] rounded-xl p-4 flex items-center justify-start gap-6">
          <RotaryKnob
            label="Patch Level"
            value={patch.patchLevel}
            min={0}
            max={200}
            defaultValue={100}
            color="#f97316"
            size={54}
            onChange={(v) => {
              const [msb, lsb] = encodeNibblePair(v);
              onUpdatePatch((p) => ({ ...p, patchLevel: v }), [0x02, 0x30, [msb, lsb]]);
            }}
          />
          <RotaryKnob
            label="Patch Tempo"
            value={patch.patchTempo}
            min={20}
            max={250}
            defaultValue={120}
            displayValue={`${patch.patchTempo}`}
            color="#06b6d4"
            size={54}
            onChange={(v) => {
              const [msb, lsb] = encodeNibblePair(v);
              onUpdatePatch((p) => ({ ...p, patchTempo: v }), [0x02, 0x3c, [msb, lsb]]);
            }}
          />
        </div>

        <div className="w-fit bg-[#141821] border border-[#283040] rounded-xl p-4 flex flex-wrap gap-4 items-center">
          <div className="min-w-[160px]">
            <div className="flex items-center gap-2 mb-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Guitar Out Jack (02 00 25)
              </label>
              {systemOverrides?.guitarOutOverride && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-500/15 border border-amber-500/40 text-amber-300">
                  SYSTEM: {systemOverrides.guitarOutOverride}
                </span>
              )}
            </div>
            <StudioSelect
              value={patch.guitarOut}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdatePatch((p) => ({ ...p, guitarOut: v }), [0x02, 0x25, [v]]);
              }}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
            >
              {['OFF', 'Normal PU', 'Modeling', 'Both'].map((opt, i) => (
                <option key={opt} value={i}>
                  {opt}
                </option>
              ))}
            </StudioSelect>
          </div>
          <div className="min-w-[160px]">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
              GK Set Select (02 00 24)
            </label>
            <StudioSelect
              value={patch.gkSet}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdatePatch((p) => ({ ...p, gkSet: v }), [0x02, 0x24, [v]]);
              }}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
            >
              <option value={0}>SYSTEM</option>
              {Array.from({ length: 10 }, (_, i) => {
                const name = systemOverrides?.gkSetNames[i];
                return (
                  <option key={i + 1} value={i + 1}>
                    GK Set {i + 1}{name ? ` — ${name}` : ''}
                  </option>
                );
              })}
            </StudioSelect>
          </div>
        </div>
      </div>

      {/* Alternate Tuning */}
      <div className="w-fit max-w-full bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() =>
                onUpdatePatch(
                  (p) => ({
                    ...p,
                    altTuning: { ...p.altTuning, enabled: !p.altTuning.enabled },
                  }),
                  [0x02, 0x34, [patch.altTuning.enabled ? 0 : 1]]
                )
              }
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                patch.altTuning.enabled
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#0d1016] border-[#2d374a] text-slate-500'
              }`}
            >
              Alt-Tuning: {patch.altTuning.enabled ? 'ON' : 'OFF'}
            </button>

            <StudioSelect
              value={patch.altTuning.type}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdatePatch(
                  (p) => ({ ...p, altTuning: { ...p.altTuning, type: v } }),
                  [0x02, 0x35, [v]]
                );
              }}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white min-w-[200px]"
            >
              {(GR55_DATA.altTuningTypes.length > 0
                ? GR55_DATA.altTuningTypes
                : ['Open-D', 'Open-E', 'Open-G', 'Open-A', 'Drop-D', 'D-Modal', '-1 Step', '-2 Step', 'Baritone', 'Nashville', '-1 Oct', '+1 Oct', 'User']
              ).map((name, i) => (
                <option key={i} value={i}>
                  {name}
                </option>
              ))}
            </StudioSelect>
          </div>
          <span className="text-[11px] text-slate-500">
            Applies to COSM Modeling & PCM Synths (not Normal PU).
          </span>
        </div>

        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3">
            User Tuning Shift per String (semitones)
          </div>
          <div className="flex flex-wrap items-center justify-start gap-5 bg-[#0f131b] border border-[#222938] rounded-xl p-4">
            {['1 (E)', '2 (B)', '3 (G)', '4 (D)', '5 (A)', '6 (E)'].map((label, idx) => (
              <RotaryKnob
                key={label}
                label={`Str ${label}`}
                value={patch.altTuning.userShift[idx] ?? 0}
                min={-24}
                max={24}
                defaultValue={0}
                displayValue={
                  (patch.altTuning.userShift[idx] ?? 0) > 0
                    ? `+${patch.altTuning.userShift[idx]}`
                    : `${patch.altTuning.userShift[idx] ?? 0}`
                }
                color="#06b6d4"
                size={54}
                onChange={(v) =>
                  onUpdatePatch(
                    (p) => {
                      const next = [...p.altTuning.userShift];
                      next[idx] = v;
                      return { ...p, altTuning: { ...p.altTuning, userShift: next } };
                    },
                    [0x02, 0x36 + idx, [0x40 + v]]
                  )
                }
              />
            ))}
          </div>
        </div>
      </div>

      {/* V-LINK (02 00 26..2B) */}
      <div className="w-fit max-w-full bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
          V-LINK (02 00 26–2B)
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Palette
            </label>
            <StudioSelect
              value={readB(0x26, 0)}
              onValueChange={(v) => sendB(0x26, Number(v))}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2 py-1.5 text-xs text-white"
            >
              <option value={0}>LAST</option>
              {Array.from({ length: 32 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </StudioSelect>
          </div>
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Clip
            </label>
            <StudioSelect
              value={readB(0x27, 0)}
              onValueChange={(v) => sendB(0x27, Number(v))}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2 py-1.5 text-xs text-white"
            >
              <option value={0}>OFF</option>
              {Array.from({ length: 16 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </StudioSelect>
          </div>
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Note Clip Chg
            </label>
            <StudioSelect
              value={readB(0x28, 0)}
              onValueChange={(v) => sendB(0x28, Number(v))}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2 py-1.5 text-xs text-white"
            >
              {['OFF', '1', '2', '3', '4'].map((opt, i) => (
                <option key={opt} value={i}>
                  {opt}
                </option>
              ))}
            </StudioSelect>
          </div>
          {[
            { label: 'EXP', off: 0x29 },
            { label: 'EXP ON', off: 0x2a },
            { label: 'GK VOL', off: 0x2b },
          ].map((c) => (
            <div key={c.off}>
              <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                {c.label}
              </label>
              <StudioSelect
                value={readB(c.off, 0)}
                onValueChange={(v) => sendB(c.off, Number(v))}
                className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2 py-1.5 text-xs text-white"
              >
                {VLINK_CTRL_OPTS.map((opt, i) => (
                  <option key={opt} value={i}>
                    {opt}
                  </option>
                ))}
              </StudioSelect>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
