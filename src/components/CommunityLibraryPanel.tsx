import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  HardDriveDownload,
  Loader2,
  Play,
  Square,
  Star,
} from 'lucide-react';
import { CommunityPatchEntry } from '../core/communityLibrary';
import {
  compilePatchFilter,
  FilterChip,
  FilterField,
  SortDir,
  SortKey,
} from '../core/patchFilters';
import { PatchContextMenu } from './PatchContextMenu';
import { PatchDnaCells } from './PatchDnaCells';
import { PatchFilterBar } from './PatchFilterBar';
import { StudioSelect } from './StudioSelect';

interface CommunityLibraryPanelProps {
  entries: CommunityPatchEntry[];
  categories: string[];
  loading: boolean;
  error: string | null;
  activePatchId: string;
  query: string;
  onQueryChange: (q: string) => void;
  favorites: Set<string>;
  onToggleFavorite: (favKey: string) => void;
  onRetryLoad: () => void;
  onAudition: (entry: CommunityPatchEntry) => void;
  onEditInStudio: (entry: CommunityPatchEntry) => void;
  onCopyCommunity: (entry: CommunityPatchEntry) => void;
  onWriteCommunity: (entry: CommunityPatchEntry) => void;
  onSaveOneToLibrary: (entry: CommunityPatchEntry) => void;
  onExportOneSyx: (entry: CommunityPatchEntry) => void;
  onPromoteSelected: (entries: CommunityPatchEntry[]) => void;
  onExportSelectedG5l: (entries: CommunityPatchEntry[]) => void;
}

const PAGE_SIZE_OPTIONS = [50, 100, 250, 500] as const;

export const CommunityLibraryPanel: React.FC<CommunityLibraryPanelProps> = ({
  entries,
  categories,
  loading,
  error,
  activePatchId,
  query,
  onQueryChange,
  favorites,
  onToggleFavorite,
  onRetryLoad,
  onAudition,
  onEditInStudio,
  onCopyCommunity,
  onWriteCommunity,
  onSaveOneToLibrary,
  onExportOneSyx,
  onPromoteSelected,
  onExportSelectedG5l,
}) => {
  const [chips, setChips] = useState<FilterChip[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('slot');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [onlySelected, setOnlySelected] = useState(false);
  const [pageSize, setPageSize] = useState<number>(100);
  const [page, setPage] = useState(0);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    entry: CommunityPatchEntry;
  } | null>(null);
  const lastCheckedIdxRef = useRef<number | null>(null);

  const { modelOptions, ampOptions, favoriteCount } = useMemo(() => {
    const models = new Set<string>();
    const amps = new Set<string>();
    let favCount = 0;
    for (const e of entries) {
      if (e.dna.hasModeling && e.dna.modelingShort) models.add(e.dna.modelingShort);
      if (e.dna.hasAmp && e.dna.ampName) amps.add(e.dna.ampName);
      if (favorites.has(e.id)) favCount++;
    }
    return {
      modelOptions: Array.from(models).sort((a, b) => a.localeCompare(b)),
      ampOptions: Array.from(amps).sort((a, b) => a.localeCompare(b)),
      favoriteCount: favCount,
    };
  }, [entries, favorites]);

  const handleAddChip = (field: FilterField, value: string) => {
    setChips((prev) => {
      if (prev.some((c) => c.field === field && c.value === value)) return prev;
      return [...prev, { id: `${field}:${value}`, field, value, exclude: false }];
    });
    setPage(0);
  };

  const handleToggleChipExclude = (id: string) => {
    setChips((prev) => prev.map((c) => (c.id === id ? { ...c, exclude: !c.exclude } : c)));
    setPage(0);
  };

  const handleRemoveChip = (id: string) => {
    setChips((prev) => prev.filter((c) => c.id !== id));
    setPage(0);
  };

  const handleClearFilters = () => {
    setChips([]);
    setOnlyFavorites(false);
    onQueryChange('');
    setPage(0);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(0);
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const predicate = compilePatchFilter(query, chips, onlyFavorites);
    const base = entries.filter((e) => {
      if (onlySelected && !selectedSet.has(e.id)) return false;
      return predicate({
        name: e.name,
        bankLabel: e.bankLabel,
        category: e.category,
        sourceFile: e.sourceFile,
        dna: e.dna,
        isFavorite: favorites.has(e.id),
      });
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return base.sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name) * mult;
      if (sortKey === 'category') return a.category.localeCompare(b.category) * mult;
      return a.bankLabel.localeCompare(b.bankLabel, undefined, { numeric: true }) * mult;
    });
  }, [entries, onlySelected, selectedSet, query, chips, onlyFavorites, favorites, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const selectedEntries = useMemo(
    () => entries.filter((e) => selectedSet.has(e.id)),
    [entries, selectedSet]
  );

  const toggleSelect = (id: string, pageIdx: number, shiftKey: boolean) => {
    const absIdx = safePage * pageSize + pageIdx;
    if (shiftKey && lastCheckedIdxRef.current !== null) {
      const from = Math.min(lastCheckedIdxRef.current, absIdx);
      const to = Math.max(lastCheckedIdxRef.current, absIdx);
      const rangeIds = filtered.slice(from, to + 1).map((e) => e.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
    } else {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    }
    lastCheckedIdxRef.current = absIdx;
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-2.5 h-2.5 inline ml-0.5 text-cyan-400" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 inline ml-0.5 text-cyan-400" />
    );
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[#141821] border border-[#283040] rounded-xl text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
        <span className="text-xs font-medium">Loading Community library (~2,800 patches)…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[#141821] border border-red-500/30 rounded-xl text-red-300 p-6">
        <span className="text-xs">{error}</span>
        <button
          type="button"
          onClick={onRetryLoad}
          className="px-3 py-1.5 rounded-lg bg-[#1c222e] border border-[#323c50] text-[10px] font-bold uppercase text-white cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-2">
      {/* Advanced Search & Multi-Filter Chip Bar */}
      <div className="bg-[#141821] border border-[#283040] rounded-xl px-3.5 py-2 space-y-2 shrink-0">
        <PatchFilterBar
          query={query}
          onQueryChange={(q) => {
            onQueryChange(q);
            setPage(0);
          }}
          chips={chips}
          onAddChip={handleAddChip}
          onToggleChipExclude={handleToggleChipExclude}
          onRemoveChip={handleRemoveChip}
          onClearFilters={handleClearFilters}
          onlyFavorites={onlyFavorites}
          onToggleFavorites={() => {
            setOnlyFavorites((v) => !v);
            setPage(0);
          }}
          favoriteCount={favoriteCount}
          modelOptions={modelOptions}
          ampOptions={ampOptions}
          categoryOptions={categories}
        />

        {/* Selection & Bulk Actions Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#1f2634]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedIds((prev) =>
                  Array.from(new Set([...prev, ...pageItems.map((e) => e.id)]))
                )
              }
              className="px-2.5 py-1 rounded-md bg-[#0d1016] border border-[#2d374a] text-[10px] font-bold uppercase text-slate-300 hover:text-white cursor-pointer"
            >
              Select Page
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setOnlySelected(false);
              }}
              className="px-2.5 py-1 rounded-md bg-[#0d1016] border border-[#2d374a] text-[10px] font-bold uppercase text-slate-400 hover:text-white cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                setOnlySelected((v) => !v);
                setPage(0);
              }}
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
              Right-click for actions &middot; Double-click to preview
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedEntries.length === 0}
              onClick={() => onPromoteSelected(selectedEntries)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-[10px] font-bold uppercase text-cyan-200 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Add to My Library ({selectedEntries.length})
            </button>
            <button
              type="button"
              disabled={selectedEntries.length === 0}
              onClick={() => onExportSelectedG5l(selectedEntries)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold uppercase text-orange-300 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              Export .g5l ({selectedEntries.length})
            </button>
          </div>
        </div>
      </div>

      {/* Compact 8-Column Single-Line Community Table */}
      <div className="flex-1 min-h-0 overflow-auto bg-[#141821] border border-[#283040] rounded-xl">
        <table className="w-full min-w-[940px] table-fixed text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-[#11151d] border-b border-[#283040] text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <tr>
              <th className="py-2 px-1.5 w-14 text-center" />
              <th
                onClick={() => handleSort('slot')}
                className="py-2 px-1.5 w-[58px] text-center cursor-pointer hover:text-white select-none"
              >
                Slot{renderSortIcon('slot')}
              </th>
              <th
                onClick={() => handleSort('name')}
                className="py-2 px-1.5 w-[132px] text-left cursor-pointer hover:text-white select-none"
              >
                Name{renderSortIcon('name')}
              </th>
              <th className="py-2 px-1.5 w-[246px] text-center">Sources</th>
              <th className="py-2 px-1.5 w-[232px] text-center">AMP · MOD · MFX</th>
              <th className="py-2 px-1.5 w-[88px] text-center">FX</th>
              <th
                onClick={() => handleSort('category')}
                className="py-2 px-1.5 min-w-[110px] text-left cursor-pointer hover:text-white select-none"
              >
                Category{renderSortIcon('category')}
              </th>
              <th className="py-2 px-1.5 w-[84px] text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1f2634] text-xs">
            {pageItems.map((entry, idx) => {
              const isActive = entry.id === activePatchId;
              const checked = selectedSet.has(entry.id);
              const isFav = favorites.has(entry.id);
              const { dna } = entry;

              return (
                <tr
                  key={entry.id}
                  onDoubleClick={() => onAudition(entry)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    window.dispatchEvent(new Event('gr55:close-context-menus'));
                    setContextMenu({ x: e.clientX, y: e.clientY, entry });
                  }}
                  className={`transition ${
                    isActive
                      ? 'bg-cyan-500/10 text-white'
                      : checked
                        ? 'bg-orange-500/5 text-slate-100'
                        : 'text-slate-300 hover:bg-[#1a2130]'
                  }`}
                >
                  <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                    <div className="inline-flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => toggleSelect(entry.id, idx, e.shiftKey)}
                        className="text-slate-400 hover:text-cyan-300 cursor-pointer flex items-center"
                        title="Select (Shift+Click for range)"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-cyan-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(entry.id)}
                        className="text-slate-600 hover:text-amber-300 cursor-pointer flex items-center"
                        title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                    </div>
                  </td>
                  <td className="py-1.5 px-1.5 font-mono-num text-[10px] font-bold text-slate-400 text-center whitespace-nowrap">
                    {entry.bankLabel}
                  </td>
                  <td className="py-1.5 px-1.5 font-semibold text-left truncate whitespace-nowrap" title={entry.name}>
                    {entry.name}
                  </td>
                  <PatchDnaCells dna={dna} />
                  <td
                    className="py-1.5 px-1.5 text-left whitespace-nowrap truncate"
                    title={entry.sourceFile ? `${entry.category} · ${entry.sourceFile}` : entry.category}
                  >
                    <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold bg-[#0d1016] border border-[#2d374a] text-slate-300 truncate max-w-full">
                      {entry.category}
                    </span>
                  </td>
                  <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => onAudition(entry)}
                        className="p-1 rounded bg-[#0d1016] border border-[#283040] text-cyan-300 hover:bg-cyan-500/15 cursor-pointer"
                        title="Preview on GR-55"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditInStudio(entry)}
                        className="p-1 rounded bg-[#0d1016] border border-[#283040] text-orange-300 hover:bg-orange-500/15 cursor-pointer"
                        title="Open in Patch Editor"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveOneToLibrary(entry)}
                        className="p-1 rounded bg-[#0d1016] border border-[#283040] text-emerald-300 hover:bg-emerald-500/15 cursor-pointer"
                        title="Save to My Library"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {pageItems.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                  No community patches match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar with Per Page combobox */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#141821] border border-[#283040] rounded-xl text-[11px] text-slate-400 shrink-0">
        <span>
          Showing{' '}
          <strong className="text-slate-200">
            {filtered.length === 0 ? 0 : safePage * pageSize + 1}
          </strong>
          –
          <strong className="text-slate-200">
            {Math.min((safePage + 1) * pageSize, filtered.length)}
          </strong>{' '}
          of <strong className="text-slate-200">{filtered.length}</strong> patches
        </span>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#283040]">
            <span className="text-[10px] text-slate-400">Per page:</span>
            <StudioSelect
              value={pageSize}
              onValueChange={(v) => {
                setPageSize(Number(v));
                setPage(0);
              }}
              className="bg-[#0d1016] border border-[#2d374a] rounded-md px-2 py-0.5 text-[11px] font-mono-num text-white"
            >
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </StudioSelect>
          </div>

          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="p-1 rounded bg-[#0d1016] border border-[#2d374a] text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            title="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-num text-[10px] px-1.5 text-slate-300">
            {safePage + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="p-1 rounded bg-[#0d1016] border border-[#2d374a] text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            title="Next page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right-click Context Menu for Community patches (typed, zero `as never`) */}
      {contextMenu && (
        <PatchContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          patch={contextMenu.entry}
          copiedPatchName={null}
          onClose={() => setContextMenu(null)}
          onLoadAudition={onAudition}
          onOpenEditor={onEditInStudio}
          onCopy={onCopyCommunity}
          onPaste={() => {}}
          onWrite={onWriteCommunity}
          onSaveToManager={onSaveOneToLibrary}
          onExportSyx={onExportOneSyx}
        />
      )}
    </div>
  );
};
