import fxSchemas from '../data/gr55-fx-schemas.json';
import {
  assignByteAddr,
  EQ_HIGH_CUT_LABELS,
  EQ_LOW_CUT_LABELS,
  EQ_MID_FREQ_LABELS,
  EQ_MID_Q_LABELS,
  getModelingTypesForCategory,
  GR55_DATA,
  patchFromRawSyx,
  readSyxByte,
} from './patchModel';
import { decodeDelayTime3 } from './sysex';

export interface PatchDiffEntry {
  block: string;
  label: string;
  before: string;
  after: string;
}

export interface PatchDiffSummary {
  totalChangedBytes: number;
  changedBlocks: string[];
  entries: PatchDiffEntry[];
}

interface ByteRangeSpec {
  block: string;
  lsb: number;
  offset: number;
  length: number;
}

interface FxParamOption {
  v: number;
  name: string;
}

interface FxParamSchema {
  lsb: number;
  offset: number;
  label: string;
  options?: FxParamOption[];
  min?: number;
  max?: number;
  dispMin?: number;
  dispMax?: number;
  delay3?: boolean;
}

interface FxTypeSchema {
  index: number;
  name: string;
  params: FxParamSchema[];
}

const FX_SCHEMAS = fxSchemas as { mod: FxTypeSchema[]; mfx: FxTypeSchema[] };

const DIFF_RANGES: readonly ByteRangeSpec[] = [
  { block: 'Pedal / GK', lsb: 0x00, offset: 0x11, length: 0x6f },
  { block: 'Pedal / GK', lsb: 0x01, offset: 0x04, length: 8 },
  { block: 'Pedal / GK', lsb: 0x02, offset: 0x42, length: 6 },
  { block: 'Assigns 1–8', lsb: 0x01, offset: 0x0c, length: 116 },
  { block: 'Assigns 1–8', lsb: 0x02, offset: 0x00, length: 0x24 },
  { block: 'Master / Routing', lsb: 0x02, offset: 0x24, length: 0x1e },
  { block: 'MFX', lsb: 0x03, offset: 0x00, length: 3 },
  { block: 'MFX', lsb: 0x03, offset: 0x04, length: 124 },
  { block: 'MFX', lsb: 0x04, offset: 0x00, length: 114 },
  { block: 'MFX', lsb: 0x05, offset: 0x00, length: 18 },
  { block: 'Chorus', lsb: 0x06, offset: 0x00, length: 5 },
  { block: 'Delay', lsb: 0x06, offset: 0x05, length: 7 },
  { block: 'Reverb', lsb: 0x06, offset: 0x0c, length: 5 },
  { block: 'EQ', lsb: 0x06, offset: 0x11, length: 13 },
  { block: 'AMP', lsb: 0x07, offset: 0x00, length: 0x11 },
  { block: 'MOD / NS', lsb: 0x07, offset: 0x11, length: 3 },
  { block: 'MOD / NS', lsb: 0x07, offset: 0x15, length: 0x48 },
  { block: 'Modeling', lsb: 0x10, offset: 0x00, length: 128 },
  { block: 'Modeling', lsb: 0x11, offset: 0x00, length: 86 },
  { block: 'PCM 1', lsb: 0x20, offset: 0x00, length: 35 },
  { block: 'PCM 1', lsb: 0x30, offset: 0x00, length: 52 },
  { block: 'PCM 2', lsb: 0x21, offset: 0x00, length: 35 },
  { block: 'PCM 2', lsb: 0x31, offset: 0x00, length: 52 },
];

const MODELING_CATEGORIES = ['E.GTR', 'AC', 'E.BASS', 'SYNTH'] as const;
const GAIN_SW_LABELS = ['LOW', 'MID', 'HIGH'] as const;
const GUITAR_OUT_LABELS = ['OFF', 'Normal PU', 'Modeling', 'Both'] as const;
const PORTAMENTO_SW_LABELS = ['OFF', 'ON', 'TONE'] as const;
const DELAY_BPM_NOTES = [
  '1/16',
  '1/8T',
  '1/8',
  '1/4T',
  '1/8.',
  '1/4',
  '1/2T',
  '1/4.',
  '1/2',
  '1/1',
] as const;

const onOff = (v: boolean) => (v ? 'ON' : 'OFF');
const fmtSigned = (v: number) => (v > 0 ? `+${v}` : `${v}`);
const fmtDb = (v: number) => `${v > 0 ? '+' : ''}${v}dB`;
const fmtPan = (v: number) => (v === 50 ? 'C' : v < 50 ? `L${50 - v}` : `R${v - 50}`);
const fmtDelayTime = (v: number) =>
  v > 3400 ? DELAY_BPM_NOTES[Math.max(0, Math.min(9, v - 3401))] ?? 'BPM' : `${v}ms`;

function formatFxParamValue(raw: number, param: FxParamSchema): string {
  if (param.options && param.options.length > 0) {
    return param.options.find((o) => o.v === raw)?.name ?? `${raw}`;
  }
  const min = param.min ?? 0;
  const max = param.max ?? 100;
  const dMin = param.dispMin ?? min;
  const dMax = param.dispMax ?? max;
  if (dMin === min && dMax === max) return `${raw}`;
  const ratio = max === min ? 0 : (raw - min) / (max - min);
  const val = Math.round(dMin + ratio * (dMax - dMin));
  return dMin < 0 && val > 0 ? `+${val}` : `${val}`;
}

export function diffPatchBuffers(
  savedSyx: Uint8Array | null,
  currentSyx: Uint8Array | undefined
): PatchDiffSummary {
  if (!savedSyx || !currentSyx || savedSyx.length < 1333 || currentSyx.length < 1333) {
    return { totalChangedBytes: 0, changedBlocks: [], entries: [] };
  }

  let totalChangedBytes = 0;
  const changedBytesByBlock = new Map<string, Set<string>>();

  const recordChange = (block: string, lsb: number, offset: number) => {
    totalChangedBytes++;
    let set = changedBytesByBlock.get(block);
    if (!set) {
      set = new Set<string>();
      changedBytesByBlock.set(block, set);
    }
    set.add(`${lsb}:${offset}`);
  };

  // Patch name bytes (00:01..10)
  for (let off = 0x01; off <= 0x10; off++) {
    if (readSyxByte(savedSyx, 0x00, off) !== readSyxByte(currentSyx, 0x00, off)) {
      recordChange('Name', 0x00, off);
    }
  }

  for (const r of DIFF_RANGES) {
    for (let i = 0; i < r.length; i++) {
      const off = r.offset + i;
      if (readSyxByte(savedSyx, r.lsb, off) !== readSyxByte(currentSyx, r.lsb, off)) {
        recordChange(r.block, r.lsb, off);
      }
    }
  }

  if (totalChangedBytes === 0) {
    return { totalChangedBytes: 0, changedBlocks: [], entries: [] };
  }

  const a = patchFromRawSyx(savedSyx, 'diff-a', 'A');
  const b = patchFromRawSyx(currentSyx, 'diff-b', 'B');
  const entries: PatchDiffEntry[] = [];
  const covered = new Set<string>();

  const mark = (lsb: number, offset: number, length = 1) => {
    for (let i = 0; i < length; i++) {
      covered.add(`${lsb}:${offset + i}`);
    }
  };

  const push = (
    block: string,
    label: string,
    before: string,
    after: string,
    addrs?: Array<[number, number, number?]>
  ) => {
    if (addrs) {
      for (const [lsb, off, len] of addrs) mark(lsb, off, len ?? 1);
    }
    if (before !== after) entries.push({ block, label, before, after });
  };

  // Name
  push('Name', 'Patch Name', a.name, b.name, [[0x00, 0x01, 16]]);

  // Master / Routing
  push('Master / Routing', 'Patch Level', `${a.patchLevel}`, `${b.patchLevel}`, [[0x02, 0x30, 2]]);
  push('Master / Routing', 'Patch Tempo', `${a.patchTempo} BPM`, `${b.patchTempo} BPM`, [[0x02, 0x3c, 2]]);
  push('Master / Routing', 'Structure', `Structure ${a.structure}`, `Structure ${b.structure}`, [[0x02, 0x2c]]);
  push('Master / Routing', 'Normal PU', onOff(a.normalPuEnabled), onOff(b.normalPuEnabled), [[0x02, 0x32]]);
  push('Master / Routing', 'Normal PU Level', `${a.normalPuLevel}`, `${b.normalPuLevel}`, [[0x02, 0x33]]);
  push('Master / Routing', 'Normal PU Route', a.normalPuRoute, b.normalPuRoute, [[0x02, 0x2e]]);
  push(
    'Master / Routing',
    'Guitar Out',
    GUITAR_OUT_LABELS[a.guitarOut] ?? `#${a.guitarOut}`,
    GUITAR_OUT_LABELS[b.guitarOut] ?? `#${b.guitarOut}`,
    [[0x02, 0x25]]
  );
  push(
    'Master / Routing',
    'GK Set',
    a.gkSet === 0 ? 'SYSTEM' : `GK Set ${a.gkSet}`,
    b.gkSet === 0 ? 'SYSTEM' : `GK Set ${b.gkSet}`,
    [[0x02, 0x24]]
  );
  push('Master / Routing', 'Alt-Tuning Switch', onOff(a.altTuning.enabled), onOff(b.altTuning.enabled), [[0x02, 0x34]]);
  push(
    'Master / Routing',
    'Alt-Tuning Type',
    GR55_DATA.altTuningTypes[a.altTuning.type] ?? `#${a.altTuning.type}`,
    GR55_DATA.altTuningTypes[b.altTuning.type] ?? `#${b.altTuning.type}`,
    [[0x02, 0x35]]
  );
  push(
    'Master / Routing',
    'Alt-Tuning Strings',
    a.altTuning.userShift.map(fmtSigned).join('/'),
    b.altTuning.userShift.map(fmtSigned).join('/'),
    [[0x02, 0x36, 6]]
  );

  // PCM 1 & PCM 2
  for (const [block, lsb, chA, chB] of [
    ['PCM 1', 0x20, a.pcm1, b.pcm1],
    ['PCM 2', 0x21, a.pcm2, b.pcm2],
  ] as const) {
    push(block, 'Switch', onOff(chA.enabled), onOff(chB.enabled), [[lsb, 0x03]]);
    push(
      block,
      'Tone',
      GR55_DATA.pcmTones[chA.toneIndex]?.name ?? `#${chA.toneIndex}`,
      GR55_DATA.pcmTones[chB.toneIndex]?.name ?? `#${chB.toneIndex}`,
      [[lsb, 0x01, 2]]
    );
    push(block, 'Level', `${chA.level}`, `${chB.level}`, [[lsb, 0x04]]);
    push(block, 'Octave', fmtSigned(chA.octave), fmtSigned(chB.octave), [[lsb, 0x05]]);
    push(block, 'Chromatic', onOff(chA.chromatic), onOff(chB.chromatic), [[lsb, 0x06]]);
    push(block, 'Legato', onOff(chA.legato), onOff(chB.legato), [[lsb, 0x07]]);
    push(block, 'Nuance', onOff(chA.nuance), onOff(chB.nuance), [[lsb, 0x08]]);
    push(block, 'Pan', fmtPan(chA.pan), fmtPan(chB.pan), [[lsb, 0x09]]);
    push(block, 'Pitch Shift', fmtSigned(chA.pitchShift), fmtSigned(chB.pitchShift), [[lsb, 0x0a]]);
    push(block, 'Pitch Fine', fmtSigned(chA.pitchFine), fmtSigned(chB.pitchFine), [[lsb, 0x0b]]);
    push(
      block,
      'Portamento',
      `${PORTAMENTO_SW_LABELS[chA.portamentoSw] ?? chA.portamentoSw} (${chA.portamentoTime})`,
      `${PORTAMENTO_SW_LABELS[chB.portamentoSw] ?? chB.portamentoSw} (${chB.portamentoTime})`,
      [[lsb, 0x0c, 3]]
    );
    push(block, 'String Levels', chA.stringLevels.join('/'), chB.stringLevels.join('/'), [[lsb, 0x10, 6]]);
    push(block, 'Route', chA.route, chB.route, [[lsb, 0x16]]);
  }

  // Modeling
  const modListA = getModelingTypesForCategory(a.modeling.category);
  const modListB = getModelingTypesForCategory(b.modeling.category);
  push('Modeling', 'Switch', onOff(a.modeling.enabled), onOff(b.modeling.enabled), [[0x10, 0x0a]]);
  push(
    'Modeling',
    'Category',
    MODELING_CATEGORIES[a.modeling.category] ?? `#${a.modeling.category}`,
    MODELING_CATEGORIES[b.modeling.category] ?? `#${b.modeling.category}`,
    [[0x10, 0x00]]
  );
  push(
    'Modeling',
    'Model',
    modListA[a.modeling.type] ?? `#${a.modeling.type}`,
    modListB[b.modeling.type] ?? `#${b.modeling.type}`,
    [[0x10, 0x01, 4]]
  );
  push('Modeling', 'Level', `${a.modeling.level}`, `${b.modeling.level}`, [[0x10, 0x09]]);
  push('Modeling', 'Route', a.modeling.route, b.modeling.route, [[0x02, 0x2d]]);
  push('Modeling', 'String Levels', a.modeling.stringLevels.join('/'), b.modeling.stringLevels.join('/'), [
    [0x10, 0x0b, 6],
  ]);
  push(
    'Modeling',
    'String Pitch Shift',
    a.modeling.stringPitchShift.map(fmtSigned).join('/'),
    b.modeling.stringPitchShift.map(fmtSigned).join('/'),
    [[0x10, 0x11, 12]]
  );
  push(
    'Modeling',
    'String Pitch Fine',
    a.modeling.stringPitchFine.map(fmtSigned).join('/'),
    b.modeling.stringPitchFine.map(fmtSigned).join('/'),
    [[0x10, 0x11, 12]]
  );
  push('Modeling', '12-String', onOff(a.modeling.twelveStrEnabled), onOff(b.modeling.twelveStrEnabled), [
    [0x10, 0x1d],
  ]);
  push('Modeling', '12-String Direct', `${a.modeling.twelveStrDirect}`, `${b.modeling.twelveStrDirect}`, [
    [0x10, 0x1e],
  ]);
  push(
    'Modeling',
    '12-String Shift',
    a.modeling.twelveStrShift.map(fmtSigned).join('/'),
    b.modeling.twelveStrShift.map(fmtSigned).join('/'),
    [[0x10, 0x1f, 12]]
  );
  push('Modeling', 'Model NS', onOff(a.modeling.nsEnabled), onOff(b.modeling.nsEnabled), [[0x10, 0x2b]]);
  push(
    'Modeling',
    'Model NS Thresh/Rel',
    `${a.modeling.nsThreshold}/${a.modeling.nsRelease}`,
    `${b.modeling.nsThreshold}/${b.modeling.nsRelease}`,
    [[0x10, 0x2c, 2]]
  );

  // AMP
  push('AMP', 'Switch', onOff(a.amp.enabled), onOff(b.amp.enabled), [[0x07, 0x00]]);
  push(
    'AMP',
    'Model',
    GR55_DATA.ampModels[a.amp.type] ?? `#${a.amp.type}`,
    GR55_DATA.ampModels[b.amp.type] ?? `#${b.amp.type}`,
    [[0x07, 0x01]]
  );
  push('AMP', 'Gain', `${a.amp.gain}`, `${b.amp.gain}`, [[0x07, 0x02]]);
  push('AMP', 'Level', `${a.amp.level}`, `${b.amp.level}`, [[0x07, 0x03]]);
  push('AMP', 'Gain Sw', GAIN_SW_LABELS[a.amp.gainSw], GAIN_SW_LABELS[b.amp.gainSw], [[0x07, 0x04]]);
  push('AMP', 'Solo', onOff(a.amp.solo), onOff(b.amp.solo), [[0x07, 0x05]]);
  push('AMP', 'Solo Level', `${a.amp.soloLevel}`, `${b.amp.soloLevel}`, [[0x07, 0x06]]);
  push('AMP', 'Bass', `${a.amp.bass}`, `${b.amp.bass}`, [[0x07, 0x07]]);
  push('AMP', 'Middle', `${a.amp.middle}`, `${b.amp.middle}`, [[0x07, 0x08]]);
  push('AMP', 'Treble', `${a.amp.treble}`, `${b.amp.treble}`, [[0x07, 0x09]]);
  push('AMP', 'Presence', `${a.amp.presence}`, `${b.amp.presence}`, [[0x07, 0x0a]]);
  push('AMP', 'Bright', onOff(a.amp.bright), onOff(b.amp.bright), [[0x07, 0x0b]]);
  push(
    'AMP',
    'Speaker',
    GR55_DATA.cabinetTypes[a.amp.cabinet] ?? `#${a.amp.cabinet}`,
    GR55_DATA.cabinetTypes[b.amp.cabinet] ?? `#${b.amp.cabinet}`,
    [[0x07, 0x0c]]
  );
  push(
    'AMP',
    'Mic Type',
    GR55_DATA.micTypes[a.amp.micType] ?? `#${a.amp.micType}`,
    GR55_DATA.micTypes[b.amp.micType] ?? `#${b.amp.micType}`,
    [[0x07, 0x0d]]
  );
  push(
    'AMP',
    'Mic Distance',
    a.amp.micDistance === 1 ? 'On Mic' : 'Off Mic',
    b.amp.micDistance === 1 ? 'On Mic' : 'Off Mic',
    [[0x07, 0x0e]]
  );
  push(
    'AMP',
    'Mic Position',
    a.amp.micPosition === 0 ? 'CTR' : `${a.amp.micPosition}cm`,
    b.amp.micPosition === 0 ? 'CTR' : `${b.amp.micPosition}cm`,
    [[0x07, 0x0f]]
  );
  push('AMP', 'Mic Level', `${a.amp.micLevel}`, `${b.amp.micLevel}`, [[0x07, 0x10]]);

  // MOD / NS
  push('MOD / NS', 'MOD Switch', onOff(a.mod.enabled), onOff(b.mod.enabled), [[0x07, 0x15]]);
  push(
    'MOD / NS',
    'MOD Type',
    GR55_DATA.modTypes[a.mod.type] ?? `#${a.mod.type}`,
    GR55_DATA.modTypes[b.mod.type] ?? `#${b.mod.type}`,
    [[0x07, 0x16]]
  );
  push('MOD / NS', 'MOD Pan', fmtPan(a.mod.level), fmtPan(b.mod.level), [[0x07, 0x17]]);
  push('MOD / NS', 'NS Switch', onOff(a.mod.ns.enabled), onOff(b.mod.ns.enabled), [[0x07, 0x5a]]);
  push('MOD / NS', 'NS Threshold', `${a.mod.ns.threshold}`, `${b.mod.ns.threshold}`, [[0x07, 0x5b]]);
  push('MOD / NS', 'NS Release', `${a.mod.ns.release}`, `${b.mod.ns.release}`, [[0x07, 0x5c]]);
  push('MOD / NS', 'CHO Send', `${a.chorus.sendMod ?? 0}`, `${b.chorus.sendMod ?? 0}`, [[0x07, 0x11]]);
  push('MOD / NS', 'DLY Send', `${a.delay.sendMod ?? 0}`, `${b.delay.sendMod ?? 0}`, [[0x07, 0x12]]);
  push('MOD / NS', 'REV Send', `${a.reverb.sendMod ?? 0}`, `${b.reverb.sendMod ?? 0}`, [[0x07, 0x13]]);

  // Dynamic MOD parameters (when same MOD type)
  if (a.mod.type === b.mod.type) {
    const modSchema = FX_SCHEMAS.mod[b.mod.type];
    if (modSchema) {
      for (const param of modSchema.params) {
        if (param.delay3) {
          const v0 = decodeDelayTime3(
            readSyxByte(savedSyx, param.lsb, param.offset),
            readSyxByte(savedSyx, param.lsb, param.offset + 1),
            readSyxByte(savedSyx, param.lsb, param.offset + 2)
          );
          const v1 = decodeDelayTime3(
            readSyxByte(currentSyx, param.lsb, param.offset),
            readSyxByte(currentSyx, param.lsb, param.offset + 1),
            readSyxByte(currentSyx, param.lsb, param.offset + 2)
          );
          push('MOD / NS', param.label, `${v0}ms`, `${v1}ms`, [[param.lsb, param.offset, 3]]);
        } else {
          const v0 = readSyxByte(savedSyx, param.lsb, param.offset);
          const v1 = readSyxByte(currentSyx, param.lsb, param.offset);
          push(
            'MOD / NS',
            param.label,
            formatFxParamValue(v0, param),
            formatFxParamValue(v1, param),
            [[param.lsb, param.offset]]
          );
        }
      }
    }
  }

  // MFX
  push('MFX', 'Switch', onOff(a.mfx.enabled), onOff(b.mfx.enabled), [[0x03, 0x04]]);
  push(
    'MFX',
    'Type',
    GR55_DATA.mfxTypes[a.mfx.type] ?? `#${a.mfx.type}`,
    GR55_DATA.mfxTypes[b.mfx.type] ?? `#${b.mfx.type}`,
    [[0x03, 0x05]]
  );
  push('MFX', 'Pan', fmtPan(a.mfx.level), fmtPan(b.mfx.level), [[0x03, 0x06]]);
  push('MFX', 'CHO Send', `${a.chorus.sendMfx ?? 0}`, `${b.chorus.sendMfx ?? 0}`, [[0x03, 0x00]]);
  push('MFX', 'DLY Send', `${a.delay.sendMfx ?? 0}`, `${b.delay.sendMfx ?? 0}`, [[0x03, 0x01]]);
  push('MFX', 'REV Send', `${a.reverb.sendMfx ?? 0}`, `${b.reverb.sendMfx ?? 0}`, [[0x03, 0x02]]);

  // Dynamic MFX parameters (when same MFX type)
  if (a.mfx.type === b.mfx.type) {
    const mfxSchema = FX_SCHEMAS.mfx[b.mfx.type];
    if (mfxSchema) {
      for (const param of mfxSchema.params) {
        if (param.delay3) {
          const v0 = decodeDelayTime3(
            readSyxByte(savedSyx, param.lsb, param.offset),
            readSyxByte(savedSyx, param.lsb, param.offset + 1),
            readSyxByte(savedSyx, param.lsb, param.offset + 2)
          );
          const v1 = decodeDelayTime3(
            readSyxByte(currentSyx, param.lsb, param.offset),
            readSyxByte(currentSyx, param.lsb, param.offset + 1),
            readSyxByte(currentSyx, param.lsb, param.offset + 2)
          );
          push('MFX', param.label, `${v0}ms`, `${v1}ms`, [[param.lsb, param.offset, 3]]);
        } else {
          const v0 = readSyxByte(savedSyx, param.lsb, param.offset);
          const v1 = readSyxByte(currentSyx, param.lsb, param.offset);
          push(
            'MFX',
            param.label,
            formatFxParamValue(v0, param),
            formatFxParamValue(v1, param),
            [[param.lsb, param.offset]]
          );
        }
      }
    }
  }

  // Delay
  push('Delay', 'Switch', onOff(a.delay.enabled), onOff(b.delay.enabled), [[0x06, 0x05]]);
  push(
    'Delay',
    'Type',
    GR55_DATA.delayTypes[a.delay.type] ?? `#${a.delay.type}`,
    GR55_DATA.delayTypes[b.delay.type] ?? `#${b.delay.type}`,
    [[0x06, 0x06]]
  );
  push('Delay', 'Time', fmtDelayTime(a.delay.param1), fmtDelayTime(b.delay.param1), [[0x06, 0x07, 3]]);
  push('Delay', 'Feedback', `${a.delay.param2}`, `${b.delay.param2}`, [[0x06, 0x0a]]);
  push('Delay', 'Level', `${a.delay.level}`, `${b.delay.level}`, [[0x06, 0x0b]]);
  push('Delay', 'Bypass Send', `${a.delay.sendBypass ?? 0}`, `${b.delay.sendBypass ?? 0}`, [[0x02, 0x3f]]);

  // Reverb
  push('Reverb', 'Switch', onOff(a.reverb.enabled), onOff(b.reverb.enabled), [[0x06, 0x0c]]);
  push(
    'Reverb',
    'Type',
    GR55_DATA.reverbTypes[a.reverb.type] ?? `#${a.reverb.type}`,
    GR55_DATA.reverbTypes[b.reverb.type] ?? `#${b.reverb.type}`,
    [[0x06, 0x0d]]
  );
  push(
    'Reverb',
    'Time',
    `${((a.reverb.param1 + 1) / 10).toFixed(1)}s`,
    `${((b.reverb.param1 + 1) / 10).toFixed(1)}s`,
    [[0x06, 0x0e]]
  );
  push(
    'Reverb',
    'High Cut',
    EQ_HIGH_CUT_LABELS[a.reverb.param2] ?? `${a.reverb.param2}`,
    EQ_HIGH_CUT_LABELS[b.reverb.param2] ?? `${b.reverb.param2}`,
    [[0x06, 0x0f]]
  );
  push('Reverb', 'Level', `${a.reverb.level}`, `${b.reverb.level}`, [[0x06, 0x10]]);
  push('Reverb', 'Bypass Send', `${a.reverb.sendBypass ?? 0}`, `${b.reverb.sendBypass ?? 0}`, [[0x02, 0x40]]);

  // Chorus
  push('Chorus', 'Switch', onOff(a.chorus.enabled), onOff(b.chorus.enabled), [[0x06, 0x00]]);
  push(
    'Chorus',
    'Type',
    GR55_DATA.chorusTypes[a.chorus.type] ?? `#${a.chorus.type}`,
    GR55_DATA.chorusTypes[b.chorus.type] ?? `#${b.chorus.type}`,
    [[0x06, 0x01]]
  );
  push('Chorus', 'Rate', `${a.chorus.param1}`, `${b.chorus.param1}`, [[0x06, 0x02]]);
  push('Chorus', 'Depth', `${a.chorus.param2}`, `${b.chorus.param2}`, [[0x06, 0x03]]);
  push('Chorus', 'Level', `${a.chorus.level}`, `${b.chorus.level}`, [[0x06, 0x04]]);
  push('Chorus', 'Bypass Send', `${a.chorus.sendBypass ?? 0}`, `${b.chorus.sendBypass ?? 0}`, [[0x02, 0x3e]]);

  // EQ
  push('EQ', 'Switch', onOff(a.eq.enabled), onOff(b.eq.enabled), [[0x06, 0x11]]);
  push(
    'EQ',
    'Low Cut',
    EQ_LOW_CUT_LABELS[a.eq.lowCut] ?? `${a.eq.lowCut}`,
    EQ_LOW_CUT_LABELS[b.eq.lowCut] ?? `${b.eq.lowCut}`,
    [[0x06, 0x12]]
  );
  push('EQ', 'Low Gain', fmtDb(a.eq.lowGain), fmtDb(b.eq.lowGain), [[0x06, 0x13]]);
  push(
    'EQ',
    'Lo-Mid Freq',
    EQ_MID_FREQ_LABELS[a.eq.lowMidFreq] ?? `${a.eq.lowMidFreq}`,
    EQ_MID_FREQ_LABELS[b.eq.lowMidFreq] ?? `${b.eq.lowMidFreq}`,
    [[0x06, 0x14]]
  );
  push(
    'EQ',
    'Lo-Mid Q',
    EQ_MID_Q_LABELS[a.eq.lowMidQ] ?? `${a.eq.lowMidQ}`,
    EQ_MID_Q_LABELS[b.eq.lowMidQ] ?? `${b.eq.lowMidQ}`,
    [[0x06, 0x15]]
  );
  push('EQ', 'Lo-Mid Gain', fmtDb(a.eq.lowMidGain), fmtDb(b.eq.lowMidGain), [[0x06, 0x16]]);
  push(
    'EQ',
    'Hi-Mid Freq',
    EQ_MID_FREQ_LABELS[a.eq.highMidFreq] ?? `${a.eq.highMidFreq}`,
    EQ_MID_FREQ_LABELS[b.eq.highMidFreq] ?? `${b.eq.highMidFreq}`,
    [[0x06, 0x17]]
  );
  push(
    'EQ',
    'Hi-Mid Q',
    EQ_MID_Q_LABELS[a.eq.highMidQ] ?? `${a.eq.highMidQ}`,
    EQ_MID_Q_LABELS[b.eq.highMidQ] ?? `${b.eq.highMidQ}`,
    [[0x06, 0x18]]
  );
  push('EQ', 'Hi-Mid Gain', fmtDb(a.eq.highMidGain), fmtDb(b.eq.highMidGain), [[0x06, 0x19]]);
  push(
    'EQ',
    'High Cut',
    EQ_HIGH_CUT_LABELS[a.eq.highCut] ?? `${a.eq.highCut}`,
    EQ_HIGH_CUT_LABELS[b.eq.highCut] ?? `${b.eq.highCut}`,
    [[0x06, 0x1a]]
  );
  push('EQ', 'High Gain', fmtDb(a.eq.highGain), fmtDb(b.eq.highGain), [[0x06, 0x1b]]);
  push('EQ', 'Level', fmtDb(a.eq.level), fmtDb(b.eq.level), [[0x06, 0x1c]]);
  push('EQ', 'Character', fmtSigned(a.eq.character - 3), fmtSigned(b.eq.character - 3), [[0x06, 0x1d]]);

  // Pedal / GK
  push('Pedal / GK', 'CTL Init', onOff(a.pedals.ctlStatus === 1), onOff(b.pedals.ctlStatus === 1), [[0x00, 0x11]]);
  push(
    'Pedal / GK',
    'CTL Function',
    GR55_DATA.ctlFunctions[a.pedals.ctlFn] ?? `#${a.pedals.ctlFn}`,
    GR55_DATA.ctlFunctions[b.pedals.ctlFn] ?? `#${b.pedals.ctlFn}`,
    [[0x00, 0x12]]
  );
  push(
    'Pedal / GK',
    'EXP (OFF)',
    GR55_DATA.expFunctions[a.pedals.expOffFn] ?? `#${a.pedals.expOffFn}`,
    GR55_DATA.expFunctions[b.pedals.expOffFn] ?? `#${b.pedals.expOffFn}`,
    [[0x00, 0x1f]]
  );
  push(
    'Pedal / GK',
    'EXP (ON)',
    GR55_DATA.expFunctions[a.pedals.expOnFn] ?? `#${a.pedals.expOnFn}`,
    GR55_DATA.expFunctions[b.pedals.expOnFn] ?? `#${b.pedals.expOnFn}`,
    [[0x00, 0x36]]
  );
  push(
    'Pedal / GK',
    'EXP SW Init',
    onOff(a.pedals.expSwStatus === 1),
    onOff(b.pedals.expSwStatus === 1),
    [[0x00, 0x4d]]
  );
  push(
    'Pedal / GK',
    'EXP SW Function',
    GR55_DATA.expSwFunctions[a.pedals.expSwFn] ?? `#${a.pedals.expSwFn}`,
    GR55_DATA.expSwFunctions[b.pedals.expSwFn] ?? `#${b.pedals.expSwFn}`,
    [[0x00, 0x4e]]
  );
  push(
    'Pedal / GK',
    'GK VOL',
    GR55_DATA.expFunctions[a.pedals.gkVolFn] ?? `#${a.pedals.gkVolFn}`,
    GR55_DATA.expFunctions[b.pedals.gkVolFn] ?? `#${b.pedals.gkVolFn}`,
    [[0x00, 0x5b]]
  );
  push(
    'Pedal / GK',
    'GK S1',
    GR55_DATA.gkSwFunctions[a.pedals.gkS1Fn] ?? `#${a.pedals.gkS1Fn}`,
    GR55_DATA.gkSwFunctions[b.pedals.gkS1Fn] ?? `#${b.pedals.gkS1Fn}`,
    [[0x00, 0x72]]
  );
  push(
    'Pedal / GK',
    'GK S2',
    GR55_DATA.gkSwFunctions[a.pedals.gkS2Fn] ?? `#${a.pedals.gkS2Fn}`,
    GR55_DATA.gkSwFunctions[b.pedals.gkS2Fn] ?? `#${b.pedals.gkS2Fn}`,
    [[0x00, 0x7f]]
  );

  // Assigns 1–8 (all 13 fields covered)
  const fmtAssign = (asg: (typeof a.assigns)[number]) => {
    if (!asg.enabled) return 'OFF';
    const src = GR55_DATA.assignSources[asg.source] ?? `SRC ${asg.source}`;
    const tgt = GR55_DATA.assignTargets[asg.targetIndex] ?? `TGT ${asg.targetIndex}`;
    const mode = asg.mode === 1 ? 'Toggle' : 'Moment';
    return `ON · ${src} (${mode} ${asg.rangeLow}-${asg.rangeHigh}) → ${tgt} (${asg.targetMin}..${asg.targetMax})`;
  };
  for (let i = 0; i < 8; i++) {
    const asgA = a.assigns[i];
    const asgB = b.assigns[i];
    for (let rel = 0; rel < 19; rel++) {
      const [lsb, off] = assignByteAddr(i, rel);
      mark(lsb, off);
    }
    if (!asgA || !asgB) continue;
    const changed =
      asgA.enabled !== asgB.enabled ||
      asgA.targetIndex !== asgB.targetIndex ||
      asgA.targetMin !== asgB.targetMin ||
      asgA.targetMax !== asgB.targetMax ||
      asgA.source !== asgB.source ||
      asgA.mode !== asgB.mode ||
      asgA.rangeLow !== asgB.rangeLow ||
      asgA.rangeHigh !== asgB.rangeHigh ||
      asgA.intTrigger !== asgB.intTrigger ||
      asgA.intTime !== asgB.intTime ||
      asgA.intCurve !== asgB.intCurve ||
      asgA.waveRate !== asgB.waveRate ||
      asgA.waveForm !== asgB.waveForm;
    if (changed) {
      const beforeStr = fmtAssign(asgA);
      const afterStr = fmtAssign(asgB);
      entries.push({
        block: 'Assigns 1–8',
        label: `Assign ${i + 1}`,
        before: beforeStr,
        after: beforeStr === afterStr ? `${afterStr} (sub-params)` : afterStr,
      });
    }
  }

  // Report any remaining changed bytes not covered by named rows (never hide secondary edits!)
  const blocksWithEntries = new Set(entries.map((e) => e.block));
  for (const [block, byteSet] of changedBytesByBlock.entries()) {
    let uncoveredCount = 0;
    for (const key of byteSet) {
      if (!covered.has(key)) uncoveredCount++;
    }
    if (uncoveredCount > 0) {
      entries.push({
        block,
        label: blocksWithEntries.has(block) ? 'Other parameters' : 'Parameters',
        before: 'Saved',
        after: blocksWithEntries.has(block)
          ? `+${uncoveredCount}B`
          : `Modified (${uncoveredCount}B)`,
      });
    }
  }

  return {
    totalChangedBytes,
    changedBlocks: Array.from(changedBytesByBlock.keys()),
    entries,
  };
}
