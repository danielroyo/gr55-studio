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
  GR55Patch,
  INITIAL_LEAD_PATCHES,
  INITIAL_OTHER_PATCHES,
  INITIAL_PRESET_PATCHES,
  INITIAL_RHYTHM_PATCHES,
  INITIAL_USER_PATCHES,
  LineRoute,
  MidiFrame,
  patchFromRawSyx,
  ROUTE_TO_BYTE,
  writeSyxByte,
} from './core/patchModel';
import { encodeNibblePair } from './core/sysex';
import { downloadBytes, exportPatchToSyx, parsePatchFile } from './core/g5lParser';
import { gr55Midi, MidiConnectionState } from './core/webMidi';
import {
  applyBlockSnapshot,
  PresettableBlockId,
  SavedBlockPreset,
  serializeBlockPresetsJson,
} from './core/blockPresets';
import {
  decodeUserCacheSyx,
  getPatchDescKey,
  loadImportedPatches,
  loadPatchDescriptions,
  loadUserPatchCache,
  renumberImportedPatches,
  saveImportedPatches,
  savePatchDescriptions,
  saveUserPatchCache,
} from './core/patchMetadata';
import {
  findImportedByName,
  findImportNameConflicts,
  ImportConflictStrategy,
  mergeImportedBatch,
  savePatchToManagerList,
} from './core/managerLibrary';
import {
  CommunityPatchEntry,
  fetchCommunityLibrary,
  materializeCommunityPatch,
} from './core/communityLibrary';
import { loadFavorites, saveFavorites } from './core/patchFilters';
import {
  loadImportedPatchesIdb,
  loadUserCacheIdb,
  saveImportedPatchesIdb,
  saveUserCacheIdb,
} from './storage/patchStorage';
import { useSystemState } from './hooks/useSystemState';
import { useBlockPresets } from './hooks/useBlockPresets';
import { useBulkTransfer } from './hooks/useBulkTransfer';
import { usePatchHistory } from './hooks/usePatchHistory';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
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

export default function App() {
  const [userPatches, setUserPatches] = useState<GR55Patch[]>(() => {
    const cache = loadUserPatchCache();
    return INITIAL_USER_PATCHES.map((p) => {
      if (typeof p.userIndex !== 'number') return p;
      const hit = cache[p.userIndex];
      if (!hit) return p;
      const syx = decodeUserCacheSyx(hit.b64);
      return syx ? { ...p, name: hit.name || p.name, rawSyx: syx } : p;
    });
  });
  const [leadPatches] = useState<GR55Patch[]>(INITIAL_LEAD_PATCHES);
  const [rhythmPatches] = useState<GR55Patch[]>(INITIAL_RHYTHM_PATCHES);
  const [otherPatches] = useState<GR55Patch[]>(INITIAL_OTHER_PATCHES);
  const [importedPatches, setImportedPatches] = useState<GR55Patch[]>(() =>
    loadImportedPatches()
  );
  const [activePatch, setActivePatch] = useState<GR55Patch>(() => {
    const first = userPatches[0];
    if (first?.rawSyx && first.rawSyx.length >= 1333) {
      const parsed = patchFromRawSyx(first.rawSyx, first.id, first.bankLabel, first.userIndex);
      parsed.category = first.category;
      return parsed;
    }
    return INITIAL_USER_PATCHES[0];
  });
  const [defaultSyx, setDefaultSyx] = useState<Uint8Array>(new Uint8Array(1333));

  useEffect(() => {
    saveImportedPatches(importedPatches);
    void saveImportedPatchesIdb(importedPatches);
  }, [importedPatches]);

  useEffect(() => {
    let active = true;
    void loadImportedPatchesIdb().then((patches) => {
      if (active && patches && patches.length > importedPatches.length) {
        setImportedPatches(patches);
      }
    });
    void loadUserCacheIdb().then((cache) => {
      if (!active || !cache) return;
      setUserPatches((prev) =>
        prev.map((p) => {
          if (typeof p.userIndex !== 'number' || p.rawSyx) return p;
          const hit = cache[p.userIndex];
          return hit ? { ...p, name: hit.name || p.name, rawSyx: new Uint8Array(hit.rawSyx) } : p;
        })
      );
    });
    return () => {
      active = false;
    };
  // Hydrate once on mount from IndexedDB (with localStorage migration)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [sidebarBank, setSidebarBank] = useState<LibraryBank>('user');
  const [patchViewTab, setPatchViewTab] = useState<'edit' | 'master' | 'pedals' | 'assigns'>('edit');
  const [selectedTab, setSelectedTab] = useState<EditorTabId>('amp');
  const [bottomSection, setBottomSection] = useState<BottomSectionId>('editor');
  const [midiState, setMidiState] = useState<MidiConnectionState>(gr55Midi.getState());
  const system = useSystemState(midiState.connected);
  const handleSystemFrameRef = useRef(system.handleSystemFrame);
  useEffect(() => {
    handleSystemFrameRef.current = system.handleSystemFrame;
  }, [system.handleSystemFrame]);
  const [isDirty, setIsDirty] = useState(false);
  const [autoSync, setAutoSync] = useState(false);
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [abComparingOriginal, setAbComparingOriginal] = useState(false);
  const abEditedPatchRef = useRef<GR55Patch | null>(null);
  const [pendingPatch, setPendingPatch] = useState<GR55Patch | null>(null);
  const [hardwareSlot, setHardwareSlot] = useState<{ label: string; userIndex?: number } | null>(null);
  const [saveManagerTarget, setSaveManagerTarget] = useState<GR55Patch | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    patches: GR55Patch[];
    duplicateNames: string[];
  } | null>(null);
  const [communityEntries, setCommunityEntries] = useState<CommunityPatchEntry[]>([]);
  const [communityCategories, setCommunityCategories] = useState<string[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const communityRequestedRef = useRef(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(loadFavorites()));
  const [midiPortModalOpen, setMidiPortModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const [copiedPatch, setCopiedPatch] = useState<{ name: string; rawSyx: Uint8Array } | null>(null);

  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);

  const handleToggleFavorite = useCallback((favKey: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(favKey)) next.delete(favKey);
      else next.add(favKey);
      return next;
    });
  }, []);
  const [patchDescriptions, setPatchDescriptions] = useState<Record<string, string>>(() =>
    loadPatchDescriptions()
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    savePatchDescriptions(patchDescriptions);
  }, [patchDescriptions]);

  const patchHistory = usePatchHistory();

  const savedRawSyxRef = useRef<Uint8Array | null>(
    activePatch.rawSyx && activePatch.rawSyx.length >= 1333
      ? new Uint8Array(activePatch.rawSyx)
      : null
  );
  const activeSlotKeyRef = useRef<string>(INITIAL_USER_PATCHES[0].id);
  const activePatchRef = useRef<GR55Patch>(activePatch);
  const userPatchesRef = useRef<GR55Patch[]>(userPatches);
  const isDirtyRef = useRef<boolean>(false);
  const isImportedActiveRef = useRef<boolean>(false);
  const lastEditRef = useRef<{ key: string; time: number }>({ key: '', time: 0 });

  useEffect(() => {
    activePatchRef.current = activePatch;
  }, [activePatch]);

  useEffect(() => {
    userPatchesRef.current = userPatches;
  }, [userPatches]);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    isImportedActiveRef.current =
      typeof activePatch.userIndex !== 'number' && typeof activePatch.presetIndex !== 'number';
  }, [activePatch.userIndex, activePatch.presetIndex]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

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

  const bulkTransfer = useBulkTransfer(defaultSyx, showToast, handleSlotRestored, handleSlotInspected);
  const { scanUserDetails } = bulkTransfer;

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

  useEffect(() => {
    if (midiState.scanningNames || bulkTransfer.detailScan) return;
    const timer = window.setTimeout(() => {
      saveUserPatchCache(userPatches);
      void saveUserCacheIdb(userPatches);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [midiState.scanningNames, bulkTransfer.detailScan, userPatches]);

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
        saveUserPatchCache(next);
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
          window.setTimeout(() => gr55Midi.sendMultiByteParameter(lsb, off, bytes), idx * 15);
        });
      }
      if (toastMsg) showToast(toastMsg);
    },
    [midiState.connected, showToast, patchHistory.pushSnapshot]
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

  const handleSavePatchDescription = useCallback((patch: GR55Patch, desc: string) => {
    const key = getPatchDescKey(patch);
    setPatchDescriptions((prev) => {
      if (!desc) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: desc };
    });
  }, []);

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

    fetch('/default.syx')
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        const arr = new Uint8Array(buf);
        setDefaultSyx(arr);
        gr55Midi.setTemplateSyx(arr);
        if (!savedRawSyxRef.current && !isDirtyRef.current && !activePatchRef.current.rawSyx) {
          savedRawSyxRef.current = new Uint8Array(arr);
        }
      })
      .catch(() => {
        /* fallback empty template */
      });
  }, [showToast, leadPatches, rhythmPatches, otherPatches]);

  // Optional 5-second Auto Sync polling (silent; paused only for 1.5s during active UI edits)
  useEffect(() => {
    if (!autoSync || !midiState.connected) return;
    let followUpTimer: number | null = null;
    const id = window.setInterval(() => {
      const idle = Date.now() - lastEditRef.current.time > 1500;
      if (idle && !midiState.syncing && !midiState.scanningNames) {
        if (!isImportedActiveRef.current) {
          gr55Midi.requestCurrentPatchSlot();
        }
        followUpTimer = window.setTimeout(() => {
          if (Date.now() - lastEditRef.current.time > 1500) {
            gr55Midi.requestCurrentPatch(true);
          }
        }, 120);
      }
    }, 5000);
    return () => {
      window.clearInterval(id);
      if (followUpTimer !== null) window.clearTimeout(followUpTimer);
    };
  }, [autoSync, midiState.connected, midiState.syncing, midiState.scanningNames]);

  const updateActivePatch = useCallback(
    (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: MidiFrame | MidiFrame[]) => {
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
    [midiState.connected, defaultSyx, patchHistory.pushSnapshot]
  );

  const handleUndo = useCallback(() => {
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
      gr55Midi.sendRawSyx(res.patch.rawSyx);
    }
  }, [midiState.connected, patchHistory.popUndo]);

  const handleRedo = useCallback(() => {
    const next = patchHistory.popRedo(activePatchRef.current);
    if (!next) return;
    activePatchRef.current = next;
    setActivePatch(next);
    setIsDirty(
      savedRawSyxRef.current ? !arePatchBytesEqual(next.rawSyx, savedRawSyxRef.current) : true
    );
    if (midiState.connected && next.rawSyx) {
      gr55Midi.sendRawSyx(next.rawSyx);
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

  const handlePastePatch = useCallback(
    (target?: GR55Patch) => {
      if (!copiedPatch) return;
      const dest = target ?? activePatch;
      const pastedRaw = new Uint8Array(copiedPatch.rawSyx);
      const pasted = patchFromRawSyx(pastedRaw, dest.id, dest.bankLabel, dest.userIndex);
      pasted.presetIndex = dest.presetIndex;
      pasted.category = dest.category;

      activeSlotKeyRef.current = dest.id;
      patchHistory.pushSnapshot(activePatchRef.current);
      activePatchRef.current = pasted;
      setActivePatch(pasted);
      setIsDirty(true);
      if (midiState.connected) {
        gr55Midi.sendRawSyx(pastedRaw);
      }
      showToast(`Pasted "${copiedPatch.name}" into ${dest.bankLabel} — click WRITE to save.`);
    },
    [copiedPatch, activePatch, midiState.connected, showToast, patchHistory.pushSnapshot]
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

  const handleConnectMidiPort = async (inputId?: string, outputId?: string) => {
    const res = await gr55Midi.connect(inputId, outputId);
    showToast(
      res.connected
        ? `Connected to ${res.outputName} — syncing patch & names…`
        : res.error || 'No GR-55 USB-MIDI port detected.'
    );
  };

  const handleOpenMidiPorts = async () => {
    await gr55Midi.listAvailablePorts();
    setMidiPortModalOpen(true);
  };

  const handleToggleMidi = async () => {
    if (midiState.connected) {
      setAutoSync(false);
      setHardwareSlot(null);
      gr55Midi.disconnect();
      showToast('MIDI disconnected.');
    } else {
      const ports = await gr55Midi.listAvailablePorts();
      if (ports.error) {
        showToast(ports.error);
        return;
      }
      if (ports.outputs.length > 1) {
        setMidiPortModalOpen(true);
      } else {
        await handleConnectMidiPort(ports.inputs[0]?.id, ports.outputs[0]?.id);
      }
    }
  };

  const applyImportBatch = useCallback(
    (fileName: string, patches: GR55Patch[], strategy: ImportConflictStrategy) => {
      const res = mergeImportedBatch(importedPatches, patches, strategy, defaultSyx);
      setImportedPatches(res.next);
      setSidebarBank('imported');
      const parts: string[] = [];
      if (res.added > 0) parts.push(`${res.added} added`);
      if (res.replaced > 0) parts.push(`${res.replaced} replaced`);
      if (res.skipped > 0) parts.push(`${res.skipped} skipped`);
      showToast(`Imported ${fileName}: ${parts.join(', ') || 'no changes'}.`);
    },
    [importedPatches, defaultSyx, showToast]
  );

  const handleImportFile = async (file: File) => {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = parsePatchFile(buf, defaultSyx, file.name);
      const duplicateNames = findImportNameConflicts(importedPatches, parsed.patches);
      if (duplicateNames.length === 0) {
        applyImportBatch(file.name, parsed.patches, 'keep_both');
      } else {
        setPendingImport({ fileName: file.name, patches: parsed.patches, duplicateNames });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to parse file.');
    }
  };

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

  const ensureCommunityLoaded = useCallback(() => {
    if (communityEntries.length > 0 || communityLoading || communityRequestedRef.current) return;
    communityRequestedRef.current = true;
    setCommunityLoading(true);
    setCommunityError(null);
    fetchCommunityLibrary(defaultSyx)
      .then((data) => {
        setCommunityCategories(data.categories);
        setCommunityEntries(data.entries);
      })
      .catch((err) => {
        communityRequestedRef.current = false;
        setCommunityError(err instanceof Error ? err.message : 'Failed to load Community library.');
      })
      .finally(() => setCommunityLoading(false));
  }, [communityEntries.length, communityLoading, defaultSyx]);

  const handlePromoteCommunitySelected = useCallback(
    (entries: CommunityPatchEntry[]) => {
      if (entries.length === 0) return;
      const patches = entries.map((e) => materializeCommunityPatch(e, defaultSyx));
      const duplicateNames = findImportNameConflicts(importedPatches, patches);
      if (duplicateNames.length === 0) {
        applyImportBatch('Community', patches, 'keep_both');
      } else {
        setPendingImport({ fileName: 'Community', patches, duplicateNames });
      }
    },
    [defaultSyx, importedPatches, applyImportBatch]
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

    if (midiState.connected) {
      if (verifyAfterWrite) {
        showToast(`Writing & verifying "${newName}" at ${updatedPatch.bankLabel}…`);
        void (async () => {
          await gr55Midi.writePatchToUserSlotAsync(syx, targetUserIndex);
          const readBack = await gr55Midi.readUserPatchFull(targetUserIndex);
          gr55Midi.selectUserPatch(targetUserIndex);
          if (readBack && arePatchBytesEqual(readBack, syx)) {
            showToast(`Verified ${updatedPatch.bankLabel} in GR-55 Flash ✔`);
          } else {
            showToast(
              `Warning: Flash read-back mismatch on ${updatedPatch.bankLabel} — check MIDI connection.`
            );
          }
        })();
      } else {
        gr55Midi.writePatchToUserSlot(syx, targetUserIndex);
        showToast(`Wrote "${newName}" to GR-55 ${updatedPatch.bankLabel}!`);
      }
    } else {
      showToast(`Saved "${newName}" locally to ${updatedPatch.bankLabel} (offline).`);
    }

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

    if (pendingPatch) {
      const next = pendingPatch;
      setPendingPatch(null);
      executeSelectPatch(next);
    }
  };

  const handleInitPatch = () => {
    if (!window.confirm('Initialize current patch buffer to factory default?')) return;
    const init = createDefaultPatch(activePatch.id, activePatch.bankLabel, 'Init Patch', {
      userIndex: activePatch.userIndex,
    });
    setActivePatch(init);
    setIsDirty(true);
    if (midiState.connected) {
      gr55Midi.sendRawSyx(exportPatchToSyx(init, defaultSyx));
    }
    showToast('Initialized patch buffer.');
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
          onSelectPatch={handleSelectPatch}
          onOpenInEditor={(patch) => {
            handleSelectPatch(patch);
            setBottomSection('editor');
            setPatchViewTab('edit');
          }}
          onCopyPatch={handleCopyPatch}
          onPastePatch={handlePastePatch}
          onSaveToManager={handleRequestSaveToManager}
          onExportPatch={handleExportPatch}
          onImportFile={handleImportFile}
          onOpenWriteModal={() => setWriteModalOpen(true)}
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
              onOpenWriteForPatch={(patch) => {
                handleSelectPatch(patch);
                setWriteModalOpen(true);
              }}
              onSaveToManager={handleRequestSaveToManager}
              onExportPatch={handleExportPatch}
              onExportG5l={bulkTransfer.exportLocalPatchesToG5l}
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
                    onSelectTab={setSelectedTab}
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

                  <ParameterEditor
                    patch={activePatch}
                    selectedTab={selectedTab}
                    onUpdatePatch={updateActivePatch}
                    blockPresets={blockPresetController}
                  />
                </>
              )}
            </>
          )}
        </main>
      </div>

      <BottomBar
        activeSection={bottomSection}
        onSelectSection={setBottomSection}
        midiState={midiState}
        detailScanProgress={bulkTransfer.detailScan}
        patchLevel={activePatch.patchLevel}
        ctlOn={activePatch.pedals.ctlStatus === 1}
        expSwOn={activePatch.pedals.expSwStatus === 1}
        onToggleCtl={() => {
          const next = activePatchRef.current.pedals.ctlStatus === 1 ? 0 : 1;
          updateActivePatch(
            (p) => ({ ...p, pedals: { ...p.pedals, ctlStatus: next } }),
            [0x00, 0x11, [next]]
          );
        }}
        onToggleExpSw={() => {
          const next = activePatchRef.current.pedals.expSwStatus === 1 ? 0 : 1;
          updateActivePatch(
            (p) => ({ ...p, pedals: { ...p.pedals, expSwStatus: next } }),
            [0x00, 0x4d, [next]]
          );
        }}
        onOpenAbout={() => setAboutModalOpen(true)}
      />

      {/* WRITE Modal */}
      {writeModalOpen && (
        <WritePatchModal
          patch={activePatch}
          userPatches={userPatches}
          connected={midiState.connected}
          savedRawSyx={savedRawSyxRef.current}
          defaultTargetIndex={hardwareSlot?.userIndex}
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
          onDisconnect={() => {
            setAutoSync(false);
            setHardwareSlot(null);
            gr55Midi.disconnect();
            showToast('MIDI disconnected.');
          }}
          onClose={() => setMidiPortModalOpen(false)}
        />
      )}

      {/* About / Help / Credits Modal */}
      {aboutModalOpen && <AboutModal onClose={() => setAboutModalOpen(false)} />}

      {/* Unsaved Changes Confirmation Modal */}
      {pendingPatch && !writeModalOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setPendingPatch(null)}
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
              Patch <strong className="text-white">{activePatch.bankLabel} — {activePatch.name}</strong> has unsaved edits. What would you like to do before switching to <strong className="text-cyan-300">{pendingPatch.bankLabel}</strong>?
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => setWriteModalOpen(true)}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 cursor-pointer"
              >
                Write / Save First
              </button>
              <button
                onClick={() => {
                  const next = pendingPatch;
                  setPendingPatch(null);
                  executeSelectPatch(next);
                }}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-red-300 bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 cursor-pointer"
              >
                Discard & Switch
              </button>
              <button
                onClick={() => setPendingPatch(null)}
                className="w-full py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-16 right-5 px-4 py-2 rounded-lg bg-[#1c2331] border border-cyan-500/40 text-xs font-medium text-white shadow-xl shadow-black/50 z-50">
          {toast}
        </div>
      )}
    </div>
  );
}
