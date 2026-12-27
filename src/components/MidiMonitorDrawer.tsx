import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Pause, Play, Search, Terminal, Trash2, X } from 'lucide-react';
import { MidiLogEntry } from '../core/webMidi';

type DirFilter = 'ALL' | 'TX' | 'RX' | 'INFO';

interface MidiMonitorDrawerProps {
  entries: MidiLogEntry[];
  onClear: () => void;
  onClose: () => void;
}

export const MidiMonitorDrawer: React.FC<MidiMonitorDrawerProps> = ({
  entries: liveEntries,
  onClear,
  onClose,
}) => {
  const [frozenEntries, setFrozenEntries] = useState<MidiLogEntry[] | null>(null);
  const [dirFilter, setDirFilter] = useState<DirFilter>('ALL');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const paused = frozenEntries !== null;
  const entries = paused ? frozenEntries : liveEntries;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (dirFilter !== 'ALL' && e.dir !== dirFilter) return false;
      if (!q) return true;
      return e.hex.toLowerCase().includes(q) || e.summary.toLowerCase().includes(q);
    });
  }, [entries, dirFilter, query]);

  useEffect(() => {
    if (!paused && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [filtered.length, paused]);

  const handleCopy = async () => {
    const text = filtered
      .map((e) => `[${e.timestamp}] ${e.dir.padEnd(4)} (${e.byteCount}B) ${e.hex || e.summary}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="h-52 shrink-0 bg-[#0b0e14] border-t border-[#2d374a] flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#11151d] border-b border-[#222938]">
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-white">
            MIDI Monitor
          </span>
          <span className="text-[10px] font-mono-num text-slate-500">
            {filtered.length}/{entries.length}
          </span>
          <div className="flex bg-[#0d1016] border border-[#283040] rounded p-0.5 ml-1">
            {(['ALL', 'TX', 'RX', 'INFO'] as DirFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setDirFilter(f)}
                className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase cursor-pointer ${
                  dirFilter === f ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative">
            <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter hex..."
              className="pl-6 pr-2 py-0.5 w-32 rounded bg-[#0d1016] border border-[#283040] text-[10px] font-mono-num text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setFrozenEntries((curr) => (curr === null ? liveEntries.slice() : null));
            }}
            className="inline-flex items-center justify-center gap-1 w-[72px] py-0.5 rounded bg-[#0d1016] border border-[#283040] text-[9px] font-bold uppercase text-slate-300 hover:text-white cursor-pointer"
          >
            {paused ? <Play className="w-3 h-3 text-emerald-400" /> : <Pause className="w-3 h-3 text-amber-400" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center justify-center gap-1 w-[68px] py-0.5 rounded bg-[#0d1016] border border-[#283040] text-[9px] font-bold uppercase text-slate-300 hover:text-white cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() => {
              setFrozenEntries(null);
              onClear();
            }}
            className="p-1 rounded bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-red-300 cursor-pointer"
            title="Clear MIDI log"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-white cursor-pointer"
            title="Close MIDI Monitor"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-1 font-mono-num text-[10px]">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-slate-600">
            No MIDI messages captured yet.
          </div>
        ) : (
          filtered.map((e) => {
            const badgeClass =
              e.dir === 'TX'
                ? 'text-orange-300 bg-orange-500/15 border-orange-500/30'
                : e.dir === 'RX'
                  ? 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30'
                  : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
            return (
              <div
                key={e.id}
                className="flex items-center gap-2 py-0.5 border-b border-[#161b26] last:border-b-0"
              >
                <span className="text-slate-600 shrink-0 w-16">{e.timestamp}</span>
                <span
                  className={`px-1 py-px rounded border text-[8px] font-bold uppercase shrink-0 w-9 text-center ${badgeClass}`}
                >
                  {e.dir}
                </span>
                <span className="text-slate-500 shrink-0 w-10 text-right">
                  {e.byteCount > 0 ? `${e.byteCount}B` : '—'}
                </span>
                <span className="text-slate-200 truncate">{e.hex || e.summary}</span>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
