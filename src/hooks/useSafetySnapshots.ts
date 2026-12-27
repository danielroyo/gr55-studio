import { useCallback, useEffect, useState } from 'react';
import { decodePatchName, GR55Patch } from '../core/patchModel';
import { gr55Midi } from '../core/webMidi';
import {
  clearSafetySnapshotsIdb,
  loadSafetySnapshotsIdb,
  MAX_SAFETY_SNAPSHOTS,
  prependSafetySnapshot,
  SafetySnapshotEntry,
  saveSafetySnapshotsIdb,
} from '../storage/patchStorage';

const formatUserSlot = (idx: number) =>
  `U${String(Math.floor(idx / 3) + 1).padStart(2, '0')}-${(idx % 3) + 1}`;

/**
 * Automatic rolling local safety snapshots (last 30 overwritten GR-55 User slots)
 * captured before permanent WRITE or Restore operations.
 */
export function useSafetySnapshots() {
  const [snapshots, setSnapshots] = useState<SafetySnapshotEntry[]>([]);

  useEffect(() => {
    let active = true;
    void loadSafetySnapshotsIdb().then((list) => {
      if (active) setSnapshots(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const captureSlotSnapshot = useCallback(
    async (params: {
      userIndex: number;
      cachedPatch?: GR55Patch;
      overwrittenBy: string;
      reason: 'write' | 'restore';
      connected: boolean;
    }): Promise<void> => {
      let rawSyx: Uint8Array | null = null;
      if (params.connected) {
        const live = await gr55Midi.readUserPatchFull(params.userIndex, false);
        if (live && live.length >= 1333) {
          rawSyx = live;
        }
      }
      if (!rawSyx && params.cachedPatch?.rawSyx && params.cachedPatch.rawSyx.length >= 1333) {
        rawSyx = params.cachedPatch.rawSyx;
      }
      if (!rawSyx) return;

      const previousName = decodePatchName(rawSyx);
      const bankLabel = formatUserSlot(params.userIndex);
      setSnapshots((prev) => {
        const next = prependSafetySnapshot(prev, {
          userIndex: params.userIndex,
          bankLabel,
          previousName,
          overwrittenBy: params.overwrittenBy,
          reason: params.reason,
          rawSyx,
        });
        void saveSafetySnapshotsIdb(next);
        return next;
      });
    },
    []
  );

  const clearSnapshots = useCallback(() => {
    setSnapshots([]);
    void clearSafetySnapshotsIdb();
  }, []);

  const replaceAllSnapshots = useCallback((nextList: SafetySnapshotEntry[]) => {
    const normalized = nextList.slice(0, MAX_SAFETY_SNAPSHOTS).map((item) => ({
      ...item,
      rawSyx: new Uint8Array(item.rawSyx),
    }));
    setSnapshots(normalized);
    void saveSafetySnapshotsIdb(normalized);
  }, []);

  const mergeSnapshots = useCallback((incoming: SafetySnapshotEntry[]) => {
    setSnapshots((prev) => {
      const seen = new Set(prev.map((s) => `${s.id}|${s.timestamp}|${s.userIndex}|${s.previousName}`));
      const toAdd = incoming
        .filter((s) => {
          const key = `${s.id}|${s.timestamp}|${s.userIndex}|${s.previousName}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((s) => ({ ...s, rawSyx: new Uint8Array(s.rawSyx) }));
      const next = [...prev, ...toAdd]
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, MAX_SAFETY_SNAPSHOTS);
      void saveSafetySnapshotsIdb(next);
      return next;
    });
  }, []);

  return {
    snapshots,
    captureSlotSnapshot,
    clearSnapshots,
    replaceAllSnapshots,
    mergeSnapshots,
  };
}
