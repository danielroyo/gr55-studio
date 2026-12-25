import { useEffect, useRef } from 'react';

interface GlobalShortcutHandlers {
  disabled: boolean;
  canPaste: boolean;
  onOpenWrite: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onPaste: () => void;
}

export function useGlobalShortcuts(handlers: GlobalShortcutHandlers): void {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const h = ref.current;
      const targetEl = e.target as HTMLElement | null;
      const isEditingField =
        targetEl?.tagName === 'INPUT' ||
        targetEl?.tagName === 'TEXTAREA' ||
        targetEl?.tagName === 'SELECT' ||
        targetEl?.isContentEditable;

      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        h.onOpenWrite();
        return;
      }

      if (isEditingField || h.disabled) return;

      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) h.onRedo();
        else h.onUndo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        h.onRedo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'c') {
        const sel = window.getSelection()?.toString();
        if (!sel) {
          e.preventDefault();
          h.onCopy();
        }
      } else if ((e.ctrlKey || e.metaKey) && key === 'v') {
        if (h.canPaste) {
          e.preventDefault();
          h.onPaste();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
