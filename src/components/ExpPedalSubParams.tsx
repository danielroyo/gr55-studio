import React from 'react';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

export const PEDAL_SOURCE_LABELS = ['PCM 1', 'PCM 2', 'MODEL', 'NORM PU'] as const;
const CROSS_FADER_OPTS = ['Off', 'Toe', 'Heel'] as const;

export type ExpFunctionKind =
  | 'tone_vol'
  | 'pitch_bend'
  | 'modulation'
  | 'cross_fader'
  | 'delay_level'
  | 'reverb_level'
  | 'chorus_level'
  | 'mod_ctrl'
  | 'none';

export const PedalToggleRow: React.FC<{
  title: string;
  labels: readonly string[];
  values: boolean[];
  onToggle: (index: number, nextValue: boolean) => void;
}> = ({ title, labels, values, onToggle }) => (
  <div className="space-y-1.5">
    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{title}</div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
      {labels.map((label, i) => {
        const on = values[i] ?? false;
        return (
          <button
            key={label}
            type="button"
            onClick={() => onToggle(i, !on)}
            className={`px-2 py-1 rounded-md border text-[10px] font-bold uppercase tracking-wider cursor-pointer transition ${
              on
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-[#0d1016] border-[#283040] text-slate-500 hover:text-slate-300'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  </div>
);

interface ExpPedalSubParamsProps {
  kind: ExpFunctionKind;
  readRelByte: (relOffset: number, fallback?: number) => number;
  writeRelByte: (relOffset: number, value: number) => void;
  readModCtrlByte: (offsetDelta: 0 | 1, fallback: number) => number;
  writeModCtrlByte: (offsetDelta: 0 | 1, value: number) => void;
}

export const ExpPedalSubParams: React.FC<ExpPedalSubParamsProps> = ({
  kind,
  readRelByte,
  writeRelByte,
  readModCtrlByte,
  writeModCtrlByte,
}) => {
  switch (kind) {
    case 'tone_vol':
      return (
        <PedalToggleRow
          title="Active Sources"
          labels={PEDAL_SOURCE_LABELS}
          values={[0, 1, 2, 3].map((i) => readRelByte(i, 0) === 1)}
          onToggle={(i, next) => writeRelByte(i, next ? 1 : 0)}
        />
      );
    case 'pitch_bend': {
      const raw = readRelByte(4, 24);
      const depth = raw - 24;
      return (
        <div className="space-y-2.5">
          <div className="flex justify-center">
            <RotaryKnob
              label="Bend Depth"
              value={Math.max(12, Math.min(36, raw))}
              min={12}
              max={36}
              defaultValue={24}
              displayValue={`${depth > 0 ? '+' : ''}${depth}`}
              color="#06b6d4"
              size={54}
              onChange={(v) => writeRelByte(4, v)}
            />
          </div>
          <PedalToggleRow
            title="Active Sources"
            labels={['PCM 1', 'PCM 2', 'MODEL']}
            values={[5, 6, 7].map((off) => readRelByte(off, 0) === 1)}
            onToggle={(i, next) => writeRelByte(5 + i, next ? 1 : 0)}
          />
        </div>
      );
    }
    case 'modulation':
      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="Min"
              value={readRelByte(8, 0)}
              min={0}
              max={127}
              defaultValue={0}
              displayValue={`${Math.round((readRelByte(8, 0) * 100) / 127)}`}
              color="#06b6d4"
              size={54}
              onChange={(v) => writeRelByte(8, v)}
            />
            <RotaryKnob
              label="Max"
              value={readRelByte(9, 127)}
              min={0}
              max={127}
              defaultValue={127}
              displayValue={`${Math.round((readRelByte(9, 127) * 100) / 127)}`}
              color="#3b82f6"
              size={54}
              onChange={(v) => writeRelByte(9, v)}
            />
          </div>
          <PedalToggleRow
            title="Active Sources"
            labels={['PCM 1', 'PCM 2']}
            values={[10, 11].map((off) => readRelByte(off, 0) === 1)}
            onToggle={(i, next) => writeRelByte(10 + i, next ? 1 : 0)}
          />
        </div>
      );
    case 'cross_fader':
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PEDAL_SOURCE_LABELS.map((lbl, i) => (
            <div key={lbl} className="flex flex-col gap-0.5">
              <span className="text-[9px] font-bold uppercase text-slate-400">{lbl}</span>
              <StudioSelect
                value={Math.min(2, readRelByte(12 + i, 0))}
                onValueChange={(v) => writeRelByte(12 + i, Number(v))}
                className="w-full bg-[#0d1016] border border-[#2d374a] rounded-md px-1.5 py-1 text-[11px] font-semibold text-white"
              >
                {CROSS_FADER_OPTS.map((opt, oi) => (
                  <option key={opt} value={oi}>
                    {opt}
                  </option>
                ))}
              </StudioSelect>
            </div>
          ))}
        </div>
      );
    case 'delay_level':
      return (
        <div className="flex items-center justify-start gap-5">
          <RotaryKnob
            label="Delay Min"
            value={Math.min(120, readRelByte(16, 0))}
            min={0}
            max={120}
            defaultValue={0}
            color="#10b981"
            size={54}
            onChange={(v) => writeRelByte(16, v)}
          />
          <RotaryKnob
            label="Delay Max"
            value={Math.min(120, readRelByte(17, 100))}
            min={0}
            max={120}
            defaultValue={100}
            color="#10b981"
            size={54}
            onChange={(v) => writeRelByte(17, v)}
          />
        </div>
      );
    case 'reverb_level':
      return (
        <div className="flex items-center justify-start gap-5">
          <RotaryKnob
            label="Reverb Min"
            value={Math.min(100, readRelByte(18, 0))}
            min={0}
            max={100}
            defaultValue={0}
            color="#8b5cf6"
            size={54}
            onChange={(v) => writeRelByte(18, v)}
          />
          <RotaryKnob
            label="Reverb Max"
            value={Math.min(100, readRelByte(19, 100))}
            min={0}
            max={100}
            defaultValue={100}
            color="#8b5cf6"
            size={54}
            onChange={(v) => writeRelByte(19, v)}
          />
        </div>
      );
    case 'chorus_level':
      return (
        <div className="flex items-center justify-start gap-5">
          <RotaryKnob
            label="Chorus Min"
            value={Math.min(100, readRelByte(20, 0))}
            min={0}
            max={100}
            defaultValue={0}
            color="#3b82f6"
            size={54}
            onChange={(v) => writeRelByte(20, v)}
          />
          <RotaryKnob
            label="Chorus Max"
            value={Math.min(100, readRelByte(21, 100))}
            min={0}
            max={100}
            defaultValue={100}
            color="#3b82f6"
            size={54}
            onChange={(v) => writeRelByte(21, v)}
          />
        </div>
      );
    case 'mod_ctrl':
      return (
        <div className="flex items-center justify-start gap-5">
          <RotaryKnob
            label="MOD Min"
            value={Math.min(100, readModCtrlByte(0, 0))}
            min={0}
            max={100}
            defaultValue={0}
            color="#f97316"
            size={54}
            onChange={(v) => writeModCtrlByte(0, v)}
          />
          <RotaryKnob
            label="MOD Max"
            value={Math.min(100, readModCtrlByte(1, 100))}
            min={0}
            max={100}
            defaultValue={100}
            color="#fb923c"
            size={54}
            onChange={(v) => writeModCtrlByte(1, v)}
          />
        </div>
      );
    default:
      return null;
  }
};
