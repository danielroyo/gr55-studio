import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Footprints,
  LayoutGrid,
  Sliders,
  SlidersHorizontal,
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
  patchFromRawSyx,
  ROUTE_TO_BYTE,
  writeSyxByte,
} from './core/patchModel';
import { encodeNibblePair } from './core/sysex';
import { downloadBytes, exportPatchToSyx, parsePatchFile } from './core/g5lParser';
import { gr55Midi, MidiConnectionState } from './core/webMidi';
import { useSystemState } from './hooks/useSystemState';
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

export default function App() {
  const [userPatches, setUserPatches] = useState<GR55Patch[]>(INITIAL_USER_PATCHES);
  const [leadPatches] = useState<GR55Patch[]>(INITIAL_LEAD_PATCHES);
  const [rhythmPatches] = useState<GR55Patch[]>(INITIAL_RHYTHM_PATCHES);
  const [otherPatches] = useState<GR55Patch[]>(INITIAL_OTHER_PATCHES);
  const [importedPatches, setImportedPatches] = useState<GR55Patch[]>([]);
  const [activePatch, setActivePatch] = useState<GR55Patch>(INITIAL_USER_PATCHES[0]);
  const [defaultSyx, setDefaultSyx] = useState<Uint8Array>(new Uint8Array(1333));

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
  const [pendingPatch, setPendingPatch] = useState<GR55Patch | null>(null);
  const [copiedPatch, setCopiedPatch] = useState<{ name: string; rawSyx: Uint8Array } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [history, setHistory] = useState<GR55Patch[]>([]);
  const [future, setFuture] = useState<GR55Patch[]>([]);

  const savedRawSyxRef = useRef<Uint8Array | null>(null);
  const activeSlotKeyRef = useRef<string>(INITIAL_USER_PATCHES[0].id);
  const isDirtyRef = useRef<boolean>(false);
  const isImportedActiveRef = useRef<boolean>(false);
  const lastEditRef = useRef<{ key: string; time: number }>({ key: '', time: 0 });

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

  useEffect(() => {
    gr55Midi.setCallbacks({
      onStatusChange: setMidiState,
      onCurrentPatchSlotReceived: (slot) => {
        setSidebarBank(slot.kind);
        if (slot.kind === 'user') {
          setUserPatches((prev) => {
            const target = prev.find((p) => p.userIndex === slot.index);
            if (target && target.id !== activeSlotKeyRef.current) {
              activeSlotKeyRef.current = target.id;
              savedRawSyxRef.current = null;
              setHistory([]);
              setFuture([]);
              setActivePatch({ ...target });
              setIsDirty(false);
            }
            return prev;
          });
        } else {
          const list =
            slot.kind === 'lead'
              ? leadPatches
              : slot.kind === 'rhythm'
                ? rhythmPatches
                : otherPatches;
          const target = list[slot.index];
          if (target && target.id !== activeSlotKeyRef.current) {
            activeSlotKeyRef.current = target.id;
            savedRawSyxRef.current = null;
            setHistory([]);
            setFuture([]);
            setActivePatch({ ...target });
            setIsDirty(false);
          }
        }
      },
      onPatchNameReceived: (userIndex, name) => {
        setUserPatches((prev) =>
          prev.map((p) => (p.userIndex === userIndex ? { ...p, name } : p))
        );
        setActivePatch((curr) =>
          curr.userIndex === userIndex && !isDirtyRef.current ? { ...curr, name } : curr
        );
      },
      onPatchReceived: (rawSyx, silent) => {
        if (isImportedActiveRef.current) {
          setIsDirty(true);
        } else {
          const baseline = savedRawSyxRef.current;
          if (!baseline) {
            savedRawSyxRef.current = new Uint8Array(rawSyx);
            setIsDirty(false);
          } else {
            setIsDirty(!arePatchBytesEqual(rawSyx, baseline));
          }
        }
        setActivePatch((curr) => {
          if (silent && curr.rawSyx && arePatchBytesEqual(rawSyx, curr.rawSyx)) {
            return curr;
          }
          const synced = patchFromRawSyx(
            rawSyx,
            curr.id,
            curr.bankLabel,
            curr.userIndex
          );
          synced.presetIndex = curr.presetIndex;
          synced.category = curr.category;
          if (typeof curr.userIndex === 'number') {
            setUserPatches((prev) =>
              prev.map((p) => (p.userIndex === curr.userIndex ? { ...p, name: synced.name } : p))
            );
          }
          return synced;
        });
        if (!silent) {
          showToast('Synced current patch from GR-55.');
        }
      },
      onParameterReceived: (lsb, offset, data) => {
        setActivePatch((curr) => {
          if (!curr.rawSyx) return curr;
          const nextRaw = new Uint8Array(curr.rawSyx);
          for (let i = 0; i < data.length; i++) {
            writeSyxByte(nextRaw, lsb, offset + i, data[i]);
          }
          const synced = patchFromRawSyx(nextRaw, curr.id, curr.bankLabel, curr.userIndex);
          synced.presetIndex = curr.presetIndex;
          synced.category = curr.category;
          if (savedRawSyxRef.current) {
            setIsDirty(!arePatchBytesEqual(nextRaw, savedRawSyxRef.current));
          }
          return synced;
        });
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
    (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: [number, number, number[]]) => {
      setActivePatch((prev) => {
        const next = updater(prev);
        let updatedRaw = next.rawSyx ?? prev.rawSyx;
        if (midiMsg) {
          const base = updatedRaw ? new Uint8Array(updatedRaw) : new Uint8Array(defaultSyx);
          for (let i = 0; i < midiMsg[2].length; i++) {
            writeSyxByte(base, midiMsg[0], midiMsg[1] + i, midiMsg[2][i]);
          }
          updatedRaw = base;
        }
        const finalPatch = updatedRaw ? { ...next, rawSyx: updatedRaw } : next;

        const now = Date.now();
        const editKey = midiMsg ? `${midiMsg[0]}:${midiMsg[1]}` : 'ui';
        if (editKey !== lastEditRef.current.key || now - lastEditRef.current.time > 450) {
          setHistory((h) => [...h.slice(-29), prev]);
          setFuture([]);
        }
        lastEditRef.current = { key: editKey, time: now };

        const dirty = savedRawSyxRef.current
          ? !arePatchBytesEqual(finalPatch.rawSyx, savedRawSyxRef.current)
          : true;
        setIsDirty(dirty);

        if (finalPatch.name !== prev.name && typeof finalPatch.userIndex === 'number') {
          setUserPatches((list) =>
            list.map((p) => (p.userIndex === finalPatch.userIndex ? { ...p, name: finalPatch.name } : p))
          );
        }
        if (midiMsg && midiState.connected) {
          gr55Midi.sendMultiByteParameter(midiMsg[0], midiMsg[1], midiMsg[2]);
        }
        return finalPatch;
      });
    },
    [midiState.connected, defaultSyx]
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setFuture((f) => [activePatch, ...f.slice(0, 29)]);
      setActivePatch(prev);
      setIsDirty(
        savedRawSyxRef.current ? !arePatchBytesEqual(prev.rawSyx, savedRawSyxRef.current) : h.length > 1
      );
      if (midiState.connected && prev.rawSyx) {
        gr55Midi.sendRawSyx(prev.rawSyx);
      }
      return h.slice(0, -1);
    });
  }, [activePatch, midiState.connected]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-29), activePatch]);
      setActivePatch(next);
      setIsDirty(
        savedRawSyxRef.current ? !arePatchBytesEqual(next.rawSyx, savedRawSyxRef.current) : true
      );
      if (midiState.connected && next.rawSyx) {
        gr55Midi.sendRawSyx(next.rawSyx);
      }
      return f.slice(1);
    });
  }, [activePatch, midiState.connected]);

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
      setHistory((h) => [...h.slice(-29), activePatch]);
      setFuture([]);
      setActivePatch(pasted);
      setIsDirty(true);
      if (midiState.connected) {
        gr55Midi.sendRawSyx(pastedRaw);
      }
      showToast(`Pasted "${copiedPatch.name}" into ${dest.bankLabel} — click WRITE to save.`);
    },
    [copiedPatch, activePatch, midiState.connected, showToast]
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

  const allPatches = [...userPatches, ...INITIAL_PRESET_PATCHES, ...importedPatches];

  const executeSelectPatch = (patch: GR55Patch) => {
    activeSlotKeyRef.current = patch.id;
    setHistory([]);
    setFuture([]);
    setBottomSection('editor');
    if (patch.category === 'USER') setSidebarBank('user');
    else if (patch.category === 'LEAD') setSidebarBank('lead');
    else if (patch.category === 'RHYTHM') setSidebarBank('rhythm');
    else if (patch.category === 'OTHER') setSidebarBank('other');
    else setSidebarBank('imported');

    const isImported = typeof patch.userIndex !== 'number' && typeof patch.presetIndex !== 'number';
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

    savedRawSyxRef.current = patch.rawSyx ? new Uint8Array(patch.rawSyx) : null;
    setIsDirty(isImported);
    setActivePatch(patch);
    if (midiState.connected && isImported) {
      const auditionSyx = exportPatchToSyx(patch, defaultSyx);
      gr55Midi.sendRawSyx(auditionSyx);
      showToast(`Auditioning "${patch.name}" in GR-55 temp buffer — click WRITE to save.`);
    }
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isEditingField =
        targetEl?.tagName === 'INPUT' ||
        targetEl?.tagName === 'TEXTAREA' ||
        targetEl?.tagName === 'SELECT' ||
        targetEl?.isContentEditable;

      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        setWriteModalOpen(true);
        return;
      }

      if (isEditingField || writeModalOpen || pendingPatch) return;

      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'c') {
        const sel = window.getSelection()?.toString();
        if (!sel) {
          e.preventDefault();
          handleCopyPatch(activePatch);
        }
      } else if ((e.ctrlKey || e.metaKey) && key === 'v') {
        if (copiedPatch) {
          e.preventDefault();
          handlePastePatch(activePatch);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleStepPatch(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleStepPatch(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleCopyPatch,
    handlePastePatch,
    copiedPatch,
    activePatch,
    writeModalOpen,
    pendingPatch,
    activeBankList,
    isDirty,
  ]);

  const handleToggleMidi = async () => {
    if (midiState.connected) {
      setAutoSync(false);
      gr55Midi.disconnect();
      showToast('MIDI disconnected.');
    } else {
      const res = await gr55Midi.connect();
      showToast(
        res.connected
          ? `Connected to ${res.outputName} — syncing patch & names…`
          : res.error || 'No GR-55 USB-MIDI port detected.'
      );
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = parsePatchFile(buf, defaultSyx, file.name);
      setImportedPatches((prev) => [...parsed.patches, ...prev]);
      setSidebarBank('imported');
      executeSelectPatch(parsed.patches[0]);
      showToast(
        midiState.connected
          ? `Imported ${parsed.patches.length} patch(es) from ${file.name} — auditioning in GR-55.`
          : `Imported ${parsed.patches.length} patch(es) from ${file.name}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to parse file.');
    }
  };

  const handleExportPatch = (patch: GR55Patch) => {
    const syx = exportPatchToSyx(patch, defaultSyx);
    const safeName = patch.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'patch';
    downloadBytes(syx, `${safeName}.syx`);
    showToast(`Exported ${safeName}.syx`);
  };

  const handleExportActive = () => handleExportPatch(activePatch);

  const handleConfirmWrite = (targetUserIndex: number, newName: string) => {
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
      gr55Midi.writePatchToUserSlot(syx, targetUserIndex);
      showToast(`Wrote "${newName}" to GR-55 ${updatedPatch.bankLabel}!`);
    } else {
      showToast(`Saved "${newName}" locally to ${updatedPatch.bankLabel} (offline).`);
    }

    setUserPatches((prev) =>
      prev.map((p) => (p.userIndex === targetUserIndex ? { ...updatedPatch, id: p.id } : p))
    );
    activeSlotKeyRef.current = targetId;
    savedRawSyxRef.current = new Uint8Array(syx);
    setSidebarBank('user');
    setHistory([]);
    setFuture([]);
    setActivePatch({ ...updatedPatch, rawSyx: syx });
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
    if (midiState.connected) {
      savedRawSyxRef.current = null;
      setHistory([]);
      setFuture([]);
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
      setHistory([]);
      setFuture([]);
      setIsDirty(false);
      showToast('Reverted unsaved changes.');
    } else if (history.length > 0) {
      setActivePatch(history[0]);
      setHistory([]);
      setFuture([]);
      setIsDirty(false);
      showToast('Reverted unsaved changes.');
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
        canUndo={history.length > 0}
        canRedo={future.length > 0}
        onToggleMidi={handleToggleMidi}
        onSyncFromGr55={() => gr55Midi.requestCurrentPatch()}
        onToggleAutoSync={() => setAutoSync((v) => !v)}
        onPrevPatch={() => handleStepPatch(-1)}
        onNextPatch={() => handleStepPatch(1)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenWriteModal={() => setWriteModalOpen(true)}
        onChangePatchLevel={(level) => {
          const [msb, lsb] = encodeNibblePair(level);
          updateActivePatch((p) => ({ ...p, patchLevel: level }), [0x02, 0x30, [msb, lsb]]);
        }}
        onRenamePatch={(name) => updateActivePatch((p) => ({ ...p, name }))}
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
          onCopyPatch={handleCopyPatch}
          onPastePatch={handlePastePatch}
          onExportPatch={handleExportPatch}
          onImportFile={handleImportFile}
          onOpenWriteModal={() => setWriteModalOpen(true)}
          onInitPatch={handleInitPatch}
          onRevertPatch={handleRevertPatch}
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
            />
          ) : bottomSection === 'manager' ? (
            <PatchManagerView
              userPatches={userPatches}
              importedPatches={importedPatches}
              activePatchId={activePatch.id}
              midiState={midiState}
              onSelectPatch={handleSelectPatch}
              onRescanNames={() => gr55Midi.scanUserPatchNames(297)}
              onImportFile={handleImportFile}
              onExportActive={handleExportActive}
            />
          ) : (
            <>
              {/* Patch-level navigation tabs above SignalChain (compact, matches SystemView) */}
              <div className="flex items-center gap-0.5 bg-[#0d1016] border border-[#283040] rounded-lg p-0.5 w-fit shrink-0">
                {(
                  [
                    { id: 'edit', label: 'EDIT', Icon: SlidersHorizontal },
                    { id: 'master', label: 'Master', Icon: Sliders },
                    { id: 'pedals', label: 'Pedal / GK', Icon: Footprints },
                    { id: 'assigns', label: 'Assigns 1–8', Icon: LayoutGrid },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = patchViewTab === id;
                  return (
                    <button
                      key={id}
                      onClick={() => setPatchViewTab(id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                        active
                          ? 'bg-orange-500/20 text-orange-300 border border-orange-500/45'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {label}
                    </button>
                  );
                })}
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
                      if (src === 'normalPu') {
                        updateActivePatch(
                          (p) => ({ ...p, normalPuEnabled: !p.normalPuEnabled }),
                          [0x02, 0x32, [activePatch.normalPuEnabled ? 1 : 0]]
                        );
                      } else if (src === 'modeling') {
                        updateActivePatch(
                          (p) => ({ ...p, modeling: { ...p.modeling, enabled: !p.modeling.enabled } }),
                          [0x10, 0x0a, [activePatch.modeling.enabled ? 1 : 0]]
                        );
                      } else {
                        const lsb = src === 'pcm1' ? 0x20 : 0x21;
                        updateActivePatch(
                          (p) => ({ ...p, [src]: { ...p[src], enabled: !p[src].enabled } }),
                          [lsb, 0x03, [activePatch[src].enabled ? 1 : 0]]
                        );
                      }
                    }}
                    onChangeSourceRoute={handleChangeSourceRoute}
                    onToggleEffect={(fx) => {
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
                        [lsb, off, [activePatch[fx].enabled ? 0 : 1]]
                      );
                    }}
                  />

                  <ParameterEditor
                    patch={activePatch}
                    selectedTab={selectedTab}
                    onSelectTab={setSelectedTab}
                    onUpdatePatch={updateActivePatch}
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
        patchLevel={activePatch.patchLevel}
        ctlOn={activePatch.pedals.ctlStatus === 1}
        expSwOn={activePatch.pedals.expSwStatus === 1}
        onToggleCtl={() => {
          const next = activePatch.pedals.ctlStatus === 1 ? 0 : 1;
          updateActivePatch(
            (p) => ({ ...p, pedals: { ...p.pedals, ctlStatus: next } }),
            [0x00, 0x11, [next]]
          );
        }}
        onToggleExpSw={() => {
          const next = activePatch.pedals.expSwStatus === 1 ? 0 : 1;
          updateActivePatch(
            (p) => ({ ...p, pedals: { ...p.pedals, expSwStatus: next } }),
            [0x00, 0x4d, [next]]
          );
        }}
      />

      {/* WRITE Modal */}
      {writeModalOpen && (
        <WritePatchModal
          patch={activePatch}
          userPatches={userPatches}
          connected={midiState.connected}
          onConfirmWrite={handleConfirmWrite}
          onClose={() => setWriteModalOpen(false)}
        />
      )}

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
