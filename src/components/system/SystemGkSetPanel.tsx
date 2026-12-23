import React, { useEffect, useState } from 'react';
import {
  formatScaleLabel,
  GK_PU_TYPES,
  GK_SCALE_PRESETS,
  GkSetData,
} from '../../core/systemModel';
import { encodeNibblePair } from '../../core/sysex';
import { RotaryKnob } from '../RotaryKnob';
import { StudioSelect } from '../StudioSelect';

interface SystemGkSetPanelProps {
  gkSets: GkSetData[];
  activeGkSetIndex: number;
  selectedSlot: number;
  onSelectSlot: (idx: number) => void;
  onSetActiveSystemGkSet: (idx: number) => void;
  onWriteSlot: (slotIdx: number, offset: number, data: number[]) => void;
}

const STRING_LABELS = ['1st (E)', '2nd (B)', '3rd (G)', '4th (D)', '5th (A)', '6th (E)'] as const;

export const SystemGkSetPanel: React.FC<SystemGkSetPanelProps> = ({
  gkSets,
  activeGkSetIndex,
  selectedSlot,
  onSelectSlot,
  onSetActiveSystemGkSet,
  onWriteSlot,
}) => {
  const current = gkSets[selectedSlot] ?? gkSets[0];
  const isPiezo = current.puType >= 2;
  const isActive = activeGkSetIndex === selectedSlot;

  const [nameDraft, setNameDraft] = useState(current.name);
  useEffect(() => {
    setNameDraft(current.name);
  }, [selectedSlot, current.name]);

  const commitName = (nextName: string) => {
    const padded = nextName.slice(0, 8).padEnd(8, ' ');
    const bytes = Array.from(padded, (ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code <= 0x7d ? code : 0x20;
    });
    onWriteSlot(selectedSlot, 0x00, bytes);
  };

  return (
    <div className="space-y-4">
      {/* Bank selector & Name */}
      <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 flex flex-wrap items-end gap-4">
        <div className="min-w-[220px]">
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            Editing GK Set Bank
          </label>
          <StudioSelect
            value={selectedSlot}
            onChange={(e) => onSelectSlot(Number(e.target.value))}
            className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
          >
            {gkSets.map((s) => (
              <option key={s.index} value={s.index}>
                GK Set {s.index + 1} — {s.name || 'Untitled'}
                {s.index === activeGkSetIndex ? ' (Active)' : ''}
              </option>
            ))}
          </StudioSelect>
        </div>

        <div className="w-[160px]">
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            Name (8 chars)
          </label>
          <input
            type="text"
            maxLength={8}
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => commitName(nameDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitName(nameDraft);
                e.currentTarget.blur();
              }
            }}
            className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-mono-num text-white focus:outline-none focus:border-cyan-500/60"
          />
        </div>

        <button
          type="button"
          onClick={() => onSetActiveSystemGkSet(selectedSlot)}
          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition ${
            isActive
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
              : 'bg-[#0d1016] border-[#2d374a] text-slate-300 hover:border-cyan-500/40'
          }`}
        >
          {isActive ? 'System Active' : 'Set as System Active'}
        </button>
      </div>

      {/* Pickup & Scale */}
      <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-4">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Pickup &amp; Scale
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-[140px]">
            <label className="text-[10px] text-slate-400 block mb-1">PU Type</label>
            <StudioSelect
              value={current.puType}
              onChange={(e) => onWriteSlot(selectedSlot, 0x08, [Number(e.target.value)])}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              {GK_PU_TYPES.map((t, i) => (
                <option key={t} value={i}>
                  {t}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div className="min-w-[180px]">
            <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
              <span>Scale</span>
              <span className="font-mono-num text-cyan-300">{formatScaleLabel(current.scaleRaw)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={0}
                max={160}
                value={Math.min(160, current.scaleRaw)}
                onChange={(e) => onWriteSlot(selectedSlot, 0x09, encodeNibblePair(Number(e.target.value)))}
                className="studio-slider flex-1"
              />
              <button
                type="button"
                onClick={() => onWriteSlot(selectedSlot, 0x09, encodeNibblePair(GK_SCALE_PRESETS.ST))}
                className={`px-2 py-1 rounded text-[9px] font-bold border cursor-pointer ${
                  current.scaleRaw === GK_SCALE_PRESETS.ST
                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                    : 'bg-[#0d1016] border-[#2d374a] text-slate-400'
                }`}
              >
                ST
              </button>
              <button
                type="button"
                onClick={() => onWriteSlot(selectedSlot, 0x09, encodeNibblePair(GK_SCALE_PRESETS.LP))}
                className={`px-2 py-1 rounded text-[9px] font-bold border cursor-pointer ${
                  current.scaleRaw === GK_SCALE_PRESETS.LP
                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                    : 'bg-[#0d1016] border-[#2d374a] text-slate-400'
                }`}
              >
                LP
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onWriteSlot(selectedSlot, 0x0b, [current.puPhase === 0 ? 1 : 0])}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
              current.puPhase === 1
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-[#0d1016] border-[#2d374a] text-slate-300'
            }`}
          >
            Phase: {current.puPhase === 0 ? 'NORM' : 'INV'}
          </button>

          <button
            type="button"
            onClick={() => onWriteSlot(selectedSlot, 0x0c, [current.puDirection === 0 ? 1 : 0])}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
              current.puDirection === 1
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-[#0d1016] border-[#2d374a] text-slate-300'
            }`}
          >
            Dir: {current.puDirection === 0 ? 'NORM' : 'REV'}
          </button>

          <button
            type="button"
            onClick={() => onWriteSlot(selectedSlot, 0x0d, [current.s1s2Position === 0 ? 1 : 0])}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
              current.s1s2Position === 1
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-[#0d1016] border-[#2d374a] text-slate-300'
            }`}
          >
            S1/S2: {current.s1s2Position === 0 ? 'NORM' : 'REV'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-[#222938]">
          <RotaryKnob
            label="Norm Gain"
            value={current.normPuGain + 20}
            min={0}
            max={40}
            defaultValue={20}
            displayValue={`${current.normPuGain > 0 ? '+' : ''}${current.normPuGain}dB`}
            color="#f97316"
            size={54}
            onChange={(v) => onWriteSlot(selectedSlot, 0x0e, [v])}
          />
          <div className={`flex items-center gap-5 ${isPiezo ? '' : 'opacity-40 pointer-events-none'}`}>
            <RotaryKnob
              label="Piezo Low"
              value={current.piezoLow + 10}
              min={0}
              max={20}
              defaultValue={10}
              displayValue={`${current.piezoLow > 0 ? '+' : ''}${current.piezoLow}dB`}
              color="#8b5cf6"
              size={54}
              onChange={(v) => onWriteSlot(selectedSlot, 0x0f, [v])}
            />
            <RotaryKnob
              label="Piezo High"
              value={current.piezoHigh + 10}
              min={0}
              max={20}
              defaultValue={10}
              displayValue={`${current.piezoHigh > 0 ? '+' : ''}${current.piezoHigh}dB`}
              color="#8b5cf6"
              size={54}
              onChange={(v) => onWriteSlot(selectedSlot, 0x10, [v])}
            />
          </div>
        </div>
      </div>

      {/* Per-String Sensitivity & Distance */}
      <div className="bg-[#141821] border border-[#283040] rounded-xl p-4">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-3">
          String Sensitivity (SEN) &amp; Bridge Distance (mm)
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {STRING_LABELS.map((lbl, idx) => {
            const distByte = Math.round((current.distances[idx] - 10) * 2);
            return (
              <div
                key={lbl}
                className="bg-[#0f131b] border border-[#222938] rounded-xl p-3 flex flex-col items-center gap-2"
              >
                <span className="text-[10px] font-bold text-slate-300">{lbl}</span>
                <RotaryKnob
                  label="Sens"
                  value={current.sensitivities[idx]}
                  min={0}
                  max={100}
                  color="#06b6d4"
                  size={54}
                  onChange={(v) => onWriteSlot(selectedSlot, 0x17 + idx, [v])}
                />
                <div className={`w-full ${isPiezo ? 'opacity-35 pointer-events-none' : ''}`}>
                  <div className="flex justify-between text-[9px] text-slate-500">
                    <span>Dist</span>
                    <span className="font-mono-num text-slate-300">
                      {current.distances[idx].toFixed(1)}mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={distByte}
                    onChange={(e) =>
                      onWriteSlot(selectedSlot, 0x11 + idx, [Number(e.target.value)])
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Velocity, Nuance & Down Tune */}
      <div className="w-fit max-w-full bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Velocity, Nuance &amp; Down Tune
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <RotaryKnob
            label="Play Feel"
            value={current.playFeel - 1}
            min={0}
            max={4}
            defaultValue={2}
            displayValue={`${current.playFeel}`}
            color="#06b6d4"
            size={54}
            onChange={(v) => onWriteSlot(selectedSlot, 0x1d, [v])}
          />
          <RotaryKnob
            label="Vel Dyn"
            value={current.velDynamics}
            min={1}
            max={10}
            defaultValue={5}
            color="#06b6d4"
            size={54}
            onChange={(v) => onWriteSlot(selectedSlot, 0x1f, [v])}
          />
          <RotaryKnob
            label="Low Vel Cut"
            value={current.lowVelCut}
            min={0}
            max={10}
            defaultValue={5}
            color="#06b6d4"
            size={54}
            onChange={(v) => onWriteSlot(selectedSlot, 0x1e, [v])}
          />
          <RotaryKnob
            label="Nuance Dyn"
            value={current.nuanceDynamics}
            min={0}
            max={10}
            defaultValue={5}
            color="#10b981"
            size={54}
            onChange={(v) => onWriteSlot(selectedSlot, 0x20, [v])}
          />
          <RotaryKnob
            label="Nuance Trim"
            value={current.nuanceTrim}
            min={0}
            max={10}
            defaultValue={5}
            color="#10b981"
            size={54}
            onChange={(v) => onWriteSlot(selectedSlot, 0x21, [v])}
          />
          <RotaryKnob
            label="Down Tune"
            value={Math.abs(current.downTuneShift)}
            min={0}
            max={5}
            defaultValue={0}
            displayValue={`${current.downTuneShift}`}
            color="#f97316"
            size={54}
            onChange={(v) => onWriteSlot(selectedSlot, 0x22, [v])}
          />
        </div>
      </div>
    </div>
  );
};
