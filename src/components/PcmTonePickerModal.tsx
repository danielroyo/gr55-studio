import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { GR55_DATA } from '../core/patchModel';
import { StudioSelect } from './StudioSelect';

interface PcmTonePickerModalProps {
  channel: 'pcm1' | 'pcm2';
  activeToneIndex: number;
  onSelectTone: (toneId: number) => void;
  onClose: () => void;
}

export const PcmTonePickerModal: React.FC<PcmTonePickerModalProps> = ({
  channel,
  activeToneIndex,
  onSelectTone,
  onClose,
}) => {
  const [toneSearch, setToneSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const pcmCategories = useMemo(() => {
    const set = new Set<string>();
    GR55_DATA.pcmTones.forEach((t) => set.add(t.category));
    return ['ALL', ...Array.from(set).sort()];
  }, []);

  const filteredTones = useMemo(() => {
    const q = toneSearch.trim().toLowerCase();
    return GR55_DATA.pcmTones.filter((t) => {
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    });
  }, [toneSearch, categoryFilter]);

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-[70vh] flex flex-col bg-[#141821] border border-[#2f394d] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#283040] bg-[#11151d]">
          <span className="text-xs font-bold uppercase tracking-widest text-white">
            Select {channel === 'pcm1' ? 'PCM 1' : 'PCM 2'} Tone (910)
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-2 p-3 border-b border-[#242c3b]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={toneSearch}
              onChange={(e) => setToneSearch(e.target.value)}
              placeholder="Search tone name or category..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0d1016] border border-[#2d374a] text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <StudioSelect
            value={categoryFilter}
            onValueChange={setCategoryFilter}
            className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs text-slate-200 max-w-[180px]"
          >
            {pcmCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </StudioSelect>
        </div>
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 content-start">
          {filteredTones.map((t) => {
            const active = activeToneIndex === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onSelectTone(t.id);
                  onClose();
                }}
                className={`flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs border transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-500/50 text-white'
                    : 'bg-[#0f131b] border-[#222938] text-slate-300 hover:border-slate-500'
                }`}
              >
                <span className="truncate font-semibold">{t.name}</span>
                <span className="text-[9px] text-slate-500 ml-2 shrink-0">{t.category}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
