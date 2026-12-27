import React, { useRef, useState } from 'react';
import {
  Download,
  History,
  RotateCcw,
  Settings,
  Terminal,
  Trash2,
  Upload,
  Usb,
  X,
} from 'lucide-react';
import {
  analyzeWorkspacePatchMerge,
  ImportConflictStrategy,
  WorkspacePatchMergeAnalysis,
} from '../core/managerLibrary';
import { GR55Patch } from '../core/patchModel';
import { AutoSyncIntervalSec, UserSettings } from '../core/userSettings';
import { parseWorkspaceBackup, SafetySnapshotEntry } from '../storage/patchStorage';
import { ConfirmModal } from './ConfirmModal';
import { ExportPatchButton } from './ExportPatchButton';

export type WorkspaceImportData = ReturnType<typeof parseWorkspaceBackup>;

export interface WorkspaceImportOptions {
  mode: 'merge' | 'replace';
  patchConflictStrategy: ImportConflictStrategy;
  includeSettings: boolean;
  includePatches: boolean;
  includePresets: boolean;
  includeNotes: boolean;
  includeFavorites: boolean;
  includeSnapshots: boolean;
}

interface SettingsModalProps {
  settings: UserSettings;
  isDirty: boolean;
  existingImportedPatches: GR55Patch[];
  defaultSyx: Uint8Array;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  onResetSettings: () => void;
  onOpenMidiPorts: () => void;
  onExportWorkspace: () => void;
  onImportWorkspace: (data: WorkspaceImportData, options: WorkspaceImportOptions) => void;
  onNotify: (msg: string) => void;
  onClearUserCache: () => void;
  safetySnapshots: SafetySnapshotEntry[];
  onLoadSnapshot: (snap: SafetySnapshotEntry) => void;
  onRequestLoadSnapshotWhenDirty: (snap: SafetySnapshotEntry) => void;
  onDownloadSnapshotG5l: (snap: SafetySnapshotEntry) => void;
  onDownloadSnapshotSyx: (snap: SafetySnapshotEntry) => void;
  onExportAllSnapshotsG5l: () => void;
  onClearSnapshots: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  isDirty,
  existingImportedPatches,
  defaultSyx,
  onUpdateSettings,
  onResetSettings,
  onOpenMidiPorts,
  onExportWorkspace,
  onImportWorkspace,
  onNotify,
  onClearUserCache,
  safetySnapshots,
  onLoadSnapshot,
  onRequestLoadSnapshotWhenDirty,
  onDownloadSnapshotG5l,
  onDownloadSnapshotSyx,
  onExportAllSnapshotsG5l,
  onClearSnapshots,
  onClose,
}) => {
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [confirmClearSnapshots, setConfirmClearSnapshots] = useState(false);
  const [confirmResetDefaults, setConfirmResetDefaults] = useState(false);
  const [confirmLoadSnap, setConfirmLoadSnap] = useState<SafetySnapshotEntry | null>(null);
  const [pendingWorkspace, setPendingWorkspace] = useState<{
    fileName: string;
    data: WorkspaceImportData;
    patchAnalysis: WorkspacePatchMergeAnalysis;
    mode: 'merge' | 'replace';
    patchConflictStrategy: ImportConflictStrategy;
    includeSettings: boolean;
    includePatches: boolean;
    includePresets: boolean;
    includeNotes: boolean;
    includeFavorites: boolean;
    includeSnapshots: boolean;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#141821] border border-[#2f394d] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#283040] bg-[#11151d]">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-orange-400" />
            <h3 className="text-xs font-bold uppercase tracking-widest text-white">
              Settings & Workspace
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

        <div className="px-5 py-3.5 divide-y divide-[#283040] text-xs text-slate-200 max-h-[75vh] overflow-y-auto">
          {/* Workflow */}
          <section className="py-3 first:pt-0 last:pb-0 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Workflow
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-200">Patch Sidebar Click</div>
                <div className="text-[11px] text-slate-500">
                  Choose whether a single click loads immediately or only selects.
                </div>
              </div>
              <div className="flex bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
                {(
                  [
                    { id: 'double', label: 'Double-click' },
                    { id: 'single', label: 'Single-click' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ sidebarClickMode: opt.id })}
                    className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer transition ${
                      settings.sidebarClickMode === opt.id
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-200">Editor Module View</div>
                <div className="text-[11px] text-slate-500">
                  Default view when clicking a block in the Signal Chain.
                </div>
              </div>
              <div className="flex bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
                {(
                  [
                    { id: 'inline', label: 'Inline (Docked)' },
                    { id: 'modal', label: 'Expanded Modal' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ moduleViewMode: opt.id })}
                    className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer transition ${
                      settings.moduleViewMode === opt.id
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* MIDI & Hardware */}
          <section className="py-3 first:pt-0 last:pb-0 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              MIDI & Hardware
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.autoSyncDefault}
                  onChange={(e) => onUpdateSettings({ autoSyncDefault: e.target.checked })}
                  className="accent-cyan-500 w-3.5 h-3.5"
                />
                <div>
                  <div className="font-semibold text-slate-200">Enable Auto-Sync on connect</div>
                  <div className="text-[11px] text-slate-500">
                    Periodically poll the GR-55 while connected (paused during local edits).
                  </div>
                </div>
              </label>
              <div className="flex items-center gap-1 bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
                {([3, 5, 10] as AutoSyncIntervalSec[]).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateSettings({ autoSyncIntervalSec: sec })}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-bold cursor-pointer transition ${
                      settings.autoSyncIntervalSec === sec
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.verifyFlashDefault}
                onChange={(e) => onUpdateSettings({ verifyFlashDefault: e.target.checked })}
                className="accent-cyan-500 w-3.5 h-3.5"
              />
              <div>
                <div className="font-semibold text-slate-200">
                  Verify Flash after Write (default)
                </div>
                <div className="text-[11px] text-slate-500">
                  Pre-selects full byte-by-byte read-back check in the Write modal.
                </div>
              </div>
            </label>

            <div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMidiPorts();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d1016] hover:bg-[#1c222e] border border-[#2d374a] text-[11px] font-semibold text-slate-200 cursor-pointer transition"
              >
                <Usb className="w-3.5 h-3.5 text-emerald-400" />
                Configure MIDI Ports…
              </button>
            </div>
          </section>

          {/* Workspace Backup & Cache */}
          <section className="py-3 first:pt-0 last:pb-0 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Workspace Backup & Local Cache
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Export or restore your <strong className="text-slate-300">User Preferences</strong>,{' '}
              <strong className="text-slate-300">My Library</strong>,{' '}
              <strong className="text-slate-300">Block Presets</strong>,{' '}
              <strong className="text-slate-300">Patch Notes</strong>,{' '}
              <strong className="text-slate-300">Favorites</strong>, and{' '}
              <strong className="text-slate-300">Safety Snapshots</strong> as a single JSON file.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportWorkspace}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold uppercase tracking-wider text-orange-300 cursor-pointer transition"
              >
                <Upload className="w-3.5 h-3.5" />
                Export
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c222e] hover:bg-[#252d3d] border border-[#323c50] text-[10px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300" />
                Import
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void file
                      .text()
                      .then((text) => {
                        const data = parseWorkspaceBackup(text);
                        const patchAnalysis = analyzeWorkspacePatchMerge(
                          existingImportedPatches,
                          data.importedPatches,
                          defaultSyx
                        );
                        setPendingWorkspace({
                          fileName: file.name,
                          data,
                          patchAnalysis,
                          mode: 'merge',
                          patchConflictStrategy: 'skip',
                          includeSettings: data.userSettings !== null,
                          includePatches: data.importedPatches.length > 0,
                          includePresets: data.blockPresets.length > 0,
                          includeNotes: Object.keys(data.patchDescriptions).length > 0,
                          includeFavorites: data.favorites.length > 0,
                          includeSnapshots: data.safetySnapshots.length > 0,
                        });
                      })
                      .catch((err) =>
                        onNotify(
                          err instanceof Error ? err.message : 'Invalid workspace backup file.'
                        )
                      );
                  }
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => setConfirmClearCache(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-[10px] font-bold uppercase tracking-wider text-red-300 cursor-pointer transition sm:ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Local User Cache
              </button>
            </div>
          </section>

          {/* Safety Snapshots */}
          <section className="py-3 first:pt-0 last:pb-0 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                <History className="w-3.5 h-3.5 text-amber-400" />
                Safety Snapshots ({safetySnapshots.length})
              </div>
              {safetySnapshots.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onExportAllSnapshotsG5l}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold uppercase tracking-wider text-orange-300 cursor-pointer transition"
                    title="Export all Safety Snapshots as a single .g5l file"
                  >
                    <Upload className="w-3 h-3" />
                    Export All (.G5L)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearSnapshots(true)}
                    className="text-[10px] font-bold uppercase tracking-wider text-red-300 hover:text-red-200 cursor-pointer"
                  >
                    Clear History
                  </button>
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Automatically saves the previous patch in a USER slot before any{' '}
              <strong className="text-slate-300">WRITE</strong> or{' '}
              <strong className="text-slate-300">Restore</strong> (up to 30 snapshots).
            </p>
            {safetySnapshots.length === 0 ? (
              <div className="px-3 py-2.5 rounded-lg bg-[#0d1016] border border-[#222938] text-[11px] text-slate-500">
                No snapshots captured yet.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto rounded-lg bg-[#0d1016] border border-[#283040] divide-y divide-[#1b2230]">
                {safetySnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-200 truncate">
                        <span className="font-mono-num text-cyan-300 mr-1.5">{snap.bankLabel}</span>
                        {snap.previousName}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        Before {snap.reason.toUpperCase()} &ldquo;{snap.overwrittenBy}&rdquo; ·{' '}
                        {new Date(snap.timestamp).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (isDirty) {
                            onRequestLoadSnapshotWhenDirty(snap);
                            onClose();
                          } else {
                            setConfirmLoadSnap(snap);
                          }
                        }}
                        className="inline-flex items-center justify-center px-2.5 py-1 min-w-[64px] rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-[10px] font-bold uppercase tracking-wider text-cyan-200 cursor-pointer transition"
                        title={`Load this snapshot into slot ${snap.bankLabel}`}
                      >
                        Load
                      </button>
                      <ExportPatchButton
                        compact
                        showCount={false}
                        onExportG5l={() => onDownloadSnapshotG5l(snap)}
                        onExportSyx={() => onDownloadSnapshotSyx(snap)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Advanced */}
          <section className="py-3 first:pt-0 last:pb-0 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Advanced
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.midiMonitorEnabled}
                onChange={(e) => onUpdateSettings({ midiMonitorEnabled: e.target.checked })}
                className="accent-cyan-500 w-3.5 h-3.5 mt-0.5"
              />
              <div>
                <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                  Enable MIDI Monitor (SysEx Debug Drawer)
                </div>
                <div className="text-[11px] text-slate-500">
                  Makes the footer status bar clickable to inspect live TX/RX MIDI traffic and copy
                  logs for troubleshooting.
                </div>
              </div>
            </label>
          </section>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-[#283040] bg-[#11151d]">
          <button
            type="button"
            onClick={() => setConfirmResetDefaults(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {confirmResetDefaults && (
        <ConfirmModal
          title="Reset Default Settings"
          message="Restore all Settings preferences (Sidebar Click, Editor Module View, Auto-Sync, Verify Flash, and MIDI Monitor) back to factory defaults?"
          confirmLabel="Reset Defaults"
          tone="amber"
          onConfirm={onResetSettings}
          onClose={() => setConfirmResetDefaults(false)}
        />
      )}

      {confirmClearCache && (
        <ConfirmModal
          title="Clear Local User Cache"
          message="Remove cached USER patch data from this browser? Your GR-55 memory will not be modified, and patches will be re-read on the next sync."
          confirmLabel="Clear Cache"
          tone="danger"
          onConfirm={onClearUserCache}
          onClose={() => setConfirmClearCache(false)}
        />
      )}

      {confirmClearSnapshots && (
        <ConfirmModal
          title="Clear Safety Snapshots"
          message="Delete all saved pre-write Safety Snapshots from this browser? Your GR-55 memory will not be affected."
          confirmLabel="Clear History"
          tone="danger"
          onConfirm={onClearSnapshots}
          onClose={() => setConfirmClearSnapshots(false)}
        />
      )}

      {confirmLoadSnap && (
        <ConfirmModal
          title={`Load Safety Snapshot (${confirmLoadSnap.bankLabel})`}
          message={`Load "${confirmLoadSnap.previousName}" into slot ${confirmLoadSnap.bankLabel}? The slot will be selected with unsaved changes so you can audition it and click WRITE to restore permanently.`}
          confirmLabel={`Load into ${confirmLoadSnap.bankLabel}`}
          tone="amber"
          onConfirm={() => {
            const snap = confirmLoadSnap;
            setConfirmLoadSnap(null);
            onLoadSnapshot(snap);
            onClose();
          }}
          onClose={() => setConfirmLoadSnap(null)}
        />
      )}

      {pendingWorkspace && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-[60] p-4"
          onClick={() => setPendingWorkspace(null)}
        >
          <div
            className="w-full max-w-md bg-[#141821] border border-[#2f394d] rounded-2xl shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                Import Workspace Options
              </h3>
              <button
                type="button"
                onClick={() => setPendingWorkspace(null)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              File: <strong className="text-cyan-300">{pendingWorkspace.fileName}</strong>
            </p>

            <div className="space-y-2 rounded-lg bg-[#0d1016] border border-[#283040] p-3 text-xs">
              {[
                {
                  key: 'includeSettings' as const,
                  label: 'User Preferences',
                  count: pendingWorkspace.data.userSettings ? 1 : 0,
                  disabled: pendingWorkspace.data.userSettings === null,
                },
                {
                  key: 'includePatches' as const,
                  label: 'My Library Patches',
                  count: pendingWorkspace.data.importedPatches.length,
                  disabled: false,
                },
                {
                  key: 'includePresets' as const,
                  label: 'Block Presets',
                  count: pendingWorkspace.data.blockPresets.length,
                  disabled: false,
                },
                {
                  key: 'includeNotes' as const,
                  label: 'Patch Notes',
                  count: Object.keys(pendingWorkspace.data.patchDescriptions).length,
                  disabled: false,
                },
                {
                  key: 'includeFavorites' as const,
                  label: 'Favorites',
                  count: pendingWorkspace.data.favorites.length,
                  disabled: false,
                },
                {
                  key: 'includeSnapshots' as const,
                  label: 'Safety Snapshots',
                  count: pendingWorkspace.data.safetySnapshots.length,
                  disabled: false,
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-center justify-between gap-2 select-none ${
                    item.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <span className="flex items-center gap-2 text-slate-200">
                    <input
                      type="checkbox"
                      disabled={item.disabled}
                      checked={pendingWorkspace[item.key]}
                      onChange={(e) =>
                        setPendingWorkspace((curr) =>
                          curr ? { ...curr, [item.key]: e.target.checked } : null
                        )
                      }
                      className="accent-cyan-500 cursor-pointer disabled:cursor-not-allowed"
                    />
                    {item.label}
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-500">
                    {item.count} found
                  </span>
                </label>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Mode
              </span>
              <div className="flex bg-[#0d1016] border border-[#283040] rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setPendingWorkspace((curr) => (curr ? { ...curr, mode: 'merge' } : null))
                  }
                  className={`px-3 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                    pendingWorkspace.mode === 'merge'
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Merge
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPendingWorkspace((curr) => (curr ? { ...curr, mode: 'replace' } : null))
                  }
                  className={`px-3 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                    pendingWorkspace.mode === 'replace'
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Replace
                </button>
              </div>
            </div>

            {pendingWorkspace.mode === 'merge' &&
              pendingWorkspace.includePatches &&
              pendingWorkspace.data.importedPatches.length > 0 &&
              (pendingWorkspace.patchAnalysis.conflictCount > 0 ? (
                <div className="space-y-2 rounded-lg bg-[#0d1016] border border-[#283040] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      If name exists
                    </span>
                    <div className="flex bg-[#141821] border border-[#283040] rounded-lg p-0.5">
                      {(
                        [
                          { id: 'skip', label: 'Skip', activeClass: 'bg-cyan-500/20 text-cyan-200' },
                          {
                            id: 'replace',
                            label: 'Overwrite',
                            activeClass: 'bg-amber-500/20 text-amber-200',
                          },
                          {
                            id: 'keep_both',
                            label: 'Keep Both',
                            activeClass: 'bg-slate-600/35 text-white',
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setPendingWorkspace((curr) =>
                              curr ? { ...curr, patchConflictStrategy: opt.id } : null
                            )
                          }
                          className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                            pendingWorkspace.patchConflictStrategy === opt.id
                              ? opt.activeClass
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    <strong className="text-amber-300">
                      {pendingWorkspace.patchAnalysis.conflictCount}
                    </strong>{' '}
                    modified
                    {pendingWorkspace.patchAnalysis.identicalCount > 0 && (
                      <>
                        {' · '}
                        <strong className="text-slate-200">
                          {pendingWorkspace.patchAnalysis.identicalCount}
                        </strong>{' '}
                        identical auto-skipped
                      </>
                    )}
                    {pendingWorkspace.patchAnalysis.newCount > 0 && (
                      <>
                        {' · '}
                        <strong className="text-cyan-300">
                          {pendingWorkspace.patchAnalysis.newCount}
                        </strong>{' '}
                        new
                      </>
                    )}
                  </div>
                </div>
              ) : (
                pendingWorkspace.patchAnalysis.identicalCount > 0 && (
                  <div className="px-3 py-2 rounded-lg bg-[#0d1016] border border-[#283040] text-[11px] text-slate-400">
                    {pendingWorkspace.patchAnalysis.identicalCount} identical patch(es) already in My
                    Library will be skipped automatically.
                  </div>
                )
              ))}

            {pendingWorkspace.mode === 'replace' && (
              <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                Selected categories will be replaced with the contents of this backup.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingWorkspace(null)}
                className="px-3.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-slate-300 bg-[#1c222e] hover:bg-[#252d3d] border border-[#2f394d] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !pendingWorkspace.includeSettings &&
                  !pendingWorkspace.includePatches &&
                  !pendingWorkspace.includePresets &&
                  !pendingWorkspace.includeNotes &&
                  !pendingWorkspace.includeFavorites &&
                  !pendingWorkspace.includeSnapshots
                }
                onClick={() => {
                  const req = pendingWorkspace;
                  setPendingWorkspace(null);
                  onImportWorkspace(req.data, {
                    mode: req.mode,
                    patchConflictStrategy: req.patchConflictStrategy,
                    includeSettings: req.includeSettings,
                    includePatches: req.includePatches,
                    includePresets: req.includePresets,
                    includeNotes: req.includeNotes,
                    includeFavorites: req.includeFavorites,
                    includeSnapshots: req.includeSnapshots,
                  });
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 disabled:opacity-40 cursor-pointer"
              >
                Import Selected
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
