// Stockfish engine wrapper.
// Stockfish runs inside a Web Worker, so heavy thinking never freezes the page.
// We talk to it with UCI text commands and read its text answers.

import { parseBestMove, parseInfoLine, toWhitePerspective, type PvLine } from './uci';
import { engineScriptUrl, prepareWorker } from './engineSource';

export interface AnalyzeOptions {
  depth?: number;       // search depth (higher = stronger & slower)
  movetimeMs?: number;  // OR think for a fixed time
  multiPv?: number;     // how many best lines to return
  skillLevel?: number;  // 0..20 (only used for playing, not for analysis)
  onUpdate?: (lines: PvLine[]) => void; // live updates while thinking
}

export interface AnalysisResult {
  fen: string;
  bestMove: string | null; // UCI, null if game is over
  lines: PvLine[];         // sorted by multipv (1 = best)
  depth: number;
}

type Job = {
  fen: string;
  opts: AnalyzeOptions;
  resolve: (r: AnalysisResult) => void;
  reject: (e: Error) => void;
  cancelled: boolean;
};

export class CancelledError extends Error {
  constructor() { super('Analysis cancelled'); this.name = 'CancelledError'; }
}

export class StockfishEngine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Job[] = [];
  private current: Job | null = null;
  private lines = new Map<number, PvLine>();
  private lastSkill: number | null = null;
  private lastMultiPv: number | null = null;
  private listeners: ((line: string) => void)[] = [];
  name = 'Stockfish';

  /** Start the worker and wait for "uciok" + "readyok". */
  init(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = engineScriptUrl().then((url) => new Promise<void>((resolve, reject) => {
      let w: Worker;
      try {
        w = new Worker(url);
      } catch (e) {
        reject(e as Error);
        return;
      }
      this.worker = w;
      const timeout = setTimeout(() => reject(new Error('Stockfish did not start within 30 s')), 30000);
      w.onerror = (e) => { clearTimeout(timeout); reject(new Error('Stockfish worker error: ' + (e.message || 'unknown'))); };
      w.onmessage = (ev: MessageEvent) => {
        const line = String(ev.data);
        this.listeners.forEach((l) => l(line));
        if (line.startsWith('id name ')) this.name = line.slice(8);
        if (line === 'uciok') { w.postMessage('isready'); }
        else if (line === 'readyok' && timeout) { clearTimeout(timeout); resolve(); }
        this.handleLine(line);
      };
      prepareWorker(w);
      w.postMessage('uci');
    }));
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  }

  /** Analyze a position. Jobs are queued; one runs at a time. */
  analyze(fen: string, opts: AnalyzeOptions = {}): Promise<AnalysisResult> {
    return new Promise((resolve, reject) => {
      this.queue.push({ fen, opts, resolve, reject, cancelled: false });
      void this.pump();
    });
  }

  /** Cancel everything: the running search and all queued ones. */
  cancelAll(): void {
    for (const j of this.queue) { j.cancelled = true; j.reject(new CancelledError()); }
    this.queue = [];
    if (this.current) {
      this.current.cancelled = true;
      this.worker?.postMessage('stop'); // engine still replies "bestmove", which we ignore
    }
  }

  terminate(): void {
    this.cancelAll();
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.current = null;
  }

  private async pump(): Promise<void> {
    if (this.current || this.queue.length === 0) return;
    const job = this.queue.shift()!;
    this.current = job;
    try {
      await this.init();
    } catch (e) {
      this.current = null;
      job.reject(e as Error);
      void this.pump();
      return;
    }
    const w = this.worker!;
    this.lines.clear();
    const multiPv = Math.max(1, Math.min(5, job.opts.multiPv ?? 1));
    const skill = job.opts.skillLevel ?? 20;
    if (skill !== this.lastSkill) { w.postMessage(`setoption name Skill Level value ${skill}`); this.lastSkill = skill; }
    if (multiPv !== this.lastMultiPv) { w.postMessage(`setoption name MultiPV value ${multiPv}`); this.lastMultiPv = multiPv; }
    w.postMessage(`position fen ${job.fen}`);
    // If both are given, the engine stops at whichever limit comes first.
    let go = 'go';
    if (job.opts.depth || !job.opts.movetimeMs) go += ` depth ${job.opts.depth ?? 14}`;
    if (job.opts.movetimeMs) go += ` movetime ${job.opts.movetimeMs}`;
    w.postMessage(go);
  }

  private handleLine(line: string): void {
    const job = this.current;
    if (!job) return;
    const info = parseInfoLine(line);
    if (info) {
      if (info.bound) return; // ignore fail-high/low partial scores
      const stm = job.fen.split(' ')[1] === 'b' ? 'b' : 'w';
      this.lines.set(info.multipv, {
        multipv: info.multipv,
        depth: info.depth,
        score: toWhitePerspective(info.score, stm),
        pv: info.pv,
      });
      if (job.opts.onUpdate && !job.cancelled) job.opts.onUpdate(this.sortedLines());
      return;
    }
    const bm = parseBestMove(line);
    if (bm) {
      this.current = null;
      if (!job.cancelled) {
        const lines = this.sortedLines();
        job.resolve({ fen: job.fen, bestMove: bm.best, lines, depth: lines[0]?.depth ?? 0 });
      } else {
        job.reject(new CancelledError());
      }
      void this.pump();
    }
  }

  private sortedLines(): PvLine[] {
    return [...this.lines.values()].sort((a, b) => a.multipv - b.multipv);
  }
}

// Separate engine workers so playing and analysing never cancel each other.
const engines = new Map<string, StockfishEngine>();
export function getEngine(key: 'play' | 'analysis' | 'review' | 'coach' = 'analysis'): StockfishEngine {
  let e = engines.get(key);
  if (!e) { e = new StockfishEngine(); engines.set(key, e); }
  return e;
}

/**
 * Map a friendly difficulty 1..10 to Stockfish settings.
 * Stockfish "Skill Level" (0-20) makes it pick weaker moves on purpose.
 * Low levels also get very short thinking time.
 */
export function difficultySettings(level: number): { skillLevel: number; movetimeMs: number; depth: number } {
  const l = Math.max(1, Math.min(10, Math.round(level)));
  const skillLevel = Math.round(((l - 1) / 9) * 20);
  const movetimeMs = [50, 80, 120, 180, 250, 350, 500, 700, 1000, 1500][l - 1];
  const depth = [1, 2, 3, 5, 7, 9, 11, 13, 16, 20][l - 1];
  return { skillLevel, movetimeMs, depth };
}
