import React, { useMemo, useState } from 'react';
import { AlertTriangle, Save, X } from 'lucide-react';
import { GR55Patch } from '../core/patchModel';
import { diffPatchBuffers } from '../core/patchDiff';
import { applyPatchNameToSyx } from '../core/managerLibrary';
import { StudioSelect } from './StudioSelect';

interface WritePatchModalProps {
  patch: GR55Patch;
  userPatches: GR55Patch[];
  connected: boolean;
  savedRawSyx?: Uint8Array | null;
  defaultTargetIndex?: number;
  verifyDefault?: boolean;
  onConfirmWrite: (targetUserIndex: number, newName: string, verifyAfterWrite?: boolean) => void;
  onClose: () => void;
}

export const WritePatchModal: React.FC<WritePatchModalProps> = ({
  patch,
  userPatches,
  connected,
  savedRawSyx = null,
  defaultTargetIndex,
  verifyDefault = true,
  onConfirmWrite,
  onClose,
}) => {
  const [targetIdx, setTargetIdx] = useState<number>(patch.userIndex ?? defaultTargetIndex ?? 0);
  const [name, setName] = useState<string>(patch.name);
  const [verifyAfterWrite, setVerifyAfterWrite] = useState<boolean>(verifyDefault);

  const { diffSummary, diffHeader } = useMemo(() => {
    if (!patch.rawSyx || patch.rawSyx.length < 1333) {
      return { diffSummary: undefined, diffHeader: 'Changes to write' };
    }
    const candidateSyx = applyPatchNameToSyx(patch.rawSyx, name);
    const isSameUserSlot = typeof patch.userIndex === 'number' && targetIdx === patch.userIndex;
    const targetSlot = userPatches.find((u) => u.userIndex === targetIdx);

    if (isSameUserSlot && savedRawSyx) {
      return {
        diffSummary: diffPatchBuffers(savedRawSyx, candidateSyx),
        diffHeader: 'Changes to write',
      };
    }

    if (targetSlot?.rawSyx && targetSlot.rawSyx.length >= 1333) {
      return {
        diffSummary: diffPatchBuffers(targetSlot.rawSyx, candidateSyx),
        diffHeader: `Changes vs. ${targetSlot.bankLabel}`,
      };
    }

    return {
      diffSummary: diffPatchBuffers(savedRawSyx, candidateSyx),
      diffHeader: 'Changes to write',
    };
  }, [patch.rawSyx, patch.userIndex, name, targetIdx, userPatches, savedRawSyx]);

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
            <Save className="w-4 h-4 text-orange-400" />
            <h3 className="text-xs font-bold uppercase tracking-widest text-white">
              Write Patch to GR-55 Memory
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
              Destination User Slot (U01-1 – U99-3)
            </label>
            <StudioSelect
              value={targetIdx}
              onValueChange={(v) => setTargetIdx(Number(v))}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
            >
              {userPatches.map((u, idx) => (
                <option key={u.id} value={u.userIndex ?? idx}>
                  {u.bankLabel} — {u.name}
                </option>
              ))}
            </StudioSelect>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
              Patch Name (max 16 chars)
            </label>
            <input
              type="text"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          {diffSummary && diffSummary.entries.length > 0 && (
            <div className="rounded-lg bg-[#0d1016] border border-[#283040] overflow-hidden">
              <div className="px-3 py-1.5 border-b border-[#222938] flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                <span>
                  {diffHeader} ({diffSummary.entries.length})
                </span>
              </div>
              <div className="max-h-36 overflow-y-auto divide-y divide-[#1b2230]">
                {diffSummary.entries.map((entry, idx) => (
                  <div
                    key={`${entry.block}-${entry.label}-${idx}`}
                    className="px-3 py-1.5 text-[11px] flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-400 truncate">
                      <strong className="text-slate-200">{entry.block}</strong> &middot;{' '}
                      {entry.label}
                    </span>
                    <span className="font-mono-num text-[10px] shrink-0">
                      <span className="text-slate-500">{entry.before}</span>
                      <span className="text-slate-600 mx-1">&rarr;</span>
                      <span className="text-amber-300">{entry.after}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              {connected
                ? typeof patch.userIndex !== 'number' && typeof patch.presetIndex !== 'number'
                  ? 'This Library patch will be written permanently into the selected User slot on your GR-55, overwriting what is currently there.'
                  : 'Existing data in the selected User slot on your GR-55 will be permanently overwritten.'
                : 'GR-55 is offline — changes will be saved to the local slot in this session.'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-[#283040] bg-[#11151d]">
          <div>
            {connected && (
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={verifyAfterWrite}
                  onChange={(e) => setVerifyAfterWrite(e.target.checked)}
                  className="accent-cyan-500 cursor-pointer"
                />
                <span>Verify Flash after Write</span>
              </label>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={() =>
                onConfirmWrite(targetIdx, name.trim() || 'Init Patch', connected && verifyAfterWrite)
              }
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 shadow-lg shadow-orange-500/25 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Write to Slot
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
