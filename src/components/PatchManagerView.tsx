import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  CheckSquare,
  Download,
  ExternalLink,
  ListMusic,
  Play,
  RefreshCw,
  ScanSearch,
  Square,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { SavedBlockPreset, PresettableBlockId } from '../core/blockPresets';
import { CommunityPatchEntry } from '../core/communityLibrary';
import {
  compilePatchFilter,
  FilterChip,
  FilterField,
  getPatchFavKey,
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
import { PatchDnaCells } from './PatchDnaCells';
import { ExportPatchButton } from './ExportPatchButton';
import { ConfirmModal } from './ConfirmModal';

type ManagerTab = 'mine' | 'community' | 'user' | 'presets';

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
  onImportBlockFromPatch?: (
    patch: GR55Patch,
    sourceBlock: PresettableBlockId,
    targetBlock: PresettableBlockId
  ) => void;
  onImportBlockFromCommunity?: (
    entry: CommunityPatchEntry,
    sourceBlock: PresettableBlockId,
    targetBlock: PresettableBlockId
  ) => void;
  onOpenWriteForPatch: (patch: GR55Patch) => void;
  onSaveToManager: (patch: GR55Patch) => void;
  onExportPatch: (patch: GR55Patch) => void;
  onExportLiveUserSyx: (userIndex: number) => void;
  onExportG5l: (patches: GR55Patch[]) => void;
  onParsePatchFileForRestore: (file: File) => Promise<{ fileName: string; patches: GR55Patch[] } | null>;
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
  onImportBlockFromPatch,
  onImportBlockFromCommunity,
  onOpenWriteForPatch,
  onSaveToManager,
  onExportPatch,
  onExportLiveUserSyx,
  onExportG5l,
  onParsePatchFileForRestore,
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
  const [tab, setTab] = useState<ManagerTab>('mine');
  const [chips, setChips] = useState<FilterChip[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('slot');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [onlySelected, setOnlySelected] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedImportedIds, setSelectedImportedIds] = useState<string[]>([]);
  const [selectedCommunityIds, setSelectedCommunityIds] = useState<string[]>([]);
  const [selectedPresetIds, setSelectedPresetIds] = useState<string[]>([]);
  const [restoreStart, setRestoreStart] = useState(0);
  const [inspectingIdx, setInspectingIdx] = useState<number | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmDeleteSelG5l, setConfirmDeleteSelG5l] = useState(false);
  const [confirmDeleteRowId, setConfirmDeleteRowId] = useState<string | null>(null);
  const [pendingUserImportRestore, setPendingUserImportRestore] = useState<{
    fileName: string;
    patches: GR55Patch[];
    destSlot: number;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; patch: GR55Patch } | null>(
    null
  );

  const lastCheckedIdxRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const userRestoreFileRef = useRef<HTMLInputElement>(null);
  const presetImportRef = useRef<HTMLInputElement>(null);

  const list = tab === 'user' ? userPatches : importedPatches;
  const selectedIds = tab === 'user' ? selectedUserIds : selectedImportedIds;
  const setSelectedIds = tab === 'user' ? setSelectedUserIds : setSelectedImportedIds;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedUserSet = useMemo(() => new Set(selectedUserIds), [selectedUserIds]);
  const selectedImportedSet = useMemo(() => new Set(selectedImportedIds), [selectedImportedIds]);
  const selectedCommunitySet = useMemo(() => new Set(selectedCommunityIds), [selectedCommunityIds]);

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
    const predicate = compilePatchFilter(query, chips, onlyFavorites);
    const base = list.filter((p) => {
      if (onlySelected && !selectedSet.has(p.id)) return false;
      return predicate({
        name: p.name,
        bankLabel: p.bankLabel,
        note: patchDescriptions[getPatchDescKey(p)] ?? '',
        dna: dnaMap.get(p.id) ?? null,
        isFavorite: favorites.has(getPatchFavKey(p)),
      });
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return base.sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name) * mult;
      return a.bankLabel.localeCompare(b.bankLabel, undefined, { numeric: true }) * mult;
    });
  }, [list, query, chips, onlyFavorites, onlySelected, selectedSet, patchDescriptions, dnaMap, favorites, sortKey, sortDir]);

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
    () => userPatches.filter((p) => selectedUserSet.has(p.id)),
    [userPatches, selectedUserSet]
  );

  const selectedUserIndices = useMemo(
    () =>
      selectedUserPatches
        .filter((p) => typeof p.userIndex === 'number')
        .map((p) => p.userIndex!),
    [selectedUserPatches]
  );

  const selectedImportedPatches = useMemo(
    () => importedPatches.filter((p) => selectedImportedSet.has(p.id)),
    [importedPatches, selectedImportedSet]
  );

  const selectedCommunityEntries = useMemo(
    () => communityEntries.filter((e) => selectedCommunitySet.has(e.id)),
    [communityEntries, selectedCommunitySet]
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
      {/* Row 1: Fixed Title + 4 Unified Tabs (left) | Consistent Import/Export Actions (far right) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#283040] shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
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
                setTab('mine');
                setOnlySelected(false);
                lastCheckedIdxRef.current = null;
              }}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                tab === 'mine' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              My Library ({importedPatches.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('community');
                setOnlySelected(false);
                lastCheckedIdxRef.current = null;
                onEnsureCommunityLoaded();
              }}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                tab === 'community' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Community{communityEntries.length > 0 ? ` (${communityEntries.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('presets');
                setOnlySelected(false);
              }}
              className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                tab === 'presets' ? 'bg-purple-500/20 text-purple-300' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Presets ({blockPresets.length})
            </button>
          </div>
        </div>

        {/* Right: IMPORT & EXPORT ALWAYS anchored at the far right */}
        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          {tab === 'mine' && (
            <>
              {importedPatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAll(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d1016] hover:bg-red-500/15 border border-[#2d374a] hover:border-red-500/40 text-[10px] font-bold uppercase text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete All
                </button>
              )}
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
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer"
                title="Import .g5l, .syx, or .mid patch files"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300" />
                Import
              </button>
              <ExportPatchButton
                count={selectedImportedPatches.length}
                disabled={selectedImportedPatches.length === 0}
                onExportG5l={() => onExportG5l(selectedImportedPatches)}
                onExportSyx={() => {
                  if (selectedImportedPatches[0]) onExportPatch(selectedImportedPatches[0]);
                }}
              />
            </>
          )}

          {tab === 'community' && (
            <>
              <button
                type="button"
                disabled={selectedCommunityEntries.length === 0}
                onClick={() => onPromoteCommunitySelected(selectedCommunityEntries)}
                className="flex items-center justify-center min-w-[172px] font-mono-num gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-[10px] font-bold uppercase tracking-wider text-cyan-200 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Add to My Library ({selectedCommunityEntries.length})
              </button>
              <ExportPatchButton
                count={selectedCommunityEntries.length}
                disabled={selectedCommunityEntries.length === 0}
                onExportG5l={() => onExportCommunityG5l(selectedCommunityEntries)}
                onExportSyx={() => {
                  if (selectedCommunityEntries[0]) onExportCommunitySyx(selectedCommunityEntries[0]);
                }}
              />
            </>
          )}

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
              <input
                ref={userRestoreFileRef}
                type="file"
                accept=".g5l,.syx,.mid"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void onParsePatchFileForRestore(file).then((parsed) => {
                      if (!parsed || parsed.patches.length === 0) return;
                      const defaultDest =
                        selectedUserIndices.length > 0 ? Math.min(...selectedUserIndices) : 0;
                      setPendingUserImportRestore({
                        fileName: parsed.fileName,
                        patches: parsed.patches,
                        destSlot: defaultDest,
                      });
                    });
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => userRestoreFileRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                title="Import a .g5l, .syx, or .mid file to restore into GR-55 User slots"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300" />
                Import
              </button>
              <ExportPatchButton
                count={selectedUserIndices.length}
                disabled={
                  isBusy ||
                  selectedUserIndices.length === 0 ||
                  (!midiState.connected &&
                    !selectedUserPatches.every((p) => p.rawSyx && p.rawSyx.length >= 1333))
                }
                onExportG5l={() => {
                  if (midiState.connected) onStartBackup(selectedUserIndices);
                  else onExportG5l(selectedUserPatches);
                }}
                onExportSyx={() => {
                  const one = selectedUserPatches[0];
                  if (!one) return;
                  if (one.rawSyx && one.rawSyx.length >= 1333) {
                    onExportPatch(one);
                  } else if (midiState.connected && typeof one.userIndex === 'number') {
                    onExportLiveUserSyx(one.userIndex);
                  }
                }}
              />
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
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer"
                title="Import block presets (.json)"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300" />
                Import
              </button>
              <button
                type="button"
                disabled={blockPresets.length === 0}
                onClick={() =>
                  onExportBlockPresets(selectedPresetIds.length > 0 ? selectedPresetIds : undefined)
                }
                className="flex items-center justify-center min-w-[116px] gap-1.5 px-2.5 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold uppercase tracking-wider text-orange-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums"
                title="Export block presets (.json)"
              >
                <Upload className="w-3.5 h-3.5" />
                Export ({exportPresetCount})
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
          {tab === 'community' ? (
            <CommunityLibraryPanel
              entries={communityEntries}
              categories={communityCategories}
              loading={communityLoading}
              error={communityError}
              activePatchId={activePatchId}
              query={query}
              onQueryChange={setQuery}
              favorites={favorites}
              selectedIds={selectedCommunityIds}
              onChangeSelectedIds={setSelectedCommunityIds}
              onToggleFavorite={onToggleFavorite}
              onRetryLoad={onEnsureCommunityLoaded}
              onAudition={onAuditionCommunity}
              onEditInStudio={onEditCommunityInStudio}
              onCopyCommunity={onCopyCommunity}
              onWriteCommunity={onWriteCommunity}
              onSaveOneToLibrary={onSaveCommunityToLibrary}
              onExportOneG5l={(entry) => onExportCommunityG5l([entry])}
              onExportOneSyx={onExportCommunitySyx}
              onImportBlockFromCommunity={onImportBlockFromCommunity}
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

            {tab === 'mine' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={selectedImportedPatches.length === 0}
                  onClick={() => setConfirmDeleteSelG5l(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d1016] hover:bg-red-500/15 border border-[#2d374a] hover:border-red-500/40 text-[10px] font-bold uppercase text-red-300 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete Selected ({selectedImportedPatches.length})
                </button>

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
                  <Upload className="w-3.5 h-3.5" />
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
                  const checked = selectedSet.has(p.id);
                  const dna = dnaMap.get(p.id);
                  const desc = patchDescriptions[getPatchDescKey(p)] ?? '';
                  const isConfirmingRowDel = confirmDeleteRowId === p.id;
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
                        <PatchDnaCells dna={dna} />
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
                          key={p.id}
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
                          {tab === 'mine' && (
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
                      {tab === 'mine' && importedPatches.length === 0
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
          canRemove={tab === 'mine'}
          onClose={() => setContextMenu(null)}
          onLoadAudition={onAuditionPatch}
          onOpenEditor={onEditPatchInStudio}
          onCopy={onCopyPatch}
          onPaste={onPastePatch}
          onImportBlock={onImportBlockFromPatch}
          onWrite={onOpenWriteForPatch}
          onSaveToManager={onSaveToManager}
          onExportG5l={(patch) => onExportG5l([patch])}
          onExportSyx={onExportPatch}
          onRemove={(patch) => {
            onRemoveImportedPatch(patch.id);
            setSelectedImportedIds((prev) => prev.filter((id) => id !== patch.id));
          }}
        />
      )}

      {confirmDeleteAll && (
        <ConfirmModal
          title="Delete All Library Patches"
          message={`Delete all ${importedPatches.length} patch(es) from My Library? Your GR-55 memory will not be affected.`}
          confirmLabel="Delete All"
          tone="danger"
          onConfirm={() => {
            onDeleteAllImported();
            setSelectedImportedIds([]);
          }}
          onClose={() => setConfirmDeleteAll(false)}
        />
      )}

      {confirmDeleteSelG5l && selectedImportedPatches.length > 0 && (
        <ConfirmModal
          title="Delete Selected Patches"
          message={`Delete ${selectedImportedPatches.length} selected patch(es) from My Library? Your GR-55 memory will not be affected.`}
          confirmLabel="Delete Selected"
          tone="danger"
          onConfirm={() => {
            onRemoveSelectedImported(selectedImportedIds);
            setSelectedImportedIds([]);
            setOnlySelected(false);
          }}
          onClose={() => setConfirmDeleteSelG5l(false)}
        />
      )}

      {pendingUserImportRestore && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setPendingUserImportRestore(null)}
        >
          <div
            className="w-full max-w-md bg-[#141821] border border-amber-500/40 rounded-2xl shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                Import to GR-55 User Slots
              </h3>
              <button
                type="button"
                onClick={() => setPendingUserImportRestore(null)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Ready to write <strong className="text-cyan-300">{pendingUserImportRestore.patches.length}</strong>{' '}
              patch(es) from <strong className="text-white">{pendingUserImportRestore.fileName}</strong>{' '}
              directly to GR-55 User memory. Automatic Safety Snapshots will be captured first.
            </p>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                Start Destination Slot
              </label>
              <StudioSelect
                value={pendingUserImportRestore.destSlot}
                onValueChange={(v) =>
                  setPendingUserImportRestore((curr) =>
                    curr ? { ...curr, destSlot: Number(v) } : null
                  )
                }
                className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-mono-num text-white"
              >
                {userPatches.map((p, idx) => (
                  <option key={p.id} value={idx}>
                    {slotLabel(idx)} — {p.name}
                  </option>
                ))}
              </StudioSelect>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingUserImportRestore(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!midiState.connected}
                onClick={() => {
                  const req = pendingUserImportRestore;
                  setPendingUserImportRestore(null);
                  onStartRestore(req.patches, req.destSlot);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {midiState.connected ? 'Restore to GR-55' : 'Connect GR-55 First'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
