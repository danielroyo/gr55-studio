import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Guitar,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Usb,
} from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { MidiConnectionState } from '../core/webMidi';

interface HeaderBarProps {
  patch: GR55Patch;
  midiState: MidiConnectionState;
  isDirty: boolean;
  autoSync: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onToggleMidi: () => void;
  onSyncFromGr55: () => void;
  onToggleAutoSync: () => void;
  onPrevPatch: () => void;
  onNextPatch: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenWriteModal: () => void;
  onChangePatchLevel: (level: number) => void;
  onRenamePatch: (name: string) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  patch,
  midiState,
  isDirty,
  autoSync,
  canUndo,
  canRedo,
  onToggleMidi,
  onSyncFromGr55,
  onToggleAutoSync,
  onPrevPatch,
  onNextPatch,
  onUndo,
  onRedo,
  onOpenWriteModal,
  onChangePatchLevel,
  onRenamePatch,
}) => {
  return (
    <header className="flex items-center justify-between gap-2.5 px-4 h-14 bg-[#141821] border-b border-[#283040] shrink-0">
      {/* Left: Brand + USB-MIDI + Sync + Auto Sync */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0 pr-2 border-r border-[#283040]">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-500/20">
            <Guitar className="w-4.5 h-4.5 text-white" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-white">GR-55</div>
            <div className="text-[10px] font-medium text-orange-400 tracking-wider uppercase">
              Studio
            </div>
          </div>
        </div>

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

        {midiState.connected && (
          <>
            <button
              onClick={onSyncFromGr55}
              disabled={midiState.syncing}
              className="flex items-center justify-center gap-1 w-[88px] px-2 py-1 rounded-full text-[11px] font-semibold bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-60 cursor-pointer shrink-0"
              title="Read current patch from GR-55 temporary buffer"
            >
              <RefreshCw className={`w-3 h-3 shrink-0 ${midiState.syncing ? 'animate-spin' : ''}`} />
              <span>{midiState.syncing ? 'SYNCING' : 'SYNC'}</span>
            </button>

            <button
              onClick={onToggleAutoSync}
              className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                autoSync
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                  : 'bg-[#0d1016] border-[#2d374a] text-slate-500 hover:text-slate-300'
              }`}
              title="Poll GR-55 every 5 seconds (paused while editing locally)"
            >
              AUTO
            </button>
          </>
        )}
      </div>

      {/* Center: Patch Navigator */}
      <div
        className={`flex items-center gap-1 bg-[#0d1016] border rounded-lg px-1.5 py-1 min-w-[240px] max-w-[380px] flex-1 transition ${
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
                      : 'G5L'}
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
              {isDirty && (
                <div className="text-[9px] font-semibold tracking-wider px-1 truncate leading-tight text-amber-400">
                  (Unsaved)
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

      {/* Right: Undo/Redo, WRITE, Patch Level (0-200) */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden md:flex items-center bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 rounded text-slate-300 hover:bg-[#1c222e] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 rounded text-slate-300 hover:bg-[#1c222e] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={onOpenWriteModal}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
            isDirty
              ? 'bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-400 hover:to-orange-400 text-white shadow-lg shadow-orange-500/35 ring-1 ring-amber-300/50'
              : 'bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-slate-200'
          }`}
          title={
            isDirty
              ? 'You have unsaved changes — click to WRITE permanently to GR-55'
              : 'Write patch to a GR-55 User memory slot'
          }
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isDirty ? 'Write*' : 'Write'}</span>
        </button>

        <div className="hidden xl:flex flex-col items-end pl-2 border-l border-[#283040] w-28">
          <div className="flex items-center justify-between w-full text-[10px]">
            <span className="text-slate-500 font-semibold uppercase tracking-wider">Patch Lvl</span>
            <span className="font-mono-num text-slate-300">{patch.patchLevel}</span>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            value={patch.patchLevel}
            onChange={(e) => onChangePatchLevel(Number(e.target.value))}
            className="studio-slider w-full mt-1"
            title="GR-55 Patch Level (0–200)"
          />
        </div>
      </div>
    </header>
  );
};
