import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outFile = path.join(rootDir, 'public', 'community-patches.bin.gz');

const CAT_DIR =
  process.env.GR55_PATCH_LIB_DIR ||
  'B:/Music/Gutarra/GR-55/Lib/New/VGuitar Forum GR-55 (Guitar mode) Patches Categorized';
const FB_DIR =
  process.env.GR55_FLOORBOARD_PATCHES_DIR ||
  'C:/FxFloorBoard/GR-55FloorBoard/saved_patches/Guitar Mode';

const CATEGORY_MAP = {
  Acoustic: 'Acoustic',
  'Alternate Tunings': 'Alt Tunings',
  Artist: 'Artist',
  Bass: 'Bass',
  Blues: 'Blues',
  Clean: 'Clean',
  Effects: 'Effects',
  'Eric Johnson': 'Eric Johnson',
  'Gary Willis': 'Gary Willis',
  'gastrics Patch Dump': 'Gastric',
  'germanicus Patch Dump': 'Germanicus',
  Jazz: 'Jazz',
  'Jeff Loomis': 'Jeff Loomis',
  Metal: 'Metal',
  'Normal Guitar (non GK Hex)': 'Normal Guitar',
  Orchestral: 'Orchestral',
  Other: 'Other',
  Rock: 'Rock',
  Surf: 'Surf',
  Synth: 'Synth',
};

const SLICE_LEN = 1223;
const seen = new Map();
const catCounts = {};

function scanG5lDir(dir, fallbackCategory, mapFolderNames) {
  if (!fs.existsSync(dir)) {
    console.warn(`[skip] Directory not found: ${dir}`);
    return;
  }

  function walk(current, topFolder) {
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, topFolder || entry.name);
      } else if (/\.g5l$/i.test(entry.name)) {
        const buf = fs.readFileSync(fullPath);
        if (buf.length < 176) continue;
        const rawCount = ((buf[34] ?? 0) << 8) + (buf[35] ?? 0);
        const count = rawCount > 0 && rawCount < 500 ? rawCount : 1;

        let mStep = 162;
        for (let i = 0; i < count; i++) {
          const a = mStep + 10;
          if (a + SLICE_LEN > buf.length) break;

          let name = '';
          for (let k = 0; k < 16; k++) {
            const c = buf[a + 1 + k] ?? 0x20;
            name += c >= 0x20 && c <= 0x7e ? String.fromCharCode(c) : ' ';
          }
          const cleanName = name.trim();
          if (cleanName && !/^init\s*patch/i.test(cleanName)) {
            const slice = Buffer.from(buf.subarray(a, a + SLICE_LEN));
            const key = slice.toString('base64');
            if (!seen.has(key)) {
              const cat =
                mapFolderNames && topFolder
                  ? CATEGORY_MAP[topFolder] || topFolder
                  : fallbackCategory;
              seen.set(key, {
                name: cleanName.slice(0, 16),
                category: cat,
                sourceFile: entry.name.replace(/\.g5l$/i, ''),
                slice,
              });
              catCounts[cat] = (catCounts[cat] || 0) + 1;
            }
          }

          const chunkSize = ((buf[mStep] ?? 0) << 8) + (buf[mStep + 1] ?? 0);
          if (!chunkSize) break;
          mStep += 4 + chunkSize;
        }
      }
    }
  }

  walk(dir, null);
}

// 1. Categorized V-Guitar Forum collection first (preserves category labels)
scanG5lDir(CAT_DIR, 'Other', true);
// 2. Remaining byte-unique patches from GR-55FloorBoard Guitar Mode
scanG5lDir(FB_DIR, 'FloorBoard', false);

const entries = Array.from(seen.values()).sort((a, b) => {
  const catCmp = a.category.localeCompare(b.category);
  if (catCmp !== 0) return catCmp;
  return a.name.localeCompare(b.name);
});

const categories = Array.from(new Set(entries.map((e) => e.category))).sort((a, b) =>
  a.localeCompare(b)
);
const catIdxMap = new Map(categories.map((c, idx) => [c, idx]));

const headerJson = JSON.stringify({
  categories,
  items: entries.map((e) => [e.name, catIdxMap.get(e.category) ?? 0, e.sourceFile]),
});
const headerBuf = Buffer.from(headerJson, 'utf8');

const magic = Buffer.from('GR55COM1', 'ascii');
const lenBuf = Buffer.alloc(4);
lenBuf.writeUInt32LE(headerBuf.length, 0);

const payload = Buffer.concat([magic, lenBuf, headerBuf, ...entries.map((e) => e.slice)]);
const compressed = zlib.gzipSync(payload, { level: 9 });

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, compressed);

console.log(
  `Built ${path.relative(rootDir, outFile)}: ${entries.length} unique patches, ${categories.length} categories, raw ${(payload.length / 1024).toFixed(0)} KB -> gzip ${(compressed.length / 1024).toFixed(1)} KB`
);
console.log('Categories:', catCounts);
