import { useCallback, useMemo, useState } from 'react';
import {
  applySystemFrame,
  createDefaultSystemState,
  getSystemOverrideInfo,
  GR55SystemState,
  parseGkSet,
  parseMidiState,
  parseSetupState,
} from '../core/systemModel';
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
  };
}
