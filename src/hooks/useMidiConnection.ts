import { useCallback, useState } from 'react';
import { gr55Midi, MidiConnectionState } from '../core/webMidi';

/**
 * Dependency-inversion hook encapsulating Web MIDI port discovery,
 * connection modal state, and Auto Sync toggle.
 */
export function useMidiConnection(params: {
  autoSyncDefault: boolean;
  onNotify: (msg: string) => void;
  onDisconnectCleanup: () => void;
}) {
  const { autoSyncDefault, onNotify, onDisconnectCleanup } = params;
  const [midiState, setMidiState] = useState<MidiConnectionState>(() => gr55Midi.getState());
  const [autoSync, setAutoSync] = useState(false);
  const [midiPortModalOpen, setMidiPortModalOpen] = useState(false);

  const handleConnectMidiPort = useCallback(
    async (inputId?: string, outputId?: string) => {
      const res = await gr55Midi.connect(inputId, outputId);
      if (res.connected && autoSyncDefault) {
        setAutoSync(true);
      }
      onNotify(
        res.connected
          ? `Connected to ${res.outputName} — syncing patch & names…`
          : res.error || 'No GR-55 USB-MIDI port detected.'
      );
    },
    [autoSyncDefault, onNotify]
  );

  const handleOpenMidiPorts = useCallback(async () => {
    await gr55Midi.listAvailablePorts();
    setMidiPortModalOpen(true);
  }, []);

  const handleDisconnectMidi = useCallback(() => {
    setAutoSync(false);
    onDisconnectCleanup();
    gr55Midi.disconnect();
    onNotify('MIDI disconnected.');
  }, [onDisconnectCleanup, onNotify]);

  const handleToggleMidi = useCallback(async () => {
    if (midiState.connected) {
      handleDisconnectMidi();
    } else {
      const ports = await gr55Midi.listAvailablePorts();
      if (ports.error) {
        onNotify(ports.error);
        return;
      }
      const gr55In = ports.inputs.find((p) => /GR-?55/i.test(p.name));
      const gr55Out = ports.outputs.find((p) => /GR-?55/i.test(p.name));
      if (!gr55Out || ports.outputs.length > 1) {
        setMidiPortModalOpen(true);
      } else {
        await handleConnectMidiPort(gr55In?.id, gr55Out.id);
      }
    }
  }, [midiState.connected, handleDisconnectMidi, handleConnectMidiPort, onNotify]);

  return {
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
  };
}
