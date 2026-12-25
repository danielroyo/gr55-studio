import { useCallback, useEffect, useRef, useState } from 'react';
import { GR55Patch } from '../core/patchModel';

const MAX_HISTORY_ITEMS = 30;

/**
 * Manages Undo/Redo patch snapshot stacks with synchronized refs so callers
 * can mutate history safely outside React setState updaters.
 */
export function usePatchHistory() {
  const [history, setHistory] = useState<GR55Patch[]>([]);
  const [future, setFuture] = useState<GR55Patch[]>([]);
  const historyRef = useRef<GR55Patch[]>(history);
  const futureRef = useRef<GR55Patch[]>(future);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    futureRef.current = future;
  }, [future]);

  const pushSnapshot = useCallback((snapshot: GR55Patch) => {
    const nextHistory = [...historyRef.current.slice(-(MAX_HISTORY_ITEMS - 1)), snapshot];
    historyRef.current = nextHistory;
    futureRef.current = [];
    setHistory(nextHistory);
    setFuture([]);
  }, []);

  const clearHistory = useCallback(() => {
    historyRef.current = [];
    futureRef.current = [];
    setHistory([]);
    setFuture([]);
  }, []);

  const popUndo = useCallback((current: GR55Patch): { patch: GR55Patch; remaining: number } | null => {
    const h = historyRef.current;
    if (h.length === 0) return null;
    const prev = h[h.length - 1];
    const nextHistory = h.slice(0, -1);
    const nextFuture = [current, ...futureRef.current.slice(0, MAX_HISTORY_ITEMS - 1)];
    historyRef.current = nextHistory;
    futureRef.current = nextFuture;
    setHistory(nextHistory);
    setFuture(nextFuture);
    return { patch: prev, remaining: nextHistory.length };
  }, []);

  const popRedo = useCallback((current: GR55Patch): GR55Patch | null => {
    const f = futureRef.current;
    if (f.length === 0) return null;
    const next = f[0];
    const nextHistory = [...historyRef.current.slice(-(MAX_HISTORY_ITEMS - 1)), current];
    const nextFuture = f.slice(1);
    historyRef.current = nextHistory;
    futureRef.current = nextFuture;
    setHistory(nextHistory);
    setFuture(nextFuture);
    return next;
  }, []);

  return {
    canUndo: history.length > 0,
    canRedo: future.length > 0,
    firstSnapshot: () => historyRef.current[0] ?? null,
    pushSnapshot,
    clearHistory,
    popUndo,
    popRedo,
  };
}
