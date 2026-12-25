import React, { useMemo, useState } from 'react';
import { Power, RotateCcw, Search } from 'lucide-react';
import { assignByteAddr, AssignState, GR55_DATA, GR55Patch, MidiFrame } from '../core/patchModel';
import { resolveAssignTargetSpec } from '../core/assignTargetSpecs';
import { encodeNibble3 } from '../core/sysex';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

interface AssignsViewProps {
  patch: GR55Patch;
  onUpdatePatch: (
    updater: (prev: GR55Patch) => GR55Patch,
    midiMsg?: MidiFrame | MidiFrame[]
  ) => void;
}

const ASSIGN_COLORS = [
  '#eab308',
  '#10b981',
  '#f97316',
  '#3b82f6',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#94a3b8',
];

export const AssignsView: React.FC<AssignsViewProps> = ({ patch, onUpdatePatch }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [targetFilter, setTargetFilter] = useState('');

  const assign = patch.assigns[selectedIdx];
  const accent = ASSIGN_COLORS[selectedIdx] ?? '#06b6d4';

  const targets = GR55_DATA.assignTargets;
  const sources = GR55_DATA.assignSources;
  const intTriggers = GR55_DATA.assignIntTriggers;
  const intCurves = GR55_DATA.assignIntCurves;
  const waveForms = GR55_DATA.assignWaveForms;

  const filteredTargets = useMemo(() => {
    const q = targetFilter.trim().toLowerCase();
    const mapped = targets.map((name, idx) => ({ idx, name }));
    if (!q) return mapped;
    return mapped.filter((t) => t.name.toLowerCase().includes(q) || t.idx === assign.targetIndex);
  }, [targets, targetFilter, assign.targetIndex]);

  const setRelByte = (idx: number, relOffset: number, value: number, patchFields: Partial<AssignState>) => {
    const [lsb, off] = assignByteAddr(idx, relOffset);
    onUpdatePatch(
      (prev) => ({
        ...prev,
        assigns: prev.assigns.map((a, i) => (i === idx ? { ...a, ...patchFields } : a)),
      }),
      [lsb, off, [value]]
    );
  };

  /**
   * Write a 3-nibble value starting at relOffset (handles Assign 7 crossing 01:7F -> 02:00 atomically).
   */
  const setRelNibble3 = (idx: number, relOffset: number, val: number, patchFields: Partial<AssignState>) => {
    const [b0, b1, b2] = encodeNibble3(val);
    const [l0, o0] = assignByteAddr(idx, relOffset);
    const [l1, o1] = assignByteAddr(idx, relOffset + 1);
    const [l2] = assignByteAddr(idx, relOffset + 2);

    const updater = (prev: GR55Patch) => ({
      ...prev,
      assigns: prev.assigns.map((a, i) => (i === idx ? { ...a, ...patchFields } : a)),
    });

    if (l0 === l1 && l1 === l2) {
      onUpdatePatch(updater, [l0, o0, [b0, b1, b2]]);
    } else if (l0 === l1) {
      const [, o2] = assignByteAddr(idx, relOffset + 2);
      onUpdatePatch(updater, [
        [l0, o0, [b0, b1]],
        [l2, o2, [b2]],
      ]);
    } else {
      // Split across page boundary (Assign 7 Target: 01:7F + 02:00..01) in a single atomic Undo step
      onUpdatePatch(updater, [
        [l0, o0, [b0]],
        [l1, o1, [b1, b2]],
      ]);
    }
  };

  const handleResetAssign = () => {
    const defaultBytes = [
      0, // enabled OFF
      ...encodeNibble3(0), // targetIndex
      ...encodeNibble3(0), // targetMin
      ...encodeNibble3(100), // targetMax
      0, // source
      0, // mode (Moment)
      0, // rangeLow
      127, // rangeHigh
      0, // intTrigger
      30, // intTime
      0, // intCurve
      50, // waveRate
      0, // waveForm
    ];

    const frames: MidiFrame[] = [];
    for (let rel = 0; rel < defaultBytes.length; rel++) {
      const [lsb, off] = assignByteAddr(selectedIdx, rel);
      const last = frames[frames.length - 1];
      if (last && last[0] === lsb && last[1] + last[2].length === off) {
        last[2].push(defaultBytes[rel]);
      } else {
        frames.push([lsb, off, [defaultBytes[rel]]]);
      }
    }

    onUpdatePatch(
      (prev) => ({
        ...prev,
        assigns: prev.assigns.map((a, i) =>
          i === selectedIdx
            ? {
                ...a,
                enabled: false,
                targetIndex: 0,
                targetMin: 0,
                targetMax: 100,
                source: 0,
                mode: 0,
                rangeLow: 0,
                rangeHigh: 127,
                intTrigger: 0,
                intTime: 30,
                intCurve: 0,
                waveRate: 50,
                waveForm: 0,
              }
            : a
        ),
      }),
      frames
    );
  };

  const targetSpec = resolveAssignTargetSpec(
    assign.targetIndex,
    assign.targetMin,
    assign.targetMax
  );

  return (
    <div className="space-y-3">
      {/* Top 8 Assign Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
        {patch.assigns.map((a, idx) => {
          const isSel = idx === selectedIdx;
          const color = ASSIGN_COLORS[idx] ?? '#06b6d4';
          const srcName = sources[a.source] ?? `SRC ${a.source}`;
          const tgtName = targets[a.targetIndex] ?? `TGT ${a.targetIndex}`;
          return (
            <div
              key={a.id}
              onClick={() => setSelectedIdx(idx)}
              className={`rounded-xl border p-2 cursor-pointer transition flex flex-col justify-between gap-1 ${
                isSel ? 'bg-[#1f2738]' : 'bg-[#171c26] hover:bg-[#1c222f]'
              } ${a.enabled ? '' : 'opacity-55'}`}
              style={{
                borderColor: isSel ? color : a.enabled ? `${color}66` : '#283040',
                boxShadow: isSel ? `0 0 14px ${color}33` : 'none',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold font-mono-num tracking-wider" style={{ color: a.enabled ? color : '#94a3b8' }}>
                  ASG {a.id}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setRelByte(idx, 0, a.enabled ? 0 : 1, { enabled: !a.enabled });
                  }}
                  className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                  title={`Turn Assign ${a.id} ${a.enabled ? 'OFF' : 'ON'}`}
                >
                  <Power className="w-3 h-3" style={{ color: a.enabled ? color : '#475569' }} />
                </button>
              </div>
              <div className="text-[9px] text-cyan-300 truncate leading-tight">{srcName}</div>
              <div className="text-[9px] text-slate-400 truncate leading-tight">{tgtName}</div>
            </div>
          );
        })}
      </div>

      {/* Selected Assign Detailed Editor */}
      <div
        className="bg-[#171c26] border border-[#252d3c] rounded-xl p-4 space-y-4"
        style={{ borderTop: `2px solid ${accent}` }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#242c3b]">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setRelByte(selectedIdx, 0, assign.enabled ? 0 : 1, { enabled: !assign.enabled })}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer transition"
              style={{
                borderColor: assign.enabled ? accent : '#334155',
                backgroundColor: assign.enabled ? `${accent}22` : '#0d1016',
                color: assign.enabled ? accent : '#94a3b8',
              }}
            >
              <Power className="w-3.5 h-3.5" />
              Assign {assign.id} {assign.enabled ? 'ON' : 'OFF'}
            </button>
            <span className="text-[11px] text-slate-400 truncate max-w-[360px]">
              {targets[assign.targetIndex] ?? `Target ${assign.targetIndex}`}
            </span>
          </div>
          <button
            onClick={handleResetAssign}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0d1016] border border-[#2d374a] text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Target & Min/Max */}
          <div className="lg:col-span-6 bg-[#11151d] border border-[#242c3b] rounded-xl p-3 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              Target Parameter ({targets.length})
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={targetFilter}
                onChange={(e) => setTargetFilter(e.target.value)}
                placeholder="Filter target (e.g. Level, Amp, Delay, PCM1)..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#0d1016] border border-[#2d374a] text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60"
              />
            </div>

            <StudioSelect
              value={assign.targetIndex}
              onValueChange={(v) => {
                const next = Number(v);
                setRelNibble3(selectedIdx, 1, next, { targetIndex: next });
              }}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-2 text-xs font-semibold text-white"
            >
              {filteredTargets.map((t) => (
                <option key={t.idx} value={t.idx}>
                  {t.name}
                </option>
              ))}
            </StudioSelect>

            <div className="flex items-center justify-start gap-5 pt-1">
              <RotaryKnob
                label="Target Min"
                value={assign.targetMin}
                min={targetSpec.min}
                max={targetSpec.max}
                defaultValue={targetSpec.min}
                displayValue={targetSpec.formatValue(assign.targetMin)}
                color="#f59e0b"
                size={54}
                onChange={(v) => setRelNibble3(selectedIdx, 4, v, { targetMin: v })}
              />
              <RotaryKnob
                label="Target Max"
                value={assign.targetMax}
                min={targetSpec.min}
                max={targetSpec.max}
                defaultValue={Math.min(targetSpec.max, Math.max(targetSpec.min, 100))}
                displayValue={targetSpec.formatValue(assign.targetMax)}
                color="#f97316"
                size={54}
                onChange={(v) => setRelNibble3(selectedIdx, 7, v, { targetMax: v })}
              />
            </div>
          </div>

          {/* Source & Active Range */}
          <div className="lg:col-span-6 bg-[#11151d] border border-[#242c3b] rounded-xl p-3 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Source & Active Range
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  Source ({sources.length})
                </label>
                <StudioSelect
                  value={assign.source}
                  onValueChange={(v) => {
                    const next = Number(v);
                    setRelByte(selectedIdx, 10, next, { source: next });
                  }}
                  className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-2 text-xs font-semibold text-white"
                >
                  {sources.map((s, i) => (
                    <option key={`${i}-${s}`} value={i}>
                      {s}
                    </option>
                  ))}
                </StudioSelect>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  Mode
                </label>
                <StudioSelect
                  value={assign.mode}
                  onValueChange={(v) => {
                    const next = Number(v) === 1 ? 1 : 0;
                    setRelByte(selectedIdx, 11, next, { mode: next });
                  }}
                  className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-2 text-xs font-semibold text-white"
                >
                  <option value={0}>Moment</option>
                  <option value={1}>Toggle</option>
                </StudioSelect>
              </div>
            </div>

            <div className="flex items-center justify-start gap-5 pt-1">
              <RotaryKnob
                label="Range Low"
                value={assign.rangeLow}
                min={0}
                max={126}
                defaultValue={0}
                color="#06b6d4"
                size={54}
                onChange={(v) => setRelByte(selectedIdx, 12, v, { rangeLow: v })}
              />
              <RotaryKnob
                label="Range High"
                value={assign.rangeHigh}
                min={1}
                max={127}
                defaultValue={127}
                color="#3b82f6"
                size={54}
                onChange={(v) => setRelByte(selectedIdx, 13, v, { rangeHigh: v })}
              />
            </div>
          </div>
        </div>

        {/* Contextual Sub-Panel: Internal Pedal (source === 4) */}
        {assign.source === 4 && (
          <div className="bg-[#11151d] border border-emerald-500/30 rounded-xl p-3 flex flex-wrap items-center justify-start gap-5">
            <div className="flex flex-col gap-1 min-w-[160px]">
              <label className="text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                Internal Pedal Trigger
              </label>
              <StudioSelect
                value={assign.intTrigger}
                onValueChange={(v) => {
                  const next = Number(v);
                  setRelByte(selectedIdx, 14, next, { intTrigger: next });
                }}
                className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                {intTriggers.map((t, i) => (
                  <option key={`${i}-${t}`} value={i}>
                    {t}
                  </option>
                ))}
              </StudioSelect>
            </div>
            <RotaryKnob
              label="Time"
              value={assign.intTime}
              min={0}
              max={100}
              defaultValue={30}
              color="#10b981"
              size={54}
              onChange={(v) => setRelByte(selectedIdx, 15, v, { intTime: v })}
            />
            <div className="flex flex-col gap-1 min-w-[140px]">
              <label className="text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                Curve
              </label>
              <StudioSelect
                value={assign.intCurve}
                onValueChange={(v) => {
                  const next = Number(v);
                  setRelByte(selectedIdx, 16, next, { intCurve: next });
                }}
                className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                {intCurves.map((c, i) => (
                  <option key={`${i}-${c}`} value={i}>
                    {c}
                  </option>
                ))}
              </StudioSelect>
            </div>
          </div>
        )}

        {/* Contextual Sub-Panel: Wave Pedal (source === 5) */}
        {assign.source === 5 && (
          <div className="bg-[#11151d] border border-purple-500/30 rounded-xl p-3 flex flex-wrap items-center justify-start gap-5">
            <RotaryKnob
              label="Wave Rate"
              value={assign.waveRate}
              min={0}
              max={100}
              defaultValue={50}
              color="#8b5cf6"
              size={54}
              onChange={(v) => setRelByte(selectedIdx, 17, v, { waveRate: v })}
            />
            <div className="flex flex-col gap-1 min-w-[160px]">
              <label className="text-[9px] font-bold uppercase tracking-wider text-purple-300">
                Wave Form
              </label>
              <StudioSelect
                value={assign.waveForm}
                onValueChange={(v) => {
                  const next = Number(v);
                  setRelByte(selectedIdx, 18, next, { waveForm: next });
                }}
                className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                {waveForms.map((w, i) => (
                  <option key={`${i}-${w}`} value={i}>
                    {w}
                  </option>
                ))}
              </StudioSelect>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
