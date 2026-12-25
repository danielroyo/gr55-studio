import { GR55_DATA, patchFromRawSyx, readSyxByte } from './patchModel';

export interface PatchDiffEntry {
  block: string;
  label: string;
  before: string;
  after: string;
}

export interface PatchDiffSummary {
  totalChangedBytes: number;
  changedBlocks: string[];
  entries: PatchDiffEntry[];
}

interface ByteRangeSpec {
  block: string;
  lsb: number;
  offset: number;
  length: number;
}

const DIFF_RANGES: readonly ByteRangeSpec[] = [
  { block: 'Pedal / GK', lsb: 0x00, offset: 0x11, length: 0x6f },
  { block: 'Assigns 1–8', lsb: 0x01, offset: 0x0c, length: 114 },
  { block: 'Master / Routing', lsb: 0x02, offset: 0x24, length: 0x24 },
  { block: 'MFX', lsb: 0x03, offset: 0x04, length: 124 },
  { block: 'MFX', lsb: 0x04, offset: 0x00, length: 114 },
  { block: 'MFX', lsb: 0x05, offset: 0x00, length: 18 },
  { block: 'Chorus', lsb: 0x06, offset: 0x00, length: 5 },
  { block: 'Delay', lsb: 0x06, offset: 0x05, length: 7 },
  { block: 'Reverb', lsb: 0x06, offset: 0x0c, length: 5 },
  { block: 'EQ', lsb: 0x06, offset: 0x11, length: 13 },
  { block: 'AMP', lsb: 0x07, offset: 0x00, length: 0x11 },
  { block: 'MOD / NS', lsb: 0x07, offset: 0x15, length: 0x48 },
  { block: 'Modeling', lsb: 0x10, offset: 0x00, length: 128 },
  { block: 'Modeling', lsb: 0x11, offset: 0x00, length: 86 },
  { block: 'PCM 1', lsb: 0x20, offset: 0x00, length: 35 },
  { block: 'PCM 1', lsb: 0x30, offset: 0x00, length: 52 },
  { block: 'PCM 2', lsb: 0x21, offset: 0x00, length: 35 },
  { block: 'PCM 2', lsb: 0x31, offset: 0x00, length: 52 },
];

const onOff = (v: boolean) => (v ? 'ON' : 'OFF');

export function diffPatchBuffers(
  savedSyx: Uint8Array | null,
  currentSyx: Uint8Array | undefined
): PatchDiffSummary {
  if (!savedSyx || !currentSyx || savedSyx.length < 1333 || currentSyx.length < 1333) {
    return { totalChangedBytes: 0, changedBlocks: [], entries: [] };
  }

  let totalChangedBytes = 0;
  const blockByteCounts = new Map<string, number>();

  // Patch name bytes (00:01..10)
  for (let off = 0x01; off <= 0x10; off++) {
    if (readSyxByte(savedSyx, 0x00, off) !== readSyxByte(currentSyx, 0x00, off)) {
      totalChangedBytes++;
      blockByteCounts.set('Name', (blockByteCounts.get('Name') ?? 0) + 1);
    }
  }

  for (const r of DIFF_RANGES) {
    for (let i = 0; i < r.length; i++) {
      const b0 = readSyxByte(savedSyx, r.lsb, r.offset + i);
      const b1 = readSyxByte(currentSyx, r.lsb, r.offset + i);
      if (b0 !== b1) {
        totalChangedBytes++;
        blockByteCounts.set(r.block, (blockByteCounts.get(r.block) ?? 0) + 1);
      }
    }
  }

  if (totalChangedBytes === 0) {
    return { totalChangedBytes: 0, changedBlocks: [], entries: [] };
  }

  const a = patchFromRawSyx(savedSyx, 'diff-a', 'A');
  const b = patchFromRawSyx(currentSyx, 'diff-b', 'B');
  const entries: PatchDiffEntry[] = [];
  const push = (block: string, label: string, before: string, after: string) => {
    if (before !== after) entries.push({ block, label, before, after });
  };

  push('Name', 'Patch Name', a.name, b.name);
  push('Master / Routing', 'Patch Level', `${a.patchLevel}`, `${b.patchLevel}`);
  push('Master / Routing', 'Patch Tempo', `${a.patchTempo} BPM`, `${b.patchTempo} BPM`);
  push('Master / Routing', 'Structure', `Structure ${a.structure}`, `Structure ${b.structure}`);
  push('Master / Routing', 'Normal PU', `${onOff(a.normalPuEnabled)} (${a.normalPuLevel})`, `${onOff(b.normalPuEnabled)} (${b.normalPuLevel})`);

  push('PCM 1', 'Switch', onOff(a.pcm1.enabled), onOff(b.pcm1.enabled));
  push('PCM 1', 'Tone', GR55_DATA.pcmTones[a.pcm1.toneIndex]?.name ?? `#${a.pcm1.toneIndex}`, GR55_DATA.pcmTones[b.pcm1.toneIndex]?.name ?? `#${b.pcm1.toneIndex}`);
  push('PCM 1', 'Level', `${a.pcm1.level}`, `${b.pcm1.level}`);
  push('PCM 1', 'Route', a.pcm1.route, b.pcm1.route);

  push('PCM 2', 'Switch', onOff(a.pcm2.enabled), onOff(b.pcm2.enabled));
  push('PCM 2', 'Tone', GR55_DATA.pcmTones[a.pcm2.toneIndex]?.name ?? `#${a.pcm2.toneIndex}`, GR55_DATA.pcmTones[b.pcm2.toneIndex]?.name ?? `#${b.pcm2.toneIndex}`);
  push('PCM 2', 'Level', `${a.pcm2.level}`, `${b.pcm2.level}`);
  push('PCM 2', 'Route', a.pcm2.route, b.pcm2.route);

  push('Modeling', 'Switch', onOff(a.modeling.enabled), onOff(b.modeling.enabled));
  push('Modeling', 'Level', `${a.modeling.level}`, `${b.modeling.level}`);
  push('Modeling', 'Route', a.modeling.route, b.modeling.route);

  push('AMP', 'Switch', onOff(a.amp.enabled), onOff(b.amp.enabled));
  push('AMP', 'Model', GR55_DATA.ampModels[a.amp.type] ?? `#${a.amp.type}`, GR55_DATA.ampModels[b.amp.type] ?? `#${b.amp.type}`);
  push('AMP', 'Gain / Level', `${a.amp.gain} / ${a.amp.level}`, `${b.amp.gain} / ${b.amp.level}`);
  push('AMP', 'Solo', onOff(a.amp.solo), onOff(b.amp.solo));

  push('MOD / NS', 'MOD Switch', onOff(a.mod.enabled), onOff(b.mod.enabled));
  push('MOD / NS', 'MOD Type', GR55_DATA.modTypes[a.mod.type] ?? `#${a.mod.type}`, GR55_DATA.modTypes[b.mod.type] ?? `#${b.mod.type}`);
  push('MOD / NS', 'NS Switch', onOff(a.mod.ns.enabled), onOff(b.mod.ns.enabled));

  push('MFX', 'Switch', onOff(a.mfx.enabled), onOff(b.mfx.enabled));
  push('MFX', 'Type', GR55_DATA.mfxTypes[a.mfx.type] ?? `#${a.mfx.type}`, GR55_DATA.mfxTypes[b.mfx.type] ?? `#${b.mfx.type}`);

  push('Delay', 'Switch / Level', `${onOff(a.delay.enabled)} (${a.delay.level})`, `${onOff(b.delay.enabled)} (${b.delay.level})`);
  push('Delay', 'Type', GR55_DATA.delayTypes[a.delay.type] ?? `#${a.delay.type}`, GR55_DATA.delayTypes[b.delay.type] ?? `#${b.delay.type}`);

  push('Reverb', 'Switch / Level', `${onOff(a.reverb.enabled)} (${a.reverb.level})`, `${onOff(b.reverb.enabled)} (${b.reverb.level})`);
  push('Reverb', 'Type', GR55_DATA.reverbTypes[a.reverb.type] ?? `#${a.reverb.type}`, GR55_DATA.reverbTypes[b.reverb.type] ?? `#${b.reverb.type}`);

  push('Chorus', 'Switch / Level', `${onOff(a.chorus.enabled)} (${a.chorus.level})`, `${onOff(b.chorus.enabled)} (${b.chorus.level})`);
  push('Chorus', 'Type', GR55_DATA.chorusTypes[a.chorus.type] ?? `#${a.chorus.type}`, GR55_DATA.chorusTypes[b.chorus.type] ?? `#${b.chorus.type}`);

  push('EQ', 'Switch / Level', `${onOff(a.eq.enabled)} (${a.eq.level})`, `${onOff(b.eq.enabled)} (${b.eq.level})`);

  // Ensure every modified block without detailed entries still shows a summary row
  const describedBlocks = new Set(entries.map((e) => e.block));
  for (const [block, count] of blockByteCounts.entries()) {
    if (!describedBlocks.has(block)) {
      entries.push({
        block,
        label: 'Parameters',
        before: 'Saved',
        after: `Modified (${count}B)`,
      });
    }
  }

  return {
    totalChangedBytes,
    changedBlocks: Array.from(blockByteCounts.keys()),
    entries,
  };
}
