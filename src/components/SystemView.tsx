import React, { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, Settings } from 'lucide-react';
import {
  GkSetData,
  SystemMidiState,
  SystemSetupState,
} from '../core/systemModel';
import { SystemSetupAudioPanel } from './system/SystemSetupAudioPanel';
import { SystemPedalGkPanel } from './system/SystemPedalGkPanel';
import { SystemMidiPanel } from './system/SystemMidiPanel';
import { SystemGkSetPanel } from './system/SystemGkSetPanel';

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
}) => {
  const [tab, setTab] = useState<SystemTab>('setup');
  const [selectedGkSlot, setSelectedGkSlot] = useState<number>(setup.gkSetSelect);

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
    <div className="flex-1 overflow-y-auto space-y-4 pr-1">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#283040]">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-bold uppercase tracking-widest text-white">
            System / Global Settings
          </h2>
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
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer transition ${
                  tab === t.id
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!connected}
            onClick={handleSync}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[#0d1016] border border-[#283040] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
          >
            <RefreshCw className="w-3 h-3" />
            Sync
          </button>
        </div>
      </div>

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
  );
};
