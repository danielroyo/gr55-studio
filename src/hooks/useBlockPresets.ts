import { useCallback, useEffect, useState } from 'react';
import {
  applyBlockSnapshot,
  extractBlockSnapshot,
  findMatchingPresetId,
  getBlockCompatGroup,
  loadBlockPresets,
  parseBlockPresetsJson,
  PresettableBlockId,
  saveBlockPresets,
  SavedBlockPreset,
} from '../core/blockPresets';

interface BlockClipboard {
  group: string;
  sourceBlock: PresettableBlockId;
  slices: number[][];
}

/**
 * Manages User Block Presets (localStorage) and in-memory block copy/paste clipboard.
 */
export function useBlockPresets() {
  const [presets, setPresets] = useState<SavedBlockPreset[]>(() => loadBlockPresets());
  const [clipboard, setClipboard] = useState<BlockClipboard | null>(null);

  useEffect(() => {
    saveBlockPresets(presets);
  }, [presets]);

  const copyBlock = useCallback((blockId: PresettableBlockId, rawSyx: Uint8Array) => {
    setClipboard({
      group: getBlockCompatGroup(blockId),
      sourceBlock: blockId,
      slices: extractBlockSnapshot(rawSyx, blockId),
    });
  }, []);

  const canPasteBlock = useCallback(
    (blockId: PresettableBlockId) =>
      clipboard !== null && clipboard.group === getBlockCompatGroup(blockId),
    [clipboard]
  );

  const pasteBlock = useCallback(
    (blockId: PresettableBlockId, rawSyx: Uint8Array) => {
      if (!clipboard || clipboard.group !== getBlockCompatGroup(blockId)) return null;
      return applyBlockSnapshot(rawSyx, blockId, clipboard.slices);
    },
    [clipboard]
  );

  const getPresetsForBlock = useCallback(
    (blockId: PresettableBlockId) => {
      const group = getBlockCompatGroup(blockId);
      return presets.filter((p) => p.group === group);
    },
    [presets]
  );

  const getActivePresetId = useCallback(
    (blockId: PresettableBlockId, rawSyx: Uint8Array | undefined) =>
      findMatchingPresetId(rawSyx, blockId, presets),
    [presets]
  );

  const savePreset = useCallback(
    (
      blockId: PresettableBlockId,
      name: string,
      rawSyx: Uint8Array
    ): { preset: SavedBlockPreset; overwritten: boolean } | null => {
      const trimmed = name.trim().slice(0, 24);
      if (!trimmed) return null;
      const group = getBlockCompatGroup(blockId);
      const slices = extractBlockSnapshot(rawSyx, blockId);
      const existing = presets.find(
        (p) => p.group === group && p.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (existing) {
        const updated: SavedBlockPreset = { ...existing, name: trimmed, slices };
        setPresets((prev) => prev.map((p) => (p.id === existing.id ? updated : p)));
        return { preset: updated, overwritten: true };
      }
      const entry: SavedBlockPreset = {
        id: `bp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        group,
        name: trimmed,
        slices,
      };
      setPresets((prev) => [...prev, entry]);
      return { preset: entry, overwritten: false };
    },
    [presets]
  );

  const renamePreset = useCallback((id: string, newName: string) => {
    const trimmed = newName.trim().slice(0, 24);
    if (!trimmed) return;
    setPresets((prev) => prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p)));
  }, []);

  const deletePreset = useCallback((id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const importPresetsJson = useCallback(
    (jsonText: string): number => {
      const incoming = parseBlockPresetsJson(jsonText);
      if (incoming.length === 0) return 0;
      let addedOrUpdated = 0;
      setPresets((prev) => {
        const next = [...prev];
        for (const item of incoming) {
          const idx = next.findIndex(
            (p) => p.group === item.group && p.name.toLowerCase() === item.name.toLowerCase()
          );
          if (idx >= 0) {
            next[idx] = { ...next[idx], name: item.name, slices: item.slices };
          } else {
            next.push({
              ...item,
              id: `bp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            });
          }
          addedOrUpdated++;
        }
        return next;
      });
      return addedOrUpdated;
    },
    []
  );

  return {
    allPresets: presets,
    clipboard,
    copyBlock,
    canPasteBlock,
    pasteBlock,
    getPresetsForBlock,
    getActivePresetId,
    savePreset,
    renamePreset,
    deletePreset,
    importPresetsJson,
  };
}
