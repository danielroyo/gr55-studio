import React from 'react';
import {
  SYSTEM_CTL_FUNCTIONS,
  SYSTEM_EXP_FUNCTIONS,
  SYSTEM_SW_FUNCTIONS,
} from '../../core/systemModel';
import { ExpFunctionKind, ExpPedalSubParams, PEDAL_SOURCE_LABELS, PedalToggleRow } from '../ExpPedalSubParams';
import { StudioSelect } from '../StudioSelect';

interface SystemPedalGkPanelProps {
  block02: Uint8Array;
  assignHold: boolean;
  onToggleAssignHold: () => void;
  onWrite: (offset: number, data: number[]) => void;
}

const SYSTEM_EXP_FN_KINDS: Readonly<Record<number, ExpFunctionKind>> = {
  3: 'tone_vol',
  4: 'pitch_bend',
  5: 'modulation',
  6: 'cross_fader',
  7: 'delay_level',
  8: 'reverb_level',
  9: 'chorus_level',
  10: 'mod_ctrl',
};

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
    <PedalToggleRow
      title={title}
      labels={labels}
      values={offsets.map((off) => readB(off, 0) === 1)}
      onToggle={(i, next) => writeB(offsets[i], next ? 1 : 0)}
    />
  );

  const renderExpSubParams = (fn: number, baseOff: number, modCtrlOff: number) => {
    const kind = SYSTEM_EXP_FN_KINDS[fn];
    if (!kind) return null;
    return (
      <ExpPedalSubParams
        kind={kind}
        readRelByte={(rel, fb = 0) => readB(baseOff + rel, fb)}
        writeRelByte={(rel, val) => writeB(baseOff + rel, val)}
        readModCtrlByte={(delta, fb) => readB(modCtrlOff + delta, fb)}
        writeModCtrlByte={(delta, val) => writeB(modCtrlOff + delta, val)}
      />
    );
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
              PEDAL_SOURCE_LABELS
            )}
            {renderToggleRow(
              'SW ON State',
              [toneOnStart, toneOnStart + 1, toneOnStart + 2, toneOnStart + 3],
              PEDAL_SOURCE_LABELS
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
