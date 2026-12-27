import {
  encodeDelayTime3,
  encodeNibble3,
  encodeNibblePair,
  fixPatchChecksums,
  GR55_PATCH_SIZE,
  parseIncomingDt1,
  ui100ToMidi127,
  uiPanToMidi127,
} from './sysex';
import {
  assignByteAddr,
  decodePatchName,
  GR55Patch,
  patchFromRawSyx,
  ROUTE_TO_BYTE,
  SYX_BLOCK_BASES,
  syxByteIndex,
  writeSyxByte,
} from './patchModel';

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
  defaultSyxTemplate: Uint8Array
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
 * Read a single byte directly from a 1223-byte .g5l patch slice without allocating a 1333B .syx buffer.
 */
export function readG5lSliceByte(
  slice: Uint8Array,
  lsb: number,
  offset: number,
  fallback = 0
): number {
  const syxIdx = syxByteIndex(lsb, offset);
  if (syxIdx === null) return fallback;
  for (const [g5lOff, syxOff, len] of G5L_TO_SYX_SLICES) {
    if (syxIdx >= syxOff && syxIdx < syxOff + len) {
      const idx = g5lOff + (syxIdx - syxOff);
      return idx < slice.length ? slice[idx] : fallback;
    }
  }
  return fallback;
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
    const midPatches = parseSmfMidPatches(fileBytes, defaultSyxTemplate);
    if (midPatches.length > 0) {
      return { format: 'mid', fileName, patches: midPatches };
    }
    throw new Error(`No GR-55 patch data found in MIDI file: ${fileName}`);
  }

  if (fileBytes.length === GR55_PATCH_SIZE || lower.endsWith('.syx')) {
    const coverage = new Uint8Array(GR55_PATCH_SIZE);
    let validFrames = 0;
    let i = 0;
    while (i < fileBytes.length) {
      if (fileBytes[i] === 0xf0) {
        let end = i + 1;
        while (end < fileBytes.length && fileBytes[end] !== 0xf7) end++;
        if (end >= fileBytes.length) {
          throw new Error(`Invalid or truncated SysEx frame in: ${fileName}`);
        }
        const frame = fileBytes.subarray(i, end + 1);
        const dt1 = parseIncomingDt1(frame, true);
        if (!dt1) {
          throw new Error(`Invalid GR-55 SysEx header or checksum in: ${fileName}`);
        }
        const isPatchAddr = dt1.addr0 === 0x18 || (dt1.addr0 >= 0x20 && dt1.addr0 <= 0x22);
        if (!isPatchAddr) {
          throw new Error(`SysEx file is not a GR-55 patch: ${fileName}`);
        }
        for (let k = 0; k < dt1.data.length; k++) {
          const idx = syxByteIndex(dt1.lsb, dt1.offset + k);
          if (idx !== null && idx < coverage.length) coverage[idx] = 1;
        }
        validFrames++;
        i = end + 1;
      } else {
        i++;
      }
    }
    const isComplete =
      validFrames > 0 &&
      SYX_BLOCK_BASES.every((blk) => {
        for (let k = 0; k < blk.length; k++) {
          if (coverage[blk.dataStart + k] !== 1) return false;
        }
        return true;
      });
    if (!isComplete || fileBytes.length !== GR55_PATCH_SIZE) {
      throw new Error(`Unsupported, incomplete, or corrupted GR-55 .syx file: ${fileName} (${fileBytes.length} bytes)`);
    }
    const patch = patchFromRawSyx(fileBytes, `imp-syx-${Date.now()}`, 'LIB 01');
    return { format: 'syx', fileName, patches: [patch] };
  }

  if (fileBytes.length >= 176) {
    const firstChunkSize = ((fileBytes[162] ?? 0) << 8) + (fileBytes[163] ?? 0);
    if (firstChunkSize >= 1223 && firstChunkSize <= 2048) {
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
  }

  throw new Error(`Unsupported or corrupted file: ${fileName} (${fileBytes.length} bytes)`);
}

/**
 * Serialize a GR55Patch back to a downloadable/sendable 1333-byte .syx file
 * using SYX_BLOCK_BASES via writeSyxByte (no magic byte offsets).
 * When patch.rawSyx is present, rawSyx is treated as the single source of truth:
 * only fields that differ from the decoded rawSyx are written back, guaranteeing
 * 100% byte-for-byte preservation on untouched parameters.
 */
export function exportPatchToSyx(patch: GR55Patch, defaultSyxTemplate: Uint8Array): Uint8Array {
  const hasRaw = Boolean(patch.rawSyx && patch.rawSyx.length >= GR55_PATCH_SIZE);
  const buf = new Uint8Array(hasRaw ? patch.rawSyx! : defaultSyxTemplate);
  const decoded = hasRaw ? patchFromRawSyx(buf, patch.id, patch.bankLabel, patch.userIndex) : null;
  const shouldWrite = <T,>(currVal: T, decodedVal: T): boolean => !hasRaw || currVal !== decodedVal;

  // Patch name at 00:01..10
  const rawName = decodePatchName(buf);
  const nextNameTrimmed = patch.name.trim() || 'Init Patch';
  if (!hasRaw || nextNameTrimmed !== rawName) {
    const paddedName = patch.name.padEnd(16, ' ').slice(0, 16);
    for (let i = 0; i < 16; i++) {
      const code = paddedName.charCodeAt(i);
      writeSyxByte(buf, 0x00, 0x01 + i, code >= 0x20 && code <= 0x7e ? code : 0x20);
    }
  }

  // Pedal / GK (00:*)
  if (!decoded || shouldWrite(patch.pedals.ctlStatus, decoded.pedals.ctlStatus)) writeSyxByte(buf, 0x00, 0x11, patch.pedals.ctlStatus);
  if (!decoded || shouldWrite(patch.pedals.ctlFn, decoded.pedals.ctlFn)) writeSyxByte(buf, 0x00, 0x12, patch.pedals.ctlFn);
  if (!decoded || shouldWrite(patch.pedals.expOffFn, decoded.pedals.expOffFn)) writeSyxByte(buf, 0x00, 0x1f, patch.pedals.expOffFn);
  if (!decoded || shouldWrite(patch.pedals.expOnFn, decoded.pedals.expOnFn)) writeSyxByte(buf, 0x00, 0x36, patch.pedals.expOnFn);
  if (!decoded || shouldWrite(patch.pedals.expSwStatus, decoded.pedals.expSwStatus)) writeSyxByte(buf, 0x00, 0x4d, patch.pedals.expSwStatus);
  if (!decoded || shouldWrite(patch.pedals.expSwFn, decoded.pedals.expSwFn)) writeSyxByte(buf, 0x00, 0x4e, patch.pedals.expSwFn);
  if (!decoded || shouldWrite(patch.pedals.gkVolFn, decoded.pedals.gkVolFn)) writeSyxByte(buf, 0x00, 0x5b, patch.pedals.gkVolFn);
  if (!decoded || shouldWrite(patch.pedals.gkS1Fn, decoded.pedals.gkS1Fn)) writeSyxByte(buf, 0x00, 0x72, patch.pedals.gkS1Fn);
  if (!decoded || shouldWrite(patch.pedals.gkS2Fn, decoded.pedals.gkS2Fn)) writeSyxByte(buf, 0x00, 0x7f, patch.pedals.gkS2Fn);

  // Assigns 1-8 (01:0C..02:23, 19 bytes each)
  for (let idx = 0; idx < Math.min(8, patch.assigns.length); idx++) {
    const asg = patch.assigns[idx];
    const dAsg = decoded?.assigns[idx];
    const changed =
      !dAsg ||
      asg.enabled !== dAsg.enabled ||
      asg.targetIndex !== dAsg.targetIndex ||
      asg.targetMin !== dAsg.targetMin ||
      asg.targetMax !== dAsg.targetMax ||
      asg.source !== dAsg.source ||
      asg.mode !== dAsg.mode ||
      asg.rangeLow !== dAsg.rangeLow ||
      asg.rangeHigh !== dAsg.rangeHigh ||
      asg.intTrigger !== dAsg.intTrigger ||
      asg.intTime !== dAsg.intTime ||
      asg.intCurve !== dAsg.intCurve ||
      asg.waveRate !== dAsg.waveRate ||
      asg.waveForm !== dAsg.waveForm;
    if (!changed) continue;
    const [t0, t1, t2] = encodeNibble3(asg.targetIndex);
    const [mn0, mn1, mn2] = encodeNibble3(asg.targetMin);
    const [mx0, mx1, mx2] = encodeNibble3(asg.targetMax);
    const bytes = [
      asg.enabled ? 1 : 0,
      t0,
      t1,
      t2,
      mn0,
      mn1,
      mn2,
      mx0,
      mx1,
      mx2,
      asg.source,
      asg.mode,
      asg.rangeLow,
      asg.rangeHigh,
      asg.intTrigger,
      asg.intTime,
      asg.intCurve,
      asg.waveRate,
      asg.waveForm,
    ];
    for (let rel = 0; rel < bytes.length; rel++) {
      const [lsb, off] = assignByteAddr(idx, rel);
      writeSyxByte(buf, lsb, off, bytes[rel]);
    }
  }

  // Master / Routing (LSB 02)
  if (!decoded || shouldWrite(patch.gkSet, decoded.gkSet)) writeSyxByte(buf, 0x02, 0x24, patch.gkSet);
  if (!decoded || shouldWrite(patch.guitarOut, decoded.guitarOut)) writeSyxByte(buf, 0x02, 0x25, patch.guitarOut);
  if (!decoded || shouldWrite(patch.structure, decoded.structure)) writeSyxByte(buf, 0x02, 0x2c, patch.structure === 2 ? 1 : 0);
  if (!decoded || shouldWrite(patch.modeling.route, decoded.modeling.route)) writeSyxByte(buf, 0x02, 0x2d, ROUTE_TO_BYTE[patch.modeling.route]);
  if (!decoded || shouldWrite(patch.normalPuRoute, decoded.normalPuRoute)) writeSyxByte(buf, 0x02, 0x2e, ROUTE_TO_BYTE[patch.normalPuRoute]);
  if (!decoded || shouldWrite(patch.patchLevel, decoded.patchLevel)) {
    const [lvlMsb, lvlLsb] = encodeNibblePair(patch.patchLevel);
    writeSyxByte(buf, 0x02, 0x30, lvlMsb);
    writeSyxByte(buf, 0x02, 0x31, lvlLsb);
  }
  if (!decoded || shouldWrite(patch.normalPuEnabled, decoded.normalPuEnabled)) writeSyxByte(buf, 0x02, 0x32, patch.normalPuEnabled ? 0 : 1); // inverted
  if (!decoded || shouldWrite(patch.normalPuLevel, decoded.normalPuLevel)) writeSyxByte(buf, 0x02, 0x33, patch.normalPuLevel);
  if (!decoded || shouldWrite(patch.altTuning.enabled, decoded.altTuning.enabled)) writeSyxByte(buf, 0x02, 0x34, patch.altTuning.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.altTuning.type, decoded.altTuning.type)) writeSyxByte(buf, 0x02, 0x35, patch.altTuning.type);
  for (let i = 0; i < 6; i++) {
    const v = patch.altTuning.userShift[i] ?? 0;
    if (!decoded || v !== (decoded.altTuning.userShift[i] ?? 0)) {
      writeSyxByte(buf, 0x02, 0x36 + i, 0x40 + v);
    }
  }
  if (!decoded || shouldWrite(patch.patchTempo, decoded.patchTempo)) {
    const [tempoMsb, tempoLsb] = encodeNibblePair(patch.patchTempo);
    writeSyxByte(buf, 0x02, 0x3c, tempoMsb);
    writeSyxByte(buf, 0x02, 0x3d, tempoLsb);
  }

  // Sends (bypass)
  if (!decoded || shouldWrite(patch.chorus.sendBypass ?? 0, decoded.chorus.sendBypass ?? 0)) writeSyxByte(buf, 0x02, 0x3e, patch.chorus.sendBypass ?? 0);
  if (!decoded || shouldWrite(patch.delay.sendBypass ?? 0, decoded.delay.sendBypass ?? 0)) writeSyxByte(buf, 0x02, 0x3f, patch.delay.sendBypass ?? 0);
  if (!decoded || shouldWrite(patch.reverb.sendBypass ?? 0, decoded.reverb.sendBypass ?? 0)) writeSyxByte(buf, 0x02, 0x40, patch.reverb.sendBypass ?? 0);

  // MFX (LSB 03)
  if (!decoded || shouldWrite(patch.chorus.sendMfx ?? 0, decoded.chorus.sendMfx ?? 0)) writeSyxByte(buf, 0x03, 0x00, patch.chorus.sendMfx ?? 0);
  if (!decoded || shouldWrite(patch.delay.sendMfx ?? 0, decoded.delay.sendMfx ?? 0)) writeSyxByte(buf, 0x03, 0x01, patch.delay.sendMfx ?? 0);
  if (!decoded || shouldWrite(patch.reverb.sendMfx ?? 0, decoded.reverb.sendMfx ?? 0)) writeSyxByte(buf, 0x03, 0x02, patch.reverb.sendMfx ?? 0);
  if (!decoded || shouldWrite(patch.mfx.enabled, decoded.mfx.enabled)) writeSyxByte(buf, 0x03, 0x04, patch.mfx.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.mfx.type, decoded.mfx.type)) writeSyxByte(buf, 0x03, 0x05, patch.mfx.type);
  if (!decoded || shouldWrite(patch.mfx.level, decoded.mfx.level)) writeSyxByte(buf, 0x03, 0x06, patch.mfx.level);

  // Chorus / Delay / Reverb / EQ (LSB 06)
  if (!decoded || shouldWrite(patch.chorus.enabled, decoded.chorus.enabled)) writeSyxByte(buf, 0x06, 0x00, patch.chorus.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.chorus.type, decoded.chorus.type)) writeSyxByte(buf, 0x06, 0x01, patch.chorus.type);
  if (!decoded || shouldWrite(patch.chorus.param1, decoded.chorus.param1)) writeSyxByte(buf, 0x06, 0x02, patch.chorus.param1);
  if (!decoded || shouldWrite(patch.chorus.param2, decoded.chorus.param2)) writeSyxByte(buf, 0x06, 0x03, patch.chorus.param2);
  if (!decoded || shouldWrite(patch.chorus.level, decoded.chorus.level)) writeSyxByte(buf, 0x06, 0x04, patch.chorus.level);
  if (!decoded || shouldWrite(patch.delay.enabled, decoded.delay.enabled)) writeSyxByte(buf, 0x06, 0x05, patch.delay.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.delay.type, decoded.delay.type)) writeSyxByte(buf, 0x06, 0x06, patch.delay.type);
  if (!decoded || shouldWrite(patch.delay.param1, decoded.delay.param1)) {
    const [dt0, dt1, dt2] = encodeDelayTime3(patch.delay.param1);
    writeSyxByte(buf, 0x06, 0x07, dt0);
    writeSyxByte(buf, 0x06, 0x08, dt1);
    writeSyxByte(buf, 0x06, 0x09, dt2);
  }
  if (!decoded || shouldWrite(patch.delay.param2, decoded.delay.param2)) writeSyxByte(buf, 0x06, 0x0a, patch.delay.param2);
  if (!decoded || shouldWrite(patch.delay.level, decoded.delay.level)) writeSyxByte(buf, 0x06, 0x0b, patch.delay.level);
  if (!decoded || shouldWrite(patch.reverb.enabled, decoded.reverb.enabled)) writeSyxByte(buf, 0x06, 0x0c, patch.reverb.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.reverb.type, decoded.reverb.type)) writeSyxByte(buf, 0x06, 0x0d, patch.reverb.type);
  if (!decoded || shouldWrite(patch.reverb.param1, decoded.reverb.param1)) writeSyxByte(buf, 0x06, 0x0e, patch.reverb.param1);
  if (!decoded || shouldWrite(patch.reverb.param2, decoded.reverb.param2)) writeSyxByte(buf, 0x06, 0x0f, patch.reverb.param2);
  if (!decoded || shouldWrite(patch.reverb.level, decoded.reverb.level)) writeSyxByte(buf, 0x06, 0x10, patch.reverb.level);
  if (!decoded || shouldWrite(patch.eq.enabled, decoded.eq.enabled)) writeSyxByte(buf, 0x06, 0x11, patch.eq.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.eq.lowCut, decoded.eq.lowCut)) writeSyxByte(buf, 0x06, 0x12, patch.eq.lowCut);
  if (!decoded || shouldWrite(patch.eq.lowGain, decoded.eq.lowGain)) writeSyxByte(buf, 0x06, 0x13, patch.eq.lowGain + 20);
  if (!decoded || shouldWrite(patch.eq.lowMidFreq, decoded.eq.lowMidFreq)) writeSyxByte(buf, 0x06, 0x14, patch.eq.lowMidFreq);
  if (!decoded || shouldWrite(patch.eq.lowMidQ, decoded.eq.lowMidQ)) writeSyxByte(buf, 0x06, 0x15, patch.eq.lowMidQ);
  if (!decoded || shouldWrite(patch.eq.lowMidGain, decoded.eq.lowMidGain)) writeSyxByte(buf, 0x06, 0x16, patch.eq.lowMidGain + 20);
  if (!decoded || shouldWrite(patch.eq.highMidFreq, decoded.eq.highMidFreq)) writeSyxByte(buf, 0x06, 0x17, patch.eq.highMidFreq);
  if (!decoded || shouldWrite(patch.eq.highMidQ, decoded.eq.highMidQ)) writeSyxByte(buf, 0x06, 0x18, patch.eq.highMidQ);
  if (!decoded || shouldWrite(patch.eq.highMidGain, decoded.eq.highMidGain)) writeSyxByte(buf, 0x06, 0x19, patch.eq.highMidGain + 20);
  if (!decoded || shouldWrite(patch.eq.highCut, decoded.eq.highCut)) writeSyxByte(buf, 0x06, 0x1a, patch.eq.highCut);
  if (!decoded || shouldWrite(patch.eq.highGain, decoded.eq.highGain)) writeSyxByte(buf, 0x06, 0x1b, patch.eq.highGain + 20);
  if (!decoded || shouldWrite(patch.eq.level, decoded.eq.level)) writeSyxByte(buf, 0x06, 0x1c, patch.eq.level + 20);
  if (!decoded || shouldWrite(patch.eq.character, decoded.eq.character)) writeSyxByte(buf, 0x06, 0x1d, patch.eq.character);

  // AMP / MOD / NS (LSB 07)
  if (!decoded || shouldWrite(patch.amp.enabled, decoded.amp.enabled)) writeSyxByte(buf, 0x07, 0x00, patch.amp.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.amp.type, decoded.amp.type)) writeSyxByte(buf, 0x07, 0x01, patch.amp.type);
  if (!decoded || shouldWrite(patch.amp.gain, decoded.amp.gain)) writeSyxByte(buf, 0x07, 0x02, patch.amp.gain);
  if (!decoded || shouldWrite(patch.amp.level, decoded.amp.level)) writeSyxByte(buf, 0x07, 0x03, patch.amp.level);
  if (!decoded || shouldWrite(patch.amp.gainSw, decoded.amp.gainSw)) writeSyxByte(buf, 0x07, 0x04, patch.amp.gainSw);
  if (!decoded || shouldWrite(patch.amp.solo, decoded.amp.solo)) writeSyxByte(buf, 0x07, 0x05, patch.amp.solo ? 1 : 0);
  if (!decoded || shouldWrite(patch.amp.soloLevel, decoded.amp.soloLevel)) writeSyxByte(buf, 0x07, 0x06, patch.amp.soloLevel);
  if (!decoded || shouldWrite(patch.amp.bass, decoded.amp.bass)) writeSyxByte(buf, 0x07, 0x07, patch.amp.bass);
  if (!decoded || shouldWrite(patch.amp.middle, decoded.amp.middle)) writeSyxByte(buf, 0x07, 0x08, patch.amp.middle);
  if (!decoded || shouldWrite(patch.amp.treble, decoded.amp.treble)) writeSyxByte(buf, 0x07, 0x09, patch.amp.treble);
  if (!decoded || shouldWrite(patch.amp.presence, decoded.amp.presence)) writeSyxByte(buf, 0x07, 0x0a, patch.amp.presence);
  if (!decoded || shouldWrite(patch.amp.bright, decoded.amp.bright)) writeSyxByte(buf, 0x07, 0x0b, patch.amp.bright ? 1 : 0);
  if (!decoded || shouldWrite(patch.amp.cabinet, decoded.amp.cabinet)) writeSyxByte(buf, 0x07, 0x0c, patch.amp.cabinet);
  if (!decoded || shouldWrite(patch.amp.micType, decoded.amp.micType)) writeSyxByte(buf, 0x07, 0x0d, patch.amp.micType);
  if (!decoded || shouldWrite(patch.amp.micDistance, decoded.amp.micDistance)) writeSyxByte(buf, 0x07, 0x0e, patch.amp.micDistance);
  if (!decoded || shouldWrite(patch.amp.micPosition, decoded.amp.micPosition)) writeSyxByte(buf, 0x07, 0x0f, patch.amp.micPosition);
  if (!decoded || shouldWrite(patch.amp.micLevel, decoded.amp.micLevel)) writeSyxByte(buf, 0x07, 0x10, patch.amp.micLevel);
  if (!decoded || shouldWrite(patch.chorus.sendMod ?? 0, decoded.chorus.sendMod ?? 0)) writeSyxByte(buf, 0x07, 0x11, patch.chorus.sendMod ?? 0);
  if (!decoded || shouldWrite(patch.delay.sendMod ?? 0, decoded.delay.sendMod ?? 0)) writeSyxByte(buf, 0x07, 0x12, patch.delay.sendMod ?? 0);
  if (!decoded || shouldWrite(patch.reverb.sendMod ?? 0, decoded.reverb.sendMod ?? 0)) writeSyxByte(buf, 0x07, 0x13, patch.reverb.sendMod ?? 0);
  if (!decoded || shouldWrite(patch.mod.enabled, decoded.mod.enabled)) writeSyxByte(buf, 0x07, 0x15, patch.mod.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.mod.type, decoded.mod.type)) writeSyxByte(buf, 0x07, 0x16, patch.mod.type);
  if (!decoded || shouldWrite(patch.mod.level, decoded.mod.level)) writeSyxByte(buf, 0x07, 0x17, patch.mod.level);
  if (!decoded || shouldWrite(patch.mod.ns.enabled, decoded.mod.ns.enabled)) writeSyxByte(buf, 0x07, 0x5a, patch.mod.ns.enabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.mod.ns.threshold, decoded.mod.ns.threshold)) writeSyxByte(buf, 0x07, 0x5b, patch.mod.ns.threshold);
  if (!decoded || shouldWrite(patch.mod.ns.release, decoded.mod.ns.release)) writeSyxByte(buf, 0x07, 0x5c, patch.mod.ns.release);

  // Modeling (LSB 10 — zero-based pitch center 0x18=24 for semitones, 0x32=50 for fine cents)
  const modCat = patch.modeling.category & 0x7f;
  const modTypeOffset = modCat === 0 ? 0x01 : modCat === 1 ? 0x02 : modCat === 2 ? 0x03 : 0x04;
  if (!decoded || shouldWrite(patch.modeling.category, decoded.modeling.category)) {
    writeSyxByte(buf, 0x10, 0x00, modCat);
  }
  if (!decoded || shouldWrite(patch.modeling.category, decoded.modeling.category) || shouldWrite(patch.modeling.type, decoded.modeling.type)) {
    writeSyxByte(buf, 0x10, modTypeOffset, patch.modeling.type);
  }
  if (!decoded || shouldWrite(patch.modeling.level, decoded.modeling.level)) writeSyxByte(buf, 0x10, 0x09, patch.modeling.level);
  if (!decoded || shouldWrite(patch.modeling.enabled, decoded.modeling.enabled)) writeSyxByte(buf, 0x10, 0x0a, patch.modeling.enabled ? 0 : 1); // inverted
  for (let i = 0; i < 6; i++) {
    const v = patch.modeling.stringLevels[i] ?? 100;
    if (!decoded || v !== (decoded.modeling.stringLevels[i] ?? 100)) {
      writeSyxByte(buf, 0x10, 0x0b + i, v);
    }
  }
  for (let i = 0; i < 6; i++) {
    const shift = patch.modeling.stringPitchShift?.[i] ?? (i === 0 ? patch.modeling.pitchShift : 0);
    const dShift = decoded?.modeling.stringPitchShift?.[i] ?? 0;
    if (!decoded || shift !== dShift) {
      writeSyxByte(buf, 0x10, 0x11 + i * 2, 0x18 + shift);
    }
    const fine = patch.modeling.stringPitchFine?.[i] ?? (i === 0 ? patch.modeling.pitchFine : 0);
    const dFine = decoded?.modeling.stringPitchFine?.[i] ?? 0;
    if (!decoded || fine !== dFine) {
      writeSyxByte(buf, 0x10, 0x12 + i * 2, 0x32 + fine);
    }
  }
  if (!decoded || shouldWrite(patch.modeling.twelveStrEnabled, decoded.modeling.twelveStrEnabled)) writeSyxByte(buf, 0x10, 0x1d, patch.modeling.twelveStrEnabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.modeling.twelveStrDirect, decoded.modeling.twelveStrDirect)) writeSyxByte(buf, 0x10, 0x1e, patch.modeling.twelveStrDirect);
  for (let i = 0; i < 6; i++) {
    const sh = patch.modeling.twelveStrShift[i] ?? 0;
    if (!decoded || sh !== (decoded.modeling.twelveStrShift[i] ?? 0)) {
      writeSyxByte(buf, 0x10, 0x1f + i * 2, 0x18 + sh);
    }
    const fi = patch.modeling.twelveStrFine[i] ?? 0;
    if (!decoded || fi !== (decoded.modeling.twelveStrFine[i] ?? 0)) {
      writeSyxByte(buf, 0x10, 0x20 + i * 2, 0x32 + fi);
    }
  }
  if (!decoded || shouldWrite(patch.modeling.nsEnabled, decoded.modeling.nsEnabled)) writeSyxByte(buf, 0x10, 0x2b, patch.modeling.nsEnabled ? 1 : 0);
  if (!decoded || shouldWrite(patch.modeling.nsThreshold, decoded.modeling.nsThreshold)) writeSyxByte(buf, 0x10, 0x2c, patch.modeling.nsThreshold);
  if (!decoded || shouldWrite(patch.modeling.nsRelease, decoded.modeling.nsRelease)) writeSyxByte(buf, 0x10, 0x2d, patch.modeling.nsRelease);

  // PCM 1 & PCM 2 (LSB 20 / 21)
  for (const [lsb, ch, dCh] of [
    [0x20, patch.pcm1, decoded?.pcm1],
    [0x21, patch.pcm2, decoded?.pcm2],
  ] as const) {
    if (!dCh || ch.toneIndex !== dCh.toneIndex) {
      writeSyxByte(buf, lsb, 0x01, Math.floor(ch.toneIndex / 128));
      writeSyxByte(buf, lsb, 0x02, ch.toneIndex % 128);
    }
    if (!dCh || ch.enabled !== dCh.enabled) writeSyxByte(buf, lsb, 0x03, ch.enabled ? 0 : 1); // inverted
    if (!dCh || ch.level !== dCh.level) writeSyxByte(buf, lsb, 0x04, ui100ToMidi127(ch.level));
    if (!dCh || ch.octave !== dCh.octave) writeSyxByte(buf, lsb, 0x05, 0x40 + ch.octave);
    if (!dCh || ch.chromatic !== dCh.chromatic) writeSyxByte(buf, lsb, 0x06, ch.chromatic ? 1 : 0);
    if (!dCh || ch.legato !== dCh.legato) writeSyxByte(buf, lsb, 0x07, ch.legato ? 1 : 0);
    if (!dCh || ch.nuance !== dCh.nuance) writeSyxByte(buf, lsb, 0x08, ch.nuance ? 1 : 0);
    if (!dCh || ch.pan !== dCh.pan) writeSyxByte(buf, lsb, 0x09, uiPanToMidi127(ch.pan));
    if (!dCh || ch.pitchShift !== dCh.pitchShift) writeSyxByte(buf, lsb, 0x0a, 0x40 + ch.pitchShift);
    if (!dCh || ch.pitchFine !== dCh.pitchFine) writeSyxByte(buf, lsb, 0x0b, 0x40 + ch.pitchFine);
    if (!dCh || ch.portamentoSw !== dCh.portamentoSw) writeSyxByte(buf, lsb, 0x0c, ch.portamentoSw);
    if (!dCh || ch.portamentoTime !== dCh.portamentoTime) {
      const [ptMsb, ptLsb] = encodeNibblePair(ch.portamentoTime);
      writeSyxByte(buf, lsb, 0x0d, ptMsb);
      writeSyxByte(buf, lsb, 0x0e, ptLsb);
    }
    for (let i = 0; i < 6; i++) {
      const sl = ch.stringLevels[i] ?? 100;
      if (!dCh || sl !== (dCh.stringLevels[i] ?? 100)) {
        writeSyxByte(buf, lsb, 0x10 + i, ui100ToMidi127(sl));
      }
    }
    if (!dCh || ch.route !== dCh.route) writeSyxByte(buf, lsb, 0x16, ROUTE_TO_BYTE[ch.route]);
  }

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
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
