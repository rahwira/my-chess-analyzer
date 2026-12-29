// Copies the Stockfish 17.1 "lite single-threaded" WASM build from node_modules
// into public/stockfish so Vite serves it as a static Web Worker.
// Single-threaded = works without special COOP/COEP headers (good for mobile & simple hosting).
import { copyFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const src = join('node_modules', 'stockfish', 'src');
const dest = join('public', 'stockfish');
if (!existsSync(src)) { console.warn('[stockfish] package not installed yet, skipping'); process.exit(0); }
mkdirSync(dest, { recursive: true });
const files = readdirSync(src).filter((f) => f.includes('lite-single'));
for (const f of files) {
  const ext = f.endsWith('.wasm') ? '.wasm' : '.js';
  copyFileSync(join(src, f), join(dest, 'stockfish' + ext));
  console.log(`[stockfish] ${f} -> ${join(dest, 'stockfish' + ext)}`);
}
if (files.length !== 2) { console.error('[stockfish] expected 2 files (js + wasm), found', files); process.exit(1); }
