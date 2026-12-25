import React from 'react';
import { EMPTY_SYX, GR55Patch, readSyxByte } from '../core/patchModel';
import { decodeNibblePair, encodeNibblePair } from '../core/sysex';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

export type PcmSynthTab = 'pitchEnv' | 'tvf' | 'tva' | 'lfo';

interface PcmSynthPanelProps {
  patch: GR55Patch;
  channel: 'pcm1' | 'pcm2';
  tab: PcmSynthTab;
  color: string;
  onUpdatePatch: (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: [number, number, number[]]) => void;
}

const FILTER_TYPES = [
  'Off',
  'Low Pass',
  'Band Pass',
  'High Pass',
  'Peaking',
  'Low Pass 2',
  'Low Pass 3',
  'Tone',
] as const;

export const PCM_VELO_CURVES = ['FIX', '1', '2', '3', '4', '5', '6', '7', 'TONE'] as const;

export const LFO_BPM_NOTES = [
  '1/1 (Whole)',
  '1/2.',
  '1/1 T',
  '1/2',
  '1/4.',
  '1/2 T',
  '1/4',
  '1/8.',
  '1/4 T',
  '1/8',
  '1/16.',
  '1/8 T',
  '1/16',
  '1/2 (Alt)',
  '1/4. (Alt)',
  '1/2 T (Alt)',
  '1/4 (Alt)',
  '1/8. (Alt)',
  '1/4 T (Alt)',
  '1/1 T (Alt)',
  '1/1.',
  '1/1 (Alt)',
  'TONE',
] as const;

export const rawToSigned50 = (raw: number): number =>
  Math.max(-50, Math.min(50, Math.round(((raw - 64) / 63) * 50)));

export const signed50ToRaw = (v: number): number =>
  Math.max(0, Math.min(127, Math.round(64 + (v / 50) * 63)));

const rawToKeyFollow = (raw: number): number =>
  Math.max(-200, Math.min(200, Math.round(((raw - 64) / 63) * 200)));

const keyFollowToRaw = (v: number): number =>
  Math.max(0, Math.min(127, Math.round(64 + (v / 200) * 63)));

const rawToPitchEnvDepth = (raw: number): number =>
  Math.max(-12, Math.min(12, raw - 64));

const pitchEnvDepthToRaw = (v: number): number =>
  Math.max(0, Math.min(127, v + 64));

// LFO Depth: raw 0 = OFF (mapped to -51 on knob), raw 1..127 = -50..+50
const rawToLfoDepth = (raw: number): number =>
  raw === 0 ? -51 : Math.max(-50, Math.min(50, Math.round(((raw - 64) / 63) * 50)));

const lfoDepthToRaw = (v: number): number =>
  v <= -51 ? 0 : Math.max(1, Math.min(127, Math.round(64 + (v / 50) * 63)));

const fmtSigned = (v: number) => (v > 0 ? `+${v}` : `${v}`);
const fmtLfoDepth = (v: number) => (v <= -51 ? 'OFF' : fmtSigned(v));

export const PcmSynthPanel: React.FC<PcmSynthPanelProps> = ({
  patch,
  channel,
  tab,
  color,
  onUpdatePatch,
}) => {
  const chLsb = channel === 'pcm1' ? 0x20 : 0x21;
  const filterLsb = channel === 'pcm1' ? 0x30 : 0x31;
  const buf = patch.rawSyx ?? EMPTY_SYX;

  const readB = (off: number, fb = 64) => readSyxByte(buf, filterLsb, off, fb);
  const sendB = (off: number, val: number) => onUpdatePatch((p) => p, [filterLsb, off, [val]]);

  const readSigned50 = (off: number) => rawToSigned50(readB(off, 64));
  const sendSigned50 = (off: number, v: number) => sendB(off, signed50ToRaw(v));

  const readLfoRate = (off: number) =>
    decodeNibblePair(readSyxByte(buf, filterLsb, off, 0), readSyxByte(buf, filterLsb, off + 1, 0));
  const sendLfoRate = (off: number, val: number) => {
    const [msb, lsb] = encodeNibblePair(val);
    onUpdatePatch((p) => p, [filterLsb, off, [msb, lsb]]);
  };

  // Manual p. 26: FILTER & TVF
  if (tab === 'tvf') {
    const filterType = readB(0x00, 7);
    const veloCurve = readB(0x04, 8);
    const keyFollow = rawToKeyFollow(readB(0x05, 64));

    return (
      <div className="space-y-3">
        <div className="w-fit max-w-full flex flex-wrap items-center gap-4 bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
          <div className="flex flex-col gap-1 min-w-[140px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Filter Type
            </span>
            <StudioSelect
              value={filterType}
              onValueChange={(v) => sendB(0x00, Number(v))}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {FILTER_TYPES.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div className="flex flex-col gap-1 min-w-[110px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Cutoff V.Curve
            </span>
            <StudioSelect
              value={veloCurve}
              onValueChange={(v) => sendB(0x04, Number(v))}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {PCM_VELO_CURVES.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div className="flex flex-wrap items-center justify-start gap-5">
            {[
              { label: 'Cutoff', off: 0x01, accent: '#f59e0b' },
              { label: 'Resonance', off: 0x02, accent: '#f59e0b' },
              { label: 'Velo Sens', off: 0x03, accent: color },
              { label: 'Nuance Sens', off: 0x06, accent: color },
            ].map((k) => {
              const v = readSigned50(k.off);
              return (
                <RotaryKnob
                  key={k.off}
                  label={k.label}
                  value={v}
                  min={-50}
                  max={50}
                  defaultValue={0}
                  displayValue={fmtSigned(v)}
                  color={k.accent}
                  size={54}
                  onChange={(nv) => sendSigned50(k.off, nv)}
                />
              );
            })}
            <RotaryKnob
              label="Key Follow"
              value={keyFollow}
              min={-200}
              max={200}
              defaultValue={0}
              displayValue={fmtSigned(keyFollow)}
              color={color}
              size={54}
              onChange={(nv) => sendB(0x05, keyFollowToRaw(nv))}
            />
          </div>
        </div>

        <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
            TVF Envelope
          </div>
          <div className="flex flex-wrap items-center justify-start gap-5">
            {[
              { label: 'Env Depth', off: 0x07, accent: '#10b981' },
              { label: 'Attack', off: 0x08, accent: '#10b981' },
              { label: 'Decay', off: 0x09, accent: '#10b981' },
              { label: 'Sustain', off: 0x0a, accent: '#10b981' },
              { label: 'Release', off: 0x0b, accent: '#10b981' },
              { label: 'Atk Velo', off: 0x0c, accent: color },
              { label: 'Atk Nuance', off: 0x0d, accent: color },
            ].map((k) => {
              const v = readSigned50(k.off);
              return (
                <RotaryKnob
                  key={k.off}
                  label={k.label}
                  value={v}
                  min={-50}
                  max={50}
                  defaultValue={0}
                  displayValue={fmtSigned(v)}
                  color={k.accent}
                  size={54}
                  onChange={(nv) => sendSigned50(k.off, nv)}
                />
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Manual p. 27: TVA (Lvl Vel Sens & Velocity Curve belong in TONE per p. 25)
  if (tab === 'tva') {
    const releaseMode = readSyxByte(buf, chLsb, 0x0f, 0);
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-start gap-5">
          {[
            { label: 'Attack', off: 0x10, accent: '#10b981' },
            { label: 'Decay', off: 0x11, accent: '#10b981' },
            { label: 'Sustain', off: 0x12, accent: '#10b981' },
            { label: 'Release', off: 0x13, accent: '#10b981' },
            { label: 'Atk Velo', off: 0x14, accent: '#f59e0b' },
            { label: 'Atk Nuance', off: 0x15, accent: '#f59e0b' },
            { label: 'Lvl Nuance', off: 0x16, accent: '#f59e0b' },
          ].map((k) => {
            const v = readSigned50(k.off);
            return (
              <RotaryKnob
                key={k.off}
                label={k.label}
                value={v}
                min={-50}
                max={50}
                defaultValue={0}
                displayValue={fmtSigned(v)}
                color={k.accent}
                size={54}
                onChange={(nv) => sendSigned50(k.off, nv)}
              />
            );
          })}

          <div className="flex flex-col gap-1 pl-4 border-l border-[#252d3c]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Release Mode
            </span>
            <div className="flex bg-[#0d1016] border border-[#2d374a] rounded-lg p-0.5">
              {(['1', '2'] as const).map((lbl, idx) => (
                <button
                  key={lbl}
                  onClick={() => onUpdatePatch((p) => p, [chLsb, 0x0f, [idx]])}
                  className={`px-3 py-1 rounded text-[10px] font-bold cursor-pointer ${
                    releaseMode === idx
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                  title={
                    idx === 0
                      ? 'Mode 1: Maintain previous note release'
                      : 'Mode 2: Decay previous note forcibly'
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Manual p. 27: PITCH ENV (rendered inside Pitch tab)
  if (tab === 'pitchEnv') {
    const envDepth = rawToPitchEnvDepth(readB(0x18, 64));
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
          Pitch Envelope
        </div>
        <div className="flex flex-wrap items-center justify-start gap-5">
          {[
            { label: 'Vel Sens', off: 0x17 },
          ].map((k) => {
            const v = readSigned50(k.off);
            return (
              <RotaryKnob
                key={k.off}
                label={k.label}
                value={v}
                min={-50}
                max={50}
                defaultValue={0}
                displayValue={fmtSigned(v)}
                color="#f59e0b"
                size={54}
                onChange={(nv) => sendSigned50(k.off, nv)}
              />
            );
          })}
          <RotaryKnob
            label="Env Depth"
            value={envDepth}
            min={-12}
            max={12}
            defaultValue={0}
            displayValue={fmtSigned(envDepth)}
            color="#f59e0b"
            size={54}
            onChange={(nv) => sendB(0x18, pitchEnvDepthToRaw(nv))}
          />
          {[
            { label: 'Attack', off: 0x19 },
            { label: 'Decay', off: 0x1a },
          ].map((k) => {
            const v = readSigned50(k.off);
            return (
              <RotaryKnob
                key={k.off}
                label={k.label}
                value={v}
                min={-50}
                max={50}
                defaultValue={0}
                displayValue={fmtSigned(v)}
                color="#f59e0b"
                size={54}
                onChange={(nv) => sendSigned50(k.off, nv)}
              />
            );
          })}
        </div>
      </div>
    );
  }

  // Manual p. 27: LFO 1 & LFO 2 (Rate 0..100 Free or BPM Sync; Depths OFF, -50..+50)
  const lfo1Rate = readLfoRate(0x1c);
  const lfo2Rate = readLfoRate(0x22);

  const renderLfoRateControl = (label: string, off: number, rateVal: number, accent: string) => {
    const isBpmSync = rateVal >= 128;
    const noteIdx = Math.max(0, Math.min(LFO_BPM_NOTES.length - 1, rateVal - 128));
    const freeVal = Math.max(0, Math.min(100, rateVal));
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {label}
          </span>
          <button
            onClick={() => sendLfoRate(off, isBpmSync ? 50 : 134)}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border cursor-pointer ${
              isBpmSync
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                : 'bg-[#0d1016] border-[#283040] text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle Free Rate (0–100) vs BPM Sync musical note"
          >
            {isBpmSync ? 'BPM' : 'FREE'}
          </button>
        </div>
        {isBpmSync ? (
          <StudioSelect
            value={noteIdx}
            onValueChange={(v) => sendLfoRate(off, 128 + Number(v))}
            className="bg-[#0d1016] border border-cyan-500/40 rounded-lg px-2 py-1.5 text-xs font-semibold text-cyan-200 min-w-[122px]"
          >
            {LFO_BPM_NOTES.map((n, idx) => (
              <option key={n} value={idx}>
                {n}
              </option>
            ))}
          </StudioSelect>
        ) : (
          <RotaryKnob
            label=""
            value={freeVal}
            min={0}
            max={100}
            defaultValue={50}
            color={accent}
            size={54}
            onChange={(nv) => sendLfoRate(off, nv)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-wrap items-stretch gap-3">
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 space-y-2.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
          LFO 1
        </div>
        <div className="flex flex-wrap items-center justify-start gap-4">
          {renderLfoRateControl('LFO 1 Rate', 0x1c, lfo1Rate, color)}
          {[
            { label: 'Pitch', off: 0x1e },
            { label: 'TVF', off: 0x1f },
            { label: 'TVA', off: 0x20 },
            { label: 'Pan', off: 0x21 },
          ].map((k) => {
            const v = rawToLfoDepth(readB(k.off, 0));
            return (
              <RotaryKnob
                key={k.off}
                label={k.label}
                value={v}
                min={-51}
                max={50}
                defaultValue={-51}
                displayValue={fmtLfoDepth(v)}
                color={color}
                size={54}
                onChange={(nv) => sendB(k.off, lfoDepthToRaw(nv))}
              />
            );
          })}
        </div>
      </div>

      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 space-y-2.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-violet-300">
          LFO 2
        </div>
        <div className="flex flex-wrap items-center justify-start gap-4">
          {renderLfoRateControl('LFO 2 Rate', 0x22, lfo2Rate, '#8b5cf6')}
          {[
            { label: 'Pitch', off: 0x24 },
            { label: 'TVF', off: 0x25 },
            { label: 'TVA', off: 0x26 },
            { label: 'Pan', off: 0x27 },
          ].map((k) => {
            const v = rawToLfoDepth(readB(k.off, 0));
            return (
              <RotaryKnob
                key={k.off}
                label={k.label}
                value={v}
                min={-51}
                max={50}
                defaultValue={-51}
                displayValue={fmtLfoDepth(v)}
                color="#8b5cf6"
                size={54}
                onChange={(nv) => sendB(k.off, lfoDepthToRaw(nv))}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
