import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronRight,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Layers,
  Play,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { CHERRY_PICK_OPTIONS, PresettableBlockId } from '../core/blockPresets';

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
  onExportG5l?: (patch: T) => void;
  onExportSyx: (patch: T) => void;
  onRemove?: (patch: T) => void;
  onImportBlock?: (patch: T, sourceBlock: PresettableBlockId, targetBlock: PresettableBlockId) => void;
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
  onExportG5l,
  onExportSyx,
  onRemove,
  onImportBlock,
}: PatchContextMenuProps<T>): React.ReactElement {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [openSubmenu, setOpenSubmenu] = useState<'importBlock' | 'export' | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setConfirmRemove(false);
    setOpenSubmenu(null);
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
  const safeTop = Math.max(8, Math.min(y, window.innerHeight - (canRemove ? 320 : 285)));
  const flipSubmenuLeft = safeLeft + 224 + 168 > window.innerWidth;
  const anchorSubmenuBottom = safeTop > window.innerHeight - 380;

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
        onMouseEnter={() => setOpenSubmenu(null)}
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
        onMouseEnter={() => setOpenSubmenu(null)}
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
        onMouseEnter={() => setOpenSubmenu(null)}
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
        onMouseEnter={() => setOpenSubmenu(null)}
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

      {onImportBlock && (
        <div
          className="relative"
          onMouseEnter={() => setOpenSubmenu('importBlock')}
          onMouseLeave={() => setOpenSubmenu((curr) => (curr === 'importBlock' ? null : curr))}
        >
          <button
            type="button"
            onClick={() => setOpenSubmenu((v) => (v === 'importBlock' ? null : 'importBlock'))}
            className={`w-full flex items-center justify-between px-3 py-1.5 text-slate-200 cursor-pointer text-left ${
              openSubmenu === 'importBlock' ? 'bg-[#1f2738]' : 'hover:bg-[#1f2738]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              Import Block
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {openSubmenu === 'importBlock' && (
            <div
              className={`absolute ${flipSubmenuLeft ? 'right-full -mr-0.5' : 'left-full -ml-0.5'} ${
                anchorSubmenuBottom ? 'bottom-0' : '-top-1'
              } w-40 bg-[#141821] border border-[#323c50] rounded-lg shadow-2xl shadow-black/70 py-1 text-xs z-50`}
            >
              {CHERRY_PICK_OPTIONS.map((opt) => (
                <React.Fragment key={opt.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onImportBlock(patch, opt.sourceBlock, opt.targetBlock);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
                  >
                    <span>{opt.label}</span>
                  </button>
                  {opt.id === 'pcm2-1' && <div className="my-1 border-t border-[#242c3b]" />}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="my-1 border-t border-[#242c3b]" />

      <button
        type="button"
        onMouseEnter={() => setOpenSubmenu(null)}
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
          onMouseEnter={() => setOpenSubmenu(null)}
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

      {onExportG5l ? (
        <div
          className="relative"
          onMouseEnter={() => setOpenSubmenu('export')}
          onMouseLeave={() => setOpenSubmenu((curr) => (curr === 'export' ? null : curr))}
        >
          <button
            type="button"
            onClick={() => setOpenSubmenu((v) => (v === 'export' ? null : 'export'))}
            className={`w-full flex items-center justify-between px-3 py-1.5 text-slate-200 cursor-pointer text-left ${
              openSubmenu === 'export' ? 'bg-[#1f2738]' : 'hover:bg-[#1f2738]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Upload className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              Export Patch
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {openSubmenu === 'export' && (
            <div
              className={`absolute ${flipSubmenuLeft ? 'right-full -mr-0.5' : 'left-full -ml-0.5'} top-0 w-36 bg-[#141821] border border-[#323c50] rounded-lg shadow-2xl shadow-black/70 py-1 text-xs z-50`}
            >
              <button
                type="button"
                onClick={() => {
                  onExportG5l(patch);
                  onClose();
                }}
                className="w-full px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
              >
                Patch (.G5L)
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportSyx(patch);
                  onClose();
                }}
                className="w-full px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
              >
                SysEx (.SYX)
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            onExportSyx(patch);
            onClose();
          }}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer text-left"
        >
          <Upload className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          <span>Export .syx</span>
        </button>
      )}

      {canRemove && onRemove && (
        <>
          <div className="my-1 border-t border-[#242c3b]" />
          <button
            type="button"
            onMouseEnter={() => setOpenSubmenu(null)}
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
