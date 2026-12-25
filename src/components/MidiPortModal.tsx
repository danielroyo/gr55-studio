import React, { useEffect, useState } from 'react';
import { Usb, X } from 'lucide-react';
import { MidiPortInfo } from '../core/webMidi';
import { StudioSelect } from './StudioSelect';

interface MidiPortModalProps {
  inputs: MidiPortInfo[];
  outputs: MidiPortInfo[];
  connected: boolean;
  currentInputId: string | null;
  currentOutputId: string | null;
  onConnect: (inputId: string, outputId: string) => void;
  onDisconnect: () => void;
  onClose: () => void;
}

export const MidiPortModal: React.FC<MidiPortModalProps> = ({
  inputs,
  outputs,
  connected,
  currentInputId,
  currentOutputId,
  onConnect,
  onDisconnect,
  onClose,
}) => {
  const defaultIn =
    currentInputId ??
    inputs.find((p) => p.name.toUpperCase().includes('GR-55'))?.id ??
    inputs[0]?.id ??
    '';
  const defaultOut =
    currentOutputId ??
    outputs.find((p) => p.name.toUpperCase().includes('GR-55'))?.id ??
    outputs[0]?.id ??
    '';

  const [selectedIn, setSelectedIn] = useState(defaultIn);
  const [selectedOut, setSelectedOut] = useState(defaultOut);

  useEffect(() => {
    setSelectedIn(defaultIn);
    setSelectedOut(defaultOut);
  }, [defaultIn, defaultOut]);

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#141821] border border-[#2f394d] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#283040] bg-[#11151d]">
          <div className="flex items-center gap-2">
            <Usb className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-widest text-white">
              Select MIDI Device
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
              MIDI Input (GR-55 → Editor)
            </label>
            <StudioSelect
              value={selectedIn}
              onValueChange={setSelectedIn}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
            >
              {inputs.length === 0 && <option value="">No MIDI Input found</option>}
              {inputs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
              MIDI Output (Editor → GR-55)
            </label>
            <StudioSelect
              value={selectedOut}
              onValueChange={setSelectedOut}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
            >
              {outputs.length === 0 && <option value="">No MIDI Output found</option>}
              {outputs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </StudioSelect>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Works with direct USB (<strong className="text-slate-200">GR-55</strong>) or wireless
            USB-MIDI adapters (e.g. Sinco / M-VAVE / WIDI). For large backups, direct USB is
            recommended.
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-[#283040] bg-[#11151d]">
          <div>
            {connected && (
              <button
                type="button"
                onClick={() => {
                  onDisconnect();
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-300 bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 cursor-pointer"
              >
                Disconnect
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedOut}
              onClick={() => {
                onConnect(selectedIn, selectedOut);
                onClose();
              }}
              className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-40 cursor-pointer"
            >
              Connect
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
