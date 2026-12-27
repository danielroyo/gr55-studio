import { EditorTabId, getModelingTypesForCategory, GR55_DATA, readSyxByte, writeSyxByte } from './patchModel';
import { decodeDelayTime3, midi127ToUi100 } from './sysex';

export type PresettableBlockId =
  | 'pcm1'
  | 'pcm2'
  | 'modeling'
  | 'amp'
  | 'mod'
  | 'mfx'
  | 'delay'
  | 'reverb'
  | 'chorus'
  | 'eq';

export interface BlockSliceSpec {
  lsb: number;
  offset: number;
  length: number;
}

export interface SavedBlockPreset {
  id: string;
  group: string;
  name: string;
  slices: number[][];
}

const STORAGE_KEY = 'gr55-studio:block-presets:v1';

export const BLOCK_SLICE_SPECS: Readonly<Record<PresettableBlockId, readonly BlockSliceSpec[]>> = {
  pcm1: [
    { lsb: 0x20, offset: 0x00, length: 35 },
    { lsb: 0x30, offset: 0x00, length: 52 },
  ],
  pcm2: [
    { lsb: 0x21, offset: 0x00, length: 35 },
    { lsb: 0x31, offset: 0x00, length: 52 },
  ],
  modeling: [
    { lsb: 0x10, offset: 0x00, length: 128 },
    { lsb: 0x11, offset: 0x00, length: 86 },
  ],
  amp: [{ lsb: 0x07, offset: 0x00, length: 0x11 }],
  mod: [{ lsb: 0x07, offset: 0x15, length: 0x48 }],
  mfx: [
    { lsb: 0x03, offset: 0x04, length: 124 },
    { lsb: 0x04, offset: 0x00, length: 114 },
    { lsb: 0x05, offset: 0x00, length: 18 },
  ],
  chorus: [{ lsb: 0x06, offset: 0x00, length: 5 }],
  delay: [{ lsb: 0x06, offset: 0x05, length: 7 }],
  reverb: [{ lsb: 0x06, offset: 0x0c, length: 5 }],
  eq: [{ lsb: 0x06, offset: 0x11, length: 13 }],
};

export function isPresettableBlock(tab: EditorTabId): tab is PresettableBlockId {
  return tab in BLOCK_SLICE_SPECS;
}

/**
 * Compatibility group allowing copy/paste & presets to be shared between PCM 1 and PCM 2.
 */
export function getBlockCompatGroup(blockId: PresettableBlockId): string {
  return blockId === 'pcm1' || blockId === 'pcm2' ? 'pcm' : blockId;
}

export function extractBlockSnapshot(rawSyx: Uint8Array, blockId: PresettableBlockId): number[][] {
  const specs = BLOCK_SLICE_SPECS[blockId];
  return specs.map((s) => {
    const out: number[] = [];
    for (let i = 0; i < s.length; i++) {
      out.push(readSyxByte(rawSyx, s.lsb, s.offset + i, 0));
    }
    return out;
  });
}

export function applyBlockSnapshot(
  rawSyx: Uint8Array,
  targetBlockId: PresettableBlockId,
  slices: number[][]
): { nextRawSyx: Uint8Array; frames: Array<[number, number, number[]]> } {
  const specs = BLOCK_SLICE_SPECS[targetBlockId];
  const nextRawSyx = new Uint8Array(rawSyx);
  const frames: Array<[number, number, number[]]> = [];

  specs.forEach((s, idx) => {
    const data = slices[idx];
    if (!data || data.length === 0) return;
    const clamped = data.slice(0, s.length).map((b) => b & 0x7f);
    for (let i = 0; i < clamped.length; i++) {
      writeSyxByte(nextRawSyx, s.lsb, s.offset + i, clamped[i]);
    }
    frames.push([s.lsb, s.offset, clamped]);
  });

  return { nextRawSyx, frames };
}

export interface CherryPickOption {
  id: string;
  label: string;
  sourceBlock: PresettableBlockId;
  targetBlock: PresettableBlockId;
}

export const CHERRY_PICK_OPTIONS: ReadonlyArray<CherryPickOption> = [
  { id: 'pcm1', label: 'PCM 1', sourceBlock: 'pcm1', targetBlock: 'pcm1' },
  { id: 'pcm2', label: 'PCM 2', sourceBlock: 'pcm2', targetBlock: 'pcm2' },
  { id: 'pcm1-2', label: 'PCM 1 → 2', sourceBlock: 'pcm1', targetBlock: 'pcm2' },
  { id: 'pcm2-1', label: 'PCM 2 → 1', sourceBlock: 'pcm2', targetBlock: 'pcm1' },
  { id: 'modeling', label: 'Modeling', sourceBlock: 'modeling', targetBlock: 'modeling' },
  { id: 'amp', label: 'AMP', sourceBlock: 'amp', targetBlock: 'amp' },
  { id: 'mod', label: 'MOD', sourceBlock: 'mod', targetBlock: 'mod' },
  { id: 'mfx', label: 'MFX', sourceBlock: 'mfx', targetBlock: 'mfx' },
  { id: 'delay', label: 'Delay', sourceBlock: 'delay', targetBlock: 'delay' },
  { id: 'reverb', label: 'Reverb', sourceBlock: 'reverb', targetBlock: 'reverb' },
  { id: 'chorus', label: 'Chorus', sourceBlock: 'chorus', targetBlock: 'chorus' },
  { id: 'eq', label: 'Master EQ', sourceBlock: 'eq', targetBlock: 'eq' },
];

export function cherryPickBlock(
  sourceSyx: Uint8Array,
  destSyx: Uint8Array,
  sourceBlock: PresettableBlockId,
  targetBlock: PresettableBlockId
): { nextRawSyx: Uint8Array; frames: Array<[number, number, number[]]> } {
  const slices = extractBlockSnapshot(sourceSyx, sourceBlock);
  return applyBlockSnapshot(destSyx, targetBlock, slices);
}

export function loadBlockPresets(): SavedBlockPreset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBlockPresets(presets: SavedBlockPreset[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Return the ID of the saved preset whose bytes match the current block exactly, or ''.
 */
export function findMatchingPresetId(
  rawSyx: Uint8Array | undefined,
  blockId: PresettableBlockId,
  presets: SavedBlockPreset[]
): string {
  if (!rawSyx || rawSyx.length < 1333) return '';
  const group = getBlockCompatGroup(blockId);
  const currentSlices = extractBlockSnapshot(rawSyx, blockId);
  for (const p of presets) {
    if (p.group !== group || p.slices.length !== currentSlices.length) continue;
    let same = true;
    for (let s = 0; s < currentSlices.length; s++) {
      const a = currentSlices[s];
      const b = p.slices[s];
      if (!b || a.length !== b.length) {
        same = false;
        break;
      }
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) {
          same = false;
          break;
        }
      }
      if (!same) break;
    }
    if (same) return p.id;
  }
  return '';
}

export function serializeBlockPresetsJson(presets: SavedBlockPreset[]): string {
  return JSON.stringify({ format: 'gr55-studio-block-presets', version: 1, presets }, null, 2);
}

export function parseBlockPresetsJson(text: string): SavedBlockPreset[] {
  const parsed = JSON.parse(text);
  const list: unknown[] | null = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.presets)
      ? parsed.presets
      : null;
  if (!list) throw new Error('Invalid block presets JSON file.');
  return list
    .filter(
      (item: unknown): item is SavedBlockPreset =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedBlockPreset).group === 'string' &&
        typeof (item as SavedBlockPreset).name === 'string' &&
        Array.isArray((item as SavedBlockPreset).slices)
    )
    .map((item: SavedBlockPreset) => ({
      id: item.id || `bp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      group: item.group,
      name: item.name.trim().slice(0, 24),
      slices: item.slices,
    }))
    .filter((item: SavedBlockPreset) => item.name.length > 0);
}

/**
 * Decode a human-readable summary of a saved block preset directly from its raw byte slices.
 */
export function describeBlockPreset(preset: SavedBlockPreset): string {
  const b0 = preset.slices[0] ?? [];
  switch (preset.group) {
    case 'amp': {
      const model = GR55_DATA.ampModels[b0[1] ?? 0] ?? `AMP #${b0[1] ?? 0}`;
      const gain = b0[2] ?? 0;
      const lvl = b0[3] ?? 0;
      const solo = (b0[5] ?? 0) === 1 ? ' • Solo' : '';
      return `${model} • Gain ${gain} • Lvl ${lvl}${solo}`;
    }
    case 'pcm': {
      const toneIdx = (b0[1] ?? 0) * 128 + (b0[2] ?? 0);
      const tone = GR55_DATA.pcmTones[toneIdx]?.name ?? `Tone #${toneIdx}`;
      const lvl = midi127ToUi100(b0[4] ?? 0);
      const oct = (b0[5] ?? 0x40) - 0x40;
      return `${tone} • Lvl ${lvl}${oct !== 0 ? ` • Oct ${oct > 0 ? `+${oct}` : oct}` : ''}`;
    }
    case 'modeling': {
      const cat = b0[0] ?? 0;
      const typeOff = cat === 0 ? 1 : cat === 1 ? 2 : cat === 2 ? 3 : 4;
      const types = getModelingTypesForCategory(cat);
      const name = types[b0[typeOff] ?? 0] ?? `Model #${b0[typeOff] ?? 0}`;
      return `${name} • Lvl ${b0[9] ?? 0}`;
    }
    case 'mod': {
      const type = GR55_DATA.modTypes[b0[1] ?? 0] ?? `MOD #${b0[1] ?? 0}`;
      const ns = (b0[0x45] ?? 0) === 1 ? 'NS ON' : 'NS OFF';
      return `${type} • ${ns}`;
    }
    case 'mfx': {
      const type = GR55_DATA.mfxTypes[b0[1] ?? 0] ?? `MFX #${b0[1] ?? 0}`;
      const panRaw = b0[2] ?? 50;
      const panStr = panRaw === 50 ? 'C' : panRaw < 50 ? `L${50 - panRaw}` : `R${panRaw - 50}`;
      return `${type} • Pan ${panStr}`;
    }
    case 'delay': {
      const type = GR55_DATA.delayTypes[b0[1] ?? 0] ?? `DLY #${b0[1] ?? 0}`;
      const ms = decodeDelayTime3(b0[2] ?? 0, b0[3] ?? 0, b0[4] ?? 0);
      const timeStr = ms > 3400 ? 'BPM Sync' : `${ms}ms`;
      return `${type} • ${timeStr} • Lvl ${b0[6] ?? 0}`;
    }
    case 'reverb': {
      const type = GR55_DATA.reverbTypes[b0[1] ?? 0] ?? `REV #${b0[1] ?? 0}`;
      return `${type} • Lvl ${b0[4] ?? 0}`;
    }
    case 'chorus': {
      const type = GR55_DATA.chorusTypes[b0[1] ?? 0] ?? `CHO #${b0[1] ?? 0}`;
      return `${type} • Lvl ${b0[4] ?? 0}`;
    }
    case 'eq': {
      const low = (b0[2] ?? 20) - 20;
      const mid = (b0[5] ?? 20) - 20;
      const high = (b0[10] ?? 20) - 20;
      const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);
      return `L ${fmt(low)} / M ${fmt(mid)} / H ${fmt(high)} dB • Lvl ${fmt((b0[11] ?? 20) - 20)}`;
    }
    default:
      return `${preset.group.toUpperCase()} preset`;
  }
}
