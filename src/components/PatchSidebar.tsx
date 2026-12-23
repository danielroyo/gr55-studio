import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardPaste,
  Copy,
  Download,
  FolderOpen,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { StudioSelect } from './StudioSelect';

export type LibraryBank = 'user' | 'lead' | 'rhythm' | 'other' | 'imported';

interface PatchSidebarProps {
  bank: LibraryBank;
  onBankChange: (bank: LibraryBank) => void;
  userPatches: GR55Patch[];
  leadPatches: GR55Patch[];
  rhythmPatches: GR55Patch[];
  otherPatches: GR55Patch[];
  importedPatches: GR55Patch[];
  activePatchId: string;
  isDirty: boolean;
  copiedPatchName: string | null;
  onSelectPatch: (patch: GR55Patch) => void;
  onCopyPatch: (patch: GR55Patch) => void;
  onPastePatch: (patch: GR55Patch) => void;
  onExportPatch: (patch: GR55Patch) => void;
  onImportFile: (file: File) => void;
  onOpenWriteModal: () => void;
  onInitPatch: () => void;
  onRevertPatch: () => void;
}

export const PatchSidebar: React.FC<PatchSidebarProps> = ({
  bank,
  onBankChange,
  userPatches,
  leadPatches,
  rhythmPatches,
  otherPatches,
  importedPatches,
  activePatchId,
  isDirty,
  copiedPatchName,
  onSelectPatch,
  onCopyPatch,
  onPastePatch,
  onExportPatch,
  onImportFile,
  onOpenWriteModal,
  onInitPatch,
  onRevertPatch,
}) => {
  const [query, setQuery] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; patch: GR55Patch } | null>(
    null
  );
  const listRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLButtonElement>(`[data-patch-id="${activePatchId}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activePatchId, bank]);

  const sourceList =
    bank === 'user'
      ? userPatches
      : bank === 'lead'
        ? leadPatches
        : bank === 'rhythm'
          ? rhythmPatches
          : bank === 'other'
            ? otherPatches
            : importedPatches;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sourceList;
    return sourceList.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.bankLabel.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [sourceList, query]);

  return (
    <aside className="w-[232px] shrink-0 bg-[#141821] border-r border-[#283040] flex flex-col min-h-0">
      <div className="p-3 border-b border-[#283040] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
            Patch Library
          </div>
          {bank === 'imported' && (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-[10px] font-bold uppercase tracking-wider text-cyan-300 cursor-pointer"
              title="Import .g5l or .syx file directly"
            >
              <Upload className="w-3 h-3" />
              Import
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".g5l,.syx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportFile(f);
              e.target.value = '';
            }}
          />
        </div>

        {/* Sleek Bank Dropdown (supports mouse wheel!) */}
        <StudioSelect
          value={bank}
          onValueChange={(v) => onBankChange(v as LibraryBank)}
          className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300 focus:outline-none focus:border-cyan-500"
        >
          <option value="user">USER ({userPatches.length})</option>
          <option value="lead">LEAD ({leadPatches.length})</option>
          <option value="rhythm">RHYTHM ({rhythmPatches.length})</option>
          <option value="other">OTHER ({otherPatches.length})</option>
          <option value="imported">LOCAL .G5L ({importedPatches.length})</option>
        </StudioSelect>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search patches..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#0d1016] border border-[#283040] text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
          />
        </div>
      </div>

      {/* Patch List */}
      <div ref={listRef} className="flex-1 overflow-y-auto py-1.5 px-2 space-y-0.5">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-10 px-3 text-slate-500 space-y-2">
            <FolderOpen className="w-7 h-7 opacity-40" />
            <p className="text-xs">
              {bank === 'imported'
                ? 'Use the Import button above to load a .g5l or .syx file.'
                : 'No patches match your search.'}
            </p>
          </div>
        ) : (
          filtered.map((p) => {
            const active = p.id === activePatchId;
            return (
              <button
                key={p.id}
                data-patch-id={p.id}
                onClick={() => onSelectPatch(p)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  const x = Math.min(e.clientX, window.innerWidth - 210);
                  const y = Math.min(e.clientY, window.innerHeight - 170);
                  setContextMenu({ x, y, patch: p });
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 border border-cyan-500/40 text-white'
                    : 'border border-transparent text-slate-400 hover:bg-[#1c222e] hover:text-slate-200'
                }`}
              >
                <span
                  className={`font-mono-num text-[10px] font-bold shrink-0 w-11 ${
                    active ? 'text-cyan-300' : 'text-slate-500'
                  }`}
                >
                  {p.bankLabel}
                </span>
                <span className="text-xs font-medium truncate flex-1">{p.name}</span>
                {active && isDirty && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                    title="Unsaved changes"
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Init & Revert (replaces + New Patch) */}
      <div className="p-2.5 border-t border-[#283040] grid grid-cols-2 gap-1.5">
        <button
          onClick={onInitPatch}
          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] text-[10px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer"
          title="Initialize current patch buffer to defaults"
        >
          <Trash2 className="w-3 h-3" />
          Init
        </button>
        <button
          onClick={onRevertPatch}
          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] text-[10px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer"
          title="Discard unsaved changes and reload from GR-55"
        >
          <RotateCcw className="w-3 h-3" />
          Revert
        </button>
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 bg-[#141821] border border-[#323c50] rounded-lg shadow-2xl shadow-black/70 py-1 text-xs"
        >
          <div className="px-3 py-1 border-b border-[#242c3b] text-[10px] font-mono-num text-slate-400 truncate">
            {contextMenu.patch.bankLabel} — {contextMenu.patch.name}
          </div>
          <button
            onClick={() => {
              onCopyPatch(contextMenu.patch);
              setContextMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Copy className="w-3.5 h-3.5 text-cyan-400" />
              Copy Patch
            </span>
            <span className="text-[10px] text-slate-500 font-mono-num">Ctrl+C</span>
          </button>
          <button
            disabled={!copiedPatchName}
            onClick={() => {
              onPastePatch(contextMenu.patch);
              setContextMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            title={copiedPatchName ? `Paste "${copiedPatchName}"` : 'Copy a patch first'}
          >
            <span className="flex items-center gap-2 truncate">
              <ClipboardPaste className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">
                {copiedPatchName ? `Paste "${copiedPatchName}"` : 'Paste Patch'}
              </span>
            </span>
            <span className="text-[10px] text-slate-500 font-mono-num shrink-0 ml-1">Ctrl+V</span>
          </button>
          <div className="my-1 border-t border-[#242c3b]" />
          <button
            onClick={() => {
              if (contextMenu.patch.id !== activePatchId) {
                onSelectPatch(contextMenu.patch);
              }
              onOpenWriteModal();
              setContextMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Save className="w-3.5 h-3.5 text-orange-400" />
              Write to User Slot…
            </span>
            <span className="text-[10px] text-slate-500 font-mono-num">Ctrl+S</span>
          </button>
          <button
            onClick={() => {
              onExportPatch(contextMenu.patch);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-200 hover:bg-[#1f2738] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            Export .syx
          </button>
        </div>
      )}
    </aside>
  );
};
