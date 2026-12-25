import { SavedBlockPreset } from '../core/blockPresets';
import { GR55Patch, patchFromRawSyx } from '../core/patchModel';
import {
  decodeUserCacheSyx,
  loadImportedPatches,
  loadUserPatchCache,
  renumberImportedPatches,
} from '../core/patchMetadata';

const DB_NAME = 'gr55-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const KEY_IMPORTED = 'imported-patches';
const KEY_USER_CACHE = 'user-cache';

export interface StoredImportedPatch {
  id: string;
  name: string;
  rawSyx: Uint8Array;
}

export interface StoredUserCacheEntry {
  name: string;
  rawSyx: Uint8Array;
}

export interface WorkspaceBackupPayload {
  format: 'gr55-studio-workspace';
  version: 1;
  exportedAt: string;
  importedPatches: Array<{ id: string; name: string; b64: string }>;
  blockPresets: SavedBlockPreset[];
  patchDescriptions: Record<string, string>;
  favorites: string[];
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return globalThis.btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = globalThis.atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveImportedPatchesIdb(patches: GR55Patch[]): Promise<void> {
  const items: StoredImportedPatch[] = patches
    .filter((p) => p.rawSyx && p.rawSyx.length >= 1333)
    .map((p) => ({
      id: p.id,
      name: p.name,
      rawSyx: new Uint8Array(p.rawSyx!),
    }));
  await idbSet(KEY_IMPORTED, items);
}

export async function loadImportedPatchesIdb(): Promise<GR55Patch[] | null> {
  const stored = await idbGet<StoredImportedPatch[]>(KEY_IMPORTED);
  if (stored && Array.isArray(stored)) {
    const patches = stored
      .filter((item) => item && item.rawSyx && item.rawSyx.length >= 1333)
      .map((item, i) => {
        const syx = new Uint8Array(item.rawSyx);
        const patch = patchFromRawSyx(syx, item.id || `imp-idb-${i}`, `LIB ${String(i + 1).padStart(2, '0')}`);
        patch.category = 'LIB';
        if (item.name?.trim()) patch.name = item.name.trim();
        return patch;
      });
    return renumberImportedPatches(patches);
  }

  // One-time transparent migration from localStorage -> IndexedDB
  const legacy = loadImportedPatches();
  if (legacy.length > 0) {
    await saveImportedPatchesIdb(legacy);
    return legacy;
  }
  return null;
}

export async function saveUserCacheIdb(patches: GR55Patch[]): Promise<void> {
  const map: Record<number, StoredUserCacheEntry> = {};
  for (const p of patches) {
    if (typeof p.userIndex === 'number' && p.rawSyx && p.rawSyx.length >= 1333) {
      map[p.userIndex] = { name: p.name, rawSyx: new Uint8Array(p.rawSyx) };
    }
  }
  await idbSet(KEY_USER_CACHE, map);
}

export async function loadUserCacheIdb(): Promise<Record<number, StoredUserCacheEntry> | null> {
  const stored = await idbGet<Record<number, StoredUserCacheEntry>>(KEY_USER_CACHE);
  if (stored && typeof stored === 'object') {
    return stored;
  }

  // One-time transparent migration from localStorage -> IndexedDB
  const legacy = loadUserPatchCache();
  const entries = Object.entries(legacy);
  if (entries.length > 0) {
    const migrated: Record<number, StoredUserCacheEntry> = {};
    for (const [k, v] of entries) {
      const syx = decodeUserCacheSyx(v.b64);
      if (syx) migrated[Number(k)] = { name: v.name, rawSyx: syx };
    }
    if (Object.keys(migrated).length > 0) {
      await idbSet(KEY_USER_CACHE, migrated);
      return migrated;
    }
  }
  return null;
}

export function serializeWorkspaceBackup(params: {
  importedPatches: GR55Patch[];
  blockPresets: SavedBlockPreset[];
  patchDescriptions: Record<string, string>;
  favorites: Iterable<string>;
}): string {
  const payload: WorkspaceBackupPayload = {
    format: 'gr55-studio-workspace',
    version: 1,
    exportedAt: new Date().toISOString(),
    importedPatches: params.importedPatches
      .filter((p) => p.rawSyx && p.rawSyx.length >= 1333)
      .map((p) => ({
        id: p.id,
        name: p.name,
        b64: uint8ToBase64(p.rawSyx!),
      })),
    blockPresets: params.blockPresets,
    patchDescriptions: params.patchDescriptions,
    favorites: Array.from(params.favorites),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(jsonText: string): {
  importedPatches: GR55Patch[];
  blockPresets: SavedBlockPreset[];
  patchDescriptions: Record<string, string>;
  favorites: string[];
} {
  const parsed = JSON.parse(jsonText) as Partial<WorkspaceBackupPayload>;
  if (parsed?.format !== 'gr55-studio-workspace') {
    throw new Error('Invalid GR-55 Studio workspace backup file.');
  }

  const importedPatches: GR55Patch[] = [];
  if (Array.isArray(parsed.importedPatches)) {
    parsed.importedPatches.forEach((item, i) => {
      if (!item || typeof item.b64 !== 'string') return;
      const syx = base64ToUint8(item.b64);
      if (syx.length < 1333) return;
      const patch = patchFromRawSyx(syx, String(item.id || `ws-${i}`), `LIB ${String(i + 1).padStart(2, '0')}`);
      patch.category = 'LIB';
      if (typeof item.name === 'string' && item.name.trim()) patch.name = item.name.trim();
      importedPatches.push(patch);
    });
  }

  const blockPresets = Array.isArray(parsed.blockPresets) ? parsed.blockPresets : [];
  const patchDescriptions =
    parsed.patchDescriptions && typeof parsed.patchDescriptions === 'object'
      ? parsed.patchDescriptions
      : {};
  const favorites = Array.isArray(parsed.favorites)
    ? parsed.favorites.filter((x): x is string => typeof x === 'string')
    : [];

  return {
    importedPatches: renumberImportedPatches(importedPatches),
    blockPresets,
    patchDescriptions,
    favorites,
  };
}
