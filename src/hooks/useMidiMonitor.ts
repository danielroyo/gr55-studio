import { useCallback, useEffect, useState } from 'react';
import { gr55Midi, MidiLogEntry } from '../core/webMidi';

/**
 * Dependency-inversion hook isolating MIDI log subscriptions & history
 * from UI components (`BottomBar`, `MidiMonitorDrawer`).
 */
export function useMidiMonitor() {
  const [liveLog, setLiveLog] = useState<string | null>(() => gr55Midi.getState().lastLog);
  const [entries, setEntries] = useState<MidiLogEntry[]>(() => gr55Midi.getLogHistory());

  useEffect(() => {
    const unsubLog = gr55Midi.subscribeLog((log) => setLiveLog(log));
    const unsubEntries = gr55Midi.subscribeLogEntries((next) => setEntries(next));
    return () => {
      unsubLog();
      unsubEntries();
    };
  }, []);

  const clearLogs = useCallback(() => {
    gr55Midi.clearLogHistory();
  }, []);

  return {
    liveLog,
    entries,
    clearLogs,
  };
}
