import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Download, RefreshCw, Settings, Upload } from 'lucide-react';
import {
  GkSetData,
  SystemMidiState,
  SystemSetupState,
} from '../core/systemModel';
import { SystemSetupAudioPanel } from './system/SystemSetupAudioPanel';
import { SystemPedalGkPanel } from './system/SystemPedalGkPanel';
import { SystemMidiPanel } from './system/SystemMidiPanel';
import { SystemGkSetPanel } from './system/SystemGkSetPanel';
import { ConfirmModal } from './ConfirmModal';

type SystemTab = 'setup' | 'pedal' | 'midi' | 'gk';

interface SystemViewProps {
  setup: SystemSetupState;
  midi: SystemMidiState;
  pedalBlock02: Uint8Array;
  gkSets: GkSetData[];
  connected: boolean;
  coreLoaded: boolean;
  gkSetsLoaded: boolean;
  onWriteBytes: (lsb: number, offset: number, data: number[]) => void;
  onSyncCore: () => void;
  onEnterGkSetsTab: (priorityIndex: number) => void;
  onRefreshGkSets: (priorityIndex: number) => void;
  onBackupSystem: () => void;
  onRestoreSystemFile: (file: File) => void;
}

const TABS: Array<{ id: SystemTab; label: string }> = [
  { id: 'setup', label: 'Setup & Audio' },
  { id: 'pedal', label: 'Pedal / GK Global' },
  { id: 'midi', label: 'MIDI / Guitar-to-MIDI' },
  { id: 'gk', label: 'GK Sets (1–10)' },
];

export const SystemView: React.FC<SystemViewProps> = ({
  setup,
  midi,
  pedalBlock02,
  gkSets,
  connected,
  coreLoaded,
  gkSetsLoaded,
  onWriteBytes,
  onSyncCore,
  onEnterGkSetsTab,
  onRefreshGkSets,
  onBackupSystem,
  onRestoreSystemFile,
}) => {
  const [tab, setTab] = useState<SystemTab>('setup');
  const [selectedGkSlot, setSelectedGkSlot] = useState<number>(setup.gkSetSelect);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);
  const syncedGkSlotOnceRef = useRef(false);
  const sysFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (coreLoaded && !syncedGkSlotOnceRef.current) {
      syncedGkSlotOnceRef.current = true;
      setSelectedGkSlot(setup.gkSetSelect);
    }
    if (!coreLoaded) {
      syncedGkSlotOnceRef.current = false;
    }
  }, [coreLoaded, setup.gkSetSelect]);

  useEffect(() => {
    if (tab === 'gk') {
      onEnterGkSetsTab(selectedGkSlot);
    }
  }, [tab, selectedGkSlot, onEnterGkSetsTab]);

  const handleSync = () => {
    if (tab === 'gk') {
      onRefreshGkSets(selectedGkSlot);
    } else {
      onSyncCore();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#283040] shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <Settings className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white">
              System / Global
            </h2>
          </div>

          <div className="flex bg-[#0d1016] border border-[#283040] rounded-lg p-0.5 shrink-0">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                  tab === t.id
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {connected && (
            <span
              className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${
                (tab === 'gk' ? gkSetsLoaded : coreLoaded)
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-400'
              }`}
            >
              {(tab === 'gk' ? gkSetsLoaded : coreLoaded) ? 'Synced' : 'Default'}
            </span>
          )}

          <input
            ref={sysFileInputRef}
            type="file"
            accept=".syx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                if (!connected) {
                  onRestoreSystemFile(file);
                } else {
                  setPendingRestoreFile(file);
                }
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={!connected}
            onClick={handleSync}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[#0d1016] border border-[#283040] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
          >
            <RefreshCw className="w-3 h-3" />
            Sync
          </button>

          <button
            type="button"
            onClick={() => sysFileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-slate-200 cursor-pointer transition"
            title="Import System global settings & GK Sets from a .syx file"
          >
            <Download className="w-3.5 h-3.5 text-cyan-300" />
            Import .syx
          </button>

          <button
            type="button"
            onClick={onBackupSystem}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 cursor-pointer transition"
            title="Export all System global settings & 10 GK Sets to a .syx backup file"
          >
            <Upload className="w-3.5 h-3.5" />
            Export .syx
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          System parameters are written directly to GR-55 global memory when changed.
        </div>

        {tab === 'setup' && (
          <SystemSetupAudioPanel
            setup={setup}
            onWrite={(off, data) => onWriteBytes(0x00, off, data)}
          />
        )}

        {tab === 'pedal' && (
          <SystemPedalGkPanel
            block02={pedalBlock02}
            assignHold={setup.assignHold}
            onToggleAssignHold={() => onWriteBytes(0x00, 0x02, [setup.assignHold ? 0 : 1])}
            onWrite={(off, data) => onWriteBytes(0x02, off, data)}
          />
        )}

        {tab === 'midi' && (
          <SystemMidiPanel
            midi={midi}
            onWrite={(off, data) => onWriteBytes(0x00, off, data)}
          />
        )}

        {tab === 'gk' && (
          <SystemGkSetPanel
            gkSets={gkSets}
            activeGkSetIndex={setup.gkSetSelect}
            selectedSlot={selectedGkSlot}
            onSelectSlot={setSelectedGkSlot}
            onSetActiveSystemGkSet={(idx) => onWriteBytes(0x00, 0x00, [idx])}
            onWriteSlot={(slotIdx, off, data) => onWriteBytes(0x04 + slotIdx, off, data)}
          />
        )}
      </div>

      {pendingRestoreFile && (
        <ConfirmModal
          title="Restore System Settings"
          message={`Restore System & GK Sets from "${pendingRestoreFile.name}"? This will overwrite global settings on your GR-55.`}
          confirmLabel="Restore"
          tone="amber"
          onConfirm={() => {
            const file = pendingRestoreFile;
            setPendingRestoreFile(null);
            onRestoreSystemFile(file);
          }}
          onClose={() => setPendingRestoreFile(null)}
        />
      )}
    </div>
  );
};
