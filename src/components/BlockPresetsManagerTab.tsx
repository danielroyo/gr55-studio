import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Pencil,
  Search,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { describeBlockPreset, SavedBlockPreset } from '../core/blockPresets';
import { parseSearchQuery, SortDir } from '../core/patchFilters';
import { StudioSelect } from './StudioSelect';

interface BlockPresetsManagerTabProps {
  presets: SavedBlockPreset[];
  selectedIds: string[];
  query: string;
  onQueryChange: (q: string) => void;
  favorites: Set<string>;
  onToggleFavorite: (key: string) => void;
  onChangeSelectedIds: (ids: string[]) => void;
  onRenamePreset: (id: string, newName: string) => void;
  onDeletePreset: (id: string) => void;
  onDeleteSelected: (ids: string[]) => void;
}

const MODULE_OPTIONS = [
  'pcm',
  'modeling',
  'amp',
  'mod',
  'mfx',
  'delay',
  'reverb',
  'chorus',
  'eq',
] as const;

type PresetSortKey = 'module' | 'name';

interface ModuleChip {
  id: string;
  value: string;
  exclude: boolean;
}

const getPresetFavKey = (id: string) => `blockpreset:${id}`;
const isPresetFavorite = (favorites: Set<string>, id: string) =>
  favorites.has(getPresetFavKey(id)) || (id.startsWith('bp-') && favorites.has(`preset:${id}`));
const formatModuleLabel = (group: string) =>
  group === 'pcm' ? 'PCM 1/2' : group.toUpperCase();

export const BlockPresetsManagerTab: React.FC<BlockPresetsManagerTabProps> = ({
  presets,
  selectedIds,
  query,
  onQueryChange,
  favorites,
  onToggleFavorite,
  onChangeSelectedIds,
  onRenamePreset,
  onDeletePreset,
  onDeleteSelected,
}) => {
  const [moduleChips, setModuleChips] = useState<ModuleChip[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlySelected, setOnlySelected] = useState(false);
  const [sortKey, setSortKey] = useState<PresetSortKey>('module');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteSel, setConfirmDeleteSel] = useState(false);
  const [draftName, setDraftName] = useState('');
  const lastCheckedIdxRef = useRef<number | null>(null);

  const favoriteCount = useMemo(
    () => presets.reduce((acc, p) => acc + (isPresetFavorite(favorites, p.id) ? 1 : 0), 0),
    [presets, favorites]
  );

  const handleAddModuleChip = (group: string) => {
    setModuleChips((prev) => {
      if (prev.some((c) => c.value === group)) return prev;
      return [...prev, { id: group, value: group, exclude: false }];
    });
  };

  const handleToggleChipExclude = (id: string) => {
    setModuleChips((prev) =>
      prev.map((c) => (c.id === id ? { ...c, exclude: !c.exclude } : c))
    );
  };

  const handleRemoveChip = (id: string) => {
    setModuleChips((prev) => prev.filter((c) => c.id !== id));
  };

  const handleClearFilters = () => {
    setModuleChips([]);
    setOnlyFavorites(false);
    onQueryChange('');
  };

  const handleSort = (key: PresetSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (key: PresetSortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-2.5 h-2.5 inline ml-0.5 text-cyan-400" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 inline ml-0.5 text-cyan-400" />
    );
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const parsed = parseSearchQuery(query);
    const includes = moduleChips.filter((c) => !c.exclude);
    const excludes = moduleChips.filter((c) => c.exclude);

    const base = presets.filter((p) => {
      if (onlySelected && !selectedSet.has(p.id)) return false;
      if (onlyFavorites && !isPresetFavorite(favorites, p.id)) return false;
      if (excludes.some((c) => c.value === p.group)) return false;
      if (includes.length > 0 && !includes.some((c) => c.value === p.group)) return false;

      if (parsed.includeTerms.length > 0 || parsed.excludeTerms.length > 0) {
        const haystack = `${p.name} ${p.group} ${formatModuleLabel(p.group)} ${describeBlockPreset(p)}`.toLowerCase();
        if (parsed.excludeTerms.some((term) => haystack.includes(term))) return false;
        if (parsed.includeTerms.some((term) => !haystack.includes(term))) return false;
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return base.sort((a, b) => {
      if (sortKey === 'name') {
        return a.name.localeCompare(b.name) * mult;
      }
      const modCmp = formatModuleLabel(a.group).localeCompare(formatModuleLabel(b.group)) * mult;
      return modCmp !== 0 ? modCmp : a.name.localeCompare(b.name);
    });
  }, [presets, moduleChips, query, onlySelected, onlyFavorites, selectedSet, favorites, sortKey, sortDir]);

  const toggleSelectWithShift = (id: string, idx: number, shiftKey: boolean) => {
    if (shiftKey && lastCheckedIdxRef.current !== null && filtered.length > 0) {
      const from = Math.min(lastCheckedIdxRef.current, idx);
      const to = Math.max(lastCheckedIdxRef.current, idx);
      const rangeIds = filtered.slice(from, to + 1).map((p) => p.id);
      onChangeSelectedIds(Array.from(new Set([...selectedIds, ...rangeIds])));
    } else {
      onChangeSelectedIds(
        selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]
      );
    }
    lastCheckedIdxRef.current = idx;
  };

  const commitRename = () => {
    if (editingId && draftName.trim()) {
      onRenamePreset(editingId, draftName.trim());
    }
    setEditingId(null);
    setDraftName('');
  };

  const hasActiveFilters = moduleChips.length > 0 || onlyFavorites || query.trim().length > 0;

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-2.5">
      <div className="bg-[#141821] border border-[#283040] rounded-xl px-3.5 py-2 space-y-2 shrink-0">
        {/* Filter bar matching PatchFilterBar */}
        <div className="space-y-1.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-[340px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Search presets (use -word to exclude)..."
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
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase cursor-pointer transition ${
                onlyFavorites
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-400 hover:text-amber-300'
              }`}
              title="Show only favorite presets"
            >
              <Star className={`w-3 h-3 ${onlyFavorites ? 'fill-amber-400 text-amber-400' : ''}`} />
              <span>({favoriteCount})</span>
            </button>

            <StudioSelect
              value=""
              onValueChange={(v) => {
                if (v) handleAddModuleChip(v);
              }}
              className="bg-[#0d1016] border border-[#283040] rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300"
            >
              <option value="">+ Module</option>
              {MODULE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {formatModuleLabel(g)}
                </option>
              ))}
            </StudioSelect>
          </div>

          {(moduleChips.length > 0 || onlyFavorites) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-2 py-0.5 rounded-full bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold text-slate-200 cursor-pointer"
                >
                  Clear filters
                </button>
              )}
              {moduleChips.map((chip) => (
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
                    onClick={() => handleToggleChipExclude(chip.id)}
                    className="cursor-pointer hover:underline"
                    title="Click to toggle Include / Exclude (≠)"
                  >
                    {chip.exclude ? '≠ ' : ''}Module: {formatModuleLabel(chip.value)}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveChip(chip.id)}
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

        {/* Selection toolbar matching User / My Library / Community */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1.5 border-t border-[#1f2634]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSelectedIds(filtered.map((p) => p.id))}
              className="px-2.5 py-1 rounded-md bg-[#0d1016] border border-[#2d374a] text-[10px] font-bold uppercase text-slate-300 hover:text-white cursor-pointer"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeSelectedIds([]);
                setOnlySelected(false);
              }}
              className="px-2.5 py-1 rounded-md bg-[#0d1016] border border-[#2d374a] text-[10px] font-bold uppercase text-slate-400 hover:text-white cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOnlySelected((v) => !v)}
              disabled={selectedIds.length === 0 && !onlySelected}
              className={`px-2.5 py-1 rounded-md border text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40 ${
                onlySelected
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0d1016] border-[#2d374a] text-slate-400 hover:text-white'
              }`}
            >
              Selected ({selectedIds.length})
            </button>
            <span className="text-[10px] text-slate-500 hidden sm:inline">
              Shift+Click for range
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => setConfirmDeleteSel((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d1016] hover:bg-red-500/15 border border-[#2d374a] hover:border-red-500/40 text-[10px] font-bold uppercase text-red-300 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3 h-3" />
              Delete Selected ({selectedIds.length})
            </button>
            {confirmDeleteSel && selectedIds.length > 0 && (
              <div className="absolute right-0 top-full mt-1 z-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161b26] border border-red-500/50 shadow-xl whitespace-nowrap">
                <span className="text-[10px] font-bold uppercase text-red-300">
                  Delete {selectedIds.length}?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteSelected(selectedIds);
                    onChangeSelectedIds([]);
                    setOnlySelected(false);
                    setConfirmDeleteSel(false);
                  }}
                  className="p-0.5 rounded bg-red-500/30 text-red-100 cursor-pointer"
                  title="Confirm delete"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSel(false)}
                  className="p-0.5 rounded bg-[#0d1016] text-slate-300 cursor-pointer"
                  title="Cancel"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
          {presets.length === 0
            ? 'No saved presets yet. Save presets using the Save icon next to any module title.'
            : 'No presets match the current filter.'}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto bg-[#141821] border border-[#283040] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#11151d] border-b border-[#283040] text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-2 px-1.5 w-14 text-center" />
                <th
                  onClick={() => handleSort('module')}
                  className="py-2 px-2.5 w-28 cursor-pointer hover:text-white select-none"
                >
                  Module{renderSortIcon('module')}
                </th>
                <th
                  onClick={() => handleSort('name')}
                  className="py-2 px-3 w-52 cursor-pointer hover:text-white select-none"
                >
                  Preset Name{renderSortIcon('name')}
                </th>
                <th className="py-2 px-3">Parameters</th>
                <th className="py-2 px-2.5 w-24 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2634] text-xs">
              {filtered.map((p, idx) => {
                const isEditing = editingId === p.id;
                const isConfirmingDelete = confirmDeleteId === p.id;
                const checked = selectedSet.has(p.id);
                const favKey = getPresetFavKey(p.id);
                const isFav = isPresetFavorite(favorites, p.id);
                return (
                  <tr
                    key={p.id}
                    className={`transition ${
                      checked ? 'bg-orange-500/5' : 'hover:bg-[#1a2130]'
                    }`}
                  >
                    <td className="py-1.5 px-1.5 text-center">
                      <div className="inline-flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => toggleSelectWithShift(p.id, idx, e.shiftKey)}
                          className="text-slate-400 hover:text-cyan-300 cursor-pointer flex items-center"
                          title="Select (Shift+Click for range)"
                        >
                          {checked ? (
                            <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
                          ) : (
                            <Square className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(favKey)}
                          className="cursor-pointer flex items-center text-slate-600 hover:text-amber-300"
                          title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              isFav ? 'fill-amber-400 text-amber-400' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </td>
                    <td className="py-1.5 px-2.5">
                      <span className="inline-block px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[9px] font-bold uppercase tracking-wider text-cyan-300">
                        {formatModuleLabel(p.group)}
                      </span>
                    </td>
                    <td className="py-1.5 px-3">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            maxLength={24}
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') {
                                setEditingId(null);
                                setDraftName('');
                              }
                            }}
                            className="w-full bg-[#0d1016] border border-cyan-500/50 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={commitRename}
                            className="p-0.5 text-emerald-300 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setDraftName('');
                            }}
                            className="p-0.5 text-slate-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="font-semibold text-white">{p.name}</span>
                      )}
                    </td>
                    <td className="py-1.5 px-3 text-[11px] text-slate-400 font-mono-num">
                      {describeBlockPreset(p)}
                    </td>
                    <td className="py-1.5 px-2.5">
                      <div className="flex items-center justify-end gap-1 relative">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(p.id);
                            setDraftName(p.name);
                          }}
                          className="p-1 rounded bg-[#0d1016] border border-[#283040] text-cyan-300 hover:bg-cyan-500/15 cursor-pointer"
                          title="Rename preset"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId(isConfirmingDelete ? null : p.id)
                          }
                          className="p-1 rounded bg-[#0d1016] border border-[#283040] text-red-300 hover:bg-red-500/15 cursor-pointer"
                          title="Delete preset"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        {isConfirmingDelete && (
                          <div className="absolute right-0 top-full mt-1 z-50 flex items-center gap-1 px-2 py-1 rounded-lg bg-[#161b26] border border-red-500/50 shadow-xl whitespace-nowrap">
                            <span className="text-[9px] font-bold text-red-300 uppercase">
                              Delete?
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePreset(p.id);
                                setConfirmDeleteId(null);
                              }}
                              className="p-0.5 rounded bg-red-500/25 border border-red-500/50 text-red-100 cursor-pointer"
                              title="Confirm delete"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-0.5 rounded bg-[#0d1016] border border-[#283040] text-slate-400 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
