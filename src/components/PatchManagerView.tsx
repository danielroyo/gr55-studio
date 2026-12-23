import React, { useMemo, useRef, useState } from 'react';
import { Download, ListMusic, RefreshCw, Search, Upload } from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { MidiConnectionState } from '../core/webMidi';

interface PatchManagerViewProps {
  userPatches: GR55Patch[];
  importedPatches: GR55Patch[];
  activePatchId: string;
  midiState: MidiConnectionState;
  onSelectPatch: (patch: GR55Patch) => void;
  onRescanNames: () => void;
  onImportFile: (file: File) => void;
  onExportActive: () => void;
}

export const PatchManagerView: React.FC<PatchManagerViewProps> = ({
  userPatches,
  importedPatches,
  activePatchId,
  midiState,
  onSelectPatch,
  onRescanNames,
  onImportFile,
  onExportActive,
}) => {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'user' | 'imported'>('user');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const list = source === 'user' ? userPatches : importedPatches;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.bankLabel.toLowerCase().includes(q)
    );
  }, [list, query]);

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#283040] shrink-0">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-orange-400" />
          <h2 className="text-sm font-bold uppercase tracking-widest text-white">
            Patch Manager ({list.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter bank or name..."
              className="pl-8 pr-3 py-1 rounded-lg bg-[#0d1016] border border-[#283040] text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
            <button
              onClick={() => setSource('user')}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                source === 'user' ? 'bg-orange-500/20 text-orange-300' : 'text-slate-500'
              }`}
            >
              User (297)
            </button>
            <button
              onClick={() => setSource('imported')}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                source === 'imported' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-500'
              }`}
            >
              G5L ({importedPatches.length})
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".g5l,.syx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportFile(file);
                setSource('imported');
              }
              e.target.value = '';
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase text-slate-200 cursor-pointer"
          >
            <Upload className="w-3 h-3" />
            Import .g5l / .syx
          </button>

          <button
            onClick={onExportActive}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase text-slate-200 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Export .syx
          </button>

          {midiState.connected && (
            <button
              onClick={onRescanNames}
              disabled={midiState.scanningNames}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-[10px] font-bold uppercase text-cyan-300 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${midiState.scanningNames ? 'animate-spin' : ''}`} />
              {midiState.scanningNames ? `Scanning ${midiState.scanProgress}%` : 'Rescan Names'}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-1.5 pr-1 content-start">
        {filtered.map((p) => {
          const active = p.id === activePatchId;
          return (
            <button
              key={p.id}
              onClick={() => onSelectPatch(p)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition cursor-pointer ${
                active
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-white'
                  : 'bg-[#141821] border-[#242c3b] text-slate-300 hover:border-slate-500'
              }`}
            >
              <span className="font-mono-num text-[10px] font-bold text-orange-400 shrink-0 w-12">
                {p.bankLabel}
              </span>
              <span className="text-xs font-medium truncate">{p.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
