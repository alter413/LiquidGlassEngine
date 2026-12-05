import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

await mkdir('dist', { recursive: true });
const options = { entryPoints: ['src/index.ts'], bundle: true, target: ['es2022'], minify: true, legalComments: 'eof' };
await Promise.all([
  build({ ...options, format: 'esm', outfile: 'dist/liquid-glass.js' }),
  build({ ...options, format: 'iife', globalName: 'LiquidGlass', outfile: 'dist/liquid-glass.global.js' }),
]);
const { presets } = await import('../dist/liquid-glass.js');
await writeFile('dist/presets.json', JSON.stringify(presets, null, 2) + String.fromCharCode(10));
const result = spawnSync(process.execPath, [
  fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url)),
  '--project', 'tsconfig.build.json',
], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exitCode = result.status ?? 1;
