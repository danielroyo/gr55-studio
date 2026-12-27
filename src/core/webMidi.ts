import {
  buildCurrentPatchRequest,
  buildPatchChangeMessage,
  buildPatchNameRequest,
  buildPresetChangeMessage,
  buildSystem2Dt1Message,
  buildSystemBlockRq1,
  buildTempDt1Message,
  buildTempPatchRequest,
  buildUserPatchFullRequest,
  CurrentPatchSlotReply,
  fixPatchChecksums,
  formatHex,
  GR55_FLASH_COMMIT_CMD,
  GR55_IDENTITY_REQUEST,
  parseCurrentPatchReply,
  parseIncomingDt1,
  parseIncomingNameReply,
  retargetSyxToTempBuffer,
  retargetSyxToUserSlot,
} from './sysex';
import { SYSTEM_BLOCK_SIZES } from './systemModel';
import { SYX_BLOCK_BASES, syxByteIndex, writeSyxByte } from './patchModel';

export interface MidiWriteResult {
  ok: boolean;
  error?: string;
}

const TOTAL_PATCH_DATA_BYTES = SYX_BLOCK_BASES.reduce((sum, blk) => sum + blk.length, 0);

function markCoverage(coverage: Uint8Array, lsb: number, offset: number, length: number): number {
  let added = 0;
  for (let i = 0; i < length; i++) {
    const idx = syxByteIndex(lsb, offset + i);
    if (idx !== null && idx < coverage.length && coverage[idx] === 0) {
      coverage[idx] = 1;
      added++;
    }
  }
  return added;
}

function isCoverageComplete(receivedDataBytes: number): boolean {
  return receivedDataBytes >= TOTAL_PATCH_DATA_BYTES;
}

export interface MidiPortInfo {
  id: string;
  name: string;
}

export interface MidiConnectionState {
  supported: boolean;
  connected: boolean;
  inputId: string | null;
  outputId: string | null;
  inputName: string | null;
  outputName: string | null;
  availableInputs: MidiPortInfo[];
  availableOutputs: MidiPortInfo[];
  syncing: boolean;
  writing: boolean;
  scanningNames: boolean;
  scanProgress: number; // 0..100
  error: string | null;
  lastLog: string | null;
}

export interface MidiCallbacks {
  onStatusChange?: (state: MidiConnectionState) => void;
  onPatchReceived?: (rawSyx: Uint8Array, silent: boolean) => void;
  onCurrentPatchSlotReceived?: (slot: CurrentPatchSlotReply) => void;
  onPatchNameReceived?: (userIndex: number, name: string) => void;
  onParameterReceived?: (lsb: number, offset: number, data: Uint8Array) => void;
  onSystemFrameReceived?: (lsb: number, offset: number, data: Uint8Array) => void;
  onExternalPatchChange?: (programNumber: number) => void;
}

export interface MidiLogEntry {
  id: number;
  timestamp: string;
  dir: 'TX' | 'RX' | 'INFO';
  summary: string;
  hex: string;
  byteCount: number;
}

export interface MidiTransport {
  setCallbacks(cb: MidiCallbacks): void;
  subscribe(cb: MidiCallbacks): () => void;
  subscribeLog(listener: (log: string | null) => void): () => void;
  getLogHistory(): MidiLogEntry[];
  subscribeLogEntries(listener: (entries: MidiLogEntry[]) => void): () => void;
  clearLogHistory(): void;
  setTemplateSyx(buf: Uint8Array): void;
  isSupported(): boolean;
  getState(): MidiConnectionState;
  listAvailablePorts(): Promise<{ inputs: MidiPortInfo[]; outputs: MidiPortInfo[]; error?: string }>;
  connect(preferredInputId?: string, preferredOutputId?: string): Promise<MidiConnectionState>;
  disconnect(): void;
  stopGkSetScan(): void;
  requestSystemBlock(lsb: number): void;
  requestSystemCore(): void;
  requestGkSetsAsync(priorityIndex?: number): void;
  stopNameScan(): void;
  scanUserPatchNames(totalCount?: number): void;
  requestCurrentPatchSlot(): void;
  requestCurrentPatch(silent?: boolean): void;
  selectUserPatch(userPatchIndex: number, silentSync?: boolean): void;
  selectPresetPatch(presetGlobalIndex: number): void;
  auditionPatchOnUserSlot(userIndex: number, syxBuffer: Uint8Array): void;
  readUserPatchFull(userIndex: number, retry?: boolean): Promise<Uint8Array | null>;
  writePatchToUserSlotAsync(
    syxBuffer: Uint8Array,
    userIndex: number,
    options?: { reselect?: boolean }
  ): Promise<MidiWriteResult>;
  writePatchToUserSlot(syxBuffer: Uint8Array, userIndex: number): void;
  sendRawSyxPacedAsync(syxBuffer: Uint8Array, intervalMs?: number): Promise<MidiWriteResult>;
  sendRawSyxPaced(syxBuffer: Uint8Array, intervalMs?: number, onComplete?: () => void): void;
  cancelPendingPacedSends(): void;
  sendParameter(lsb: number, offset: number, value: number): void;
  sendMultiByteParameter(lsb: number, offset: number, data: number[]): void;
  sendSystemParameter(lsb: number, offset: number, data: number[]): void;
  sendRawSyx(syxBuffer: Uint8Array): void;
}

interface BulkReadRequest {
  userIndex: number;
  retry: boolean;
  resolve: (buf: Uint8Array | null) => void;
}

interface CoalesceEntry {
  lsb: number;
  offset: number;
  pending: number[] | null;
  timer: ReturnType<typeof setTimeout>;
}

const TX_COALESCE_WINDOW_MS = 16;
const MAX_LOG_ENTRIES = 200;

function formatLogTimestamp(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export class GR55WebMidi implements MidiTransport {
  private access: MIDIAccess | null = null;
  private input: MIDIInput | null = null;
  private output: MIDIOutput | null = null;
  private primaryCallbacks: MidiCallbacks = {};
  private subscribers = new Set<MidiCallbacks>();
  private logListeners = new Set<(log: string | null) => void>();
  private logEntryListeners = new Set<(entries: MidiLogEntry[]) => void>();
  private logHistory: MidiLogEntry[] = [];
  private nextLogId = 1;
  private templateSyx: Uint8Array = new Uint8Array(1333);

  private syncing = false;
  private writing = false;
  private syncSilent = false;
  private syncBuffer: Uint8Array | null = null;
  private syncCoverage: Uint8Array | null = null;
  private syncReceivedBytes = 0;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private pcSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private scanTimer: ReturnType<typeof setInterval> | null = null;
  private gkScanTimer: ReturnType<typeof setInterval> | null = null;
  private extPcTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  private txCoalesce = new Map<string, CoalesceEntry>();
  private activePacedCancel: ((reason: string) => void) | null = null;
  private activeWriteCancel: ((reason: string) => void) | null = null;
  private suppressExternalPcUntil = 0;

  private bulkReadQueue: BulkReadRequest[] = [];
  private bulkReadState: {
    userIndex: number;
    addr0: number;
    addr1: number;
    buffer: Uint8Array;
    coverage: Uint8Array;
    receivedBytes: number;
    receivedFrames: number;
    settleTimer: ReturnType<typeof setTimeout> | null;
    timeoutTimer: ReturnType<typeof setTimeout> | null;
    resolve: (buf: Uint8Array | null) => void;
  } | null = null;

  private scanningNames = false;
  private scanProgress = 0;
  private lastLog: string | null = null;

  public setCallbacks(cb: MidiCallbacks): void {
    this.primaryCallbacks = cb;
  }

  public subscribe(cb: MidiCallbacks): () => void {
    this.subscribers.add(cb);
    return () => {
      this.subscribers.delete(cb);
    };
  }

  public subscribeLog(listener: (log: string | null) => void): () => void {
    this.logListeners.add(listener);
    listener(this.lastLog);
    return () => {
      this.logListeners.delete(listener);
    };
  }

  public getLogHistory(): MidiLogEntry[] {
    return this.logHistory.slice();
  }

  public subscribeLogEntries(listener: (entries: MidiLogEntry[]) => void): () => void {
    this.logEntryListeners.add(listener);
    listener(this.logHistory.slice());
    return () => {
      this.logEntryListeners.delete(listener);
    };
  }

  public clearLogHistory(): void {
    this.logHistory = [];
    this.notifyLogEntries();
  }

  private notifyLogEntries(): void {
    if (this.logEntryListeners.size === 0) return;
    const snapshot = this.logHistory.slice();
    for (const listener of this.logEntryListeners) {
      listener(snapshot);
    }
  }

  private pushLogEntry(dir: 'TX' | 'RX' | 'INFO', summary: string, hex: string, byteCount: number): void {
    this.logHistory.push({
      id: this.nextLogId++,
      timestamp: formatLogTimestamp(),
      dir,
      summary,
      hex,
      byteCount,
    });
    if (this.logHistory.length > MAX_LOG_ENTRIES) {
      this.logHistory.splice(0, this.logHistory.length - MAX_LOG_ENTRIES);
    }
    this.notifyLogEntries();
  }

  private scheduleTimer(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const id = globalThis.setTimeout(() => {
      this.pendingTimers.delete(id);
      fn();
    }, ms);
    this.pendingTimers.add(id);
    return id;
  }

  private clearAllPendingTimers(): void {
    for (const id of this.pendingTimers) {
      globalThis.clearTimeout(id);
    }
    this.pendingTimers.clear();
  }

  private clearCoalesceTimers(): void {
    for (const entry of this.txCoalesce.values()) {
      globalThis.clearTimeout(entry.timer);
    }
    this.txCoalesce.clear();
  }

  private notifySubscribers<K extends keyof MidiCallbacks>(
    key: K,
    ...args: Parameters<NonNullable<MidiCallbacks[K]>>
  ): void {
    const primary = this.primaryCallbacks[key] as ((...a: unknown[]) => void) | undefined;
    if (primary) primary(...args);
    for (const sub of this.subscribers) {
      const fn = sub[key] as ((...a: unknown[]) => void) | undefined;
      if (fn) fn(...args);
    }
  }

  public setTemplateSyx(buf: Uint8Array): void {
    if (buf.length >= 1333) {
      this.templateSyx = new Uint8Array(buf);
    }
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  private getAvailablePorts(): { inputs: MidiPortInfo[]; outputs: MidiPortInfo[] } {
    if (!this.access) return { inputs: [], outputs: [] };
    const inputs = Array.from(this.access.inputs.values()).map((p) => ({
      id: p.id,
      name: p.name || 'MIDI Input',
    }));
    const outputs = Array.from(this.access.outputs.values()).map((p) => ({
      id: p.id,
      name: p.name || 'MIDI Output',
    }));
    return { inputs, outputs };
  }

  public getState(): MidiConnectionState {
    const { inputs, outputs } = this.getAvailablePorts();
    return {
      supported: this.isSupported(),
      connected: Boolean(this.output),
      inputId: this.input?.id ?? null,
      outputId: this.output?.id ?? null,
      inputName: this.input?.name ?? null,
      outputName: this.output?.name ?? null,
      availableInputs: inputs,
      availableOutputs: outputs,
      syncing: this.syncing,
      writing: this.writing,
      scanningNames: this.scanningNames,
      scanProgress: this.scanProgress,
      error: null,
      lastLog: this.lastLog,
    };
  }

  private handleStateChange = (): void => {
    if (this.output) {
      const stillPresent = this.access
        ? Array.from(this.access.outputs.values()).some((p) => p.id === this.output?.id)
        : false;
      const isDisconnected = this.output.state === 'disconnected' || !stillPresent;
      if (isDisconnected) {
        this.cleanupConnection(false);
        return;
      }
    }
    this.emit();
  };

  public async listAvailablePorts(): Promise<{
    inputs: MidiPortInfo[];
    outputs: MidiPortInfo[];
    error?: string;
  }> {
    if (!this.isSupported()) {
      return {
        inputs: [],
        outputs: [],
        error: 'Web MIDI API not available (use Chrome or Edge).',
      };
    }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: true });
      this.access.onstatechange = this.handleStateChange;
      this.emit();
      return this.getAvailablePorts();
    } catch (err) {
      return {
        inputs: [],
        outputs: [],
        error: err instanceof Error ? err.message : 'MIDI permission denied.',
      };
    }
  }

  private log(dir: 'TX' | 'RX', bytes: Uint8Array): void {
    const shortHex = `${formatHex(bytes, 14)}${bytes.length > 14 ? ' …' : ''}`;
    this.lastLog = `${dir}: ${shortHex}`;
    this.pushLogEntry(dir, this.lastLog, formatHex(bytes, 32) + (bytes.length > 32 ? ' …' : ''), bytes.length);
    for (const listener of this.logListeners) {
      listener(this.lastLog);
    }
  }

  private recordInfoLog(summary: string): void {
    this.lastLog = summary;
    this.pushLogEntry('INFO', summary, '', 0);
    for (const listener of this.logListeners) {
      listener(this.lastLog);
    }
  }

  public async connect(
    preferredInputId?: string,
    preferredOutputId?: string
  ): Promise<MidiConnectionState> {
    if (!this.isSupported()) {
      const s: MidiConnectionState = {
        ...this.getState(),
        supported: false,
        connected: false,
        error: 'Web MIDI API not available (use Chrome or Edge).',
      };
      this.notifySubscribers('onStatusChange', s);
      return s;
    }

    try {
      this.cleanupConnection(false);
      this.access = await navigator.requestMIDIAccess({ sysex: true });
      const inputs = Array.from(this.access.inputs.values());
      const outputs = Array.from(this.access.outputs.values());

      this.input =
        (preferredInputId ? inputs.find((p) => p.id === preferredInputId) : undefined) ??
        inputs.find((p) => /GR-?55/i.test(p.name || '')) ??
        null;
      this.output =
        (preferredOutputId ? outputs.find((p) => p.id === preferredOutputId) : undefined) ??
        outputs.find((p) => /GR-?55/i.test(p.name || '')) ??
        null;

      if (!this.output && !preferredOutputId && outputs.length > 0) {
        this.access.onstatechange = this.handleStateChange;
        const s: MidiConnectionState = {
          ...this.getState(),
          connected: false,
          error: 'GR-55 port not auto-detected. Select your MIDI port manually.',
        };
        this.notifySubscribers('onStatusChange', s);
        return s;
      }

      if (this.input) {
        this.input.onmidimessage = this.handleIncomingMidi;
      }

      this.access.onstatechange = this.handleStateChange;

      if (this.output) {
        this.output.send(GR55_IDENTITY_REQUEST);
        this.log('TX', GR55_IDENTITY_REQUEST);
        // Query active slot, temp patch, lightweight System core, then scan 297 names
        this.scheduleTimer(() => this.requestCurrentPatchSlot(), 150);
        this.scheduleTimer(() => this.requestCurrentPatch(false), 320);
        this.scheduleTimer(() => this.requestSystemCore(), 700);
        this.scheduleTimer(() => this.scanUserPatchNames(297), 1100);
      }

      const s: MidiConnectionState = {
        ...this.getState(),
        error: this.output ? null : 'No MIDI output device found. Connect GR-55 via USB.',
      };
      this.notifySubscribers('onStatusChange', s);
      return s;
    } catch (err) {
      const s: MidiConnectionState = {
        ...this.getState(),
        connected: false,
        error: err instanceof Error ? err.message : 'MIDI permission denied.',
      };
      this.notifySubscribers('onStatusChange', s);
      return s;
    }
  }

  public cancelPendingPacedSends(): void {
    if (this.activePacedCancel) {
      const cancel = this.activePacedCancel;
      this.activePacedCancel = null;
      cancel('Paced MIDI transfer cancelled.');
    }
  }

  private cleanupConnection(clearAccessHandler: boolean): void {
    this.stopNameScan();
    this.stopGkSetScan();
    this.cancelPendingPacedSends();
    if (this.activeWriteCancel) {
      const cancelWrite = this.activeWriteCancel;
      this.activeWriteCancel = null;
      cancelWrite('MIDI disconnected during write.');
    }
    this.clearAllPendingTimers();
    this.clearCoalesceTimers();

    if (this.syncTimer !== null) {
      globalThis.clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.pcSyncTimer !== null) {
      globalThis.clearTimeout(this.pcSyncTimer);
      this.pcSyncTimer = null;
    }
    if (this.extPcTimer !== null) {
      globalThis.clearTimeout(this.extPcTimer);
      this.extPcTimer = null;
    }
    if (this.bulkReadState) {
      const active = this.bulkReadState;
      this.bulkReadState = null;
      if (active.settleTimer !== null) globalThis.clearTimeout(active.settleTimer);
      if (active.timeoutTimer !== null) globalThis.clearTimeout(active.timeoutTimer);
      active.resolve(null);
    }
    while (this.bulkReadQueue.length > 0) {
      const next = this.bulkReadQueue.shift();
      next?.resolve(null);
    }
    if (this.input) {
      this.input.onmidimessage = null;
    }
    if (clearAccessHandler && this.access) {
      this.access.onstatechange = null;
    }
    this.input = null;
    this.output = null;
    this.syncing = false;
    this.writing = false;
    this.suppressExternalPcUntil = 0;
    this.syncBuffer = null;
    this.syncCoverage = null;
    this.syncReceivedBytes = 0;
    this.emit();
  }

  public disconnect(): void {
    this.cleanupConnection(true);
  }

  public stopGkSetScan(): void {
    if (this.gkScanTimer !== null) {
      globalThis.clearInterval(this.gkScanTimer);
      this.gkScanTimer = null;
    }
  }

  public requestSystemBlock(lsb: number): void {
    if (!this.output) return;
    const size = SYSTEM_BLOCK_SIZES[lsb];
    if (!size) return;
    try {
      const req = buildSystemBlockRq1(lsb, 0x00, size);
      this.output.send(req);
    } catch {
      // ignore send errors on disconnected port
    }
  }

  public requestSystemCore(): void {
    if (!this.output) return;
    const blocks = [0x00, 0x02, 0x03];
    blocks.forEach((lsb, i) => {
      this.scheduleTimer(() => this.requestSystemBlock(lsb), i * 40);
    });
  }

  public requestGkSetsAsync(priorityIndex = 0): void {
    if (!this.output) return;
    this.stopGkSetScan();
    const safePriority = Math.max(0, Math.min(9, priorityIndex));
    const order = [safePriority, ...Array.from({ length: 10 }, (_, i) => i).filter((i) => i !== safePriority)];
    // Fetch priority slot immediately for instant UI response
    this.requestSystemBlock(0x04 + order[0]);
    let pos = 1;
    this.gkScanTimer = globalThis.setInterval(() => {
      if (!this.output || pos >= order.length) {
        this.stopGkSetScan();
        return;
      }
      this.requestSystemBlock(0x04 + order[pos]);
      pos++;
    }, 45);
  }

  public stopNameScan(): void {
    if (this.scanTimer !== null) {
      globalThis.clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
    this.scanningNames = false;
    this.scanProgress = 0;
  }

  public scanUserPatchNames(totalCount = 297): void {
    if (!this.output) return;
    this.stopNameScan();
    this.scanningNames = true;
    this.scanProgress = 0;
    this.emit();

    let idx = 0;
    this.scanTimer = globalThis.setInterval(() => {
      if (!this.output || idx >= totalCount) {
        this.stopNameScan();
        this.lastLog = `RX: Loaded ${totalCount} User patch names`;
        this.emit();
        return;
      }
      try {
        this.output.send(buildPatchNameRequest(idx));
      } catch {
        this.stopNameScan();
        this.emit();
        return;
      }
      idx++;
      this.scanProgress = Math.round((idx / totalCount) * 100);
      if (idx % 12 === 0 || idx === totalCount) {
        this.emit();
      }
    }, 24);
  }

  private handleIncomingMidi = (event: MIDIMessageEvent): void => {
    const data = event.data;
    if (!data || data.length === 0) return;
    if (data[0] === 0xfe || data[0] === 0xf8) return;

    // Instant callback when user changes patch physically on the GR-55 pedals (Program Change 0xC0..0xCF)
    if ((data[0] & 0xf0) === 0xc0 && data.length >= 2) {
      const pc = data[1];
      this.log('RX', data);
      // Ignore Program Change echoes emitted by the GR-55 during PC-initiated writes or slot switches
      if (this.writing || Date.now() < this.suppressExternalPcUntil) {
        return;
      }
      if (this.extPcTimer !== null) globalThis.clearTimeout(this.extPcTimer);
      this.extPcTimer = globalThis.setTimeout(() => {
        this.extPcTimer = null;
        this.notifySubscribers('onExternalPatchChange', pc);
        this.requestCurrentPatchSlot();
        this.scheduleTimer(() => this.requestCurrentPatch(false), 120);
      }, 220);
      return;
    }

    const dt1 = parseIncomingDt1(data);
    if (!dt1) return;

    // 0. Check for Current Patch slot reply (01 00 00 00)
    const slotReply = parseCurrentPatchReply(dt1);
    if (slotReply) {
      this.notifySubscribers('onCurrentPatchSlotReceived', slotReply);
      return;
    }

    // 1. Check for active bulk User patch read reply
    if (this.bulkReadState && dt1.addr0 === this.bulkReadState.addr0 && dt1.addr1 === this.bulkReadState.addr1) {
      const br = this.bulkReadState;
      for (let i = 0; i < dt1.data.length; i++) {
        writeSyxByte(br.buffer, dt1.lsb, dt1.offset + i, dt1.data[i]);
      }
      br.receivedBytes += markCoverage(br.coverage, dt1.lsb, dt1.offset, dt1.data.length);
      br.receivedFrames++;
      if (br.settleTimer !== null) globalThis.clearTimeout(br.settleTimer);
      if (isCoverageComplete(br.receivedBytes)) {
        if (br.timeoutTimer !== null) globalThis.clearTimeout(br.timeoutTimer);
        this.bulkReadState = null;
        const label = `U${String(Math.floor(br.userIndex / 3) + 1).padStart(2, '0')}-${(br.userIndex % 3) + 1}`;
        this.recordInfoLog(`RX: Read User slot ${label} (${br.receivedBytes}B)`);
        br.resolve(fixPatchChecksums(br.buffer));
        this.pumpBulkReadQueue();
        return;
      }
      br.settleTimer = globalThis.setTimeout(() => {
        if (this.bulkReadState !== br) return;
        if (br.timeoutTimer !== null) globalThis.clearTimeout(br.timeoutTimer);
        this.bulkReadState = null;
        this.recordInfoLog(
          `RX: Incomplete patch read for slot ${br.userIndex} (${br.receivedBytes}/${TOTAL_PATCH_DATA_BYTES}B)`
        );
        br.resolve(null);
        this.pumpBulkReadQueue();
      }, 280);
      return;
    }

    // 2. Check for User patch name reply (addr0 0x20..0x22, lsb 0x00, offset 0x01)
    const nameReply = parseIncomingNameReply(dt1);
    if (nameReply) {
      this.notifySubscribers('onPatchNameReceived', nameReply.userIndex, nameReply.name);
      return;
    }

    // 3. Check for System global parameter reply (addr0 0x02, addr1 0x00)
    if (dt1.addr0 === 0x02 && dt1.addr1 === 0x00) {
      this.notifySubscribers('onSystemFrameReceived', dt1.lsb, dt1.offset, dt1.data);
      return;
    }

    // 4. Temporary patch buffer replies
    if (!dt1.isTemp) return;

    if (this.syncing && this.syncBuffer && this.syncCoverage) {
      for (let i = 0; i < dt1.data.length; i++) {
        writeSyxByte(this.syncBuffer, dt1.lsb, dt1.offset + i, dt1.data[i]);
      }
      this.syncReceivedBytes += markCoverage(this.syncCoverage, dt1.lsb, dt1.offset, dt1.data.length);
      if (this.syncTimer !== null) {
        globalThis.clearTimeout(this.syncTimer);
      }
      if (isCoverageComplete(this.syncReceivedBytes)) {
        const completed = fixPatchChecksums(this.syncBuffer);
        const wasSilent = this.syncSilent;
        this.syncing = false;
        this.syncBuffer = null;
        this.syncCoverage = null;
        if (!wasSilent) {
          this.recordInfoLog(`RX: Patch sync complete (${this.syncReceivedBytes}B)`);
        }
        this.syncReceivedBytes = 0;
        this.syncTimer = null;
        this.emit();
        this.notifySubscribers('onPatchReceived', completed, wasSilent);
        this.pumpBulkReadQueue();
        return;
      }
      this.syncTimer = globalThis.setTimeout(() => {
        const wasSilent = this.syncSilent;
        const got = this.syncReceivedBytes;
        this.syncing = false;
        this.syncBuffer = null;
        this.syncCoverage = null;
        this.syncReceivedBytes = 0;
        this.syncTimer = null;
        if (!wasSilent) {
          this.recordInfoLog(`RX: Incomplete patch sync (${got}/${TOTAL_PATCH_DATA_BYTES}B)`);
        }
        this.emit();
        this.pumpBulkReadQueue();
      }, 320);
    } else {
      this.log('RX', data);
      this.notifySubscribers('onParameterReceived', dt1.lsb, dt1.offset, dt1.data);
    }
  };

  public requestCurrentPatchSlot(): void {
    if (!this.output) return;
    try {
      this.output.send(buildCurrentPatchRequest());
    } catch {
      // ignore
    }
  }

  public requestCurrentPatch(silent = false): void {
    if (!this.output || this.writing) return;
    this.syncing = true;
    this.syncSilent = silent;
    this.syncBuffer = new Uint8Array(this.templateSyx);
    this.syncCoverage = new Uint8Array(1333);
    this.syncReceivedBytes = 0;
    const req = buildTempPatchRequest();
    try {
      this.output.send(req);
      if (!silent) this.log('TX', req);
    } catch {
      this.syncing = false;
      this.syncBuffer = null;
      this.syncCoverage = null;
      this.syncReceivedBytes = 0;
      this.emit();
      return;
    }

    if (this.syncTimer !== null) {
      globalThis.clearTimeout(this.syncTimer);
    }
    this.syncTimer = globalThis.setTimeout(() => {
      if (this.syncing) {
        this.syncing = false;
        this.syncBuffer = null;
        this.syncCoverage = null;
        this.syncReceivedBytes = 0;
        this.syncTimer = null;
        if (!silent) this.lastLog = 'RX: Sync timeout (check GR-55 USB-MIDI)';
        this.emit();
        this.pumpBulkReadQueue();
      }
    }, 1800);
  }

  private schedulePostPcSync(silent = false): void {
    if (this.pcSyncTimer !== null) {
      globalThis.clearTimeout(this.pcSyncTimer);
    }
    if (this.syncTimer !== null) {
      globalThis.clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    this.syncing = false;
    this.syncBuffer = null;
    this.pcSyncTimer = globalThis.setTimeout(() => {
      this.pcSyncTimer = null;
      this.requestCurrentPatch(silent);
    }, 180);
  }

  public selectUserPatch(userPatchIndex: number, silentSync = false): void {
    if (!this.output) return;
    this.suppressExternalPcUntil = Date.now() + 900;
    const msg = buildPatchChangeMessage(userPatchIndex);
    try {
      this.output.send(msg);
      this.log('TX', msg);
      this.schedulePostPcSync(silentSync);
    } catch {
      // ignore
    }
  }

  public selectPresetPatch(presetGlobalIndex: number): void {
    if (!this.output) return;
    this.suppressExternalPcUntil = Date.now() + 900;
    const msg = buildPresetChangeMessage(presetGlobalIndex);
    try {
      this.output.send(msg);
      this.log('TX', msg);
      this.schedulePostPcSync(false);
    } catch {
      // ignore
    }
  }

  public auditionPatchOnUserSlot(userIndex: number, syxBuffer: Uint8Array): void {
    if (!this.output) return;
    this.suppressExternalPcUntil = Date.now() + 1200;
    const tempSyx = retargetSyxToTempBuffer(syxBuffer);
    const msg = buildPatchChangeMessage(userIndex);
    try {
      this.output.send(msg);
      this.log('TX', msg);
    } catch {
      return;
    }
    this.scheduleTimer(() => {
      if (!this.output) return;
      this.sendRawSyxPaced(tempSyx, 12);
    }, 180);
  }

  private pumpBulkReadQueue(): void {
    if (this.bulkReadState || this.syncing || this.pcSyncTimer !== null || this.bulkReadQueue.length === 0) return;
    if (!this.output) {
      while (this.bulkReadQueue.length > 0) {
        this.bulkReadQueue.shift()?.resolve(null);
      }
      return;
    }
    const req = this.bulkReadQueue.shift()!;
    this.startBulkRead(req);
  }

  private startBulkRead(req: BulkReadRequest): void {
    if (!this.output) {
      req.resolve(null);
      return;
    }
    const idx = Math.max(0, Math.min(296, req.userIndex));
    const addr0 = 0x20 + Math.floor(idx / 128);
    const addr1 = idx % 128;
    const buffer = new Uint8Array(this.templateSyx);
    const coverage = new Uint8Array(1333);

    const timeoutTimer = globalThis.setTimeout(() => {
      if (this.bulkReadState?.timeoutTimer === timeoutTimer) {
        const br = this.bulkReadState;
        const complete = isCoverageComplete(br.receivedBytes);
        if (br.settleTimer !== null) {
          globalThis.clearTimeout(br.settleTimer);
        }
        this.bulkReadState = null;
        if (complete) {
          req.resolve(fixPatchChecksums(buffer));
          this.pumpBulkReadQueue();
        } else if (br.receivedFrames === 0 && req.retry && this.output) {
          this.startBulkRead({ userIndex: req.userIndex, retry: false, resolve: req.resolve });
        } else {
          this.recordInfoLog(
            `RX: Incomplete patch read timeout for slot ${req.userIndex} (${br.receivedBytes}/${TOTAL_PATCH_DATA_BYTES}B)`
          );
          req.resolve(null);
          this.pumpBulkReadQueue();
        }
      }
    }, 1600);

    this.bulkReadState = {
      userIndex: idx,
      addr0,
      addr1,
      buffer,
      coverage,
      receivedBytes: 0,
      receivedFrames: 0,
      settleTimer: null,
      timeoutTimer,
      resolve: req.resolve,
    };

    try {
      this.output.send(buildUserPatchFullRequest(idx));
    } catch {
      globalThis.clearTimeout(timeoutTimer);
      this.bulkReadState = null;
      req.resolve(null);
      this.pumpBulkReadQueue();
    }
  }

  public readUserPatchFull(userIndex: number, retry = true): Promise<Uint8Array | null> {
    if (!this.output) return Promise.resolve(null);
    this.stopNameScan();
    return new Promise<Uint8Array | null>((resolve) => {
      const req: BulkReadRequest = { userIndex, retry, resolve };
      if (this.bulkReadState || this.syncing || this.pcSyncTimer !== null) {
        this.bulkReadQueue.push(req);
      } else {
        this.startBulkRead(req);
      }
    });
  }

  public async writePatchToUserSlotAsync(
    syxBuffer: Uint8Array,
    userIndex: number,
    options?: { reselect?: boolean }
  ): Promise<MidiWriteResult> {
    if (!this.output) {
      return { ok: false, error: 'No MIDI output connected.' };
    }
    if (this.writing) {
      return { ok: false, error: 'Another write operation is already in progress.' };
    }
    this.stopNameScan();
    this.writing = true;
    this.emit();

    const targeted = retargetSyxToUserSlot(syxBuffer, userIndex);
    try {
      const sendRes = await this.sendRawSyxPacedAsync(targeted, 30);
      if (!sendRes.ok) {
        return sendRes;
      }
      if (!this.output) {
        return { ok: false, error: 'MIDI disconnected before Flash commit.' };
      }
      try {
        this.suppressExternalPcUntil = Date.now() + 2600;
        this.output.send(GR55_FLASH_COMMIT_CMD);
        this.log('TX', GR55_FLASH_COMMIT_CMD);
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to send Flash commit command.',
        };
      }

      const waitRes = await new Promise<MidiWriteResult>((resolve) => {
        let settled = false;
        const finish = (res: MidiWriteResult) => {
          if (settled) return;
          settled = true;
          if (this.activeWriteCancel === cancel) this.activeWriteCancel = null;
          resolve(res);
        };
        const timer = this.scheduleTimer(() => finish({ ok: true }), 1200);
        const cancel = (reason: string) => {
          globalThis.clearTimeout(timer);
          this.pendingTimers.delete(timer);
          finish({ ok: false, error: reason });
        };
        this.activeWriteCancel = cancel;
      });
      if (!waitRes.ok) {
        return waitRes;
      }

      if (options?.reselect && this.output) {
        try {
          const selectMsg = buildPatchChangeMessage(userIndex);
          this.output.send(selectMsg);
          this.log('TX', selectMsg);
        } catch {
          // non-fatal after Flash commit succeeded
        }
      }
      return { ok: true };
    } finally {
      this.writing = false;
      this.emit();
    }
  }

  public writePatchToUserSlot(syxBuffer: Uint8Array, userIndex: number): void {
    if (!this.output) return;
    const label = `U${String(Math.floor(userIndex / 3) + 1).padStart(2, '0')}-${(userIndex % 3) + 1}`;
    this.lastLog = `TX: Writing patch to ${label}…`;
    this.emit();
    void this.writePatchToUserSlotAsync(syxBuffer, userIndex, { reselect: true }).then((res) => {
      this.lastLog = res.ok
        ? `TX: Wrote permanent patch to ${label} (Flash commit)`
        : `TX: Write failed for ${label}: ${res.error}`;
      this.emit();
    });
  }

  public sendRawSyxPacedAsync(syxBuffer: Uint8Array, intervalMs = 35): Promise<MidiWriteResult> {
    if (!this.output) {
      return Promise.resolve({ ok: false, error: 'No MIDI output connected.' });
    }
    this.cancelPendingPacedSends();

    const frames: Uint8Array[] = [];
    let i = 0;
    while (i < syxBuffer.length) {
      if (syxBuffer[i] === 0xf0) {
        let end = i + 1;
        while (end < syxBuffer.length && syxBuffer[end] !== 0xf7) end++;
        if (end < syxBuffer.length) {
          frames.push(new Uint8Array(syxBuffer.subarray(i, end + 1)));
        }
        i = end + 1;
      } else {
        i++;
      }
    }
    if (frames.length === 0) {
      return Promise.resolve({ ok: false, error: 'No SysEx frames found in buffer.' });
    }

    return new Promise<MidiWriteResult>((resolve) => {
      let settled = false;
      let idx = 0;
      let nextTimer: ReturnType<typeof setTimeout> | null = null;

      const finish = (res: MidiWriteResult) => {
        if (settled) return;
        settled = true;
        if (nextTimer !== null) {
          globalThis.clearTimeout(nextTimer);
          this.pendingTimers.delete(nextTimer);
          nextTimer = null;
        }
        if (this.activePacedCancel === cancel) this.activePacedCancel = null;
        resolve(res);
      };

      const cancel = (reason: string) => finish({ ok: false, error: reason });
      this.activePacedCancel = cancel;

      const sendNext = () => {
        if (settled) return;
        if (!this.output) {
          finish({ ok: false, error: 'MIDI disconnected during transfer.' });
          return;
        }
        try {
          this.output.send(frames[idx]);
        } catch (err) {
          finish({
            ok: false,
            error: err instanceof Error ? err.message : `Failed sending frame ${idx + 1}/${frames.length}.`,
          });
          return;
        }
        idx++;
        if (idx < frames.length) {
          nextTimer = this.scheduleTimer(sendNext, intervalMs);
        } else {
          finish({ ok: true });
        }
      };

      sendNext();
    });
  }

  public sendRawSyxPaced(syxBuffer: Uint8Array, intervalMs = 35, onComplete?: () => void): void {
    if (!this.output) return;
    void this.sendRawSyxPacedAsync(syxBuffer, intervalMs).then((res) => {
      if (res.ok) onComplete?.();
    });
  }

  public sendParameter(lsb: number, offset: number, value: number): void {
    this.sendMultiByteParameter(lsb, offset, [value]);
  }

  private sendTempDt1Now(lsb: number, offset: number, data: number[]): void {
    if (!this.output) return;
    try {
      const msg = buildTempDt1Message(lsb, offset, data);
      this.output.send(msg);
      this.log('TX', msg);
    } catch {
      // ignore
    }
  }

  public sendMultiByteParameter(lsb: number, offset: number, data: number[]): void {
    if (!this.output) return;
    const key = `${lsb}:${offset}`;
    const existing = this.txCoalesce.get(key);
    if (existing) {
      existing.pending = data.slice();
      return;
    }

    // Immediate first send for zero-latency feel, then coalesce bursts within 16ms
    this.sendTempDt1Now(lsb, offset, data);
    const timer = globalThis.setTimeout(() => {
      const entry = this.txCoalesce.get(key);
      this.txCoalesce.delete(key);
      if (entry?.pending) {
        this.sendTempDt1Now(entry.lsb, entry.offset, entry.pending);
      }
    }, TX_COALESCE_WINDOW_MS);

    this.txCoalesce.set(key, { lsb, offset, pending: null, timer });
  }

  public sendSystemParameter(lsb: number, offset: number, data: number[]): void {
    if (!this.output) return;
    try {
      const msg = buildSystem2Dt1Message(lsb, offset, data);
      this.output.send(msg);
      this.log('TX', msg);
    } catch {
      // ignore
    }
  }

  public sendRawSyx(syxBuffer: Uint8Array): void {
    if (!this.output) return;
    let i = 0;
    while (i < syxBuffer.length) {
      if (syxBuffer[i] === 0xf0) {
        let end = i + 1;
        while (end < syxBuffer.length && syxBuffer[end] !== 0xf7) end++;
        if (end < syxBuffer.length) {
          this.output.send(syxBuffer.subarray(i, end + 1));
        }
        i = end + 1;
      } else {
        i++;
      }
    }
    this.recordInfoLog('TX: Sent full patch buffer (1333B)');
  }

  private emit(): void {
    this.notifySubscribers('onStatusChange', this.getState());
  }
}

export const gr55Midi: MidiTransport = new GR55WebMidi();
