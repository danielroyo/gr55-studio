import { SavedBlockPreset } from '../core/blockPresets';
import { applyPatchNameToSyx, normalizePatchName } from '../core/managerLibrary';
import { GR55Patch, patchFromRawSyx } from '../core/patchModel';
import {
  decodeUserCacheSyx,
  loadImportedPatches,
  loadUserPatchCache,
  renumberImportedPatches,
} from '../core/patchMetadata';
import { sanitizeUserSettings, UserSettings } from '../core/userSettings';

const DB_NAME = 'gr55-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const KEY_IMPORTED = 'imported-patches';
const KEY_USER_CACHE = 'user-cache';
const KEY_SAFETY_SNAPSHOTS = 'safety-snapshots';
export const MAX_SAFETY_SNAPSHOTS = 30;

export interface SafetySnapshotEntry {
  id: string;
  userIndex: number;
  bankLabel: string;
  previousName: string;
  overwrittenBy: string;
  reason: 'write' | 'restore';
  timestamp: string;
  rawSyx: Uint8Array;
}

export function prependSafetySnapshot(
  existing: SafetySnapshotEntry[],
  incoming: Omit<SafetySnapshotEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
): SafetySnapshotEntry[] {
  const entry: SafetySnapshotEntry = {
    id: incoming.id ?? `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userIndex: incoming.userIndex,
    bankLabel: incoming.bankLabel,
    previousName: incoming.previousName,
    overwrittenBy: incoming.overwrittenBy,
    reason: incoming.reason,
    timestamp: incoming.timestamp ?? new Date().toISOString(),
    rawSyx: new Uint8Array(incoming.rawSyx),
  };
  return [entry, ...existing].slice(0, MAX_SAFETY_SNAPSHOTS);
}

export interface StoredImportedPatch {
  id: string;
  name: string;
  rawSyx: Uint8Array;
}

export interface StoredUserCacheEntry {
  name: string;
  rawSyx: Uint8Array;
}

export interface SerializedSafetySnapshot {
  id: string;
  userIndex: number;
  bankLabel: string;
  previousName: string;
  overwrittenBy: string;
  reason: 'write' | 'restore';
  timestamp: string;
  b64: string;
}

export interface WorkspaceBackupPayload {
  format: 'gr55-studio-workspace';
  version: 1;
  exportedAt: string;
  userSettings?: UserSettings;
  importedPatches: Array<{ id: string; name: string; b64: string }>;
  blockPresets: SavedBlockPreset[];
  patchDescriptions: Record<string, string>;
  favorites: string[];
  safetySnapshots?: SerializedSafetySnapshot[];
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

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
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

export async function clearUserCacheStorage(): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(KEY_USER_CACHE);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    window.localStorage.removeItem('gr55-studio:user-cache:v1');
    window.localStorage.removeItem('gr55-studio:user-cache:v2');
  } catch {
    // ignore storage errors
  }
}

export async function saveSafetySnapshotsIdb(list: SafetySnapshotEntry[]): Promise<void> {
  const normalized = list.slice(0, MAX_SAFETY_SNAPSHOTS).map((item) => ({
    ...item,
    rawSyx: new Uint8Array(item.rawSyx),
  }));
  await idbSet(KEY_SAFETY_SNAPSHOTS, normalized);
}

export async function loadSafetySnapshotsIdb(): Promise<SafetySnapshotEntry[]> {
  const stored = await idbGet<SafetySnapshotEntry[]>(KEY_SAFETY_SNAPSHOTS);
  if (!stored || !Array.isArray(stored)) return [];
  return stored
    .filter((item) => item && item.rawSyx && item.rawSyx.length >= 1333)
    .slice(0, MAX_SAFETY_SNAPSHOTS)
    .map((item) => ({
      ...item,
      rawSyx: new Uint8Array(item.rawSyx),
    }));
}

export async function clearSafetySnapshotsIdb(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(KEY_SAFETY_SNAPSHOTS);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function buildSnapshotExportPatches(snapshots: SafetySnapshotEntry[]): GR55Patch[] {
  const counts = new Map<string, number>();
  for (const snap of snapshots) {
    const key = normalizePatchName(snap.previousName || 'Init Patch');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return snapshots.map((snap) => {
    const clean = (snap.previousName.trim() || 'Init Patch').slice(0, 16);
    const key = normalizePatchName(clean);
    const total = counts.get(key) ?? 1;
    if (total <= 1) {
      return patchFromRawSyx(new Uint8Array(snap.rawSyx), `snap-${snap.id}`, snap.bankLabel, snap.userIndex);
    }
    const order = (seen.get(key) ?? 0) + 1;
    seen.set(key, order);
    const suffix = ` #${order}`;
    const numberedName = `${clean.slice(0, Math.max(1, 16 - suffix.length)).trimEnd()}${suffix}`;
    const exportedSyx = applyPatchNameToSyx(snap.rawSyx, numberedName);
    return patchFromRawSyx(exportedSyx, `snap-${snap.id}`, snap.bankLabel, snap.userIndex);
  });
}

export function serializeWorkspaceBackup(params: {
  userSettings?: UserSettings;
  importedPatches: GR55Patch[];
  blockPresets: SavedBlockPreset[];
  patchDescriptions: Record<string, string>;
  favorites: Iterable<string>;
  safetySnapshots?: SafetySnapshotEntry[];
}): string {
  const payload: WorkspaceBackupPayload = {
    format: 'gr55-studio-workspace',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...(params.userSettings ? { userSettings: params.userSettings } : {}),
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
    ...(params.safetySnapshots
      ? {
          safetySnapshots: params.safetySnapshots
            .filter((s) => s.rawSyx && s.rawSyx.length >= 1333)
            .slice(0, MAX_SAFETY_SNAPSHOTS)
            .map((s) => ({
              id: s.id,
              userIndex: s.userIndex,
              bankLabel: s.bankLabel,
              previousName: s.previousName,
              overwrittenBy: s.overwrittenBy,
              reason: s.reason,
              timestamp: s.timestamp,
              b64: uint8ToBase64(s.rawSyx),
            })),
        }
      : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(jsonText: string): {
  userSettings: UserSettings | null;
  importedPatches: GR55Patch[];
  blockPresets: SavedBlockPreset[];
  patchDescriptions: Record<string, string>;
  favorites: string[];
  safetySnapshots: SafetySnapshotEntry[];
} {
  const parsed = JSON.parse(jsonText) as Partial<WorkspaceBackupPayload>;
  if (parsed?.format !== 'gr55-studio-workspace') {
    throw new Error('Invalid GR-55 Studio workspace backup file.');
  }

  const userSettings: UserSettings | null =
    parsed.userSettings && typeof parsed.userSettings === 'object' && !Array.isArray(parsed.userSettings)
      ? sanitizeUserSettings(parsed.userSettings)
      : null;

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

  const blockPresets: SavedBlockPreset[] = [];
  if (Array.isArray(parsed.blockPresets)) {
    for (const item of parsed.blockPresets) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.group === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.slices) &&
        item.slices.every(
          (slice) => Array.isArray(slice) && slice.every((b) => typeof b === 'number' && Number.isFinite(b))
        )
      ) {
        blockPresets.push({
          id: item.id,
          group: item.group,
          name: item.name.trim().slice(0, 24),
          slices: item.slices.map((slice) => slice.map((b) => b & 0x7f)),
        });
      }
    }
  }

  const patchDescriptions: Record<string, string> = {};
  if (parsed.patchDescriptions && typeof parsed.patchDescriptions === 'object' && !Array.isArray(parsed.patchDescriptions)) {
    for (const [k, v] of Object.entries(parsed.patchDescriptions)) {
      if (typeof v === 'string') patchDescriptions[k] = v;
    }
  }
  const favorites = Array.isArray(parsed.favorites)
    ? parsed.favorites.filter((x): x is string => typeof x === 'string')
    : [];

  const safetySnapshots: SafetySnapshotEntry[] = [];
  if (Array.isArray(parsed.safetySnapshots)) {
    for (const item of parsed.safetySnapshots) {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof item.b64 !== 'string' ||
        typeof item.id !== 'string' ||
        typeof item.userIndex !== 'number' ||
        !Number.isInteger(item.userIndex) ||
        item.userIndex < 0 ||
        item.userIndex > 296 ||
        typeof item.bankLabel !== 'string' ||
        typeof item.previousName !== 'string' ||
        typeof item.overwrittenBy !== 'string' ||
        typeof item.timestamp !== 'string'
      ) {
        continue;
      }
      const syx = base64ToUint8(item.b64);
      if (syx.length < 1333) continue;
      safetySnapshots.push({
        id: item.id,
        userIndex: item.userIndex,
        bankLabel: item.bankLabel,
        previousName: item.previousName,
        overwrittenBy: item.overwrittenBy,
        reason: item.reason === 'restore' ? 'restore' : 'write',
        timestamp: item.timestamp,
        rawSyx: syx,
      });
      if (safetySnapshots.length >= MAX_SAFETY_SNAPSHOTS) break;
    }
  }

  return {
    userSettings,
    importedPatches: renumberImportedPatches(importedPatches),
    blockPresets,
    patchDescriptions,
    favorites,
    safetySnapshots,
  };
}
