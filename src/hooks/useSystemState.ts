import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applySystemFrame,
  createDefaultSystemState,
  getSystemOverrideInfo,
  GR55SystemState,
  parseGkSet,
  parseMidiState,
  parseSetupState,
  parseSystemSyx,
  serializeSystemToSyx,
} from '../core/systemModel';
import { downloadBytes } from '../core/g5lParser';
import { gr55Midi } from '../core/webMidi';

/**
 * Dependency-inversion hook encapsulating GR-55 System state & MIDI transport.
 * UI components consume only typed slices and callbacks — never `gr55Midi` directly.
 */
export function useSystemState(midiConnected: boolean) {
  const [systemState, setSystemState] = useState<GR55SystemState>(createDefaultSystemState);
  const stateRef = useRef<GR55SystemState>(systemState);
  const restoreTimersRef = useRef<number[]>([]);

  useEffect(() => {
    stateRef.current = systemState;
  }, [systemState]);

  useEffect(() => {
    return () => {
      for (const id of restoreTimersRef.current) window.clearTimeout(id);
      restoreTimersRef.current = [];
    };
  }, []);

  const handleSystemFrame = useCallback((lsb: number, offset: number, data: Uint8Array) => {
    setSystemState((prev) => {
      const next = applySystemFrame(prev, lsb, offset, data);
      stateRef.current = next;
      return next;
    });
  }, []);

  const writeSystemBytes = useCallback((lsb: number, offset: number, data: number[]) => {
    setSystemState((prev) => {
      const next = applySystemFrame(prev, lsb, offset, data);
      stateRef.current = next;
      return next;
    });
    gr55Midi.sendSystemParameter(lsb, offset, data);
  }, []);

  const syncSystemCore = useCallback(() => {
    if (!midiConnected) return;
    gr55Midi.requestSystemCore();
  }, [midiConnected]);

  const refreshGkSets = useCallback(
    (priorityIndex = 0) => {
      if (!midiConnected) return;
      gr55Midi.requestGkSetsAsync(priorityIndex);
    },
    [midiConnected]
  );

  const ensureGkSetsLoaded = useCallback(
    (priorityIndex = 0) => {
      if (!midiConnected || systemState.gkSetsLoaded) return;
      gr55Midi.requestGkSetsAsync(priorityIndex);
    },
    [midiConnected, systemState.gkSetsLoaded]
  );

  const exportSystemSyx = useCallback(
    async (onNotify?: (msg: string) => void) => {
      let current = stateRef.current;
      if (!current.coreLoaded || !current.gkSetsLoaded) {
        if (!midiConnected) {
          onNotify?.(
            'System/GK Sets have not been read from the GR-55 yet. Connect first (or restore a .syx) to avoid backing up default values.'
          );
          return;
        }
        onNotify?.('Reading System & all 10 GK Sets from GR-55 before backup…');
        if (!current.coreLoaded) gr55Midi.requestSystemCore();
        if (!current.gkSetsLoaded) gr55Midi.requestGkSetsAsync(0);
        const deadline = Date.now() + 2600;
        while (Date.now() < deadline) {
          await new Promise((r) => window.setTimeout(r, 120));
          current = stateRef.current;
          if (current.coreLoaded && current.gkSetsLoaded) break;
        }
        if (!current.coreLoaded || !current.gkSetsLoaded) {
          onNotify?.('System backup aborted: could not read all System/GK Set blocks from GR-55.');
          return;
        }
      }
      const syx = serializeSystemToSyx(current);
      downloadBytes(syx, 'gr55-system-backup.syx');
      onNotify?.('Exported System backup to gr55-system-backup.syx.');
    },
    [midiConnected]
  );

  const importSystemSyxFile = useCallback(
    async (file: File, onNotify?: (msg: string) => void) => {
      try {
        for (const id of restoreTimersRef.current) window.clearTimeout(id);
        restoreTimersRef.current = [];
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { frames, nextState } = parseSystemSyx(bytes);
        stateRef.current = nextState;
        setSystemState(nextState);
        if (midiConnected) {
          frames.forEach((f, idx) => {
            const tid = window.setTimeout(() => {
              restoreTimersRef.current = restoreTimersRef.current.filter((x) => x !== tid);
              gr55Midi.sendSystemParameter(f.lsb, f.offset, Array.from(f.data));
            }, idx * 45);
            restoreTimersRef.current.push(tid);
          });
          onNotify?.(`Restored ${frames.length} System block(s) from ${file.name} to GR-55.`);
        } else {
          onNotify?.(`Loaded ${frames.length} System block(s) from ${file.name} (offline).`);
        }
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Failed to read System .syx file.');
      }
    },
    [midiConnected]
  );

  const setup = useMemo(() => parseSetupState(systemState), [systemState]);
  const midi = useMemo(() => parseMidiState(systemState), [systemState]);
  const gkSets = useMemo(
    () => Array.from({ length: 10 }, (_, i) => parseGkSet(systemState, i)),
    [systemState]
  );
  const overrides = useMemo(() => getSystemOverrideInfo(systemState), [systemState]);

  return {
    systemState,
    setup,
    midi,
    gkSets,
    overrides,
    handleSystemFrame,
    writeSystemBytes,
    syncSystemCore,
    ensureGkSetsLoaded,
    refreshGkSets,
    exportSystemSyx,
    importSystemSyxFile,
  };
}
