import React from 'react';
import {
  SYSTEM_CTL_FUNCTIONS,
  SYSTEM_EXP_FUNCTIONS,
  SYSTEM_SW_FUNCTIONS,
} from '../../core/systemModel';
import { RotaryKnob } from '../RotaryKnob';
import { StudioSelect } from '../StudioSelect';

interface SystemPedalGkPanelProps {
  block02: Uint8Array;
  assignHold: boolean;
  onToggleAssignHold: () => void;
  onWrite: (offset: number, data: number[]) => void;
}

const SOURCE_LABELS = ['PCM 1', 'PCM 2', 'MODEL', 'NORM PU'] as const;
const CROSS_FADER_OPTS = ['Off', 'Toe', 'Heel'] as const;

export const SystemPedalGkPanel: React.FC<SystemPedalGkPanelProps> = ({
  block02,
  assignHold,
  onToggleAssignHold,
  onWrite,
}) => {
  const readB = (off: number, fb = 0) => block02[off] ?? fb;
  const writeB = (off: number, val: number) => onWrite(off, [val]);

  const renderBadge = (fn: number) =>
    fn === 1 ? (
      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#0d1016] border border-[#283040] text-slate-400">
        Patch
      </span>
    ) : (
      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/15 border border-amber-500/40 text-amber-300">
        Global Override
      </span>
    );

  const renderToggleRow = (title: string, offsets: number[], labels: readonly string[]) => (
    <div className="space-y-1.5">
      <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{title}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {offsets.map((off, i) => {
          const on = readB(off, 0) === 1;
          return (
            <button
              key={off}
              type="button"
              onClick={() => writeB(off, on ? 0 : 1)}
              className={`px-2 py-1 rounded-md border text-[10px] font-bold uppercase tracking-wider cursor-pointer transition ${
                on
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-500 hover:text-slate-300'
              }`}
            >
              {labels[i]}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderExpSubParams = (fn: number, baseOff: number, modCtrlOff: number) => {
    switch (fn) {
      case 3: // Tone Volume
        return renderToggleRow(
          'Active Sources',
          [baseOff, baseOff + 1, baseOff + 2, baseOff + 3],
          SOURCE_LABELS
        );
      case 4: {
        // Pitch Bend
        const raw = readB(baseOff + 4, 24);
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
                onChange={(v) => writeB(baseOff + 4, v)}
              />
            </div>
            {renderToggleRow(
              'Active Sources',
              [baseOff + 5, baseOff + 6, baseOff + 7],
              ['PCM 1', 'PCM 2', 'MODEL']
            )}
          </div>
        );
      }
      case 5: // Modulation
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-start gap-5">
              <RotaryKnob
                label="Min"
                value={readB(baseOff + 8, 0)}
                min={0}
                max={127}
                defaultValue={0}
                displayValue={`${Math.round((readB(baseOff + 8, 0) * 100) / 127)}`}
                color="#06b6d4"
                size={54}
                onChange={(v) => writeB(baseOff + 8, v)}
              />
              <RotaryKnob
                label="Max"
                value={readB(baseOff + 9, 127)}
                min={0}
                max={127}
                defaultValue={127}
                displayValue={`${Math.round((readB(baseOff + 9, 127) * 100) / 127)}`}
                color="#3b82f6"
                size={54}
                onChange={(v) => writeB(baseOff + 9, v)}
              />
            </div>
            {renderToggleRow('Active Sources', [baseOff + 10, baseOff + 11], ['PCM 1', 'PCM 2'])}
          </div>
        );
      case 6: // Cross Fader
        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SOURCE_LABELS.map((lbl, i) => (
              <div key={lbl}>
                <label className="text-[9px] text-slate-400 uppercase block mb-0.5">{lbl}</label>
                <StudioSelect
                  value={Math.min(2, readB(baseOff + 12 + i, 0))}
                  onChange={(e) => writeB(baseOff + 12 + i, Number(e.target.value))}
                  className="w-full bg-[#0d1016] border border-[#2d374a] rounded px-1.5 py-1 text-[10px] text-white"
                >
                  {CROSS_FADER_OPTS.map((opt, idx) => (
                    <option key={opt} value={idx}>
                      {opt}
                    </option>
                  ))}
                </StudioSelect>
              </div>
            ))}
          </div>
        );
      case 7: // Delay Level
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="Delay Min"
              value={Math.min(120, readB(baseOff + 16, 0))}
              min={0}
              max={120}
              defaultValue={0}
              color="#06b6d4"
              size={54}
              onChange={(v) => writeB(baseOff + 16, v)}
            />
            <RotaryKnob
              label="Delay Max"
              value={Math.min(120, readB(baseOff + 17, 100))}
              min={0}
              max={120}
              defaultValue={100}
              color="#3b82f6"
              size={54}
              onChange={(v) => writeB(baseOff + 17, v)}
            />
          </div>
        );
      case 8: // Reverb Level
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="Reverb Min"
              value={Math.min(100, readB(baseOff + 18, 0))}
              min={0}
              max={100}
              defaultValue={0}
              color="#8b5cf6"
              size={54}
              onChange={(v) => writeB(baseOff + 18, v)}
            />
            <RotaryKnob
              label="Reverb Max"
              value={Math.min(100, readB(baseOff + 19, 100))}
              min={0}
              max={100}
              defaultValue={100}
              color="#a78bfa"
              size={54}
              onChange={(v) => writeB(baseOff + 19, v)}
            />
          </div>
        );
      case 9: // Chorus Level
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="Chorus Min"
              value={Math.min(100, readB(baseOff + 20, 0))}
              min={0}
              max={100}
              defaultValue={0}
              color="#10b981"
              size={54}
              onChange={(v) => writeB(baseOff + 20, v)}
            />
            <RotaryKnob
              label="Chorus Max"
              value={Math.min(100, readB(baseOff + 21, 100))}
              min={0}
              max={100}
              defaultValue={100}
              color="#34d399"
              size={54}
              onChange={(v) => writeB(baseOff + 21, v)}
            />
          </div>
        );
      case 10: // MOD Control
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="MOD Min"
              value={Math.min(120, readB(modCtrlOff, 0))}
              min={0}
              max={120}
              defaultValue={0}
              color="#f97316"
              size={54}
              onChange={(v) => writeB(modCtrlOff, v)}
            />
            <RotaryKnob
              label="MOD Max"
              value={Math.min(120, readB(modCtrlOff + 1, 100))}
              min={0}
              max={120}
              defaultValue={100}
              color="#fb923c"
              size={54}
              onChange={(v) => writeB(modCtrlOff + 1, v)}
            />
          </div>
        );
      default:
        return null;
    }
  };

  const renderSwitchCard = (
    title: string,
    fnOff: number,
    fnList: readonly string[],
    toneOffStart: number,
    toneOnStart: number,
    toneSwValue: number,
    showHold = false
  ) => {
    const fn = readB(fnOff, 1);
    return (
      <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
            {title}
          </div>
          {renderBadge(fn)}
        </div>
        <StudioSelect
          value={fn}
          onChange={(e) => writeB(fnOff, Number(e.target.value))}
          className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
        >
          {fnList.map((opt, idx) => (
            <option key={opt} value={idx}>
              {opt}
            </option>
          ))}
        </StudioSelect>

        {showHold && fn === 2 && (
          <div className="space-y-2.5 pt-1 border-t border-[#222938]">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] text-slate-400 uppercase block mb-0.5">
                  Hold Type
                </label>
                <StudioSelect
                  value={readB(0x01, 0)}
                  onChange={(e) => writeB(0x01, Number(e.target.value))}
                  className="w-full bg-[#0d1016] border border-[#2d374a] rounded px-2 py-1 text-[10px] text-white"
                >
                  {[1, 2, 3, 4].map((t) => (
                    <option key={t} value={t - 1}>
                      Type {t}
                    </option>
                  ))}
                </StudioSelect>
              </div>
              <div>
                <label className="text-[9px] text-slate-400 uppercase block mb-0.5">Mode</label>
                <StudioSelect
                  value={readB(0x02, 0)}
                  onChange={(e) => writeB(0x02, Number(e.target.value))}
                  className="w-full bg-[#0d1016] border border-[#2d374a] rounded px-2 py-1 text-[10px] text-white"
                >
                  <option value={0}>LATCH</option>
                  <option value={1}>MOMENT</option>
                </StudioSelect>
              </div>
            </div>
            {renderToggleRow('Hold Sources', [0x03, 0x04], ['PCM 1', 'PCM 2'])}
          </div>
        )}

        {fn === toneSwValue && (
          <div className="space-y-2.5 pt-1 border-t border-[#222938]">
            {renderToggleRow(
              'SW OFF State',
              [toneOffStart, toneOffStart + 1, toneOffStart + 2, toneOffStart + 3],
              SOURCE_LABELS
            )}
            {renderToggleRow(
              'SW ON State',
              [toneOnStart, toneOnStart + 1, toneOnStart + 2, toneOnStart + 3],
              SOURCE_LABELS
            )}
          </div>
        )}
      </div>
    );
  };

  const renderExpCard = (title: string, fnOff: number, baseOff: number, modCtrlOff: number) => {
    const fn = readB(fnOff, 1);
    const sub = renderExpSubParams(fn, baseOff, modCtrlOff);
    return (
      <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
            {title}
          </div>
          {renderBadge(fn)}
        </div>
        <StudioSelect
          value={fn}
          onChange={(e) => writeB(fnOff, Number(e.target.value))}
          className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
        >
          {SYSTEM_EXP_FUNCTIONS.map((opt, idx) => (
            <option key={opt} value={idx}>
              {opt}
            </option>
          ))}
        </StudioSelect>
        {sub && <div className="pt-2 border-t border-[#222938]">{sub}</div>}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#141821] border border-[#283040] rounded-xl px-4 py-3 flex items-center justify-between gap-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
            Assign Hold
          </div>
          <div className="text-[10px] text-slate-500">
            Keep EXP / GK Vol position across patch changes
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleAssignHold}
          className={`px-3.5 py-1.5 rounded-lg text-[10px] font-bold uppercase border cursor-pointer transition ${
            assignHold
              ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
              : 'bg-[#0d1016] border-[#2d374a] text-slate-400 hover:text-slate-200'
          }`}
        >
          {assignHold ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {renderSwitchCard('CTL Pedal', 0x00, SYSTEM_CTL_FUNCTIONS, 0x05, 0x09, 4, true)}
        {renderSwitchCard('EXP Pedal SW', 0x3b, SYSTEM_SW_FUNCTIONS, 0x40, 0x44, 3)}
        {renderSwitchCard('GK S1 Button', 0x5f, SYSTEM_SW_FUNCTIONS, 0x64, 0x68, 3)}
        {renderSwitchCard('GK S2 Button', 0x6c, SYSTEM_SW_FUNCTIONS, 0x71, 0x75, 3)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {renderExpCard('EXP Pedal (OFF)', 0x0d, 0x0e, 0x79)}
        {renderExpCard('EXP Pedal (ON)', 0x24, 0x25, 0x7b)}
        {renderExpCard('GK Volume Knob', 0x48, 0x49, 0x7d)}
      </div>
    </div>
  );
};
