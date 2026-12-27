/**
 * Roland GR-55 MIDI SysEx protocol utilities.
 * Based on GR-55FloorBoard globalVariables.h & MidiTable.cpp (GPL).
 */

export const GR55_HEADER = [0xf0, 0x41, 0x10, 0x00, 0x00, 0x53] as const;
export const GR55_CMD_RQ1 = 0x11;
export const GR55_CMD_DT1 = 0x12;
export const GR55_TEMP_BUFFER_MSB = 0x18;
export const GR55_PATCH_SIZE = 1333;

export const GR55_IDENTITY_REQUEST = new Uint8Array([0xf0, 0x7e, 0x10, 0x06, 0x01, 0xf7]);

/**
 * Standard Roland 7-bit checksum over address + data bytes.
 * Returns (128 - (sum % 128)) & 0x7F (0 when sum % 128 === 0).
 */
export function calculateRolandChecksum(bytes: number[] | Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) {
    sum = (sum + bytes[i]) & 0xff;
  }
  const rem = sum % 128;
  return rem === 0 ? 0 : 128 - rem;
}

/**
 * Build a DT1 (Data Set 1) message targeting the GR-55 temporary patch buffer (18 00 <lsb> <offset>).
 */
export function buildTempDt1Message(lsb: number, offset: number, data: number[]): Uint8Array {
  const payload = [GR55_TEMP_BUFFER_MSB, 0x00, lsb & 0x7f, offset & 0x7f, ...data.map((d) => d & 0x7f)];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_DT1, ...payload, checksum, 0xf7]);
}

export function buildTempMultiByteDt1(lsb: number, offset: number, data: number[]): Uint8Array {
  return buildTempDt1Message(lsb, offset, data);
}

/**
 * Build a DT1 message targeting the GR-55 System area (01 <addr1> <addr2> <addr3> <data...>).
 */
export function buildSystemDt1Message(
  addr1: number,
  addr2: number,
  addr3: number,
  data: number[]
): Uint8Array {
  const payload = [0x01, addr1 & 0x7f, addr2 & 0x7f, addr3 & 0x7f, ...data.map((d) => d & 0x7f)];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_DT1, ...payload, checksum, 0xf7]);
}

/**
 * Build a DT1 message targeting the GR-55 System global parameter area (02 00 <lsb> <offset> <data...>).
 */
export function buildSystem2Dt1Message(
  lsb: number,
  offset: number,
  data: number[]
): Uint8Array {
  const payload = [0x02, 0x00, lsb & 0x7f, offset & 0x7f, ...data.map((d) => d & 0x7f)];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_DT1, ...payload, checksum, 0xf7]);
}

/**
 * Build an RQ1 request for a GR-55 System global block (02 00 <lsb> <offset>, 7-bit size).
 */
export function buildSystemBlockRq1(
  lsb: number,
  offset: number,
  size: number
): Uint8Array {
  const s = Math.max(0, Math.min(16383, Math.round(size)));
  const sizeBytes = [0x00, 0x00, (s >> 7) & 0x7f, s & 0x7f];
  const payload = [0x02, 0x00, lsb & 0x7f, offset & 0x7f, ...sizeBytes];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_RQ1, ...payload, checksum, 0xf7]);
}

/**
 * 7-bit MSB/LSB pair encoding used by GR-55 System levels (USB In/Out, Audio Player: 0..200).
 */
export function encode7BitPair(value: number): [number, number] {
  const v = Math.max(0, Math.min(16383, Math.round(value)));
  return [(v >> 7) & 0x7f, v & 0x7f];
}

export function decode7BitPair(b0: number, b1: number): number {
  return ((b0 & 0x7f) << 7) | (b1 & 0x7f);
}

/**
 * Build a System DT1 patch change message for a GR-55 User patch index (0..296 = U01-1..U99-3).
 */
export function buildPatchChangeMessage(userPatchIndex: number): Uint8Array {
  const idx = Math.max(0, Math.min(296, userPatchIndex));
  return buildSystemDt1Message(0x00, 0x00, 0x00, [Math.floor(idx / 128), idx % 128]);
}

/**
 * Build a System DT1 patch change message for a GR-55 Preset patch (0..359: LEAD 0..119, RHYTHM 120..239, OTHER 240..359).
 * Uses address 01 00 00 00 with MSB 0x10 + floor(idx/128), LSB idx%128.
 */
export function buildPresetChangeMessage(presetGlobalIndex: number): Uint8Array {
  const idx = Math.max(0, Math.min(359, presetGlobalIndex));
  return buildSystemDt1Message(0x00, 0x00, 0x00, [0x10 + Math.floor(idx / 128), idx % 128]);
}

/**
 * Retarget a 1333-byte GR-55 .syx patch buffer to the temporary buffer (18 00)
 * and recalculate all frame checksums.
 */
export function retargetSyxToTempBuffer(syxBuffer: Uint8Array): Uint8Array {
  const out = new Uint8Array(syxBuffer);
  let i = 0;
  while (i < out.length) {
    if (out[i] === 0xf0) {
      let end = i + 1;
      while (end < out.length && out[end] !== 0xf7) end++;
      if (end < out.length && end - i >= 12) {
        out[i + 7] = GR55_TEMP_BUFFER_MSB;
        out[i + 8] = 0x00;
      }
      i = end + 1;
    } else {
      i++;
    }
  }
  return fixPatchChecksums(out);
}

/**
 * Retarget a 1333-byte GR-55 .syx patch buffer from temporary buffer (18 00)
 * to a permanent User memory slot (20/21/22 <idx>) and recalculate all checksums.
 */
export function retargetSyxToUserSlot(syxBuffer: Uint8Array, userIndex: number): Uint8Array {
  const idx = Math.max(0, Math.min(296, userIndex));
  const addr0 = 0x20 + Math.floor(idx / 128);
  const addr1 = idx % 128;
  const out = new Uint8Array(syxBuffer);
  let i = 0;
  while (i < out.length) {
    if (out[i] === 0xf0) {
      let end = i + 1;
      while (end < out.length && out[end] !== 0xf7) end++;
      if (end < out.length && end - i >= 12) {
        out[i + 7] = addr0;
        out[i + 8] = addr1;
      }
      i = end + 1;
    } else {
      i++;
    }
  }
  return fixPatchChecksums(out);
}

/**
 * Build an RQ1 message requesting a 16-byte User patch name from GR-55 memory.
 * addr0 = 0x20 + floor(idx/128), addr1 = idx % 128, lsb = 0x00, offset = 0x01, size = 0x10.
 */
export function buildPatchNameRequest(userPatchIndex: number): Uint8Array {
  const idx = Math.max(0, Math.min(296, userPatchIndex));
  const addr0 = 0x20 + Math.floor(idx / 128);
  const addr1 = idx % 128;
  const payload = [addr0, addr1, 0x00, 0x01, 0x00, 0x00, 0x00, 0x10];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_RQ1, ...payload, checksum, 0xf7]);
}

/**
 * Build an RQ1 message requesting a full 1333-byte User patch from GR-55 memory.
 * addr0 = 0x20 + floor(idx/128), addr1 = idx % 128, lsb = 0x00, offset = 0x00, size = 00 00 31 34.
 */
export function buildUserPatchFullRequest(userPatchIndex: number): Uint8Array {
  const idx = Math.max(0, Math.min(296, userPatchIndex));
  const addr0 = 0x20 + Math.floor(idx / 128);
  const addr1 = idx % 128;
  const payload = [addr0, addr1, 0x00, 0x00, 0x00, 0x00, 0x31, 0x34];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_RQ1, ...payload, checksum, 0xf7]);
}

/**
 * Build an RQ1 (Data Request 1) message for the temporary patch buffer.
 */
export function buildTempRq1Message(
  lsb: number,
  offset: number,
  sizeBytes: [number, number, number, number]
): Uint8Array {
  const payload = [GR55_TEMP_BUFFER_MSB, 0x00, lsb & 0x7f, offset & 0x7f, ...sizeBytes.map((b) => b & 0x7f)];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_RQ1, ...payload, checksum, 0xf7]);
}

/**
 * Full temporary patch RQ1 request: F0 41 10 00 00 53 11 18 00 00 00 00 00 31 34 03 F7
 */
export function buildTempPatchRequest(): Uint8Array {
  return buildTempRq1Message(0x00, 0x00, [0x00, 0x00, 0x31, 0x34]);
}

export function encodeNibblePair(value: number): [number, number] {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  return [(v >> 4) & 0x0f, v & 0x0f];
}

export function decodeNibblePair(msb: number, lsb: number): number {
  return ((msb & 0x0f) << 4) | (lsb & 0x0f);
}

/**
 * 3-nibble 12-bit encoding (used by GR-55 Assign Target, Min, Max).
 */
export function encodeNibble3(value: number): [number, number, number] {
  const v = Math.max(0, Math.min(4095, Math.round(value)));
  return [(v >> 8) & 0x0f, (v >> 4) & 0x0f, v & 0x0f];
}

export function decodeNibble3(b0: number, b1: number, b2: number): number {
  return ((b0 & 0x0f) << 8) | ((b1 & 0x0f) << 4) | (b2 & 0x0f);
}

/**
 * GR-55 PCM Level & String Level are 0..127 raw MIDI bytes representing UI 0..100.
 */
export function ui100ToMidi127(v: number): number {
  return Math.max(0, Math.min(127, Math.round((v * 127) / 100)));
}

export function midi127ToUi100(b: number): number {
  return Math.max(0, Math.min(100, Math.round((b * 100) / 127)));
}

/**
 * GR-55 PCM Pan is 1..127 (Center = 64) representing UI 0..100 (Center = 50).
 */
export function uiPanToMidi127(v: number): number {
  return Math.max(1, Math.min(127, Math.round(1 + (v / 100) * 126)));
}

export function midi127ToUiPan(b: number): number {
  return Math.max(0, Math.min(100, Math.round(((b - 1) / 126) * 100)));
}

/**
 * GR-55 Delay Time (06 00 07..09): 3-nibble encoding for 1..3400 ms (or 3401..3410 BPM sync notes).
 */
export function encodeDelayTime3(ms: number): [number, number, number] {
  const v = Math.max(1, Math.min(3410, Math.round(ms)));
  return [(v >> 8) & 0x0f, (v >> 4) & 0x0f, v & 0x0f];
}

export function decodeDelayTime3(b0: number, b1: number, b2: number): number {
  const v = ((b0 & 0x0f) << 8) | ((b1 & 0x0f) << 4) | (b2 & 0x0f);
  return Math.max(1, Math.min(3410, v));
}

export interface ParsedIncomingDt1 {
  isTemp: boolean;
  addr0: number;
  addr1: number;
  lsb: number;
  offset: number;
  data: Uint8Array;
}

export function parseIncomingDt1(
  msg: Uint8Array,
  verifyChecksum = true
): ParsedIncomingDt1 | null {
  if (msg.length < 13) return null;
  if (
    msg[0] !== 0xf0 ||
    msg[1] !== 0x41 ||
    msg[3] !== 0x00 ||
    msg[4] !== 0x00 ||
    msg[5] !== 0x53 ||
    msg[6] !== GR55_CMD_DT1 ||
    msg[msg.length - 1] !== 0xf7
  ) {
    return null;
  }
  const addr0 = msg[7];
  const addr1 = msg[8];
  const lsb = msg[9];
  const offset = msg[10];
  if (verifyChecksum) {
    const expectedChecksum = calculateRolandChecksum(msg.subarray(7, msg.length - 2));
    if (msg[msg.length - 2] !== expectedChecksum) {
      return null;
    }
  }
  const data = msg.subarray(11, msg.length - 2);
  return {
    isTemp: addr0 === GR55_TEMP_BUFFER_MSB && addr1 === 0x00,
    addr0,
    addr1,
    lsb,
    offset,
    data,
  };
}

/**
 * Request the GR-55's currently selected patch slot (System 01 00 00 00, 2 bytes).
 */
export function buildCurrentPatchRequest(): Uint8Array {
  const payload = [0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x02];
  const checksum = calculateRolandChecksum(payload);
  return new Uint8Array([...GR55_HEADER, GR55_CMD_RQ1, ...payload, checksum, 0xf7]);
}

export interface CurrentPatchSlotReply {
  kind: 'user' | 'lead' | 'rhythm' | 'other';
  index: number;
  globalPresetIndex?: number;
}

/**
 * Parse the 2-byte Current Patch reply (addr0=0x01, addr1=0x00, lsb=0x00, offset=0x00).
 * data[0] < 0x10 => User patch (0..296).
 * data[0] >= 0x10 => Guitar Preset: LEAD (0..119), RHYTHM (120..239), OTHER (240..359).
 */
export function parseCurrentPatchReply(
  dt1: ParsedIncomingDt1
): CurrentPatchSlotReply | null {
  if (dt1.addr0 !== 0x01 || dt1.addr1 !== 0x00 || dt1.lsb !== 0x00 || dt1.offset !== 0x00) {
    return null;
  }
  if (dt1.data.length < 2) return null;
  const msb = dt1.data[0];
  const lsb = dt1.data[1];
  if (msb < 0x10) {
    const idx = msb * 128 + lsb;
    return idx >= 0 && idx < 297 ? { kind: 'user', index: idx } : null;
  }
  const g = (msb - 0x10) * 128 + lsb;
  if (g >= 0 && g < 120) return { kind: 'lead', index: g, globalPresetIndex: g };
  if (g >= 120 && g < 240) return { kind: 'rhythm', index: g - 120, globalPresetIndex: g };
  if (g >= 240 && g < 360) return { kind: 'other', index: g - 240, globalPresetIndex: g };
  return null;
}

/**
 * Parse a 16-byte User patch name reply from GR-55 memory (addr0 0x20..0x22, lsb 0x00, offset 0x01).
 */
export function parseIncomingNameReply(
  dt1: ParsedIncomingDt1
): { userIndex: number; name: string } | null {
  if (dt1.addr0 < 0x20 || dt1.addr0 > 0x22) return null;
  if (dt1.lsb !== 0x00 || dt1.offset !== 0x01) return null;
  if (dt1.data.length < 16) return null;
  const userIndex = (dt1.addr0 - 0x20) * 128 + dt1.addr1;
  if (userIndex < 0 || userIndex >= 297) return null;
  let name = '';
  for (let i = 0; i < 16; i++) {
    const ch = dt1.data[i];
    name += ch >= 0x20 && ch <= 0x7e ? String.fromCharCode(ch) : ' ';
  }
  return { userIndex, name: name.trim() || `Init Patch` };
}

export function fixPatchChecksums(buf: Uint8Array): Uint8Array {
  const out = new Uint8Array(buf);
  let i = 0;
  while (i < out.length) {
    if (out[i] === 0xf0) {
      let end = i + 1;
      while (end < out.length && out[end] !== 0xf7) end++;
      if (end < out.length && end - i >= 12) {
        const payload = out.subarray(i + 7, end - 1);
        out[end - 1] = calculateRolandChecksum(payload);
      }
      i = end + 1;
    } else {
      i++;
    }
  }
  return out;
}

export function formatHex(bytes: Uint8Array, limit = 16): string {
  const slice = Array.from(bytes.slice(0, limit));
  return slice.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/**
 * Official GR-55 Flash Commit command (from FloorBoard patchWriteDialog.cpp).
 * Triggers "Writing..." on the GR-55 LCD and persists memory writes across power cycles.
 */
export const GR55_FLASH_COMMIT_CMD = new Uint8Array([
  0xf0, 0x41, 0x10, 0x00, 0x00, 0x53, 0x12,
  0x0f, 0x00, 0x00, 0x01, 0x01, 0x6f, 0xf7,
]);
