import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  ExternalLink,
  FileOutput,
  FolderInput,
  HardDriveDownload,
  ListMusic,
  Play,
  RefreshCw,
  ScanSearch,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { SavedBlockPreset } from '../core/blockPresets';
import { CommunityPatchEntry } from '../core/communityLibrary';
import {
  FilterChip,
  FilterField,
  getPatchFavKey,
  matchesPatchFilters,
  SortDir,
  SortKey,
} from '../core/patchFilters';
import { extractPatchDna, getPatchDescKey, PatchDnaSummary } from '../core/patchMetadata';
import { MidiConnectionState } from '../core/webMidi';
import { BulkTransferState } from '../hooks/useBulkTransfer';
import { StudioSelect } from './StudioSelect';
import { BlockPresetsManagerTab } from './BlockPresetsManagerTab';
import { CommunityLibraryPanel } from './CommunityLibraryPanel';
import { PatchFilterBar } from './PatchFilterBar';
import { PatchContextMenu } from './PatchContextMenu';

type ManagerTab = 'user' | 'imported' | 'presets';
type LibrarySubTab = 'mine' | 'community';

interface PatchManagerViewProps {
  userPatches: GR55Patch[];
  importedPatches: GR55Patch[];
  activePatchId: string;
  midiState: MidiConnectionState;
  transfer: BulkTransferState;
  detailScanProgress: { current: number; total: number } | null;
  copiedPatchName: string | null;
  patchDescriptions: Record<string, string>;
  blockPresets: SavedBlockPreset[];
  communityEntries: CommunityPatchEntry[];
  communityCategories: string[];
  communityLoading: boolean;
  communityError: string | null;
  favorites: Set<string>;
  onToggleFavorite: (favKey: string) => void;
  onEnsureCommunityLoaded: () => void;
  onAuditionCommunity: (entry: CommunityPatchEntry) => void;
  onEditCommunityInStudio: (entry: CommunityPatchEntry) => void;
  onCopyCommunity: (entry: CommunityPatchEntry) => void;
  onWriteCommunity: (entry: CommunityPatchEntry) => void;
  onSaveCommunityToLibrary: (entry: CommunityPatchEntry) => void;
  onExportCommunitySyx: (entry: CommunityPatchEntry) => void;
  onPromoteCommunitySelected: (entries: CommunityPatchEntry[]) => void;
  onExportCommunityG5l: (entries: CommunityPatchEntry[]) => void;
  onAuditionPatch: (patch: GR55Patch) => void;
  onEditPatchInStudio: (patch: GR55Patch) => void;
  onInspectUserSlot: (userIndex: number) => Promise<void>;
  onRescanDetails: () => void;
  onCopyPatch: (patch: GR55Patch) => void;
  onPastePatch: (patch: GR55Patch) => void;
  onOpenWriteForPatch: (patch: GR55Patch) => void;
  onSaveToManager: (patch: GR55Patch) => void;
  onExportPatch: (patch: GR55Patch) => void;
  onExportG5l: (patches: GR55Patch[]) => void;
  onRemoveImportedPatch: (patchId: string) => void;
  onRemoveSelectedImported: (patchIds: string[]) => void;
  onDeleteAllImported: () => void;
  onSavePatchDescription: (patch: GR55Patch, description: string) => void;
  onRescanNames: () => void;
  onImportFile: (file: File) => void;
  onStartBackup: (slotIndices: number[]) => void;
  onStartRestore: (patches: GR55Patch[], destStartIndex: number) => void;
  onCancelTransfer: () => void;
  onRenameBlockPreset: (id: string, newName: string) => void;
  onDeleteBlockPreset: (id: string) => void;
  onDeleteSelectedBlockPresets: (ids: string[]) => void;
  onExportBlockPresets: (selectedIds?: string[]) => void;
  onImportBlockPresetsFile: (file: File) => void;
}

const slotLabel = (idx: number) =>
  `U${String(Math.floor(idx / 3) + 1).padStart(2, '0')}-${(idx % 3) + 1}`;

const FX_PILL_STYLES: Readonly<Record<string, string>> = {
  MFX: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
  MOD: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300',
  DLY: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
  REV: 'bg-purple-500/15 border-purple-500/35 text-purple-300',
  CHO: 'bg-blue-500/15 border-blue-500/35 text-blue-300',
  EQ: 'bg-yellow-500/15 border-yellow-500/35 text-yellow-300',
};

const FX_SHORT_META: Readonly<Record<string, { short: string; title: string }>> = {
  DLY: { short: 'DL', title: 'Delay' },
  REV: { short: 'RV', title: 'Reverb' },
  CHO: { short: 'CH', title: 'Chorus' },
  EQ: { short: 'EQ', title: 'Master EQ' },
};

export const PatchManagerView: React.FC<PatchManagerViewProps> = ({
  userPatches,
  importedPatches,
  activePatchId,
  midiState,
  transfer,
  detailScanProgress,
  copiedPatchName,
  patchDescriptions,
  blockPresets,
  communityEntries,
  communityCategories,
  communityLoading,
  communityError,
  favorites,
  onToggleFavorite,
  onEnsureCommunityLoaded,
  onAuditionCommunity,
  onEditCommunityInStudio,
  onCopyCommunity,
  onWriteCommunity,
  onSaveCommunityToLibrary,
  onExportCommunitySyx,
  onPromoteCommunitySelected,
  onExportCommunityG5l,
  onAuditionPatch,
  onEditPatchInStudio,
  onInspectUserSlot,
  onRescanDetails,
  onCopyPatch,
  onPastePatch,
  onOpenWriteForPatch,
  onSaveToManager,
  onExportPatch,
  onExportG5l,
  onRemoveImportedPatch,
  onRemoveSelectedImported,
  onDeleteAllImported,
  onSavePatchDescription,
  onRescanNames,
  onImportFile,
  onStartBackup,
  onStartRestore,
  onCancelTransfer,
  onRenameBlockPreset,
  onDeleteBlockPreset,
  onDeleteSelectedBlockPresets,
  onExportBlockPresets,
  onImportBlockPresetsFile,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ManagerTab>('user');
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('mine');
  const [chips, setChips] = useState<FilterChip[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('slot');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [onlySelected, setOnlySelected] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedImportedIds, setSelectedImportedIds] = useState<string[]>([]);
  const [selectedPresetIds, setSelectedPresetIds] = useState<string[]>([]);
  const [restoreStart, setRestoreStart] = useState(0);
  const [inspectingIdx, setInspectingIdx] = useState<number | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmDeleteSelG5l, setConfirmDeleteSelG5l] = useState(false);
  const [confirmDeleteRowId, setConfirmDeleteRowId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; patch: GR55Patch } | null>(
    null
  );

  const lastCheckedIdxRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const presetImportRef = useRef<HTMLInputElement>(null);

  const list = tab === 'user' ? userPatches : importedPatches;
  const selectedIds = tab === 'user' ? selectedUserIds : selectedImportedIds;
  const setSelectedIds = tab === 'user' ? setSelectedUserIds : setSelectedImportedIds;

  const dnaMap = useMemo(() => {
    const map = new Map<string, PatchDnaSummary>();
    for (const p of [...userPatches, ...importedPatches]) {
      const dna = extractPatchDna(p);
      if (dna) map.set(p.id, dna);
    }
    return map;
  }, [userPatches, importedPatches]);

  const { modelOptions, ampOptions, favoriteCount } = useMemo(() => {
    const models = new Set<string>();
    const amps = new Set<string>();
    let favCount = 0;
    for (const p of list) {
      const dna = dnaMap.get(p.id);
      if (dna?.hasModeling && dna.modelingShort) models.add(dna.modelingShort);
      if (dna?.hasAmp && dna.ampName) amps.add(dna.ampName);
      if (favorites.has(getPatchFavKey(p))) favCount++;
    }
    return {
      modelOptions: Array.from(models).sort((a, b) => a.localeCompare(b)),
      ampOptions: Array.from(amps).sort((a, b) => a.localeCompare(b)),
      favoriteCount: favCount,
    };
  }, [list, dnaMap, favorites]);

  const handleAddChip = (field: FilterField, value: string) => {
    setChips((prev) =>
      prev.some((c) => c.field === field && c.value === value)
        ? prev
        : [...prev, { id: `${field}:${value}`, field, value, exclude: false }]
    );
  };

  const handleToggleChipExclude = (id: string) => {
    setChips((prev) => prev.map((c) => (c.id === id ? { ...c, exclude: !c.exclude } : c)));
  };

  const handleRemoveChip = (id: string) => {
    setChips((prev) => prev.filter((c) => c.id !== id));
  };

  const handleClearFilters = () => {
    setChips([]);
    setOnlyFavorites(false);
    setQuery('');
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-2.5 h-2.5 inline ml-0.5 text-cyan-400" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 inline ml-0.5 text-cyan-400" />
    );
  };

  const filtered = useMemo(() => {
    const base = list.filter((p) => {
      if (onlySelected && !selectedIds.includes(p.id)) return false;
      return matchesPatchFilters(
        {
          name: p.name,
          bankLabel: p.bankLabel,
          note: patchDescriptions[getPatchDescKey(p)] ?? '',
          dna: dnaMap.get(p.id) ?? null,
          isFavorite: favorites.has(getPatchFavKey(p)),
        },
        query,
        chips,
        onlyFavorites
      );
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return base.sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name) * mult;
      return a.bankLabel.localeCompare(b.bankLabel) * mult;
    });
  }, [list, query, chips, onlyFavorites, onlySelected, selectedIds, patchDescriptions, dnaMap, favorites, sortKey, sortDir]);

  const isBusy = transfer.mode !== 'idle';
  const progressPct = transfer.total > 0 ? Math.round((transfer.current / transfer.total) * 100) : 0;

  const toggleSelectWithShift = (patchId: string, listIndex: number, shiftKey: boolean) => {
    if (shiftKey && lastCheckedIdxRef.current !== null && filtered.length > 0) {
      const from = Math.min(lastCheckedIdxRef.current, listIndex);
      const to = Math.max(lastCheckedIdxRef.current, listIndex);
      const rangeIds = filtered.slice(from, to + 1).map((p) => p.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
    } else {
      setSelectedIds((prev) =>
        prev.includes(patchId) ? prev.filter((x) => x !== patchId) : [...prev, patchId]
      );
    }
    lastCheckedIdxRef.current = listIndex;
  };

  const selectedUserPatches = useMemo(
    () => userPatches.filter((p) => selectedUserIds.includes(p.id)),
    [userPatches, selectedUserIds]
  );

  const selectedUserIndices = useMemo(
    () =>
      selectedUserPatches
        .filter((p) => typeof p.userIndex === 'number')
        .map((p) => p.userIndex!),
    [selectedUserPatches]
  );

  const selectedImportedPatches = useMemo(
    () => importedPatches.filter((p) => selectedImportedIds.includes(p.id)),
    [importedPatches, selectedImportedIds]
  );

  const handleInspect = async (userIndex: number) => {
    setInspectingIdx(userIndex);
    try {
      await onInspectUserSlot(userIndex);
    } finally {
      setInspectingIdx(null);
    }
  };

  const exportPresetCount =
    selectedPresetIds.length > 0 ? selectedPresetIds.length : blockPresets.length;

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-2.5">
      {/* Row 1: Fixed Title + Tabs (left) | Library Sub-tab Switcher (center) | Actions (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#283040] shrink-0">
        <div className={`flex flex-wrap items-center gap-2.5 min-w-0 ${tab === 'imported' ? 'flex-1' : ''}`}>
          <div className="flex items-center gap-2 shrink-0">
            <ListMusic className="w-4 h-4 text-orange-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white">
              Patch Manager
            </h2>
          </div>

          <div className="flex bg-[#0d1016] border border-[#283040] rounded-lg p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('user');
                setOnlySelected(false);
                setConfirmDeleteAll(false);
                setConfirmDeleteSelG5l(false);
                lastCheckedIdxRef.current = null;
              }}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                tab === 'user' ? 'bg-orange-500/20 text-orange-300' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              User ({userPatches.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('imported');
                setOnlySelected(false);
                setConfirmDeleteAll(false);
                setConfirmDeleteSelG5l(false);
                lastCheckedIdxRef.current = null;
                if (librarySubTab === 'community') onEnsureCommunityLoaded();
              }}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                tab === 'imported' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Library ({importedPatches.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('presets');
                setConfirmDeleteAll(false);
                setConfirmDeleteSelG5l(false);
              }}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                tab === 'presets' ? 'bg-purple-500/20 text-purple-300' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Presets ({blockPresets.length})
            </button>
          </div>
        </div>

        {tab === 'imported' && (
          <div className="flex items-center justify-center shrink-0">
            <div className="flex items-center gap-0.5 bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => {
                  setLibrarySubTab('mine');
                  setOnlySelected(false);
                }}
                className={`px-3 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                  librarySubTab === 'mine'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                My Library ({importedPatches.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLibrarySubTab('community');
                  setOnlySelected(false);
                  onEnsureCommunityLoaded();
                }}
                className={`px-3 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                  librarySubTab === 'community'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Community{communityEntries.length > 0 ? ` (${communityEntries.length})` : ''}
              </button>
            </div>
          </div>
        )}

        {/* Right: Consistent action bar for every tab */}
        <div className={`flex flex-wrap items-center justify-end gap-2 ${tab === 'imported' ? 'flex-1 min-w-0' : 'shrink-0'}`}>
          {tab === 'user' && (
            <>
              {midiState.connected && (
                <>
                  <button
                    type="button"
                    onClick={onRescanNames}
                    disabled={midiState.scanningNames || isBusy}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-[10px] font-bold uppercase text-cyan-300 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${midiState.scanningNames ? 'animate-spin' : ''}`} />
                    {midiState.scanningNames ? `${midiState.scanProgress}%` : 'Rescan Names'}
                  </button>
                  <button
                    type="button"
                    onClick={onRescanDetails}
                    disabled={Boolean(detailScanProgress) || isBusy}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase text-cyan-300 cursor-pointer disabled:opacity-50"
                    title="Read full tone/amp/FX DNA for all 297 User patches"
                  >
                    <ScanSearch className="w-3 h-3" />
                    {detailScanProgress
                      ? `${detailScanProgress.current}/${detailScanProgress.total}`
                      : 'Rescan Details'}
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={selectedUserPatches.length !== 1}
                title={
                  selectedUserPatches.length === 1
                    ? `Export ${selectedUserPatches[0].bankLabel} as single .syx`
                    : 'Select exactly 1 patch to export .syx (use Backup .g5l for multiple)'
                }
                onClick={() => {
                  if (selectedUserPatches.length === 1) onExportPatch(selectedUserPatches[0]);
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase text-slate-200 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <FileOutput className="w-3.5 h-3.5" />
                Export .syx
              </button>
              <button
                type="button"
                disabled={!midiState.connected || isBusy || selectedUserIndices.length === 0}
                onClick={() => onStartBackup(selectedUserIndices)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold uppercase text-orange-300 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                Backup .g5l ({selectedUserIndices.length})
              </button>
            </>
          )}

          {tab === 'imported' && librarySubTab === 'mine' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".g5l,.syx,.mid"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportFile(file);
                    setSelectedImportedIds([]);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase text-slate-200 cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5 text-cyan-300" />
                Import .g5l / .syx / .mid
              </button>

              <button
                type="button"
                disabled={selectedImportedPatches.length === 0}
                onClick={() => onExportG5l(selectedImportedPatches)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold uppercase text-orange-300 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                title="Export selected Library patches to a .g5l file"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                Export .g5l ({selectedImportedPatches.length})
              </button>

              {importedPatches.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll((v) => !v)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d1016] hover:bg-red-500/15 border border-[#2d374a] hover:border-red-500/40 text-[10px] font-bold uppercase text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete All
                  </button>
                  {confirmDeleteAll && (
                    <div className="absolute right-0 top-full mt-1 z-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161b26] border border-red-500/50 shadow-xl whitespace-nowrap">
                      <span className="text-[10px] font-bold uppercase text-red-300">
                        Delete all {importedPatches.length}?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteAllImported();
                          setSelectedImportedIds([]);
                          setConfirmDeleteAll(false);
                        }}
                        className="p-0.5 rounded bg-red-500/30 text-red-100 cursor-pointer"
                        title="Confirm delete all"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAll(false)}
                        className="p-0.5 rounded bg-[#0d1016] text-slate-300 cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'presets' && (
            <>
              <input
                ref={presetImportRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBlockPresetsFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => presetImportRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase text-slate-200 cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5 text-cyan-300" />
                Import .json
              </button>
              <button
                type="button"
                disabled={blockPresets.length === 0}
                onClick={() =>
                  onExportBlockPresets(selectedPresetIds.length > 0 ? selectedPresetIds : undefined)
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold uppercase text-orange-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <FileOutput className="w-3.5 h-3.5" />
                Export .json ({exportPresetCount})
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'presets' ? (
        <BlockPresetsManagerTab
          presets={blockPresets}
          selectedIds={selectedPresetIds}
          query={query}
          onQueryChange={setQuery}
          favorites={favorites}
          onToggleFavorite={onToggleFavorite}
          onChangeSelectedIds={setSelectedPresetIds}
          onRenamePreset={onRenameBlockPreset}
          onDeletePreset={onDeleteBlockPreset}
          onDeleteSelected={onDeleteSelectedBlockPresets}
        />
      ) : (
        <>
          {tab === 'imported' && librarySubTab === 'community' ? (
            <CommunityLibraryPanel
              entries={communityEntries}
              categories={communityCategories}
              loading={communityLoading}
              error={communityError}
              activePatchId={activePatchId}
              query={query}
              onQueryChange={setQuery}
              favorites={favorites}
              onToggleFavorite={onToggleFavorite}
              onRetryLoad={onEnsureCommunityLoaded}
              onAudition={onAuditionCommunity}
              onEditInStudio={onEditCommunityInStudio}
              onCopyCommunity={onCopyCommunity}
              onWriteCommunity={onWriteCommunity}
              onSaveOneToLibrary={onSaveCommunityToLibrary}
              onExportOneSyx={onExportCommunitySyx}
              onPromoteSelected={onPromoteCommunitySelected}
              onExportSelectedG5l={onExportCommunityG5l}
            />
          ) : (
            <>
          {/* Row 2: Advanced Filter Bar + Selection Toolbar */}
          <div className="bg-[#141821] border border-[#283040] rounded-xl px-3.5 py-2 space-y-2 shrink-0">
            <PatchFilterBar
              query={query}
              onQueryChange={setQuery}
              chips={chips}
              onAddChip={handleAddChip}
              onToggleChipExclude={handleToggleChipExclude}
              onRemoveChip={handleRemoveChip}
              onClearFilters={handleClearFilters}
              onlyFavorites={onlyFavorites}
              onToggleFavorites={() => setOnlyFavorites((v) => !v)}
              favoriteCount={favoriteCount}
              modelOptions={modelOptions}
              ampOptions={ampOptions}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1.5 border-t border-[#1f2634]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(tab === 'user' ? userPatches.map((p) => p.id) : importedPatches.map((p) => p.id))
                }
                className="px-2.5 py-1 rounded-md bg-[#0d1016] border border-[#2d374a] text-[10px] font-bold uppercase text-slate-300 hover:text-white cursor-pointer"
              >
                {tab === 'user' ? 'All 297' : 'Select All'}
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
                Shift+Click for range &middot; Double-click row to load
              </span>
            </div>

            {tab === 'imported' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    disabled={selectedImportedPatches.length === 0}
                    onClick={() => setConfirmDeleteSelG5l((v) => !v)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d1016] hover:bg-red-500/15 border border-[#2d374a] hover:border-red-500/40 text-[10px] font-bold uppercase text-red-300 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete Selected ({selectedImportedPatches.length})
                  </button>
                  {confirmDeleteSelG5l && selectedImportedPatches.length > 0 && (
                    <div className="absolute right-0 top-full mt-1 z-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161b26] border border-red-500/50 shadow-xl whitespace-nowrap">
                      <span className="text-[10px] font-bold uppercase text-red-300">
                        Delete {selectedImportedPatches.length}?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveSelectedImported(selectedImportedIds);
                          setSelectedImportedIds([]);
                          setOnlySelected(false);
                          setConfirmDeleteSelG5l(false);
                        }}
                        className="p-0.5 rounded bg-red-500/30 text-red-100 cursor-pointer"
                        title="Confirm delete"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSelG5l(false)}
                        className="p-0.5 rounded bg-[#0d1016] text-slate-300 cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                <span className="text-[10px] text-slate-500">Restore to:</span>
                <StudioSelect
                  value={restoreStart}
                  onValueChange={(v) => setRestoreStart(Number(v))}
                  className="bg-[#0d1016] border border-[#2d374a] rounded-md px-2 py-1 text-[11px] font-mono-num text-white"
                >
                  {userPatches.map((p, idx) => (
                    <option key={p.id} value={idx}>
                      {slotLabel(idx)} — {p.name}
                    </option>
                  ))}
                </StudioSelect>
                <button
                  type="button"
                  disabled={!midiState.connected || isBusy || selectedImportedPatches.length === 0}
                  onClick={() => onStartRestore(selectedImportedPatches, restoreStart)}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-[10px] font-bold uppercase text-cyan-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <FileOutput className="w-3.5 h-3.5" />
                  Restore Selected ({selectedImportedPatches.length})
                </button>
              </div>
            )}
            </div>
          </div>

          {isBusy && (
            <div className="bg-[#141821] border border-cyan-500/35 rounded-xl px-4 py-2 flex items-center gap-3 shrink-0">
              <div className="flex-1 space-y-1">
                <div className="flex justify-between text-[10px] font-mono-num">
                  <span className="text-cyan-300 uppercase font-bold">
                    {transfer.mode === 'backup' ? 'Backing up' : 'Restoring'} {transfer.label}
                  </span>
                  <span className="text-slate-300">
                    {transfer.current}/{transfer.total} ({progressPct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#0d1016] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-orange-500 transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={onCancelTransfer}
                className="p-1 rounded bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 cursor-pointer"
                title="Cancel transfer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Compact 8-Column Patch Table (strict single-line rows, identical widths for USER & G5L) */}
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
                  <th className="py-2 px-1.5 min-w-[110px] text-left">Notes</th>
                  <th className="py-2 px-1.5 w-[78px] text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2634] text-xs">
                {filtered.map((p, idx) => {
                  const isActive = p.id === activePatchId;
                  const checked = selectedIds.includes(p.id);
                  const dna = dnaMap.get(p.id);
                  const desc = patchDescriptions[getPatchDescKey(p)] ?? '';
                  const isConfirmingRowDel = confirmDeleteRowId === p.id;
                  const hasAnySource = Boolean(
                    dna &&
                      (dna.hasPcm1 ||
                        dna.hasPcm2 ||
                        dna.hasModeling ||
                        dna.hasNormalPu ||
                        dna.hasAltTuning)
                  );
                  const hasAnyMainBlock = Boolean(
                    dna && (dna.hasAmp || dna.hasMod || dna.hasMfx)
                  );
                  return (
                    <tr
                      key={p.id}
                      onDoubleClick={() => onAuditionPatch(p)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        window.dispatchEvent(new Event('gr55:close-context-menus'));
                        setContextMenu({ x: e.clientX, y: e.clientY, patch: p });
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
                            onClick={(e) => toggleSelectWithShift(p.id, idx, e.shiftKey)}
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
                            onClick={() => onToggleFavorite(getPatchFavKey(p))}
                            className="text-slate-600 hover:text-amber-300 cursor-pointer flex items-center"
                            title={
                              favorites.has(getPatchFavKey(p))
                                ? 'Remove from Favorites'
                                : 'Add to Favorites'
                            }
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                favorites.has(getPatchFavKey(p))
                                  ? 'fill-amber-400 text-amber-400'
                                  : ''
                              }`}
                            />
                          </button>
                        </div>
                      </td>
                      <td className="py-1.5 px-1.5 font-mono-num text-[10px] font-bold text-orange-400 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <span>{p.bankLabel}</span>
                          {isActive && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                              title="Currently loaded"
                            />
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-1.5 font-semibold text-left truncate whitespace-nowrap" title={p.name}>
                        {p.name}
                      </td>
                      {dna ? (
                        <>
                          {/* Sources: strict order PCM1 -> PCM2 -> MODELING -> PU -> ALT */}
                          <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                            {hasAnySource ? (
                              <div className="flex flex-nowrap items-center justify-center gap-1 min-w-0">
                                {dna.hasPcm1 && (
                                  <span
                                    title={`PCM 1: ${dna.pcm1Name}`}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 min-w-0 shrink truncate"
                                  >
                                    {dna.pcm1Short}
                                  </span>
                                )}
                                {dna.hasPcm2 && (
                                  <span
                                    title={`PCM 2: ${dna.pcm2Name}`}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-purple-500/15 border border-purple-500/30 text-purple-300 min-w-0 shrink truncate"
                                  >
                                    {dna.pcm2Short}
                                  </span>
                                )}
                                {dna.hasModeling && (
                                  <span
                                    title={`Modeling: ${dna.modelingLabel}`}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-orange-500/15 border border-orange-500/30 text-orange-300 min-w-0 shrink truncate"
                                  >
                                    {dna.modelingShort}
                                  </span>
                                )}
                                {dna.hasNormalPu && (
                                  <span
                                    title="Normal Pickup ON"
                                    className="px-1 py-0.5 rounded text-[8px] font-bold bg-yellow-500/15 border border-yellow-500/30 text-yellow-300 shrink-0"
                                  >
                                    PU
                                  </span>
                                )}
                                {dna.hasAltTuning && (
                                  <span
                                    title={`Alt Tuning: ${dna.altTuningName}`}
                                    className="px-1.5 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 text-[9px] font-bold shrink-0"
                                  >
                                    {dna.altTuningName}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-600">—</span>
                            )}
                          </td>
                          {/* AMP · MOD · MFX: strict order AMP -> MOD -> MFX */}
                          <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                            {hasAnyMainBlock ? (
                              <div className="flex flex-nowrap items-center justify-center gap-1 min-w-0">
                                {dna.hasAmp && (
                                  <span
                                    title={`AMP: ${dna.ampName}`}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-orange-500/15 border border-orange-500/35 text-orange-200 min-w-0 shrink truncate"
                                  >
                                    {dna.ampName}
                                  </span>
                                )}
                                {dna.hasMod && (
                                  <span
                                    title={`MOD: ${dna.modName}`}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 min-w-0 shrink truncate"
                                  >
                                    {dna.modName}
                                  </span>
                                )}
                                {dna.hasMfx && (
                                  <span
                                    title={`MFX: ${dna.mfxName}`}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-amber-500/15 border border-amber-500/35 text-amber-300 min-w-0 shrink truncate"
                                  >
                                    {dna.mfxName}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-600">—</span>
                            )}
                          </td>
                          {/* FX: strict order DL -> RV -> CH -> EQ */}
                          <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                            {dna.fxTags.length > 0 ? (
                              <div className="flex flex-nowrap items-center justify-center gap-0.5">
                                {dna.fxTags.map((tag) => {
                                  const fxMeta = FX_SHORT_META[tag];
                                  return (
                                    <span
                                      key={tag}
                                      title={fxMeta?.title ?? tag}
                                      className={`px-1 py-0.5 rounded border text-[8px] font-bold uppercase shrink-0 ${
                                        FX_PILL_STYLES[tag] ?? 'bg-slate-800 border-slate-700 text-slate-300'
                                      }`}
                                    >
                                      {fxMeta?.short ?? tag}
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-600">—</span>
                            )}
                          </td>
                        </>
                      ) : (
                        <td colSpan={3} className="py-1.5 px-1.5 text-center whitespace-nowrap">
                          {tab === 'user' && midiState.connected && typeof p.userIndex === 'number' ? (
                            <button
                              type="button"
                              disabled={inspectingIdx !== null}
                              onClick={() => handleInspect(p.userIndex!)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0d1016] border border-[#2d374a] text-[9px] font-bold text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 disabled:opacity-40 cursor-pointer"
                              title="Read details silently without changing the sound on GR-55"
                            >
                              <ScanSearch className="w-3 h-3" />
                              {inspectingIdx === p.userIndex ? 'Reading…' : 'Inspect'}
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-600">—</span>
                          )}
                        </td>
                      )}
                      <td className="py-1.5 px-1.5 text-left whitespace-nowrap">
                        <input
                          type="text"
                          defaultValue={desc}
                          key={`${p.id}-${desc}`}
                          maxLength={120}
                          placeholder="Add note..."
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val !== desc) onSavePatchDescription(p, val);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          className="w-full bg-transparent hover:bg-[#0d1016] focus:bg-[#0d1016] border border-transparent focus:border-cyan-500/50 rounded px-1.5 py-0.5 text-[11px] text-slate-300 placeholder:text-slate-600 focus:outline-none truncate"
                        />
                      </td>
                      <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1 relative">
                          <button
                            type="button"
                            onClick={() => onAuditionPatch(p)}
                            className="p-1 rounded bg-[#0d1016] border border-[#283040] text-cyan-300 hover:bg-cyan-500/15 cursor-pointer"
                            title="Load / Audition on GR-55"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditPatchInStudio(p)}
                            className="p-1 rounded bg-[#0d1016] border border-[#283040] text-orange-300 hover:bg-orange-500/15 cursor-pointer"
                            title="Open in Patch Editor"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                          {tab === 'imported' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteRowId(isConfirmingRowDel ? null : p.id)
                                }
                                className="p-1 rounded bg-[#0d1016] border border-[#283040] text-red-300 hover:bg-red-500/15 cursor-pointer"
                                title="Remove from list"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                              {isConfirmingRowDel && (
                                <div className="absolute right-0 top-full mt-1 z-50 flex items-center gap-1 px-2 py-1 rounded-lg bg-[#161b26] border border-red-500/50 shadow-xl whitespace-nowrap">
                                  <span className="text-[9px] font-bold text-red-300 uppercase">
                                    Remove?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onRemoveImportedPatch(p.id);
                                      setSelectedImportedIds((prev) =>
                                        prev.filter((id) => id !== p.id)
                                      );
                                      setConfirmDeleteRowId(null);
                                    }}
                                    className="p-0.5 rounded bg-red-500/25 border border-red-500/50 text-red-100 cursor-pointer"
                                    title="Confirm remove"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteRowId(null)}
                                    className="p-0.5 rounded bg-[#0d1016] border border-[#283040] text-slate-400 cursor-pointer"
                                    title="Cancel"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                      {tab === 'imported' && importedPatches.length === 0
                        ? 'Your personal library is empty. Import a .g5l / .syx file or add patches from Community.'
                        : 'No patches match the current filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
            </>
          )}
        </>
      )}

      {/* Right-Click Context Menu (unified) */}
      {contextMenu && (
        <PatchContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          patch={contextMenu.patch}
          copiedPatchName={copiedPatchName}
          canRemove={tab === 'imported'}
          onClose={() => setContextMenu(null)}
          onLoadAudition={onAuditionPatch}
          onOpenEditor={onEditPatchInStudio}
          onCopy={onCopyPatch}
          onPaste={onPastePatch}
          onWrite={onOpenWriteForPatch}
          onSaveToManager={onSaveToManager}
          onExportSyx={onExportPatch}
          onRemove={(patch) => {
            onRemoveImportedPatch(patch.id);
            setSelectedImportedIds((prev) => prev.filter((id) => id !== patch.id));
          }}
        />
      )}
    </div>
  );
};
