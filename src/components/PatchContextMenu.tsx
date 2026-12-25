import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  Play,
  Save,
  Trash2,
} from 'lucide-react';

export interface ContextMenuPatchTarget {
  id: string;
  bankLabel: string;
  name: string;
}

interface PatchContextMenuProps<T extends ContextMenuPatchTarget> {
  x: number;
  y: number;
  patch: T;
  copiedPatchName: string | null;
  showShortcuts?: boolean;
  canRemove?: boolean;
  onClose: () => void;
  onLoadAudition: (patch: T) => void;
  onOpenEditor: (patch: T) => void;
  onCopy: (patch: T) => void;
  onPaste: (patch: T) => void;
  onWrite: (patch: T) => void;
  onSaveToManager?: (patch: T) => void;
  onExportSyx: (patch: T) => void;
  onRemove?: (patch: T) => void;
}

export function PatchContextMenu<T extends ContextMenuPatchTarget>({
  x,
  y,
  patch,
  copiedPatchName,
  showShortcuts = false,
  canRemove = false,
  onClose,
  onLoadAudition,
  onOpenEditor,
  onCopy,
  onPaste,
  onWrite,
  onSaveToManager,
  onExportSyx,
  onRemove,
}: PatchContextMenuProps<T>): React.ReactElement {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setConfirmRemove(false);
  }, [patch.id]);

  useEffect(() => {
    const close = () => onCloseRef.current();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('gr55:close-context-menus', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('gr55:close-context-menus', close);
    };
  }, []);

  const safeLeft = Math.min(x, window.innerWidth - 230);
  const safeTop = Math.min(y, window.innerHeight - (canRemove ? 300 : 260));

  return (
    <div
      style={{ left: safeLeft, top: safeTop }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-56 bg-[#141821] border border-[#323c50] rounded-lg shadow-2xl shadow-black/70 py-1 text-xs"
    >
      <div className="px-3 py-1 border-b border-[#242c3b] text-[10px] font-mono-num text-orange-400 truncate">
        {patch.bankLabel} — {patch.name}
      </div>

      <button
        type="button"
        onClick={() => {
          onLoadAudition(patch);
          onClose();
        }}
        className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
      >
        <Play className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span>Load / Audition</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onOpenEditor(patch);
          onClose();
        }}
        className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
      >
        <ExternalLink className="w-3.5 h-3.5 text-orange-400 shrink-0" />
        <span>Open in Patch Editor</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onCopy(patch);
          onClose();
        }}
        className="w-full flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
      >
        <span className="flex items-center gap-2">
          <Copy className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          Copy Patch
        </span>
        {showShortcuts && <span className="text-[10px] text-slate-500">Ctrl+C</span>}
      </button>

      <button
        type="button"
        disabled={!copiedPatchName}
        onClick={() => {
          onPaste(patch);
          onClose();
        }}
        className="w-full flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] disabled:opacity-35 disabled:pointer-events-none cursor-pointer text-left"
      >
        <span className="flex items-center gap-2 truncate">
          <ClipboardPaste className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            {copiedPatchName ? `Paste "${copiedPatchName}"` : 'Paste Patch'}
          </span>
        </span>
        {showShortcuts && <span className="text-[10px] text-slate-500 shrink-0">Ctrl+V</span>}
      </button>

      <div className="my-1 border-t border-[#242c3b]" />

      <button
        type="button"
        onClick={() => {
          onWrite(patch);
          onClose();
        }}
        className="w-full flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
      >
        <span className="flex items-center gap-2">
          <Save className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          Write to User Slot…
        </span>
        {showShortcuts && <span className="text-[10px] text-slate-500">Ctrl+S</span>}
      </button>

      {onSaveToManager && (
        <button
          type="button"
          onClick={() => {
            onSaveToManager(patch);
            onClose();
          }}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
        >
          <BookmarkPlus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>Save to Library</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onExportSyx(patch);
          onClose();
        }}
        className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
      >
        <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>Export .syx</span>
      </button>

      {canRemove && onRemove && (
        <>
          <div className="my-1 border-t border-[#242c3b]" />
          <button
            type="button"
            onClick={() => {
              if (!confirmRemove) {
                setConfirmRemove(true);
                return;
              }
              onRemove(patch);
              onClose();
            }}
            className={`w-full flex items-center gap-2 px-3 py-1.5 cursor-pointer text-left ${
              confirmRemove
                ? 'bg-red-500/25 text-red-100 font-bold'
                : 'text-red-300 hover:bg-red-500/15'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>{confirmRemove ? 'Confirm Remove?' : 'Remove from List'}</span>
          </button>
        </>
      )}
    </div>
  );
}
