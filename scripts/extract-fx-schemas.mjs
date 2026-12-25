import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR =
  process.env.GR55_FLOORBOARD_SRC || 'B:/Music/Gutarra/GR-55/gr55floorboard_source';
const MIDI_XML = path.join(SRC_DIR, 'midi.xml');
const OUT_FILE = path.resolve(process.cwd(), 'src/data/gr55-fx-schemas.json');

console.log('Reading midi.xml (UTF-16LE)...');
const xml = fs.readFileSync(MIDI_XML, 'utf16le');
const structXml = xml.slice(xml.indexOf('<Structure>'));

function getLsbBlock(lsbHex) {
  const marker = `<LSB value="${lsbHex}" name="GR-55"`;
  const idx = structXml.indexOf(marker);
  if (idx === -1) return '';
  let end = structXml.indexOf('<LSB value="', idx + marker.length + 10);
  while (end !== -1) {
    if (structXml.slice(end, end + 45).includes('name="GR-55"')) break;
    end = structXml.indexOf('<LSB value="', end + 12);
  }
  return end === -1 ? structXml.slice(idx) : structXml.slice(idx, end);
}

function unesc(s) {
  return (s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
}

function buildDataMap(lsbHex) {
  const block = getLsbBlock(lsbHex);
  const map = {};
  const dataRe = /<DATA value="([0-9A-F]{2})"([^>]*)>([\s\S]*?)<\/DATA>/g;
  let dm;
  while ((dm = dataRe.exec(block)) !== null) {
    const key = dm[1];
    const attrs = dm[2];
    const body = dm[3];
    const label = unesc(attrs.match(/customdesc="([^"]*)"/)?.[1] || attrs.match(/desc="([^"]*)"/)?.[1] || `Param ${key}`);

    const rangeMatch = body.match(/<PARAM value="range" name="([0-9A-F]{2})\/([0-9A-F]{2})\/([^"/]+)\/([^"/]+)"/);
    const optMatches = [...body.matchAll(/<PARAM value="([0-9A-F]{2})" name="([^"]*)"/g)];

    if (rangeMatch && optMatches.length <= 2) {
      map[key] = {
        label,
        min: parseInt(rangeMatch[1], 16),
        max: parseInt(rangeMatch[2], 16),
        dispMin: Number(rangeMatch[3]),
        dispMax: Number(rangeMatch[4]),
      };
    } else if (optMatches.length > 0 && optMatches.length <= 40) {
      map[key] = {
        label,
        options: optMatches.map((m) => ({ v: parseInt(m[1], 16), name: unesc(m[2]) || m[1] })),
      };
    } else {
      map[key] = {
        label,
        min: 0,
        max: 100,
        dispMin: 0,
        dispMax: 100,
      };
    }
  }
  return map;
}

const dataMaps = {
  '03': buildDataMap('03'),
  '04': buildDataMap('04'),
  '07': buildDataMap('07'),
};

function enrichParam(lsbHex, offHex, extra = {}) {
  const lsb = parseInt(lsbHex, 16);
  const offset = parseInt(offHex, 16);
  const info = dataMaps[lsbHex]?.[offHex] || {};
  return {
    lsb,
    offset,
    label: info.label || extra.label || `${lsbHex} ${offHex}`,
    ...(info.options ? { options: info.options } : {}),
    ...(info.min !== undefined ? { min: info.min, max: info.max, dispMin: info.dispMin, dispMax: info.dispMax } : {}),
    ...(extra.delay3 ? { delay3: true } : {}),
  };
}

function parseStack0Groups(cppPath) {
  const src = fs.readFileSync(cppPath, 'utf8');
  const parts = src.split(/newStackField\(\s*0\s*\)/);
  const groups = [];
  // Skip header before first newStackField(0)
  for (let i = 1; i < parts.length; i++) {
    // Only keep up to matching addStackField(); for stack 0 (before nested stack fields)
    const section = parts[i].split(/addStackField\(\s*\)/)[0];
    const seen = new Set();
    const params = [];

    for (const line of section.split(/\r?\n/)) {
      const t = line.trim();
      const paraEq = t.match(/addParaEQ\([^,]+,[^,]+,[^,]+,[^,]+,\s*"([0-9A-F]{2})",\s*"00",\s*"([0-9A-F]{2})"/);
      if (paraEq) {
        const lsbHex = paraEq[1];
        const base = parseInt(paraEq[2], 16);
        for (let k = 0; k < 11; k++) {
          const oh = (base + k).toString(16).toUpperCase().padStart(2, '0');
          const key = `${lsbHex}:${oh}`;
          if (!seen.has(key)) {
            seen.add(key);
            params.push(enrichParam(lsbHex, oh));
          }
        }
        continue;
      }

      const m = t.match(/add(Knob|DataKnob|ComboBox|Switch)\([^,]+,[^,]+,[^,]+,[^,]+,\s*"([0-9A-F]{2})",\s*"00",\s*"([0-9A-F]{2})"/);
      if (m) {
        const lsbHex = m[2];
        const offHex = m[3];
        const key = `${lsbHex}:${offHex}`;
        if (!seen.has(key)) {
          seen.add(key);
          const delay3 = t.includes('DELAY3400');
          params.push(enrichParam(lsbHex, offHex, { delay3 }));
        }
      }
    }

    groups.push(params);
  }
  return groups;
}

const tonesData = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/gr55-tones.json'), 'utf8'));
const modRaw = parseStack0Groups(path.join(SRC_DIR, 'stompbox_mod.cpp'));
const mfxRaw = parseStack0Groups(path.join(SRC_DIR, 'stompbox_mfx.cpp'));

// Map exact known MOD & MFX params (including nested wah/rate-type controls)
const modSchemas = tonesData.modTypes.map((name, idx) => {
  const params = modRaw[idx] ? [...modRaw[idx]] : [];
  if (idx === 1) {
    // Wah nested params: type, pos, sens, freq, peak, level
    for (const off of ['1D', '1E', '1F', '20', '21', '22']) {
      const o = parseInt(off, 16);
      if (!params.some((p) => p.lsb === 0x07 && p.offset === o)) {
        params.push(enrichParam('07', off));
      }
    }
  }
  return { index: idx, name, params };
});

const mfxSchemas = tonesData.mfxTypes.map((name, idx) => {
  const params = mfxRaw[idx] ? [...mfxRaw[idx]] : [];
  return { index: idx, name, params };
});

const out = { mod: modSchemas, mfx: mfxSchemas };
fs.writeFileSync(OUT_FILE, JSON.stringify(out), 'utf8');

console.log('MOD schemas:', modSchemas.map((s) => `${s.index}:${s.name}(${s.params.length})`).join(', '));
console.log('MFX schemas:', mfxSchemas.map((s) => `${s.index}:${s.name}(${s.params.length})`).join(', '));
