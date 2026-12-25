/**
 * Domain model, enums, defaults, and pure SysEx parsers for the Roland GR-55
 * System Global area (`02 00 <lsb> <offset>`).
 *
 * Pure module: no React or Web MIDI dependencies.
 */

import {
  buildPatchChangeMessage,
  buildSystem2Dt1Message,
  decode7BitPair,
  decodeNibblePair,
  encodeNibblePair,
  parseIncomingDt1,
} from './sysex';

export const SYSTEM_BLOCK_SIZES: Readonly<Record<number, number>> = {
  0x00: 39,
  0x02: 128,
  0x03: 5,
  0x04: 83,
  0x05: 83,
  0x06: 83,
  0x07: 83,
  0x08: 83,
  0x09: 83,
  0x0a: 83,
  0x0b: 83,
  0x0c: 83,
  0x0d: 83,
};

export const OUTPUT_SELECT_OPTIONS = [
  'LINE/PHONES',
  'JC-120',
  'SMALL',
  'COMBO',
  'STACK',
  'JC-120 RETURN',
  'COMBO RETURN',
  'STACK RETURN',
  'B-AMP W/ TWEETER',
  'B-AMP NO TWEETER',
] as const;

export const GUITAR_OUT_SYSTEM_OPTIONS = [
  'PATCH',
  'OFF',
  'NORMAL PU',
  'MODELING',
  'BOTH',
] as const;

/**
 * 64-entry CC# table matching GR-55 System MIDI byte encoding:
 * 0 = OFF, 1..31 = CC#01..CC#31, 32..63 = CC#64..CC#95.
 */
export const CC_NUMBER_OPTIONS: readonly string[] = [
  'OFF',
  ...Array.from({ length: 31 }, (_, i) => `CC#${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 32 }, (_, i) => `CC#${i + 64}`),
];

export const SYSTEM_CTL_FUNCTIONS = [
  'OFF',
  'PATCH SETTING',
  'HOLD',
  'TAP TEMPO',
  'TONE SW',
  'AMP SW',
  'MOD SW',
  'MFX SW',
  'DELAY SW',
  'REVERB SW',
  'CHORUS SW',
  'SOUND STYLE INC',
  'SOUND STYLE DEC',
  'BANK INC',
  'BANK DEC',
  'PATCH INC',
  'PATCH DEC',
  'AUDIO PLAY/STOP',
  'AUDIO SONG INC',
  'AUDIO SONG DEC',
  'AUDIO PLAYER SW',
  'V-LINK SW',
] as const;

export const SYSTEM_SW_FUNCTIONS = [
  'OFF',
  'PATCH SETTING',
  'TAP TEMPO',
  'TONE SW',
  'AMP SW',
  'MOD SW',
  'MFX SW',
  'DELAY SW',
  'REVERB SW',
  'CHORUS SW',
  'SOUND STYLE INC',
  'SOUND STYLE DEC',
  'BANK INC',
  'BANK DEC',
  'PATCH INC',
  'PATCH DEC',
  'AUDIO PLAY/STOP',
  'AUDIO SONG INC',
  'AUDIO SONG DEC',
  'AUDIO PLAYER SW',
  'V-LINK SW',
] as const;

export const SYSTEM_EXP_FUNCTIONS = [
  'OFF',
  'PATCH SETTING',
  'PATCH VOLUME',
  'TONE VOLUME',
  'PITCH BEND',
  'MODULATION',
  'CROSS FADER',
  'DELAY LEVEL',
  'REVERB LEVEL',
  'CHORUS LEVEL',
  'MOD CONTROL',
] as const;

export const GK_PU_TYPES = [
  'GK-3',
  'GK-2A',
  'PIEZO',
  'PIEZO F',
  'PIEZO G',
  'PIEZO L',
  'PIEZO R',
] as const;

export const GK_SCALE_PRESETS = {
  ST: 162, // ST (648 mm)
  LP: 161, // LP (628 mm)
} as const;

export function formatScaleLabel(raw: number): string {
  if (raw === 162) return 'ST (648 mm)';
  if (raw === 161) return 'LP (628 mm)';
  const mm = Math.max(500, Math.min(660, 500 + raw));
  return `${mm} mm`;
}

// ---------------------------------------------------------------------------
// Segregated Interfaces (ISP)
// ---------------------------------------------------------------------------

export interface SystemSetupState {
  gkSetSelect: number; // 0..9 (GK Set 1..10)
  outputSelect: number; // 0..9
  assignHold: boolean;
  guitarOutSource: number; // 0=PATCH, 1=OFF, 2=NORMAL PU, 3=MODELING, 4=BOTH
  masterTune: number; // 435..445 Hz
  tunerMute: boolean;
  directMonitor: boolean;
  audioPlayerLevel: number; // 0..200
  usbInLevel: number; // 0..200
  usbOutLevel: number; // 0..200
}

export interface SystemMidiState {
  patchChannel: number; // 1..16
  pcRxSwitch: boolean;
  pcTxSwitch: boolean;
  vLinkTxChannel: number; // 1..16
  midiMapSelect: number; // 0=FIX, 1=PROG
  gtrMidiSwitch: boolean;
  gtrMidiMode: number; // 0=MONO, 1=POLY
  chromatic: boolean;
  stringChannel: number; // 1..11
  dataThin: boolean;
  ctlCc: number; // 0..63 index into CC_NUMBER_OPTIONS
  expCc: number;
  expBendRange: number; // -24..+24
  gkVolCc: number;
  gkS1Cc: number;
  gkS2Cc: number;
}

export interface GkSetData {
  index: number; // 0..9
  name: string; // up to 8 ASCII chars
  puType: number; // 0..6
  scaleRaw: number; // 0..162
  puPhase: number; // 0=NORMAL, 1=INVERSE
  puDirection: number; // 0=NORMAL, 1=REVERSE
  s1s2Position: number; // 0=NORMAL, 1=REVERSE
  normPuGain: number; // -20..+20 dB
  piezoLow: number; // -10..+10 dB
  piezoHigh: number; // -10..+10 dB
  distances: number[]; // 6 strings, 10.0..30.0 mm (step 0.5)
  sensitivities: number[]; // 6 strings, 0..100
  playFeel: number; // 1..5
  lowVelCut: number; // 0..10
  velDynamics: number; // 1..10
  nuanceDynamics: number; // 0..10
  nuanceTrim: number; // 0..10
  downTuneShift: number; // 0..-5
}

export interface SystemOverrideInfo {
  guitarOutOverride: string | null;
  pedals: {
    ctl?: string;
    exp?: string;
    expOn?: string;
    expSw?: string;
    gkVol?: string;
    gkS1?: string;
    gkS2?: string;
  };
  gkSetNames: string[];
}

export interface GR55SystemState {
  rawBlocks: Record<number, Uint8Array>;
  loadedBlocks: number[];
  coreLoaded: boolean;
  gkSetsLoaded: boolean;
}

// ---------------------------------------------------------------------------
// Defaults & Byte Helpers
// ---------------------------------------------------------------------------

export function readSystemByte(
  rawBlocks: Record<number, Uint8Array>,
  lsb: number,
  offset: number,
  fallback = 0
): number {
  const block = rawBlocks[lsb];
  if (!block || offset < 0 || offset >= block.length) return fallback;
  return block[offset];
}

function writeAsciiName(buf: Uint8Array, offset: number, name: string, len: number): void {
  const clean = name.slice(0, len).padEnd(len, ' ');
  for (let i = 0; i < len; i++) {
    const code = clean.charCodeAt(i);
    buf[offset + i] = code >= 0x20 && code <= 0x7d ? code : 0x20;
  }
}

function readAsciiName(buf: Uint8Array, offset: number, len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    const code = buf[offset + i] ?? 0x20;
    out += code >= 0x20 && code <= 0x7d ? String.fromCharCode(code) : ' ';
  }
  return out.trimEnd();
}

export function createDefaultSystemState(): GR55SystemState {
  const b00 = new Uint8Array(SYSTEM_BLOCK_SIZES[0x00]);
  b00[0x00] = 0x00; // GK Set 1
  b00[0x01] = 0x00; // Line / Phones
  b00[0x02] = 0x01; // Assign Hold ON
  b00[0x03] = 0x00; // MIDI Ch 1
  b00[0x04] = 0x01; // PC RX ON
  b00[0x05] = 0x01; // PC TX ON
  b00[0x06] = 0x0f; // V-Link TX Ch 16
  b00[0x07] = 0x00; // GTR->MIDI OFF
  b00[0x08] = 0x01; // POLY
  b00[0x0e] = 0x18; // EXP Bend Range 0
  b00[0x15] = 0x01; // Direct Monitor ON
  b00[0x16] = 0x00; // Guitar Out: PATCH
  b00[0x17] = 0x05; // Master Tune 440 Hz
  b00[0x18] = 0x01; // Tuner Mute ON
  b00[0x1b] = 0x00;
  b00[0x1c] = 0x64; // Audio Player Level 100
  b00[0x1d] = 0x00;
  b00[0x1e] = 0x64; // USB In Level 100
  b00[0x1f] = 0x00;
  b00[0x20] = 0x64; // USB Out Level 100

  const b02 = new Uint8Array(SYSTEM_BLOCK_SIZES[0x02]);
  // Default all global pedals/switches to PATCH SETTING (0x01)
  b02[0x00] = 0x01; // CTL
  b02[0x0d] = 0x01; // EXP
  b02[0x24] = 0x01; // EXP ON
  b02[0x3b] = 0x01; // EXP SW
  b02[0x48] = 0x01; // GK VOL
  b02[0x5f] = 0x01; // GK S1
  b02[0x6c] = 0x01; // GK S2
  // Sensible max defaults for EXP/EXP ON/GK VOL sub-params
  for (const base of [0x0e, 0x25, 0x49]) {
    b02[base + 4] = 0x18; // Pitch Bend Depth 0
    b02[base + 9] = 0x7f; // Modulation Max
    b02[base + 17] = 0x64; // Delay Max
    b02[base + 19] = 0x64; // Reverb Max
    b02[base + 21] = 0x64; // Chorus Max
  }
  b02[0x7a] = 0x64; // EXP Mod Ctrl Max
  b02[0x7c] = 0x64; // EXP ON Mod Ctrl Max
  b02[0x7e] = 0x64; // GK VOL Mod Ctrl Max

  const b03 = new Uint8Array(SYSTEM_BLOCK_SIZES[0x03]);

  const rawBlocks: Record<number, Uint8Array> = {
    0x00: b00,
    0x02: b02,
    0x03: b03,
  };

  const [scaleMsb, scaleLsb] = encodeNibblePair(GK_SCALE_PRESETS.ST); // ST (648 mm)
  for (let i = 0; i < 10; i++) {
    const gk = new Uint8Array(SYSTEM_BLOCK_SIZES[0x04 + i]);
    writeAsciiName(gk, 0x00, `GK SET${i + 1}`, 8);
    gk[0x08] = 0x00; // GK-3
    gk[0x09] = scaleMsb;
    gk[0x0a] = scaleLsb;
    gk[0x0e] = 0x14; // Norm PU Gain 0 dB
    gk[0x0f] = 0x0a; // Piezo Low 0 dB
    gk[0x10] = 0x0a; // Piezo High 0 dB
    for (let s = 0; s < 6; s++) {
      gk[0x11 + s] = 0x14; // 20.0 mm
      gk[0x17 + s] = 65; // Sensitivity 65
    }
    gk[0x1d] = 0x02; // Play Feel 3
    gk[0x1e] = 0x05; // Low Vel Cut 5
    gk[0x1f] = 0x05; // Vel Dynamics 5
    gk[0x20] = 0x05; // Nuance Dynamics 5
    gk[0x21] = 0x05; // Nuance Trim 5
    gk[0x22] = 0x00; // Down Tune 0
    rawBlocks[0x04 + i] = gk;
  }

  return {
    rawBlocks,
    loadedBlocks: [],
    coreLoaded: false,
    gkSetsLoaded: false,
  };
}

/**
 * Immutably apply an incoming System DT1 frame (`02 00 <lsb> <offset> <data...>`).
 */
export function applySystemFrame(
  state: GR55SystemState,
  lsb: number,
  offset: number,
  data: Uint8Array | number[]
): GR55SystemState {
  const size = SYSTEM_BLOCK_SIZES[lsb];
  if (!size) return state;

  const prevBlock = state.rawBlocks[lsb];
  const nextBlock = prevBlock ? new Uint8Array(prevBlock) : new Uint8Array(size);
  for (let i = 0; i < data.length; i++) {
    const pos = offset + i;
    if (pos >= 0 && pos < nextBlock.length) {
      nextBlock[pos] = data[i] & 0x7f;
    }
  }

  const loadedBlocks = state.loadedBlocks.includes(lsb)
    ? state.loadedBlocks
    : [...state.loadedBlocks, lsb];

  const coreLoaded =
    loadedBlocks.includes(0x00) && loadedBlocks.includes(0x02);
  const gkSetsLoaded = Array.from({ length: 10 }, (_, i) => 0x04 + i).every((b) =>
    loadedBlocks.includes(b)
  );

  return {
    rawBlocks: { ...state.rawBlocks, [lsb]: nextBlock },
    loadedBlocks,
    coreLoaded,
    gkSetsLoaded,
  };
}

// ---------------------------------------------------------------------------
// Pure Parsers (Raw Bytes -> Typed Views)
// ---------------------------------------------------------------------------

export function parseSetupState(state: GR55SystemState): SystemSetupState {
  const b = state.rawBlocks[0x00] ?? new Uint8Array(SYSTEM_BLOCK_SIZES[0x00]);
  return {
    gkSetSelect: Math.min(9, b[0x00] ?? 0),
    outputSelect: Math.min(OUTPUT_SELECT_OPTIONS.length - 1, b[0x01] ?? 0),
    assignHold: (b[0x02] ?? 1) === 1,
    guitarOutSource: Math.min(GUITAR_OUT_SYSTEM_OPTIONS.length - 1, b[0x16] ?? 0),
    masterTune: 435 + Math.min(10, b[0x17] ?? 5),
    tunerMute: (b[0x18] ?? 1) === 1,
    directMonitor: (b[0x15] ?? 1) === 1,
    audioPlayerLevel: Math.min(200, decode7BitPair(b[0x1b] ?? 0, b[0x1c] ?? 100)),
    usbInLevel: Math.min(200, decode7BitPair(b[0x1d] ?? 0, b[0x1e] ?? 100)),
    usbOutLevel: Math.min(200, decode7BitPair(b[0x1f] ?? 0, b[0x20] ?? 100)),
  };
}

export function parseMidiState(state: GR55SystemState): SystemMidiState {
  const b = state.rawBlocks[0x00] ?? new Uint8Array(SYSTEM_BLOCK_SIZES[0x00]);
  return {
    patchChannel: Math.min(16, (b[0x03] ?? 0) + 1),
    pcRxSwitch: (b[0x04] ?? 1) === 1,
    pcTxSwitch: (b[0x05] ?? 1) === 1,
    vLinkTxChannel: Math.min(16, (b[0x06] ?? 15) + 1),
    gtrMidiSwitch: (b[0x07] ?? 0) === 1,
    gtrMidiMode: (b[0x08] ?? 1) === 0 ? 0 : 1,
    chromatic: (b[0x09] ?? 0) === 1,
    stringChannel: Math.min(11, (b[0x0a] ?? 0) + 1),
    dataThin: (b[0x0b] ?? 0) === 1,
    ctlCc: Math.min(63, b[0x0c] ?? 0),
    expCc: Math.min(63, b[0x0d] ?? 0),
    expBendRange: Math.max(-24, Math.min(24, (b[0x0e] ?? 0x18) - 24)),
    gkVolCc: Math.min(63, b[0x0f] ?? 0),
    gkS1Cc: Math.min(63, b[0x10] ?? 0),
    gkS2Cc: Math.min(63, b[0x11] ?? 0),
    midiMapSelect: (b[0x12] ?? 0) === 1 ? 1 : 0,
  };
}

export function parseGkSet(state: GR55SystemState, index: number): GkSetData {
  const safeIdx = Math.max(0, Math.min(9, index));
  const b = state.rawBlocks[0x04 + safeIdx] ?? new Uint8Array(SYSTEM_BLOCK_SIZES[0x04 + safeIdx]);
  const scaleRaw = Math.min(162, decodeNibblePair(b[0x09] ?? 0, b[0x0a] ?? 0));
  return {
    index: safeIdx,
    name: readAsciiName(b, 0x00, 8),
    puType: Math.min(GK_PU_TYPES.length - 1, b[0x08] ?? 0),
    scaleRaw,
    puPhase: (b[0x0b] ?? 0) === 1 ? 1 : 0,
    puDirection: (b[0x0c] ?? 0) === 1 ? 1 : 0,
    s1s2Position: (b[0x0d] ?? 0) === 1 ? 1 : 0,
    normPuGain: Math.max(-20, Math.min(20, (b[0x0e] ?? 0x14) - 20)),
    piezoLow: Math.max(-10, Math.min(10, (b[0x0f] ?? 0x0a) - 10)),
    piezoHigh: Math.max(-10, Math.min(10, (b[0x10] ?? 0x0a) - 10)),
    distances: Array.from({ length: 6 }, (_, s) => 10 + Math.min(40, b[0x11 + s] ?? 20) * 0.5),
    sensitivities: Array.from({ length: 6 }, (_, s) => Math.min(100, b[0x17 + s] ?? 65)),
    playFeel: Math.max(1, Math.min(5, (b[0x1d] ?? 2) + 1)),
    lowVelCut: Math.min(10, b[0x1e] ?? 5),
    velDynamics: Math.max(1, Math.min(10, b[0x1f] ?? 5)),
    nuanceDynamics: Math.min(10, b[0x20] ?? 5),
    nuanceTrim: Math.min(10, b[0x21] ?? 5),
    downTuneShift: -Math.min(5, b[0x22] ?? 0),
  };
}

export function getSystemOverrideInfo(state: GR55SystemState): SystemOverrideInfo {
  const b00 = state.rawBlocks[0x00] ?? new Uint8Array(SYSTEM_BLOCK_SIZES[0x00]);
  const b02 = state.rawBlocks[0x02] ?? new Uint8Array(SYSTEM_BLOCK_SIZES[0x02]);

  const gtrOutByte = b00[0x16] ?? 0;
  const guitarOutOverride =
    gtrOutByte !== 0 ? (GUITAR_OUT_SYSTEM_OPTIONS[gtrOutByte] ?? null) : null;

  const overrideLabel = (fn: number, list: readonly string[]): string | undefined => {
    if (fn === 1) return undefined; // 1 = PATCH SETTING
    return list[fn] ?? 'OVERRIDE';
  };

  return {
    guitarOutOverride,
    pedals: {
      ctl: overrideLabel(b02[0x00] ?? 1, SYSTEM_CTL_FUNCTIONS),
      exp: overrideLabel(b02[0x0d] ?? 1, SYSTEM_EXP_FUNCTIONS),
      expOn: overrideLabel(b02[0x24] ?? 1, SYSTEM_EXP_FUNCTIONS),
      expSw: overrideLabel(b02[0x3b] ?? 1, SYSTEM_SW_FUNCTIONS),
      gkVol: overrideLabel(b02[0x48] ?? 1, SYSTEM_EXP_FUNCTIONS),
      gkS1: overrideLabel(b02[0x5f] ?? 1, SYSTEM_SW_FUNCTIONS),
      gkS2: overrideLabel(b02[0x6c] ?? 1, SYSTEM_SW_FUNCTIONS),
    },
    gkSetNames: Array.from({ length: 10 }, (_, i) => {
      const blk = state.rawBlocks[0x04 + i];
      return blk ? readAsciiName(blk, 0x00, 8) : '';
    }),
  };
}

export const SYSTEM_EXPORT_BLOCK_ORDER = [
  0x00, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d,
] as const;

/**
 * Serialize GR-55 System global state into a FloorBoard-compatible 1186-byte system.syx file
 * (15-byte 01 00 00 00 header + all 13 02 00 <lsb> 00 blocks including the 10 GK Sets).
 */
export function serializeSystemToSyx(state: GR55SystemState): Uint8Array {
  const frames: Uint8Array[] = [buildPatchChangeMessage(0)];
  for (const lsb of SYSTEM_EXPORT_BLOCK_ORDER) {
    const size = SYSTEM_BLOCK_SIZES[lsb] ?? 0;
    const raw = state.rawBlocks[lsb] ?? new Uint8Array(size);
    const data = Array.from(raw.subarray(0, size));
    while (data.length < size) data.push(0);
    frames.push(buildSystem2Dt1Message(lsb, 0x00, data));
  }
  const totalLen = frames.reduce((sum, f) => sum + f.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const f of frames) {
    out.set(f, pos);
    pos += f.length;
  }
  return out;
}

/**
 * Parse a GR-55 system.syx backup file into individual 02 00 frames and a reconstructed state.
 */
export function parseSystemSyx(bytes: Uint8Array): {
  frames: Array<{ lsb: number; offset: number; data: Uint8Array }>;
  nextState: GR55SystemState;
} {
  const frames: Array<{ lsb: number; offset: number; data: Uint8Array }> = [];
  let nextState = createDefaultSystemState();

  let i = 0;
  while (i < bytes.length) {
    if (bytes[i] === 0xf0) {
      let end = i + 1;
      while (end < bytes.length && bytes[end] !== 0xf7) end++;
      if (end < bytes.length) {
        const dt1 = parseIncomingDt1(bytes.subarray(i, end + 1), false);
        if (dt1 && dt1.addr0 === 0x02 && dt1.addr1 === 0x00) {
          const dataCopy = new Uint8Array(dt1.data);
          frames.push({ lsb: dt1.lsb, offset: dt1.offset, data: dataCopy });
          nextState = applySystemFrame(nextState, dt1.lsb, dt1.offset, dataCopy);
        }
      }
      i = end + 1;
    } else {
      i++;
    }
  }

  if (frames.length === 0) {
    throw new Error('No GR-55 System data frames found in this .syx file.');
  }

  return { frames, nextState };
}
