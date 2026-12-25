import React from 'react';
import { ParametricEqCurveConfig } from '../core/eqResponse';
import { ParametricEqGraph } from './ParametricEqGraph';
import { RotaryKnob } from './RotaryKnob';

interface EqChoiceKnobConfig {
  label: string;
  value: number;
  max: number;
  defaultValue: number;
  labels: readonly string[];
  onChange: (v: number) => void;
}

interface EqMidBandConfig {
  gainLabel: string;
  gain: number;
  onGainChange: (db: number) => void;
  freqLabel: string;
  freqIndex: number;
  freqLabels: readonly string[];
  defaultFreqIndex: number;
  onFreqChange: (idx: number) => void;
  qLabel: string;
  qIndex: number;
  qLabels: readonly string[];
  defaultQIndex: number;
  onQChange: (idx: number) => void;
}

interface EqLevelKnobConfig {
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  displayValue: string;
  onChange: (v: number) => void;
}

export interface EqualizerPanelProps {
  accent: string;
  gainMin: number;
  gainMax: number;
  lowEdge: EqChoiceKnobConfig;
  highEdge: EqChoiceKnobConfig;
  lowGain: number;
  onLowGainChange: (db: number) => void;
  highGain: number;
  onHighGainChange: (db: number) => void;
  mid1: EqMidBandConfig;
  mid2: EqMidBandConfig;
  level: EqLevelKnobConfig;
  character?: {
    value: number;
    onChange: (v: number) => void;
  };
  curveConfig: ParametricEqCurveConfig;
}

const fmtDb = (db: number) => `${db > 0 ? '+' : ''}${db}dB`;

export const EqualizerPanel: React.FC<EqualizerPanelProps> = ({
  accent,
  gainMin,
  gainMax,
  lowEdge,
  highEdge,
  lowGain,
  onLowGainChange,
  highGain,
  onHighGainChange,
  mid1,
  mid2,
  level,
  character,
  curveConfig,
}) => {
  return (
    <div className="flex flex-wrap items-stretch gap-3">
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3.5 space-y-3 flex flex-col justify-center">
        {/* Row 1: Edge Cut/Freq, Band Gains, Level & optional Character */}
        <div className="flex flex-wrap items-center justify-start gap-4">
          <RotaryKnob
            label={lowEdge.label}
            value={lowEdge.value}
            min={0}
            max={lowEdge.max}
            defaultValue={lowEdge.defaultValue}
            displayValue={lowEdge.labels[lowEdge.value] ?? lowEdge.labels[0]}
            color="#94a3b8"
            size={54}
            onChange={lowEdge.onChange}
          />
          <RotaryKnob
            label="Low Gain"
            value={lowGain}
            min={gainMin}
            max={gainMax}
            defaultValue={0}
            displayValue={fmtDb(lowGain)}
            color={accent}
            size={54}
            onChange={onLowGainChange}
          />
          <RotaryKnob
            label={mid1.gainLabel}
            value={mid1.gain}
            min={gainMin}
            max={gainMax}
            defaultValue={0}
            displayValue={fmtDb(mid1.gain)}
            color={accent}
            size={54}
            onChange={mid1.onGainChange}
          />
          <RotaryKnob
            label={mid2.gainLabel}
            value={mid2.gain}
            min={gainMin}
            max={gainMax}
            defaultValue={0}
            displayValue={fmtDb(mid2.gain)}
            color={accent}
            size={54}
            onChange={mid2.onGainChange}
          />
          <RotaryKnob
            label="High Gain"
            value={highGain}
            min={gainMin}
            max={gainMax}
            defaultValue={0}
            displayValue={fmtDb(highGain)}
            color={accent}
            size={54}
            onChange={onHighGainChange}
          />
          <RotaryKnob
            label={highEdge.label}
            value={highEdge.value}
            min={0}
            max={highEdge.max}
            defaultValue={highEdge.defaultValue}
            displayValue={highEdge.labels[highEdge.value] ?? highEdge.labels[highEdge.defaultValue]}
            color="#94a3b8"
            size={54}
            onChange={highEdge.onChange}
          />
          <RotaryKnob
            label="Level"
            value={level.value}
            min={level.min}
            max={level.max}
            defaultValue={level.defaultValue}
            displayValue={level.displayValue}
            color="#f97316"
            size={54}
            onChange={level.onChange}
          />
          {character && (
            <RotaryKnob
              label="Character"
              value={character.value}
              min={0}
              max={6}
              defaultValue={3}
              displayValue={`${character.value - 3 > 0 ? '+' : ''}${character.value - 3}`}
              color="#06b6d4"
              size={54}
              onChange={character.onChange}
            />
          )}
        </div>

        {/* Row 2: Mid Freq & Q */}
        <div className="flex flex-wrap items-center justify-center gap-6 pt-2 border-t border-[#242c3b]">
          <RotaryKnob
            label={mid1.freqLabel}
            value={mid1.freqIndex}
            min={0}
            max={mid1.freqLabels.length - 1}
            defaultValue={mid1.defaultFreqIndex}
            displayValue={mid1.freqLabels[mid1.freqIndex] ?? mid1.freqLabels[mid1.defaultFreqIndex]}
            color="#06b6d4"
            size={54}
            onChange={mid1.onFreqChange}
          />
          <RotaryKnob
            label={mid1.qLabel}
            value={mid1.qIndex}
            min={0}
            max={mid1.qLabels.length - 1}
            defaultValue={mid1.defaultQIndex}
            displayValue={mid1.qLabels[mid1.qIndex] ?? mid1.qLabels[mid1.defaultQIndex]}
            color="#06b6d4"
            size={54}
            onChange={mid1.onQChange}
          />
          <RotaryKnob
            label={mid2.freqLabel}
            value={mid2.freqIndex}
            min={0}
            max={mid2.freqLabels.length - 1}
            defaultValue={mid2.defaultFreqIndex}
            displayValue={mid2.freqLabels[mid2.freqIndex] ?? mid2.freqLabels[mid2.defaultFreqIndex]}
            color="#06b6d4"
            size={54}
            onChange={mid2.onFreqChange}
          />
          <RotaryKnob
            label={mid2.qLabel}
            value={mid2.qIndex}
            min={0}
            max={mid2.qLabels.length - 1}
            defaultValue={mid2.defaultQIndex}
            displayValue={mid2.qLabels[mid2.qIndex] ?? mid2.qLabels[mid2.defaultQIndex]}
            color="#06b6d4"
            size={54}
            onChange={mid2.onQChange}
          />
        </div>
      </div>

      <div className="w-full xl:w-[440px] max-w-[540px] h-[206px] shrink-0 overflow-hidden">
        <ParametricEqGraph config={curveConfig} accent={accent} />
      </div>
    </div>
  );
};
