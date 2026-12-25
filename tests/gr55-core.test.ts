import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, it } from 'node:test';

import { resolveAssignTargetSpec } from '../src/core/assignTargetSpecs';
import {
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
} from '../src/storage/patchStorage';
import {
  applyBlockSnapshot,
  describeBlockPreset,
  extractBlockSnapshot,
  findMatchingPresetId,
} from '../src/core/blockPresets';
import {
  decodeCommunityPack,
  materializeCommunityPatch,
} from '../src/core/communityLibrary';
import { computeEqResponseDb, sampleEqCurve } from '../src/core/eqResponse';
import { exportPatchesToG5l, exportPatchToSyx, parsePatchFile } from '../src/core/g5lParser';
import {
  findImportNameConflicts,
  mergeImportedBatch,
  savePatchToManagerList,
  suggestUniquePatchName,
} from '../src/core/managerLibrary';
import { diffPatchBuffers } from '../src/core/patchDiff';
import { extractPatchDna, extractPatchDnaFromG5lSlice } from '../src/core/patchMetadata';
import {
  arePatchBytesEqual,
  assignByteAddr,
  createDefaultPatch,
  GR55_DATA,
  patchFromRawSyx,
  readSyxByte,
  syxByteIndex,
  writeSyxByte,
} from '../src/core/patchModel';
import {
  buildTempDt1Message,
  buildUserPatchFullRequest,
  calculateRolandChecksum,
  decode7BitPair,
  decodeDelayTime3,
  decodeNibble3,
  decodeNibblePair,
  encode7BitPair,
  encodeDelayTime3,
  encodeNibble3,
  encodeNibblePair,
  fixPatchChecksums,
  GR55_HEADER,
  midi127ToUi100,
  midi127ToUiPan,
  parseCurrentPatchReply,
  parseIncomingDt1,
  parseIncomingNameReply,
  retargetSyxToUserSlot,
  ui100ToMidi127,
  uiPanToMidi127,
} from '../src/core/sysex';
import { GR55WebMidi } from '../src/core/webMidi';
import {
  compilePatchFilter,
  matchesPatchFilters,
  parseSearchQuery,
} from '../src/core/patchFilters';
import {
  applySystemFrame,
  createDefaultSystemState,
  getSystemOverrideInfo,
  parseGkSet,
  parseMidiState,
  parseSetupState,
  parseSystemSyx,
  serializeSystemToSyx,
} from '../src/core/systemModel';

const DEFAULT_SYX = new Uint8Array(fs.readFileSync(path.resolve('public/default.syx')));
const DEFAULT_G5L = new Uint8Array(fs.readFileSync(path.resolve('public/default.g5l')));

describe('SysEx utilities & encoders', () => {
  it('computes Roland 7-bit checksum accurately', () => {
    assert.equal(calculateRolandChecksum([0x18, 0x00, 0x00, 0x00, 0x00, 0x00, 0x31, 0x34]), 0x03);
    assert.equal(calculateRolandChecksum([0x40, 0x40]), 0x00);
  });

  it('round-trips nibble, 3-nibble, delay time, 7-bit, and PCM scale encoders', () => {
    for (const v of [0, 1, 100, 145, 200, 255]) {
      const [a, b] = encodeNibblePair(v);
      assert.equal(decodeNibblePair(a, b), v);
    }
    for (const v of [0, 1, 534, 2048, 4095]) {
      const [a, b, c] = encodeNibble3(v);
      assert.equal(decodeNibble3(a, b, c), v);
    }
    for (const v of [1, 120, 480, 3400, 3405, 3410]) {
      const [a, b, c] = encodeDelayTime3(v);
      assert.equal(decodeDelayTime3(a, b, c), v);
    }
    for (const v of [0, 64, 100, 127, 200]) {
      const [a, b] = encode7BitPair(v);
      assert.equal(decode7BitPair(a, b), v);
    }
    assert.equal(midi127ToUi100(ui100ToMidi127(100)), 100);
    assert.equal(midi127ToUi100(ui100ToMidi127(0)), 0);
    assert.equal(midi127ToUiPan(uiPanToMidi127(50)), 50);
  });

  it('retargets User slots 0, 128, and 296 and fixes checksums', () => {
    for (const slot of [0, 128, 296]) {
      const targeted = retargetSyxToUserSlot(DEFAULT_SYX, slot);
      assert.equal(targeted[7], 0x20 + Math.floor(slot / 128));
      assert.equal(targeted[8], slot % 128);
      // Verify every frame checksum inside targeted buffer
      let i = 0;
      while (i < targeted.length) {
        if (targeted[i] === 0xf0) {
          let end = i + 1;
          while (end < targeted.length && targeted[end] !== 0xf7) end++;
          const payload = targeted.subarray(i + 7, end - 1);
          assert.equal(targeted[end - 1], calculateRolandChecksum(payload));
          i = end + 1;
        } else {
          i++;
        }
      }
    }
  });

  it('parses Current Patch slot and Patch Name replies and rejects bad checksums', () => {
    const slotPayload = [0x01, 0x00, 0x00, 0x00, 0x00, 0x05];
    const slotMsg = new Uint8Array([
      ...GR55_HEADER, 0x12, ...slotPayload, calculateRolandChecksum(slotPayload), 0xf7,
    ]);
    const slotDt1 = parseIncomingDt1(slotMsg);
    assert.ok(slotDt1);
    assert.deepEqual(parseCurrentPatchReply(slotDt1), { kind: 'user', index: 5 });

    // Corrupt checksum byte -> must return null
    const badSlotMsg = new Uint8Array(slotMsg);
    badSlotMsg[badSlotMsg.length - 2] = (badSlotMsg[badSlotMsg.length - 2] + 1) & 0x7f;
    assert.equal(parseIncomingDt1(badSlotMsg), null);

    const nameBytes = Array.from('Test Patch      ').map((c) => c.charCodeAt(0));
    const namePayload = [0x20, 0x02, 0x00, 0x01, ...nameBytes];
    const nameMsg = new Uint8Array([
      ...GR55_HEADER, 0x12, ...namePayload, calculateRolandChecksum(namePayload), 0xf7,
    ]);
    const nameDt1 = parseIncomingDt1(nameMsg);
    assert.ok(nameDt1);
    assert.deepEqual(parseIncomingNameReply(nameDt1), { userIndex: 2, name: 'Test Patch' });
  });
});

describe('7-bit page carry & GR-55 9-frame USB reply simulation', () => {
  it('handles 7-bit carry across 00->01->02, 03->04->05, and 10->11', () => {
    assert.equal(syxByteIndex(0x00, 0x80), syxByteIndex(0x01, 0x00));
    assert.equal(syxByteIndex(0x00, 0x100 + 0x32), syxByteIndex(0x02, 0x32));
    assert.equal(syxByteIndex(0x03, 0x80 + 0x7e), syxByteIndex(0x04, 0x7e));
    assert.equal(syxByteIndex(0x03, 0x100 + 0x10), syxByteIndex(0x05, 0x10));
    assert.equal(syxByteIndex(0x10, 0x80 + 0x20), syxByteIndex(0x11, 0x20));
  });

  it('decodes Normal PU, Structure, Tempo, Alt Tuning, Assign 7, 04:7E, 05:10, and 11:20 from grouped USB frames', () => {
    // Frame 00:00 (334 bytes = 128 [00] + 128 [01] + 78 [02])
    const f00 = new Array<number>(128 + 128 + 78).fill(0);
    const name = 'U01-1 Test PU   ';
    for (let i = 0; i < 16; i++) f00[0x01 + i] = name.charCodeAt(i);
    // Assign 7 (index 6) crosses 01:7F -> 02:00
    const a7Base = 128 + 0x0c + 6 * 19;
    f00[a7Base + 0] = 1; // enabled
    const [t0, t1, t2] = encodeNibble3(23);
    f00[a7Base + 1] = t0;
    f00[a7Base + 2] = t1;
    f00[a7Base + 3] = t2;
    // Block 02 offsets (starts at 256)
    const b02 = 256;
    f00[b02 + 0x2c] = 1; // Structure 2
    const [pl0, pl1] = encodeNibblePair(145);
    f00[b02 + 0x30] = pl0;
    f00[b02 + 0x31] = pl1;
    f00[b02 + 0x32] = 0; // Normal PU ON (inverted!)
    f00[b02 + 0x33] = 77; // Normal PU Level 77
    f00[b02 + 0x34] = 1; // Alt Tuning ON
    f00[b02 + 0x35] = 4; // Drop-D
    const [tp0, tp1] = encodeNibblePair(138);
    f00[b02 + 0x3c] = tp0;
    f00[b02 + 0x3d] = tp1;

    // Frame 03:00 (274 bytes = 128 [03] + 128 [04] + 18 [05])
    const f03 = new Array<number>(128 + 128 + 18).fill(0);
    f03[0x04] = 1; // MFX ON
    f03[0x05] = 3; // MFX Type
    f03[128 + 0x7e] = 0x55; // block 04 byte 0x7E
    f03[256 + 0x10] = 0x3a; // block 05 byte 0x10

    // Frame 10:00 (214 bytes = 128 [10] + 86 [11])
    const f10 = new Array<number>(128 + 86).fill(0);
    f10[0x00] = 1; // Acoustic
    f10[0x02] = 2; // Acoustic type 2
    f10[0x0a] = 0; // Modeling ON
    f10[128 + 0x20] = 0x42; // block 11 byte 0x20

    const groupedFrames: Uint8Array[] = [
      buildTempDt1Message(0x00, 0x00, f00),
      buildTempDt1Message(0x03, 0x00, f03),
      buildTempDt1Message(0x06, 0x00, new Array<number>(30).fill(0)),
      buildTempDt1Message(0x07, 0x00, new Array<number>(125).fill(0)),
      buildTempDt1Message(0x10, 0x00, f10),
      buildTempDt1Message(0x20, 0x00, new Array<number>(35).fill(0)),
      buildTempDt1Message(0x21, 0x00, new Array<number>(35).fill(0)),
      buildTempDt1Message(0x30, 0x00, new Array<number>(52).fill(0)),
      buildTempDt1Message(0x31, 0x00, new Array<number>(52).fill(0)),
    ];

    const buf = new Uint8Array(DEFAULT_SYX);
    for (const frame of groupedFrames) {
      const dt1 = parseIncomingDt1(frame);
      assert.ok(dt1);
      for (let i = 0; i < dt1.data.length; i++) {
        writeSyxByte(buf, dt1.lsb, dt1.offset + i, dt1.data[i]);
      }
    }

    const patch = patchFromRawSyx(fixPatchChecksums(buf), 'u-0', 'U01-1', 0);
    assert.equal(patch.name, 'U01-1 Test PU');
    assert.equal(patch.normalPuEnabled, true);
    assert.equal(patch.normalPuLevel, 77);
    assert.equal(patch.structure, 2);
    assert.equal(patch.patchLevel, 145);
    assert.equal(patch.patchTempo, 138);
    assert.equal(patch.altTuning.enabled, true);
    assert.equal(patch.altTuning.type, 4);
    assert.equal(patch.assigns[6].enabled, true);
    assert.equal(patch.assigns[6].targetIndex, 23);
    assert.equal(readSyxByte(buf, 0x04, 0x7e), 0x55);
    assert.equal(readSyxByte(buf, 0x05, 0x10), 0x3a);
    assert.equal(readSyxByte(buf, 0x11, 0x20), 0x42);
    // Sanity check assignByteAddr for Assign 7 crossing page boundary
    assert.deepEqual(assignByteAddr(6, 1), [0x01, 0x7f]);
    assert.deepEqual(assignByteAddr(6, 2), [0x02, 0x00]);
  });
});

describe('.g5l / .syx round-trip & modeling offsets', () => {
  it('exports category-specific modeling.type offsets (Acoustic & Synth) and Normal PU ON', () => {
    const base = patchFromRawSyx(DEFAULT_SYX, 't1', 'IMP 01');
    base.name = 'Acoustic16Char!!';
    base.normalPuEnabled = true;
    base.normalPuLevel = 82;
    base.modeling.category = 1; // Acoustic
    base.modeling.type = 3;
    base.altTuning.enabled = true;
    base.altTuning.type = 4;
    base.patchTempo = 142;

    const syx = exportPatchToSyx(base, DEFAULT_SYX);
    assert.equal(readSyxByte(syx, 0x10, 0x02), 3);
    const reread = patchFromRawSyx(syx, 't2', 'IMP 01');
    assert.equal(reread.name, 'Acoustic16Char!!');
    assert.equal(reread.normalPuEnabled, true);
    assert.equal(reread.normalPuLevel, 82);
    assert.equal(reread.modeling.category, 1);
    assert.equal(reread.modeling.type, 3);
    assert.equal(reread.altTuning.enabled, true);
    assert.equal(reread.altTuning.type, 4);
    assert.equal(reread.patchTempo, 142);

    // Synth category -> offset 0x04
    base.modeling.category = 3;
    base.modeling.type = 5;
    const syxSynth = exportPatchToSyx(base, DEFAULT_SYX);
    assert.equal(readSyxByte(syxSynth, 0x10, 0x04), 5);
    assert.equal(patchFromRawSyx(syxSynth, 't3', 'IMP 01').modeling.type, 5);

    // .g5l round-trip
    const g5lBytes = exportPatchesToG5l([syx, syxSynth], DEFAULT_G5L);
    const parsedG5l = parsePatchFile(g5lBytes, DEFAULT_SYX, 'roundtrip.g5l');
    assert.equal(parsedG5l.patches.length, 2);
    assert.equal(parsedG5l.patches[0].normalPuEnabled, true);
    assert.equal(parsedG5l.patches[0].modeling.category, 1);
    assert.equal(parsedG5l.patches[0].modeling.type, 3);
    assert.equal(parsedG5l.patches[1].modeling.category, 3);
    assert.equal(parsedG5l.patches[1].modeling.type, 5);
  });

  it('parses real .g5l fixtures from ../Lib/ when available', () => {
    const magPuPath = path.resolve(
      '../Lib/New/VGuitar Forum GR-55 (Guitar mode) Patches Categorized/Normal Guitar (non GK Hex)/COSM Amps for Mag PU.g5l'
    );
    if (fs.existsSync(magPuPath)) {
      const parsed = parsePatchFile(new Uint8Array(fs.readFileSync(magPuPath)), DEFAULT_SYX, 'magpu.g5l');
      assert.ok(parsed.patches.length >= 1);
      assert.equal(parsed.patches[0].normalPuEnabled, true);
      assert.equal(parsed.patches[0].normalPuLevel, 71);
    }

    const backupPath = path.resolve('../Lib/Backup - 22-02-13.g5l');
    if (fs.existsSync(backupPath)) {
      const parsed = parsePatchFile(new Uint8Array(fs.readFileSync(backupPath)), DEFAULT_SYX, 'backup.g5l');
      assert.equal(parsed.patches.length, 297);
      // Export back to .g5l and verify first & last patch round-trip cleanly
      const reExported = exportPatchesToG5l(
        parsed.patches.map((p) => p.rawSyx!),
        DEFAULT_G5L
      );
      const reparsed = parsePatchFile(reExported, DEFAULT_SYX, 'backup-rt.g5l');
      assert.equal(reparsed.patches.length, 297);
      assert.equal(reparsed.patches[0].name, parsed.patches[0].name);
      assert.equal(reparsed.patches[296].name, parsed.patches[296].name);
      assert.equal(arePatchBytesEqual(parsed.patches[0].rawSyx, reparsed.patches[0].rawSyx), true);
    }
  });
});

describe('DNA, Diff, Block Presets & System Model', () => {
  it('extracts separated MOD/MFX/AMP/PU/ALT and grouped post-FX DNA', () => {
    const buf = new Uint8Array(DEFAULT_SYX);
    writeSyxByte(buf, 0x02, 0x32, 0); // Normal PU ON
    writeSyxByte(buf, 0x02, 0x34, 1); // Alt Tuning ON
    writeSyxByte(buf, 0x07, 0x00, 1); // AMP ON
    writeSyxByte(buf, 0x07, 0x15, 1); // MOD ON
    writeSyxByte(buf, 0x03, 0x04, 1); // MFX ON
    writeSyxByte(buf, 0x06, 0x05, 1); // DLY ON
    const patch = patchFromRawSyx(buf, 'd1', 'IMP 01');
    const dna = extractPatchDna(patch);
    assert.ok(dna);
    assert.equal(dna.hasNormalPu, true);
    assert.equal(dna.hasAltTuning, true);
    assert.equal(dna.hasAmp, true);
    assert.equal(dna.hasMod, true);
    assert.equal(dna.hasMfx, true);
    assert.ok(dna.modName.length > 0);
    assert.ok(dna.mfxName.length > 0);
    assert.ok(!dna.fxTags.includes('MOD'));
    assert.ok(!dna.fxTags.includes('MFX'));
    assert.ok(dna.fxTags.includes('DLY'));
    assert.ok(dna.searchText.includes(`mod ${dna.modName.toLowerCase()}`));
    assert.ok(dna.searchText.includes(`mfx ${dna.mfxName.toLowerCase()}`));

    // PCM short name strips leading 3-digit index while preserving full name
    const pcmBuf = new Uint8Array(DEFAULT_SYX);
    writeSyxByte(pcmBuf, 0x20, 0x01, 0);
    writeSyxByte(pcmBuf, 0x20, 0x02, 60); // e.g. "061 Rock Organ 2"
    writeSyxByte(pcmBuf, 0x20, 0x03, 0);
    const pcmDna = extractPatchDna(patchFromRawSyx(pcmBuf, 'd2', 'IMP 01'));
    assert.ok(pcmDna);
    assert.match(pcmDna.pcm1Name, /^\d{3}\s+/);
    assert.doesNotMatch(pcmDna.pcm1Short, /^\d{3}\s+/);
    assert.equal(pcmDna.pcm1Short, pcmDna.pcm1Name.replace(/^\d{3}\s+/, '').trim());

    // Acoustic modeling short name strips "Acoustic - " / "Acoustic-" cleanly
    const acBuf = new Uint8Array(DEFAULT_SYX);
    writeSyxByte(acBuf, 0x10, 0x00, 1); // Acoustic
    writeSyxByte(acBuf, 0x10, 0x02, 0); // "Acoustic - STEEL"
    const acDna = extractPatchDna(patchFromRawSyx(acBuf, 'd3', 'IMP 01'));
    assert.ok(acDna);
    assert.equal(acDna.modelingShort, 'STEEL');

    writeSyxByte(acBuf, 0x10, 0x02, 4); // "Acoustic-RESONATOR"
    const resoDna = extractPatchDna(patchFromRawSyx(acBuf, 'd4', 'IMP 01'));
    assert.ok(resoDna);
    assert.equal(resoDna.modelingShort, 'RESONATOR');

    // FX tag order strictly preserved: DLY -> REV -> CHO -> EQ
    const fxBuf = new Uint8Array(DEFAULT_SYX);
    writeSyxByte(fxBuf, 0x06, 0x00, 1); // CHO
    writeSyxByte(fxBuf, 0x06, 0x05, 1); // DLY
    writeSyxByte(fxBuf, 0x06, 0x0c, 1); // REV
    writeSyxByte(fxBuf, 0x06, 0x11, 1); // EQ
    const fxDna = extractPatchDna(patchFromRawSyx(fxBuf, 'd5', 'IMP 01'));
    assert.ok(fxDna);
    assert.deepEqual(fxDna.fxTags, ['DLY', 'REV', 'CHO', 'EQ']);
  });

  it('detects dirty state and builds human-readable diff summaries', () => {
    assert.equal(arePatchBytesEqual(DEFAULT_SYX, new Uint8Array(DEFAULT_SYX)), true);
    const edited = new Uint8Array(DEFAULT_SYX);
    writeSyxByte(edited, 0x02, 0x32, 0);
    assert.equal(arePatchBytesEqual(DEFAULT_SYX, edited), false);
    const diff = diffPatchBuffers(DEFAULT_SYX, edited);
    assert.ok(diff.totalChangedBytes >= 1);
    assert.ok(diff.entries.some((e) => e.label === 'Normal PU'));
  });

  it('detects diff changes in Assign 7 boundary, Assign 8, GK S2, sends, and patch name', () => {
    const edited = new Uint8Array(DEFAULT_SYX);
    // Patch name (00:01..10)
    const renamed = 'Renamed Patch   ';
    for (let i = 0; i < 16; i++) writeSyxByte(edited, 0x00, 0x01 + i, renamed.charCodeAt(i));
    // Assign 7 (index 6) crosses 01:7F -> 02:00
    const [a7l, a7o] = assignByteAddr(6, 0);
    writeSyxByte(edited, a7l, a7o, 1); // enabled
    const [t0, t1, t2] = encodeNibble3(12);
    const [tl0, to0] = assignByteAddr(6, 1);
    const [tl1, to1] = assignByteAddr(6, 2);
    const [tl2, to2] = assignByteAddr(6, 3);
    writeSyxByte(edited, tl0, to0, t0);
    writeSyxByte(edited, tl1, to1, t1);
    writeSyxByte(edited, tl2, to2, t2);
    // Assign 8 (index 7) in 02:11..23
    const [a8l, a8o] = assignByteAddr(7, 0);
    writeSyxByte(edited, a8l, a8o, 1);
    // GK S2 Tone SW (01:04)
    const prevS2 = readSyxByte(DEFAULT_SYX, 0x01, 0x04, 0);
    writeSyxByte(edited, 0x01, 0x04, prevS2 ? 0 : 1);
    // Parallel sends: MOD -> Delay (07:12), MFX -> Delay (03:01)
    writeSyxByte(edited, 0x07, 0x12, 42);
    writeSyxByte(edited, 0x03, 0x01, 33);

    const diff = diffPatchBuffers(DEFAULT_SYX, edited);
    assert.ok(diff.entries.some((e) => e.block === 'Name' && e.label === 'Patch Name'));
    assert.ok(diff.entries.some((e) => e.block === 'Assigns 1–8' && e.label === 'Assign 7'));
    assert.ok(diff.entries.some((e) => e.block === 'Assigns 1–8' && e.label === 'Assign 8'));
    assert.ok(diff.changedBlocks.includes('Pedal / GK'));
    assert.ok(diff.changedBlocks.includes('MOD / NS'));
    assert.ok(diff.changedBlocks.includes('MFX'));
  });

  it('lists all modified params within the same block and preserves uncovered secondary bytes', () => {
    const edited = new Uint8Array(DEFAULT_SYX);
    // AMP: change Model + Bass + Speaker together
    writeSyxByte(edited, 0x07, 0x01, (readSyxByte(DEFAULT_SYX, 0x07, 0x01) + 1) % 42);
    writeSyxByte(edited, 0x07, 0x07, (readSyxByte(DEFAULT_SYX, 0x07, 0x07) + 10) % 100);
    writeSyxByte(edited, 0x07, 0x0c, (readSyxByte(DEFAULT_SYX, 0x07, 0x0c) + 1) % 9);
    // EQ: change Switch + Low Gain + Hi-Mid Freq together
    writeSyxByte(edited, 0x06, 0x11, readSyxByte(DEFAULT_SYX, 0x06, 0x11) ? 0 : 1);
    writeSyxByte(edited, 0x06, 0x13, (readSyxByte(DEFAULT_SYX, 0x06, 0x13) + 5) % 41);
    writeSyxByte(edited, 0x06, 0x17, (readSyxByte(DEFAULT_SYX, 0x06, 0x17) + 3) % 28);
    // Delay: change Level + Feedback together
    writeSyxByte(edited, 0x06, 0x0b, (readSyxByte(DEFAULT_SYX, 0x06, 0x0b) + 12) % 120);
    writeSyxByte(edited, 0x06, 0x0a, (readSyxByte(DEFAULT_SYX, 0x06, 0x0a) + 8) % 100);
    // Modeling: change Category + Model
    writeSyxByte(edited, 0x10, 0x00, 1);
    writeSyxByte(edited, 0x10, 0x02, 2);
    // PCM 1: change Level (covered) + TVF Attack 30:08 (uncovered secondary byte)
    writeSyxByte(edited, 0x20, 0x04, (readSyxByte(DEFAULT_SYX, 0x20, 0x04) + 10) % 127);
    writeSyxByte(edited, 0x30, 0x08, (readSyxByte(DEFAULT_SYX, 0x30, 0x08) + 7) % 127);

    const diff = diffPatchBuffers(DEFAULT_SYX, edited);
    const has = (block: string, label: string) =>
      diff.entries.some((e) => e.block === block && e.label === label);

    assert.ok(has('AMP', 'Model'));
    assert.ok(has('AMP', 'Bass'));
    assert.ok(has('AMP', 'Speaker'));
    assert.ok(has('EQ', 'Switch'));
    assert.ok(has('EQ', 'Low Gain'));
    assert.ok(has('EQ', 'Hi-Mid Freq'));
    assert.ok(has('Delay', 'Level'));
    assert.ok(has('Delay', 'Feedback'));
    assert.ok(has('Modeling', 'Category'));
    assert.ok(has('Modeling', 'Model'));
    assert.ok(has('PCM 1', 'Level'));
    assert.ok(has('PCM 1', 'Other parameters'));
  });

  it('copies PCM1 block snapshot to PCM2, detects match, and describes Acoustic modeling', () => {
    const src = new Uint8Array(DEFAULT_SYX);
    writeSyxByte(src, 0x20, 0x01, 2);
    writeSyxByte(src, 0x20, 0x02, 10);
    const pcmSlices = extractBlockSnapshot(src, 'pcm1');
    const { nextRawSyx } = applyBlockSnapshot(DEFAULT_SYX, 'pcm2', pcmSlices);
    assert.equal(readSyxByte(nextRawSyx, 0x21, 0x01), 2);
    assert.equal(readSyxByte(nextRawSyx, 0x21, 0x02), 10);
    assert.equal(
      findMatchingPresetId(nextRawSyx, 'pcm2', [
        { id: 'p1', group: 'pcm', name: 'Lead PCM', slices: pcmSlices },
      ]),
      'p1'
    );

    const modBuf = new Uint8Array(DEFAULT_SYX);
    writeSyxByte(modBuf, 0x10, 0x00, 1); // Acoustic
    writeSyxByte(modBuf, 0x10, 0x02, 2);
    const modSlices = extractBlockSnapshot(modBuf, 'modeling');
    const desc = describeBlockPreset({ id: 'm1', group: 'modeling', name: 'Ac', slices: modSlices });
    assert.ok(desc.includes(GR55_DATA.modelingAcousticTypes[2]));
  });

  it('parses System core and GK Set frames', () => {
    let sys = createDefaultSystemState();
    sys = applySystemFrame(sys, 0x00, 0x00, new Uint8Array(39));
    sys = applySystemFrame(sys, 0x00, 0x16, new Uint8Array([2])); // Guitar Out -> NORMAL PU
    const setup = parseSetupState(sys);
    assert.equal(setup.guitarOutSource, 2);
    const overrides = getSystemOverrideInfo(sys);
    assert.equal(overrides.guitarOutOverride, 'NORMAL PU');
    const midi = parseMidiState(sys);
    assert.equal(typeof midi.gtrMidiSwitch, 'boolean');
    sys = applySystemFrame(sys, 0x04, 0x00, new Uint8Array(83));
    const gk0 = parseGkSet(sys, 0);
    assert.ok(gk0.index === 0);
  });
});

describe('Manager library & duplicate conflict resolution', () => {
  it('enforces 16-char unique patch names', () => {
    const taken = ['My Super Long Na', 'My Super Long 2'];
    const suggested = suggestUniquePatchName('My Super Long Name Extra', taken);
    assert.ok(suggested.length <= 16);
    assert.notEqual(suggested.toLowerCase(), taken[0].toLowerCase());
    assert.notEqual(suggested.toLowerCase(), taken[1].toLowerCase());
  });

  it('handles Save to Manager update vs new', () => {
    const first = savePatchToManagerList([], DEFAULT_SYX, 'Lead Tone', 'new');
    assert.equal(first.next.length, 1);
    assert.equal(first.savedPatch.name, 'Lead Tone');

    const dup = savePatchToManagerList(first.next, DEFAULT_SYX, 'Lead Tone', 'new');
    assert.equal(dup.next.length, 2);
    assert.equal(dup.savedPatch.name, 'Lead Tone 2');

    const upd = savePatchToManagerList(
      dup.next,
      DEFAULT_SYX,
      'Lead Tone',
      'update',
      first.savedPatch.id
    );
    assert.equal(upd.next.length, 2);
    assert.equal(upd.savedPatch.id, first.savedPatch.id);
  });

  it('detects import conflicts and merges with skip, replace, and keep_both', () => {
    const { next: existing } = savePatchToManagerList([], DEFAULT_SYX, 'Alpha', 'new');
    const incA = patchFromRawSyx(DEFAULT_SYX, 'i-a', 'IMP 01');
    incA.name = 'Alpha';
    const incB = patchFromRawSyx(DEFAULT_SYX, 'i-b', 'IMP 02');
    incB.name = 'Beta';

    assert.deepEqual(findImportNameConflicts(existing, [incA, incB]), ['Alpha']);

    const skipped = mergeImportedBatch(existing, [incA, incB], 'skip', DEFAULT_SYX);
    assert.equal(skipped.added, 1);
    assert.equal(skipped.skipped, 1);
    assert.equal(skipped.next.length, 2);

    const replaced = mergeImportedBatch(existing, [incA, incB], 'replace', DEFAULT_SYX);
    assert.equal(replaced.added, 1);
    assert.equal(replaced.replaced, 1);
    assert.equal(replaced.next.length, 2);

    const kept = mergeImportedBatch(existing, [incA, incB], 'keep_both', DEFAULT_SYX);
    assert.equal(kept.added, 2);
    assert.equal(kept.next.length, 3);
    assert.ok(kept.next.some((p) => p.name === 'Alpha 2'));
  });
});

describe('Parametric EQ frequency response DSP', () => {
  const flat = {
    maxDb: 20,
    lowCutHz: null,
    highCutHz: null,
    lowShelfHz: 120,
    lowGainDb: 0,
    mid1: { freqHz: 500, gainDb: 0, q: 1 },
    mid2: { freqHz: 4000, gainDb: 0, q: 1 },
    highShelfHz: 6300,
    highGainDb: 0,
    levelDb: 0,
  };

  it('returns 0 dB across the spectrum when flat', () => {
    for (const pt of sampleEqCurve(flat, 50)) {
      assert.equal(pt.db, 0);
    }
  });

  it('attenuates lows and highs with lowCutHz / highCutHz', () => {
    const hp = { ...flat, lowCutHz: 110 };
    assert.ok(computeEqResponseDb(55, hp) < -10);
    assert.ok(Math.abs(computeEqResponseDb(1000, hp)) < 0.1);

    const lp = { ...flat, highCutHz: 4000 };
    assert.ok(computeEqResponseDb(8000, lp) < -10);
    assert.ok(Math.abs(computeEqResponseDb(500, lp)) < 0.1);
  });

  it('models narrower bell width for higher Q and shifts globally with levelDb', () => {
    const narrow = { ...flat, mid1: { freqHz: 250, gainDb: 10, q: 16 } };
    const wide = { ...flat, mid1: { freqHz: 250, gainDb: 10, q: 0.5 } };
    assert.ok(computeEqResponseDb(350, narrow) < computeEqResponseDb(350, wide) / 4);

    const boosted = { ...flat, levelDb: 4 };
    assert.equal(computeEqResponseDb(1000, boosted), 4);
  });
});

describe('Community patch pack', () => {
  it('decompresses, decodes, indexes DNA, and materializes patches cleanly', () => {
    const gzPath = path.resolve('public/community-patches.bin.gz');
    assert.ok(fs.existsSync(gzPath), 'public/community-patches.bin.gz should exist');

    const gzBytes = fs.readFileSync(gzPath);
    assert.ok(gzBytes.length > 50_000 && gzBytes.length < 500_000);

    const raw = new Uint8Array(zlib.gunzipSync(gzBytes));
    const pack = decodeCommunityPack(raw, DEFAULT_SYX);
    assert.ok(pack.entries.length > 2000);
    assert.ok(pack.categories.includes('Rock'));
    assert.ok(pack.categories.includes('Acoustic'));
    assert.ok(pack.categories.includes('FloorBoard'));

    const sample = pack.entries.find((e) => e.category === 'Rock') ?? pack.entries[0];
    assert.ok(sample.dna.searchText.length >= 0);

    const materialized = materializeCommunityPatch(sample, DEFAULT_SYX);
    assert.equal(materialized.category, 'COM');
    assert.ok(materialized.rawSyx && materialized.rawSyx.length === 1333);

    // Promote into My Library
    const promoted = savePatchToManagerList([], materialized.rawSyx!, materialized.name, 'new');
    assert.equal(promoted.next.length, 1);
    assert.equal(promoted.savedPatch.category, 'LIB');
    assert.equal(promoted.savedPatch.bankLabel, 'LIB 01');
  });
});

describe('SMF (.mid) import, System .syx backup/restore & advanced filters', () => {
  it('parses GR-55 default.mid and synthetic SMF patch files', () => {
    const defaultMidPath = path.resolve('../gr55floorboard_source/default.mid');
    if (fs.existsSync(defaultMidPath)) {
      const midBytes = new Uint8Array(fs.readFileSync(defaultMidPath));
      const parsed = parsePatchFile(midBytes, DEFAULT_SYX, 'default.mid');
      assert.equal(parsed.format, 'mid');
      assert.ok(parsed.patches.length >= 1);
      assert.ok(parsed.patches[0].rawSyx && parsed.patches[0].rawSyx.length === 1333);
    }

    // Build synthetic SMF wrapping a single patch frame with Normal PU ON
    const msg = buildTempDt1Message(0x02, 0x32, [0]); // Normal PU ON
    const frame0 = buildTempDt1Message(0x00, 0x00, Array.from('MidTest Patch   ').map((c) => c.charCodeAt(0)));
    const wrapSmfEvent = (syx: Uint8Array) => {
      const bodyLen = syx.length - 1; // excludes leading 0xF0
      const vlq: number[] = [];
      let v = bodyLen;
      vlq.unshift(v & 0x7f);
      while ((v >>= 7) > 0) vlq.unshift((v & 0x7f) | 0x80);
      return [0x00, 0xf0, ...vlq, ...Array.from(syx.subarray(1))];
    };
    const mthd = [
      0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06,
      0x00, 0x00, 0x00, 0x01, 0x01, 0xe0,
      0x4d, 0x54, 0x72, 0x6b, 0x00, 0x00, 0x00, 0x00,
      ...wrapSmfEvent(frame0),
      ...wrapSmfEvent(msg),
    ];
    const parsedSyn = parsePatchFile(new Uint8Array(mthd), DEFAULT_SYX, 'synth.mid');
    assert.equal(parsedSyn.format, 'mid');
    assert.equal(parsedSyn.patches.length, 1);
    assert.equal(parsedSyn.patches[0].normalPuEnabled, true);
  });

  it('round-trips System global backup (1186B) and parses FloorBoard system.syx', () => {
    let sys = createDefaultSystemState();
    sys = applySystemFrame(sys, 0x00, 0x16, new Uint8Array([3])); // Guitar Out -> MODELING
    const gkName = new Uint8Array(Array.from('STRAT 64').map((c) => c.charCodeAt(0)));
    sys = applySystemFrame(sys, 0x04, 0x00, gkName);
    const syx = serializeSystemToSyx(sys);
    assert.equal(syx.length, 1186);

    const restored = parseSystemSyx(syx);
    assert.equal(restored.frames.length, 13);
    assert.equal(parseSetupState(restored.nextState).guitarOutSource, 3);
    assert.equal(parseGkSet(restored.nextState, 0).name, 'STRAT 64');

    const fbSysPath = path.resolve('../gr55floorboard_source/system.syx');
    if (fs.existsSync(fbSysPath)) {
      const parsed = parseSystemSyx(new Uint8Array(fs.readFileSync(fbSysPath)));
      assert.equal(parsed.frames.length, 13);
    }
  });

  it('evaluates -word exclusion, multi-category OR, exclude chips, model filter, and favorites', () => {
    assert.deepEqual(parseSearchQuery('rock -metal -'), {
      includeTerms: ['rock'],
      excludeTerms: ['metal'],
    });

    const lpDna = {
      hasPcm1: false,
      pcm1Name: '',
      pcm1Short: '',
      hasPcm2: false,
      pcm2Name: '',
      pcm2Short: '',
      hasModeling: true,
      modelingLabel: 'E.Guitar-Les Paul',
      modelingShort: 'Les Paul',
      hasNormalPu: true,
      hasAmp: true,
      ampName: 'BG Lead',
      hasMod: false,
      modName: '',
      hasMfx: true,
      mfxName: 'Equalizer',
      hasAltTuning: false,
      altTuningName: 'Open-D',
      fxTags: ['DLY', 'REV'],
      searchText: 'model les paul normal pu amp bg lead mfx equalizer dl dly rev',
    };

    const item = {
      name: 'Santana Rock',
      bankLabel: 'C0001',
      category: 'Rock',
      dna: lpDna,
      isFavorite: true,
    };

    assert.equal(matchesPatchFilters(item, 'santana -metal', [], false), true);
    assert.equal(matchesPatchFilters(item, 'santana -rock', [], false), false);
    assert.equal(
      matchesPatchFilters(
        item,
        '',
        [
          { id: 'c1', field: 'category', value: 'Blues', exclude: false },
          { id: 'c2', field: 'category', value: 'Rock', exclude: false },
          { id: 'm1', field: 'model', value: 'Les Paul', exclude: false },
          { id: 's1', field: 'source', value: 'PCM 1', exclude: true },
        ],
        true
      ),
      true
    );
    assert.equal(
      matchesPatchFilters(
        item,
        '',
        [{ id: 's2', field: 'source', value: 'Normal PU', exclude: true }],
        false
      ),
      false
    );
    assert.equal(matchesPatchFilters({ ...item, isFavorite: false }, '', [], true), false);
  });
});

describe('GR55WebMidi lifecycle, queue & coalescing', () => {
  const buildFakeMidiEnv = () => {
    const sent: Uint8Array[] = [];
    const input: {
      id: string;
      name: string;
      state: string;
      onmidimessage: ((e: { data: Uint8Array }) => void) | null;
    } = {
      id: 'in-1',
      name: 'GR-55',
      state: 'connected',
      onmidimessage: null,
    };
    const output = {
      id: 'out-1',
      name: 'GR-55',
      state: 'connected',
      send(data: Uint8Array) {
        sent.push(new Uint8Array(data));
      },
    };
    const access = {
      inputs: new Map([[input.id, input]]),
      outputs: new Map([[output.id, output]]),
      onstatechange: null as (() => void) | null,
    };
    const prevNavigator = (globalThis as { navigator?: unknown }).navigator;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { requestMIDIAccess: async () => access },
    });
    return {
      sent,
      input,
      output,
      access,
      restore: () => {
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: prevNavigator,
        });
      },
    };
  };

  it('queues concurrent readUserPatchFull calls and resolves disconnect() immediately', async () => {
    const env = buildFakeMidiEnv();
    const midi = new GR55WebMidi();
    midi.setTemplateSyx(DEFAULT_SYX);
    try {
      await midi.connect();
      const sendReplyForSlot = (idx: number, byteVal: number) => {
        const addr0 = 0x20 + Math.floor(idx / 128);
        const addr1 = idx % 128;
        const payload = [addr0, addr1, 0x31, 0x00, byteVal];
        const msg = new Uint8Array([
          ...GR55_HEADER,
          0x12,
          ...payload,
          calculateRolandChecksum(payload),
          0xf7,
        ]);
        env.input.onmidimessage?.({ data: msg });
      };

      const p1 = midi.readUserPatchFull(0, false);
      const p2 = midi.readUserPatchFull(1, false);
      // Verify first request sent immediately
      const rq0 = buildUserPatchFullRequest(0);
      assert.ok(env.sent.some((m) => m.length === rq0.length && m[7] === rq0[7] && m[8] === rq0[8]));

      sendReplyForSlot(0, 11);
      const r1 = await p1;
      assert.ok(r1);
      assert.equal(readSyxByte(r1, 0x31, 0x00), 11);

      sendReplyForSlot(1, 22);
      const r2 = await p2;
      assert.ok(r2);
      assert.equal(readSyxByte(r2, 0x31, 0x00), 22);

      // Disconnect during active read resolves immediately with null
      const pending = midi.readUserPatchFull(2, false);
      midi.disconnect();
      assert.equal(await pending, null);
    } finally {
      midi.disconnect();
      env.restore();
    }
  });

  it('coalesces rapid sendMultiByteParameter bursts and detects physical disconnect', async () => {
    const env = buildFakeMidiEnv();
    const midi = new GR55WebMidi();
    try {
      await midi.connect();
      env.sent.length = 0;

      midi.sendMultiByteParameter(0x07, 0x02, [10]);
      midi.sendMultiByteParameter(0x07, 0x02, [20]);
      midi.sendMultiByteParameter(0x07, 0x02, [30]);
      midi.sendMultiByteParameter(0x07, 0x02, [40]);

      // First value sent immediately
      assert.equal(env.sent.length, 1);
      assert.equal(env.sent[0][11], 10);

      await new Promise((r) => setTimeout(r, 30));
      // Only final value sent at end of coalesce window
      assert.equal(env.sent.length, 2);
      assert.equal(env.sent[1][11], 40);

      // Simulate physical USB unplug
      assert.equal(midi.getState().connected, true);
      env.output.state = 'disconnected';
      env.access.onstatechange?.();
      assert.equal(midi.getState().connected, false);
    } finally {
      midi.disconnect();
      env.restore();
    }
  });
});

describe('Bloco 3: zero-copy DNA, compilePatchFilter & offline exportPatchToSyx', () => {
  it('extracts identical DNA from .g5l slice without allocating a 1333B buffer', () => {
    const gzBytes = fs.readFileSync(path.resolve('public/community-patches.bin.gz'));
    const raw = new Uint8Array(zlib.gunzipSync(gzBytes));
    const pack = decodeCommunityPack(raw);
    const entry = pack.entries[0];
    const fromSlice = extractPatchDnaFromG5lSlice(entry.g5lSlice);
    const materialized = materializeCommunityPatch(entry, DEFAULT_SYX);
    const fromSyx = extractPatchDna(materialized);
    assert.deepEqual(fromSlice, fromSyx);
  });

  it('compiles search/chip predicates once and filters consistently', () => {
    const predicate = compilePatchFilter(
      'solo -bass',
      [{ id: 'fx:DLY', field: 'fx', value: 'Delay', exclude: false }],
      false
    );
    const patch = patchFromRawSyx(DEFAULT_SYX, 'f1', 'U01-1');
    const dna = extractPatchDna(patch)!;
    assert.equal(
      predicate({
        name: 'Solo Lead',
        bankLabel: 'U01-1',
        dna: { ...dna, fxTags: ['DLY'] },
      }),
      true
    );
    assert.equal(
      predicate({
        name: 'Solo Bass',
        bankLabel: 'U01-2',
        dna: { ...dna, fxTags: ['DLY'] },
      }),
      false
    );
  });

  it('exports offline createDefaultPatch (no rawSyx) with all typed fields intact', () => {
    const offline = createDefaultPatch('off-1', 'U01-1', 'Offline Patch');
    offline.amp.micDistance = 1;
    offline.amp.micPosition = 7;
    offline.amp.micLevel = 84;
    offline.altTuning.userShift = [-2, 0, 1, 2, -1, -2];
    offline.modeling.twelveStrEnabled = true;
    offline.assigns[6].enabled = true;
    offline.assigns[6].targetIndex = 25;
    offline.assigns[6].targetMax = 909;

    const syx = exportPatchToSyx(offline, DEFAULT_SYX);
    const reread = patchFromRawSyx(syx, 'off-2', 'U01-1');
    assert.equal(reread.amp.micDistance, 1);
    assert.equal(reread.amp.micPosition, 7);
    assert.equal(reread.amp.micLevel, 84);
    assert.deepEqual(reread.altTuning.userShift, [-2, 0, 1, 2, -1, -2]);
    assert.equal(reread.modeling.twelveStrEnabled, true);
    assert.equal(reread.assigns[6].enabled, true);
    assert.equal(reread.assigns[6].targetIndex, 25);
    assert.equal(reread.assigns[6].targetMax, 909);
  });
});

describe('Bloco 5: resolveAssignTargetSpec & workspace backup serialization', () => {
  it('resolves hardware-accurate ranges and formatters for Assign Targets', () => {
    const toneIdx = GR55_DATA.assignTargets.findIndex((t) =>
      t.toLowerCase().includes('tone number')
    );
    if (toneIdx >= 0) {
      const spec = resolveAssignTargetSpec(toneIdx, 0, 500);
      assert.equal(spec.max, GR55_DATA.pcmTones.length - 1);
      assert.equal(spec.formatValue(0), '1');
    }

    const delayTimeIdx = GR55_DATA.assignTargets.findIndex((t) =>
      t.toLowerCase().includes('delay time')
    );
    if (delayTimeIdx >= 0) {
      const spec = resolveAssignTargetSpec(delayTimeIdx, 100, 400);
      assert.equal(spec.min, 1);
      assert.equal(spec.max, 3410);
      assert.equal(spec.formatValue(420), '420ms');
      assert.equal(spec.formatValue(3406), '1/4');
    }

    const swIdx = GR55_DATA.assignTargets.findIndex((t) =>
      t.toLowerCase().includes('switch')
    );
    if (swIdx >= 0) {
      const spec = resolveAssignTargetSpec(swIdx, 0, 1);
      assert.equal(spec.min, 0);
      assert.equal(spec.max, 1);
      assert.equal(spec.formatValue(0), 'OFF');
      assert.equal(spec.formatValue(1), 'ON');
    }
  });

  it('round-trips full workspace backup JSON cleanly', () => {
    const patch = patchFromRawSyx(DEFAULT_SYX, 'ws-1', 'LIB 01');
    patch.name = 'Workspace Test';
    patch.category = 'LIB';

    const json = serializeWorkspaceBackup({
      importedPatches: [patch],
      blockPresets: [{ id: 'bp-1', group: 'amp', name: 'Warm Lead', slices: [[1, 2, 3]] }],
      patchDescriptions: { 'g5l:workspace test': 'Main solo tone' },
      favorites: ['user:0', 'blockpreset:bp-1'],
    });

    const restored = parseWorkspaceBackup(json);
    assert.equal(restored.importedPatches.length, 1);
    assert.equal(restored.importedPatches[0].name, 'Workspace Test');
    assert.equal(restored.blockPresets.length, 1);
    assert.equal(restored.blockPresets[0].name, 'Warm Lead');
    assert.equal(restored.patchDescriptions['g5l:workspace test'], 'Main solo tone');
    assert.deepEqual(restored.favorites, ['user:0', 'blockpreset:bp-1']);
  });
});
