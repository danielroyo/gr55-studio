import React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  RefreshCw,
  Settings,
  Usb,
} from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { MidiConnectionState } from '../core/webMidi';
import { AppLogo } from './AppLogo';

interface HeaderBarProps {
  patch: GR55Patch;
  midiState: MidiConnectionState;
  isDirty: boolean;
  autoSync: boolean;
  previewTargetLabel?: string | null;
  onToggleMidi: () => void;
  onOpenMidiPorts: () => void;
  onSyncFromGr55: () => void;
  onToggleAutoSync: () => void;
  onPrevPatch: () => void;
  onNextPatch: () => void;
  onRenamePatch: (name: string) => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  patch,
  midiState,
  isDirty,
  autoSync,
  previewTargetLabel = null,
  onToggleMidi,
  onOpenMidiPorts,
  onSyncFromGr55,
  onToggleAutoSync,
  onPrevPatch,
  onNextPatch,
  onRenamePatch,
  onOpenSettings,
  onOpenAbout,
}) => {
  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 h-14 bg-[#141821] border-b border-[#283040] shrink-0">
      {/* Left: Brand + USB-MIDI + Sync | Auto */}
      <div className="flex items-center gap-2.5 min-w-0 justify-self-start">
        <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-[#283040]">
          <AppLogo className="w-[42px] h-[42px] shrink-0" />
          <div className="inline-flex flex-col items-center justify-center gap-[4.5px] -translate-y-[0.5px]">
            <div className="text-[19px] font-extrabold leading-[0.88] tracking-tight text-white text-center">
              GR-55
            </div>
            <div
              className="flex w-full justify-between text-[10.5px] font-semibold leading-[0.9] text-orange-400 uppercase"
              aria-label="Studio"
            >
              {['S', 'T', 'U', 'D', 'I', 'O'].map((ch, idx) => (
                <span key={idx} aria-hidden="true">
                  {ch}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={onToggleMidi}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
              midiState.connected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
            title={
              midiState.error ||
              (midiState.connected
                ? `Connected to ${midiState.outputName}`
                : 'Click to connect GR-55 via USB-MIDI')
            }
          >
            <span
              className={`w-2 h-2 rounded-full ${
                midiState.connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
              }`}
            />
            <Usb className="w-3 h-3" />
            <span className="hidden xl:inline">
              {midiState.connected ? 'USB-MIDI' : 'CONNECT'}
            </span>
          </button>
          {midiState.availableOutputs.length > 1 && (
            <button
              type="button"
              onClick={onOpenMidiPorts}
              className="p-1 rounded-full bg-[#0d1016] border border-[#2d374a] text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 cursor-pointer"
              title="Choose MIDI Input / Output port"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          )}
        </div>

        {midiState.connected && (
          <div className="flex items-center bg-[#0d1016] border border-[#2d374a] rounded-full p-0.5 shrink-0">
            <button
              type="button"
              onClick={onSyncFromGr55}
              disabled={midiState.syncing}
              className="flex items-center justify-center gap-1 w-[82px] px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-cyan-300 hover:bg-cyan-500/15 disabled:opacity-60 cursor-pointer transition"
              title="Read current patch from GR-55 temporary buffer"
            >
              <RefreshCw className={`w-3 h-3 shrink-0 ${midiState.syncing ? 'animate-spin' : ''}`} />
              <span>{midiState.syncing ? 'SYNCING' : 'SYNC'}</span>
            </button>
            <span className="w-px h-3.5 bg-[#283040] shrink-0" />
            <button
              type="button"
              onClick={onToggleAutoSync}
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                autoSync
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-500 hover:text-slate-300 border border-transparent'
              }`}
              title="Toggle automatic periodic patch sync from GR-55"
            >
              AUTO
            </button>
          </div>
        )}
      </div>

      {/* Center: Patch Navigator */}
      <div
        className={`flex items-center gap-1 bg-[#0d1016] border rounded-lg px-1.5 py-1 w-[250px] sm:w-[270px] justify-self-center transition ${
          isDirty ? 'border-amber-500/50' : 'border-[#283040]'
        }`}
      >
        <button
          onClick={onPrevPatch}
          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#1c222e] cursor-pointer"
          title="Previous Patch"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2.5 flex-1 min-w-0 px-1.5">
          <div className="flex flex-col items-start leading-none shrink-0 pr-2.5 border-r border-[#283040]">
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
              {patch.category === 'USER'
                ? 'USER'
                : patch.category === 'LEAD'
                  ? 'LEAD'
                  : patch.category === 'RHYTHM'
                    ? 'RHYTHM'
                    : patch.category === 'OTHER'
                      ? 'OTHER'
                      : patch.category === 'COM'
                        ? 'COM'
                        : 'LIB'}
            </span>
            <span className="font-mono-num text-xs font-bold text-orange-400 mt-0.5">
              {patch.bankLabel.replace(/^[A-Z]+\s*/i, '')}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={patch.name}
                maxLength={16}
                onChange={(e) => onRenamePatch(e.target.value)}
                className="bg-transparent text-sm font-semibold text-white w-full focus:outline-none focus:bg-[#1c222e] rounded px-1 truncate"
                title="Click to rename patch (max 16 chars)"
              />
              {isDirty && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-400 shrink-0 animate-pulse"
                  title="Unsaved changes — click WRITE to save"
                />
              )}
            </div>
              {(previewTargetLabel || isDirty) && (
                <div
                  className={`text-[9px] font-semibold tracking-wider px-1 truncate leading-tight ${
                    isDirty ? 'text-amber-400' : 'text-cyan-400'
                  }`}
                >
                  {previewTargetLabel && isDirty
                    ? `Preview on ${previewTargetLabel} · Unsaved`
                    : previewTargetLabel
                      ? `Preview on ${previewTargetLabel}`
                      : '(Unsaved)'}
                </div>
              )}
          </div>
        </div>
        <button
          onClick={onNextPatch}
          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#1c222e] cursor-pointer"
          title="Next Patch"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <div className="justify-self-end flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenSettings}
          className="p-1.5 rounded-lg bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-white hover:border-slate-500 transition cursor-pointer"
          title="Settings & Workspace"
        >
          <Settings className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onOpenAbout}
          className="p-1.5 rounded-lg bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 transition cursor-pointer"
          title="Help, Shortcuts & Links"
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
