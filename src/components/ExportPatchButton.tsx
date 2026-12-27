import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Upload } from 'lucide-react';

interface ExportPatchButtonProps {
  count?: number;
  showCount?: boolean;
  disabled?: boolean;
  compact?: boolean;
  title?: string;
  onExportG5l: () => void;
  onExportSyx: () => void;
}

/**
 * Smart unified Export button:
 * - When count > 1: exports directly as .g5l in 1 click.
 * - When count === 1 (or single-row compact mode): opens a clean dropdown
 *   letting the user pick Patch (.G5L) or SysEx (.SYX).
 */
export const ExportPatchButton: React.FC<ExportPatchButtonProps> = ({
  count = 1,
  showCount = true,
  disabled = false,
  compact = false,
  title,
  onExportG5l,
  onExportSyx,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isSingle = count === 1;

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const label = showCount ? `Export (${count})` : 'Export';

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        disabled={disabled}
        title={
          title ??
          (isSingle
            ? 'Choose export format (.g5l or .syx)'
            : count > 1
              ? `Export ${count} selected patches as .g5l`
              : 'Select at least 1 patch to export')
        }
        onClick={() => {
          if (disabled) return;
          if (isSingle) {
            setOpen((v) => !v);
          } else {
            onExportG5l();
          }
        }}
        className={`flex items-center justify-center gap-1.5 bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 font-bold uppercase tracking-wider text-orange-300 cursor-pointer transition disabled:opacity-35 disabled:cursor-not-allowed ${
          compact
            ? 'min-w-[84px] rounded-md px-2.5 py-1 text-[10px]'
            : `${showCount ? 'min-w-[116px]' : ''} rounded-lg px-2.5 py-1.5 text-[10px]`
        }`}
      >
        <Upload className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span className={showCount ? 'tabular-nums' : undefined}>{label}</span>
        {isSingle && !disabled && <ChevronDown className="w-3 h-3 shrink-0 opacity-80" />}
      </button>

      {open && isSingle && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-40 bg-[#141821] border border-[#323c50] rounded-xl shadow-2xl shadow-black/70 py-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportG5l();
            }}
            className="w-full px-3.5 py-2 text-left font-semibold text-slate-100 hover:bg-[#1f2738] cursor-pointer transition"
          >
            Patch (.G5L)
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportSyx();
            }}
            className="w-full px-3.5 py-2 text-left font-semibold text-slate-100 hover:bg-[#1f2738] cursor-pointer transition"
          >
            SysEx (.SYX)
          </button>
        </div>
      )}
    </div>
  );
};
