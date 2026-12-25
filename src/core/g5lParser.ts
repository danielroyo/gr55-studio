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
  GR55Patch,
  patchFromRawSyx,
  ROUTE_TO_BYTE,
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

  if (
    fileBytes.length === GR55_PATCH_SIZE ||
    (lower.endsWith('.syx') && fileBytes[0] === 0xf0 && fileBytes[1] === 0x41)
  ) {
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
 */
export function exportPatchToSyx(patch: GR55Patch, defaultSyxTemplate: Uint8Array): Uint8Array {
  const buf = new Uint8Array(
    patch.rawSyx && patch.rawSyx.length >= GR55_PATCH_SIZE ? patch.rawSyx : defaultSyxTemplate
  );

  // Patch name at 00:01..10
  const paddedName = patch.name.padEnd(16, ' ').slice(0, 16);
  for (let i = 0; i < 16; i++) {
    const code = paddedName.charCodeAt(i);
    writeSyxByte(buf, 0x00, 0x01 + i, code >= 0x20 && code <= 0x7e ? code : 0x20);
  }

  // Pedal / GK (00:*)
  writeSyxByte(buf, 0x00, 0x11, patch.pedals.ctlStatus);
  writeSyxByte(buf, 0x00, 0x12, patch.pedals.ctlFn);
  writeSyxByte(buf, 0x00, 0x1f, patch.pedals.expOffFn);
  writeSyxByte(buf, 0x00, 0x36, patch.pedals.expOnFn);
  writeSyxByte(buf, 0x00, 0x4d, patch.pedals.expSwStatus);
  writeSyxByte(buf, 0x00, 0x4e, patch.pedals.expSwFn);
  writeSyxByte(buf, 0x00, 0x5b, patch.pedals.gkVolFn);
  writeSyxByte(buf, 0x00, 0x72, patch.pedals.gkS1Fn);
  writeSyxByte(buf, 0x00, 0x7f, patch.pedals.gkS2Fn);

  // Assigns 1-8 (01:0C..02:23, 19 bytes each)
  for (let idx = 0; idx < Math.min(8, patch.assigns.length); idx++) {
    const asg = patch.assigns[idx];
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
  writeSyxByte(buf, 0x02, 0x24, patch.gkSet);
  writeSyxByte(buf, 0x02, 0x25, patch.guitarOut);
  writeSyxByte(buf, 0x02, 0x2c, patch.structure === 2 ? 1 : 0);
  writeSyxByte(buf, 0x02, 0x2d, ROUTE_TO_BYTE[patch.modeling.route]);
  writeSyxByte(buf, 0x02, 0x2e, ROUTE_TO_BYTE[patch.normalPuRoute]);
  const [lvlMsb, lvlLsb] = encodeNibblePair(patch.patchLevel);
  writeSyxByte(buf, 0x02, 0x30, lvlMsb);
  writeSyxByte(buf, 0x02, 0x31, lvlLsb);
  writeSyxByte(buf, 0x02, 0x32, patch.normalPuEnabled ? 0 : 1); // inverted
  writeSyxByte(buf, 0x02, 0x33, patch.normalPuLevel);
  writeSyxByte(buf, 0x02, 0x34, patch.altTuning.enabled ? 1 : 0);
  writeSyxByte(buf, 0x02, 0x35, patch.altTuning.type);
  for (let i = 0; i < 6; i++) {
    writeSyxByte(buf, 0x02, 0x36 + i, 0x40 + (patch.altTuning.userShift[i] ?? 0));
  }
  const [tempoMsb, tempoLsb] = encodeNibblePair(patch.patchTempo);
  writeSyxByte(buf, 0x02, 0x3c, tempoMsb);
  writeSyxByte(buf, 0x02, 0x3d, tempoLsb);

  // Sends (bypass)
  writeSyxByte(buf, 0x02, 0x3e, patch.chorus.sendBypass ?? 0);
  writeSyxByte(buf, 0x02, 0x3f, patch.delay.sendBypass ?? 0);
  writeSyxByte(buf, 0x02, 0x40, patch.reverb.sendBypass ?? 0);

  // MFX (LSB 03)
  writeSyxByte(buf, 0x03, 0x00, patch.chorus.sendMfx ?? 0);
  writeSyxByte(buf, 0x03, 0x01, patch.delay.sendMfx ?? 0);
  writeSyxByte(buf, 0x03, 0x02, patch.reverb.sendMfx ?? 0);
  writeSyxByte(buf, 0x03, 0x04, patch.mfx.enabled ? 1 : 0);
  writeSyxByte(buf, 0x03, 0x05, patch.mfx.type);
  writeSyxByte(buf, 0x03, 0x06, patch.mfx.level);

  // Chorus / Delay / Reverb / EQ (LSB 06)
  writeSyxByte(buf, 0x06, 0x00, patch.chorus.enabled ? 1 : 0);
  writeSyxByte(buf, 0x06, 0x01, patch.chorus.type);
  writeSyxByte(buf, 0x06, 0x02, patch.chorus.param1);
  writeSyxByte(buf, 0x06, 0x03, patch.chorus.param2);
  writeSyxByte(buf, 0x06, 0x04, patch.chorus.level);
  writeSyxByte(buf, 0x06, 0x05, patch.delay.enabled ? 1 : 0);
  writeSyxByte(buf, 0x06, 0x06, patch.delay.type);
  const [dt0, dt1, dt2] = encodeDelayTime3(patch.delay.param1);
  writeSyxByte(buf, 0x06, 0x07, dt0);
  writeSyxByte(buf, 0x06, 0x08, dt1);
  writeSyxByte(buf, 0x06, 0x09, dt2);
  writeSyxByte(buf, 0x06, 0x0a, patch.delay.param2);
  writeSyxByte(buf, 0x06, 0x0b, patch.delay.level);
  writeSyxByte(buf, 0x06, 0x0c, patch.reverb.enabled ? 1 : 0);
  writeSyxByte(buf, 0x06, 0x0d, patch.reverb.type);
  writeSyxByte(buf, 0x06, 0x0e, patch.reverb.param1);
  writeSyxByte(buf, 0x06, 0x0f, patch.reverb.param2);
  writeSyxByte(buf, 0x06, 0x10, patch.reverb.level);
  writeSyxByte(buf, 0x06, 0x11, patch.eq.enabled ? 1 : 0);
  writeSyxByte(buf, 0x06, 0x12, patch.eq.lowCut);
  writeSyxByte(buf, 0x06, 0x13, patch.eq.lowGain + 20);
  writeSyxByte(buf, 0x06, 0x14, patch.eq.lowMidFreq);
  writeSyxByte(buf, 0x06, 0x15, patch.eq.lowMidQ);
  writeSyxByte(buf, 0x06, 0x16, patch.eq.lowMidGain + 20);
  writeSyxByte(buf, 0x06, 0x17, patch.eq.highMidFreq);
  writeSyxByte(buf, 0x06, 0x18, patch.eq.highMidQ);
  writeSyxByte(buf, 0x06, 0x19, patch.eq.highMidGain + 20);
  writeSyxByte(buf, 0x06, 0x1a, patch.eq.highCut);
  writeSyxByte(buf, 0x06, 0x1b, patch.eq.highGain + 20);
  writeSyxByte(buf, 0x06, 0x1c, patch.eq.level + 20);
  writeSyxByte(buf, 0x06, 0x1d, patch.eq.character);

  // AMP / MOD / NS (LSB 07)
  writeSyxByte(buf, 0x07, 0x00, patch.amp.enabled ? 1 : 0);
  writeSyxByte(buf, 0x07, 0x01, patch.amp.type);
  writeSyxByte(buf, 0x07, 0x02, patch.amp.gain);
  writeSyxByte(buf, 0x07, 0x03, patch.amp.level);
  writeSyxByte(buf, 0x07, 0x04, patch.amp.gainSw);
  writeSyxByte(buf, 0x07, 0x05, patch.amp.solo ? 1 : 0);
  writeSyxByte(buf, 0x07, 0x06, patch.amp.soloLevel);
  writeSyxByte(buf, 0x07, 0x07, patch.amp.bass);
  writeSyxByte(buf, 0x07, 0x08, patch.amp.middle);
  writeSyxByte(buf, 0x07, 0x09, patch.amp.treble);
  writeSyxByte(buf, 0x07, 0x0a, patch.amp.presence);
  writeSyxByte(buf, 0x07, 0x0b, patch.amp.bright ? 1 : 0);
  writeSyxByte(buf, 0x07, 0x0c, patch.amp.cabinet);
  writeSyxByte(buf, 0x07, 0x0d, patch.amp.micType);
  writeSyxByte(buf, 0x07, 0x0e, patch.amp.micDistance);
  writeSyxByte(buf, 0x07, 0x0f, patch.amp.micPosition);
  writeSyxByte(buf, 0x07, 0x10, patch.amp.micLevel);
  writeSyxByte(buf, 0x07, 0x11, patch.chorus.sendMod ?? 0);
  writeSyxByte(buf, 0x07, 0x12, patch.delay.sendMod ?? 0);
  writeSyxByte(buf, 0x07, 0x13, patch.reverb.sendMod ?? 0);
  writeSyxByte(buf, 0x07, 0x15, patch.mod.enabled ? 1 : 0);
  writeSyxByte(buf, 0x07, 0x16, patch.mod.type);
  writeSyxByte(buf, 0x07, 0x17, patch.mod.level);
  writeSyxByte(buf, 0x07, 0x5a, patch.mod.ns.enabled ? 1 : 0);
  writeSyxByte(buf, 0x07, 0x5b, patch.mod.ns.threshold);
  writeSyxByte(buf, 0x07, 0x5c, patch.mod.ns.release);

  // Modeling (LSB 10)
  const modCat = patch.modeling.category & 0x7f;
  const modTypeOffset = modCat === 0 ? 0x01 : modCat === 1 ? 0x02 : modCat === 2 ? 0x03 : 0x04;
  writeSyxByte(buf, 0x10, 0x00, modCat);
  writeSyxByte(buf, 0x10, modTypeOffset, patch.modeling.type);
  writeSyxByte(buf, 0x10, 0x09, patch.modeling.level);
  writeSyxByte(buf, 0x10, 0x0a, patch.modeling.enabled ? 0 : 1); // inverted
  for (let i = 0; i < 6; i++) {
    writeSyxByte(buf, 0x10, 0x0b + i, patch.modeling.stringLevels[i] ?? 100);
  }
  writeSyxByte(buf, 0x10, 0x11, 0x40 + patch.modeling.pitchShift);
  writeSyxByte(buf, 0x10, 0x12, 0x40 + patch.modeling.pitchFine);
  writeSyxByte(buf, 0x10, 0x1d, patch.modeling.twelveStrEnabled ? 1 : 0);
  writeSyxByte(buf, 0x10, 0x1e, patch.modeling.twelveStrDirect);
  for (let i = 0; i < 6; i++) {
    writeSyxByte(buf, 0x10, 0x1f + i * 2, 0x40 + (patch.modeling.twelveStrShift[i] ?? 0));
    writeSyxByte(buf, 0x10, 0x20 + i * 2, 0x40 + (patch.modeling.twelveStrFine[i] ?? 0));
  }
  writeSyxByte(buf, 0x10, 0x2b, patch.modeling.nsEnabled ? 1 : 0);
  writeSyxByte(buf, 0x10, 0x2c, patch.modeling.nsThreshold);
  writeSyxByte(buf, 0x10, 0x2d, patch.modeling.nsRelease);

  // PCM 1 & PCM 2 (LSB 20 / 21)
  for (const [lsb, ch] of [
    [0x20, patch.pcm1],
    [0x21, patch.pcm2],
  ] as const) {
    writeSyxByte(buf, lsb, 0x01, Math.floor(ch.toneIndex / 128));
    writeSyxByte(buf, lsb, 0x02, ch.toneIndex % 128);
    writeSyxByte(buf, lsb, 0x03, ch.enabled ? 0 : 1); // inverted
    writeSyxByte(buf, lsb, 0x04, ui100ToMidi127(ch.level));
    writeSyxByte(buf, lsb, 0x05, 0x40 + ch.octave);
    writeSyxByte(buf, lsb, 0x06, ch.chromatic ? 1 : 0);
    writeSyxByte(buf, lsb, 0x07, ch.legato ? 1 : 0);
    writeSyxByte(buf, lsb, 0x08, ch.nuance ? 1 : 0);
    writeSyxByte(buf, lsb, 0x09, uiPanToMidi127(ch.pan));
    writeSyxByte(buf, lsb, 0x0a, 0x40 + ch.pitchShift);
    writeSyxByte(buf, lsb, 0x0b, 0x40 + ch.pitchFine);
    writeSyxByte(buf, lsb, 0x0c, ch.portamentoSw);
    writeSyxByte(buf, lsb, 0x0d, ch.portamentoTime);
    for (let i = 0; i < 6; i++) {
      writeSyxByte(buf, lsb, 0x10 + i, ui100ToMidi127(ch.stringLevels[i] ?? 100));
    }
    writeSyxByte(buf, lsb, 0x16, ROUTE_TO_BYTE[ch.route]);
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
