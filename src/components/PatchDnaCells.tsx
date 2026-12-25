import React from 'react';
import { PatchDnaSummary } from '../core/patchMetadata';

const FX_PILL_STYLES: Readonly<Record<string, string>> = {
  DLY: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
  REV: 'bg-purple-500/15 border-purple-500/35 text-purple-300',
  CHO: 'bg-blue-500/15 border-blue-500/35 text-blue-300',
  EQ: 'bg-yellow-500/15 border-yellow-500/35 text-yellow-300',
};

const FX_SHORT_META: Readonly<Record<string, { short: string; title: string }>> = {
  DLY: { short: 'DL', title: 'Delay' },
  REV: { short: 'RV', title: 'Reverb' },
  CHO: { short: 'CH', title: 'Chorus' },
  EQ: { short: 'EQ', title: 'Master EQ' },
};

interface PatchDnaCellsProps {
  dna: PatchDnaSummary;
}

export const PatchDnaCells: React.FC<PatchDnaCellsProps> = ({ dna }) => {
  const hasAnySource =
    dna.hasPcm1 || dna.hasPcm2 || dna.hasModeling || dna.hasNormalPu || dna.hasAltTuning;
  const hasAnyMainBlock = dna.hasAmp || dna.hasMod || dna.hasMfx;

  return (
    <>
      <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
        {hasAnySource ? (
          <div className="flex flex-nowrap items-center justify-center gap-1 min-w-0">
            {dna.hasPcm1 && (
              <span
                title={`PCM 1: ${dna.pcm1Name}`}
                className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 min-w-0 shrink truncate"
              >
                {dna.pcm1Short}
              </span>
            )}
            {dna.hasPcm2 && (
              <span
                title={`PCM 2: ${dna.pcm2Name}`}
                className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-purple-500/15 border border-purple-500/30 text-purple-300 min-w-0 shrink truncate"
              >
                {dna.pcm2Short}
              </span>
            )}
            {dna.hasModeling && (
              <span
                title={`Modeling: ${dna.modelingLabel}`}
                className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-orange-500/15 border border-orange-500/30 text-orange-300 min-w-0 shrink truncate"
              >
                {dna.modelingShort}
              </span>
            )}
            {dna.hasNormalPu && (
              <span
                title="Normal Pickup ON"
                className="px-1 py-0.5 rounded text-[8px] font-bold bg-yellow-500/15 border border-yellow-500/30 text-yellow-300 shrink-0"
              >
                PU
              </span>
            )}
            {dna.hasAltTuning && (
              <span
                title={`Alt Tuning: ${dna.altTuningName}`}
                className="px-1.5 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 text-[9px] font-bold shrink-0"
              >
                {dna.altTuningName}
              </span>
            )}
          </div>
        ) : (
          <span className="text-[10px] text-slate-600">—</span>
        )}
      </td>

      <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
        {hasAnyMainBlock ? (
          <div className="flex flex-nowrap items-center justify-center gap-1 min-w-0">
            {dna.hasAmp && (
              <span
                title={`AMP: ${dna.ampName}`}
                className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-orange-500/15 border border-orange-500/35 text-orange-200 min-w-0 shrink truncate"
              >
                {dna.ampName}
              </span>
            )}
            {dna.hasMod && (
              <span
                title={`MOD: ${dna.modName}`}
                className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 min-w-0 shrink truncate"
              >
                {dna.modName}
              </span>
            )}
            {dna.hasMfx && (
              <span
                title={`MFX: ${dna.mfxName}`}
                className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-amber-500/15 border border-amber-500/35 text-amber-300 min-w-0 shrink truncate"
              >
                {dna.mfxName}
              </span>
            )}
          </div>
        ) : (
          <span className="text-[10px] text-slate-600">—</span>
        )}
      </td>

      <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
        {dna.fxTags.length > 0 ? (
          <div className="flex flex-nowrap items-center justify-center gap-0.5">
            {dna.fxTags.map((tag) => {
              const fxMeta = FX_SHORT_META[tag];
              return (
                <span
                  key={tag}
                  title={fxMeta?.title ?? tag}
                  className={`px-1 py-0.5 rounded border text-[8px] font-bold uppercase shrink-0 ${
                    FX_PILL_STYLES[tag] ?? 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {fxMeta?.short ?? tag}
                </span>
              );
            })}
          </div>
        ) : (
          <span className="text-[10px] text-slate-600">—</span>
        )}
      </td>
    </>
  );
};
