import React from 'react';
import { GR55_DATA, GR55Patch, MidiFrame } from '../core/patchModel';
import { ParametricEqGraph } from './ParametricEqGraph';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

const AMP_MODELS_WITH_BRIGHT = new Set([0, 1, 2, 4, 5, 6, 8, 9, 11, 18, 19, 20]);

const AMP_KNOBS = [
  { key: 'gain', label: 'Gain', addr: 0x02, color: '#f97316', max: 120 },
  { key: 'bass', label: 'Bass', addr: 0x07, color: '#f59e0b', max: 100 },
  { key: 'middle', label: 'Middle', addr: 0x08, color: '#f59e0b', max: 100 },
  { key: 'treble', label: 'Treble', addr: 0x09, color: '#f59e0b', max: 100 },
  { key: 'presence', label: 'Presence', addr: 0x0a, color: '#eab308', max: 100 },
  { key: 'level', label: 'Level', addr: 0x03, color: '#f97316', max: 100 },
  { key: 'soloLevel', label: 'Solo Lvl', addr: 0x06, color: '#f59e0b', max: 100 },
] as const;

interface AmpEditorPanelProps {
  patch: GR55Patch;
  onUpdatePatch: (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: MidiFrame) => void;
  renderToggle: (label: string, value: boolean, onToggle: () => void, color: string) => React.ReactNode;
}

export const AmpEditorPanel: React.FC<AmpEditorPanelProps> = ({
  patch,
  onUpdatePatch,
  renderToggle,
}) => {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <div className="xl:col-span-7 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col flex-1 min-w-[200px] max-w-[250px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Amp Model (42)
            </span>
            <StudioSelect
              value={patch.amp.type}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdatePatch((prev) => ({ ...prev, amp: { ...prev.amp, type: v } }), [0x07, 0x01, [v]]);
              }}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white uppercase focus:outline-none focus:border-orange-500"
            >
              {GR55_DATA.ampModels.map((m, idx) => (
                <option key={idx} value={idx}>
                  {m}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Gain Sw
            </span>
            <div className="flex bg-[#0d1016] border border-[#2d374a] rounded-lg p-0.5">
              {(['LOW', 'MID', 'HIGH'] as const).map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() =>
                    onUpdatePatch(
                      (p) => ({ ...p, amp: { ...p.amp, gainSw: idx as 0 | 1 | 2 } }),
                      [0x07, 0x04, [idx]]
                    )
                  }
                  className={`px-2 py-1 rounded text-[9px] font-bold cursor-pointer ${
                    patch.amp.gainSw === idx
                      ? 'bg-orange-500/25 text-orange-300'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 ml-auto">
            {AMP_MODELS_WITH_BRIGHT.has(patch.amp.type) &&
              renderToggle(
                'Bright',
                patch.amp.bright,
                () =>
                  onUpdatePatch(
                    (prev) => ({ ...prev, amp: { ...prev.amp, bright: !prev.amp.bright } }),
                    [0x07, 0x0b, [patch.amp.bright ? 0 : 1]]
                  ),
                '#f97316'
              )}
            {renderToggle(
              'Solo',
              patch.amp.solo,
              () =>
                onUpdatePatch(
                  (prev) => ({ ...prev, amp: { ...prev.amp, solo: !prev.amp.solo } }),
                  [0x07, 0x05, [patch.amp.solo ? 0 : 1]]
                ),
              '#f59e0b'
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-3.5">
            {AMP_KNOBS.map((k) => (
              <RotaryKnob
                key={k.key}
                label={k.label}
                max={k.max}
                value={patch.amp[k.key]}
                color={k.color}
                size={54}
                onChange={(v) =>
                  onUpdatePatch((prev) => ({ ...prev, amp: { ...prev.amp, [k.key]: v } }), [0x07, k.addr, [v]])
                }
              />
            ))}
          </div>

          <div className="w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block mb-0.5">
                  Speaker Type
                </label>
                <StudioSelect
                  value={patch.amp.cabinet}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdatePatch((prev) => ({ ...prev, amp: { ...prev.amp, cabinet: v } }), [0x07, 0x0c, [v]]);
                  }}
                  className="bg-[#0d1016] border border-[#2d374a] rounded px-2.5 py-1.5 text-[11px] text-slate-200 min-w-[130px]"
                >
                  {GR55_DATA.cabinetTypes.map((c, i) => (
                    <option key={i} value={i}>
                      {c}
                    </option>
                  ))}
                </StudioSelect>
              </div>
              <div>
                <label className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block mb-0.5">
                  Mic Dis.
                </label>
                <StudioSelect
                  value={patch.amp.micDistance}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdatePatch((prev) => ({ ...prev, amp: { ...prev.amp, micDistance: v } }), [0x07, 0x0e, [v]]);
                  }}
                  className="bg-[#0d1016] border border-[#2d374a] rounded px-2.5 py-1.5 text-[11px] text-slate-200"
                >
                  <option value={0}>Off Mic</option>
                  <option value={1}>On Mic</option>
                </StudioSelect>
              </div>
              <div>
                <label className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block mb-0.5">
                  Mic Type
                </label>
                <StudioSelect
                  value={patch.amp.micType}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdatePatch((prev) => ({ ...prev, amp: { ...prev.amp, micType: v } }), [0x07, 0x0d, [v]]);
                  }}
                  className="bg-[#0d1016] border border-[#2d374a] rounded px-2.5 py-1.5 text-[11px] text-slate-200 min-w-[130px]"
                >
                  {GR55_DATA.micTypes.map((m, i) => (
                    <option key={i} value={i}>
                      {m}
                    </option>
                  ))}
                </StudioSelect>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <RotaryKnob
                label="Mic Pos"
                value={patch.amp.micPosition}
                min={0}
                max={10}
                defaultValue={5}
                displayValue={patch.amp.micPosition === 0 ? 'CTR' : `${patch.amp.micPosition}cm`}
                color="#06b6d4"
                size={54}
                onChange={(v) =>
                  onUpdatePatch((prev) => ({ ...prev, amp: { ...prev.amp, micPosition: v } }), [0x07, 0x0f, [v]])
                }
              />
              <RotaryKnob
                label="Mic Lvl"
                value={patch.amp.micLevel}
                max={100}
                defaultValue={100}
                color="#06b6d4"
                size={54}
                onChange={(v) =>
                  onUpdatePatch((prev) => ({ ...prev, amp: { ...prev.amp, micLevel: v } }), [0x07, 0x10, [v]])
                }
              />
            </div>
          </div>
        </div>
      </div>

      <div className="xl:col-span-5 h-[220px]">
        <ParametricEqGraph
          config={{
            maxDb: 12,
            lowShelfHz: 120,
            lowGainDb: ((patch.amp.bass - 50) / 50) * 10,
            mid1: {
              freqHz: 630,
              gainDb: ((patch.amp.middle - 50) / 50) * 10,
              q: 0.9,
            },
            mid2: {
              freqHz: 6000,
              gainDb: ((patch.amp.presence - 50) / 50) * 8 + (patch.amp.bright ? 2.5 : 0),
              q: 1.0,
            },
            highShelfHz: 2500,
            highGainDb: ((patch.amp.treble - 50) / 50) * 10,
          }}
          accent="#22d3ee"
        />
      </div>
    </div>
  );
};
