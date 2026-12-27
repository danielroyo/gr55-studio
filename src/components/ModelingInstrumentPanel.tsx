import React from 'react';
import { EMPTY_SYX, GR55Patch, readSyxByte } from '../core/patchModel';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

interface ModelingInstrumentPanelProps {
  patch: GR55Patch;
  onUpdatePatch: (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: [number, number, number[]]) => void;
}

const E_GTR_5WAY = ['REAR', 'REAR+CTR', 'CTR', 'CTR+FRONT', 'FRONT'] as const;
const E_GTR_3WAY = ['REAR', 'REAR+FRONT', 'FRONT'] as const;
const E_GTR_LIPS = ['REAR', 'R+C', 'CTR', 'C+F', 'FRONT', 'ALL'] as const;
const ANALOG_GR_MODES = ['VCO', 'V+D', 'DIST'] as const;
const WAVE_SYNTH_TYPES = ['SAW', 'SQUARE'] as const;
const ACOUSTIC_BODY_TYPES = ['MA28', 'TRP-0', 'GB45', 'GB SML', 'GLD40'] as const;

export const ModelingInstrumentPanel: React.FC<ModelingInstrumentPanelProps> = ({
  patch,
  onUpdatePatch,
}) => {
  const m = patch.modeling;
  const buf = patch.rawSyx ?? EMPTY_SYX;

  const readB = (off: number, fb = 0) => readSyxByte(buf, 0x10, off, fb);
  const sendB = (off: number, val: number) => onUpdatePatch((p) => p, [0x10, off, [val]]);
  const readSignedCenter = (off: number, center: number) => readB(off, center) - center;
  const sendSignedCenter = (off: number, v: number, center: number) =>
    sendB(off, Math.max(0, Math.min(127, v + center)));
  const fmtSigned = (v: number) => (v > 0 ? `+${v}` : `${v}`);

  const renderToggle = (label: string, off: number, color = '#f97316') => {
    const on = readB(off, 0) === 1;
    return (
      <div className="flex flex-col items-center gap-1">
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <button
          onClick={() => sendB(off, on ? 0 : 1)}
          className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition ${
            on
              ? 'text-white bg-white/10'
              : 'bg-[#0d1016] border-[#283040] text-slate-500 hover:text-slate-300'
          }`}
          style={on ? { borderColor: `${color}88`, color } : undefined}
        >
          {on ? 'ON' : 'OFF'}
        </button>
      </div>
    );
  };

  // Category 0: Electric Guitar
  if (m.category === 0) {
    // Types 0 (CLA-ST) & 1 (MOD-ST) = 5-way (10:2F); Type 6 (LIPS) = 6-way (10:30); others = 3-way (10:2E)
    const is5Way = m.type === 0 || m.type === 1;
    const isLips = m.type === 6;
    const puOff = isLips ? 0x30 : is5Way ? 0x2f : 0x2e;
    const puOpts = isLips ? E_GTR_LIPS : is5Way ? E_GTR_5WAY : E_GTR_3WAY;
    const puVal = Math.min(puOpts.length - 1, readB(puOff, 0));

    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Pickup Select ({puOpts.length}-Way)
          </span>
          <div className="flex bg-[#0d1016] border border-[#2d374a] rounded-lg p-0.5 gap-0.5">
            {puOpts.map((lbl, idx) => (
              <button
                key={lbl}
                onClick={() => sendB(puOff, idx)}
                className={`px-2 py-1 rounded text-[9px] font-bold cursor-pointer ${
                  puVal === idx ? 'bg-orange-500/25 text-orange-300' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <RotaryKnob
          label="Gtr Vol"
          value={Math.min(100, readB(0x31, 100))}
          color="#f97316"
          size={54}
          onChange={(v) => sendB(0x31, v)}
        />
        <RotaryKnob
          label="Gtr Tone"
          value={Math.min(100, readB(0x32, 100))}
          color="#f59e0b"
          size={54}
          onChange={(v) => sendB(0x32, v)}
        />
      </div>
    );
  }

  // Category 1: Acoustic (Steel, Nylon, Sitar, Banjo, Reso, Jazz/Other)
  if (m.category === 1) {
    // Sitar (type 2)
    if (m.type === 2) {
      const sitarTone = readSignedCenter(0x40, 50);
      return (
        <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              PU Select
            </span>
            <StudioSelect
              value={readB(0x39, 0)}
              onValueChange={(v) => sendB(0x39, Number(v))}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {['FRONT', 'R+F', 'REAR', 'PIEZO'].map((lbl, i) => (
                <option key={lbl} value={i}>
                  {lbl}
                </option>
              ))}
            </StudioSelect>
          </div>
          {[
            { label: 'Sens', off: 0x3a },
            { label: 'Body', off: 0x3b },
            { label: 'Color', off: 0x3c },
            { label: 'Decay', off: 0x3d },
            { label: 'Buzz', off: 0x3e },
            { label: 'Atk Level', off: 0x3f },
          ].map((k) => (
            <RotaryKnob
              key={k.off}
              label={k.label}
              value={Math.min(100, readB(k.off, 50))}
              color="#f97316"
              size={54}
              onChange={(v) => sendB(k.off, v)}
            />
          ))}
          <RotaryKnob
            label="Tone"
            value={Math.max(-50, Math.min(50, sitarTone))}
            min={-50}
            max={50}
            defaultValue={0}
            displayValue={fmtSigned(sitarTone)}
            color="#f59e0b"
            size={54}
            onChange={(v) => sendSignedCenter(0x40, v, 50)}
          />
        </div>
      );
    }

    // Banjo (type 3)
    if (m.type === 3) {
      const banjoTone = readSignedCenter(0x43, 50);
      return (
        <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
          <RotaryKnob
            label="Attack"
            value={Math.min(100, readB(0x41, 50))}
            color="#f97316"
            size={54}
            onChange={(v) => sendB(0x41, v)}
          />
          <RotaryKnob
            label="Reso"
            value={Math.min(100, readB(0x42, 50))}
            color="#f97316"
            size={54}
            onChange={(v) => sendB(0x42, v)}
          />
          <RotaryKnob
            label="Tone"
            value={Math.max(-50, Math.min(50, banjoTone))}
            min={-50}
            max={50}
            defaultValue={0}
            displayValue={fmtSigned(banjoTone)}
            color="#f59e0b"
            size={54}
            onChange={(v) => sendSignedCenter(0x43, v, 50)}
          />
        </div>
      );
    }

    // Resonator (type 4)
    if (m.type >= 4) {
      const resoTone = readSignedCenter(0x46, 50);
      return (
        <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
          <RotaryKnob
            label="Sustain"
            value={Math.min(100, readB(0x44, 50))}
            color="#f97316"
            size={54}
            onChange={(v) => sendB(0x44, v)}
          />
          <RotaryKnob
            label="Reso"
            value={Math.min(100, readB(0x45, 50))}
            color="#f97316"
            size={54}
            onChange={(v) => sendB(0x45, v)}
          />
          <RotaryKnob
            label="Tone"
            value={Math.max(-50, Math.min(50, resoTone))}
            min={-50}
            max={50}
            defaultValue={0}
            displayValue={fmtSigned(resoTone)}
            color="#f59e0b"
            size={54}
            onChange={(v) => sendSignedCenter(0x46, v, 50)}
          />
        </div>
      );
    }

    // Steel (type 0) / Nylon (type 1)
    const isNylon = m.type === 1;
    const acToneRaw = Math.min(100, readB(isNylon ? 0x38 : 0x35, 50));
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
        {!isNylon && (
          <div className="flex flex-col gap-1 min-w-[120px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Body Type
            </span>
            <StudioSelect
              value={Math.min(ACOUSTIC_BODY_TYPES.length - 1, readB(0x33, 0))}
              onValueChange={(v) => sendB(0x33, Number(v))}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {ACOUSTIC_BODY_TYPES.map((lbl, i) => (
                <option key={lbl} value={i}>
                  {lbl}
                </option>
              ))}
            </StudioSelect>
          </div>
        )}
        <RotaryKnob
          label="Body"
          value={Math.min(100, readB(isNylon ? 0x36 : 0x34, 50))}
          color="#f97316"
          size={54}
          onChange={(v) => sendB(isNylon ? 0x36 : 0x34, v)}
        />
        {isNylon && (
          <RotaryKnob
            label="Attack"
            value={Math.min(100, readB(0x37, 50))}
            color="#10b981"
            size={54}
            onChange={(v) => sendB(0x37, v)}
          />
        )}
        <RotaryKnob
          label="Tone"
          value={acToneRaw - 50}
          min={-50}
          max={50}
          defaultValue={0}
          displayValue={acToneRaw - 50 > 0 ? `+${acToneRaw - 50}` : `${acToneRaw - 50}`}
          color="#f59e0b"
          size={54}
          onChange={(v) => sendB(isNylon ? 0x38 : 0x35, v + 50)}
        />
      </div>
    );
  }

  // Category 2: Electric Bass (P-Bass has only Volume & Tone per Manual p. 33)
  if (m.category === 2) {
    const isPBass = m.type === 1;
    const controls = isPBass
      ? [
          { label: 'Volume', off: 0x49 },
          { label: 'Tone', off: 0x4a },
        ]
      : [
          { label: 'Front Vol', off: 0x47 },
          { label: 'Rear Vol', off: 0x48 },
          { label: 'Volume', off: 0x49 },
          { label: 'Tone', off: 0x4a },
        ];
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
        {controls.map((k) => (
          <RotaryKnob
            key={k.off}
            label={k.label}
            value={Math.min(100, readB(k.off, 100))}
            color="#06b6d4"
            size={54}
            onChange={(v) => sendB(k.off, v)}
          />
        ))}
      </div>
    );
  }

  // Category 3: COSM Synth
  if (m.type === 0) {
    // Analog GR
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex flex-col gap-1 min-w-[130px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Analog GR Mode
            </span>
            <StudioSelect
              value={Math.min(ANALOG_GR_MODES.length - 1, readB(0x4b, 0))}
              onValueChange={(v) => sendB(0x4b, Number(v))}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {ANALOG_GR_MODES.map((lbl, i) => (
                <option key={lbl} value={i}>
                  {lbl}
                </option>
              ))}
            </StudioSelect>
          </div>
          {renderToggle('Comp', 0x4c, '#10b981')}
          <RotaryKnob
            label="Cutoff"
            value={Math.min(100, readB(0x4d, 50))}
            color="#f59e0b"
            size={54}
            onChange={(v) => sendB(0x4d, v)}
          />
          <RotaryKnob
            label="Reso"
            value={Math.min(100, readB(0x4e, 30))}
            color="#f59e0b"
            size={54}
            onChange={(v) => sendB(0x4e, v)}
          />
          {(() => {
            const envMode = Math.min(2, readB(0x4f, 0));
            return (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Env Mod Sw
                </span>
                <div className="flex bg-[#0d1016] border border-[#2d374a] rounded-lg p-0.5">
                  {(['OFF', 'ON', 'INV'] as const).map((lbl, idx) => (
                    <button
                      key={lbl}
                      onClick={() => sendB(0x4f, idx)}
                      className={`px-2 py-1 rounded text-[9px] font-bold uppercase cursor-pointer ${
                        envMode === idx
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
          <RotaryKnob
            label="Sense"
            value={Math.min(100, readB(0x50, 50))}
            color="#10b981"
            size={54}
            onChange={(v) => sendB(0x50, v)}
          />
          <RotaryKnob
            label="Attack"
            value={Math.min(100, readB(0x51, 20))}
            color="#10b981"
            size={54}
            onChange={(v) => sendB(0x51, v)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#252d3c]">
          {(() => {
            const pitchSw = Math.min(2, readB(0x52, 0));
            return (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Pitch Sw
                </span>
                <div className="flex bg-[#0d1016] border border-[#2d374a] rounded-lg p-0.5">
                  {(['OFF', 'A', 'B'] as const).map((lbl, idx) => (
                    <button
                      key={lbl}
                      onClick={() => sendB(0x52, idx)}
                      className={`px-2 py-1 rounded text-[9px] font-bold uppercase cursor-pointer ${
                        pitchSw === idx
                          ? 'bg-cyan-500/25 text-cyan-300'
                          : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
          {[
            { label: 'Pitch A', off: 0x53, min: -12, max: 12, center: 12 },
            { label: 'A Fine', off: 0x54, min: -50, max: 50, center: 50 },
            { label: 'Pitch B', off: 0x55, min: -12, max: 12, center: 12 },
            { label: 'B Fine', off: 0x56, min: -50, max: 50, center: 50 },
          ].map((k) => {
            const v = readSignedCenter(k.off, k.center);
            return (
              <RotaryKnob
                key={k.off}
                label={k.label}
                value={Math.max(k.min, Math.min(k.max, v))}
                min={k.min}
                max={k.max}
                defaultValue={0}
                displayValue={fmtSigned(v)}
                color="#06b6d4"
                size={54}
                onChange={(nv) => sendSignedCenter(k.off, nv, k.center)}
              />
            );
          })}
          {renderToggle('Duet', 0x57, '#06b6d4')}
          {renderToggle('Sweep', 0x58, '#8b5cf6')}
          <RotaryKnob
            label="Swp Rise"
            value={Math.min(100, readB(0x59, 0))}
            color="#8b5cf6"
            size={54}
            onChange={(v) => sendB(0x59, v)}
          />
          <RotaryKnob
            label="Swp Fall"
            value={Math.min(100, readB(0x5a, 0))}
            color="#8b5cf6"
            size={54}
            onChange={(v) => sendB(0x5a, v)}
          />
          {renderToggle('Vibrato', 0x5b, '#f97316')}
          <RotaryKnob
            label="Vib Rate"
            value={Math.min(100, readB(0x5c, 50))}
            color="#f97316"
            size={54}
            onChange={(v) => sendB(0x5c, v)}
          />
          <RotaryKnob
            label="Vib Depth"
            value={Math.min(100, readB(0x5d, 0))}
            color="#f97316"
            size={54}
            onChange={(v) => sendB(0x5d, v)}
          />
        </div>
      </div>
    );
  }

  if (m.type === 1) {
    // Wave Synth (FloorBoard soundSource_modeling.cpp: 10:5E Type, 10:5F Color)
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-4">
        <div className="flex flex-col gap-1 min-w-[110px]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Wave Type
          </span>
          <StudioSelect
            value={Math.min(1, readB(0x5e, 0))}
            onValueChange={(v) => sendB(0x5e, Number(v))}
            className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
          >
            {WAVE_SYNTH_TYPES.map((lbl, i) => (
              <option key={lbl} value={i}>
                {lbl}
              </option>
            ))}
          </StudioSelect>
        </div>
        <RotaryKnob
          label="Color"
          value={Math.min(100, readB(0x5f, 50))}
          color="#8b5cf6"
          size={54}
          onChange={(v) => sendB(0x5f, v)}
        />
      </div>
    );
  }

  if (m.type === 2) {
    // Filter Bass (10:60..64)
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
        {[
          { label: 'Cutoff', off: 0x60 },
          { label: 'Reso', off: 0x61 },
          { label: 'Decay', off: 0x62 },
          { label: 'Touch Sens', off: 0x63 },
          { label: 'Color', off: 0x64 },
        ].map((k) => (
          <RotaryKnob
            key={k.off}
            label={k.label}
            value={Math.min(100, readB(k.off, 50))}
            color="#06b6d4"
            size={54}
            onChange={(v) => sendB(k.off, v)}
          />
        ))}
      </div>
    );
  }

  if (m.type === 3) {
    // Crystal (10:65..6A)
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-4">
        {[
          { label: 'Atk Len', off: 0x65 },
          { label: 'MOD Tune', off: 0x66 },
          { label: 'MOD Depth', off: 0x67 },
          { label: 'Atk Lvl', off: 0x68 },
          { label: 'Body Lvl', off: 0x69 },
          { label: 'Sustain', off: 0x6a },
        ].map((k) => (
          <RotaryKnob
            key={k.off}
            label={k.label}
            value={Math.min(100, readB(k.off, 50))}
            color="#06b6d4"
            size={54}
            onChange={(v) => sendB(k.off, v)}
          />
        ))}
      </div>
    );
  }

  if (m.type === 4) {
    // Organ
    return (
      <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
        {[
          { label: 'FEET-16', off: 0x6b },
          { label: 'FEET-8', off: 0x6c },
          { label: 'FEET-4', off: 0x6d },
          { label: 'Sustain', off: 0x6e },
        ].map((k) => (
          <RotaryKnob
            key={k.off}
            label={k.label}
            value={Math.min(100, readB(k.off, 50))}
            color="#f59e0b"
            size={54}
            onChange={(v) => sendB(k.off, v)}
          />
        ))}
      </div>
    );
  }

  // Brass (type >= 5)
  return (
    <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-5">
      {[
        { label: 'Cutoff', off: 0x6f },
        { label: 'Reso', off: 0x70 },
        { label: 'Touch Sens', off: 0x71 },
        { label: 'Sustain', off: 0x72 },
      ].map((k) => (
        <RotaryKnob
          key={k.off}
          label={k.label}
          value={Math.min(100, readB(k.off, 50))}
          color="#f97316"
          size={54}
          onChange={(v) => sendB(k.off, v)}
        />
      ))}
    </div>
  );
};
