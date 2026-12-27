import React, { useMemo, useState } from 'react';
import { AlertTriangle, BookmarkPlus, FolderInput, X } from 'lucide-react';
import {
  ImportConflictStrategy,
  normalizePatchName,
  suggestUniquePatchName,
} from '../core/managerLibrary';

interface ExistingManagerMatch {
  id: string;
  bankLabel: string;
  name: string;
}

interface SaveToManagerModalProps {
  initialName: string;
  existingMatch: ExistingManagerMatch | null;
  isSameG5lItem: boolean;
  existingNames: string[];
  existingList: ExistingManagerMatch[];
  onConfirm: (name: string, mode: 'update' | 'new', targetId?: string) => void;
  onClose: () => void;
}

export const SaveToManagerModal: React.FC<SaveToManagerModalProps> = ({
  initialName,
  existingMatch,
  isSameG5lItem,
  existingNames,
  existingList,
  onConfirm,
  onClose,
}) => {
  const [name, setName] = useState<string>(initialName.slice(0, 16));

  const trimmed = name.trim() || 'Init Patch';
  const typedMatch = useMemo(() => {
    const key = normalizePatchName(trimmed);
    return existingList.find((p) => normalizePatchName(p.name) === key) ?? null;
  }, [existingList, trimmed]);

  const updateTarget = typedMatch ?? (isSameG5lItem ? existingMatch : null);
  const newNamePreview = useMemo(
    () => (typedMatch ? suggestUniquePatchName(trimmed, existingNames) : trimmed),
    [typedMatch, trimmed, existingNames]
  );

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#141821] border border-[#2f394d] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#283040] bg-[#11151d]">
          <div className="flex items-center gap-2">
            <BookmarkPlus className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold uppercase tracking-widest text-white">
              Save to Library
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
              Patch Name (max 16 chars)
            </label>
            <input
              type="text"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-cyan-500"
              autoFocus
            />
          </div>

          {typedMatch ? (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
              <span>
                A patch named <strong className="text-white">{typedMatch.name}</strong> already exists
                in My Library ({typedMatch.bankLabel}). You can update it in place or save as{' '}
                <strong className="text-cyan-300">{newNamePreview}</strong>.
              </span>
            </div>
          ) : isSameG5lItem && existingMatch ? (
            <div className="px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-[11px] text-cyan-200">
              Editing <strong className="text-white">{existingMatch.bankLabel}</strong> ({existingMatch.name}).
              Update it with the new name or save as a new patch.
            </div>
          ) : (
            <div className="px-3 py-2 rounded-lg bg-[#0d1016] border border-[#283040] text-[11px] text-slate-300">
              No duplicate found for <strong className="text-white">{trimmed}</strong>.
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[#283040] bg-[#11151d]">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-slate-300 bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
          {updateTarget && (
            <button
              type="button"
              onClick={() => onConfirm(trimmed, 'update', updateTarget.id)}
              title={`Update "${updateTarget.name}" (${updateTarget.bankLabel})`}
              className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 cursor-pointer whitespace-nowrap"
            >
              Update
            </button>
          )}
          <button
            type="button"
            onClick={() => onConfirm(newNamePreview, 'new')}
            className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-cyan-200 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 cursor-pointer whitespace-nowrap"
            title={typedMatch ? `Save as "${newNamePreview}"` : 'Save as new patch in My Library'}
          >
            {updateTarget ? 'Save As' : 'Save As New'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ImportConflictModalProps {
  fileName: string;
  totalIncoming: number;
  duplicateNames: string[];
  onResolve: (strategy: ImportConflictStrategy) => void;
  onClose: () => void;
}

export const ImportConflictModal: React.FC<ImportConflictModalProps> = ({
  fileName,
  totalIncoming,
  duplicateNames,
  onResolve,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#141821] border border-amber-500/40 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#283040] bg-[#11151d]">
          <div className="flex items-center gap-2">
            <FolderInput className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs font-bold uppercase tracking-widest text-white">
              Duplicate Names on Import
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-300 leading-relaxed">
            Importing <strong className="text-white">{totalIncoming}</strong> patch(es) from{' '}
            <strong className="text-cyan-300">{fileName}</strong> found{' '}
            <strong className="text-amber-300">{duplicateNames.length}</strong> duplicate name(s)
            already in My Library:
          </p>

          <div className="max-h-36 overflow-y-auto rounded-lg bg-[#0d1016] border border-[#283040] divide-y divide-[#1b2230]">
            {duplicateNames.map((dup) => (
              <div key={dup} className="px-3 py-1.5 text-xs font-medium text-amber-200 truncate">
                {dup}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 px-5 py-3.5 border-t border-[#283040] bg-[#11151d]">
          <button
            type="button"
            onClick={() => onResolve('replace')}
            className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 cursor-pointer"
          >
            Replace Existing
          </button>
          <button
            type="button"
            onClick={() => onResolve('skip')}
            className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-cyan-200 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 cursor-pointer"
          >
            Skip Duplicates
          </button>
          <button
            type="button"
            onClick={() => onResolve('keep_both')}
            className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-slate-200 bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer"
          >
            Import as New
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
