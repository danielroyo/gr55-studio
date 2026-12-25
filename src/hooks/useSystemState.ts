import { useCallback, useMemo, useState } from 'react';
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

  const handleSystemFrame = useCallback((lsb: number, offset: number, data: Uint8Array) => {
    setSystemState((prev) => applySystemFrame(prev, lsb, offset, data));
  }, []);

  const writeSystemBytes = useCallback((lsb: number, offset: number, data: number[]) => {
    setSystemState((prev) => applySystemFrame(prev, lsb, offset, data));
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
    (onNotify?: (msg: string) => void) => {
      const syx = serializeSystemToSyx(systemState);
      downloadBytes(syx, 'gr55-system-backup.syx');
      onNotify?.('Exported System backup to gr55-system-backup.syx.');
    },
    [systemState]
  );

  const importSystemSyxFile = useCallback(
    async (file: File, onNotify?: (msg: string) => void) => {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { frames, nextState } = parseSystemSyx(bytes);
        setSystemState(nextState);
        if (midiConnected) {
          frames.forEach((f, idx) => {
            window.setTimeout(() => {
              gr55Midi.sendSystemParameter(f.lsb, f.offset, Array.from(f.data));
            }, idx * 45);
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
