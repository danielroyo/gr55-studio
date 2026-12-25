import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ClipboardPaste, Copy, Save, Trash2, X } from 'lucide-react';
import { SavedBlockPreset } from '../core/blockPresets';
import { StudioSelect } from './StudioSelect';

interface BlockPresetBarProps {
  presets: SavedBlockPreset[];
  activePresetId: string;
  canPaste: boolean;
  onCopy: () => void;
  onPaste: () => void;
  onApplyPreset: (preset: SavedBlockPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
}

export const BlockPresetBar: React.FC<BlockPresetBarProps> = ({
  presets,
  activePresetId,
  canPaste,
  onCopy,
  onPaste,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
}) => {
  const [saving, setSaving] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draftName, setDraftName] = useState('');

  useEffect(() => {
    setConfirmDelete(false);
  }, [activePresetId]);

  const duplicateExists =
    draftName.trim().length > 0 &&
    presets.some((p) => p.name.toLowerCase() === draftName.trim().toLowerCase());

  const handleConfirmSave = () => {
    if (draftName.trim()) {
      onSavePreset(draftName.trim());
    }
    setDraftName('');
    setShowDropdown(false);
    setSaving(false);
  };

  return (
    <div className="flex items-center gap-1 ml-2 pl-2 border-l border-[#283040] shrink-0">
      <button
        type="button"
        onClick={onCopy}
        className="p-1 rounded bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 cursor-pointer transition"
        title="Copy block settings"
      >
        <Copy className="w-3 h-3" />
      </button>

      <button
        type="button"
        onClick={onPaste}
        disabled={!canPaste}
        className="p-1 rounded bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition"
        title="Paste block settings"
      >
        <ClipboardPaste className="w-3 h-3" />
      </button>

      <StudioSelect
        value={activePresetId}
        onValueChange={(val) => {
          const found = presets.find((p) => p.id === String(val));
          if (found) onApplyPreset(found);
        }}
        className="w-[144px] bg-[#0d1016] border border-[#283040] rounded px-1.5 py-0.5 text-[10px] text-slate-300 focus:outline-none focus:border-cyan-500/50 shrink-0"
      >
        <option value="">Presets ({presets.length})</option>
        {presets.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </StudioSelect>

      {!activePresetId ? (
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setSaving((v) => !v);
              setShowDropdown(false);
            }}
            className={`p-1 rounded bg-[#0d1016] border cursor-pointer transition ${
              saving
                ? 'border-cyan-500/50 text-cyan-300'
                : 'border-[#283040] text-slate-400 hover:text-emerald-300 hover:border-emerald-500/40'
            }`}
            title="Save current block as preset"
          >
            <Save className="w-3 h-3" />
          </button>

          {saving && (
            <div className="absolute left-0 top-full mt-1.5 z-50 bg-[#161b26] border border-[#2f3a4f] rounded-xl shadow-2xl p-2 flex items-center gap-1.5 whitespace-nowrap">
              <div className="relative">
                <div
                  className={`flex items-center w-[156px] bg-[#0d1016] border rounded-md overflow-hidden ${
                    duplicateExists ? 'border-amber-500/70' : 'border-[#2d374a] focus-within:border-cyan-500/60'
                  }`}
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={24}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmSave();
                      if (e.key === 'Escape') {
                        setSaving(false);
                        setShowDropdown(false);
                        setDraftName('');
                      }
                    }}
                    placeholder="New or pick..."
                    className="flex-1 min-w-0 bg-transparent px-2 py-1 text-[10px] text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={presets.length === 0}
                    onClick={() => setShowDropdown((v) => !v)}
                    className="px-1.5 py-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer shrink-0 border-l border-[#222938]"
                    title="Pick existing preset to overwrite"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>

                {showDropdown && presets.length > 0 && (
                  <div className="absolute left-0 top-full mt-1 z-50 w-[156px] max-h-40 overflow-y-auto bg-[#161b26] border border-[#2f3a4f] rounded-lg shadow-xl py-1">
                    {presets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setDraftName(p.name);
                          setShowDropdown(false);
                        }}
                        className="w-full text-left px-2.5 py-1 text-[10px] text-slate-200 hover:bg-amber-500/20 hover:text-amber-200 truncate cursor-pointer"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleConfirmSave}
                className={`w-[68px] justify-center py-1 rounded-md border text-[9px] font-bold uppercase cursor-pointer flex items-center gap-1 shrink-0 ${
                  duplicateExists
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                }`}
                title={duplicateExists ? 'Overwrite existing preset' : 'Save new preset'}
              >
                <Check className="w-3 h-3 shrink-0" />
                <span>{duplicateExists ? 'Update' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSaving(false);
                  setShowDropdown(false);
                  setDraftName('');
                }}
                className="p-1 rounded-md bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-white cursor-pointer shrink-0"
                title="Cancel"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setConfirmDelete((v) => !v)}
            className="p-1 rounded bg-[#0d1016] border border-[#283040] text-slate-500 hover:text-red-300 hover:border-red-500/40 cursor-pointer transition"
            title="Delete matching preset"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          {confirmDelete && (
            <div className="absolute right-0 top-full mt-1 z-50 flex items-center gap-1 px-2 py-1 rounded-lg bg-[#161b26] border border-red-500/50 shadow-xl whitespace-nowrap">
              <span className="text-[9px] text-red-300 font-bold uppercase">Delete?</span>
              <button
                type="button"
                onClick={() => {
                  onDeletePreset(activePresetId);
                  setConfirmDelete(false);
                }}
                className="p-0.5 rounded bg-red-500/25 border border-red-500/50 text-red-100 cursor-pointer"
                title="Confirm delete"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="p-0.5 rounded bg-[#0d1016] border border-[#283040] text-slate-400 cursor-pointer"
                title="Cancel"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
