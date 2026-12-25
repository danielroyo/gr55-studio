import {
  getModelingTypesForCategory,
  GR55_DATA,
  GR55Patch,
  patchFromRawSyx,
  readSyxByte,
} from './patchModel';
import { readG5lSliceByte } from './g5lParser';

const DESC_STORAGE_KEY = 'gr55-studio:patch-descriptions:v1';
const IMPORTED_STORAGE_KEY = 'gr55-studio:imported-patches:v1';
const USER_CACHE_STORAGE_KEY = 'gr55-studio:user-cache:v2';

export interface PatchDnaSummary {
  hasPcm1: boolean;
  pcm1Name: string;
  pcm1Short: string;
  hasPcm2: boolean;
  pcm2Name: string;
  pcm2Short: string;
  hasModeling: boolean;
  modelingLabel: string;
  modelingShort: string;
  hasNormalPu: boolean;
  hasAmp: boolean;
  ampName: string;
  hasMod: boolean;
  modName: string;
  hasMfx: boolean;
  mfxName: string;
  hasAltTuning: boolean;
  altTuningName: string;
  fxTags: string[];
  searchText: string;
}

export function getPatchDescKey(patch: GR55Patch): string {
  if (typeof patch.userIndex === 'number') return `user-${patch.userIndex}`;
  if (typeof patch.presetIndex === 'number') return `${patch.category.toLowerCase()}-${patch.presetIndex}`;
  return `g5l:${patch.name.trim().toLowerCase()}`;
}

export function loadPatchDescriptions(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(DESC_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function savePatchDescriptions(map: Record<string, string>): void {
  try {
    window.localStorage.setItem(DESC_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function renumberImportedPatches(patches: GR55Patch[]): GR55Patch[] {
  return patches.map((p, idx) => ({
    ...p,
    category: 'LIB',
    bankLabel: `LIB ${String(idx + 1).padStart(2, '0')}`,
  }));
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return window.btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = window.atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function saveImportedPatches(patches: GR55Patch[]): void {
  try {
    const payload = patches
      .filter((p) => p.rawSyx && p.rawSyx.length >= 1333)
      .map((p) => ({
        id: p.id,
        name: p.name,
        b64: uint8ToBase64(p.rawSyx!),
      }));
    window.localStorage.setItem(IMPORTED_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors on very large .g5l banks
  }
}

export function loadImportedPatches(): GR55Patch[] {
  try {
    const raw = window.localStorage.getItem(IMPORTED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const restored: GR55Patch[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item.b64 !== 'string') continue;
      const syx = base64ToUint8(item.b64);
      if (syx.length < 1333) continue;
      const label = `LIB ${String(i + 1).padStart(2, '0')}`;
      const patch = patchFromRawSyx(syx, String(item.id || `imp-ls-${i}`), label);
      patch.category = 'LIB';
      if (typeof item.name === 'string' && item.name.trim()) patch.name = item.name.trim();
      restored.push(patch);
    }
    return renumberImportedPatches(restored);
  } catch {
    return [];
  }
}

export interface UserPatchCacheEntry {
  name: string;
  b64: string;
}

export function loadUserPatchCache(): Record<number, UserPatchCacheEntry> {
  try {
    const raw = window.localStorage.getItem(USER_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<number, UserPatchCacheEntry>)
      : {};
  } catch {
    return {};
  }
}

export function saveUserPatchCache(patches: GR55Patch[]): void {
  try {
    const map: Record<number, UserPatchCacheEntry> = {};
    for (const p of patches) {
      if (typeof p.userIndex === 'number' && p.rawSyx && p.rawSyx.length >= 1333) {
        map[p.userIndex] = { name: p.name, b64: uint8ToBase64(p.rawSyx) };
      }
    }
    window.localStorage.setItem(USER_CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function decodeUserCacheSyx(b64: string): Uint8Array | null {
  try {
    const syx = base64ToUint8(b64);
    return syx.length >= 1333 ? syx : null;
  } catch {
    return null;
  }
}

function shortenModelingName(full: string): string {
  return full
    .replace(/^E\.Guitar[-\s]*/i, '')
    .replace(/^(?:Acoustic|Ac\.?)[-\s]*/i, '')
    .replace(/^E\.Bass[-\s]*/i, '')
    .replace(/^Synth[-\s]*/i, '')
    .trim();
}

function shortenPcmName(full: string): string {
  return full.replace(/^\d{3}\s+/, '').trim();
}

const dnaSyxCache = new WeakMap<Uint8Array, PatchDnaSummary>();

function extractPatchDnaFromReader(
  readByte: (lsb: number, offset: number, fallback?: number) => number
): PatchDnaSummary {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

  const pcm1On = readByte(0x20, 0x03, 1) === 0;
  const pcm1Idx = clamp(
    readByte(0x20, 0x01, 0) * 128 + readByte(0x20, 0x02, 0),
    0,
    Math.max(0, GR55_DATA.pcmTones.length - 1)
  );
  const pcm1Name = GR55_DATA.pcmTones[pcm1Idx]?.name ?? '';
  const pcm1Short = shortenPcmName(pcm1Name) || pcm1Name;

  const pcm2On = readByte(0x21, 0x03, 1) === 0;
  const pcm2Idx = clamp(
    readByte(0x21, 0x01, 0) * 128 + readByte(0x21, 0x02, 0),
    0,
    Math.max(0, GR55_DATA.pcmTones.length - 1)
  );
  const pcm2Name = GR55_DATA.pcmTones[pcm2Idx]?.name ?? '';
  const pcm2Short = shortenPcmName(pcm2Name) || pcm2Name;

  const modCat = clamp(readByte(0x10, 0x00, 0), 0, 3);
  const modTypes = getModelingTypesForCategory(modCat);
  const modTypeOffset = modCat === 0 ? 0x01 : modCat === 1 ? 0x02 : modCat === 2 ? 0x03 : 0x04;
  const modTypeIdx = clamp(readByte(0x10, modTypeOffset, 0), 0, Math.max(0, modTypes.length - 1));
  const modelingOn = readByte(0x10, 0x0a, 1) === 0;
  const modelingLabel = modTypes[modTypeIdx] ?? 'Modeling';
  const modelingShort = shortenModelingName(modelingLabel) || modelingLabel;

  const normalPuOn = readByte(0x02, 0x32, 1) === 0;
  const ampOn = readByte(0x07, 0x00, 0) === 1;
  const ampIdx = clamp(readByte(0x07, 0x01, 0), 0, Math.max(0, GR55_DATA.ampModels.length - 1));
  const ampName = GR55_DATA.ampModels[ampIdx] ?? '';

  const modOn = readByte(0x07, 0x15, 0) === 1;
  const modIdx = clamp(readByte(0x07, 0x16, 0), 0, Math.max(0, GR55_DATA.modTypes.length - 1));
  const modName = GR55_DATA.modTypes[modIdx] ?? '';

  const mfxOn = readByte(0x03, 0x04, 0) === 1;
  const mfxIdx = clamp(readByte(0x03, 0x05, 0), 0, Math.max(0, GR55_DATA.mfxTypes.length - 1));
  const mfxName = GR55_DATA.mfxTypes[mfxIdx] ?? '';

  const altOn = readByte(0x02, 0x34, 0) === 1;
  const altIdx = clamp(
    readByte(0x02, 0x35, 0),
    0,
    Math.max(0, GR55_DATA.altTuningTypes.length - 1)
  );
  const altTuningName = GR55_DATA.altTuningTypes[altIdx] ?? 'ALT';

  const dlyOn = readByte(0x06, 0x05, 0) === 1;
  const revOn = readByte(0x06, 0x0c, 0) === 1;
  const choOn = readByte(0x06, 0x00, 0) === 1;
  const eqOn = readByte(0x06, 0x11, 0) === 1;

  const fxTags: string[] = [];
  if (dlyOn) fxTags.push('DLY');
  if (revOn) fxTags.push('REV');
  if (choOn) fxTags.push('CHO');
  if (eqOn) fxTags.push('EQ');

  const searchText = [
    pcm1On ? `pcm1 ${pcm1Name}` : '',
    pcm2On ? `pcm2 ${pcm2Name}` : '',
    modelingOn ? `model ${modelingLabel} ${modelingShort}` : '',
    normalPuOn ? 'normal pu' : '',
    ampOn ? `amp ${ampName}` : '',
    modOn ? `mod ${modName}` : '',
    mfxOn ? `mfx ${mfxName}` : '',
    altOn ? `alt tuning ${altTuningName}` : '',
    dlyOn ? 'dl dly delay' : '',
    revOn ? 'rv rev reverb' : '',
    choOn ? 'ch cho chorus' : '',
    eqOn ? 'eq' : '',
    fxTags.join(' '),
  ]
    .join(' ')
    .toLowerCase();

  return {
    hasPcm1: pcm1On,
    pcm1Name,
    pcm1Short,
    hasPcm2: pcm2On,
    pcm2Name,
    pcm2Short,
    hasModeling: modelingOn,
    modelingLabel,
    modelingShort,
    hasNormalPu: normalPuOn,
    hasAmp: ampOn,
    ampName,
    hasMod: modOn,
    modName,
    hasMfx: mfxOn,
    mfxName,
    hasAltTuning: altOn,
    altTuningName,
    fxTags,
    searchText,
  };
}

/**
 * Fast DNA summary extractor reading only the ~20 relevant SysEx bytes directly,
 * memoized by buffer identity via WeakMap.
 */
export function extractPatchDnaFromSyx(raw: Uint8Array): PatchDnaSummary {
  const cached = dnaSyxCache.get(raw);
  if (cached) return cached;
  const summary = extractPatchDnaFromReader((lsb, offset, fb = 0) =>
    readSyxByte(raw, lsb, offset, fb)
  );
  dnaSyxCache.set(raw, summary);
  return summary;
}

/**
 * Zero-copy DNA summary extractor reading directly from a 1223-byte .g5l slice
 * without allocating a 1333B .syx buffer or recomputing checksums.
 */
export function extractPatchDnaFromG5lSlice(slice: Uint8Array): PatchDnaSummary {
  return extractPatchDnaFromReader((lsb, offset, fb = 0) =>
    readG5lSliceByte(slice, lsb, offset, fb)
  );
}

/**
 * Extract lightweight visual DNA summary directly from a patch's 1333-byte rawSyx buffer.
 * Returns null when the patch does not yet have rawSyx loaded (e.g., name-only scanned User slot).
 */
export function extractPatchDna(patch: GR55Patch): PatchDnaSummary | null {
  if (!patch.rawSyx || patch.rawSyx.length < 1333) return null;
  return extractPatchDnaFromSyx(patch.rawSyx);
}
