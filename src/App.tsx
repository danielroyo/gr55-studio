import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  RotateCcw,
  RotateCw,
  Save,
  SlidersHorizontal,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import {
  arePatchBytesEqual,
  BottomSectionId,
  createDefaultPatch,
  EditorTabId,
  extractChangedBlockFrames,
  GR55Patch,
  INITIAL_PRESET_PATCHES,
  INITIAL_USER_PATCHES,
  LineRoute,
  MidiFrame,
  patchFromRawSyx,
  ROUTE_TO_BYTE,
  writeSyxByte,
} from './core/patchModel';
import { encodeNibblePair } from './core/sysex';
import { downloadBytes, exportPatchToSyx, parsePatchFile } from './core/g5lParser';
import { gr55Midi } from './core/webMidi';
import {
  applyBlockSnapshot,
  cherryPickBlock,
  PresettableBlockId,
  SavedBlockPreset,
  serializeBlockPresetsJson,
} from './core/blockPresets';
import { renumberImportedPatches } from './core/patchMetadata';
import {
  findImportedByName,
  mergeWorkspacePatches,
  savePatchToManagerList,
} from './core/managerLibrary';
import {
  CommunityPatchEntry,
  materializeCommunityPatch,
} from './core/communityLibrary';
import {
  buildSnapshotExportPatches,
  SafetySnapshotEntry,
  saveUserCacheIdb,
  serializeWorkspaceBackup,
} from './storage/patchStorage';
import { useSystemState } from './hooks/useSystemState';
import { useBlockPresets } from './hooks/useBlockPresets';
import { useBulkTransfer } from './hooks/useBulkTransfer';
import { usePatchHistory } from './hooks/usePatchHistory';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { useUserSettings } from './hooks/useUserSettings';
import { useMidiMonitor } from './hooks/useMidiMonitor';
import { useMidiConnection } from './hooks/useMidiConnection';
import { usePatchLibrary } from './hooks/usePatchLibrary';
import { useSafetySnapshots } from './hooks/useSafetySnapshots';
import { HeaderBar } from './components/HeaderBar';
import { LibraryBank, PatchSidebar } from './components/PatchSidebar';
import { SignalChain } from './components/SignalChain';
import { ParameterEditor } from './components/ParameterEditor';
import { MasterView } from './components/MasterView';
import { PedalGkView } from './components/PedalGkView';
import { AssignsView } from './components/AssignsView';
import { BottomBar } from './components/BottomBar';
import { SystemView } from './components/SystemView';
import { PatchManagerView } from './components/PatchManagerView';
import { WritePatchModal } from './components/WritePatchModal';
import { ImportConflictModal, SaveToManagerModal } from './components/ManagerConflictModals';
import { MidiPortModal } from './components/MidiPortModal';
import { AboutModal } from './components/AboutModal';
import {
  SettingsModal,
  WorkspaceImportData,
  WorkspaceImportOptions,
} from './components/SettingsModal';
import { MidiMonitorDrawer } from './components/MidiMonitorDrawer';
import { ConfirmModal } from './components/ConfirmModal';

export default function App() {
  const [sidebarBank, setSidebarBank] = useState<LibraryBank>('user');
  const [patchViewTab, setPatchViewTab] = useState<'edit' | 'master' | 'pedals' | 'assigns'>('edit');
  const [selectedTab, setSelectedTab] = useState<EditorTabId>('amp');
  const [bottomSection, setBottomSection] = useState<BottomSectionId>('editor');
  const [defaultSyx, setDefaultSyx] = useState<Uint8Array>(new Uint8Array(1333));
  const [hardwareSlot, setHardwareSlot] = useState<{ label: string; userIndex?: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [detailScanning, setDetailScanning] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const { settings, updateSettings, resetSettings } = useUserSettings();
  const midiMonitor = useMidiMonitor();
  const safetySnapshots = useSafetySnapshots();

  const clearHardwareSlot = useCallback(() => setHardwareSlot(null), []);
  const {
    midiState,
    setMidiState,
    autoSync,
    setAutoSync,
    midiPortModalOpen,
    setMidiPortModalOpen,
    handleConnectMidiPort,
    handleOpenMidiPorts,
    handleDisconnectMidi,
    handleToggleMidi,
  } = useMidiConnection({
    autoSyncDefault: settings.autoSyncDefault,
    onNotify: showToast,
    onDisconnectCleanup: clearHardwareSlot,
  });

  const activateImportedBank = useCallback(() => setSidebarBank('imported'), []);
  const {
    userPatches,
    setUserPatches,
    userPatchesRef,
    leadPatches,
    rhythmPatches,
    otherPatches,
    importedPatches,
    setImportedPatches,
    communityEntries,
    communityCategories,
    communityLoading,
    communityError,
    ensureCommunityLoaded,
    handlePromoteCommunitySelected,
    favorites,
    setFavorites,
    handleToggleFavorite,
    patchDescriptions,
    setPatchDescriptions,
    handleSavePatchDescription,
    pendingImport,
    setPendingImport,
    applyImportBatch,
    handleImportFile,
    handleClearUserCache,
  } = usePatchLibrary({
    defaultSyx,
    scanningNames: midiState.scanningNames,
    detailScanning,
    onNotify: showToast,
    onImportedBankActivated: activateImportedBank,
  });

  const [activePatch, setActivePatch] = useState<GR55Patch>(() => {
    const first = userPatches[0];
    if (first?.rawSyx && first.rawSyx.length >= 1333) {
      const parsed = patchFromRawSyx(first.rawSyx, first.id, first.bankLabel, first.userIndex);
      parsed.category = first.category;
      return parsed;
    }
    return INITIAL_USER_PATCHES[0];
  });

  const system = useSystemState(midiState.connected);
  const handleSystemFrameRef = useRef(system.handleSystemFrame);
  useEffect(() => {
    handleSystemFrameRef.current = system.handleSystemFrame;
  }, [system.handleSystemFrame]);
  const [isDirty, setIsDirty] = useState(false);
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [abComparingOriginal, setAbComparingOriginal] = useState(false);
  const abEditedPatchRef = useRef<GR55Patch | null>(null);
  const [pendingPatch, setPendingPatch] = useState<GR55Patch | null>(null);
  const [pendingSnapshot, setPendingSnapshot] = useState<SafetySnapshotEntry | null>(null);
  const [saveManagerTarget, setSaveManagerTarget] = useState<GR55Patch | null>(null);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [midiMonitorOpen, setMidiMonitorOpen] = useState(false);
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [copiedPatch, setCopiedPatch] = useState<{ name: string; rawSyx: Uint8Array } | null>(null);
  const [initConfirmOpen, setInitConfirmOpen] = useState(false);
  const [pendingPasteTarget, setPendingPasteTarget] = useState<GR55Patch | null>(null);
  const [pendingExternalPatch, setPendingExternalPatch] = useState<GR55Patch | null>(null);
  const blockFrameTimersRef = useRef<number[]>([]);
  const writingPatchRef = useRef(false);

  const clearBlockFrameTimers = useCallback(() => {
    for (const id of blockFrameTimersRef.current) window.clearTimeout(id);
    blockFrameTimersRef.current = [];
  }, []);

  useEffect(() => () => clearBlockFrameTimers(), [clearBlockFrameTimers]);

  useEffect(() => {
    if (!settings.midiMonitorEnabled && midiMonitorOpen) {
      setMidiMonitorOpen(false);
    }
  }, [settings.midiMonitorEnabled, midiMonitorOpen]);

  useEffect(() => {
    if (bottomSection !== 'editor' || patchViewTab !== 'edit') {
      setModuleModalOpen(false);
    }
  }, [bottomSection, patchViewTab]);

  useEffect(() => {
    if (!moduleModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModuleModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moduleModalOpen]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const patchHistory = usePatchHistory();

  const savedRawSyxRef = useRef<Uint8Array | null>(
    activePatch.rawSyx && activePatch.rawSyx.length >= 1333
      ? new Uint8Array(activePatch.rawSyx)
      : null
  );
  const activeSlotKeyRef = useRef<string>(INITIAL_USER_PATCHES[0].id);
  const activePatchRef = useRef<GR55Patch>(activePatch);
  const isDirtyRef = useRef<boolean>(false);
  const isImportedActiveRef = useRef<boolean>(false);
  const lastEditRef = useRef<{ key: string; time: number }>({ key: '', time: 0 });

  useEffect(() => {
    activePatchRef.current = activePatch;
  }, [activePatch]);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    isImportedActiveRef.current =
      typeof activePatch.userIndex !== 'number' && typeof activePatch.presetIndex !== 'number';
  }, [activePatch.userIndex, activePatch.presetIndex]);

  const blockPresets = useBlockPresets();

  const handleSlotRestored = useCallback(
    (userIndex: number, restoredPatch: GR55Patch, rawSyx: Uint8Array) => {
      setUserPatches((prev) =>
        prev.map((p) =>
          p.userIndex === userIndex
            ? { ...p, name: restoredPatch.name, rawSyx: new Uint8Array(rawSyx) }
            : p
        )
      );
      const curr = activePatchRef.current;
      if (curr.userIndex === userIndex) {
        savedRawSyxRef.current = new Uint8Array(rawSyx);
        const rebuilt = patchFromRawSyx(rawSyx, curr.id, curr.bankLabel, curr.userIndex);
        rebuilt.category = curr.category;
        activePatchRef.current = rebuilt;
        setActivePatch(rebuilt);
        setIsDirty(false);
      }
    },
    []
  );

  const handleSlotInspected = useCallback((userIndex: number, syx: Uint8Array) => {
    const parsed = patchFromRawSyx(
      syx,
      `scan-${userIndex}`,
      `U${String(Math.floor(userIndex / 3) + 1).padStart(2, '0')}-${(userIndex % 3) + 1}`,
      userIndex
    );
    setUserPatches((prev) =>
      prev.map((p) =>
        p.userIndex === userIndex
          ? { ...p, name: parsed.name, rawSyx: new Uint8Array(syx) }
          : p
      )
    );
  }, []);

  const handleBeforeRestoreSlot = useCallback(
    async (userIndex: number, incomingName: string) => {
      const cached = userPatchesRef.current.find((p) => p.userIndex === userIndex);
      await safetySnapshots.captureSlotSnapshot({
        userIndex,
        cachedPatch: cached,
        overwrittenBy: incomingName,
        reason: 'restore',
        connected: midiState.connected,
      });
    },
    [safetySnapshots.captureSlotSnapshot, midiState.connected]
  );

  const bulkTransfer = useBulkTransfer(
    defaultSyx,
    showToast,
    handleSlotRestored,
    handleSlotInspected,
    handleBeforeRestoreSlot
  );
  const { scanUserDetails } = bulkTransfer;

  useEffect(() => {
    setDetailScanning(bulkTransfer.detailScan !== null);
  }, [bulkTransfer.detailScan]);

  const prevScanningNamesRef = useRef(false);
  const autoDetailScannedRef = useRef(false);
  useEffect(() => {
    if (!midiState.connected) {
      autoDetailScannedRef.current = false;
      prevScanningNamesRef.current = false;
      return;
    }
    if (prevScanningNamesRef.current && !midiState.scanningNames && !autoDetailScannedRef.current) {
      autoDetailScannedRef.current = true;
      const missing = userPatches
        .filter((p) => typeof p.userIndex === 'number' && !p.rawSyx)
        .map((p) => p.userIndex!);
      if (missing.length > 0) {
        void scanUserDetails(missing);
      }
    }
    prevScanningNamesRef.current = midiState.scanningNames;
  }, [midiState.connected, midiState.scanningNames, userPatches, scanUserDetails]);

  const handleInspectUserSlot = useCallback(
    async (userIndex: number) => {
      const syx = await bulkTransfer.inspectUserSlot(userIndex);
      if (!syx) {
        showToast('Could not read slot details from GR-55.');
        return;
      }
      const parsed = patchFromRawSyx(
        syx,
        `inspect-${userIndex}`,
        `U${String(Math.floor(userIndex / 3) + 1).padStart(2, '0')}-${(userIndex % 3) + 1}`,
        userIndex
      );
      setUserPatches((prev) => {
        const next = prev.map((p) =>
          p.userIndex === userIndex
            ? { ...p, name: parsed.name, rawSyx: new Uint8Array(syx) }
            : p
        );
        void saveUserCacheIdb(next);
        return next;
      });
    },
    [bulkTransfer, showToast]
  );

  const handleToggleAB = useCallback(() => {
    if (!savedRawSyxRef.current) return;
    if (!abComparingOriginal) {
      if (!isDirty) return;
      abEditedPatchRef.current = activePatch;
      const orig = patchFromRawSyx(
        savedRawSyxRef.current,
        activePatch.id,
        activePatch.bankLabel,
        activePatch.userIndex
      );
      orig.presetIndex = activePatch.presetIndex;
      orig.category = activePatch.category;
      setActivePatch(orig);
      setAbComparingOriginal(true);
      if (midiState.connected) gr55Midi.sendRawSyxPaced(savedRawSyxRef.current, 12);
      showToast('A/B: Listening to original saved patch (A)');
    } else {
      const edited = abEditedPatchRef.current;
      setAbComparingOriginal(false);
      abEditedPatchRef.current = null;
      if (edited) {
        setActivePatch(edited);
        if (midiState.connected && edited.rawSyx) gr55Midi.sendRawSyxPaced(edited.rawSyx, 12);
      }
      showToast('A/B: Back to edited patch (B)');
    }
  }, [abComparingOriginal, isDirty, activePatch, midiState.connected, showToast]);

  const applyRawPatchFrames = useCallback(
    (nextRawSyx: Uint8Array, frames: Array<[number, number, number[]]>, toastMsg?: string) => {
      clearBlockFrameTimers();
      setAbComparingOriginal(false);
      abEditedPatchRef.current = null;
      const prev = activePatchRef.current;
      patchHistory.pushSnapshot(prev);

      const rebuilt = patchFromRawSyx(nextRawSyx, prev.id, prev.bankLabel, prev.userIndex);
      rebuilt.presetIndex = prev.presetIndex;
      rebuilt.category = prev.category;
      activePatchRef.current = rebuilt;
      setActivePatch(rebuilt);

      const dirty = savedRawSyxRef.current
        ? !arePatchBytesEqual(nextRawSyx, savedRawSyxRef.current)
        : true;
      setIsDirty(dirty);

      if (midiState.connected) {
        frames.forEach(([lsb, off, bytes], idx) => {
          const tid = window.setTimeout(() => {
            blockFrameTimersRef.current = blockFrameTimersRef.current.filter((x) => x !== tid);
            gr55Midi.sendMultiByteParameter(lsb, off, bytes);
          }, idx * 15);
          blockFrameTimersRef.current.push(tid);
        });
      }
      if (toastMsg) showToast(toastMsg);
    },
    [clearBlockFrameTimers, midiState.connected, showToast, patchHistory.pushSnapshot]
  );

  const blockPresetController = useMemo(
    () => ({
      canPasteBlock: blockPresets.canPasteBlock,
      getPresetsForBlock: blockPresets.getPresetsForBlock,
      getActivePresetId: (blockId: PresettableBlockId) =>
        blockPresets.getActivePresetId(blockId, activePatch.rawSyx),
      onCopyBlock: (blockId: PresettableBlockId) => {
        if (!activePatch.rawSyx) return;
        blockPresets.copyBlock(blockId, activePatch.rawSyx);
        showToast(`Copied ${blockId.toUpperCase()} block.`);
      },
      onPasteBlock: (blockId: PresettableBlockId) => {
        if (!activePatch.rawSyx) return;
        const res = blockPresets.pasteBlock(blockId, activePatch.rawSyx);
        if (!res) return;
        applyRawPatchFrames(res.nextRawSyx, res.frames, `Pasted ${blockId.toUpperCase()} block.`);
      },
      onApplyPreset: (blockId: PresettableBlockId, preset: SavedBlockPreset) => {
        if (!activePatch.rawSyx) return;
        const res = applyBlockSnapshot(activePatch.rawSyx, blockId, preset.slices);
        applyRawPatchFrames(res.nextRawSyx, res.frames, `Applied preset "${preset.name}".`);
      },
      onSavePreset: (blockId: PresettableBlockId, name: string) => {
        if (!activePatch.rawSyx) return;
        const result = blockPresets.savePreset(blockId, name, activePatch.rawSyx);
        if (result) {
          showToast(
            result.overwritten
              ? `Updated ${blockId.toUpperCase()} preset "${result.preset.name}".`
              : `Saved ${blockId.toUpperCase()} preset "${result.preset.name}".`
          );
        }
      },
      onDeletePreset: (id: string) => {
        blockPresets.deletePreset(id);
        showToast('Deleted block preset.');
      },
    }),
    [blockPresets, activePatch.rawSyx, applyRawPatchFrames, showToast]
  );

  const handleExportBlockPresets = useCallback(
    (selectedIds?: string[]) => {
      const list =
        selectedIds && selectedIds.length > 0
          ? blockPresets.allPresets.filter((p) => selectedIds.includes(p.id))
          : blockPresets.allPresets;
      const json = serializeBlockPresetsJson(list);
      downloadBytes(new TextEncoder().encode(json), 'gr55-block-presets.json');
      showToast(`Exported ${list.length} block preset${list.length === 1 ? '' : 's'}.`);
    },
    [blockPresets.allPresets, showToast]
  );

  const handleImportBlockPresetsFile = useCallback(
    (file: File) => {
      file
        .text()
        .then((text) => {
          const count = blockPresets.importPresetsJson(text);
          showToast(`Imported ${count} block preset${count === 1 ? '' : 's'}.`);
        })
        .catch(() => showToast('Invalid block presets JSON file.'));
    },
    [blockPresets, showToast]
  );

  const handleExportWorkspace = useCallback(() => {
    const json = serializeWorkspaceBackup({
      userSettings: settings,
      importedPatches,
      blockPresets: blockPresets.allPresets,
      patchDescriptions,
      favorites,
      safetySnapshots: safetySnapshots.snapshots,
    });
    downloadBytes(new TextEncoder().encode(json), 'gr55-studio-workspace.json');
    showToast('Exported GR-55 Studio workspace backup.');
  }, [
    settings,
    importedPatches,
    blockPresets.allPresets,
    patchDescriptions,
    favorites,
    safetySnapshots.snapshots,
    showToast,
  ]);

  const handleImportWorkspace = useCallback(
    (data: WorkspaceImportData, options: WorkspaceImportOptions) => {
      const parts: string[] = [];
      if (options.includeSettings && data.userSettings) {
        updateSettings(data.userSettings);
        parts.push('preferences');
      }
      if (options.mode === 'replace') {
        if (options.includePatches) {
          setImportedPatches(data.importedPatches);
          parts.push(`${data.importedPatches.length} patches`);
        }
        if (options.includePresets) {
          blockPresets.replaceAllPresets(data.blockPresets);
          parts.push(`${data.blockPresets.length} presets`);
        }
        if (options.includeNotes) {
          setPatchDescriptions(data.patchDescriptions);
          parts.push(`${Object.keys(data.patchDescriptions).length} notes`);
        }
        if (options.includeFavorites) {
          setFavorites(new Set(data.favorites));
          parts.push(`${data.favorites.length} favorites`);
        }
        if (options.includeSnapshots) {
          safetySnapshots.replaceAllSnapshots(data.safetySnapshots);
          parts.push(`${data.safetySnapshots.length} snapshots`);
        }
        showToast(`Replaced workspace: ${parts.join(', ') || 'nothing selected'}.`);
      } else {
        if (options.includePatches) {
          const mergedLib = mergeWorkspacePatches(
            importedPatches,
            data.importedPatches,
            options.patchConflictStrategy,
            defaultSyx
          );
          setImportedPatches(mergedLib.next);
          if (mergedLib.added > 0) parts.push(`+${mergedLib.added} patches`);
          if (mergedLib.replaced > 0) parts.push(`${mergedLib.replaced} updated`);
          if (mergedLib.identicalSkipped > 0) {
            parts.push(`${mergedLib.identicalSkipped} identical skipped`);
          }
          if (mergedLib.skipped > 0) parts.push(`${mergedLib.skipped} conflicts skipped`);
        }
        if (options.includePresets) {
          const presetRes = blockPresets.mergePresets(
            data.blockPresets,
            options.patchConflictStrategy === 'replace' ? 'replace' : 'skip'
          );
          if (presetRes.added > 0) parts.push(`+${presetRes.added} presets`);
          if (presetRes.replaced > 0) parts.push(`${presetRes.replaced} presets updated`);
          if (presetRes.identicalSkipped > 0) {
            parts.push(`${presetRes.identicalSkipped} identical presets skipped`);
          }
        }
        if (options.includeNotes) {
          setPatchDescriptions((prev) => ({ ...prev, ...data.patchDescriptions }));
          parts.push(`+${Object.keys(data.patchDescriptions).length} notes`);
        }
        if (options.includeFavorites) {
          setFavorites((prev) => new Set([...prev, ...data.favorites]));
          parts.push(`+${data.favorites.length} favorites`);
        }
        if (options.includeSnapshots) {
          safetySnapshots.mergeSnapshots(data.safetySnapshots);
          parts.push(`+${data.safetySnapshots.length} snapshots`);
        }
        showToast(`Merged workspace: ${parts.join(', ') || 'nothing selected'}.`);
      }
    },
    [
      updateSettings,
      importedPatches,
      blockPresets,
      defaultSyx,
      safetySnapshots,
      showToast,
      setImportedPatches,
      setPatchDescriptions,
      setFavorites,
    ]
  );

  const executeLoadSnapshot = useCallback(
    (snap: SafetySnapshotEntry) => {
      clearBlockFrameTimers();
      setAbComparingOriginal(false);
      abEditedPatchRef.current = null;
      const targetSlot = userPatchesRef.current.find((p) => p.userIndex === snap.userIndex);
      const targetId = targetSlot?.id ?? `user-${snap.userIndex}`;
      const restored = patchFromRawSyx(snap.rawSyx, targetId, snap.bankLabel, snap.userIndex);
      restored.category = 'USER';
      restored.presetIndex = undefined;
      savedRawSyxRef.current = targetSlot?.rawSyx ? new Uint8Array(targetSlot.rawSyx) : null;
      patchHistory.clearHistory();
      activeSlotKeyRef.current = targetId;
      activePatchRef.current = restored;
      setSidebarBank('user');
      setBottomSection('editor');
      setPatchViewTab('edit');
      setHardwareSlot({ label: snap.bankLabel, userIndex: snap.userIndex });
      setActivePatch(restored);
      setIsDirty(true);
      if (midiState.connected) {
        gr55Midi.auditionPatchOnUserSlot(snap.userIndex, snap.rawSyx);
      }
      showToast(
        `Loaded snapshot "${snap.previousName}" into ${snap.bankLabel} — click WRITE to restore.`
      );
    },
    [clearBlockFrameTimers, midiState.connected, patchHistory.clearHistory, showToast, userPatchesRef]
  );

  const handleDownloadSnapshotSyx = useCallback(
    (snap: SafetySnapshotEntry) => {
      const safeName = snap.previousName.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'snapshot';
      downloadBytes(snap.rawSyx, `${snap.bankLabel}-${safeName}.syx`);
      showToast(`Exported ${snap.bankLabel}-${safeName}.syx`);
    },
    [showToast]
  );

  const handleDownloadSnapshotG5l = useCallback(
    (snap: SafetySnapshotEntry) => {
      const p = patchFromRawSyx(snap.rawSyx, `snap-${snap.id}`, snap.bankLabel, snap.userIndex);
      bulkTransfer.exportLocalPatchesToG5l([p]);
    },
    [bulkTransfer]
  );

  const handleExportAllSnapshotsG5l = useCallback(() => {
    const list = buildSnapshotExportPatches(safetySnapshots.snapshots);
    bulkTransfer.exportLocalPatchesToG5l(list);
  }, [safetySnapshots.snapshots, bulkTransfer]);

  const handleExportLiveUserSyx = useCallback(
    (userIndex: number) => {
      void (async () => {
        showToast(`Reading U${String(Math.floor(userIndex / 3) + 1).padStart(2, '0')}-${(userIndex % 3) + 1}…`);
        const syx = await bulkTransfer.inspectUserSlot(userIndex);
        if (!syx) {
          showToast('Could not read User slot from GR-55.');
          return;
        }
        handleSlotInspected(userIndex, syx);
        const p = patchFromRawSyx(
          syx,
          `export-${userIndex}`,
          `U${String(Math.floor(userIndex / 3) + 1).padStart(2, '0')}-${(userIndex % 3) + 1}`,
          userIndex
        );
        const safeName = p.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'patch';
        downloadBytes(syx, `${safeName}.syx`);
        showToast(`Exported ${safeName}.syx`);
      })();
    },
    [bulkTransfer, handleSlotInspected, showToast]
  );

  const handleParsePatchFileForRestore = useCallback(
    async (file: File): Promise<{ fileName: string; patches: GR55Patch[] } | null> => {
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        const parsed = parsePatchFile(buf, defaultSyx, file.name);
        return { fileName: parsed.fileName, patches: parsed.patches };
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to parse file.');
        return null;
      }
    },
    [defaultSyx, showToast]
  );

  const handleToggleMidiMonitor = useCallback(() => setMidiMonitorOpen((v) => !v), []);
  const handleOpenAbout = useCallback(() => setAboutModalOpen(true), []);
  const handleOpenWriteModal = useCallback(() => setWriteModalOpen(true), []);

  const handleImportBlockFromPatch = useCallback(
    (
      sourcePatch: GR55Patch,
      sourceBlock: PresettableBlockId,
      targetBlock: PresettableBlockId
    ) => {
      const applyFromSyx = (sourceSyx: Uint8Array) => {
        const destSyx = activePatchRef.current.rawSyx ?? defaultSyx;
        const res = cherryPickBlock(sourceSyx, destSyx, sourceBlock, targetBlock);
        const label =
          sourceBlock === targetBlock
            ? targetBlock.toUpperCase()
            : `${sourceBlock.toUpperCase()} → ${targetBlock.toUpperCase()}`;
        applyRawPatchFrames(
          res.nextRawSyx,
          res.frames,
          `Imported ${label} from "${sourcePatch.name}".`
        );
      };

      if (sourcePatch.rawSyx && sourcePatch.rawSyx.length >= 1333) {
        applyFromSyx(sourcePatch.rawSyx);
        return;
      }

      if (typeof sourcePatch.userIndex === 'number' && midiState.connected) {
        const uIdx = sourcePatch.userIndex;
        showToast(`Reading ${sourcePatch.bankLabel} from GR-55…`);
        void bulkTransfer.inspectUserSlot(uIdx).then((fetched) => {
          if (!fetched) {
            showToast(`Could not read ${sourcePatch.bankLabel} from GR-55.`);
            return;
          }
          handleSlotInspected(uIdx, fetched);
          applyFromSyx(fetched);
        });
        return;
      }

      applyFromSyx(exportPatchToSyx(sourcePatch, defaultSyx));
    },
    [defaultSyx, applyRawPatchFrames, midiState.connected, bulkTransfer, handleSlotInspected, showToast]
  );

  const handleImportBlockFromCommunity = useCallback(
    (
      entry: CommunityPatchEntry,
      sourceBlock: PresettableBlockId,
      targetBlock: PresettableBlockId
    ) => {
      handleImportBlockFromPatch(
        materializeCommunityPatch(entry, defaultSyx),
        sourceBlock,
        targetBlock
      );
    },
    [handleImportBlockFromPatch, defaultSyx]
  );

  useEffect(() => {
    gr55Midi.setCallbacks({
      onStatusChange: setMidiState,
      onCurrentPatchSlotReceived: (slot) => {
        if (slot.kind === 'user') {
          const bank = Math.floor(slot.index / 3) + 1;
          const sub = (slot.index % 3) + 1;
          const label = `U${String(bank).padStart(2, '0')}-${sub}`;
          setHardwareSlot({ label, userIndex: slot.index });
          const target = userPatchesRef.current.find((p) => p.userIndex === slot.index);
          if (target && target.id !== activeSlotKeyRef.current) {
            if (isDirtyRef.current) {
              setPendingExternalPatch(target);
              return;
            }
            clearBlockFrameTimers();
            activeSlotKeyRef.current = target.id;
            savedRawSyxRef.current = null;
            patchHistory.clearHistory();
            activePatchRef.current = { ...target };
            setSidebarBank(slot.kind);
            setActivePatch(activePatchRef.current);
            setIsDirty(false);
          }
        } else {
          const list =
            slot.kind === 'lead'
              ? leadPatches
              : slot.kind === 'rhythm'
                ? rhythmPatches
                : otherPatches;
          const target = list[slot.index];
          if (target) {
            setHardwareSlot({ label: target.bankLabel });
          }
          if (target && target.id !== activeSlotKeyRef.current) {
            if (isDirtyRef.current) {
              setPendingExternalPatch(target);
              return;
            }
            clearBlockFrameTimers();
            activeSlotKeyRef.current = target.id;
            savedRawSyxRef.current = null;
            patchHistory.clearHistory();
            activePatchRef.current = { ...target };
            setSidebarBank(slot.kind);
            setActivePatch(activePatchRef.current);
            setIsDirty(false);
          }
        }
      },
      onPatchNameReceived: (userIndex, name) => {
        setUserPatches((prev) =>
          prev.map((p) => (p.userIndex === userIndex ? { ...p, name } : p))
        );
        const curr = activePatchRef.current;
        if (curr.userIndex === userIndex && !isDirtyRef.current) {
          const renamed = { ...curr, name };
          activePatchRef.current = renamed;
          setActivePatch(renamed);
        }
      },
      onPatchReceived: (rawSyx, silent) => {
        const baseline = savedRawSyxRef.current;
        if (!baseline) {
          savedRawSyxRef.current = new Uint8Array(rawSyx);
          setIsDirty(false);
        } else {
          setIsDirty(!arePatchBytesEqual(rawSyx, baseline));
        }
        const curr = activePatchRef.current;
        if (!(silent && curr.rawSyx && arePatchBytesEqual(rawSyx, curr.rawSyx))) {
          const synced = patchFromRawSyx(
            rawSyx,
            curr.id,
            curr.bankLabel,
            curr.userIndex
          );
          synced.presetIndex = curr.presetIndex;
          synced.category = curr.category;
          activePatchRef.current = synced;
          setActivePatch(synced);
          if (typeof curr.userIndex === 'number') {
            const uIdx = curr.userIndex;
            setUserPatches((prev) => {
              const existing = prev.find((p) => p.userIndex === uIdx);
              if (
                existing &&
                existing.name === synced.name &&
                existing.rawSyx &&
                arePatchBytesEqual(existing.rawSyx, rawSyx)
              ) {
                return prev;
              }
              return prev.map((p) =>
                p.userIndex === uIdx
                  ? { ...p, name: synced.name, rawSyx: new Uint8Array(rawSyx) }
                  : p
              );
            });
          }
        }
        if (!silent) {
          showToast('Synced current patch from GR-55.');
        }
      },
      onParameterReceived: (lsb, offset, data) => {
        const curr = activePatchRef.current;
        if (!curr.rawSyx) return;
        const nextRaw = new Uint8Array(curr.rawSyx);
        for (let i = 0; i < data.length; i++) {
          writeSyxByte(nextRaw, lsb, offset + i, data[i]);
        }
        const synced = patchFromRawSyx(nextRaw, curr.id, curr.bankLabel, curr.userIndex);
        synced.presetIndex = curr.presetIndex;
        synced.category = curr.category;
        activePatchRef.current = synced;
        setActivePatch(synced);
        if (savedRawSyxRef.current) {
          setIsDirty(!arePatchBytesEqual(nextRaw, savedRawSyxRef.current));
        }
      },
      onSystemFrameReceived: (lsb, offset, data) => {
        handleSystemFrameRef.current(lsb, offset, data);
      },
      onExternalPatchChange: () => {
        showToast('GR-55 patch changed on pedal — syncing…');
      },
    });

    const base = import.meta.env?.BASE_URL ?? '/';
    fetch(`${base}default.syx`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((buf) => {
        const arr = new Uint8Array(buf);
        if (arr.length !== 1333 || arr[0] !== 0xf0) {
          throw new Error(`Invalid default.syx (${arr.length} bytes)`);
        }
        setDefaultSyx(arr);
        gr55Midi.setTemplateSyx(arr);
        if (!savedRawSyxRef.current && !isDirtyRef.current && !activePatchRef.current.rawSyx) {
          savedRawSyxRef.current = new Uint8Array(arr);
        }
      })
      .catch((err) => {
        showToast(
          `Warning: default.syx failed to load (${err instanceof Error ? err.message : 'error'}).`
        );
      });
  }, [clearBlockFrameTimers, showToast, leadPatches, rhythmPatches, otherPatches]);

  // Optional Auto Sync polling (silent; paused during edits, writes, bulk transfers, and A/B)
  useEffect(() => {
    if (!autoSync || !midiState.connected) return;
    let followUpTimer: number | null = null;
    const id = window.setInterval(() => {
      const idle = Date.now() - lastEditRef.current.time > 1500;
      const busy =
        midiState.syncing ||
        midiState.writing ||
        midiState.scanningNames ||
        bulkTransfer.transfer.mode !== 'idle' ||
        bulkTransfer.detailScan !== null ||
        abComparingOriginal ||
        Boolean(pendingExternalPatch);
      if (idle && !busy) {
        if (!isImportedActiveRef.current) {
          gr55Midi.requestCurrentPatchSlot();
        }
        followUpTimer = window.setTimeout(() => {
          if (Date.now() - lastEditRef.current.time > 1500) {
            gr55Midi.requestCurrentPatch(true);
          }
        }, 120);
      }
    }, settings.autoSyncIntervalSec * 1000);
    return () => {
      window.clearInterval(id);
      if (followUpTimer !== null) window.clearTimeout(followUpTimer);
    };
  }, [
    autoSync,
    midiState.connected,
    midiState.syncing,
    midiState.writing,
    midiState.scanningNames,
    bulkTransfer.transfer.mode,
    bulkTransfer.detailScan,
    abComparingOriginal,
    pendingExternalPatch,
    settings.autoSyncIntervalSec,
  ]);

  const updateActivePatch = useCallback(
    (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: MidiFrame | MidiFrame[]) => {
      if (abComparingOriginal) {
        setAbComparingOriginal(false);
        abEditedPatchRef.current = null;
      }
      const frames: MidiFrame[] = !midiMsg
        ? []
        : Array.isArray(midiMsg[0])
          ? (midiMsg as MidiFrame[])
          : [midiMsg as MidiFrame];

      const prev = activePatchRef.current;
      const next = updater(prev);
      let updatedRaw = next.rawSyx ?? prev.rawSyx;
      if (frames.length > 0) {
        const base = updatedRaw ? new Uint8Array(updatedRaw) : new Uint8Array(defaultSyx);
        for (const [lsb, off, bytes] of frames) {
          for (let i = 0; i < bytes.length; i++) {
            writeSyxByte(base, lsb, off + i, bytes[i]);
          }
        }
        updatedRaw = base;
      }
      const finalPatch = updatedRaw ? { ...next, rawSyx: updatedRaw } : next;
      activePatchRef.current = finalPatch;
      setActivePatch(finalPatch);

      const now = Date.now();
      const editKey =
        frames.length > 0 ? frames.map(([lsb, off]) => `${lsb}:${off}`).join(',') : 'ui';
      if (editKey !== lastEditRef.current.key || now - lastEditRef.current.time > 450) {
        patchHistory.pushSnapshot(prev);
      }
      lastEditRef.current = { key: editKey, time: now };

      const dirty = savedRawSyxRef.current
        ? !arePatchBytesEqual(finalPatch.rawSyx, savedRawSyxRef.current)
        : true;
      setIsDirty(dirty);

      if (frames.length > 0 && midiState.connected) {
        for (const [lsb, off, bytes] of frames) {
          gr55Midi.sendMultiByteParameter(lsb, off, bytes);
        }
      }
    },
    [abComparingOriginal, midiState.connected, defaultSyx, patchHistory.pushSnapshot]
  );

  const handleToggleCtl = useCallback(() => {
    const next = activePatchRef.current.pedals.ctlStatus === 1 ? 0 : 1;
    updateActivePatch(
      (p) => ({ ...p, pedals: { ...p.pedals, ctlStatus: next } }),
      [0x00, 0x11, [next]]
    );
  }, [updateActivePatch]);

  const handleToggleExpSw = useCallback(() => {
    const next = activePatchRef.current.pedals.expSwStatus === 1 ? 0 : 1;
    updateActivePatch(
      (p) => ({ ...p, pedals: { ...p.pedals, expSwStatus: next } }),
      [0x00, 0x4d, [next]]
    );
  }, [updateActivePatch]);

  const handleUndo = useCallback(() => {
    const prevSyx = activePatchRef.current.rawSyx;
    const res = patchHistory.popUndo(activePatchRef.current);
    if (!res) return;
    activePatchRef.current = res.patch;
    setActivePatch(res.patch);
    setIsDirty(
      savedRawSyxRef.current
        ? !arePatchBytesEqual(res.patch.rawSyx, savedRawSyxRef.current)
        : res.remaining > 0
    );
    if (midiState.connected && res.patch.rawSyx) {
      const frames = extractChangedBlockFrames(prevSyx, res.patch.rawSyx);
      if (frames.length === 0) return;
      if (frames.length <= 4) {
        for (const [lsb, off, bytes] of frames) {
          gr55Midi.sendMultiByteParameter(lsb, off, bytes);
        }
      } else {
        gr55Midi.sendRawSyxPaced(res.patch.rawSyx, 12);
      }
    }
  }, [midiState.connected, patchHistory.popUndo]);

  const handleRedo = useCallback(() => {
    const prevSyx = activePatchRef.current.rawSyx;
    const next = patchHistory.popRedo(activePatchRef.current);
    if (!next) return;
    activePatchRef.current = next;
    setActivePatch(next);
    setIsDirty(
      savedRawSyxRef.current ? !arePatchBytesEqual(next.rawSyx, savedRawSyxRef.current) : true
    );
    if (midiState.connected && next.rawSyx) {
      const frames = extractChangedBlockFrames(prevSyx, next.rawSyx);
      if (frames.length === 0) return;
      if (frames.length <= 4) {
        for (const [lsb, off, bytes] of frames) {
          gr55Midi.sendMultiByteParameter(lsb, off, bytes);
        }
      } else {
        gr55Midi.sendRawSyxPaced(next.rawSyx, 12);
      }
    }
  }, [midiState.connected, patchHistory.popRedo]);

  const handleCopyPatch = useCallback(
    (src?: GR55Patch) => {
      const target = src ?? activePatch;
      const syx = exportPatchToSyx(target, defaultSyx);
      setCopiedPatch({ name: target.name, rawSyx: new Uint8Array(syx) });
      showToast(`Copied "${target.name}" (${target.bankLabel})`);
    },
    [activePatch, defaultSyx, showToast]
  );

  const executePastePatch = useCallback(
    (dest: GR55Patch) => {
      if (!copiedPatch) return;
      clearBlockFrameTimers();
      const pastedRaw = new Uint8Array(copiedPatch.rawSyx);
      const pasted = patchFromRawSyx(pastedRaw, dest.id, dest.bankLabel, dest.userIndex);
      pasted.presetIndex = dest.presetIndex;
      pasted.category = dest.category;

      if (dest.id !== activeSlotKeyRef.current) {
        savedRawSyxRef.current = dest.rawSyx ? new Uint8Array(dest.rawSyx) : null;
        patchHistory.clearHistory();
      } else {
        patchHistory.pushSnapshot(activePatchRef.current);
      }
      activeSlotKeyRef.current = dest.id;
      activePatchRef.current = pasted;
      setActivePatch(pasted);
      setIsDirty(true);
      if (midiState.connected) {
        gr55Midi.sendRawSyx(pastedRaw);
      }
      showToast(`Pasted "${copiedPatch.name}" into ${dest.bankLabel} — click WRITE to save.`);
    },
    [clearBlockFrameTimers, copiedPatch, midiState.connected, showToast, patchHistory.pushSnapshot, patchHistory.clearHistory]
  );

  const handlePastePatch = useCallback(
    (target?: GR55Patch) => {
      if (!copiedPatch) return;
      const dest = target ?? activePatch;
      if (isDirtyRef.current && dest.id !== activePatchRef.current.id) {
        setPendingPasteTarget(dest);
        return;
      }
      executePastePatch(dest);
    },
    [copiedPatch, activePatch, executePastePatch]
  );

  const activeBankList =
    sidebarBank === 'user'
      ? userPatches
      : sidebarBank === 'lead'
        ? leadPatches
        : sidebarBank === 'rhythm'
          ? rhythmPatches
          : sidebarBank === 'other'
            ? otherPatches
            : importedPatches;

  const allPatches = useMemo(
    () => [...userPatches, ...INITIAL_PRESET_PATCHES, ...importedPatches],
    [userPatches, importedPatches]
  );

  const executeSelectPatch = (patch: GR55Patch) => {
    clearBlockFrameTimers();
    setAbComparingOriginal(false);
    abEditedPatchRef.current = null;
    activeSlotKeyRef.current = patch.id;
    patchHistory.clearHistory();
    if (patch.category === 'USER') setSidebarBank('user');
    else if (patch.category === 'LEAD') setSidebarBank('lead');
    else if (patch.category === 'RHYTHM') setSidebarBank('rhythm');
    else if (patch.category === 'OTHER') setSidebarBank('other');
    else if (patch.category !== 'COM') setSidebarBank('imported');

    const isImported = typeof patch.userIndex !== 'number' && typeof patch.presetIndex !== 'number';
    if (!isImported) {
      setHardwareSlot({ label: patch.bankLabel, userIndex: patch.userIndex });
    }
    if (midiState.connected && !isImported) {
      // Keep current controls stable until GR-55 replies with real SysEx (prevents knob flicker)
      savedRawSyxRef.current = null;
      setIsDirty(false);
      setActivePatch((curr) => ({
        ...curr,
        id: patch.id,
        bankLabel: patch.bankLabel,
        name: patch.name,
        category: patch.category,
        userIndex: patch.userIndex,
        presetIndex: patch.presetIndex,
      }));
      if (typeof patch.userIndex === 'number') {
        gr55Midi.selectUserPatch(patch.userIndex);
        showToast(`Switching GR-55 to ${patch.bankLabel}…`);
      } else if (typeof patch.presetIndex === 'number') {
        gr55Midi.selectPresetPatch(patch.presetIndex);
        showToast(`Switching GR-55 to ${patch.bankLabel}…`);
      }
      return;
    }

    if (isImported) {
      const auditionSyx = exportPatchToSyx(patch, defaultSyx);
      savedRawSyxRef.current = new Uint8Array(auditionSyx);
      setIsDirty(false);
      setActivePatch({ ...patch, rawSyx: auditionSyx });
      if (midiState.connected) {
        gr55Midi.sendRawSyx(auditionSyx);
        showToast(
          `Previewing "${patch.name}"${hardwareSlot ? ` on ${hardwareSlot.label}` : ''}.`
        );
      }
      return;
    }

    savedRawSyxRef.current = patch.rawSyx ? new Uint8Array(patch.rawSyx) : null;
    setIsDirty(false);
    setActivePatch(patch);
  };

  const handleSelectPatch = (patch: GR55Patch) => {
    if (patch.id === activePatch.id) return;
    if (isDirty) {
      setPendingPatch(patch);
      return;
    }
    executeSelectPatch(patch);
  };

  const handleStepPatch = (dir: -1 | 1) => {
    const list = activeBankList.some((p) => p.id === activePatch.id) ? activeBankList : allPatches;
    const idx = list.findIndex((p) => p.id === activePatch.id);
    if (idx === -1 || list.length === 0) return;
    const nextIdx = (idx + dir + list.length) % list.length;
    handleSelectPatch(list[nextIdx]);
  };

  useGlobalShortcuts({
    disabled: writeModalOpen || Boolean(pendingPatch),
    canPaste: Boolean(copiedPatch),
    onOpenWrite: () => setWriteModalOpen(true),
    onUndo: handleUndo,
    onRedo: handleRedo,
    onCopy: () => handleCopyPatch(activePatchRef.current),
    onPaste: () => handlePastePatch(activePatchRef.current),
  });

  const handleConfirmSaveToManager = useCallback(
    (targetPatch: GR55Patch, name: string, mode: 'update' | 'new', targetId?: string) => {
      const syx = exportPatchToSyx(targetPatch, defaultSyx);
      const { next, savedPatch } = savePatchToManagerList(
        importedPatches,
        syx,
        name,
        mode,
        targetId
      );
      setImportedPatches(next);
      setSaveManagerTarget(null);
      if (
        (activePatch.id === targetPatch.id && isImportedActiveRef.current) ||
        activePatch.id === savedPatch.id
      ) {
        activeSlotKeyRef.current = savedPatch.id;
        savedRawSyxRef.current = new Uint8Array(savedPatch.rawSyx!);
        patchHistory.clearHistory();
        activePatchRef.current = savedPatch;
        setActivePatch(savedPatch);
        setIsDirty(false);
      }
      showToast(
        mode === 'update'
          ? `Updated "${savedPatch.name}" in My Library (${savedPatch.bankLabel}).`
          : `Saved "${savedPatch.name}" to My Library (${savedPatch.bankLabel}).`
      );
    },
    [importedPatches, defaultSyx, activePatch.id, showToast]
  );

  const handleRequestSaveToManager = useCallback(
    (patch: GR55Patch) => {
      const isSameG5l = importedPatches.some((p) => p.id === patch.id);
      const nameMatch = findImportedByName(importedPatches, patch.name, isSameG5l ? patch.id : undefined);
      if (!isSameG5l && !nameMatch) {
        handleConfirmSaveToManager(patch, patch.name, 'new');
        return;
      }
      setSaveManagerTarget(patch);
    },
    [importedPatches, handleConfirmSaveToManager]
  );

  const handleExportPatch = (patch: GR55Patch) => {
    const syx = exportPatchToSyx(patch, defaultSyx);
    const safeName = patch.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'patch';
    downloadBytes(syx, `${safeName}.syx`);
    showToast(`Exported ${safeName}.syx`);
  };

  const handleConfirmWrite = (
    targetUserIndex: number,
    newName: string,
    verifyAfterWrite = false
  ) => {
    if (writingPatchRef.current) return;
    setAbComparingOriginal(false);
    abEditedPatchRef.current = null;
    const targetSlot = userPatches.find((p) => p.userIndex === targetUserIndex);
    const targetId = targetSlot?.id ?? `user-${targetUserIndex}`;
    const updatedPatch: GR55Patch = {
      ...activePatch,
      id: targetId,
      name: newName,
      category: 'USER',
      userIndex: targetUserIndex,
      presetIndex: undefined,
      bankLabel: `U${String(Math.floor(targetUserIndex / 3) + 1).padStart(2, '0')}-${(targetUserIndex % 3) + 1}`,
    };
    const syx = exportPatchToSyx(updatedPatch, defaultSyx);

    const finalizeLocalSave = (switchPending: boolean) => {
      setUserPatches((prev) =>
        prev.map((p) =>
          p.userIndex === targetUserIndex
            ? { ...updatedPatch, id: p.id, rawSyx: new Uint8Array(syx) }
            : p
        )
      );
      activeSlotKeyRef.current = targetId;
      savedRawSyxRef.current = new Uint8Array(syx);
      patchHistory.clearHistory();
      const writtenPatch = { ...updatedPatch, rawSyx: syx };
      activePatchRef.current = writtenPatch;
      setHardwareSlot({ label: updatedPatch.bankLabel, userIndex: targetUserIndex });
      setSidebarBank('user');
      setActivePatch(writtenPatch);
      setIsDirty(false);
      setWriteModalOpen(false);
      if (switchPending && pendingSnapshot) {
        const snap = pendingSnapshot;
        setPendingSnapshot(null);
        executeLoadSnapshot(snap);
      } else if (switchPending && pendingPatch) {
        const next = pendingPatch;
        setPendingPatch(null);
        executeSelectPatch(next);
      }
    };

    if (!midiState.connected) {
      finalizeLocalSave(true);
      showToast(`Saved "${newName}" locally to ${updatedPatch.bankLabel} (offline).`);
      return;
    }

    writingPatchRef.current = true;
    setWriteModalOpen(false);
    showToast(
      verifyAfterWrite
        ? `Writing & verifying "${newName}" at ${updatedPatch.bankLabel}…`
        : `Writing "${newName}" to GR-55 ${updatedPatch.bankLabel}…`
    );

    void (async () => {
      try {
        await safetySnapshots.captureSlotSnapshot({
          userIndex: targetUserIndex,
          cachedPatch: targetSlot,
          overwrittenBy: newName,
          reason: 'write',
          connected: true,
        });
        const res = await gr55Midi.writePatchToUserSlotAsync(syx, targetUserIndex, {
          reselect: !verifyAfterWrite && !pendingPatch && !pendingSnapshot,
        });
        if (!res.ok) {
          showToast(`Write failed for ${updatedPatch.bankLabel}: ${res.error ?? 'MIDI error'}`);
          return;
        }
        if (verifyAfterWrite) {
          let readBack = await gr55Midi.readUserPatchFull(targetUserIndex, true);
          if (!readBack) {
            await new Promise((r) => window.setTimeout(r, 450));
            readBack = await gr55Midi.readUserPatchFull(targetUserIndex, true);
          }
          if (!readBack || !arePatchBytesEqual(readBack, syx)) {
            showToast(
              `Warning: Flash read-back mismatch on ${updatedPatch.bankLabel} — check MIDI connection.`
            );
            return;
          }
          finalizeLocalSave(true);
          if (!pendingPatch && !pendingSnapshot) gr55Midi.selectUserPatch(targetUserIndex, true);
          showToast(`Verified ${updatedPatch.bankLabel} in GR-55 Flash ✔`);
        } else {
          finalizeLocalSave(true);
          showToast(`Wrote "${newName}" to GR-55 ${updatedPatch.bankLabel}!`);
        }
      } finally {
        writingPatchRef.current = false;
      }
    })();
  };

  const executeInitPatch = () => {
    const curr = activePatchRef.current;
    patchHistory.pushSnapshot(curr);
    const init = createDefaultPatch(curr.id, curr.bankLabel, 'Init Patch', {
      userIndex: curr.userIndex,
      presetIndex: curr.presetIndex,
      category: curr.category,
    });
    const initSyx = exportPatchToSyx(init, defaultSyx);
    init.rawSyx = initSyx;
    activePatchRef.current = init;
    setActivePatch(init);
    setIsDirty(true);
    if (midiState.connected) {
      gr55Midi.sendRawSyx(initSyx);
    }
    showToast('Initialized patch buffer.');
  };

  const handleInitPatch = () => {
    setInitConfirmOpen(true);
  };

  const handleRevertPatch = () => {
    if (isImportedActiveRef.current && savedRawSyxRef.current) {
      const restored = patchFromRawSyx(
        savedRawSyxRef.current,
        activePatch.id,
        activePatch.bankLabel
      );
      restored.category = activePatch.category;
      setActivePatch(restored);
      patchHistory.clearHistory();
      setIsDirty(false);
      if (midiState.connected) {
        gr55Midi.sendRawSyx(savedRawSyxRef.current);
      }
      showToast('Reverted to original Library patch.');
      return;
    }
    if (midiState.connected) {
      savedRawSyxRef.current = null;
      patchHistory.clearHistory();
      setIsDirty(false);
      if (typeof activePatch.userIndex === 'number') {
        gr55Midi.selectUserPatch(activePatch.userIndex);
      } else if (typeof activePatch.presetIndex === 'number') {
        gr55Midi.selectPresetPatch(activePatch.presetIndex);
      } else {
        gr55Midi.requestCurrentPatch();
      }
      showToast('Reverting from GR-55 memory…');
    } else if (savedRawSyxRef.current) {
      const restored = patchFromRawSyx(
        savedRawSyxRef.current,
        activePatch.id,
        activePatch.bankLabel,
        activePatch.userIndex
      );
      restored.presetIndex = activePatch.presetIndex;
      restored.category = activePatch.category;
      setActivePatch(restored);
      patchHistory.clearHistory();
      setIsDirty(false);
      showToast('Reverted unsaved changes.');
    } else {
      const first = patchHistory.firstSnapshot();
      if (first) {
        setActivePatch(first);
        patchHistory.clearHistory();
        setIsDirty(false);
        showToast('Reverted unsaved changes.');
      }
    }
  };

  const handleChangeSourceRoute = (
    src: 'pcm1' | 'pcm2' | 'modeling' | 'normalPu',
    route: LineRoute
  ) => {
    const val = ROUTE_TO_BYTE[route];
    if (src === 'normalPu') {
      updateActivePatch((p) => ({ ...p, normalPuRoute: route }), [0x02, 0x2e, [val]]);
    } else if (src === 'modeling') {
      updateActivePatch((p) => ({ ...p, modeling: { ...p.modeling, route } }), [0x02, 0x2d, [val]]);
    } else {
      const lsb = src === 'pcm1' ? 0x20 : 0x21;
      updateActivePatch((p) => ({ ...p, [src]: { ...p[src], route } }), [lsb, 0x16, [val]]);
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0d1016] text-slate-100">
      <HeaderBar
        patch={activePatch}
        midiState={midiState}
        isDirty={isDirty}
        autoSync={autoSync}
        previewTargetLabel={
          midiState.connected &&
          typeof activePatch.userIndex !== 'number' &&
          typeof activePatch.presetIndex !== 'number'
            ? hardwareSlot?.label ?? null
            : null
        }
        onToggleMidi={handleToggleMidi}
        onOpenMidiPorts={handleOpenMidiPorts}
        onSyncFromGr55={() => gr55Midi.requestCurrentPatch()}
        onToggleAutoSync={() => setAutoSync((v) => !v)}
        onPrevPatch={() => handleStepPatch(-1)}
        onNextPatch={() => handleStepPatch(1)}
        onRenamePatch={(name) => {
          const padded = name.slice(0, 16).padEnd(16, ' ');
          const bytes = Array.from(padded, (ch) => {
            const c = ch.charCodeAt(0);
            return c >= 0x20 && c <= 0x7e ? c : 0x20;
          });
          updateActivePatch((p) => ({ ...p, name }), [0x00, 0x01, bytes]);
        }}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onOpenAbout={() => setAboutModalOpen(true)}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <PatchSidebar
          bank={sidebarBank}
          onBankChange={setSidebarBank}
          userPatches={userPatches}
          leadPatches={leadPatches}
          rhythmPatches={rhythmPatches}
          otherPatches={otherPatches}
          importedPatches={importedPatches}
          activePatchId={activePatch.id}
          isDirty={isDirty}
          copiedPatchName={copiedPatch?.name ?? null}
          singleClickLoad={settings.sidebarClickMode === 'single'}
          onSelectPatch={handleSelectPatch}
          onOpenInEditor={(patch) => {
            handleSelectPatch(patch);
            setBottomSection('editor');
            setPatchViewTab('edit');
          }}
          onCopyPatch={handleCopyPatch}
          onPastePatch={handlePastePatch}
          onImportBlockFromPatch={handleImportBlockFromPatch}
          onSaveToManager={handleRequestSaveToManager}
          onExportG5l={(patch) => bulkTransfer.exportLocalPatchesToG5l([patch])}
          onExportPatch={handleExportPatch}
          onOpenWriteModal={handleOpenWriteModal}
        />

        <main className="flex-1 flex flex-col gap-3 p-3 min-w-0 min-h-0 overflow-hidden">
          {bottomSection === 'system' ? (
            <SystemView
              setup={system.setup}
              midi={system.midi}
              pedalBlock02={system.systemState.rawBlocks[0x02]}
              gkSets={system.gkSets}
              connected={midiState.connected}
              coreLoaded={system.systemState.coreLoaded}
              gkSetsLoaded={system.systemState.gkSetsLoaded}
              onWriteBytes={system.writeSystemBytes}
              onSyncCore={system.syncSystemCore}
              onEnterGkSetsTab={system.ensureGkSetsLoaded}
              onRefreshGkSets={system.refreshGkSets}
              onBackupSystem={() => system.exportSystemSyx(showToast)}
              onRestoreSystemFile={(file) => void system.importSystemSyxFile(file, showToast)}
            />
          ) : bottomSection === 'manager' ? (
            <PatchManagerView
              userPatches={userPatches}
              importedPatches={importedPatches}
              activePatchId={activePatch.id}
              midiState={midiState}
              transfer={bulkTransfer.transfer}
              detailScanProgress={bulkTransfer.detailScan}
              copiedPatchName={copiedPatch?.name ?? null}
              patchDescriptions={patchDescriptions}
              blockPresets={blockPresets.allPresets}
              communityEntries={communityEntries}
              communityCategories={communityCategories}
              communityLoading={communityLoading}
              communityError={communityError}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              onEnsureCommunityLoaded={ensureCommunityLoaded}
              onAuditionCommunity={(entry) =>
                handleSelectPatch(materializeCommunityPatch(entry, defaultSyx))
              }
              onEditCommunityInStudio={(entry) => {
                handleSelectPatch(materializeCommunityPatch(entry, defaultSyx));
                setBottomSection('editor');
                setPatchViewTab('edit');
              }}
              onCopyCommunity={(entry) =>
                handleCopyPatch(materializeCommunityPatch(entry, defaultSyx))
              }
              onWriteCommunity={(entry) => {
                handleSelectPatch(materializeCommunityPatch(entry, defaultSyx));
                setWriteModalOpen(true);
              }}
              onSaveCommunityToLibrary={(entry) =>
                handleRequestSaveToManager(materializeCommunityPatch(entry, defaultSyx))
              }
              onExportCommunitySyx={(entry) =>
                handleExportPatch(materializeCommunityPatch(entry, defaultSyx))
              }
              onPromoteCommunitySelected={handlePromoteCommunitySelected}
              onExportCommunityG5l={(entries) =>
                bulkTransfer.exportLocalPatchesToG5l(
                  entries.map((e) => materializeCommunityPatch(e, defaultSyx))
                )
              }
              onAuditionPatch={handleSelectPatch}
              onEditPatchInStudio={(patch) => {
                handleSelectPatch(patch);
                setBottomSection('editor');
                setPatchViewTab('edit');
              }}
              onInspectUserSlot={handleInspectUserSlot}
              onRescanDetails={() => {
                const all = Array.from({ length: 297 }, (_, i) => i);
                void bulkTransfer.scanUserDetails(all);
              }}
              onCopyPatch={handleCopyPatch}
              onPastePatch={handlePastePatch}
              onImportBlockFromPatch={handleImportBlockFromPatch}
              onImportBlockFromCommunity={handleImportBlockFromCommunity}
              onOpenWriteForPatch={(patch) => {
                handleSelectPatch(patch);
                setWriteModalOpen(true);
              }}
              onSaveToManager={handleRequestSaveToManager}
              onExportPatch={handleExportPatch}
              onExportLiveUserSyx={handleExportLiveUserSyx}
              onExportG5l={bulkTransfer.exportLocalPatchesToG5l}
              onParsePatchFileForRestore={handleParsePatchFileForRestore}
              onRemoveImportedPatch={(patchId) => {
                setImportedPatches((prev) =>
                  renumberImportedPatches(prev.filter((p) => p.id !== patchId))
                );
                showToast('Removed patch from imported list.');
              }}
              onRemoveSelectedImported={(patchIds) => {
                setImportedPatches((prev) =>
                  renumberImportedPatches(prev.filter((p) => !patchIds.includes(p.id)))
                );
                showToast(`Removed ${patchIds.length} patch(es) from imported list.`);
              }}
              onDeleteAllImported={() => {
                setImportedPatches([]);
                showToast('Deleted all imported patches.');
              }}
              onSavePatchDescription={handleSavePatchDescription}
              onRescanNames={() => gr55Midi.scanUserPatchNames(297)}
              onImportFile={handleImportFile}
              onStartBackup={bulkTransfer.startBackup}
              onStartRestore={bulkTransfer.startRestore}
              onCancelTransfer={bulkTransfer.cancelTransfer}
              onRenameBlockPreset={blockPresets.renamePreset}
              onDeleteBlockPreset={blockPresets.deletePreset}
              onDeleteSelectedBlockPresets={(ids) => {
                ids.forEach((id) => blockPresets.deletePreset(id));
                showToast(`Deleted ${ids.length} preset(s).`);
              }}
              onExportBlockPresets={handleExportBlockPresets}
              onImportBlockPresetsFile={handleImportBlockPresetsFile}
            />
          ) : (
            <>
              {/* Patch-level navigation tabs + patch-scoped Undo/Redo & fixed A|B */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#283040] w-full shrink-0">
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <div className="flex items-center gap-2 shrink-0">
                    <SlidersHorizontal className="w-4 h-4 text-orange-400" />
                    <h2 className="text-sm font-bold uppercase tracking-widest text-white">
                      Patch Editor
                    </h2>
                  </div>

                  <div className="flex bg-[#0d1016] border border-[#283040] rounded-lg p-0.5 shrink-0">
                    {(
                      [
                        { id: 'edit', label: 'Edit' },
                        { id: 'master', label: 'Master' },
                        { id: 'pedals', label: 'Pedal / GK' },
                        { id: 'assigns', label: 'Assigns 1–8' },
                      ] as const
                    ).map(({ id, label }) => {
                      const active = patchViewTab === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPatchViewTab(id)}
                          className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                            active
                              ? 'bg-orange-500/20 text-orange-300'
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1 pr-2 border-r border-[#283040]">
                    <button
                      type="button"
                      onClick={handleInitPatch}
                      className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#0d1016] hover:bg-[#1c222e] border border-[#283040] text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
                      title="Initialize current patch buffer to defaults"
                    >
                      <Trash2 className="w-3 h-3" />
                      Init
                    </button>
                    <button
                      type="button"
                      disabled={!isDirty}
                      onClick={handleRevertPatch}
                      className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#0d1016] hover:bg-[#1c222e] border border-[#283040] text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      title="Discard unsaved changes and reload from GR-55"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Revert
                    </button>
                  </div>

                  <div className="flex items-center bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={!patchHistory.canUndo}
                      className="p-1.5 rounded text-slate-300 hover:bg-[#1c222e] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      title="Undo (Ctrl+Z)"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleRedo}
                      disabled={!patchHistory.canRedo}
                      className="p-1.5 rounded text-slate-300 hover:bg-[#1c222e] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      title="Redo (Ctrl+Y)"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Fixed-width A | B segmented toggle (zero layout shift) */}
                  <div
                    className={`flex items-center bg-[#0d1016] border border-[#283040] rounded-lg p-0.5 ${
                      !savedRawSyxRef.current || (!isDirty && !abComparingOriginal)
                        ? 'opacity-35 pointer-events-none'
                        : ''
                    }`}
                    title="Compare Saved Original (A) vs Current Edit (B)"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!abComparingOriginal) handleToggleAB();
                      }}
                      className={`w-7 py-1 rounded text-[10px] font-bold uppercase cursor-pointer transition ${
                        abComparingOriginal
                          ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                          : 'text-slate-500 hover:text-slate-300 border border-transparent'
                      }`}
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (abComparingOriginal) handleToggleAB();
                      }}
                      className={`w-7 py-1 rounded text-[10px] font-bold uppercase cursor-pointer transition ${
                        !abComparingOriginal && isDirty
                          ? 'bg-orange-500/25 text-orange-200 border border-orange-400/50'
                          : 'text-slate-500 hover:text-slate-300 border border-transparent'
                      }`}
                    >
                      B
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRequestSaveToManager(activePatch)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 transition cursor-pointer"
                    title="Save current patch directly to My Library without generating a file"
                  >
                    <BookmarkPlus className="w-3 h-3" />
                    <span className="hidden xl:inline">Save to Library</span>
                    <span className="xl:hidden">Library</span>
                  </button>

                  <button
                    type="button"
                    disabled={abComparingOriginal}
                    onClick={() => setWriteModalOpen(true)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition ${
                      abComparingOriginal
                        ? 'bg-[#151a24] border border-[#283040] text-slate-600 opacity-50 cursor-not-allowed'
                        : isDirty
                          ? 'bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-400 hover:to-orange-400 text-white shadow-lg shadow-orange-500/35 ring-1 ring-amber-300/50 cursor-pointer'
                          : 'bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-slate-200 cursor-pointer'
                    }`}
                    title={
                      abComparingOriginal
                        ? 'Switch to B (Edited) to write your changes'
                        : isDirty
                          ? 'You have unsaved changes — click to WRITE permanently to GR-55'
                          : 'Write patch to a GR-55 User memory slot'
                    }
                  >
                    <Save className="w-3 h-3" />
                    <span>{isDirty ? 'Write*' : 'Write'}</span>
                  </button>

                  <div className="hidden lg:flex items-center gap-2 pl-2 pr-1 border-l border-[#283040] shrink-0">
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider shrink-0">
                      Lvl
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      value={activePatch.patchLevel}
                      onChange={(e) => {
                        const level = Number(e.target.value);
                        const [msb, lsb] = encodeNibblePair(level);
                        updateActivePatch((p) => ({ ...p, patchLevel: level }), [0x02, 0x30, [msb, lsb]]);
                      }}
                      className="studio-slider w-20 min-w-0"
                      title="GR-55 Patch Level (0–200)"
                    />
                    <span className="font-mono-num text-[10px] text-slate-300 w-8 text-right shrink-0">
                      {activePatch.patchLevel}
                    </span>
                  </div>
                </div>
              </div>

              {patchViewTab === 'master' ? (
                <MasterView
                  patch={activePatch}
                  onUpdatePatch={updateActivePatch}
                  systemOverrides={system.overrides}
                />
              ) : patchViewTab === 'pedals' ? (
                <PedalGkView
                  patch={activePatch}
                  onUpdatePatch={updateActivePatch}
                  systemOverrides={system.overrides}
                />
              ) : patchViewTab === 'assigns' ? (
                <div className="flex-1 min-h-0 overflow-y-auto bg-[#141821] border border-[#283040] rounded-xl p-4">
                  <AssignsView patch={activePatch} onUpdatePatch={updateActivePatch} />
                </div>
              ) : (
                <>
                  <SignalChain
                    patch={activePatch}
                    selectedTab={selectedTab}
                    onSelectTab={(tab) => {
                      setSelectedTab(tab);
                      if (settings.moduleViewMode === 'modal') {
                        setModuleModalOpen(true);
                      }
                    }}
                    onSetStructure={(structure) =>
                      updateActivePatch(
                        (p) => ({ ...p, structure }),
                        [0x02, 0x2c, [structure === 2 ? 1 : 0]]
                      )
                    }
                    onToggleSource={(src) => {
                      const curr = activePatchRef.current;
                      if (src === 'normalPu') {
                        updateActivePatch(
                          (p) => ({ ...p, normalPuEnabled: !p.normalPuEnabled }),
                          [0x02, 0x32, [curr.normalPuEnabled ? 1 : 0]]
                        );
                      } else if (src === 'modeling') {
                        updateActivePatch(
                          (p) => ({ ...p, modeling: { ...p.modeling, enabled: !p.modeling.enabled } }),
                          [0x10, 0x0a, [curr.modeling.enabled ? 1 : 0]]
                        );
                      } else {
                        const lsb = src === 'pcm1' ? 0x20 : 0x21;
                        updateActivePatch(
                          (p) => ({ ...p, [src]: { ...p[src], enabled: !p[src].enabled } }),
                          [lsb, 0x03, [curr[src].enabled ? 1 : 0]]
                        );
                      }
                    }}
                    onChangeSourceRoute={handleChangeSourceRoute}
                    onToggleEffect={(fx) => {
                      const curr = activePatchRef.current;
                      const addrMap: Record<typeof fx, [number, number]> = {
                        amp: [0x07, 0x00],
                        mod: [0x07, 0x15],
                        mfx: [0x03, 0x04],
                        chorus: [0x06, 0x00],
                        delay: [0x06, 0x05],
                        reverb: [0x06, 0x0c],
                        eq: [0x06, 0x11],
                      };
                      const [lsb, off] = addrMap[fx];
                      updateActivePatch(
                        (p) => ({ ...p, [fx]: { ...p[fx], enabled: !p[fx].enabled } }),
                        [lsb, off, [curr[fx].enabled ? 0 : 1]]
                      );
                    }}
                  />

                  {moduleModalOpen ? (
                    <div
                      className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
                      onClick={() => setModuleModalOpen(false)}
                    >
                      <div
                        className="w-full max-w-[1280px] h-[88vh] flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ParameterEditor
                          patch={activePatch}
                          selectedTab={selectedTab}
                          onUpdatePatch={updateActivePatch}
                          blockPresets={blockPresetController}
                          isExpanded
                          onToggleExpand={() => setModuleModalOpen(false)}
                        />
                      </div>
                    </div>
                  ) : (
                    <ParameterEditor
                      patch={activePatch}
                      selectedTab={selectedTab}
                      onUpdatePatch={updateActivePatch}
                      blockPresets={blockPresetController}
                      isExpanded={false}
                      onToggleExpand={() => setModuleModalOpen(true)}
                    />
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      {settings.midiMonitorEnabled && midiMonitorOpen && (
        <MidiMonitorDrawer
          entries={midiMonitor.entries}
          onClear={midiMonitor.clearLogs}
          onClose={() => setMidiMonitorOpen(false)}
        />
      )}

      <BottomBar
        activeSection={bottomSection}
        onSelectSection={setBottomSection}
        midiState={midiState}
        liveLog={midiMonitor.liveLog}
        detailScanProgress={bulkTransfer.detailScan}
        ctlOn={activePatch.pedals.ctlStatus === 1}
        expSwOn={activePatch.pedals.expSwStatus === 1}
        midiMonitorEnabled={settings.midiMonitorEnabled}
        midiMonitorOpen={midiMonitorOpen}
        onToggleMidiMonitor={handleToggleMidiMonitor}
        onToggleCtl={handleToggleCtl}
        onToggleExpSw={handleToggleExpSw}
        onOpenAbout={handleOpenAbout}
      />

      {/* WRITE Modal */}
      {writeModalOpen && (
        <WritePatchModal
          patch={activePatch}
          userPatches={userPatches}
          connected={midiState.connected}
          savedRawSyx={savedRawSyxRef.current}
          defaultTargetIndex={hardwareSlot?.userIndex}
          verifyDefault={settings.verifyFlashDefault}
          onConfirmWrite={handleConfirmWrite}
          onClose={() => setWriteModalOpen(false)}
        />
      )}

      {/* Save to Manager Conflict / Update Modal */}
      {saveManagerTarget && (
        <SaveToManagerModal
          initialName={saveManagerTarget.name}
          existingMatch={(() => {
            const same = importedPatches.find((p) => p.id === saveManagerTarget.id);
            const match = same ?? findImportedByName(importedPatches, saveManagerTarget.name);
            return match ? { id: match.id, bankLabel: match.bankLabel, name: match.name } : null;
          })()}
          isSameG5lItem={importedPatches.some((p) => p.id === saveManagerTarget.id)}
          existingNames={importedPatches.map((p) => p.name)}
          existingList={importedPatches.map((p) => ({
            id: p.id,
            bankLabel: p.bankLabel,
            name: p.name,
          }))}
          onConfirm={(name, mode, targetId) =>
            handleConfirmSaveToManager(saveManagerTarget, name, mode, targetId)
          }
          onClose={() => setSaveManagerTarget(null)}
        />
      )}

      {/* Import Duplicate Names Modal */}
      {pendingImport && (
        <ImportConflictModal
          fileName={pendingImport.fileName}
          totalIncoming={pendingImport.patches.length}
          duplicateNames={pendingImport.duplicateNames}
          onResolve={(strategy) => {
            const { fileName, patches } = pendingImport;
            setPendingImport(null);
            applyImportBatch(fileName, patches, strategy);
          }}
          onClose={() => setPendingImport(null)}
        />
      )}

      {/* MIDI Port Selector Modal (USB-MIDI / Wireless Dongle) */}
      {midiPortModalOpen && (
        <MidiPortModal
          inputs={midiState.availableInputs}
          outputs={midiState.availableOutputs}
          connected={midiState.connected}
          currentInputId={midiState.inputId}
          currentOutputId={midiState.outputId}
          onConnect={(inId, outId) => void handleConnectMidiPort(inId, outId)}
          onDisconnect={handleDisconnectMidi}
          onClose={() => setMidiPortModalOpen(false)}
        />
      )}

      {/* About / Help / Credits Modal */}
      {aboutModalOpen && <AboutModal onClose={() => setAboutModalOpen(false)} />}

      {/* Settings & Workspace Modal */}
      {settingsModalOpen && (
        <SettingsModal
          settings={settings}
          isDirty={isDirty}
          existingImportedPatches={importedPatches}
          defaultSyx={defaultSyx}
          onUpdateSettings={updateSettings}
          onResetSettings={resetSettings}
          onOpenMidiPorts={() => void handleOpenMidiPorts()}
          onExportWorkspace={handleExportWorkspace}
          onImportWorkspace={handleImportWorkspace}
          onNotify={showToast}
          onClearUserCache={handleClearUserCache}
          safetySnapshots={safetySnapshots.snapshots}
          onLoadSnapshot={executeLoadSnapshot}
          onRequestLoadSnapshotWhenDirty={(snap) => setPendingSnapshot(snap)}
          onDownloadSnapshotG5l={handleDownloadSnapshotG5l}
          onDownloadSnapshotSyx={handleDownloadSnapshotSyx}
          onExportAllSnapshotsG5l={handleExportAllSnapshotsG5l}
          onClearSnapshots={safetySnapshots.clearSnapshots}
          onClose={() => setSettingsModalOpen(false)}
        />
      )}

      {/* Unsaved Changes Confirmation Modal (Patch Switch OR Safety Snapshot Load) */}
      {(pendingPatch || pendingSnapshot) && !writeModalOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => {
            setPendingPatch(null);
            setPendingSnapshot(null);
          }}
        >
          <div
            className="w-full max-w-sm bg-[#141821] border border-amber-500/40 rounded-2xl shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-amber-300">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-bold">Unsaved Changes</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Patch <strong className="text-white">{activePatch.bankLabel} — {activePatch.name}</strong> has unsaved edits. What would you like to do before{' '}
              {pendingSnapshot ? (
                <>
                  loading snapshot <strong className="text-cyan-300">{pendingSnapshot.bankLabel} — {pendingSnapshot.previousName}</strong>?
                </>
              ) : (
                <>
                  switching to <strong className="text-cyan-300">{pendingPatch?.bankLabel}</strong>?
                </>
              )}
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => setWriteModalOpen(true)}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 cursor-pointer"
              >
                Write / Save {activePatch.bankLabel} First
              </button>
              <button
                onClick={() => {
                  if (pendingSnapshot) {
                    const snap = pendingSnapshot;
                    setPendingSnapshot(null);
                    executeLoadSnapshot(snap);
                  } else if (pendingPatch) {
                    const next = pendingPatch;
                    setPendingPatch(null);
                    executeSelectPatch(next);
                  }
                }}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-red-300 bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 cursor-pointer"
              >
                {pendingSnapshot ? 'Discard & Load Snapshot' : 'Discard & Switch'}
              </button>
              <button
                onClick={() => {
                  setPendingPatch(null);
                  setPendingSnapshot(null);
                }}
                className="w-full py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Init Patch Confirmation Modal */}
      {initConfirmOpen && (
        <ConfirmModal
          title="Initialize Patch"
          message="Initialize current patch buffer to factory default? You can still undo this action."
          confirmLabel="Initialize"
          tone="amber"
          onConfirm={executeInitPatch}
          onClose={() => setInitConfirmOpen(false)}
        />
      )}

      {/* Paste Over Unsaved Changes Confirmation Modal */}
      {pendingPasteTarget && (
        <ConfirmModal
          title="Discard Unsaved Edits?"
          message={`You have unsaved edits on "${activePatch.name}". Paste "${copiedPatch?.name ?? 'copied patch'}" into ${pendingPasteTarget.bankLabel} and discard current edits?`}
          confirmLabel="Discard & Paste"
          tone="danger"
          onConfirm={() => {
            const target = pendingPasteTarget;
            setPendingPasteTarget(null);
            executePastePatch(target);
          }}
          onClose={() => setPendingPasteTarget(null)}
        />
      )}

      {/* External Pedal Switch Confirmation Modal */}
      {pendingExternalPatch && (
        <ConfirmModal
          title="GR-55 Switched Patch"
          message={`The GR-55 pedal switched to ${pendingExternalPatch.bankLabel} — ${pendingExternalPatch.name}. Sync editor and discard unsaved edits on "${activePatch.name}", or keep editing on PC?`}
          confirmLabel="Discard & Sync"
          cancelLabel="Keep Editing"
          tone="amber"
          onConfirm={() => {
            const target = pendingExternalPatch;
            setPendingExternalPatch(null);
            clearBlockFrameTimers();
            activeSlotKeyRef.current = target.id;
            savedRawSyxRef.current = null;
            patchHistory.clearHistory();
            activePatchRef.current = { ...target };
            setActivePatch(activePatchRef.current);
            setIsDirty(false);
            if (midiState.connected) gr55Midi.requestCurrentPatch(false);
          }}
          onClose={() => setPendingExternalPatch(null)}
        />
      )}

      {toast && (
        <div className="fixed bottom-16 right-5 px-4 py-2 rounded-lg bg-[#1c2331] border border-cyan-500/40 text-xs font-medium text-white shadow-xl shadow-black/50 z-50">
          {toast}
        </div>
      )}
    </div>
  );
}
