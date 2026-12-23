import React from 'react';
import fxSchemas from '../data/gr55-fx-schemas.json';
import { readSyxByte } from '../core/patchModel';
import { decodeDelayTime3, encodeDelayTime3 } from '../core/sysex';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

interface FxParamOption {
  v: number;
  name: string;
}

interface FxParamSchema {
  lsb: number;
  offset: number;
  label: string;
  options?: FxParamOption[];
  min?: number;
  max?: number;
  dispMin?: number;
  dispMax?: number;
  delay3?: boolean;
}

interface FxTypeSchema {
  index: number;
  name: string;
  params: FxParamSchema[];
}

interface DynamicFxEditorProps {
  kind: 'mod' | 'mfx';
  typeIndex: number;
  rawSyx?: Uint8Array;
  accent: string;
  onSetParam: (lsb: number, offset: number, bytes: number[]) => void;
}

const SCHEMAS = fxSchemas as { mod: FxTypeSchema[]; mfx: FxTypeSchema[] };

function formatDisplayValue(raw: number, param: FxParamSchema): string {
  const min = param.min ?? 0;
  const max = param.max ?? 100;
  const dMin = param.dispMin ?? min;
  const dMax = param.dispMax ?? max;
  if (dMin === min && dMax === max) return `${raw}`;
  const ratio = max === min ? 0 : (raw - min) / (max - min);
  const val = Math.round(dMin + ratio * (dMax - dMin));
  return dMin < 0 && val > 0 ? `+${val}` : `${val}`;
}

export const DynamicFxEditor: React.FC<DynamicFxEditorProps> = ({
  kind,
  typeIndex,
  rawSyx,
  accent,
  onSetParam,
}) => {
  const list = SCHEMAS[kind];
  const schema = list[typeIndex] ?? list[0];
  if (!schema || schema.params.length === 0) {
    return (
      <div className="bg-[#171c26] border border-[#252d3c] rounded-xl p-4 text-xs text-slate-400">
        No extra parameters for this effect type.
      </div>
    );
  }

  const buf = rawSyx ?? new Uint8Array(1333);
  const selects = schema.params.filter((p) => p.options && p.options.length > 0);
  const knobs = schema.params.filter((p) => !p.options || p.options.length === 0);

  return (
    <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3.5 space-y-3">
      {selects.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 pb-2 border-b border-[#242c3b]">
          {selects.map((param) => {
            const val = readSyxByte(buf, param.lsb, param.offset, param.options?.[0]?.v ?? 0);
            return (
              <div key={`${param.lsb}-${param.offset}`} className="flex flex-col gap-0.5 min-w-[125px]">
                <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  {param.label}
                </label>
                <StudioSelect
                  value={val}
                  onValueChange={(v) => onSetParam(param.lsb, param.offset, [Number(v)])}
                  className="bg-[#0d1016] border border-[#2d374a] rounded-md px-2 py-1 text-[11px] font-semibold text-white"
                >
                  {param.options!.map((opt) => (
                    <option key={opt.v} value={opt.v}>
                      {opt.name}
                    </option>
                  ))}
                </StudioSelect>
              </div>
            );
          })}
        </div>
      )}

      {knobs.length > 0 && (
        <div className="flex flex-wrap items-center justify-start gap-5">
          {knobs.map((param) => {
            if (param.delay3) {
              const ms = decodeDelayTime3(
                readSyxByte(buf, param.lsb, param.offset, 0),
                readSyxByte(buf, param.lsb, param.offset + 1, 12),
                readSyxByte(buf, param.lsb, param.offset + 2, 8)
              );
              return (
                <RotaryKnob
                  key={`${param.lsb}-${param.offset}`}
                  label={param.label}
                  value={ms}
                  min={1}
                  max={3400}
                  defaultValue={200}
                  displayValue={`${ms}ms`}
                  color={accent}
                  size={54}
                  onChange={(v) => onSetParam(param.lsb, param.offset, encodeDelayTime3(v))}
                />
              );
            }

            const min = param.min ?? 0;
            const max = param.max ?? 100;
            const raw = Math.max(min, Math.min(max, readSyxByte(buf, param.lsb, param.offset, Math.round((min + max) / 2))));
            return (
              <RotaryKnob
                key={`${param.lsb}-${param.offset}`}
                label={param.label}
                value={raw}
                min={min}
                max={max}
                defaultValue={Math.round((min + max) / 2)}
                displayValue={formatDisplayValue(raw, param)}
                color={accent}
                size={54}
                onChange={(v) => onSetParam(param.lsb, param.offset, [v])}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
