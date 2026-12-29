// Build ONE self-contained HTML file: dist-single/my-chess-analyzer.html
// Everything (app code, styles, icons, Stockfish JS + WASM) is embedded.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

function stockfishInline(): Plugin {
  const id = 'virtual:stockfish-inline';
  return {
    name: 'stockfish-inline',
    resolveId: (s) => (s === id ? '\0' + id : null),
    load(s) {
      if (s !== '\0' + id) return null;
      const js = readFileSync(here('./public/stockfish/stockfish.js'), 'utf8');
      const wasm = readFileSync(here('./public/stockfish/stockfish.wasm')).toString('base64');
      return `export const js = ${JSON.stringify(js)};\nexport const wasmBase64 = "${wasm}";`;
    },
  };
}

function renameOutput(): Plugin {
  return {
    name: 'rename-single-output',
    closeBundle() { renameSync(here('./dist-single/index.html'), here('./dist-single/my-chess-analyzer.html')); },
  };
}

export default defineConfig({
  base: './',
  publicDir: false, // nothing copied next to the file
  resolve: {
    alias: [
      { find: /^\.\/engineSource$/, replacement: here('./src/lib/engineSource.single.ts') },
      { find: 'virtual:pwa-register', replacement: here('./src/lib/pwaStub.ts') },
    ],
  },
  plugins: [react(), tailwindcss(), stockfishInline(), viteSingleFile(), renameOutput()],
  build: { outDir: 'dist-single', emptyOutDir: true, chunkSizeWarningLimit: 20000 },
});
