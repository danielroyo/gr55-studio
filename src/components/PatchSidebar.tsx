import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { StudioSelect } from './StudioSelect';
import { PatchContextMenu } from './PatchContextMenu';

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
  onOpenInEditor: (patch: GR55Patch) => void;
  onCopyPatch: (patch: GR55Patch) => void;
  onPastePatch: (patch: GR55Patch) => void;
  onSaveToManager: (patch: GR55Patch) => void;
  onExportPatch: (patch: GR55Patch) => void;
  onImportFile: (file: File) => void;
  onOpenWriteModal: () => void;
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
  onOpenInEditor,
  onCopyPatch,
  onPastePatch,
  onSaveToManager,
  onExportPatch,
  onImportFile,
  onOpenWriteModal,
}) => {
  const [query, setQuery] = useState('');
  const [focusedId, setFocusedId] = useState<string>(activePatchId);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; patch: GR55Patch } | null>(
    null
  );
  const listRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFocusedId(activePatchId);
  }, [activePatchId]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('gr55:close-context-menus', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('gr55:close-context-menus', close);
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
            accept=".g5l,.syx,.mid"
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
          <option value="lead">LEAD ({leadPatches.length})</option>
          <option value="rhythm">RHYTHM ({rhythmPatches.length})</option>
          <option value="other">OTHER ({otherPatches.length})</option>
          <option value="user">USER ({userPatches.length})</option>
          <option value="imported">MY LIBRARY ({importedPatches.length})</option>
        </StudioSelect>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search patches..."
            className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#0d1016] border border-[#283040] text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Patch List (single click focuses, double click or Enter loads) */}
      <div
        ref={listRef}
        tabIndex={0}
        onKeyDown={(e) => {
          if (filtered.length === 0) return;
          const idx = filtered.findIndex((p) => p.id === focusedId);
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            const next = filtered[(idx + 1) % filtered.length];
            setFocusedId(next.id);
            listRef.current?.querySelector<HTMLButtonElement>(`[data-patch-id="${next.id}"]`)?.scrollIntoView({ block: 'nearest' });
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            const next = filtered[(idx - 1 + filtered.length) % filtered.length];
            setFocusedId(next.id);
            listRef.current?.querySelector<HTMLButtonElement>(`[data-patch-id="${next.id}"]`)?.scrollIntoView({ block: 'nearest' });
          } else if (e.key === 'Enter' && idx >= 0) {
            e.preventDefault();
            e.stopPropagation();
            onSelectPatch(filtered[idx]);
          }
        }}
        className="flex-1 overflow-y-auto py-1.5 px-2 space-y-0.5 focus:outline-none"
      >
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-10 px-3 text-slate-500 space-y-2">
            <FolderOpen className="w-7 h-7 opacity-40" />
            <p className="text-xs">
              {bank === 'imported'
                ? 'Import a .g5l / .syx file or save patches from Community into My Library.'
                : 'No patches match your search.'}
            </p>
          </div>
        ) : (
          filtered.map((p) => {
            const active = p.id === activePatchId;
            const focused = p.id === focusedId && !active;
            return (
              <button
                key={p.id}
                data-patch-id={p.id}
                onClick={() => setFocusedId(p.id)}
                onDoubleClick={() => onSelectPatch(p)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  window.dispatchEvent(new Event('gr55:close-context-menus'));
                  setFocusedId(p.id);
                  const x = Math.min(e.clientX, window.innerWidth - 210);
                  const y = Math.min(e.clientY, window.innerHeight - 200);
                  setContextMenu({ x, y, patch: p });
                }}
                title="Double-click or press Enter to load on GR-55"
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 border border-cyan-500/40 text-white'
                    : focused
                      ? 'bg-[#1c222e] border border-slate-600 text-slate-100'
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

      {/* Right-click Context Menu (unified) */}
      {contextMenu && (
        <PatchContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          patch={contextMenu.patch}
          copiedPatchName={copiedPatchName}
          showShortcuts
          onClose={() => setContextMenu(null)}
          onLoadAudition={onSelectPatch}
          onOpenEditor={onOpenInEditor}
          onCopy={onCopyPatch}
          onPaste={onPastePatch}
          onWrite={(patch) => {
            if (patch.id !== activePatchId) onSelectPatch(patch);
            onOpenWriteModal();
          }}
          onSaveToManager={onSaveToManager}
          onExportSyx={onExportPatch}
        />
      )}
    </aside>
  );
};
