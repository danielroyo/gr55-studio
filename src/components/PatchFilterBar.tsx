import React from 'react';
import { Search, Star, X } from 'lucide-react';
import {
  FILTER_FIELD_LABELS,
  FilterChip,
  FilterField,
  FX_FILTER_OPTIONS,
  SOURCE_FILTER_OPTIONS,
} from '../core/patchFilters';
import { StudioSelect } from './StudioSelect';

interface PatchFilterBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  chips: FilterChip[];
  onAddChip: (field: FilterField, value: string) => void;
  onToggleChipExclude: (id: string) => void;
  onRemoveChip: (id: string) => void;
  onClearFilters: () => void;
  onlyFavorites: boolean;
  onToggleFavorites: () => void;
  favoriteCount: number;
  modelOptions: string[];
  ampOptions: string[];
  categoryOptions?: string[];
  placeholder?: string;
}

export const PatchFilterBar: React.FC<PatchFilterBarProps> = ({
  query,
  onQueryChange,
  chips,
  onAddChip,
  onToggleChipExclude,
  onRemoveChip,
  onClearFilters,
  onlyFavorites,
  onToggleFavorites,
  favoriteCount,
  modelOptions,
  ampOptions,
  categoryOptions,
  placeholder = 'Search (use -word to exclude)...',
}) => {
  const hasActiveFilters = chips.length > 0 || onlyFavorites || query.trim().length > 0;

  return (
    <div className="space-y-1.5 shrink-0">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-[340px]">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={placeholder}
            className="w-full pl-8 pr-7 py-1 rounded-lg bg-[#0d1016] border border-[#283040] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleFavorites}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase cursor-pointer transition ${
            onlyFavorites
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-[#0d1016] border-[#283040] text-slate-400 hover:text-amber-300'
          }`}
          title="Show only favorite patches"
        >
          <Star className={`w-3 h-3 ${onlyFavorites ? 'fill-amber-400 text-amber-400' : ''}`} />
          <span>({favoriteCount})</span>
        </button>

        {categoryOptions && categoryOptions.length > 0 && (
          <StudioSelect
            value=""
            onValueChange={(v) => {
              if (v) onAddChip('category', v);
            }}
            className="bg-[#0d1016] border border-[#283040] rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300"
          >
            <option value="">+ Category</option>
            {categoryOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </StudioSelect>
        )}

        <StudioSelect
          value=""
          onValueChange={(v) => {
            if (v) onAddChip('source', v);
          }}
          className="bg-[#0d1016] border border-[#283040] rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300"
        >
          <option value="">+ Source</option>
          {SOURCE_FILTER_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </StudioSelect>

        {modelOptions.length > 0 && (
          <StudioSelect
            value=""
            onValueChange={(v) => {
              if (v) onAddChip('model', v);
            }}
            className="bg-[#0d1016] border border-[#283040] rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300 max-w-[140px]"
          >
            <option value="">+ Model</option>
            {modelOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </StudioSelect>
        )}

        {ampOptions.length > 0 && (
          <StudioSelect
            value=""
            onValueChange={(v) => {
              if (v) onAddChip('amp', v);
            }}
            className="bg-[#0d1016] border border-[#283040] rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300 max-w-[140px]"
          >
            <option value="">+ AMP</option>
            {ampOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </StudioSelect>
        )}

        <StudioSelect
          value=""
          onValueChange={(v) => {
            if (v) onAddChip('fx', v);
          }}
          className="bg-[#0d1016] border border-[#283040] rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300"
        >
          <option value="">+ FX</option>
          {FX_FILTER_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </StudioSelect>
      </div>

      {(chips.length > 0 || onlyFavorites) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="px-2 py-0.5 rounded-full bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold text-slate-200 cursor-pointer"
            >
              Clear filters
            </button>
          )}
          {chips.map((chip) => (
            <span
              key={chip.id}
              className={`inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full border text-[10px] font-semibold transition ${
                chip.exclude
                  ? 'bg-red-500/15 border-red-500/45 text-red-300'
                  : 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200'
              }`}
            >
              <button
                type="button"
                onClick={() => onToggleChipExclude(chip.id)}
                className="cursor-pointer hover:underline"
                title="Click to toggle Include / Exclude (≠)"
              >
                {chip.exclude ? '≠ ' : ''}
                {FILTER_FIELD_LABELS[chip.field]}: {chip.value}
              </button>
              <button
                type="button"
                onClick={() => onRemoveChip(chip.id)}
                className="p-0.5 rounded-full hover:bg-white/15 cursor-pointer"
                title="Remove filter"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
