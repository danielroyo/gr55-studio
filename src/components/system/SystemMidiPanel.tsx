import React from 'react';
import { CC_NUMBER_OPTIONS, SystemMidiState } from '../../core/systemModel';
import { RotaryKnob } from '../RotaryKnob';
import { StudioSelect } from '../StudioSelect';

interface SystemMidiPanelProps {
  midi: SystemMidiState;
  onWrite: (offset: number, data: number[]) => void;
}

const CC_FIELDS: Array<{ label: string; offset: number; key: keyof SystemMidiState }> = [
  { label: 'CTL PDL CC#', offset: 0x0c, key: 'ctlCc' },
  { label: 'EXP PDL CC#', offset: 0x0d, key: 'expCc' },
  { label: 'GK VOL CC#', offset: 0x0f, key: 'gkVolCc' },
  { label: 'GK S1 CC#', offset: 0x10, key: 'gkS1Cc' },
  { label: 'GK S2 CC#', offset: 0x11, key: 'gkS2Cc' },
];

export const SystemMidiPanel: React.FC<SystemMidiPanelProps> = ({ midi, onWrite }) => {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            General MIDI
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">Patch Channel</label>
              <StudioSelect
                value={midi.patchChannel - 1}
                onChange={(e) => onWrite(0x03, [Number(e.target.value)])}
                className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                {Array.from({ length: 16 }, (_, i) => (
                  <option key={i} value={i}>
                    Ch {i + 1}
                  </option>
                ))}
              </StudioSelect>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-1">V-LINK TX Ch</label>
              <StudioSelect
                value={midi.vLinkTxChannel - 1}
                onChange={(e) => onWrite(0x06, [Number(e.target.value)])}
                className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                {Array.from({ length: 16 }, (_, i) => (
                  <option key={i} value={i}>
                    Ch {i + 1}
                  </option>
                ))}
              </StudioSelect>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-1">RX PC Map</label>
              <StudioSelect
                value={midi.midiMapSelect}
                onChange={(e) => onWrite(0x12, [Number(e.target.value)])}
                className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                <option value={0}>FIX</option>
                <option value={1}>PROG</option>
              </StudioSelect>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onWrite(0x04, [midi.pcRxSwitch ? 0 : 1])}
              className={`py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                midi.pcRxSwitch
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0d1016] border-[#2d374a] text-slate-500'
              }`}
            >
              PC RX: {midi.pcRxSwitch ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onWrite(0x05, [midi.pcTxSwitch ? 0 : 1])}
              className={`py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                midi.pcTxSwitch
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0d1016] border-[#2d374a] text-slate-500'
              }`}
            >
              PC TX: {midi.pcTxSwitch ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Guitar &rarr; MIDI Out
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px] space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onWrite(0x07, [midi.gtrMidiSwitch ? 0 : 1])}
                  className={`py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                    midi.gtrMidiSwitch
                      ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
                      : 'bg-[#0d1016] border-[#2d374a] text-slate-400'
                  }`}
                >
                  GTR&rarr;MIDI: {midi.gtrMidiSwitch ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onWrite(0x08, [midi.gtrMidiMode === 0 ? 1 : 0])}
                  className="py-1.5 rounded-lg text-[10px] font-bold bg-[#0d1016] border border-[#2d374a] text-slate-200 cursor-pointer"
                >
                  Mode: {midi.gtrMidiMode === 0 ? 'MONO' : 'POLY'}
                </button>
                <button
                  type="button"
                  onClick={() => onWrite(0x09, [midi.chromatic ? 0 : 1])}
                  className={`py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                    midi.chromatic
                      ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                      : 'bg-[#0d1016] border-[#2d374a] text-slate-400'
                  }`}
                >
                  Chromatic: {midi.chromatic ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onWrite(0x0b, [midi.dataThin ? 0 : 1])}
                  className={`py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                    midi.dataThin
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0d1016] border-[#2d374a] text-slate-400'
                  }`}
                >
                  Data Thin: {midi.dataThin ? 'ON' : 'OFF'}
                </button>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">
                  String Channel {midi.gtrMidiMode === 0 ? `(${midi.stringChannel}–${midi.stringChannel + 5})` : ''}
                </label>
                <StudioSelect
                  value={midi.stringChannel - 1}
                  onChange={(e) => onWrite(0x0a, [Number(e.target.value)])}
                  className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  {Array.from({ length: 11 }, (_, i) => (
                    <option key={i} value={i}>
                      {midi.gtrMidiMode === 0 ? `Ch ${i + 1}–${i + 6}` : `Ch ${i + 1}`}
                    </option>
                  ))}
                </StudioSelect>
              </div>
            </div>

            <RotaryKnob
              label="EXP Bend"
              value={midi.expBendRange + 24}
              min={0}
              max={48}
              defaultValue={24}
              displayValue={`${midi.expBendRange > 0 ? '+' : ''}${midi.expBendRange}`}
              color="#f97316"
              size={54}
              onChange={(v) => onWrite(0x0e, [v])}
            />
          </div>
        </div>
      </div>

      <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Pedal / GK CC# TX
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {CC_FIELDS.map(({ label, offset, key }) => (
            <div key={label}>
              <label className="text-[10px] text-slate-400 block mb-1">{label}</label>
              <StudioSelect
                value={midi[key] as number}
                onChange={(e) => onWrite(offset, [Number(e.target.value)])}
                className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                {CC_NUMBER_OPTIONS.map((opt, idx) => (
                  <option key={opt} value={idx}>
                    {opt}
                  </option>
                ))}
              </StudioSelect>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
