import { exportPatchToSyx } from './g5lParser';
import { renumberImportedPatches } from './patchMetadata';
import { arePatchBytesEqual, GR55Patch, patchFromRawSyx } from './patchModel';
import { fixPatchChecksums } from './sysex';

export type ImportConflictStrategy = 'skip' | 'replace' | 'keep_both';

export function normalizePatchName(name: string): string {
  return name.trim().toLowerCase();
}

export function applyPatchNameToSyx(rawSyx: Uint8Array, name: string): Uint8Array {
  const out = new Uint8Array(rawSyx);
  const padded = (name.trim() || 'Init Patch').slice(0, 16).padEnd(16, ' ');
  for (let i = 0; i < 16; i++) {
    const code = padded.charCodeAt(i);
    out[12 + i] = code >= 0x20 && code <= 0x7e ? code : 0x20;
  }
  return fixPatchChecksums(out);
}

export function findImportedByName(
  list: GR55Patch[],
  name: string,
  excludeId?: string
): GR55Patch | undefined {
  const key = normalizePatchName(name);
  if (!key) return undefined;
  return list.find((p) => p.id !== excludeId && normalizePatchName(p.name) === key);
}

export function suggestUniquePatchName(
  baseName: string,
  existingNames: Iterable<string>
): string {
  const clean = (baseName.trim() || 'Init Patch').slice(0, 16);
  const taken = new Set<string>();
  for (const n of existingNames) {
    taken.add(normalizePatchName(n));
  }
  if (!taken.has(normalizePatchName(clean))) {
    return clean;
  }
  for (let counter = 2; counter <= 999; counter++) {
    const suffix = ` ${counter}`;
    const maxBase = 16 - suffix.length;
    const candidate = `${clean.slice(0, Math.max(1, maxBase)).trimEnd()}${suffix}`;
    if (!taken.has(normalizePatchName(candidate))) {
      return candidate;
    }
  }
  return clean.slice(0, 16);
}

function buildManagerPatch(rawSyx: Uint8Array, id: string, name: string): GR55Patch {
  const namedSyx = applyPatchNameToSyx(rawSyx, name);
  const patch = patchFromRawSyx(namedSyx, id, 'LIB 01');
  patch.name = (name.trim() || 'Init Patch').slice(0, 16);
  patch.category = 'LIB';
  patch.userIndex = undefined;
  patch.presetIndex = undefined;
  return patch;
}

export function savePatchToManagerList(
  existing: GR55Patch[],
  rawSyx: Uint8Array,
  targetName: string,
  mode: 'update' | 'new',
  updateTargetId?: string
): { next: GR55Patch[]; savedPatch: GR55Patch } {
  const cleanName = (targetName.trim() || 'Init Patch').slice(0, 16);

  if (mode === 'update') {
    const idx = updateTargetId
      ? existing.findIndex((p) => p.id === updateTargetId)
      : existing.findIndex((p) => normalizePatchName(p.name) === normalizePatchName(cleanName));
    if (idx >= 0) {
      const targetId = existing[idx].id;
      const updated = buildManagerPatch(rawSyx, targetId, cleanName);
      const nextRaw = existing.slice();
      nextRaw[idx] = updated;
      const next = renumberImportedPatches(nextRaw);
      const savedPatch = next.find((p) => p.id === targetId) ?? next[idx];
      return { next, savedPatch };
    }
  }

  const finalName = findImportedByName(existing, cleanName)
    ? suggestUniquePatchName(cleanName, existing.map((p) => p.name))
    : cleanName;
  const newId = `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const created = buildManagerPatch(rawSyx, newId, finalName);
  const next = renumberImportedPatches([created, ...existing]);
  const savedPatch = next.find((p) => p.id === newId) ?? next[0];
  return { next, savedPatch };
}

export function findImportNameConflicts(
  existing: GR55Patch[],
  incoming: GR55Patch[]
): string[] {
  const seen = new Set<string>(existing.map((p) => normalizePatchName(p.name)));
  const conflictKeys = new Set<string>();
  const conflicts: string[] = [];

  for (const p of incoming) {
    const key = normalizePatchName(p.name);
    if (!key) continue;
    if (seen.has(key)) {
      if (!conflictKeys.has(key)) {
        conflictKeys.add(key);
        conflicts.push(p.name.trim());
      }
    } else {
      seen.add(key);
    }
  }
  return conflicts;
}

export function mergeImportedBatch(
  existing: GR55Patch[],
  incoming: GR55Patch[],
  strategy: ImportConflictStrategy,
  defaultSyx: Uint8Array
): { next: GR55Patch[]; added: number; replaced: number; skipped: number } {
  let working = existing.slice();
  const toPrepend: GR55Patch[] = [];
  let added = 0;
  let replaced = 0;
  let skipped = 0;

  const getRaw = (patch: GR55Patch) =>
    patch.rawSyx && patch.rawSyx.length >= 1333
      ? new Uint8Array(patch.rawSyx)
      : exportPatchToSyx(patch, defaultSyx);

  const makeUniqueId = (i: number) =>
    `imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;

  if (strategy === 'skip') {
    const seen = new Set<string>(working.map((p) => normalizePatchName(p.name)));
    incoming.forEach((p, i) => {
      const key = normalizePatchName(p.name);
      if (seen.has(key)) {
        skipped++;
        return;
      }
      seen.add(key);
      toPrepend.push(buildManagerPatch(getRaw(p), makeUniqueId(i), p.name));
      added++;
    });
    working = [...toPrepend.reverse(), ...working];
  } else if (strategy === 'replace') {
    incoming.forEach((p, i) => {
      const key = normalizePatchName(p.name);
      const existingIdx = working.findIndex((x) => normalizePatchName(x.name) === key);
      if (existingIdx >= 0) {
        working[existingIdx] = buildManagerPatch(getRaw(p), working[existingIdx].id, p.name);
        replaced++;
        return;
      }
      const pendingIdx = toPrepend.findIndex((x) => normalizePatchName(x.name) === key);
      if (pendingIdx >= 0) {
        toPrepend[pendingIdx] = buildManagerPatch(getRaw(p), toPrepend[pendingIdx].id, p.name);
        replaced++;
        return;
      }
      toPrepend.push(buildManagerPatch(getRaw(p), makeUniqueId(i), p.name));
      added++;
    });
    working = [...toPrepend.reverse(), ...working];
  } else {
    const takenNames = working.map((p) => p.name);
    incoming.forEach((p, i) => {
      const finalName = suggestUniquePatchName(p.name, takenNames);
      takenNames.push(finalName);
      toPrepend.push(buildManagerPatch(getRaw(p), makeUniqueId(i), finalName));
      added++;
    });
    working = [...toPrepend.reverse(), ...working];
  }

  return {
    next: renumberImportedPatches(working),
    added,
    replaced,
    skipped,
  };
}

export interface WorkspacePatchMergeAnalysis {
  newCount: number;
  identicalCount: number;
  conflictCount: number;
}

export function analyzeWorkspacePatchMerge(
  existing: GR55Patch[],
  incoming: GR55Patch[],
  defaultSyx: Uint8Array
): WorkspacePatchMergeAnalysis {
  const getRaw = (patch: GR55Patch) =>
    patch.rawSyx && patch.rawSyx.length >= 1333
      ? patch.rawSyx
      : exportPatchToSyx(patch, defaultSyx);

  const existingMap = new Map<string, Uint8Array>();
  for (const p of existing) {
    const key = normalizePatchName(p.name);
    if (key && !existingMap.has(key)) {
      existingMap.set(key, getRaw(p));
    }
  }

  let newCount = 0;
  let identicalCount = 0;
  let conflictCount = 0;

  for (const p of incoming) {
    const key = normalizePatchName(p.name);
    const inRaw = getRaw(p);
    const existingRaw = existingMap.get(key);
    if (!existingRaw) {
      newCount++;
      if (key) existingMap.set(key, inRaw);
    } else if (arePatchBytesEqual(existingRaw, inRaw)) {
      identicalCount++;
    } else {
      conflictCount++;
    }
  }

  return { newCount, identicalCount, conflictCount };
}

export function mergeWorkspacePatches(
  existing: GR55Patch[],
  incoming: GR55Patch[],
  strategy: ImportConflictStrategy,
  defaultSyx: Uint8Array
): {
  next: GR55Patch[];
  added: number;
  replaced: number;
  skipped: number;
  identicalSkipped: number;
} {
  const working = existing.slice();
  const toPrepend: GR55Patch[] = [];
  const takenNames = working.map((p) => p.name);
  let added = 0;
  let replaced = 0;
  let skipped = 0;
  let identicalSkipped = 0;

  const getRaw = (patch: GR55Patch) =>
    patch.rawSyx && patch.rawSyx.length >= 1333
      ? new Uint8Array(patch.rawSyx)
      : exportPatchToSyx(patch, defaultSyx);

  const makeUniqueId = (i: number) =>
    `imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;

  incoming.forEach((p, i) => {
    const key = normalizePatchName(p.name);
    const inRaw = getRaw(p);
    const existingIdx = working.findIndex((x) => normalizePatchName(x.name) === key);
    const pendingIdx =
      existingIdx >= 0 ? -1 : toPrepend.findIndex((x) => normalizePatchName(x.name) === key);

    if (existingIdx >= 0 || pendingIdx >= 0) {
      const matched = existingIdx >= 0 ? working[existingIdx] : toPrepend[pendingIdx];
      if (arePatchBytesEqual(getRaw(matched), inRaw)) {
        identicalSkipped++;
        return;
      }
      if (strategy === 'skip') {
        skipped++;
        return;
      }
      if (strategy === 'replace') {
        if (existingIdx >= 0) {
          working[existingIdx] = buildManagerPatch(inRaw, working[existingIdx].id, p.name);
        } else {
          toPrepend[pendingIdx] = buildManagerPatch(inRaw, toPrepend[pendingIdx].id, p.name);
        }
        replaced++;
        return;
      }
      const finalName = suggestUniquePatchName(p.name, takenNames);
      takenNames.push(finalName);
      toPrepend.push(buildManagerPatch(inRaw, makeUniqueId(i), finalName));
      added++;
      return;
    }

    takenNames.push(p.name);
    toPrepend.push(buildManagerPatch(inRaw, makeUniqueId(i), p.name));
    added++;
  });

  return {
    next: renumberImportedPatches([...toPrepend.reverse(), ...working]),
    added,
    replaced,
    skipped,
    identicalSkipped,
  };
}
