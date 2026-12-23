import React from 'react';
import { GR55_DATA, GR55Patch, PedalGkState, readSyxByte } from '../core/patchModel';
import { SystemOverrideInfo } from '../core/systemModel';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';

interface PedalGkViewProps {
  patch: GR55Patch;
  onUpdatePatch: (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: [number, number, number[]]) => void;
  systemOverrides?: SystemOverrideInfo;
}

const SOURCE_LABELS = ['PCM 1', 'PCM 2', 'MODEL', 'NORM PU'] as const;
const CROSS_FADER_OPTS = ['Off', 'Toe', 'Heel'] as const;

export const PedalGkView: React.FC<PedalGkViewProps> = ({ patch, onUpdatePatch, systemOverrides }) => {
  const renderOverrideBadge = (label?: string) =>
    label ? (
      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/15 border border-amber-500/40 text-amber-300">
        SYSTEM: {label}
      </span>
    ) : null;
  const buf = patch.rawSyx ?? new Uint8Array(1333);

  const readB = (lsb: number, off: number, fb = 0) => readSyxByte(buf, lsb, off, fb);
  const sendB = (lsb: number, off: number, val: number) => onUpdatePatch((p) => p, [lsb, off, [val]]);
  const setPedalField = (key: keyof PedalGkState, lsb: number, off: number, val: number) =>
    onUpdatePatch((p) => ({ ...p, pedals: { ...p.pedals, [key]: val } }), [lsb, off, [val]]);

  const renderToggleRow = (title: string, addrs: Array<[number, number]>, labels: readonly string[]) => (
    <div className="space-y-1.5">
      <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{title}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {addrs.map(([lsb, off], i) => {
          const on = readB(lsb, off, 0) === 1;
          return (
            <button
              key={`${lsb}-${off}`}
              onClick={() => sendB(lsb, off, on ? 0 : 1)}
              className={`px-2 py-1 rounded-md border text-[10px] font-bold uppercase tracking-wider cursor-pointer transition ${
                on
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-500 hover:text-slate-300'
              }`}
            >
              {labels[i]}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderExpSubParams = (
    fn: number,
    baseOff: number,
    modCtrlAddr: [number, number]
  ) => {
    switch (fn) {
      case 2: // Tone Volume
        return renderToggleRow(
          'Active Sources',
          [
            [0x00, baseOff],
            [0x00, baseOff + 1],
            [0x00, baseOff + 2],
            [0x00, baseOff + 3],
          ],
          SOURCE_LABELS
        );
      case 3: // Pitch Bend
        return (
          <div className="space-y-2.5">
            <div className="flex justify-center">
              <RotaryKnob
                label="Bend Depth"
                value={Math.max(12, Math.min(36, readB(0x00, baseOff + 4, 24)))}
                min={12}
                max={36}
                defaultValue={24}
                displayValue={`${readB(0x00, baseOff + 4, 24) - 24 > 0 ? '+' : ''}${readB(0x00, baseOff + 4, 24) - 24}`}
                color="#06b6d4"
                size={54}
                onChange={(v) => sendB(0x00, baseOff + 4, v)}
              />
            </div>
            {renderToggleRow(
              'Active Sources',
              [
                [0x00, baseOff + 5],
                [0x00, baseOff + 6],
                [0x00, baseOff + 7],
              ],
              ['PCM 1', 'PCM 2', 'MODEL']
            )}
          </div>
        );
      case 4: // Modulation
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-start gap-5">
              <RotaryKnob
                label="Min"
                value={readB(0x00, baseOff + 8, 0)}
                min={0}
                max={127}
                defaultValue={0}
                displayValue={`${Math.round((readB(0x00, baseOff + 8, 0) * 100) / 127)}`}
                color="#06b6d4"
                size={54}
                onChange={(v) => sendB(0x00, baseOff + 8, v)}
              />
              <RotaryKnob
                label="Max"
                value={readB(0x00, baseOff + 9, 127)}
                min={0}
                max={127}
                defaultValue={127}
                displayValue={`${Math.round((readB(0x00, baseOff + 9, 127) * 100) / 127)}`}
                color="#3b82f6"
                size={54}
                onChange={(v) => sendB(0x00, baseOff + 9, v)}
              />
            </div>
            {renderToggleRow(
              'Active Sources',
              [
                [0x00, baseOff + 10],
                [0x00, baseOff + 11],
              ],
              ['PCM 1', 'PCM 2']
            )}
          </div>
        );
      case 5: // Cross Fader
        return (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SOURCE_LABELS.map((lbl, i) => (
              <div key={lbl} className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold uppercase text-slate-400">{lbl}</span>
                <StudioSelect
                  value={readB(0x00, baseOff + 12 + i, 0)}
                  onValueChange={(v) => sendB(0x00, baseOff + 12 + i, Number(v))}
                  className="bg-[#0d1016] border border-[#2d374a] rounded-md px-1.5 py-1 text-[11px] font-semibold text-white"
                >
                  {CROSS_FADER_OPTS.map((opt, oi) => (
                    <option key={opt} value={oi}>
                      {opt}
                    </option>
                  ))}
                </StudioSelect>
              </div>
            ))}
          </div>
        );
      case 6: // Delay Level
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="Delay Min"
              value={readB(0x00, baseOff + 16, 0)}
              min={0}
              max={120}
              defaultValue={0}
              color="#10b981"
              size={54}
              onChange={(v) => sendB(0x00, baseOff + 16, v)}
            />
            <RotaryKnob
              label="Delay Max"
              value={readB(0x00, baseOff + 17, 100)}
              min={0}
              max={120}
              defaultValue={100}
              color="#10b981"
              size={54}
              onChange={(v) => sendB(0x00, baseOff + 17, v)}
            />
          </div>
        );
      case 7: // Reverb Level
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="Reverb Min"
              value={readB(0x00, baseOff + 18, 0)}
              min={0}
              max={100}
              defaultValue={0}
              color="#8b5cf6"
              size={54}
              onChange={(v) => sendB(0x00, baseOff + 18, v)}
            />
            <RotaryKnob
              label="Reverb Max"
              value={readB(0x00, baseOff + 19, 100)}
              min={0}
              max={100}
              defaultValue={100}
              color="#8b5cf6"
              size={54}
              onChange={(v) => sendB(0x00, baseOff + 19, v)}
            />
          </div>
        );
      case 8: // Chorus Level
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="Chorus Min"
              value={readB(0x00, baseOff + 20, 0)}
              min={0}
              max={100}
              defaultValue={0}
              color="#3b82f6"
              size={54}
              onChange={(v) => sendB(0x00, baseOff + 20, v)}
            />
            <RotaryKnob
              label="Chorus Max"
              value={readB(0x00, baseOff + 21, 100)}
              min={0}
              max={100}
              defaultValue={100}
              color="#3b82f6"
              size={54}
              onChange={(v) => sendB(0x00, baseOff + 21, v)}
            />
          </div>
        );
      case 9: // MOD Control
        return (
          <div className="flex items-center justify-start gap-5">
            <RotaryKnob
              label="MOD Min"
              value={readB(modCtrlAddr[0], modCtrlAddr[1], 0)}
              min={0}
              max={100}
              defaultValue={0}
              color="#f97316"
              size={54}
              onChange={(v) => sendB(modCtrlAddr[0], modCtrlAddr[1], v)}
            />
            <RotaryKnob
              label="MOD Max"
              value={readB(modCtrlAddr[0], modCtrlAddr[1] + 1, 100)}
              min={0}
              max={100}
              defaultValue={100}
              color="#f97316"
              size={54}
              onChange={(v) => sendB(modCtrlAddr[0], modCtrlAddr[1] + 1, v)}
            />
          </div>
        );
      default:
        return null;
    }
  };

  const renderToneSwMatrix = (
    offAddrs: Array<[number, number]>,
    onAddrs: Array<[number, number]>
  ) => (
    <div className="space-y-2 pt-1">
      {renderToggleRow("When 'OFF'", offAddrs, SOURCE_LABELS)}
      {renderToggleRow("When 'ON'", onAddrs, SOURCE_LABELS)}
    </div>
  );

  const ctlFns = GR55_DATA.ctlFunctions;
  const expFns = GR55_DATA.expFunctions;
  const expSwFns = GR55_DATA.expSwFunctions;
  const gkSwFns = GR55_DATA.gkSwFunctions;

  return (
    <div className="flex-1 overflow-y-auto space-y-4 pr-1">
      <div className="text-[11px] text-slate-500">
        Active when System Pedal/GK is set to <strong className="text-slate-300">PATCH SETTING</strong>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
        {/* CTL Pedal */}
        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3" style={{ borderTop: '2px solid #f97316' }}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-white">CTL Pedal</span>
                {renderOverrideBadge(systemOverrides?.pedals.ctl)}
              </div>
              <div className="text-[10px] text-slate-500">Built-in Control Footswitch</div>
            </div>
            <button
              onClick={() => setPedalField('ctlStatus', 0x00, 0x11, patch.pedals.ctlStatus ? 0 : 1)}
              className={`px-2 py-0.5 rounded border text-[9px] font-bold uppercase cursor-pointer ${
                patch.pedals.ctlStatus
                  ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-500'
              }`}
            >
              Init: {patch.pedals.ctlStatus ? 'ON' : 'OFF'}
            </button>
          </div>
          <StudioSelect
            value={patch.pedals.ctlFn}
            onValueChange={(v) => setPedalField('ctlFn', 0x00, 0x12, Number(v))}
            className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
          >
            {ctlFns.map((opt, idx) => (
              <option key={`${idx}-${opt}`} value={idx}>
                {opt}
              </option>
            ))}
          </StudioSelect>
          {patch.pedals.ctlFn === 1 && (
            <div className="space-y-2 pt-1 border-t border-[#242c3b]">
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[9px] font-bold uppercase text-slate-400">Hold Type</span>
                  <StudioSelect
                    value={readB(0x00, 0x13, 0)}
                    onValueChange={(v) => sendB(0x00, 0x13, Number(v))}
                    className="bg-[#0d1016] border border-[#2d374a] rounded-md px-2 py-1 text-[11px] font-semibold text-white"
                  >
                    {GR55_DATA.ctlHoldTypes.map((opt, i) => (
                      <option key={`${i}-${opt}`} value={i}>
                        Type {opt}
                      </option>
                    ))}
                  </StudioSelect>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[9px] font-bold uppercase text-slate-400">Switch Mode</span>
                  <StudioSelect
                    value={readB(0x00, 0x14, 0)}
                    onValueChange={(v) => sendB(0x00, 0x14, Number(v))}
                    className="bg-[#0d1016] border border-[#2d374a] rounded-md px-2 py-1 text-[11px] font-semibold text-white"
                  >
                    {GR55_DATA.ctlHoldModes.map((opt, i) => (
                      <option key={`${i}-${opt}`} value={i}>
                        {opt}
                      </option>
                    ))}
                  </StudioSelect>
                </div>
              </div>
              {renderToggleRow(
                'Hold Target',
                [
                  [0x00, 0x15],
                  [0x00, 0x16],
                ],
                ['PCM 1', 'PCM 2']
              )}
            </div>
          )}
          {patch.pedals.ctlFn === 3 &&
            renderToneSwMatrix(
              [
                [0x00, 0x17],
                [0x00, 0x18],
                [0x00, 0x19],
                [0x00, 0x1a],
              ],
              [
                [0x00, 0x1b],
                [0x00, 0x1c],
                [0x00, 0x1d],
                [0x00, 0x1e],
              ]
            )}
        </div>

        {/* EXP SW */}
        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3" style={{ borderTop: '2px solid #f59e0b' }}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-white">EXP Pedal SW</span>
                {renderOverrideBadge(systemOverrides?.pedals.expSw)}
              </div>
              <div className="text-[10px] text-slate-500">Toe switch under Expression pedal</div>
            </div>
            <button
              onClick={() => setPedalField('expSwStatus', 0x00, 0x4d, patch.pedals.expSwStatus ? 0 : 1)}
              className={`px-2 py-0.5 rounded border text-[9px] font-bold uppercase cursor-pointer ${
                patch.pedals.expSwStatus
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                  : 'bg-[#0d1016] border-[#283040] text-slate-500'
              }`}
            >
              Init: {patch.pedals.expSwStatus ? 'ON' : 'OFF'}
            </button>
          </div>
          <StudioSelect
            value={patch.pedals.expSwFn}
            onValueChange={(v) => setPedalField('expSwFn', 0x00, 0x4e, Number(v))}
            className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
          >
            {expSwFns.map((opt, idx) => (
              <option key={`${idx}-${opt}`} value={idx}>
                {opt}
              </option>
            ))}
          </StudioSelect>
          {patch.pedals.expSwFn === 2 &&
            renderToneSwMatrix(
              [
                [0x00, 0x53],
                [0x00, 0x54],
                [0x00, 0x55],
                [0x00, 0x56],
              ],
              [
                [0x00, 0x57],
                [0x00, 0x58],
                [0x00, 0x59],
                [0x00, 0x5a],
              ]
            )}
        </div>

        {/* EXP Pedal (OFF) */}
        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3" style={{ borderTop: '2px solid #06b6d4' }}>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-white">EXP Pedal (OFF)</span>
              {renderOverrideBadge(systemOverrides?.pedals.exp)}
            </div>
            <div className="text-[10px] text-slate-500">When EXP Pedal SW LED is OFF</div>
          </div>
          <StudioSelect
            value={patch.pedals.expOffFn}
            onValueChange={(v) => setPedalField('expOffFn', 0x00, 0x1f, Number(v))}
            className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
          >
            {expFns.map((opt, idx) => (
              <option key={`${idx}-${opt}`} value={idx}>
                {opt}
              </option>
            ))}
          </StudioSelect>
          {renderExpSubParams(patch.pedals.expOffFn, 0x20, [0x02, 0x42])}
        </div>

        {/* EXP Pedal (ON) */}
        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3" style={{ borderTop: '2px solid #3b82f6' }}>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-white">EXP Pedal (ON)</span>
              {renderOverrideBadge(systemOverrides?.pedals.expOn)}
            </div>
            <div className="text-[10px] text-slate-500">When EXP Pedal SW LED is ON</div>
          </div>
          <StudioSelect
            value={patch.pedals.expOnFn}
            onValueChange={(v) => setPedalField('expOnFn', 0x00, 0x36, Number(v))}
            className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
          >
            {expFns.map((opt, idx) => (
              <option key={`${idx}-${opt}`} value={idx}>
                {opt}
              </option>
            ))}
          </StudioSelect>
          {renderExpSubParams(patch.pedals.expOnFn, 0x37, [0x02, 0x44])}
        </div>

        {/* GK Volume */}
        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-3" style={{ borderTop: '2px solid #10b981' }}>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-white">GK Volume Knob</span>
              {renderOverrideBadge(systemOverrides?.pedals.gkVol)}
            </div>
            <div className="text-[10px] text-slate-500">Master knob on GK-3 pickup</div>
          </div>
          <StudioSelect
            value={patch.pedals.gkVolFn}
            onValueChange={(v) => setPedalField('gkVolFn', 0x00, 0x5b, Number(v))}
            className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
          >
            {expFns.map((opt, idx) => (
              <option key={`${idx}-${opt}`} value={idx}>
                {opt}
              </option>
            ))}
          </StudioSelect>
          {renderExpSubParams(patch.pedals.gkVolFn, 0x5c, [0x02, 0x46])}
        </div>

        {/* GK S1 & S2 */}
        <div className="bg-[#141821] border border-[#283040] rounded-xl p-4 space-y-4" style={{ borderTop: '2px solid #8b5cf6' }}>
          <div className="space-y-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-white">GK S1 Button</span>
                {renderOverrideBadge(systemOverrides?.pedals.gkS1)}
              </div>
              <div className="text-[10px] text-slate-500">S1 switch on GK-3 pickup</div>
            </div>
            <StudioSelect
              value={patch.pedals.gkS1Fn}
              onValueChange={(v) => setPedalField('gkS1Fn', 0x00, 0x72, Number(v))}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
            >
              {gkSwFns.map((opt, idx) => (
                <option key={`${idx}-${opt}`} value={idx}>
                  {opt}
                </option>
              ))}
            </StudioSelect>
            {patch.pedals.gkS1Fn === 2 &&
              renderToneSwMatrix(
                [
                  [0x00, 0x77],
                  [0x00, 0x78],
                  [0x00, 0x79],
                  [0x00, 0x7a],
                ],
                [
                  [0x00, 0x7b],
                  [0x00, 0x7c],
                  [0x00, 0x7d],
                  [0x00, 0x7e],
                ]
              )}
          </div>

          <div className="space-y-2 pt-3 border-t border-[#242c3b]">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-white">GK S2 Button</span>
                {renderOverrideBadge(systemOverrides?.pedals.gkS2)}
              </div>
              <div className="text-[10px] text-slate-500">S2 switch on GK-3 pickup</div>
            </div>
            <StudioSelect
              value={patch.pedals.gkS2Fn}
              onValueChange={(v) => setPedalField('gkS2Fn', 0x00, 0x7f, Number(v))}
              className="w-full bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-2 text-xs font-semibold text-white"
            >
              {gkSwFns.map((opt, idx) => (
                <option key={`${idx}-${opt}`} value={idx}>
                  {opt}
                </option>
              ))}
            </StudioSelect>
            {patch.pedals.gkS2Fn === 2 &&
              renderToneSwMatrix(
                [
                  [0x01, 0x04],
                  [0x01, 0x05],
                  [0x01, 0x06],
                  [0x01, 0x07],
                ],
                [
                  [0x01, 0x08],
                  [0x01, 0x09],
                  [0x01, 0x0a],
                  [0x01, 0x0b],
                ]
              )}
          </div>
        </div>
      </div>
    </div>
  );
};
