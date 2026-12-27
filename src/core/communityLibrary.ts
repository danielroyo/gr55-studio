import { g5lSliceToSyx } from './g5lParser';
import { extractPatchDnaFromG5lSlice, PatchDnaSummary } from './patchMetadata';
import { GR55Patch, patchFromRawSyx } from './patchModel';

const MAGIC = 'GR55COM1';
const SLICE_LEN = 1223;

export interface CommunityPatchEntry {
  id: string;
  bankLabel: string;
  name: string;
  category: string;
  sourceFile: string;
  dna: PatchDnaSummary;
  g5lSlice: Uint8Array;
}

export interface CommunityLibraryData {
  categories: string[];
  entries: CommunityPatchEntry[];
}

function hasMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  for (let i = 0; i < MAGIC.length; i++) {
    if (bytes[i] !== MAGIC.charCodeAt(i)) return false;
  }
  return true;
}

export function decodeCommunityPack(
  rawBytes: Uint8Array,
  _defaultSyx?: Uint8Array
): CommunityLibraryData {
  if (!hasMagic(rawBytes)) {
    throw new Error('Invalid community patch pack header.');
  }

  const view = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
  const hdrLen = view.getUint32(8, true);
  const hdrStart = 12;
  const hdrEnd = hdrStart + hdrLen;
  if (hdrEnd > rawBytes.length) {
    throw new Error('Corrupted community patch pack metadata.');
  }

  const jsonText = new TextDecoder().decode(rawBytes.subarray(hdrStart, hdrEnd));
  const parsed = JSON.parse(jsonText) as {
    categories: string[];
    items: Array<[string, number, string]>;
  };

  const categories = Array.isArray(parsed.categories) ? parsed.categories : [];
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  const dataStart = hdrEnd;

  const entries: CommunityPatchEntry[] = [];
  for (let i = 0; i < items.length; i++) {
    const off = dataStart + i * SLICE_LEN;
    if (off + SLICE_LEN > rawBytes.length) break;
    const [name, catIdx, sourceFile] = items[i];
    const g5lSlice = rawBytes.subarray(off, off + SLICE_LEN);
    const dna = extractPatchDnaFromG5lSlice(g5lSlice);
    entries.push({
      id: `com-${i}`,
      bankLabel: `C${String(i + 1).padStart(4, '0')}`,
      name: name || 'Patch',
      category: categories[catIdx] ?? 'Other',
      sourceFile: sourceFile ?? '',
      dna,
      g5lSlice,
    });
  }

  return { categories, entries };
}

export function materializeCommunityPatch(
  entry: CommunityPatchEntry,
  defaultSyx: Uint8Array
): GR55Patch {
  const syx = g5lSliceToSyx(entry.g5lSlice, defaultSyx);
  const patch = patchFromRawSyx(syx, entry.id, entry.bankLabel);
  patch.name = entry.name;
  patch.category = 'COM';
  patch.userIndex = undefined;
  patch.presetIndex = undefined;
  return patch;
}

export async function fetchCommunityLibrary(
  defaultSyx: Uint8Array
): Promise<CommunityLibraryData> {
  const base = import.meta.env?.BASE_URL ?? '/';
  const res = await fetch(`${base}community-patches.bin.gz`);
  if (!res.ok) {
    throw new Error(`Failed to load community patches (HTTP ${res.status}).`);
  }
  const fetched = new Uint8Array(await res.arrayBuffer());
  let rawBytes = fetched;

  if (!hasMagic(fetched)) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Browser does not support DecompressionStream.');
    }
    const stream = new Response(fetched).body!.pipeThrough(new DecompressionStream('gzip'));
    rawBytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }

  return decodeCommunityPack(rawBytes, defaultSyx);
}
