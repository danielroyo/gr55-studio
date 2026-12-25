import React, { useEffect, useState } from 'react';
import {
  HelpCircle,
  ListMusic,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import { BottomSectionId } from '../core/patchModel';
import { gr55Midi, MidiConnectionState } from '../core/webMidi';

interface BottomBarProps {
  activeSection: BottomSectionId;
  onSelectSection: (section: BottomSectionId) => void;
  midiState: MidiConnectionState;
  detailScanProgress?: { current: number; total: number } | null;
  patchLevel: number;
  ctlOn: boolean;
  expSwOn: boolean;
  onToggleCtl: () => void;
  onToggleExpSw: () => void;
  onOpenAbout: () => void;
}

const SECTIONS: Array<{ id: BottomSectionId; label: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'editor', label: 'Patch (Tone / Effect)', Icon: SlidersHorizontal },
  { id: 'system', label: 'System (Global)', Icon: Settings },
  { id: 'manager', label: 'Patch Manager', Icon: ListMusic },
];

export const BottomBar: React.FC<BottomBarProps> = ({
  activeSection,
  onSelectSection,
  midiState,
  detailScanProgress,
  patchLevel,
  ctlOn,
  expSwOn,
  onToggleCtl,
  onToggleExpSw,
  onOpenAbout,
}) => {
  const [liveLog, setLiveLog] = useState<string | null>(midiState.lastLog);

  useEffect(() => {
    return gr55Midi.subscribeLog((log) => setLiveLog(log));
  }, []);

  const barCount = 12;
  const activeBars = Math.round((Math.min(200, patchLevel) / 200) * barCount);

  return (
    <footer className="bg-[#10141c] border-t border-[#283040] shrink-0">
      <div className="flex items-center justify-between px-3 h-10">
        <nav className="flex items-center gap-1 overflow-x-auto">
          {SECTIONS.map(({ id, label, Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                onClick={() => onSelectSection(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#1c2331] text-white border border-[#344058]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Physical Pedal Status LEDs (CTL & EXP SW) + Output Level Meter */}
        <div className="hidden md:flex items-center gap-3 pl-3">
          <div className="flex items-center gap-1.5 pr-3 border-r border-[#283040]">
            <button
              onClick={onToggleCtl}
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider cursor-pointer transition ${
                ctlOn
                  ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-500 hover:text-slate-300'
              }`}
              title="Patch CTL initial status (00:11) — click to toggle"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  ctlOn ? 'bg-orange-400 shadow-[0_0_6px_#fb923c]' : 'bg-slate-600'
                }`}
              />
              CTL
            </button>
            <button
              onClick={onToggleExpSw}
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider cursor-pointer transition ${
                expSwOn
                  ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-500 hover:text-slate-300'
              }`}
              title="Patch EXP SW initial status (00:4D) — click to toggle"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  expSwOn ? 'bg-cyan-400 shadow-[0_0_6px_#22d3ee]' : 'bg-slate-600'
                }`}
              />
              EXP SW
            </button>
          </div>

          <div className="flex flex-col gap-1">
            {['L', 'R'].map((ch) => (
              <div key={ch} className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono-num text-slate-500 w-2">{ch}</span>
                <div className="flex gap-0.5">
                  {Array.from({ length: barCount }, (_, i) => {
                    const lit = i < activeBars;
                    const color = i >= 10 ? '#ef4444' : i >= 8 ? '#f59e0b' : '#10b981';
                    return (
                      <span
                        key={i}
                        className="w-2.5 h-1.5 rounded-[1px]"
                        style={{ backgroundColor: lit ? color : '#1f2735' }}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <span className="text-[9px] font-mono-num text-slate-400 ml-1">
            {patchLevel}/200
          </span>
        </div>
      </div>

      {/* Status + Live MIDI Monitor Strip */}
      <div className="flex items-center justify-between gap-4 px-4 py-1 bg-[#0b0e14] border-t border-[#1c222e] text-[9px] font-mono-num tracking-wider text-slate-500 uppercase">
        <span className="truncate">
          {midiState.connected
            ? `CONNECTED: ${midiState.outputName ?? 'GR-55'}${liveLog ? `  |  ${liveLog}` : ''}`
            : 'OFFLINE MODE — CONNECT GR-55 VIA CHROME/EDGE OR IMPORT .G5L'}
        </span>
        {detailScanProgress && detailScanProgress.total > 0 ? (
          <div className="flex items-center gap-2 shrink-0 text-cyan-300">
            <span>
              SCANNING PATCH DETAILS {detailScanProgress.current}/{detailScanProgress.total} (
              {Math.round((detailScanProgress.current / detailScanProgress.total) * 100)}%)
            </span>
            <div className="w-24 h-1.5 rounded-full bg-[#1a2230] overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{
                  width: `${Math.round((detailScanProgress.current / detailScanProgress.total) * 100)}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 shrink-0">
            <span>GR-55 MANUAL V1.00 • 910 PCM TONES</span>
            <button
              type="button"
              onClick={onOpenAbout}
              className="flex items-center gap-1 text-slate-400 hover:text-cyan-300 cursor-pointer"
              title="About, Shortcuts & Helpful Links"
            >
              <HelpCircle className="w-3 h-3" />
              <span>About</span>
            </button>
          </div>
        )}
      </div>
    </footer>
  );
};
