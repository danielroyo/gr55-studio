import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GR55Patch,
  INITIAL_LEAD_PATCHES,
  INITIAL_OTHER_PATCHES,
  INITIAL_RHYTHM_PATCHES,
  INITIAL_USER_PATCHES,
} from '../core/patchModel';
import {
  decodeUserCacheSyx,
  getPatchDescKey,
  loadImportedPatches,
  loadPatchDescriptions,
  loadUserPatchCache,
  savePatchDescriptions,
} from '../core/patchMetadata';
import {
  findImportNameConflicts,
  ImportConflictStrategy,
  mergeImportedBatch,
} from '../core/managerLibrary';
import { parsePatchFile } from '../core/g5lParser';
import {
  CommunityPatchEntry,
  fetchCommunityLibrary,
  materializeCommunityPatch,
} from '../core/communityLibrary';
import { loadFavorites, saveFavorites } from '../core/patchFilters';
import {
  clearUserCacheStorage,
  loadImportedPatchesIdb,
  loadUserCacheIdb,
  saveImportedPatchesIdb,
  saveUserCacheIdb,
} from '../storage/patchStorage';

/**
 * Domain hook encapsulating GR-55 patch library collections (User, Presets,
 * My Library, Community), IndexedDB hydration, Favorites, Patch Notes, and import queue.
 */
export function usePatchLibrary(params: {
  defaultSyx: Uint8Array;
  scanningNames: boolean;
  detailScanning: boolean;
  onNotify: (msg: string) => void;
  onImportedBankActivated: () => void;
}) {
  const { defaultSyx, scanningNames, detailScanning, onNotify, onImportedBankActivated } = params;

  const [userPatches, setUserPatches] = useState<GR55Patch[]>(() => {
    const cache = loadUserPatchCache();
    return INITIAL_USER_PATCHES.map((p) => {
      if (typeof p.userIndex !== 'number') return p;
      const hit = cache[p.userIndex];
      if (!hit) return p;
      const syx = decodeUserCacheSyx(hit.b64);
      return syx ? { ...p, name: hit.name || p.name, rawSyx: syx } : p;
    });
  });
  const [leadPatches] = useState<GR55Patch[]>(INITIAL_LEAD_PATCHES);
  const [rhythmPatches] = useState<GR55Patch[]>(INITIAL_RHYTHM_PATCHES);
  const [otherPatches] = useState<GR55Patch[]>(INITIAL_OTHER_PATCHES);
  const [importedPatches, setImportedPatches] = useState<GR55Patch[]>(() => loadImportedPatches());

  const [communityEntries, setCommunityEntries] = useState<CommunityPatchEntry[]>([]);
  const [communityCategories, setCommunityCategories] = useState<string[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const communityRequestedRef = useRef(false);

  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(loadFavorites()));
  const [patchDescriptions, setPatchDescriptions] = useState<Record<string, string>>(() =>
    loadPatchDescriptions()
  );
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    patches: GR55Patch[];
    duplicateNames: string[];
  } | null>(null);

  const userPatchesRef = useRef<GR55Patch[]>(userPatches);
  const idbHydratedRef = useRef(false);

  useEffect(() => {
    userPatchesRef.current = userPatches;
  }, [userPatches]);

  useEffect(() => {
    if (!idbHydratedRef.current) return;
    void saveImportedPatchesIdb(importedPatches);
  }, [importedPatches]);

  useEffect(() => {
    let active = true;
    void loadImportedPatchesIdb()
      .then((patches) => {
        if (!active) return;
        if (patches && patches.length > 0) {
          setImportedPatches((curr) => (patches.length >= curr.length ? patches : curr));
        }
      })
      .finally(() => {
        idbHydratedRef.current = true;
      });
    void loadUserCacheIdb().then((cache) => {
      if (!active || !cache) return;
      setUserPatches((prev) =>
        prev.map((p) => {
          if (typeof p.userIndex !== 'number' || p.rawSyx) return p;
          const hit = cache[p.userIndex];
          return hit ? { ...p, name: hit.name || p.name, rawSyx: new Uint8Array(hit.rawSyx) } : p;
        })
      );
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (scanningNames || detailScanning || !idbHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void saveUserCacheIdb(userPatches);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [scanningNames, detailScanning, userPatches]);

  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    savePatchDescriptions(patchDescriptions);
  }, [patchDescriptions]);

  const handleToggleFavorite = useCallback((favKey: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(favKey)) next.delete(favKey);
      else next.add(favKey);
      return next;
    });
  }, []);

  const handleSavePatchDescription = useCallback((patch: GR55Patch, desc: string) => {
    const key = getPatchDescKey(patch);
    setPatchDescriptions((prev) => {
      if (!desc) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: desc };
    });
  }, []);

  const applyImportBatch = useCallback(
    (fileName: string, patches: GR55Patch[], strategy: ImportConflictStrategy) => {
      const res = mergeImportedBatch(importedPatches, patches, strategy, defaultSyx);
      setImportedPatches(res.next);
      onImportedBankActivated();
      const parts: string[] = [];
      if (res.added > 0) parts.push(`${res.added} added`);
      if (res.replaced > 0) parts.push(`${res.replaced} replaced`);
      if (res.skipped > 0) parts.push(`${res.skipped} skipped`);
      onNotify(`Imported ${fileName}: ${parts.join(', ') || 'no changes'}.`);
    },
    [importedPatches, defaultSyx, onImportedBankActivated, onNotify]
  );

  const handleImportFile = useCallback(
    async (file: File) => {
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        const parsed = parsePatchFile(buf, defaultSyx, file.name);
        const duplicateNames = findImportNameConflicts(importedPatches, parsed.patches);
        if (duplicateNames.length === 0) {
          applyImportBatch(file.name, parsed.patches, 'keep_both');
        } else {
          setPendingImport({ fileName: file.name, patches: parsed.patches, duplicateNames });
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to parse file.');
      }
    },
    [defaultSyx, importedPatches, applyImportBatch, onNotify]
  );

  const ensureCommunityLoaded = useCallback(() => {
    if (communityEntries.length > 0 || communityLoading || communityRequestedRef.current) return;
    communityRequestedRef.current = true;
    setCommunityLoading(true);
    setCommunityError(null);
    fetchCommunityLibrary(defaultSyx)
      .then((data) => {
        setCommunityCategories(data.categories);
        setCommunityEntries(data.entries);
      })
      .catch((err) => {
        communityRequestedRef.current = false;
        setCommunityError(err instanceof Error ? err.message : 'Failed to load Community library.');
      })
      .finally(() => setCommunityLoading(false));
  }, [communityEntries.length, communityLoading, defaultSyx]);

  const handlePromoteCommunitySelected = useCallback(
    (entries: CommunityPatchEntry[]) => {
      if (entries.length === 0) return;
      const patches = entries.map((e) => materializeCommunityPatch(e, defaultSyx));
      const duplicateNames = findImportNameConflicts(importedPatches, patches);
      if (duplicateNames.length === 0) {
        applyImportBatch('Community', patches, 'keep_both');
      } else {
        setPendingImport({ fileName: 'Community', patches, duplicateNames });
      }
    },
    [defaultSyx, importedPatches, applyImportBatch]
  );

  const handleClearUserCache = useCallback(() => {
    void clearUserCacheStorage().then(() => {
      setUserPatches((prev) => prev.map((p) => ({ ...p, rawSyx: undefined })));
      onNotify('Cleared local USER patch cache.');
    });
  }, [onNotify]);

  return {
    userPatches,
    setUserPatches,
    userPatchesRef,
    leadPatches,
    rhythmPatches,
    otherPatches,
    importedPatches,
    setImportedPatches,
    communityEntries,
    communityCategories,
    communityLoading,
    communityError,
    ensureCommunityLoaded,
    handlePromoteCommunitySelected,
    favorites,
    setFavorites,
    handleToggleFavorite,
    patchDescriptions,
    setPatchDescriptions,
    handleSavePatchDescription,
    pendingImport,
    setPendingImport,
    applyImportBatch,
    handleImportFile,
    handleClearUserCache,
  };
}
