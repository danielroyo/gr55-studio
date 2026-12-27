import React, { useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Footprints,
  Guitar,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Music,
  Power,
  Radio,
  Search,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  EditorTabId,
  EMPTY_SYX,
  EQ_HIGH_CUT_LABELS,
  EQ_LOW_CUT_LABELS,
  EQ_MID_FREQ_LABELS,
  EQ_MID_Q_LABELS,
  getModelingTypesForCategory,
  GR55_DATA,
  GR55Patch,
  PcmChannelState,
  readSyxByte,
} from '../core/patchModel';
import { encodeDelayTime3, encodeNibblePair, ui100ToMidi127, uiPanToMidi127 } from '../core/sysex';
import { RotaryKnob } from './RotaryKnob';
import { StudioSelect } from './StudioSelect';
import { DynamicFxEditor } from './DynamicFxEditor';
import { PCM_VELO_CURVES, PcmSynthPanel, rawToSigned50, signed50ToRaw } from './PcmSynthPanel';
import { ModelingInstrumentPanel } from './ModelingInstrumentPanel';
import { BlockPresetBar } from './BlockPresetBar';
import {
  isPresettableBlock,
  PresettableBlockId,
  SavedBlockPreset,
} from '../core/blockPresets';
import {
  EQ_HIGH_CUT_HZ,
  EQ_LOW_CUT_HZ,
  EQ_MID_FREQ_HZ,
  EQ_MID_Q_VALUES,
} from '../core/eqResponse';
import { EqualizerPanel } from './EqualizerPanel';
import { AmpEditorPanel } from './AmpEditorPanel';
import { PcmTonePickerModal } from './PcmTonePickerModal';

interface BlockPresetController {
  canPasteBlock: (blockId: PresettableBlockId) => boolean;
  getPresetsForBlock: (blockId: PresettableBlockId) => SavedBlockPreset[];
  getActivePresetId: (blockId: PresettableBlockId) => string;
  onCopyBlock: (blockId: PresettableBlockId) => void;
  onPasteBlock: (blockId: PresettableBlockId) => void;
  onApplyPreset: (blockId: PresettableBlockId, preset: SavedBlockPreset) => void;
  onSavePreset: (blockId: PresettableBlockId, name: string) => void;
  onDeletePreset: (id: string) => void;
}

interface ParameterEditorProps {
  patch: GR55Patch;
  selectedTab: EditorTabId;
  onUpdatePatch: (updater: (prev: GR55Patch) => GR55Patch, midiMsg?: [number, number, number[]]) => void;
  blockPresets?: BlockPresetController;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

const BLOCK_HEADER: Record<
  EditorTabId,
  { title: string; color: string; Icon: React.FC<{ className?: string; style?: React.CSSProperties }> }
> = {
  pcm1: { title: 'PCM Synth 1', color: '#06b6d4', Icon: Music },
  pcm2: { title: 'PCM Synth 2', color: '#8b5cf6', Icon: Music },
  modeling: { title: 'COSM Modeling', color: '#f97316', Icon: Guitar },
  normalPu: { title: 'Normal Pickup', color: '#eab308', Icon: Radio },
  amp: { title: 'COSM PreAmp & Speaker', color: '#f97316', Icon: Radio },
  mod: { title: 'MOD & Noise Suppressor (NS)', color: '#06b6d4', Icon: Activity },
  mfx: { title: 'Multi-Effects (MFX)', color: '#f59e0b', Icon: SlidersHorizontal },
  delay: { title: 'Delay (DLY)', color: '#10b981', Icon: AudioWaveform },
  reverb: { title: 'Reverb (REV)', color: '#8b5cf6', Icon: Sparkles },
  chorus: { title: 'Chorus (CHO)', color: '#3b82f6', Icon: Waves },
  eq: { title: 'Master EQ', color: '#eab308', Icon: Volume2 },
  master: { title: 'Master & Alternate Tuning', color: '#f97316', Icon: Sliders },
  pedals: { title: 'Pedal / GK Control (Patch)', color: '#06b6d4', Icon: Footprints },
  assigns: { title: 'Control Assigns (1–8)', color: '#94a3b8', Icon: LayoutGrid },
};

const MODELING_CATEGORIES = ['Electric Guitar', 'Acoustic', 'Electric Bass', 'Synth'];

const TogglePill: React.FC<{ label: string; value: boolean; onToggle: () => void; color?: string }> = ({
  label,
  value,
  onToggle,
  color = '#f97316',
}) => (
  <div className="flex flex-col items-center gap-1">
    {label && <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">{label}</span>}
    <button
      onClick={onToggle}
      className="flex items-center w-14 h-6 rounded-full p-0.5 border border-[#2d374a] bg-[#0d1016] transition cursor-pointer relative"
      style={value ? { borderColor: `${color}88` } : undefined}
    >
      <span
        className={`w-5 h-5 rounded-full transition-transform ${
          value ? 'translate-x-7' : 'translate-x-0 bg-slate-600'
        }`}
        style={value ? { backgroundColor: color, boxShadow: `0 0 8px ${color}aa` } : undefined}
      />
      <span
        className={`absolute text-[8px] font-bold uppercase ${
          value ? 'left-2 text-slate-200' : 'right-2 text-slate-500'
        }`}
      >
        {value ? 'ON' : 'OFF'}
      </span>
    </button>
  </div>
);

export const ParameterEditor: React.FC<ParameterEditorProps> = ({
  patch,
  selectedTab,
  onUpdatePatch,
  blockPresets,
  isExpanded = false,
  onToggleExpand,
}) => {
  const [pcmPickerChannel, setPcmPickerChannel] = useState<'pcm1' | 'pcm2' | null>(null);
  const [pcmSubTab, setPcmSubTab] = useState<'tone' | 'pitch' | 'tvf' | 'tva' | 'lfo'>('tone');
  const [modSubTab, setModSubTab] = useState<'tone' | 'pitch'>('tone');

  const meta = BLOCK_HEADER[selectedTab];

  const updatePcm = (
    channel: 'pcm1' | 'pcm2',
    next: Partial<PcmChannelState>,
    midi?: [number, number, number[]]
  ) => {
    onUpdatePatch((prev) => ({ ...prev, [channel]: { ...prev[channel], ...next } }), midi);
  };

  const getHeaderEnabled = (): boolean | null => {
    switch (selectedTab) {
      case 'pcm1':
        return patch.pcm1.enabled;
      case 'pcm2':
        return patch.pcm2.enabled;
      case 'modeling':
        return patch.modeling.enabled;
      case 'normalPu':
        return patch.normalPuEnabled;
      case 'amp':
      case 'mod':
      case 'mfx':
      case 'delay':
      case 'reverb':
      case 'chorus':
      case 'eq':
        return patch[selectedTab].enabled;
      default:
        return null;
    }
  };

  const toggleHeaderEnabled = () => {
    switch (selectedTab) {
      case 'pcm1':
        updatePcm('pcm1', { enabled: !patch.pcm1.enabled }, [0x20, 0x03, [patch.pcm1.enabled ? 1 : 0]]);
        break;
      case 'pcm2':
        updatePcm('pcm2', { enabled: !patch.pcm2.enabled }, [0x21, 0x03, [patch.pcm2.enabled ? 1 : 0]]);
        break;
      case 'modeling':
        onUpdatePatch(
          (p) => ({ ...p, modeling: { ...p.modeling, enabled: !p.modeling.enabled } }),
          [0x10, 0x0a, [patch.modeling.enabled ? 1 : 0]]
        );
        break;
      case 'normalPu':
        onUpdatePatch(
          (p) => ({ ...p, normalPuEnabled: !p.normalPuEnabled }),
          [0x02, 0x32, [patch.normalPuEnabled ? 1 : 0]]
        );
        break;
      case 'amp':
      case 'mod':
      case 'mfx':
      case 'delay':
      case 'reverb':
      case 'chorus':
      case 'eq': {
        const addrMap: Record<'amp' | 'mod' | 'mfx' | 'delay' | 'reverb' | 'chorus' | 'eq', [number, number]> = {
          amp: [0x07, 0x00],
          mod: [0x07, 0x15],
          mfx: [0x03, 0x04],
          chorus: [0x06, 0x00],
          delay: [0x06, 0x05],
          reverb: [0x06, 0x0c],
          eq: [0x06, 0x11],
        };
        const [lsb, off] = addrMap[selectedTab];
        onUpdatePatch(
          (p) => ({ ...p, [selectedTab]: { ...p[selectedTab], enabled: !p[selectedTab].enabled } }),
          [lsb, off, [patch[selectedTab].enabled ? 0 : 1]]
        );
        break;
      }
    }
  };

  const renderPcmPanel = (channel: 'pcm1' | 'pcm2') => {
    const ch = patch[channel];
    const color = channel === 'pcm1' ? '#06b6d4' : '#8b5cf6';
    const lsb = channel === 'pcm1' ? 0x20 : 0x21;
    const filterLsb = channel === 'pcm1' ? 0x30 : 0x31;
    const rawBuf = patch.rawSyx ?? EMPTY_SYX;
    const activeTone = GR55_DATA.pcmTones[ch.toneIndex];
    const lvlVelSens = rawToSigned50(readSyxByte(rawBuf, filterLsb, 0x0e, 64));
    const velCurveType = readSyxByte(rawBuf, filterLsb, 0x0f, 8);
    const portamentoType = readSyxByte(rawBuf, filterLsb, 0x1b, 0);

    return (
      <div className="space-y-3">
        {pcmSubTab === 'tone' ? (
          <div className="space-y-3">
            {/* Active Tone Card (compact width): click to open 910-tone modal, mouse wheel to step ±1 tone */}
            <div className="w-fit max-w-full flex flex-wrap items-center gap-4 bg-[#181d28] border border-[#283040] rounded-xl px-4 py-3">
              <button
                onClick={() => setPcmPickerChannel(channel)}
                onWheel={(e) => {
                  e.preventDefault();
                  const delta = e.deltaY > 0 ? 1 : -1;
                  const nextId = Math.max(0, Math.min(GR55_DATA.pcmTones.length - 1, ch.toneIndex + delta));
                  if (nextId !== ch.toneIndex) {
                    updatePcm(channel, { toneIndex: nextId }, [lsb, 0x01, [Math.floor(nextId / 128), nextId % 128]]);
                  }
                }}
                className="w-[280px] shrink-0 text-left group cursor-pointer bg-[#0d1016] hover:bg-[#131823] border border-[#2d374a] hover:border-cyan-500/60 rounded-lg px-3.5 py-2 transition"
                title="Click to browse all 910 PCM tones • Scroll wheel to step"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-bold uppercase tracking-wider truncate" style={{ color }}>
                    Active Tone — {activeTone?.category}
                  </span>
                  <span className="text-[9px] text-slate-500 group-hover:text-cyan-300 flex items-center gap-1 shrink-0">
                    <Search className="w-3 h-3" /> 910
                  </span>
                </div>
                <div className="text-base font-bold text-white mt-0.5 truncate">
                  {activeTone?.name}
                </div>
              </button>

              <div className="flex items-center gap-4">
                <TogglePill
                  label="Chroma"
                  value={ch.chromatic}
                  color={color}
                  onToggle={() =>
                    updatePcm(channel, { chromatic: !ch.chromatic }, [lsb, 0x06, [ch.chromatic ? 0 : 1]])
                  }
                />
                <TogglePill
                  label="Legato"
                  value={ch.legato}
                  color={color}
                  onToggle={() =>
                    updatePcm(channel, { legato: !ch.legato }, [lsb, 0x07, [ch.legato ? 0 : 1]])
                  }
                />
                <TogglePill
                  label="Nuance"
                  value={ch.nuance}
                  color={color}
                  onToggle={() =>
                    updatePcm(channel, { nuance: !ch.nuance }, [lsb, 0x08, [ch.nuance ? 0 : 1]])
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap items-stretch gap-3">
              {/* Tone / Output (Manual p. 25: Level, Octave, Pan, Lvl Vel Sens, Vel Curve Type) */}
              <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Tone & Velocity
                </div>
                <div className="flex flex-wrap items-center justify-start gap-5">
                  <RotaryKnob
                    label="Level"
                    value={ch.level}
                    color={color}
                    size={54}
                    onChange={(v) => updatePcm(channel, { level: v }, [lsb, 0x04, [ui100ToMidi127(v)]])}
                  />
                  <RotaryKnob
                    label="Octave"
                    value={ch.octave}
                    min={-3}
                    max={3}
                    defaultValue={0}
                    displayValue={ch.octave > 0 ? `+${ch.octave}` : `${ch.octave}`}
                    color={color}
                    size={54}
                    onChange={(v) => updatePcm(channel, { octave: v }, [lsb, 0x05, [0x40 + v]])}
                  />
                  <RotaryKnob
                    label="Pan"
                    value={ch.pan}
                    defaultValue={50}
                    displayValue={ch.pan === 50 ? 'C' : ch.pan < 50 ? `L${50 - ch.pan}` : `R${ch.pan - 50}`}
                    color={color}
                    size={54}
                    onChange={(v) => updatePcm(channel, { pan: v }, [lsb, 0x09, [uiPanToMidi127(v)]])}
                  />
                  <RotaryKnob
                    label="Lvl Vel Sens"
                    value={lvlVelSens}
                    min={-50}
                    max={50}
                    defaultValue={0}
                    displayValue={lvlVelSens > 0 ? `+${lvlVelSens}` : `${lvlVelSens}`}
                    color={color}
                    size={54}
                    onChange={(nv) => onUpdatePatch((p) => p, [filterLsb, 0x0e, [signed50ToRaw(nv)]])}
                  />
                  <div className="flex flex-col gap-1 min-w-[96px]">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Vel Curve
                    </span>
                    <StudioSelect
                      value={velCurveType}
                      onValueChange={(v) => onUpdatePatch((p) => p, [filterLsb, 0x0f, [Number(v)]])}
                      className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
                    >
                      {PCM_VELO_CURVES.map((name, i) => (
                        <option key={name} value={i}>
                          {name}
                        </option>
                      ))}
                    </StudioSelect>
                  </div>
                </div>
              </div>

              {/* String Level 1-6 */}
              <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  String Level (1–6)
                </div>
                <div className="flex flex-wrap items-center justify-start gap-4">
                  {ch.stringLevels.map((lvl, idx) => (
                    <RotaryKnob
                      key={idx}
                      label={`Str ${idx + 1}`}
                      value={lvl}
                      color={color}
                      size={54}
                      onChange={(v) => {
                        const next = [...ch.stringLevels];
                        next[idx] = v;
                        updatePcm(channel, { stringLevels: next }, [lsb, 0x10 + idx, [ui100ToMidi127(v)]]);
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : pcmSubTab === 'pitch' ? (
          <div className="flex flex-wrap items-stretch gap-3">
            {/* Pitch & Portamento (Manual p. 25) */}
            <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Pitch & Portamento
              </div>
              <div className="flex flex-wrap items-center justify-start gap-5">
                <RotaryKnob
                  label="Shift"
                  value={ch.pitchShift}
                  min={-24}
                  max={24}
                  defaultValue={0}
                  displayValue={ch.pitchShift > 0 ? `+${ch.pitchShift}` : `${ch.pitchShift}`}
                  color="#f59e0b"
                  size={54}
                  onChange={(v) => updatePcm(channel, { pitchShift: v }, [lsb, 0x0a, [0x40 + v]])}
                />
                <RotaryKnob
                  label="Fine"
                  value={ch.pitchFine}
                  min={-50}
                  max={50}
                  defaultValue={0}
                  displayValue={ch.pitchFine > 0 ? `+${ch.pitchFine}` : `${ch.pitchFine}`}
                  color="#f59e0b"
                  size={54}
                  onChange={(v) => updatePcm(channel, { pitchFine: v }, [lsb, 0x0b, [0x40 + v]])}
                />
                <div className="flex flex-col gap-1 pl-4 border-l border-[#252d3c]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Portamento Sw
                  </span>
                  <StudioSelect
                    value={ch.portamentoSw}
                    onValueChange={(v) => {
                      const nv = Number(v);
                      updatePcm(channel, { portamentoSw: nv }, [lsb, 0x0c, [nv]]);
                    }}
                    className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-300"
                  >
                    <option value={0}>OFF</option>
                    <option value={1}>ON</option>
                    <option value={2}>TONE</option>
                  </StudioSelect>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Port. Type
                  </span>
                  <div className="flex bg-[#0d1016] border border-[#2d374a] rounded-lg p-0.5">
                    {(['RATE', 'TIME'] as const).map((lbl, idx) => (
                      <button
                        key={lbl}
                        onClick={() => onUpdatePatch((p) => p, [filterLsb, 0x1b, [idx]])}
                        className={`px-2 py-1 rounded text-[9px] font-bold uppercase cursor-pointer ${
                          portamentoType === idx
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <RotaryKnob
                  label="Port. Time"
                  value={ch.portamentoTime}
                  color="#10b981"
                  size={54}
                  onChange={(v) =>
                    updatePcm(channel, { portamentoTime: v }, [lsb, 0x0d, encodeNibblePair(v)])
                  }
                />
              </div>
            </div>

            <PcmSynthPanel
              patch={patch}
              channel={channel}
              tab="pitchEnv"
              color={color}
              onUpdatePatch={onUpdatePatch}
            />
          </div>
        ) : (
          <PcmSynthPanel
            patch={patch}
            channel={channel}
            tab={pcmSubTab}
            color={color}
            onUpdatePatch={onUpdatePatch}
          />
        )}
      </div>
    );
  };

  const renderModelingPanel = () => {
    const m = patch.modeling;
    const modelList = getModelingTypesForCategory(m.category);
    const modelTypeOffset = m.category === 0 ? 0x01 : m.category === 1 ? 0x02 : m.category === 2 ? 0x03 : 0x04;

    return (
      <div className="space-y-3">
        {modSubTab === 'tone' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-stretch gap-3">
              {/* Category + Model + Level */}
              <div className="w-fit bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex flex-wrap items-center gap-4">
                <div className="flex flex-col gap-1 min-w-[140px]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Category
                  </span>
                  <StudioSelect
                    value={m.category}
                    onChange={(e) => {
                      const cat = Number(e.target.value);
                      onUpdatePatch(
                        (p) => ({ ...p, modeling: { ...p.modeling, category: cat, type: 0 } }),
                        [0x10, 0x00, [cat]]
                      );
                    }}
                    className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    {MODELING_CATEGORIES.map((c, idx) => (
                      <option key={c} value={idx}>
                        {c}
                      </option>
                    ))}
                  </StudioSelect>
                </div>

                <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Model ({modelList.length})
                  </span>
                  <StudioSelect
                    value={m.type}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onUpdatePatch(
                        (p) => ({ ...p, modeling: { ...p.modeling, type: v } }),
                        [0x10, modelTypeOffset, [v]]
                      );
                    }}
                    className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    {modelList.map((name, idx) => (
                      <option key={idx} value={idx}>
                        {name}
                      </option>
                    ))}
                  </StudioSelect>
                </div>

                <RotaryKnob
                  label="Level"
                  value={m.level}
                  color="#f97316"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, modeling: { ...p.modeling, level: v } }), [0x10, 0x09, [v]])
                  }
                />
              </div>

              {/* Modeling Noise Suppressor */}
              <div className="w-fit bg-[#171c26] border border-[#252d3c] rounded-xl p-3 flex items-center justify-start gap-5">
                <TogglePill
                  label="Model NS"
                  value={m.nsEnabled}
                  color="#10b981"
                  onToggle={() =>
                    onUpdatePatch(
                      (p) => ({ ...p, modeling: { ...p.modeling, nsEnabled: !p.modeling.nsEnabled } }),
                      [0x10, 0x2b, [m.nsEnabled ? 0 : 1]]
                    )
                  }
                />
                <RotaryKnob
                  label="Threshold"
                  value={m.nsThreshold}
                  color="#10b981"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch(
                      (p) => ({ ...p, modeling: { ...p.modeling, nsThreshold: v } }),
                      [0x10, 0x2c, [v]]
                    )
                  }
                />
                <RotaryKnob
                  label="Release"
                  value={m.nsRelease}
                  color="#10b981"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch(
                      (p) => ({ ...p, modeling: { ...p.modeling, nsRelease: v } }),
                      [0x10, 0x2d, [v]]
                    )
                  }
                />
              </div>
            </div>

            {/* Instrument-specific COSM Modeling Parameters */}
            <ModelingInstrumentPanel patch={patch} onUpdatePatch={onUpdatePatch} />

            {/* String Level 1-6 */}
            <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                String Level (1–6)
              </div>
              <div className="flex flex-wrap items-center justify-start gap-4">
                {m.stringLevels.map((lvl, idx) => (
                  <RotaryKnob
                    key={idx}
                    label={`Str ${idx + 1}`}
                    value={lvl}
                    color="#06b6d4"
                    size={54}
                    onChange={(v) => {
                      const next = [...m.stringLevels];
                      next[idx] = v;
                      onUpdatePatch(
                        (p) => ({ ...p, modeling: { ...p.modeling, stringLevels: next } }),
                        [0x10, 0x0b + idx, [v]]
                      );
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 space-y-2.5">
              <div className="text-[10px] font-bold uppercase tracking-widest text-orange-300">
                String Pitch (1–6)
              </div>
              <div className="flex flex-wrap items-center justify-start gap-4">
                {(m.stringPitchShift ?? [0, 0, 0, 0, 0, 0]).map((sh, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5 bg-[#0f131b] border border-[#222938] rounded-lg p-2">
                    <RotaryKnob
                      label={`Str ${idx + 1}`}
                      value={sh}
                      min={-24}
                      max={24}
                      defaultValue={0}
                      displayValue={sh > 0 ? `+${sh}` : `${sh}`}
                      color="#f97316"
                      size={54}
                      onChange={(v) => {
                        const next = [...(m.stringPitchShift ?? [0, 0, 0, 0, 0, 0])];
                        next[idx] = v;
                        onUpdatePatch(
                          (p) => ({
                            ...p,
                            modeling: {
                              ...p.modeling,
                              stringPitchShift: next,
                              pitchShift: idx === 0 ? v : p.modeling.pitchShift,
                            },
                          }),
                          [0x10, 0x11 + idx * 2, [0x18 + v]]
                        );
                      }}
                    />
                    <RotaryKnob
                      label="Fine"
                      value={m.stringPitchFine?.[idx] ?? 0}
                      min={-50}
                      max={50}
                      defaultValue={0}
                      displayValue={(m.stringPitchFine?.[idx] ?? 0) > 0 ? `+${m.stringPitchFine[idx]}` : `${m.stringPitchFine?.[idx] ?? 0}`}
                      color="#f59e0b"
                      size={44}
                      onChange={(v) => {
                        const next = [...(m.stringPitchFine ?? [0, 0, 0, 0, 0, 0])];
                        next[idx] = v;
                        onUpdatePatch(
                          (p) => ({
                            ...p,
                            modeling: {
                              ...p.modeling,
                              stringPitchFine: next,
                              pitchFine: idx === 0 ? v : p.modeling.pitchFine,
                            },
                          }),
                          [0x10, 0x12 + idx * 2, [0x32 + v]]
                        );
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="w-fit max-w-full bg-[#171c26] border border-[#252d3c] rounded-xl p-3 space-y-3">
              <div className="flex flex-wrap items-center gap-5 pb-2 border-b border-[#252d3c]">
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    12-String
                  </span>
                  <TogglePill
                    label=""
                    value={m.twelveStrEnabled}
                    color="#06b6d4"
                    onToggle={() =>
                      onUpdatePatch(
                        (p) => ({
                          ...p,
                          modeling: { ...p.modeling, twelveStrEnabled: !p.modeling.twelveStrEnabled },
                        }),
                        [0x10, 0x1d, [m.twelveStrEnabled ? 0 : 1]]
                      )
                    }
                  />
                </div>
                <RotaryKnob
                  label="Direct Lvl"
                  value={m.twelveStrDirect}
                  color="#06b6d4"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch(
                      (p) => ({ ...p, modeling: { ...p.modeling, twelveStrDirect: v } }),
                      [0x10, 0x1e, [v]]
                    )
                  }
                />
              </div>
              <div className={`flex flex-wrap items-center justify-start gap-4 transition ${m.twelveStrEnabled ? '' : 'opacity-45'}`}>
                {m.twelveStrShift.map((sh, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5 bg-[#0f131b] border border-[#222938] rounded-lg p-2">
                    <RotaryKnob
                      label={`Str ${idx + 1}`}
                      value={sh}
                      min={-24}
                      max={24}
                      defaultValue={idx < 2 ? 0 : 12}
                      displayValue={sh > 0 ? `+${sh}` : `${sh}`}
                      color="#06b6d4"
                      size={54}
                      onChange={(v) => {
                        const next = [...m.twelveStrShift];
                        next[idx] = v;
                        onUpdatePatch(
                          (p) => ({ ...p, modeling: { ...p.modeling, twelveStrShift: next } }),
                          [0x10, 0x1f + idx * 2, [0x18 + v]]
                        );
                      }}
                    />
                    <RotaryKnob
                      label="Fine"
                      value={m.twelveStrFine[idx] ?? 0}
                      min={-50}
                      max={50}
                      defaultValue={0}
                      displayValue={(m.twelveStrFine[idx] ?? 0) > 0 ? `+${m.twelveStrFine[idx]}` : `${m.twelveStrFine[idx] ?? 0}`}
                      color="#f59e0b"
                      size={44}
                      onChange={(v) => {
                        const next = [...m.twelveStrFine];
                        next[idx] = v;
                        onUpdatePatch(
                          (p) => ({ ...p, modeling: { ...p.modeling, twelveStrFine: next } }),
                          [0x10, 0x20 + idx * 2, [0x32 + v]]
                        );
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderAmbienceFxPanel = (
    fx: 'delay' | 'reverb' | 'chorus',
    types: string[],
    color: string,
    labels: [string, string, string],
    maxLevel: number,
    addrs: {
      type: [number, number];
      p1?: [number, number];
      p2?: [number, number];
      level: [number, number];
      sendMod: [number, number];
      sendMfx: [number, number];
      sendBypass: [number, number];
    }
  ) => {
    const block = patch[fx];
    return (
      <div className="flex flex-wrap items-stretch gap-3">
        <div className="w-fit max-w-full flex flex-col gap-3">
          <div className="flex flex-col gap-1 max-w-[260px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Effect Type
            </span>
            <StudioSelect
              value={block.type}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdatePatch((p) => ({ ...p, [fx]: { ...p[fx], type: v } }), [addrs.type[0], addrs.type[1], [v]]);
              }}
              className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
            >
              {types.map((t, i) => (
                <option key={i} value={i}>
                  {t}
                </option>
              ))}
            </StudioSelect>
          </div>
          <div className="w-fit max-w-full flex flex-wrap items-center justify-start gap-5 bg-[#171c26] border border-[#252d3c] rounded-xl p-4">
            <RotaryKnob
              label={labels[0]}
              value={block.param1}
              color={color}
              size={54}
              onChange={(v) =>
                onUpdatePatch(
                  (p) => ({ ...p, [fx]: { ...p[fx], param1: v } }),
                  addrs.p1 ? [addrs.p1[0], addrs.p1[1], [v]] : undefined
                )
              }
            />
            <RotaryKnob
              label={labels[1]}
              value={block.param2}
              color={color}
              size={54}
              onChange={(v) =>
                onUpdatePatch(
                  (p) => ({ ...p, [fx]: { ...p[fx], param2: v } }),
                  addrs.p2 ? [addrs.p2[0], addrs.p2[1], [v]] : undefined
                )
              }
            />
            <RotaryKnob
              label="Level"
              value={block.level}
              max={maxLevel}
              color={color}
              size={54}
              onChange={(v) =>
                onUpdatePatch((p) => ({ ...p, [fx]: { ...p[fx], level: v } }), [addrs.level[0], addrs.level[1], [v]])
              }
            />
          </div>
        </div>

        <div className="w-fit max-w-full flex flex-col justify-between bg-[#171c26] border border-[#252d3c] rounded-xl p-4">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
            Parallel Send Levels (→ {fx.toUpperCase()})
          </div>
          <div className="flex items-center justify-start gap-4">
            <RotaryKnob
              label="MOD Send"
              value={block.sendMod ?? 0}
              color="#06b6d4"
              size={54}
              onChange={(v) =>
                onUpdatePatch(
                  (p) => ({ ...p, [fx]: { ...p[fx], sendMod: v } }),
                  [addrs.sendMod[0], addrs.sendMod[1], [v]]
                )
              }
            />
            <RotaryKnob
              label="MFX Send"
              value={block.sendMfx ?? 0}
              color="#f59e0b"
              size={54}
              onChange={(v) =>
                onUpdatePatch(
                  (p) => ({ ...p, [fx]: { ...p[fx], sendMfx: v } }),
                  [addrs.sendMfx[0], addrs.sendMfx[1], [v]]
                )
              }
            />
            <RotaryKnob
              label="Bypass Send"
              value={block.sendBypass ?? 0}
              color="#94a3b8"
              size={54}
              onChange={(v) =>
                onUpdatePatch(
                  (p) => ({ ...p, [fx]: { ...p[fx], sendBypass: v } }),
                  [addrs.sendBypass[0], addrs.sendBypass[1], [v]]
                )
              }
            />
          </div>
        </div>
      </div>
    );
  };

  const headerEnabled = getHeaderEnabled();

  return (
    <section className="flex-1 min-h-0 flex flex-col bg-[#141821] border border-[#283040] rounded-xl overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 h-10 border-b border-[#283040] bg-[#11151d] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <meta.Icon className="w-4 h-4 shrink-0" style={{ color: meta.color }} />
          <span className="text-xs font-bold uppercase tracking-widest text-white truncate">
            {meta.title}
          </span>
          {blockPresets && isPresettableBlock(selectedTab) && (
            <BlockPresetBar
              presets={blockPresets.getPresetsForBlock(selectedTab)}
              activePresetId={blockPresets.getActivePresetId(selectedTab)}
              canPaste={blockPresets.canPasteBlock(selectedTab)}
              onCopy={() => blockPresets.onCopyBlock(selectedTab)}
              onPaste={() => blockPresets.onPasteBlock(selectedTab)}
              onApplyPreset={(preset) => blockPresets.onApplyPreset(selectedTab, preset)}
              onSavePreset={(name) => blockPresets.onSavePreset(selectedTab, name)}
              onDeletePreset={blockPresets.onDeletePreset}
            />
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(selectedTab === 'pcm1' || selectedTab === 'pcm2') && (
            <div className="flex bg-[#0d1016] border border-[#283040] rounded-md p-0.5">
              {([
                { id: 'tone', label: 'Tone' },
                { id: 'pitch', label: 'Pitch' },
                { id: 'tvf', label: 'Filter / TVF' },
                { id: 'tva', label: 'TVA' },
                { id: 'lfo', label: 'LFO 1 & 2' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setPcmSubTab(t.id)}
                  className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer transition ${
                    pcmSubTab === t.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/45'
                      : 'text-slate-500 hover:text-slate-300 border border-transparent'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {selectedTab === 'modeling' && (
            <div className="flex bg-[#0d1016] border border-[#283040] rounded-md p-0.5">
              {([
                { id: 'tone', label: 'Tone & Strings' },
                { id: 'pitch', label: 'Pitch & 12-String' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setModSubTab(t.id)}
                  className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer transition ${
                    modSubTab === t.id
                      ? 'bg-orange-500/25 text-orange-300 border border-orange-500/50'
                      : 'text-slate-500 hover:text-slate-300 border border-transparent'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {headerEnabled !== null && (
            <button
              onClick={toggleHeaderEnabled}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                headerEnabled
                  ? 'text-white bg-white/10'
                  : 'text-slate-500 bg-[#0d1016] border-[#283040]'
              }`}
              style={headerEnabled ? { borderColor: `${meta.color}88`, color: meta.color } : undefined}
            >
              <Power className="w-3 h-3" />
              {headerEnabled ? 'ON' : 'OFF'}
            </button>
          )}

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="p-1.5 rounded-lg bg-[#0d1016] border border-[#283040] text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 transition cursor-pointer"
              title={isExpanded ? 'Dock module editor (Esc)' : 'Expand module editor in modal'}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 min-h-0">
        <div className="max-w-[1440px]">
        {selectedTab === 'amp' && (
          <AmpEditorPanel
            patch={patch}
            onUpdatePatch={onUpdatePatch}
            renderToggle={(label, value, onToggle, color) => (
              <TogglePill label={label} value={value} onToggle={onToggle} color={color} />
            )}
          />
        )}

        {selectedTab === 'mod' && (
          <div className="space-y-3">
            <div className="w-fit max-w-full flex flex-wrap items-center justify-start gap-5 bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex flex-col gap-1 min-w-[200px]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    MOD Type (14)
                  </span>
                  <StudioSelect
                    value={patch.mod.type}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onUpdatePatch((p) => ({ ...p, mod: { ...p.mod, type: v } }), [0x07, 0x16, [v]]);
                    }}
                    className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {GR55_DATA.modTypes.map((t, i) => (
                      <option key={i} value={i}>
                        {t}
                      </option>
                    ))}
                  </StudioSelect>
                </div>
                <RotaryKnob
                  label="Pan"
                  value={patch.mod.level}
                  defaultValue={50}
                  displayValue={patch.mod.level === 50 ? 'C' : patch.mod.level < 50 ? `L${50 - patch.mod.level}` : `R${patch.mod.level - 50}`}
                  color="#06b6d4"
                  size={54}
                  onChange={(v) => onUpdatePatch((p) => ({ ...p, mod: { ...p.mod, level: v } }), [0x07, 0x17, [v]])}
                />
              </div>

              {/* Embedded Noise Suppressor (NS) */}
              <div className="flex items-center gap-3 pl-4 border-l border-[#252d3c]">
                <TogglePill
                  label="NS"
                  value={patch.mod.ns.enabled}
                  color="#10b981"
                  onToggle={() =>
                    onUpdatePatch(
                      (p) => ({ ...p, mod: { ...p.mod, ns: { ...p.mod.ns, enabled: !p.mod.ns.enabled } } }),
                      [0x07, 0x5a, [patch.mod.ns.enabled ? 0 : 1]]
                    )
                  }
                />
                <RotaryKnob
                  label="Thresh"
                  value={patch.mod.ns.threshold}
                  color="#10b981"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch(
                      (p) => ({ ...p, mod: { ...p.mod, ns: { ...p.mod.ns, threshold: v } } }),
                      [0x07, 0x5b, [v]]
                    )
                  }
                />
                <RotaryKnob
                  label="Release"
                  value={patch.mod.ns.release}
                  color="#10b981"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch(
                      (p) => ({ ...p, mod: { ...p.mod, ns: { ...p.mod.ns, release: v } } }),
                      [0x07, 0x5c, [v]]
                    )
                  }
                />
              </div>
            </div>

            <DynamicFxEditor
              kind="mod"
              typeIndex={patch.mod.type}
              rawSyx={patch.rawSyx}
              accent="#06b6d4"
              onSetParam={(lsb, offset, bytes) =>
                onUpdatePatch((p) => p, [lsb, offset, bytes])
              }
            />
          </div>
        )}

        {selectedTab === 'mfx' && (
          <div className="space-y-3">
            <div className="w-fit max-w-full flex flex-wrap items-center gap-4 bg-[#171c26] border border-[#252d3c] rounded-xl p-3">
              <div className="flex flex-col gap-1 min-w-[220px]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  MFX Type (20)
                </span>
                <StudioSelect
                  value={patch.mfx.type}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdatePatch((p) => ({ ...p, mfx: { ...p.mfx, type: v } }), [0x03, 0x05, [v]]);
                  }}
                  className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {GR55_DATA.mfxTypes.map((t, i) => (
                    <option key={i} value={i}>
                      {t}
                    </option>
                  ))}
                </StudioSelect>
              </div>
              <RotaryKnob
                label="Pan"
                value={patch.mfx.level}
                defaultValue={50}
                displayValue={patch.mfx.level === 50 ? 'C' : patch.mfx.level < 50 ? `L${50 - patch.mfx.level}` : `R${patch.mfx.level - 50}`}
                color="#f59e0b"
                size={54}
                onChange={(v) => onUpdatePatch((p) => ({ ...p, mfx: { ...p.mfx, level: v } }), [0x03, 0x06, [v]])}
              />
            </div>

            <DynamicFxEditor
              kind="mfx"
              typeIndex={patch.mfx.type}
              rawSyx={patch.rawSyx}
              accent="#f59e0b"
              onSetParam={(lsb, offset, bytes) =>
                onUpdatePatch((p) => p, [lsb, offset, bytes])
              }
            />
          </div>
        )}

        {selectedTab === 'delay' && (
          <div className="flex flex-wrap items-stretch gap-3">
            <div className="w-fit max-w-full flex flex-col gap-3">
              <div className="flex flex-col gap-1 max-w-[260px]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Delay Type
                </span>
                <StudioSelect
                  value={patch.delay.type}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdatePatch((p) => ({ ...p, delay: { ...p.delay, type: v } }), [0x06, 0x06, [v]]);
                  }}
                  className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {GR55_DATA.delayTypes.map((t, i) => (
                    <option key={i} value={i}>
                      {t}
                    </option>
                  ))}
                </StudioSelect>
              </div>
              <div className="w-fit max-w-full flex flex-wrap items-center justify-start gap-5 bg-[#171c26] border border-[#252d3c] rounded-xl p-4">
                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Time
                    </span>
                    <button
                      onClick={() => {
                        const isBpm = patch.delay.param1 > 3400;
                        const nextVal = isBpm ? 400 : 3406; // 400ms <-> 1/4 note
                        const [b0, b1, b2] = encodeDelayTime3(nextVal);
                        onUpdatePatch(
                          (p) => ({ ...p, delay: { ...p.delay, param1: nextVal } }),
                          [0x06, 0x07, [b0, b1, b2]]
                        );
                      }}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border cursor-pointer ${
                        patch.delay.param1 > 3400
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                          : 'bg-[#0d1016] border-[#283040] text-slate-400 hover:text-slate-200'
                      }`}
                      title="Toggle Delay Time: ms (1–3400) vs BPM Sync note"
                    >
                      {patch.delay.param1 > 3400 ? 'BPM' : 'ms'}
                    </button>
                  </div>
                  {patch.delay.param1 > 3400 ? (
                    <StudioSelect
                      value={Math.max(0, Math.min(9, patch.delay.param1 - 3401))}
                      onValueChange={(v) => {
                        const nextVal = 3401 + Number(v);
                        const [b0, b1, b2] = encodeDelayTime3(nextVal);
                        onUpdatePatch(
                          (p) => ({ ...p, delay: { ...p.delay, param1: nextVal } }),
                          [0x06, 0x07, [b0, b1, b2]]
                        );
                      }}
                      className="bg-[#0d1016] border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-200 min-w-[96px]"
                    >
                      {['1/16', '1/8T', '1/8', '1/4T', '1/8.', '1/4', '1/2T', '1/4.', '1/2', '1/1'].map(
                        (note, idx) => (
                          <option key={note} value={idx}>
                            {note}
                          </option>
                        )
                      )}
                    </StudioSelect>
                  ) : (
                    <RotaryKnob
                      label=""
                      value={patch.delay.param1}
                      min={1}
                      max={3400}
                      defaultValue={200}
                      displayValue={`${patch.delay.param1}`}
                      color="#10b981"
                      size={54}
                      onChange={(v) => {
                        const [b0, b1, b2] = encodeDelayTime3(v);
                        onUpdatePatch(
                          (p) => ({ ...p, delay: { ...p.delay, param1: v } }),
                          [0x06, 0x07, [b0, b1, b2]]
                        );
                      }}
                    />
                  )}
                </div>
                <RotaryKnob
                  label="Feedback"
                  value={patch.delay.param2}
                  color="#10b981"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, delay: { ...p.delay, param2: v } }), [0x06, 0x0a, [v]])
                  }
                />
                <RotaryKnob
                  label="Level"
                  value={patch.delay.level}
                  max={120}
                  color="#10b981"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, delay: { ...p.delay, level: v } }), [0x06, 0x0b, [v]])
                  }
                />
              </div>
            </div>
            <div className="w-fit max-w-full flex flex-col justify-between bg-[#171c26] border border-[#252d3c] rounded-xl p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                Parallel Send Levels (→ DELAY)
              </div>
              <div className="flex items-center justify-start gap-4">
                <RotaryKnob
                  label="AMP/MOD"
                  value={patch.delay.sendMod ?? 0}
                  color="#06b6d4"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, delay: { ...p.delay, sendMod: v } }), [0x07, 0x12, [v]])
                  }
                />
                <RotaryKnob
                  label="MFX"
                  value={patch.delay.sendMfx ?? 0}
                  color="#f59e0b"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, delay: { ...p.delay, sendMfx: v } }), [0x03, 0x01, [v]])
                  }
                />
                <RotaryKnob
                  label="BYPASS"
                  value={patch.delay.sendBypass ?? 0}
                  color="#94a3b8"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, delay: { ...p.delay, sendBypass: v } }), [0x02, 0x3f, [v]])
                  }
                />
              </div>
            </div>
          </div>
        )}

        {selectedTab === 'reverb' && (
          <div className="flex flex-wrap items-stretch gap-3">
            <div className="w-fit max-w-full flex flex-col gap-3">
              <div className="flex flex-col gap-1 max-w-[260px]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Reverb Type
                </span>
                <StudioSelect
                  value={patch.reverb.type}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdatePatch((p) => ({ ...p, reverb: { ...p.reverb, type: v } }), [0x06, 0x0d, [v]]);
                  }}
                  className="bg-[#0d1016] border border-[#2d374a] rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {GR55_DATA.reverbTypes.map((t, i) => (
                    <option key={i} value={i}>
                      {t}
                    </option>
                  ))}
                </StudioSelect>
              </div>
              <div className="w-fit max-w-full flex flex-wrap items-center justify-start gap-5 bg-[#171c26] border border-[#252d3c] rounded-xl p-4">
                <RotaryKnob
                  label="Time"
                  value={patch.reverb.param1}
                  min={0}
                  max={99}
                  defaultValue={24}
                  displayValue={`${((patch.reverb.param1 + 1) / 10).toFixed(1)}s`}
                  color="#8b5cf6"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, reverb: { ...p.reverb, param1: v } }), [0x06, 0x0e, [v]])
                  }
                />
                <RotaryKnob
                  label="High Cut"
                  value={patch.reverb.param2}
                  min={0}
                  max={9}
                  defaultValue={5}
                  displayValue={EQ_HIGH_CUT_LABELS[patch.reverb.param2] ?? 'FLAT'}
                  color="#8b5cf6"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, reverb: { ...p.reverb, param2: v } }), [0x06, 0x0f, [v]])
                  }
                />
                <RotaryKnob
                  label="Level"
                  value={patch.reverb.level}
                  max={100}
                  color="#8b5cf6"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, reverb: { ...p.reverb, level: v } }), [0x06, 0x10, [v]])
                  }
                />
              </div>
            </div>
            <div className="w-fit max-w-full flex flex-col justify-between bg-[#171c26] border border-[#252d3c] rounded-xl p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                Parallel Send Levels (→ REVERB)
              </div>
              <div className="flex items-center justify-start gap-4">
                <RotaryKnob
                  label="AMP/MOD"
                  value={patch.reverb.sendMod ?? 0}
                  color="#06b6d4"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, reverb: { ...p.reverb, sendMod: v } }), [0x07, 0x13, [v]])
                  }
                />
                <RotaryKnob
                  label="MFX"
                  value={patch.reverb.sendMfx ?? 0}
                  color="#f59e0b"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, reverb: { ...p.reverb, sendMfx: v } }), [0x03, 0x02, [v]])
                  }
                />
                <RotaryKnob
                  label="BYPASS"
                  value={patch.reverb.sendBypass ?? 0}
                  color="#94a3b8"
                  size={54}
                  onChange={(v) =>
                    onUpdatePatch((p) => ({ ...p, reverb: { ...p.reverb, sendBypass: v } }), [0x02, 0x40, [v]])
                  }
                />
              </div>
            </div>
          </div>
        )}

        {selectedTab === 'chorus' &&
          renderAmbienceFxPanel('chorus', GR55_DATA.chorusTypes, '#3b82f6', ['Rate', 'Depth', 'Pre-Delay'], 100, {
            type: [0x06, 0x01],
            p1: [0x06, 0x02],
            p2: [0x06, 0x03],
            level: [0x06, 0x04],
            sendMod: [0x07, 0x11],
            sendMfx: [0x03, 0x00],
            sendBypass: [0x02, 0x3e],
          })}

        {selectedTab === 'pcm1' && renderPcmPanel('pcm1')}
        {selectedTab === 'pcm2' && renderPcmPanel('pcm2')}
        {selectedTab === 'modeling' && renderModelingPanel()}

        {selectedTab === 'normalPu' && (
          <div className="w-fit max-w-full flex flex-wrap items-center gap-6 bg-[#171c26] border border-[#252d3c] rounded-xl p-5">
            <RotaryKnob
              label="Normal PU Level"
              value={patch.normalPuLevel}
              color="#eab308"
              size={54}
              onChange={(v) => onUpdatePatch((p) => ({ ...p, normalPuLevel: v }), [0x02, 0x33, [v]])}
            />
            <p className="text-[11px] text-slate-500">
              Requires GK pickup switch in <strong className="text-slate-300">MIX</strong> position.
            </p>
          </div>
        )}

        {selectedTab === 'eq' && (
          <EqualizerPanel
            accent="#eab308"
            gainMin={-20}
            gainMax={20}
            lowEdge={{
              label: 'Lo Cut',
              value: patch.eq.lowCut,
              max: 10,
              defaultValue: 0,
              labels: EQ_LOW_CUT_LABELS,
              onChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, lowCut: v } }), [0x06, 0x12, [v]]),
            }}
            highEdge={{
              label: 'Hi Cut',
              value: patch.eq.highCut,
              max: 9,
              defaultValue: 9,
              labels: EQ_HIGH_CUT_LABELS,
              onChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, highCut: v } }), [0x06, 0x1a, [v]]),
            }}
            lowGain={patch.eq.lowGain}
            onLowGainChange={(v) =>
              onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, lowGain: v } }), [0x06, 0x13, [v + 20]])
            }
            highGain={patch.eq.highGain}
            onHighGainChange={(v) =>
              onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, highGain: v } }), [0x06, 0x1b, [v + 20]])
            }
            mid1={{
              gainLabel: 'Lo-Mid',
              gain: patch.eq.lowMidGain,
              onGainChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, lowMidGain: v } }), [0x06, 0x16, [v + 20]]),
              freqLabel: 'Lo-Mid Freq',
              freqIndex: patch.eq.lowMidFreq,
              freqLabels: EQ_MID_FREQ_LABELS,
              defaultFreqIndex: 14,
              onFreqChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, lowMidFreq: v } }), [0x06, 0x14, [v]]),
              qLabel: 'Lo-Mid Q',
              qIndex: patch.eq.lowMidQ,
              qLabels: EQ_MID_Q_LABELS,
              defaultQIndex: 1,
              onQChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, lowMidQ: v } }), [0x06, 0x15, [v]]),
            }}
            mid2={{
              gainLabel: 'Hi-Mid',
              gain: patch.eq.highMidGain,
              onGainChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, highMidGain: v } }), [0x06, 0x19, [v + 20]]),
              freqLabel: 'Hi-Mid Freq',
              freqIndex: patch.eq.highMidFreq,
              freqLabels: EQ_MID_FREQ_LABELS,
              defaultFreqIndex: 23,
              onFreqChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, highMidFreq: v } }), [0x06, 0x17, [v]]),
              qLabel: 'Hi-Mid Q',
              qIndex: patch.eq.highMidQ,
              qLabels: EQ_MID_Q_LABELS,
              defaultQIndex: 1,
              onQChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, highMidQ: v } }), [0x06, 0x18, [v]]),
            }}
            level={{
              value: patch.eq.level,
              min: -20,
              max: 20,
              defaultValue: 0,
              displayValue: `${patch.eq.level > 0 ? '+' : ''}${patch.eq.level}dB`,
              onChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, level: v } }), [0x06, 0x1c, [v + 20]]),
            }}
            character={{
              value: patch.eq.character,
              onChange: (v) =>
                onUpdatePatch((prev) => ({ ...prev, eq: { ...prev.eq, character: v } }), [0x06, 0x1d, [v]]),
            }}
            curveConfig={{
              maxDb: 20,
              lowCutHz: EQ_LOW_CUT_HZ[patch.eq.lowCut] ?? null,
              highCutHz: EQ_HIGH_CUT_HZ[patch.eq.highCut] ?? null,
              lowShelfHz: 120,
              lowGainDb: patch.eq.lowGain,
              mid1: {
                freqHz: EQ_MID_FREQ_HZ[patch.eq.lowMidFreq] ?? 500,
                gainDb: patch.eq.lowMidGain,
                q: EQ_MID_Q_VALUES[patch.eq.lowMidQ] ?? 1,
              },
              mid2: {
                freqHz: EQ_MID_FREQ_HZ[patch.eq.highMidFreq] ?? 4000,
                gainDb: patch.eq.highMidGain,
                q: EQ_MID_Q_VALUES[patch.eq.highMidQ] ?? 1,
              },
              highShelfHz: 6300,
              highGainDb: patch.eq.highGain,
              levelDb: patch.eq.level,
            }}
          />
        )}

        </div>
      </div>

      {/* PCM 910-Tone Picker Modal (opened by clicking Active Tone) */}
      {pcmPickerChannel && (
        <PcmTonePickerModal
          channel={pcmPickerChannel}
          activeToneIndex={patch[pcmPickerChannel].toneIndex}
          onSelectTone={(toneId) => {
            const lsb = pcmPickerChannel === 'pcm1' ? 0x20 : 0x21;
            updatePcm(pcmPickerChannel, { toneIndex: toneId }, [
              lsb,
              0x01,
              [Math.floor(toneId / 128), toneId % 128],
            ]);
          }}
          onClose={() => setPcmPickerChannel(null)}
        />
      )}
    </section>
  );
};
