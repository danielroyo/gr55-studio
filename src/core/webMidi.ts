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
  retargetSyxToUserSlot,
} from './sysex';
import { SYSTEM_BLOCK_SIZES } from './systemModel';
import { writeSyxByte } from './patchModel';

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

export interface MidiTransport {
  setCallbacks(cb: MidiCallbacks): void;
  subscribe(cb: MidiCallbacks): () => void;
  subscribeLog(listener: (log: string | null) => void): () => void;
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
  selectUserPatch(userPatchIndex: number): void;
  selectPresetPatch(presetGlobalIndex: number): void;
  readUserPatchFull(userIndex: number, retry?: boolean): Promise<Uint8Array | null>;
  writePatchToUserSlotAsync(syxBuffer: Uint8Array, userIndex: number): Promise<void>;
  writePatchToUserSlot(syxBuffer: Uint8Array, userIndex: number): void;
  sendRawSyxPaced(syxBuffer: Uint8Array, intervalMs?: number, onComplete?: () => void): void;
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

export class GR55WebMidi implements MidiTransport {
  private access: MIDIAccess | null = null;
  private input: MIDIInput | null = null;
  private output: MIDIOutput | null = null;
  private primaryCallbacks: MidiCallbacks = {};
  private subscribers = new Set<MidiCallbacks>();
  private logListeners = new Set<(log: string | null) => void>();
  private templateSyx: Uint8Array = new Uint8Array(1333);

  private syncing = false;
  private syncSilent = false;
  private syncBuffer: Uint8Array | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private pcSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private scanTimer: ReturnType<typeof setInterval> | null = null;
  private gkScanTimer: ReturnType<typeof setInterval> | null = null;
  private extPcTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  private txCoalesce = new Map<string, CoalesceEntry>();

  private bulkReadQueue: BulkReadRequest[] = [];
  private bulkReadState: {
    addr0: number;
    addr1: number;
    buffer: Uint8Array;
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
    this.lastLog = `${dir}: ${formatHex(bytes, 14)}${bytes.length > 14 ? ' …' : ''}`;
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
        inputs.find((p) => p.name?.toUpperCase().includes('GR-55')) ??
        inputs[0] ??
        null;
      this.output =
        (preferredOutputId ? outputs.find((p) => p.id === preferredOutputId) : undefined) ??
        outputs.find((p) => p.name?.toUpperCase().includes('GR-55')) ??
        outputs[0] ??
        null;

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

  private cleanupConnection(clearAccessHandler: boolean): void {
    this.stopNameScan();
    this.stopGkSetScan();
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
    this.syncBuffer = null;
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
      br.receivedFrames++;
      if (br.settleTimer !== null) globalThis.clearTimeout(br.settleTimer);
      // Fast resolve (35ms) once the final PCM2 block (lsb 0x31) arrives; otherwise 140ms settle
      const delay = dt1.lsb === 0x31 ? 35 : 140;
      br.settleTimer = globalThis.setTimeout(() => {
        if (br.timeoutTimer !== null) globalThis.clearTimeout(br.timeoutTimer);
        this.bulkReadState = null;
        br.resolve(fixPatchChecksums(br.buffer));
        this.pumpBulkReadQueue();
      }, delay);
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

    if (this.syncing && this.syncBuffer) {
      for (let i = 0; i < dt1.data.length; i++) {
        writeSyxByte(this.syncBuffer, dt1.lsb, dt1.offset + i, dt1.data[i]);
      }
      if (this.syncTimer !== null) {
        globalThis.clearTimeout(this.syncTimer);
      }
      const settleMs = dt1.lsb === 0x31 ? 35 : 220;
      this.syncTimer = globalThis.setTimeout(() => {
        const completed = this.syncBuffer;
        const wasSilent = this.syncSilent;
        this.syncing = false;
        this.syncBuffer = null;
        this.syncTimer = null;
        if (!wasSilent) {
          this.lastLog = 'RX: Patch sync complete';
        }
        this.emit();
        if (completed) {
          this.notifySubscribers('onPatchReceived', completed, wasSilent);
        }
        this.pumpBulkReadQueue();
      }, settleMs);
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
    if (!this.output) return;
    this.syncing = true;
    this.syncSilent = silent;
    this.syncBuffer = new Uint8Array(this.templateSyx);
    const req = buildTempPatchRequest();
    try {
      this.output.send(req);
      if (!silent) this.log('TX', req);
    } catch {
      this.syncing = false;
      this.syncBuffer = null;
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
        this.syncTimer = null;
        if (!silent) this.lastLog = 'RX: Sync timeout (check GR-55 USB-MIDI)';
        this.emit();
        this.pumpBulkReadQueue();
      }
    }, 1800);
  }

  private schedulePostPcSync(): void {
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
      this.requestCurrentPatch();
    }, 180);
  }

  public selectUserPatch(userPatchIndex: number): void {
    if (!this.output) return;
    const msg = buildPatchChangeMessage(userPatchIndex);
    try {
      this.output.send(msg);
      this.log('TX', msg);
      this.schedulePostPcSync();
    } catch {
      // ignore
    }
  }

  public selectPresetPatch(presetGlobalIndex: number): void {
    if (!this.output) return;
    const msg = buildPresetChangeMessage(presetGlobalIndex);
    try {
      this.output.send(msg);
      this.log('TX', msg);
      this.schedulePostPcSync();
    } catch {
      // ignore
    }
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

    const timeoutTimer = globalThis.setTimeout(() => {
      if (this.bulkReadState?.timeoutTimer === timeoutTimer) {
        const hadData = this.bulkReadState.receivedFrames > 0;
        if (this.bulkReadState.settleTimer !== null) {
          globalThis.clearTimeout(this.bulkReadState.settleTimer);
        }
        this.bulkReadState = null;
        if (!hadData && req.retry && this.output) {
          this.startBulkRead({ userIndex: req.userIndex, retry: false, resolve: req.resolve });
        } else {
          req.resolve(hadData ? fixPatchChecksums(buffer) : null);
          this.pumpBulkReadQueue();
        }
      }
    }, 1600);

    this.bulkReadState = {
      addr0,
      addr1,
      buffer,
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

  public writePatchToUserSlotAsync(syxBuffer: Uint8Array, userIndex: number): Promise<void> {
    if (!this.output) return Promise.resolve();
    const targeted = retargetSyxToUserSlot(syxBuffer, userIndex);
    return new Promise<void>((resolve) => {
      this.sendRawSyxPaced(targeted, 30, () => {
        try {
          this.output?.send(GR55_FLASH_COMMIT_CMD);
        } catch {
          // ignore
        }
        this.scheduleTimer(resolve, 650);
      });
    });
  }

  public writePatchToUserSlot(syxBuffer: Uint8Array, userIndex: number): void {
    if (!this.output) return;
    const targeted = retargetSyxToUserSlot(syxBuffer, userIndex);
    const label = `U${String(Math.floor(userIndex / 3) + 1).padStart(2, '0')}-${(userIndex % 3) + 1}`;
    this.lastLog = `TX: Writing patch to ${label}…`;
    this.emit();
    this.sendRawSyxPaced(targeted, 35, () => {
      // Send official Flash Commit command so GR-55 shows "Writing..." and persists across power cycles
      try {
        this.output?.send(GR55_FLASH_COMMIT_CMD);
        this.log('TX', GR55_FLASH_COMMIT_CMD);
      } catch {
        // ignore
      }
      this.lastLog = `TX: Wrote permanent patch to ${label} (Flash commit)`;
      this.emit();
      // Wait 650ms after Flash Commit before re-selecting the slot
      this.scheduleTimer(() => {
        if (!this.output) return;
        try {
          const selectMsg = buildPatchChangeMessage(userIndex);
          this.output.send(selectMsg);
          this.log('TX', selectMsg);
        } catch {
          // ignore
        }
      }, 650);
    });
  }

  public sendRawSyxPaced(syxBuffer: Uint8Array, intervalMs = 35, onComplete?: () => void): void {
    if (!this.output) return;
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
    let idx = 0;
    const sendNext = () => {
      if (!this.output || idx >= frames.length) {
        onComplete?.();
        return;
      }
      try {
        this.output.send(frames[idx]);
      } catch {
        // ignore
      }
      idx++;
      if (idx < frames.length) {
        this.scheduleTimer(sendNext, intervalMs);
      } else {
        onComplete?.();
      }
    };
    sendNext();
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
    this.lastLog = 'TX: Sent full patch buffer (1333B)';
    for (const listener of this.logListeners) {
      listener(this.lastLog);
    }
  }

  private emit(): void {
    this.notifySubscribers('onStatusChange', this.getState());
  }
}

export const gr55Midi: MidiTransport = new GR55WebMidi();
