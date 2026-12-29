// Single-file build: the Stockfish script and its WASM are embedded inside the HTML file.
// Opened as a local file (file://), Chrome blocks workers from fetching blob: URLs, so we
// hand the WASM bytes to the worker with postMessage. A tiny prelude inside the worker
// answers stockfish.js's own fetch("sfwasm") with those bytes. No network is used at all.
import { js, wasmBase64 } from 'virtual:stockfish-inline';

const PRELUDE = `
(function () {
  var ready = new Promise(function (resolve) {
    self.addEventListener('message', function h(e) {
      if (e.data && e.data.__sfWasm) { e.stopImmediatePropagation(); self.removeEventListener('message', h); resolve(e.data.__sfWasm); }
    });
  });
  var realFetch = self.fetch;
  self.fetch = function (u) {
    if (String(u).indexOf('sfwasm') !== -1) {
      return ready.then(function (b) { return new Response(b, { headers: { 'Content-Type': 'application/wasm' } }); });
    }
    return realFetch.apply(self, arguments);
  };
})();
`;

let bytes: Uint8Array | null = null;
let url: string | null = null;

export async function engineScriptUrl(): Promise<string> {
  if (!url) url = URL.createObjectURL(new Blob([PRELUDE, js], { type: 'text/javascript' })) + '#sfwasm';
  return url;
}

export function prepareWorker(w: Worker): void {
  if (!bytes) {
    const bin = atob(wasmBase64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  }
  // Copy (not transfer) so the engine can be restarted later.
  w.postMessage({ __sfWasm: bytes.slice().buffer });
}
