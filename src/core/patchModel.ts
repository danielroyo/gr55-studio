import tonesData from '../data/gr55-tones.json';
import {
  decodeDelayTime3,
  decodeNibble3,
  decodeNibblePair,
  midi127ToUi100,
  midi127ToUiPan,
} from './sysex';

export const EQ_LOW_CUT_LABELS = [
  'FLAT', '55Hz', '110Hz', '165Hz', '200Hz', '280Hz', '340Hz', '400Hz', '500Hz', '630Hz', '800Hz',
] as const;

export const EQ_HIGH_CUT_LABELS = [
  '700Hz', '1.0k', '1.4k', '2.0k', '3.15k', '4.0k', '6.3k', '8.0k', '11.0k', 'FLAT',
] as const;

export const EQ_MID_FREQ_LABELS = [
  '20Hz', '25Hz', '31.5Hz', '40Hz', '50Hz', '63Hz', '80Hz', '100Hz', '125Hz', '160Hz',
  '200Hz', '250Hz', '315Hz', '400Hz', '500Hz', '630Hz', '800Hz', '1.0k', '1.25k', '1.6k',
  '2.0k', '2.5k', '3.15k', '4.0k', '5.0k', '6.3k', '8.0k', '10.0k',
] as const;

export const EQ_MID_Q_LABELS = ['0.5', '1', '2', '4', '8', '16'] as const;

export interface PcmToneEntry {
  id: number;
  name: string;
  category: string;
}

export const GR55_DATA = {
  pcmTones: tonesData.pcmTones as PcmToneEntry[],
  ampModels: tonesData.ampModels as string[],
  cabinetTypes: tonesData.cabinetTypes as string[],
  micTypes: tonesData.micTypes as string[],
  mfxTypes: tonesData.mfxTypes as string[],
  modTypes: tonesData.modTypes as string[],
  chorusTypes: tonesData.chorusTypes as string[],
  delayTypes: tonesData.delayTypes as string[],
  reverbTypes: tonesData.reverbTypes as string[],
  modelingGuitarTypes: tonesData.modelingGuitarTypes as string[],
  modelingAcousticTypes: tonesData.modelingAcousticTypes as string[],
  modelingBassTypes: tonesData.modelingBassTypes as string[],
  modelingSynthTypes: tonesData.modelingSynthTypes as string[],
  altTuningTypes: tonesData.altTuningTypes as string[],
  leadPresetNames: (tonesData.leadPresetNames ?? []) as string[],
  rhythmPresetNames: (tonesData.rhythmPresetNames ?? []) as string[],
  otherPresetNames: (tonesData.otherPresetNames ?? []) as string[],
  assignTargets: (tonesData.assignTargets ?? []) as string[],
  assignSources: (tonesData.assignSources ?? []) as string[],
  assignSourceModes: (tonesData.assignSourceModes ?? ['Moment', 'Toggle']) as string[],
  assignIntTriggers: (tonesData.assignIntTriggers ?? []) as string[],
  assignIntCurves: (tonesData.assignIntCurves ?? []) as string[],
  assignWaveForms: (tonesData.assignWaveForms ?? []) as string[],
  ctlFunctions: (tonesData.ctlFunctions ?? []) as string[],
  ctlHoldTypes: (tonesData.ctlHoldTypes ?? []) as string[],
  ctlHoldModes: (tonesData.ctlHoldModes ?? []) as string[],
  expFunctions: (tonesData.expFunctions ?? []) as string[],
  expSwFunctions: (tonesData.expSwFunctions ?? []) as string[],
  gkSwFunctions: (tonesData.gkSwFunctions ?? []) as string[],
};

export function getModelingTypesForCategory(category: number): string[] {
  switch (category) {
    case 1:
      return GR55_DATA.modelingAcousticTypes;
    case 2:
      return GR55_DATA.modelingBassTypes;
    case 3:
      return GR55_DATA.modelingSynthTypes;
    default:
      return GR55_DATA.modelingGuitarTypes;
  }
}

export type LineRoute = 'BYPS' | 'AMP' | 'MFX';

export const ROUTE_TO_BYTE: Record<LineRoute, number> = {
  BYPS: 0,
  AMP: 1,
  MFX: 2,
};

export function byteToRoute(b: number): LineRoute {
  if (b === 1) return 'AMP';
  if (b === 2) return 'MFX';
  return 'BYPS';
}

export type EditorTabId =
  | 'pcm1'
  | 'pcm2'
  | 'modeling'
  | 'normalPu'
  | 'amp'
  | 'mod'
  | 'mfx'
  | 'delay'
  | 'reverb'
  | 'chorus'
  | 'eq'
  | 'master'
  | 'pedals'
  | 'assigns';

export type BottomSectionId = 'editor' | 'system' | 'manager';

export interface PcmChannelState {
  enabled: boolean;
  toneIndex: number; // 0..909
  level: number; // 0..100
  pan: number; // 0..100 (50 = Center)
  octave: number; // -3..+3
  chromatic: boolean;
  pitchShift: number; // -24..+24
  pitchFine: number; // -50..+50
  portamentoSw: number; // 0=OFF, 1=ON, 2=TONE
  portamentoTime: number; // 0..100
  filterType: number; // 0..7
  cutoff: number; // 0..100
  resonance: number; // 0..100
  attack: number; // 0..100
  decay: number; // 0..100
  release: number; // 0..100
  route: LineRoute;
  legato: boolean;
  nuance: boolean;
  stringLevels: number[]; // 6 strings (0..100)
}

export interface AmpState {
  enabled: boolean;
  type: number;
  gain: number; // 0..120
  gainSw: 0 | 1 | 2;
  bass: number;
  middle: number;
  treble: number;
  presence: number;
  level: number;
  bright: boolean;
  solo: boolean;
  soloLevel: number;
  cabinet: number;
  micType: number;
  micDistance: number;
  micPosition: number;
  micLevel: number;
}

export interface ModelingState {
  enabled: boolean;
  route: LineRoute;
  category: number; // 0=E.GTR, 1=AC, 2=E.BASS, 3=SYNTH
  type: number; // index within category
  level: number; // 0..100
  tone: number; // 0..100
  pickupPosition: number; // 0..4
  nsEnabled: boolean;
  nsThreshold: number; // 0..100
  nsRelease: number; // 0..100
  stringLevels: number[]; // 6 strings (0..100)
  pitchShift: number; // -24..+24 (String 1 alias)
  pitchFine: number; // -50..+50 (String 1 alias)
  stringPitchShift: number[]; // 6 strings (-24..+24, zero-based center 0x18 = 24)
  stringPitchFine: number[]; // 6 strings (-50..+50, zero-based center 0x32 = 50)
  twelveStrEnabled: boolean;
  twelveStrDirect: number; // 0..100
  twelveStrShift: number[]; // 6 strings (-24..+24)
  twelveStrFine: number[]; // 6 strings (-50..+50)
}

export interface NoiseSuppressorState {
  enabled: boolean;
  threshold: number;
  release: number;
}

export interface EffectBlockState {
  enabled: boolean;
  type: number;
  level: number;
  param1: number;
  param2: number;
  param3: number;
  sendMod?: number;
  sendMfx?: number;
  sendBypass?: number;
}

export interface ModBlockState extends EffectBlockState {
  ns: NoiseSuppressorState;
}

export interface EqState {
  enabled: boolean;
  lowCut: number; // 0..10 (FLAT..800Hz)
  lowGain: number; // -20..+20
  lowMidFreq: number; // 0..27
  lowMidQ: number; // 0..5 (0.5..16)
  lowMidGain: number; // -20..+20
  highMidFreq: number; // 0..27
  highMidQ: number; // 0..5 (0.5..16)
  highMidGain: number; // -20..+20
  highCut: number; // 0..9 (700Hz..FLAT)
  highGain: number; // -20..+20
  level: number; // -20..+20
  character: number; // 0..6 (-3..+3)
}

export interface AssignState {
  id: number;
  enabled: boolean;
  targetIndex: number; // 0..534
  targetMin: number; // 0..4095 (12-bit)
  targetMax: number; // 0..4095 (12-bit)
  source: number; // 0..71
  mode: 0 | 1; // 0=Moment, 1=Toggle
  rangeLow: number; // 0..126
  rangeHigh: number; // 1..127
  intTrigger: number; // 0..10
  intTime: number; // 0..100
  intCurve: number; // 0..2
  waveRate: number; // 0..100
  waveForm: number; // 0..2
}

/**
 * GR-55 Assign 1–8 linear addressing (19 bytes each starting at 01:0C).
 * Assign 7 crosses the 01:7F -> 02:00 page boundary.
 */
export function assignByteAddr(assignIdx: number, relOffset: number): [number, number] {
  const linear = 0x0c + assignIdx * 19 + relOffset;
  return linear < 0x80 ? [0x01, linear] : [0x02, linear - 0x80];
}

export interface AltTuningState {
  enabled: boolean;
  type: number; // index into altTuningTypes (0..12)
  userShift: number[]; // 6 strings (-24..+24)
}

export interface PedalGkState {
  ctlStatus: number; // 00:11 (0=OFF, 1=ON)
  ctlFn: number; // 00:12
  expOffFn: number; // 00:1F
  expOnFn: number; // 00:36
  expSwStatus: number; // 00:4D (0=OFF, 1=ON)
  expSwFn: number; // 00:4E
  gkVolFn: number; // 00:5B
  gkS1Fn: number; // 00:72
  gkS2Fn: number; // 00:7F
}

export type MidiFrame = [lsb: number, offset: number, bytes: number[]];

export const EMPTY_SYX: Uint8Array = new Uint8Array(1333);

export interface GR55Patch {
  id: string;
  bankLabel: string;
  userIndex?: number; // 0..296
  presetIndex?: number; // 0..359 (LEAD 0..119, RHYTHM 120..239, OTHER 240..359)
  name: string;
  category: string;
  mode: 'GUITAR' | 'BASS';
  structure: 1 | 2;
  patchLevel: number; // 0..200
  patchTempo: number; // 20..250 BPM
  guitarOut: number; // 0=OFF, 1=NORMAL PU, 2=MODELING, 3=BOTH
  gkSet: number; // 0=SYSTEM, 1..10
  altTuning: AltTuningState;
  pedals: PedalGkState;
  normalPuEnabled: boolean;
  normalPuLevel: number;
  normalPuRoute: LineRoute;
  pcm1: PcmChannelState;
  pcm2: PcmChannelState;
  modeling: ModelingState;
  amp: AmpState;
  mod: ModBlockState;
  mfx: EffectBlockState;
  delay: EffectBlockState;
  chorus: EffectBlockState;
  reverb: EffectBlockState;
  eq: EqState;
  assigns: AssignState[];
  rawSyx?: Uint8Array;
}

export const SYX_BLOCK_BASES: Array<{ lsb: number; startOffset: number; dataStart: number; length: number }> = [
  { lsb: 0x00, startOffset: 0x00, dataStart: 11, length: 128 },
  { lsb: 0x01, startOffset: 0x00, dataStart: 152, length: 114 },
  { lsb: 0x01, startOffset: 0x72, dataStart: 266, length: 14 },
  { lsb: 0x02, startOffset: 0x00, dataStart: 293, length: 78 },
  { lsb: 0x03, startOffset: 0x00, dataStart: 384, length: 128 },
  { lsb: 0x04, startOffset: 0x00, dataStart: 525, length: 128 },
  { lsb: 0x05, startOffset: 0x00, dataStart: 666, length: 18 },
  { lsb: 0x06, startOffset: 0x00, dataStart: 697, length: 30 },
  { lsb: 0x07, startOffset: 0x00, dataStart: 740, length: 125 },
  { lsb: 0x10, startOffset: 0x00, dataStart: 878, length: 128 },
  { lsb: 0x11, startOffset: 0x00, dataStart: 1019, length: 86 },
  { lsb: 0x20, startOffset: 0x00, dataStart: 1118, length: 35 },
  { lsb: 0x21, startOffset: 0x00, dataStart: 1166, length: 35 },
  { lsb: 0x30, startOffset: 0x00, dataStart: 1214, length: 52 },
  { lsb: 0x31, startOffset: 0x00, dataStart: 1279, length: 52 },
];

export function syxByteIndex(lsb: number, offset: number): number | null {
  if (offset < 0) return null;
  const effLsb = lsb + (offset >> 7);
  const effOffset = offset & 0x7f;
  for (const b of SYX_BLOCK_BASES) {
    if (b.lsb === effLsb && effOffset >= b.startOffset && effOffset < b.startOffset + b.length) {
      return b.dataStart + (effOffset - b.startOffset);
    }
  }
  return null;
}

export function readSyxByte(buf: Uint8Array, lsb: number, offset: number, fallback = 0): number {
  const idx = syxByteIndex(lsb, offset);
  if (idx === null || idx >= buf.length) return fallback;
  return buf[idx];
}

export function writeSyxByte(buf: Uint8Array, lsb: number, offset: number, value: number): void {
  const idx = syxByteIndex(lsb, offset);
  if (idx !== null && idx < buf.length) {
    buf[idx] = value & 0x7f;
  }
}

/**
 * Compare two GR-55 1333-byte SysEx patch buffers across all parameter data blocks
 * (ignoring checksums/headers) to detect real unsaved edits.
 */
export function arePatchBytesEqual(a?: Uint8Array | null, b?: Uint8Array | null): boolean {
  if (!a || !b) return false;
  for (const blk of SYX_BLOCK_BASES) {
    for (let i = 0; i < blk.length; i++) {
      const idx = blk.dataStart + i;
      if (idx >= a.length || idx >= b.length) continue;
      if (a[idx] !== b[idx]) return false;
    }
  }
  return true;
}

/**
 * Extract minimal contiguous changed byte slices per SYX_BLOCK_BASES block
 * for incremental MIDI transmission during Undo/Redo.
 */
export function extractChangedBlockFrames(
  prevSyx: Uint8Array | undefined | null,
  nextSyx: Uint8Array
): MidiFrame[] {
  const frames: MidiFrame[] = [];
  for (const blk of SYX_BLOCK_BASES) {
    if (!prevSyx || prevSyx.length < blk.dataStart + blk.length) {
      frames.push([
        blk.lsb,
        blk.startOffset,
        Array.from(nextSyx.subarray(blk.dataStart, blk.dataStart + blk.length)),
      ]);
      continue;
    }
    let firstDiff = -1;
    let lastDiff = -1;
    for (let i = 0; i < blk.length; i++) {
      const idx = blk.dataStart + i;
      if (idx >= nextSyx.length) break;
      if (prevSyx[idx] !== nextSyx[idx]) {
        if (firstDiff === -1) firstDiff = i;
        lastDiff = i;
      }
    }
    if (firstDiff !== -1) {
      frames.push([
        blk.lsb,
        blk.startOffset + firstDiff,
        Array.from(nextSyx.subarray(blk.dataStart + firstDiff, blk.dataStart + lastDiff + 1)),
      ]);
    }
  }
  return frames;
}

export function decodePatchName(buf: Uint8Array): string {
  let out = '';
  for (let i = 0; i < 16; i++) {
    const ch = readSyxByte(buf, 0x00, 0x01 + i, 0x20);
    out += ch >= 0x20 && ch <= 0x7e ? String.fromCharCode(ch) : ' ';
  }
  return out.trim() || 'Init Patch';
}

export function patchFromRawSyx(
  raw: Uint8Array,
  id: string,
  bankLabel: string,
  userIndex?: number
): GR55Patch {
  const name = decodePatchName(raw);
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

  const pcm1Tone = clamp(
    readSyxByte(raw, 0x20, 0x01, 0) * 128 + readSyxByte(raw, 0x20, 0x02, 0),
    0,
    Math.max(0, GR55_DATA.pcmTones.length - 1)
  );
  const pcm2Tone = clamp(
    readSyxByte(raw, 0x21, 0x01, 0) * 128 + readSyxByte(raw, 0x21, 0x02, 0),
    0,
    Math.max(0, GR55_DATA.pcmTones.length - 1)
  );

  const patchLevel = clamp(
    decodeNibblePair(readSyxByte(raw, 0x02, 0x30, 0x06), readSyxByte(raw, 0x02, 0x31, 0x04)),
    0,
    200
  );

  const modCat = clamp(readSyxByte(raw, 0x10, 0x00, 0), 0, 3);
  const modList = getModelingTypesForCategory(modCat);
  const modTypeOffset = modCat === 0 ? 0x01 : modCat === 1 ? 0x02 : modCat === 2 ? 0x03 : 0x04;

  const base = createDefaultPatch(id, bankLabel, name);
  return {
    ...base,
    name,
    userIndex,
    rawSyx: new Uint8Array(raw),
    structure: readSyxByte(raw, 0x02, 0x2c, 0) === 1 ? 2 : 1,
    patchLevel,
    patchTempo: clamp(
      decodeNibblePair(readSyxByte(raw, 0x02, 0x3c, 0x07), readSyxByte(raw, 0x02, 0x3d, 0x08)),
      20,
      250
    ),
    gkSet: clamp(readSyxByte(raw, 0x02, 0x24, 0), 0, 10),
    guitarOut: clamp(readSyxByte(raw, 0x02, 0x25, 0), 0, 3),
    altTuning: {
      enabled: readSyxByte(raw, 0x02, 0x34, 0) === 1,
      type: clamp(readSyxByte(raw, 0x02, 0x35, 0), 0, Math.max(0, GR55_DATA.altTuningTypes.length - 1)),
      userShift: [0, 1, 2, 3, 4, 5].map((i) => clamp(readSyxByte(raw, 0x02, 0x36 + i, 0x40) - 0x40, -24, 24)),
    },
    pedals: {
      ctlStatus: readSyxByte(raw, 0x00, 0x11, 0),
      ctlFn: readSyxByte(raw, 0x00, 0x12, 0),
      expOffFn: readSyxByte(raw, 0x00, 0x1f, 1),
      expOnFn: readSyxByte(raw, 0x00, 0x36, 0),
      expSwStatus: readSyxByte(raw, 0x00, 0x4d, 0),
      expSwFn: readSyxByte(raw, 0x00, 0x4e, 0),
      gkVolFn: readSyxByte(raw, 0x00, 0x5b, 1),
      gkS1Fn: readSyxByte(raw, 0x00, 0x72, 0),
      gkS2Fn: readSyxByte(raw, 0x00, 0x7f, 0),
    },
    normalPuEnabled: readSyxByte(raw, 0x02, 0x32, 1) === 0,
    normalPuLevel: clamp(readSyxByte(raw, 0x02, 0x33, 50), 0, 100),
    normalPuRoute: byteToRoute(readSyxByte(raw, 0x02, 0x2e, 1)),
    pcm1: {
      ...base.pcm1,
      enabled: readSyxByte(raw, 0x20, 0x03, 0) === 0,
      toneIndex: pcm1Tone,
      level: midi127ToUi100(readSyxByte(raw, 0x20, 0x04, 100)),
      octave: clamp(readSyxByte(raw, 0x20, 0x05, 0x40) - 0x40, -3, 3),
      chromatic: readSyxByte(raw, 0x20, 0x06, 0) === 1,
      legato: readSyxByte(raw, 0x20, 0x07, 0) === 1,
      nuance: readSyxByte(raw, 0x20, 0x08, 0) === 1,
      pan: midi127ToUiPan(readSyxByte(raw, 0x20, 0x09, 64)),
      pitchShift: clamp(readSyxByte(raw, 0x20, 0x0a, 0x40) - 0x40, -24, 24),
      pitchFine: clamp(readSyxByte(raw, 0x20, 0x0b, 0x40) - 0x40, -50, 50),
      portamentoSw: clamp(readSyxByte(raw, 0x20, 0x0c, 0), 0, 2),
      portamentoTime: clamp(
        decodeNibblePair(readSyxByte(raw, 0x20, 0x0d, 1), readSyxByte(raw, 0x20, 0x0e, 9)),
        0,
        100
      ),
      stringLevels: [0, 1, 2, 3, 4, 5].map((i) => midi127ToUi100(readSyxByte(raw, 0x20, 0x10 + i, 127))),
      route: byteToRoute(readSyxByte(raw, 0x20, 0x16, 2)),
      cutoff: clamp(readSyxByte(raw, 0x30, 0x01, 64), 0, 100),
      resonance: clamp(readSyxByte(raw, 0x30, 0x02, 12), 0, 100),
    },
    pcm2: {
      ...base.pcm2,
      enabled: readSyxByte(raw, 0x21, 0x03, 0) === 0,
      toneIndex: pcm2Tone,
      level: midi127ToUi100(readSyxByte(raw, 0x21, 0x04, 100)),
      octave: clamp(readSyxByte(raw, 0x21, 0x05, 0x40) - 0x40, -3, 3),
      chromatic: readSyxByte(raw, 0x21, 0x06, 0) === 1,
      legato: readSyxByte(raw, 0x21, 0x07, 0) === 1,
      nuance: readSyxByte(raw, 0x21, 0x08, 0) === 1,
      pan: midi127ToUiPan(readSyxByte(raw, 0x21, 0x09, 64)),
      pitchShift: clamp(readSyxByte(raw, 0x21, 0x0a, 0x40) - 0x40, -24, 24),
      pitchFine: clamp(readSyxByte(raw, 0x21, 0x0b, 0x40) - 0x40, -50, 50),
      portamentoSw: clamp(readSyxByte(raw, 0x21, 0x0c, 0), 0, 2),
      portamentoTime: clamp(
        decodeNibblePair(readSyxByte(raw, 0x21, 0x0d, 1), readSyxByte(raw, 0x21, 0x0e, 9)),
        0,
        100
      ),
      stringLevels: [0, 1, 2, 3, 4, 5].map((i) => midi127ToUi100(readSyxByte(raw, 0x21, 0x10 + i, 127))),
      route: byteToRoute(readSyxByte(raw, 0x21, 0x16, 2)),
      cutoff: clamp(readSyxByte(raw, 0x31, 0x01, 58), 0, 100),
      resonance: clamp(readSyxByte(raw, 0x31, 0x02, 16), 0, 100),
    },
    modeling: {
      ...base.modeling,
      enabled: readSyxByte(raw, 0x10, 0x0a, 0) === 0,
      route: byteToRoute(readSyxByte(raw, 0x02, 0x2d, 1)),
      category: modCat,
      type: clamp(readSyxByte(raw, 0x10, modTypeOffset, 0), 0, Math.max(0, modList.length - 1)),
      level: clamp(readSyxByte(raw, 0x10, 0x09, 80), 0, 100),
      stringLevels: [0, 1, 2, 3, 4, 5].map((i) => clamp(readSyxByte(raw, 0x10, 0x0b + i, 100), 0, 100)),
      pitchShift: clamp(readSyxByte(raw, 0x10, 0x11, 0x18) - 0x18, -24, 24),
      pitchFine: clamp(readSyxByte(raw, 0x10, 0x12, 0x32) - 0x32, -50, 50),
      stringPitchShift: [0, 1, 2, 3, 4, 5].map((i) =>
        clamp(readSyxByte(raw, 0x10, 0x11 + i * 2, 0x18) - 0x18, -24, 24)
      ),
      stringPitchFine: [0, 1, 2, 3, 4, 5].map((i) =>
        clamp(readSyxByte(raw, 0x10, 0x12 + i * 2, 0x32) - 0x32, -50, 50)
      ),
      nsEnabled: readSyxByte(raw, 0x10, 0x2b, 0) === 1,
      nsThreshold: clamp(readSyxByte(raw, 0x10, 0x2c, 25), 0, 100),
      nsRelease: clamp(readSyxByte(raw, 0x10, 0x2d, 20), 0, 100),
      twelveStrEnabled: readSyxByte(raw, 0x10, 0x1d, 0) === 1,
      twelveStrDirect: clamp(readSyxByte(raw, 0x10, 0x1e, 100), 0, 100),
      twelveStrShift: [0, 1, 2, 3, 4, 5].map((i) =>
        clamp(readSyxByte(raw, 0x10, 0x1f + i * 2, 0x18) - 0x18, -24, 24)
      ),
      twelveStrFine: [0, 1, 2, 3, 4, 5].map((i) =>
        clamp(readSyxByte(raw, 0x10, 0x20 + i * 2, 0x32) - 0x32, -50, 50)
      ),
    },
    amp: {
      ...base.amp,
      enabled: readSyxByte(raw, 0x07, 0x00, 1) === 1,
      type: clamp(readSyxByte(raw, 0x07, 0x01, 0), 0, Math.max(0, GR55_DATA.ampModels.length - 1)),
      gain: clamp(readSyxByte(raw, 0x07, 0x02, 42), 0, 120),
      level: clamp(readSyxByte(raw, 0x07, 0x03, 75), 0, 100),
      gainSw: clamp(readSyxByte(raw, 0x07, 0x04, 1), 0, 2) as 0 | 1 | 2,
      solo: readSyxByte(raw, 0x07, 0x05, 0) === 1,
      soloLevel: clamp(readSyxByte(raw, 0x07, 0x06, 55), 0, 100),
      bass: clamp(readSyxByte(raw, 0x07, 0x07, 52), 0, 100),
      middle: clamp(readSyxByte(raw, 0x07, 0x08, 68), 0, 100),
      treble: clamp(readSyxByte(raw, 0x07, 0x09, 58), 0, 100),
      presence: clamp(readSyxByte(raw, 0x07, 0x0a, 45), 0, 100),
      bright: readSyxByte(raw, 0x07, 0x0b, 1) === 1,
      cabinet: clamp(readSyxByte(raw, 0x07, 0x0c, 1), 0, Math.max(0, GR55_DATA.cabinetTypes.length - 1)),
      micType: clamp(readSyxByte(raw, 0x07, 0x0d, 0), 0, Math.max(0, GR55_DATA.micTypes.length - 1)),
      micDistance: clamp(readSyxByte(raw, 0x07, 0x0e, 0), 0, 1),
      micPosition: clamp(readSyxByte(raw, 0x07, 0x0f, 5), 0, 10),
      micLevel: clamp(readSyxByte(raw, 0x07, 0x10, 100), 0, 100),
    },
    mod: {
      enabled: readSyxByte(raw, 0x07, 0x15, 0) === 1,
      type: clamp(readSyxByte(raw, 0x07, 0x16, 0), 0, Math.max(0, GR55_DATA.modTypes.length - 1)),
      level: clamp(readSyxByte(raw, 0x07, 0x17, 50), 0, 100),
      param1: clamp(readSyxByte(raw, 0x07, 0x19, 50), 0, 100),
      param2: clamp(readSyxByte(raw, 0x07, 0x1a, 50), 0, 100),
      param3: clamp(readSyxByte(raw, 0x07, 0x1b, 50), 0, 100),
      ns: {
        enabled: readSyxByte(raw, 0x07, 0x5a, 0) === 1,
        threshold: clamp(readSyxByte(raw, 0x07, 0x5b, 30), 0, 100),
        release: clamp(readSyxByte(raw, 0x07, 0x5c, 50), 0, 100),
      },
    },
    mfx: {
      enabled: readSyxByte(raw, 0x03, 0x04, 0) === 1,
      type: clamp(readSyxByte(raw, 0x03, 0x05, 0), 0, Math.max(0, GR55_DATA.mfxTypes.length - 1)),
      level: clamp(readSyxByte(raw, 0x03, 0x06, 50), 0, 100),
      param1: 50,
      param2: 50,
      param3: 50,
    },
    delay: {
      enabled: readSyxByte(raw, 0x06, 0x05, 0) === 1,
      type: clamp(readSyxByte(raw, 0x06, 0x06, 0), 0, Math.max(0, GR55_DATA.delayTypes.length - 1)),
      param1: decodeDelayTime3(
        readSyxByte(raw, 0x06, 0x07, 0),
        readSyxByte(raw, 0x06, 0x08, 12),
        readSyxByte(raw, 0x06, 0x09, 8)
      ),
      param2: clamp(readSyxByte(raw, 0x06, 0x0a, 32), 0, 100),
      level: clamp(readSyxByte(raw, 0x06, 0x0b, 38), 0, 120),
      param3: 50,
      sendMod: clamp(readSyxByte(raw, 0x07, 0x12, 0), 0, 100),
      sendMfx: clamp(readSyxByte(raw, 0x03, 0x01, 0), 0, 100),
      sendBypass: clamp(readSyxByte(raw, 0x02, 0x3f, 0), 0, 100),
    },
    reverb: {
      enabled: readSyxByte(raw, 0x06, 0x0c, 0) === 1,
      type: clamp(readSyxByte(raw, 0x06, 0x0d, 0), 0, Math.max(0, GR55_DATA.reverbTypes.length - 1)),
      param1: clamp(readSyxByte(raw, 0x06, 0x0e, 24), 0, 99),
      param2: clamp(readSyxByte(raw, 0x06, 0x0f, 5), 0, 9),
      level: clamp(readSyxByte(raw, 0x06, 0x10, 35), 0, 100),
      param3: 50,
      sendMod: clamp(readSyxByte(raw, 0x07, 0x13, 0), 0, 100),
      sendMfx: clamp(readSyxByte(raw, 0x03, 0x02, 0), 0, 100),
      sendBypass: clamp(readSyxByte(raw, 0x02, 0x40, 0), 0, 100),
    },
    chorus: {
      enabled: readSyxByte(raw, 0x06, 0x00, 0) === 1,
      type: clamp(readSyxByte(raw, 0x06, 0x01, 0), 0, Math.max(0, GR55_DATA.chorusTypes.length - 1)),
      param1: clamp(readSyxByte(raw, 0x06, 0x02, 35), 0, 100),
      param2: clamp(readSyxByte(raw, 0x06, 0x03, 55), 0, 100),
      level: clamp(readSyxByte(raw, 0x06, 0x04, 48), 0, 100),
      param3: 50,
      sendMod: clamp(readSyxByte(raw, 0x07, 0x11, 0), 0, 100),
      sendMfx: clamp(readSyxByte(raw, 0x03, 0x00, 0), 0, 100),
      sendBypass: clamp(readSyxByte(raw, 0x02, 0x3e, 0), 0, 100),
    },
    eq: {
      ...base.eq,
      enabled: readSyxByte(raw, 0x06, 0x11, 0) === 1,
      lowCut: clamp(readSyxByte(raw, 0x06, 0x12, 0), 0, 10),
      lowGain: clamp(readSyxByte(raw, 0x06, 0x13, 20) - 20, -20, 20),
      lowMidFreq: clamp(readSyxByte(raw, 0x06, 0x14, 14), 0, 27),
      lowMidQ: clamp(readSyxByte(raw, 0x06, 0x15, 1), 0, 5),
      lowMidGain: clamp(readSyxByte(raw, 0x06, 0x16, 20) - 20, -20, 20),
      highMidFreq: clamp(readSyxByte(raw, 0x06, 0x17, 23), 0, 27),
      highMidQ: clamp(readSyxByte(raw, 0x06, 0x18, 1), 0, 5),
      highMidGain: clamp(readSyxByte(raw, 0x06, 0x19, 20) - 20, -20, 20),
      highCut: clamp(readSyxByte(raw, 0x06, 0x1a, 9), 0, 9),
      highGain: clamp(readSyxByte(raw, 0x06, 0x1b, 20) - 20, -20, 20),
      level: clamp(readSyxByte(raw, 0x06, 0x1c, 20) - 20, -20, 20),
      character: clamp(readSyxByte(raw, 0x06, 0x1d, 3), 0, 6),
    },
    assigns: Array.from({ length: 8 }, (_, idx) => {
      const rb = (rel: number, fb = 0) => {
        const [lsb, off] = assignByteAddr(idx, rel);
        return readSyxByte(raw, lsb, off, fb);
      };
      const maxTarget = Math.max(0, GR55_DATA.assignTargets.length - 1);
      return {
        id: idx + 1,
        enabled: rb(0, 0) === 1,
        targetIndex: clamp(decodeNibble3(rb(1), rb(2), rb(3)), 0, maxTarget),
        targetMin: decodeNibble3(rb(4), rb(5), rb(6)),
        targetMax: decodeNibble3(rb(7), rb(8), rb(9)),
        source: clamp(rb(10, 0), 0, Math.max(0, GR55_DATA.assignSources.length - 1)),
        mode: rb(11, 0) === 1 ? 1 : 0,
        rangeLow: clamp(rb(12, 0), 0, 126),
        rangeHigh: clamp(rb(13, 127), 1, 127),
        intTrigger: clamp(rb(14, 0), 0, 10),
        intTime: clamp(rb(15, 30), 0, 100),
        intCurve: clamp(rb(16, 0), 0, 2),
        waveRate: clamp(rb(17, 50), 0, 100),
        waveForm: clamp(rb(18, 0), 0, 2),
      };
    }),
  };
}

export function createDefaultPatch(
  id: string,
  bankLabel: string,
  name: string,
  overrides?: Partial<GR55Patch>
): GR55Patch {
  const base: GR55Patch = {
    id,
    bankLabel,
    name,
    category: 'USER PATCH',
    mode: 'GUITAR',
    structure: 1,
    patchLevel: 100,
    patchTempo: 120,
    guitarOut: 0,
    gkSet: 0,
    altTuning: { enabled: false, type: 0, userShift: [0, 0, 0, 0, 0, 0] },
    pedals: {
      ctlStatus: 0,
      ctlFn: 0,
      expOffFn: 1,
      expOnFn: 0,
      expSwStatus: 0,
      expSwFn: 0,
      gkVolFn: 1,
      gkS1Fn: 0,
      gkS2Fn: 0,
    },
    normalPuEnabled: false,
    normalPuLevel: 50,
    normalPuRoute: 'AMP',
    pcm1: {
      enabled: true,
      toneIndex: 315,
      level: 78,
      pan: 50,
      octave: 0,
      chromatic: false,
      pitchShift: 0,
      pitchFine: 0,
      portamentoSw: 0,
      portamentoTime: 0,
      filterType: 0,
      cutoff: 68,
      resonance: 24,
      attack: 12,
      decay: 35,
      release: 42,
      route: 'MFX',
      legato: true,
      nuance: true,
      stringLevels: [100, 100, 100, 100, 100, 100],
    },
    pcm2: {
      enabled: true,
      toneIndex: 117,
      level: 66,
      pan: 50,
      octave: 0,
      chromatic: false,
      pitchShift: 0,
      pitchFine: 0,
      portamentoSw: 0,
      portamentoTime: 0,
      filterType: 0,
      cutoff: 58,
      resonance: 30,
      attack: 18,
      decay: 40,
      release: 38,
      route: 'MFX',
      legato: false,
      nuance: true,
      stringLevels: [100, 100, 100, 100, 100, 100],
    },
    modeling: {
      enabled: true,
      route: 'AMP',
      category: 0,
      type: 0,
      level: 80,
      tone: 65,
      pickupPosition: 2,
      nsEnabled: false,
      nsThreshold: 25,
      nsRelease: 20,
      stringLevels: [100, 100, 100, 100, 100, 100],
      pitchShift: 0,
      pitchFine: 0,
      stringPitchShift: [0, 0, 0, 0, 0, 0],
      stringPitchFine: [0, 0, 0, 0, 0, 0],
      twelveStrEnabled: false,
      twelveStrDirect: 100,
      twelveStrShift: [0, 0, 12, 12, 12, 12],
      twelveStrFine: [2, -1, 1, -1, 2, -1],
    },
    amp: {
      enabled: true,
      type: 0,
      gain: 42,
      gainSw: 1,
      bass: 52,
      middle: 68,
      treble: 58,
      presence: 45,
      level: 75,
      bright: true,
      solo: false,
      soloLevel: 55,
      cabinet: 1,
      micType: 0,
      micDistance: 0,
      micPosition: 5,
      micLevel: 100,
    },
    mod: {
      enabled: true,
      type: 2,
      level: 50,
      param1: 36,
      param2: 52,
      param3: 48,
      ns: { enabled: false, threshold: 30, release: 50 },
    },
    mfx: { enabled: true, type: 0, level: 50, param1: 50, param2: 60, param3: 50 },
    delay: {
      enabled: true,
      type: 0,
      level: 42,
      param1: 38,
      param2: 32,
      param3: 50,
      sendMod: 50,
      sendMfx: 40,
      sendBypass: 20,
    },
    reverb: {
      enabled: true,
      type: 1,
      level: 38,
      param1: 46,
      param2: 55,
      param3: 50,
      sendMod: 45,
      sendMfx: 40,
      sendBypass: 25,
    },
    chorus: {
      enabled: true,
      type: 1,
      level: 48,
      param1: 30,
      param2: 58,
      param3: 50,
      sendMod: 30,
      sendMfx: 35,
      sendBypass: 15,
    },
    eq: {
      enabled: true,
      lowCut: 0,
      lowGain: 2,
      lowMidFreq: 14,
      lowMidQ: 1,
      lowMidGain: -1,
      highMidFreq: 23,
      highMidQ: 1,
      highMidGain: 3,
      highCut: 9,
      highGain: 4,
      level: 0,
      character: 3,
    },
    assigns: Array.from({ length: 8 }, (_, idx) => ({
      id: idx + 1,
      enabled: false,
      targetIndex: 0,
      targetMin: 0,
      targetMax: 100,
      source: idx === 0 ? 1 : idx === 1 ? 0 : 8,
      mode: idx === 1 ? 1 : 0,
      rangeLow: 0,
      rangeHigh: 127,
      intTrigger: 0,
      intTime: 30,
      intCurve: 0,
      waveRate: 50,
      waveForm: 0,
    })),
  };

  return { ...base, ...overrides };
}

/**
 * Full 297 GR-55 User patch slots (U01-1 .. U99-3).
 */
export const INITIAL_USER_PATCHES: GR55Patch[] = Array.from({ length: 297 }, (_, idx) => {
  const bank = Math.floor(idx / 3) + 1;
  const sub = (idx % 3) + 1;
  const bankLabel = `U${String(bank).padStart(2, '0')}-${sub}`;
  return createDefaultPatch(`u-${idx}`, bankLabel, idx === 0 ? 'Legato Solo' : `User ${bankLabel}`, {
    userIndex: idx,
    category: 'USER',
  });
});

export const INITIAL_LEAD_PATCHES: GR55Patch[] = Array.from({ length: 120 }, (_, idx) => {
  const bank = Math.floor(idx / 3) + 1;
  const sub = (idx % 3) + 1;
  const label = `L ${String(bank).padStart(2, '0')}-${sub}`;
  return createDefaultPatch(
    `ld-${idx}`,
    label,
    GR55_DATA.leadPresetNames[idx] || `Lead ${String(bank).padStart(2, '0')}-${sub}`,
    {
      presetIndex: idx,
      category: 'LEAD',
    }
  );
});

export const INITIAL_RHYTHM_PATCHES: GR55Patch[] = Array.from({ length: 120 }, (_, idx) => {
  const bank = Math.floor(idx / 3) + 1;
  const sub = (idx % 3) + 1;
  const label = `R ${String(bank).padStart(2, '0')}-${sub}`;
  return createDefaultPatch(
    `rh-${idx}`,
    label,
    GR55_DATA.rhythmPresetNames[idx] || `Rhythm ${String(bank).padStart(2, '0')}-${sub}`,
    {
      presetIndex: 120 + idx,
      category: 'RHYTHM',
    }
  );
});

export const INITIAL_OTHER_PATCHES: GR55Patch[] = Array.from({ length: 120 }, (_, idx) => {
  const bank = Math.floor(idx / 3) + 1;
  const sub = (idx % 3) + 1;
  const label = `O ${String(bank).padStart(2, '0')}-${sub}`;
  return createDefaultPatch(
    `ot-${idx}`,
    label,
    GR55_DATA.otherPresetNames[idx] || `Other ${String(bank).padStart(2, '0')}-${sub}`,
    {
      presetIndex: 240 + idx,
      category: 'OTHER',
    }
  );
});

export const INITIAL_PRESET_PATCHES: GR55Patch[] = [
  ...INITIAL_LEAD_PATCHES,
  ...INITIAL_RHYTHM_PATCHES,
  ...INITIAL_OTHER_PATCHES,
];
