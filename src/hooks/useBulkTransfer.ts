import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadBytes, exportPatchesToG5l, exportPatchToSyx } from '../core/g5lParser';
import { GR55Patch } from '../core/patchModel';
import { gr55Midi } from '../core/webMidi';

export interface BulkTransferState {
  mode: 'idle' | 'backup' | 'restore';
  current: number;
  total: number;
  label: string;
  error: string | null;
}

const formatUserSlot = (idx: number) =>
  `U${String(Math.floor(idx / 3) + 1).padStart(2, '0')}-${(idx % 3) + 1}`;

/**
 * Dependency-inversion hook encapsulating bulk .g5l backup & selective restore via Web MIDI.
 */
export function useBulkTransfer(
  defaultSyx: Uint8Array,
  onNotify?: (msg: string) => void,
  onSlotRestored?: (userIndex: number, patch: GR55Patch, rawSyx: Uint8Array) => void,
  onSlotInspected?: (userIndex: number, rawSyx: Uint8Array) => void,
  onBeforeRestoreSlot?: (userIndex: number, incomingName: string) => Promise<void>
) {
  const [g5lTemplate, setG5lTemplate] = useState<Uint8Array | null>(null);
  const [transfer, setTransfer] = useState<BulkTransferState>({
    mode: 'idle',
    current: 0,
    total: 0,
    label: '',
    error: null,
  });
  const [detailScan, setDetailScan] = useState<{ current: number; total: number } | null>(null);
  const cancelledRef = useRef(false);
  const detailScanCancelRef = useRef(false);

  useEffect(() => {
    const base = import.meta.env?.BASE_URL ?? '/';
    fetch(`${base}default.g5l`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((buf) => {
        const arr = new Uint8Array(buf);
        if (arr.length < 1399) throw new Error(`Unexpected default.g5l size: ${arr.length}`);
        setG5lTemplate(arr);
      })
      .catch(() => {
        /* template missing or invalid */
      });
  }, []);

  const cancelTransfer = useCallback(() => {
    cancelledRef.current = true;
  }, []);

  const startBackup = useCallback(
    async (slotIndices: number[]) => {
      if (!g5lTemplate) {
        onNotify?.('Backup template (/default.g5l) not loaded.');
        return;
      }
      const uniqueSorted = Array.from(
        new Set(slotIndices.filter((n) => n >= 0 && n <= 296))
      ).sort((a, b) => a - b);
      if (uniqueSorted.length === 0) return;

      const total = uniqueSorted.length;
      cancelledRef.current = false;

      const collected: Uint8Array[] = [];
      for (let i = 0; i < total; i++) {
        if (cancelledRef.current) {
          setTransfer({ mode: 'idle', current: 0, total: 0, label: '', error: null });
          onNotify?.('Backup cancelled.');
          return;
        }
        const slot = uniqueSorted[i];
        const label = formatUserSlot(slot);
        setTransfer({ mode: 'backup', current: i + 1, total, label, error: null });
        const buf = await gr55Midi.readUserPatchFull(slot);
        if (!buf) {
          setTransfer({
            mode: 'idle',
            current: 0,
            total: 0,
            label: '',
            error: `Timeout reading ${label}.`,
          });
          onNotify?.(`Backup stopped: timeout reading ${label}.`);
          return;
        }
        collected.push(buf);
      }

      const fileBytes = exportPatchesToG5l(collected, g5lTemplate);
      const fileName =
        total === 297
          ? 'gr55-backup-all-297.g5l'
          : total === 1
            ? `gr55-backup-${formatUserSlot(uniqueSorted[0])}.g5l`
            : `gr55-backup-${total}-patches.g5l`;
      downloadBytes(fileBytes, fileName);
      setTransfer({ mode: 'idle', current: 0, total: 0, label: '', error: null });
      onNotify?.(`Saved ${total} patch${total === 1 ? '' : 'es'} to ${fileName}.`);
    },
    [g5lTemplate, onNotify]
  );

  const startRestore = useCallback(
    async (patches: GR55Patch[], destStartIndex: number) => {
      if (patches.length === 0) return;
      const start = Math.max(0, Math.min(296, destStartIndex));
      const usable = patches.slice(0, 297 - start);
      const total = usable.length;
      cancelledRef.current = false;

      for (let i = 0; i < total; i++) {
        if (cancelledRef.current) {
          setTransfer({ mode: 'idle', current: 0, total: 0, label: '', error: null });
          onNotify?.('Restore cancelled.');
          return;
        }
        const targetIdx = start + i;
        const label = `${formatUserSlot(targetIdx)} (${usable[i].name})`;
        setTransfer({ mode: 'restore', current: i + 1, total, label, error: null });
        const syx = usable[i].rawSyx
          ? new Uint8Array(usable[i].rawSyx!)
          : exportPatchToSyx(usable[i], defaultSyx);
        if (onBeforeRestoreSlot) {
          await onBeforeRestoreSlot(targetIdx, usable[i].name);
        }
        const res = await gr55Midi.writePatchToUserSlotAsync(syx, targetIdx);
        if (!res.ok) {
          setTransfer({
            mode: 'idle',
            current: 0,
            total: 0,
            label: '',
            error: `Restore stopped at ${label}: ${res.error ?? 'Write failed.'}`,
          });
          onNotify?.(`Restore stopped at ${label}: ${res.error ?? 'Write failed.'}`);
          return;
        }
        onSlotRestored?.(targetIdx, usable[i], syx);
      }

      setTransfer({ mode: 'idle', current: 0, total: 0, label: '', error: null });
      onNotify?.(`Restored ${total} patch${total === 1 ? '' : 'es'} starting at ${formatUserSlot(start)}.`);
    },
    [defaultSyx, onNotify, onSlotRestored, onBeforeRestoreSlot]
  );

  const inspectUserSlot = useCallback(async (userIndex: number): Promise<Uint8Array | null> => {
    return gr55Midi.readUserPatchFull(userIndex);
  }, []);

  const scanUserDetails = useCallback(
    async (slotsToRead: number[]) => {
      if (slotsToRead.length === 0) return;
      detailScanCancelRef.current = false;
      const total = slotsToRead.length;
      setDetailScan({ current: 0, total });
      for (let i = 0; i < total; i++) {
        if (detailScanCancelRef.current) break;
        const idx = slotsToRead[i];
        setDetailScan({ current: i + 1, total });
        const syx = await gr55Midi.readUserPatchFull(idx, false);
        if (syx) {
          onSlotInspected?.(idx, syx);
        }
      }
      setDetailScan(null);
    },
    [onSlotInspected]
  );

  const stopDetailScan = useCallback(() => {
    detailScanCancelRef.current = true;
    setDetailScan(null);
  }, []);

  const exportLocalPatchesToG5l = useCallback(
    (patches: GR55Patch[]) => {
      if (!g5lTemplate) {
        onNotify?.('Backup template (/default.g5l) not loaded.');
        return;
      }
      if (patches.length === 0) return;
      const buffers = patches.map((p) =>
        p.rawSyx && p.rawSyx.length >= 1333
          ? new Uint8Array(p.rawSyx)
          : exportPatchToSyx(p, defaultSyx)
      );
      const fileBytes = exportPatchesToG5l(buffers, g5lTemplate);
      const fileName =
        patches.length === 1
          ? `${(patches[0].name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'patch')}.g5l`
          : `gr55-manager-${patches.length}-patches.g5l`;
      downloadBytes(fileBytes, fileName);
      onNotify?.(`Exported ${patches.length} patch${patches.length === 1 ? '' : 'es'} to ${fileName}.`);
    },
    [g5lTemplate, defaultSyx, onNotify]
  );

  return {
    transfer,
    detailScan,
    startBackup,
    startRestore,
    cancelTransfer,
    inspectUserSlot,
    scanUserDetails,
    stopDetailScan,
    exportLocalPatchesToG5l,
  };
}
