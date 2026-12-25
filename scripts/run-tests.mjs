import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const entryFile = path.join(rootDir, 'tests', 'gr55-core.test.ts');
const tmpOut = path.join(os.tmpdir(), `gr55-core-test-${Date.now()}.mjs`);

try {
  await build({
    entryPoints: [entryFile],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile: tmpOut,
    external: ['node:*'],
    logLevel: 'silent',
  });

  const result = spawnSync(process.execPath, ['--test', tmpOut], {
    stdio: 'inherit',
    cwd: rootDir,
  });

  process.exitCode = result.status ?? 1;
} finally {
  if (fs.existsSync(tmpOut)) {
    fs.unlinkSync(tmpOut);
  }
}
