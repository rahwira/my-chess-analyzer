import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import { CancelledError, getEngine } from '../lib/engine';
import { formatScore, type PvLine } from '../lib/uci';
import { uciLineToSan } from '../lib/review';

export interface LiveState {
  lines: PvLine[];
  depth: number;
  running: boolean;
  error: string | null;
  bestMove: string | null;
}

/** Live Stockfish analysis of one position. Restarts when the FEN changes; cancels on unmount. */
export function useLiveAnalysis(fen: string, enabled: boolean, depth: number, multiPv: number): LiveState & { stop: () => void } {
  const [st, setSt] = useState<LiveState>({ lines: [], depth: 0, running: false, error: null, bestMove: null });
  useEffect(() => {
    if (!enabled) { setSt((s) => ({ ...s, running: false })); return; }
    const c = new Chess(fen);
    if (c.isGameOver()) { setSt({ lines: [], depth: 0, running: false, error: null, bestMove: null }); return; }
    const engine = getEngine('analysis');
    engine.cancelAll();
    let alive = true;
    setSt({ lines: [], depth: 0, running: true, error: null, bestMove: null });
    engine
      .analyze(fen, {
        depth,
        multiPv,
        onUpdate: (lines) => { if (alive) setSt((s) => ({ ...s, lines, depth: lines[0]?.depth ?? 0 })); },
      })
      .then((r) => { if (alive) setSt({ lines: r.lines, depth: r.depth, running: false, error: null, bestMove: r.bestMove }); })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof CancelledError) setSt((s) => ({ ...s, running: false }));
        else setSt((s) => ({ ...s, running: false, error: String(e.message ?? e) }));
      });
    return () => { alive = false; engine.cancelAll(); };
  }, [fen, enabled, depth, multiPv]);
  return { ...st, stop: () => { getEngine('analysis').cancelAll(); setSt((s) => ({ ...s, running: false })); } };
}

export function EngineLinesPanel({ fen, live }: { fen: string; live: LiveState & { stop: () => void } }) {
  return (
    <div className="card p-3" data-testid="engine-lines">
      <div className="flex items-center justify-between mb-2">
        <div className="label">Stockfish lines {live.depth > 0 && <span className="normal-case text-slate-500">· depth {live.depth}</span>}</div>
        {live.running ? (
          <button className="text-xs text-red-300 hover:underline" onClick={live.stop}>Stop</button>
        ) : (
          <span className="text-xs text-slate-500">{live.lines.length ? 'done' : ''}</span>
        )}
      </div>
      {live.error && <div className="text-xs text-red-300">Engine error: {live.error}</div>}
      {!live.error && live.lines.length === 0 && (
        <div className="text-xs text-slate-500">{live.running ? 'Thinking…' : new Chess(fen).isGameOver() ? 'Game over — nothing to analyse.' : 'No analysis yet.'}</div>
      )}
      <ul className="space-y-1.5">
        {live.lines.map((l) => (
          <li key={l.multipv} className="flex gap-2 text-sm">
            <span className={`shrink-0 w-14 text-center rounded-md font-bold tabular-nums text-xs py-0.5 ${l.score.type === 'mate' ? 'bg-accent/20 text-accent-2' : (l.score.value >= 0 ? 'bg-slate-100 text-ink-900' : 'bg-ink-950 text-slate-100 ring-1 ring-ink-600')}`}>
              {formatScore(l.score)}
            </span>
            <span className="text-slate-300 truncate">{uciLineToSan(fen, l.pv, 10).join(' ')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
