import fs from 'node:fs';
import path from 'node:path';

const MIDI_XML = path.join(
  process.env.GR55_FLOORBOARD_SRC || 'B:/Music/Gutarra/GR-55/gr55floorboard_source',
  'midi.xml'
);
const OUT_FILE = path.resolve(process.cwd(), 'src/data/gr55-tones.json');

console.log('Reading midi.xml (UTF-16LE)...');
const xml = fs.readFileSync(MIDI_XML, 'utf16le');

const structStart = xml.indexOf('<Structure>');
if (structStart === -1) {
  throw new Error('Could not find <Structure> section in midi.xml');
}
const structXml = xml.slice(structStart);

function getLsbBlock(lsbHex) {
  const marker = `<LSB value="${lsbHex}" name="GR-55"`;
  const idx = structXml.indexOf(marker);
  if (idx === -1) return '';
  let searchFrom = idx + marker.length + 10;
  let end = structXml.indexOf('<LSB value="', searchFrom);
  while (end !== -1) {
    const snippet = structXml.slice(end, end + 45);
    if (snippet.includes('name="GR-55"')) break;
    end = structXml.indexOf('<LSB value="', end + 12);
  }
  return end === -1 ? structXml.slice(idx) : structXml.slice(idx, end);
}

function extractDataOptions(blockXml, dataHex) {
  const re = new RegExp(`<DATA value="${dataHex}"[^>]*>([\\s\\S]*?)<\\/DATA>`);
  const match = re.exec(blockXml);
  if (!match) return [];
  const sub = match[1];
  const items = [];
  const pRe = /<PARAM value="([0-9A-F]{2})" name="([^"]*)"/g;
  let m;
  while ((m = pRe.exec(sub)) !== null) {
    const name = m[2].replace(/\s+/g, ' ').trim();
    if (name && name !== 'range') items.push(name);
  }
  return items;
}

function extractPcmTones(blockXml) {
  const startMarker = '<DATA value="01" name="PCM_1"';
  const startIdx = blockXml.indexOf(startMarker);
  if (startIdx === -1) return [];
  const nextParam = blockXml.indexOf('<DATA value="02" name="PCM_1"', startIdx);
  const sub = nextParam === -1 ? blockXml.slice(startIdx) : blockXml.slice(startIdx, nextParam);

  const tones = [];
  const pRe = /<PARAM value="([0-9A-F]{2})" name="([^"]*)" desc="[^"]*" customdesc="([^"]*)"/g;
  let m;
  while ((m = pRe.exec(sub)) !== null) {
    const rawName = m[2].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const category = m[3].replace(/&amp;/g, '&').trim() || 'Other';
    if (!rawName || rawName.includes('/')) continue;
    tones.push({
      id: tones.length,
      name: rawName,
      category,
    });
  }
  return tones;
}

const block00 = getLsbBlock('00');
const block01 = getLsbBlock('01');
const block02 = getLsbBlock('02');
const block03 = getLsbBlock('03');
const block06 = getLsbBlock('06');
const block07 = getLsbBlock('07');
const block10 = getLsbBlock('10');
const block20 = getLsbBlock('20');

// Tables extraction (Preset Names & Guitar Assign Targets)
const tabStart = xml.indexOf('<Tables>');
const tabEnd = xml.indexOf('</Tables>');
const tablesXml = tabStart !== -1 && tabEnd !== -1 ? xml.slice(tabStart, tabEnd) : '';

function extractPresetList(subHex) {
  const mOuter = tablesXml.match(/<DATA value="1D"[^>]*abbr="Preset Patch List"[^>]*>([\s\S]*?)<\/DATA>\s*<\/DATA>/);
  const region = mOuter ? mOuter[0] : tablesXml.slice(tablesXml.indexOf('abbr="Preset Patch List"'), tablesXml.indexOf('abbr="Preset Patch List"') + 12000);
  const mSub = region.match(new RegExp(`<DATA value="${subHex}"[^>]*>([\\s\\S]*?)<\\/DATA>`));
  if (!mSub) return [];
  return [...mSub[1].matchAll(/<PARAM[^>]*\sdesc="([^"]*)"/g)].map((m) =>
    m[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  );
}

function extractAssignTargets() {
  const mPcm = tablesXml.indexOf('name="PCM1 Tone Switch"');
  if (mPcm === -1) return [];
  const tStart = tablesXml.lastIndexOf('<DATA value="00"', mPcm);
  const tEnd = tablesXml.indexOf('<DATA value="0D"', tStart);
  const region = tablesXml.slice(tStart, tEnd === -1 ? tStart + 60000 : tEnd);
  const targets = [];
  for (const subHex of ['00', '01', '02']) {
    const mSub = region.match(new RegExp(`<DATA value="${subHex}"[^>]*>([\\s\\S]*?)<\\/DATA>`));
    if (!mSub) continue;
    for (const pm of mSub[1].matchAll(/<PARAM value="[0-9A-F]{2}" name="([^"]*)"/g)) {
      const name = pm[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      if (name) targets.push(name);
    }
  }
  return targets;
}

const pcmTones = extractPcmTones(block20);
const ampModels = extractDataOptions(block07, '01');
const cabinetTypes = extractDataOptions(block07, '0C');
const micTypes = extractDataOptions(block07, '0D');
const modTypes = extractDataOptions(block07, '16');
const mfxTypes = extractDataOptions(block03, '05');
const chorusTypes = extractDataOptions(block06, '01');
const delayTypes = extractDataOptions(block06, '06');
const reverbTypes = extractDataOptions(block06, '0D');
const modelingGuitarTypes = extractDataOptions(block10, '01');
const modelingAcousticTypes = extractDataOptions(block10, '02');
const modelingBassTypes = extractDataOptions(block10, '03');
const modelingSynthTypes = extractDataOptions(block10, '04');
const altTuningTypes = extractDataOptions(block02, '35');
const patchCategories = extractDataOptions(block00, '38');

const leadPresetNames = extractPresetList('00');
const rhythmPresetNames = extractPresetList('01');
const otherPresetNames = extractPresetList('02');

const assignTargets = extractAssignTargets();
const assignSources = extractDataOptions(block01, '16');
const assignSourceModes = extractDataOptions(block01, '17');
const assignIntTriggers = extractDataOptions(block01, '1A');
const assignIntCurves = extractDataOptions(block01, '1C');
const assignWaveForms = extractDataOptions(block01, '1E');

const ctlFunctions = extractDataOptions(block00, '12');
const ctlHoldTypes = extractDataOptions(block00, '13');
const ctlHoldModes = extractDataOptions(block00, '14');
const expFunctions = extractDataOptions(block00, '1F');
const expSwFunctions = extractDataOptions(block00, '4E');
const gkSwFunctions = extractDataOptions(block00, '72');

const result = {
  pcmTonesCount: pcmTones.length,
  pcmTones,
  ampModels,
  cabinetTypes,
  micTypes,
  mfxTypes,
  modTypes,
  chorusTypes,
  delayTypes,
  reverbTypes,
  modelingGuitarTypes,
  modelingAcousticTypes,
  modelingBassTypes,
  modelingSynthTypes,
  altTuningTypes,
  patchCategories,
  leadPresetNames,
  rhythmPresetNames,
  otherPresetNames,
  assignTargets,
  assignSources,
  assignSourceModes,
  assignIntTriggers,
  assignIntCurves,
  assignWaveForms,
  ctlFunctions,
  ctlHoldTypes,
  ctlHoldModes,
  expFunctions,
  expSwFunctions,
  gkSwFunctions,
};

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(result), 'utf8');

console.log('Extracted GR-55 MIDI map to:', OUT_FILE);
console.log({
  pcmTones: pcmTones.length,
  leadPresetNames: leadPresetNames.length,
  rhythmPresetNames: rhythmPresetNames.length,
  otherPresetNames: otherPresetNames.length,
  assignTargets: assignTargets.length,
  assignSources: assignSources.length,
  ctlFunctions: ctlFunctions.length,
  expFunctions: expFunctions.length,
  expSwFunctions: expSwFunctions.length,
  gkSwFunctions: gkSwFunctions.length,
});
