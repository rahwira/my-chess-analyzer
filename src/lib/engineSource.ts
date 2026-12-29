// Normal (PWA) build: the engine is two separate files served next to the app.
export async function engineScriptUrl(): Promise<string> {
  // BASE_URL is "./" (relative) so the app works from any sub-path.
  return new URL(`${import.meta.env.BASE_URL}stockfish/stockfish.js`, window.location.href).href;
}

/** Nothing extra to send in the normal build. */
export function prepareWorker(w: Worker): void { void w; }
