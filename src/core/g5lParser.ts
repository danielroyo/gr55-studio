import {
  encodeDelayTime3,
  encodeNibblePair,
  fixPatchChecksums,
  GR55_PATCH_SIZE,
  parseIncomingDt1,
  ui100ToMidi127,
  uiPanToMidi127,
} from './sysex';
import { GR55Patch, patchFromRawSyx, ROUTE_TO_BYTE, writeSyxByte } from './patchModel';

/**
 * Exact byte copy table from GR-55FloorBoard sysxWriter.cpp (lines 263-294)
 * translating a .g5l patch chunk (starting at offset `a`) into a 1333-byte GR-55 .syx patch buffer.
 */
const G5L_TO_SYX_SLICES: Array<[g5lOffset: number, syxOffset: number, length: number]> = [
  [0, 11, 128],     // address 00
  [128, 152, 114],  // address 01
  [250, 266, 14],   // address 01 (tail)
  [264, 293, 78],   // address 02
  [350, 384, 128],  // address 03
  [478, 525, 114],  // address 04
  [606, 666, 18],   // address 05
  [640, 697, 30],   // address 06
  [678, 740, 125],  // address 07
  [811, 878, 128],  // address 10
  [939, 1019, 86],  // address 11
  [1033, 1118, 35], // address 20
  [1072, 1166, 35], // address 21
  [1115, 1214, 52], // address 30
  [1171, 1279, 52], // address 31
];

export interface ParsedPatchFile {
  format: 'g5l' | 'syx' | 'mid';
  fileName: string;
  patches: GR55Patch[];
}

function readVlq(bytes: Uint8Array, start: number): { value: number; next: number } {
  let value = 0;
  let pos = start;
  for (let i = 0; i < 4 && pos < bytes.length; i++) {
    const b = bytes[pos++];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return { value, next: pos };
}

function parseSmfMidPatches(
  fileBytes: Uint8Array,
  defaultSyxTemplate: Uint8Array,
  fileName: string
): GR55Patch[] {
  const patches: GR55Patch[] = [];
  let currentBuf: Uint8Array | null = null;
  let currentHasData = false;

  const flush = () => {
    if (currentBuf && currentHasData) {
      const fixed = fixPatchChecksums(currentBuf);
      const label = `LIB ${String(patches.length + 1).padStart(2, '0')}`;
      const patch = patchFromRawSyx(fixed, `imp-mid-${Date.now()}-${patches.length}`, label);
      patches.push(patch);
    }
    currentBuf = null;
    currentHasData = false;
  };

  for (let i = 0; i < fileBytes.length - 12; i++) {
    if (fileBytes[i] !== 0xf0) continue;
    const { value: len, next: dataStart } = readVlq(fileBytes, i + 1);
    const dataEnd = dataStart + len;
    if (len < 12 || dataEnd > fileBytes.length) continue;
    if (fileBytes[dataEnd - 1] !== 0xf7) continue;

    // Reconstruct full SysEx message [0xF0, ...payload, 0xF7]
    const syxMsg = new Uint8Array(len + 1);
    syxMsg[0] = 0xf0;
    syxMsg.set(fileBytes.subarray(dataStart, dataEnd), 1);

    const dt1 = parseIncomingDt1(syxMsg);
    if (!dt1) continue;
    const isPatchAddr = dt1.addr0 === 0x18 || (dt1.addr0 >= 0x20 && dt1.addr0 <= 0x22);
    if (!isPatchAddr) continue;

    if (dt1.lsb === 0x00 && dt1.offset === 0x00 && currentHasData) {
      flush();
    }
    if (!currentBuf) {
      currentBuf = new Uint8Array(defaultSyxTemplate);
    }
    for (let k = 0; k < dt1.data.length; k++) {
      writeSyxByte(currentBuf, dt1.lsb, dt1.offset + k, dt1.data[k]);
    }
    currentHasData = true;
    i = dataEnd - 1;
  }

  flush();
  return patches;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let s = '';
  for (let i = 0; i < length; i++) {
    const c = bytes[offset + i] ?? 0x20;
    s += c >= 0x20 && c <= 0x7e ? String.fromCharCode(c) : ' ';
  }
  return s.trim();
}

/**
 * Convert a raw 1223-byte .g5l patch payload slice into a checksum-verified 1333-byte .syx buffer.
 */
export function g5lSliceToSyx(slice: Uint8Array, defaultSyxTemplate: Uint8Array): Uint8Array {
  const syxBuf = new Uint8Array(defaultSyxTemplate);
  for (const [srcOff, dstOff, len] of G5L_TO_SYX_SLICES) {
    syxBuf.set(slice.subarray(srcOff, srcOff + len), dstOff);
  }
  return fixPatchChecksums(syxBuf);
}

/**
 * Parse a GR-55 .g5l (Roland Librarian) or .syx (1333-byte) file into GR55Patch objects.
 */
export function parsePatchFile(
  fileBytes: Uint8Array,
  defaultSyxTemplate: Uint8Array,
  fileName: string
): ParsedPatchFile {
  const lower = fileName.toLowerCase();

  // Standard MIDI File (.mid) containing GR-55 SysEx patch frames
  const isMthd =
    fileBytes.length >= 14 &&
    fileBytes[0] === 0x4d &&
    fileBytes[1] === 0x54 &&
    fileBytes[2] === 0x68 &&
    fileBytes[3] === 0x64;
  if (isMthd || lower.endsWith('.mid')) {
    const midPatches = parseSmfMidPatches(fileBytes, defaultSyxTemplate, fileName);
    if (midPatches.length > 0) {
      return { format: 'mid', fileName, patches: midPatches };
    }
    throw new Error(`No GR-55 patch data found in MIDI file: ${fileName}`);
  }

  if (
    fileBytes.length === GR55_PATCH_SIZE ||
    (lower.endsWith('.syx') && fileBytes[0] === 0xf0 && fileBytes[1] === 0x41)
  ) {
    const patch = patchFromRawSyx(fileBytes, `imp-syx-${Date.now()}`, 'LIB 01');
    return { format: 'syx', fileName, patches: [patch] };
  }

  if (fileBytes.length >= 176) {
    const patchCount = ((fileBytes[34] ?? 0) << 8) + (fileBytes[35] ?? 0);
    const count = patchCount > 0 && patchCount < 500 ? patchCount : 1;
    const patches: GR55Patch[] = [];

    let mStep = 162;
    for (let h = 0; h < count; h++) {
      const a = mStep + 10;
      if (a + 1223 > fileBytes.length) break;

      const fixed = g5lSliceToSyx(fileBytes.subarray(a, a + 1223), defaultSyxTemplate);
      const bankLabel = `LIB ${String(h + 1).padStart(2, '0')}`;
      const patch = patchFromRawSyx(fixed, `imp-${Date.now()}-${h}`, bankLabel);
      if (!patch.name || patch.name === 'Init Patch') {
        const directName = readAscii(fileBytes, a + 1, 16);
        if (directName) patch.name = directName;
      }
      patches.push(patch);

      const chunkSize = ((fileBytes[mStep] ?? 0) << 8) + (fileBytes[mStep + 1] ?? 0);
      if (chunkSize === 0) break;
      mStep += 4 + chunkSize;
    }

    if (patches.length > 0) {
      return { format: 'g5l', fileName, patches };
    }
  }

  throw new Error(`Unsupported or corrupted file: ${fileName} (${fileBytes.length} bytes)`);
}

/**
 * Serialize a GR55Patch back to a downloadable/sendable 1333-byte .syx file.
 */
export function exportPatchToSyx(patch: GR55Patch, defaultSyxTemplate: Uint8Array): Uint8Array {
  const buf = new Uint8Array(patch.rawSyx ?? defaultSyxTemplate);

  // Patch name at 00 01..10 (byte offset 12..27)
  const paddedName = patch.name.padEnd(16, ' ').slice(0, 16);
  for (let i = 0; i < 16; i++) {
    buf[12 + i] = paddedName.charCodeAt(i) & 0x7f;
  }

  // LSB 02 -> dataStart 293
  buf[293 + 0x24] = patch.gkSet & 0x7f;
  buf[293 + 0x25] = patch.guitarOut & 0x7f;
  buf[293 + 0x2c] = patch.structure === 2 ? 1 : 0;
  buf[293 + 0x2d] = ROUTE_TO_BYTE[patch.modeling.route];
  buf[293 + 0x2e] = ROUTE_TO_BYTE[patch.normalPuRoute];
  const [lvlMsb, lvlLsb] = encodeNibblePair(patch.patchLevel);
  buf[293 + 0x30] = lvlMsb;
  buf[293 + 0x31] = lvlLsb;
  buf[293 + 0x32] = patch.normalPuEnabled ? 0 : 1; // inverted
  buf[293 + 0x33] = patch.normalPuLevel & 0x7f;
  buf[293 + 0x34] = patch.altTuning.enabled ? 1 : 0;
  buf[293 + 0x35] = patch.altTuning.type & 0x7f;
  const [tempoMsb, tempoLsb] = encodeNibblePair(patch.patchTempo);
  buf[293 + 0x3c] = tempoMsb;
  buf[293 + 0x3d] = tempoLsb;

  // Sends (bypass)
  buf[293 + 0x3e] = (patch.chorus.sendBypass ?? 0) & 0x7f;
  buf[293 + 0x3f] = (patch.delay.sendBypass ?? 0) & 0x7f;
  buf[293 + 0x40] = (patch.reverb.sendBypass ?? 0) & 0x7f;

  // MFX (LSB 03 -> dataStart 384)
  buf[384 + 0x00] = (patch.chorus.sendMfx ?? 0) & 0x7f;
  buf[384 + 0x01] = (patch.delay.sendMfx ?? 0) & 0x7f;
  buf[384 + 0x02] = (patch.reverb.sendMfx ?? 0) & 0x7f;
  buf[384 + 0x04] = patch.mfx.enabled ? 1 : 0;
  buf[384 + 0x05] = patch.mfx.type & 0x7f;
  buf[384 + 0x06] = patch.mfx.level & 0x7f;

  // Chorus / Delay / Reverb / EQ (LSB 06 -> dataStart 697)
  buf[697 + 0x00] = patch.chorus.enabled ? 1 : 0;
  buf[697 + 0x01] = patch.chorus.type & 0x7f;
  buf[697 + 0x02] = patch.chorus.param1 & 0x7f;
  buf[697 + 0x03] = patch.chorus.param2 & 0x7f;
  buf[697 + 0x04] = patch.chorus.level & 0x7f;
  buf[697 + 0x05] = patch.delay.enabled ? 1 : 0;
  buf[697 + 0x06] = patch.delay.type & 0x7f;
  const [dt0, dt1, dt2] = encodeDelayTime3(patch.delay.param1);
  buf[697 + 0x07] = dt0;
  buf[697 + 0x08] = dt1;
  buf[697 + 0x09] = dt2;
  buf[697 + 0x0a] = patch.delay.param2 & 0x7f;
  buf[697 + 0x0b] = patch.delay.level & 0x7f;
  buf[697 + 0x0c] = patch.reverb.enabled ? 1 : 0;
  buf[697 + 0x0d] = patch.reverb.type & 0x7f;
  buf[697 + 0x0e] = patch.reverb.param1 & 0x7f;
  buf[697 + 0x0f] = patch.reverb.param2 & 0x7f;
  buf[697 + 0x10] = patch.reverb.level & 0x7f;
  buf[697 + 0x11] = patch.eq.enabled ? 1 : 0;
  buf[697 + 0x12] = patch.eq.lowCut & 0x7f;
  buf[697 + 0x13] = (patch.eq.lowGain + 20) & 0x7f;
  buf[697 + 0x14] = patch.eq.lowMidFreq & 0x7f;
  buf[697 + 0x15] = patch.eq.lowMidQ & 0x7f;
  buf[697 + 0x16] = (patch.eq.lowMidGain + 20) & 0x7f;
  buf[697 + 0x17] = patch.eq.highMidFreq & 0x7f;
  buf[697 + 0x18] = patch.eq.highMidQ & 0x7f;
  buf[697 + 0x19] = (patch.eq.highMidGain + 20) & 0x7f;
  buf[697 + 0x1a] = patch.eq.highCut & 0x7f;
  buf[697 + 0x1b] = (patch.eq.highGain + 20) & 0x7f;
  buf[697 + 0x1c] = (patch.eq.level + 20) & 0x7f;
  buf[697 + 0x1d] = patch.eq.character & 0x7f;

  // AMP / MOD / NS (LSB 07 -> dataStart 740)
  buf[740 + 0x00] = patch.amp.enabled ? 1 : 0;
  buf[740 + 0x01] = patch.amp.type & 0x7f;
  buf[740 + 0x02] = patch.amp.gain & 0x7f;
  buf[740 + 0x03] = patch.amp.level & 0x7f;
  buf[740 + 0x04] = patch.amp.gainSw & 0x7f;
  buf[740 + 0x05] = patch.amp.solo ? 1 : 0;
  buf[740 + 0x06] = patch.amp.soloLevel & 0x7f;
  buf[740 + 0x07] = patch.amp.bass & 0x7f;
  buf[740 + 0x08] = patch.amp.middle & 0x7f;
  buf[740 + 0x09] = patch.amp.treble & 0x7f;
  buf[740 + 0x0a] = patch.amp.presence & 0x7f;
  buf[740 + 0x0b] = patch.amp.bright ? 1 : 0;
  buf[740 + 0x0c] = patch.amp.cabinet & 0x7f;
  buf[740 + 0x0d] = patch.amp.micType & 0x7f;
  buf[740 + 0x11] = (patch.chorus.sendMod ?? 0) & 0x7f;
  buf[740 + 0x12] = (patch.delay.sendMod ?? 0) & 0x7f;
  buf[740 + 0x13] = (patch.reverb.sendMod ?? 0) & 0x7f;
  buf[740 + 0x15] = patch.mod.enabled ? 1 : 0;
  buf[740 + 0x16] = patch.mod.type & 0x7f;
  buf[740 + 0x17] = patch.mod.level & 0x7f;
  buf[740 + 0x5a] = patch.mod.ns.enabled ? 1 : 0;
  buf[740 + 0x5b] = patch.mod.ns.threshold & 0x7f;
  buf[740 + 0x5c] = patch.mod.ns.release & 0x7f;

  // Modeling (LSB 10 -> dataStart 878)
  const modCat = patch.modeling.category & 0x7f;
  const modTypeOffset = modCat === 0 ? 0x01 : modCat === 1 ? 0x02 : modCat === 2 ? 0x03 : 0x04;
  buf[878 + 0x00] = modCat;
  buf[878 + modTypeOffset] = patch.modeling.type & 0x7f;
  buf[878 + 0x09] = patch.modeling.level & 0x7f;
  buf[878 + 0x0a] = patch.modeling.enabled ? 0 : 1; // inverted

  // PCM 1 (LSB 20 -> dataStart 1118)
  buf[1118 + 0x01] = Math.floor(patch.pcm1.toneIndex / 128) & 0x7f;
  buf[1118 + 0x02] = patch.pcm1.toneIndex % 128;
  buf[1118 + 0x03] = patch.pcm1.enabled ? 0 : 1;
  buf[1118 + 0x04] = ui100ToMidi127(patch.pcm1.level);
  buf[1118 + 0x05] = (0x40 + patch.pcm1.octave) & 0x7f;
  buf[1118 + 0x09] = uiPanToMidi127(patch.pcm1.pan);
  buf[1118 + 0x16] = ROUTE_TO_BYTE[patch.pcm1.route];

  // PCM 2 (LSB 21 -> dataStart 1166)
  buf[1166 + 0x01] = Math.floor(patch.pcm2.toneIndex / 128) & 0x7f;
  buf[1166 + 0x02] = patch.pcm2.toneIndex % 128;
  buf[1166 + 0x03] = patch.pcm2.enabled ? 0 : 1;
  buf[1166 + 0x04] = ui100ToMidi127(patch.pcm2.level);
  buf[1166 + 0x05] = (0x40 + patch.pcm2.octave) & 0x7f;
  buf[1166 + 0x09] = uiPanToMidi127(patch.pcm2.pan);
  buf[1166 + 0x16] = ROUTE_TO_BYTE[patch.pcm2.route];

  return fixPatchChecksums(buf);
}

/**
 * Serialize multiple 1333-byte GR-55 .syx patch buffers into a single .g5l Librarian backup file.
 * Mirrors GR-55FloorBoard bulkSaveDialog.cpp (writeG5L).
 */
export function exportPatchesToG5l(
  syxBuffers: Uint8Array[],
  defaultG5lTemplate: Uint8Array
): Uint8Array {
  const count = syxBuffers.length;
  const headerLen = 160;
  const chunkLen = 1239; // bytes 160..1398 of default.g5l
  const out = new Uint8Array(headerLen + count * chunkLen);
  out.set(defaultG5lTemplate.subarray(0, headerLen), 0);

  let writePos = headerLen;
  for (let i = 0; i < count; i++) {
    const syx = syxBuffers[i];
    const chunk = new Uint8Array(defaultG5lTemplate);
    const a = 172;
    for (const [g5lOff, syxOff, len] of G5L_TO_SYX_SLICES) {
      chunk.set(syx.subarray(syxOff, syxOff + len), a + g5lOff);
    }
    chunk[162] = 0x04;
    chunk[163] = 0xd3;
    out.set(chunk.subarray(160, 160 + chunkLen), writePos);
    writePos += chunkLen;
  }

  out[34] = (count >> 8) & 0xff;
  out[35] = count & 0xff;
  return out;
}

export function downloadBytes(bytes: Uint8Array, fileName: string): void {
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/octet-stream',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
