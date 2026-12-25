import React from 'react';
import fxSchemas from '../data/gr55-fx-schemas.json';
import {
  EMPTY_SYX,
  EQ_HIGH_CUT_LABELS,
  EQ_LOW_CUT_LABELS,
  EQ_MID_FREQ_LABELS,
  EQ_MID_Q_LABELS,
  readSyxByte,
} from '../core/patchModel';
import { decodeDelayTime3, encodeDelayTime3 } from '../core/sysex';
import {
  EQ_HIGH_CUT_HZ,
  EQ_LOW_CUT_HZ,
  EQ_MID_FREQ_HZ,
  EQ_MID_Q_VALUES,
  MFX_HIGH_FREQ_HZ,
  MFX_HIGH_FREQ_LABELS,
  MFX_LOW_FREQ_HZ,
  MFX_LOW_FREQ_LABELS,
  MFX_MID_FREQ_HZ,
  MFX_MID_FREQ_LABELS,
  MFX_MID_Q_LABELS,
  MFX_MID_Q_VALUES,
} from '../core/eqResponse';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';
import { EqualizerPanel } from './EqualizerPanel';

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
  const buf = rawSyx ?? EMPTY_SYX;

  // Unified EqualizerPanel for MOD Equalizer (lsb 0x07, offsets 79..89)
  if (kind === 'mod' && typeIndex === 13) {
    const lowCut = Math.max(0, Math.min(10, readSyxByte(buf, 0x07, 79, 0)));
    const lowGain = Math.max(-20, Math.min(20, readSyxByte(buf, 0x07, 80, 20) - 20));
    const loMidFreq = Math.max(0, Math.min(27, readSyxByte(buf, 0x07, 81, 14)));
    const loMidQ = Math.max(0, Math.min(5, readSyxByte(buf, 0x07, 82, 1)));
    const loMidGain = Math.max(-20, Math.min(20, readSyxByte(buf, 0x07, 83, 20) - 20));
    const hiMidFreq = Math.max(0, Math.min(27, readSyxByte(buf, 0x07, 84, 23)));
    const hiMidQ = Math.max(0, Math.min(5, readSyxByte(buf, 0x07, 85, 1)));
    const hiMidGain = Math.max(-20, Math.min(20, readSyxByte(buf, 0x07, 86, 20) - 20));
    const highGain = Math.max(-20, Math.min(20, readSyxByte(buf, 0x07, 87, 20) - 20));
    const highCut = Math.max(0, Math.min(9, readSyxByte(buf, 0x07, 88, 9)));
    const level = Math.max(-20, Math.min(20, readSyxByte(buf, 0x07, 89, 20) - 20));

    return (
      <EqualizerPanel
        accent={accent}
        gainMin={-20}
        gainMax={20}
        lowEdge={{
          label: 'Lo Cut',
          value: lowCut,
          max: 10,
          defaultValue: 0,
          labels: EQ_LOW_CUT_LABELS,
          onChange: (v) => onSetParam(0x07, 79, [v]),
        }}
        highEdge={{
          label: 'Hi Cut',
          value: highCut,
          max: 9,
          defaultValue: 9,
          labels: EQ_HIGH_CUT_LABELS,
          onChange: (v) => onSetParam(0x07, 88, [v]),
        }}
        lowGain={lowGain}
        onLowGainChange={(v) => onSetParam(0x07, 80, [v + 20])}
        highGain={highGain}
        onHighGainChange={(v) => onSetParam(0x07, 87, [v + 20])}
        mid1={{
          gainLabel: 'Lo-Mid',
          gain: loMidGain,
          onGainChange: (v) => onSetParam(0x07, 83, [v + 20]),
          freqLabel: 'Lo-Mid Freq',
          freqIndex: loMidFreq,
          freqLabels: EQ_MID_FREQ_LABELS,
          defaultFreqIndex: 14,
          onFreqChange: (v) => onSetParam(0x07, 81, [v]),
          qLabel: 'Lo-Mid Q',
          qIndex: loMidQ,
          qLabels: EQ_MID_Q_LABELS,
          defaultQIndex: 1,
          onQChange: (v) => onSetParam(0x07, 82, [v]),
        }}
        mid2={{
          gainLabel: 'Hi-Mid',
          gain: hiMidGain,
          onGainChange: (v) => onSetParam(0x07, 86, [v + 20]),
          freqLabel: 'Hi-Mid Freq',
          freqIndex: hiMidFreq,
          freqLabels: EQ_MID_FREQ_LABELS,
          defaultFreqIndex: 23,
          onFreqChange: (v) => onSetParam(0x07, 84, [v]),
          qLabel: 'Hi-Mid Q',
          qIndex: hiMidQ,
          qLabels: EQ_MID_Q_LABELS,
          defaultQIndex: 1,
          onQChange: (v) => onSetParam(0x07, 85, [v]),
        }}
        level={{
          value: level,
          min: -20,
          max: 20,
          defaultValue: 0,
          displayValue: `${level > 0 ? '+' : ''}${level}dB`,
          onChange: (v) => onSetParam(0x07, 89, [v + 20]),
        }}
        curveConfig={{
          maxDb: 20,
          lowCutHz: EQ_LOW_CUT_HZ[lowCut] ?? null,
          highCutHz: EQ_HIGH_CUT_HZ[highCut] ?? null,
          lowShelfHz: 120,
          lowGainDb: lowGain,
          mid1: {
            freqHz: EQ_MID_FREQ_HZ[loMidFreq] ?? 500,
            gainDb: loMidGain,
            q: EQ_MID_Q_VALUES[loMidQ] ?? 1,
          },
          mid2: {
            freqHz: EQ_MID_FREQ_HZ[hiMidFreq] ?? 4000,
            gainDb: hiMidGain,
            q: EQ_MID_Q_VALUES[hiMidQ] ?? 1,
          },
          highShelfHz: 6300,
          highGainDb: highGain,
          levelDb: level,
        }}
      />
    );
  }

  // Unified EqualizerPanel for MFX Equalizer (lsb 0x03, offsets 7..17)
  if (kind === 'mfx' && typeIndex === 0) {
    const lowFreq = Math.max(0, Math.min(1, readSyxByte(buf, 0x03, 7, 1)));
    const lowGain = Math.max(-15, Math.min(15, readSyxByte(buf, 0x03, 8, 15) - 15));
    const mid1Freq = Math.max(0, Math.min(16, readSyxByte(buf, 0x03, 9, 7)));
    const mid1Gain = Math.max(-15, Math.min(15, readSyxByte(buf, 0x03, 10, 15) - 15));
    const mid1Q = Math.max(0, Math.min(4, readSyxByte(buf, 0x03, 11, 0)));
    const mid2Freq = Math.max(0, Math.min(16, readSyxByte(buf, 0x03, 12, 10)));
    const mid2Gain = Math.max(-15, Math.min(15, readSyxByte(buf, 0x03, 13, 15) - 15));
    const mid2Q = Math.max(0, Math.min(4, readSyxByte(buf, 0x03, 14, 0)));
    const highFreq = Math.max(0, Math.min(2, readSyxByte(buf, 0x03, 15, 1)));
    const highGain = Math.max(-15, Math.min(15, readSyxByte(buf, 0x03, 16, 15) - 15));
    const rawLevel = Math.max(0, Math.min(127, readSyxByte(buf, 0x03, 17, 127)));
    const lvlPct = Math.round((rawLevel / 127) * 100);
    const levelDb = lvlPct >= 100 ? 0 : Math.max(-15, 20 * Math.log10(Math.max(0.01, lvlPct / 100)));

    return (
      <EqualizerPanel
        accent={accent}
        gainMin={-15}
        gainMax={15}
        lowEdge={{
          label: 'Low Freq',
          value: lowFreq,
          max: 1,
          defaultValue: 1,
          labels: MFX_LOW_FREQ_LABELS,
          onChange: (v) => onSetParam(0x03, 7, [v]),
        }}
        highEdge={{
          label: 'High Freq',
          value: highFreq,
          max: 2,
          defaultValue: 1,
          labels: MFX_HIGH_FREQ_LABELS,
          onChange: (v) => onSetParam(0x03, 15, [v]),
        }}
        lowGain={lowGain}
        onLowGainChange={(v) => onSetParam(0x03, 8, [v + 15])}
        highGain={highGain}
        onHighGainChange={(v) => onSetParam(0x03, 16, [v + 15])}
        mid1={{
          gainLabel: 'Mid 1',
          gain: mid1Gain,
          onGainChange: (v) => onSetParam(0x03, 10, [v + 15]),
          freqLabel: 'Mid 1 Freq',
          freqIndex: mid1Freq,
          freqLabels: MFX_MID_FREQ_LABELS,
          defaultFreqIndex: 7,
          onFreqChange: (v) => onSetParam(0x03, 9, [v]),
          qLabel: 'Mid 1 Q',
          qIndex: mid1Q,
          qLabels: MFX_MID_Q_LABELS,
          defaultQIndex: 0,
          onQChange: (v) => onSetParam(0x03, 11, [v]),
        }}
        mid2={{
          gainLabel: 'Mid 2',
          gain: mid2Gain,
          onGainChange: (v) => onSetParam(0x03, 13, [v + 15]),
          freqLabel: 'Mid 2 Freq',
          freqIndex: mid2Freq,
          freqLabels: MFX_MID_FREQ_LABELS,
          defaultFreqIndex: 10,
          onFreqChange: (v) => onSetParam(0x03, 12, [v]),
          qLabel: 'Mid 2 Q',
          qIndex: mid2Q,
          qLabels: MFX_MID_Q_LABELS,
          defaultQIndex: 0,
          onQChange: (v) => onSetParam(0x03, 14, [v]),
        }}
        level={{
          value: rawLevel,
          min: 0,
          max: 127,
          defaultValue: 127,
          displayValue: `${lvlPct}`,
          onChange: (v) => onSetParam(0x03, 17, [v]),
        }}
        curveConfig={{
          maxDb: 15,
          lowCutHz: null,
          highCutHz: null,
          lowShelfHz: MFX_LOW_FREQ_HZ[lowFreq] ?? 400,
          lowGainDb: lowGain,
          mid1: {
            freqHz: MFX_MID_FREQ_HZ[mid1Freq] ?? 1000,
            gainDb: mid1Gain,
            q: MFX_MID_Q_VALUES[mid1Q] ?? 0.5,
          },
          mid2: {
            freqHz: MFX_MID_FREQ_HZ[mid2Freq] ?? 2000,
            gainDb: mid2Gain,
            q: MFX_MID_Q_VALUES[mid2Q] ?? 0.5,
          },
          highShelfHz: MFX_HIGH_FREQ_HZ[highFreq] ?? 4000,
          highGainDb: highGain,
          levelDb,
        }}
      />
    );
  }

  const list = SCHEMAS[kind];
  const schema = list[typeIndex] ?? list[0];
  if (!schema || schema.params.length === 0) {
    return (
      <div className="bg-[#171c26] border border-[#252d3c] rounded-xl p-4 text-xs text-slate-400">
        No extra parameters for this effect type.
      </div>
    );
  }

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
