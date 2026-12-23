import React from 'react';
import {
  GUITAR_OUT_SYSTEM_OPTIONS,
  OUTPUT_SELECT_OPTIONS,
  SystemSetupState,
} from '../../core/systemModel';
import { encode7BitPair } from '../../core/sysex';
import { RotaryKnob } from '../RotaryKnob';
import { StudioSelect } from '../StudioSelect';

interface SystemSetupAudioPanelProps {
  setup: SystemSetupState;
  onWrite: (offset: number, data: number[]) => void;
}

export const SystemSetupAudioPanel: React.FC<SystemSetupAudioPanelProps> = ({
  setup,
  onWrite,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Output &amp; Tuner
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] text-slate-400 block mb-1">Output Select</label>
            <StudioSelect
              value={setup.outputSelect}
              onChange={(e) => onWrite(0x01, [Number(e.target.value)])}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              {OUTPUT_SELECT_OPTIONS.map((o, i) => (
                <option key={o} value={i}>
                  {o}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1">Guitar Out Source</label>
            <StudioSelect
              value={setup.guitarOutSource}
              onChange={(e) => onWrite(0x16, [Number(e.target.value)])}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              {GUITAR_OUT_SYSTEM_OPTIONS.map((o, i) => (
                <option key={o} value={i}>
                  {o}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1">Master Tune (Hz)</label>
            <StudioSelect
              value={setup.masterTune - 435}
              onChange={(e) => onWrite(0x17, [Number(e.target.value)])}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-mono-num text-white"
            >
              {Array.from({ length: 11 }, (_, i) => (
                <option key={i} value={i}>
                  {435 + i} Hz
                </option>
              ))}
            </StudioSelect>
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1">Tuner Mute</label>
            <button
              type="button"
              onClick={() => onWrite(0x18, [setup.tunerMute ? 0 : 1])}
              className={`w-full py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
                setup.tunerMute
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0d1016] border-[#2d374a] text-slate-400 hover:text-slate-200'
              }`}
            >
              {setup.tunerMute ? 'ON (Muted)' : 'OFF (Audible)'}
            </button>
          </div>
        </div>
      </div>

      <div className="w-fit max-w-full bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          USB Audio &amp; Player
        </div>
        <div className="flex flex-wrap items-center justify-start gap-5 pt-2">
          <RotaryKnob
            label="USB In"
            value={setup.usbInLevel}
            min={0}
            max={200}
            defaultValue={100}
            color="#06b6d4"
            size={54}
            onChange={(v) => onWrite(0x1d, encode7BitPair(v))}
          />
          <RotaryKnob
            label="USB Out"
            value={setup.usbOutLevel}
            min={0}
            max={200}
            defaultValue={100}
            color="#06b6d4"
            size={54}
            onChange={(v) => onWrite(0x1f, encode7BitPair(v))}
          />
          <RotaryKnob
            label="Player"
            value={setup.audioPlayerLevel}
            min={0}
            max={200}
            defaultValue={100}
            color="#8b5cf6"
            size={54}
            onChange={(v) => onWrite(0x1b, encode7BitPair(v))}
          />
          <button
            type="button"
            onClick={() => onWrite(0x15, [setup.directMonitor ? 0 : 1])}
            className={`px-3 py-2 rounded-lg text-[10px] font-bold uppercase border cursor-pointer transition ${
              setup.directMonitor
                ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                : 'bg-[#0d1016] border-[#2d374a] text-slate-400 hover:text-slate-200'
            }`}
          >
            Direct Mon: {setup.directMonitor ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </div>
  );
};
