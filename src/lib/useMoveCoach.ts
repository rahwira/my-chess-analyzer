// Live "move coach": checks every move of a game in the background with its own Stockfish
// worker (so the opponent engine is not disturbed) and classifies it exactly like Game Review.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import { CancelledError, getEngine } from './engine';
import { reviewMove, terminalEval, type MoveReview, type PositionEval } from './review';
import type { ParsedMove } from './pgn';

const DEPTH = 12;
const VERIFY_DEPTH = 16; // Mistakes/blunders are double-checked deeper (fewer false alarms)

export interface CoachState {
  reviews: (MoveReview | null)[]; // one per move, null while still checking
  checking: boolean;
  error: string | null;
}

export function useMoveCoach(moves: string[], enabled: boolean, startFen: string = DEFAULT_POSITION): CoachState {
  const key = startFen + '|' + moves.join(' ');
  // Positions and move facts for the game so far (with history, so repetition draws are detected).
  const { parsed, fens, terminal } = useMemo(() => {
    const c = new Chess(startFen);
    const parsed: ParsedMove[] = [];
    const fens = [c.fen()];
    const terminal: (PositionEval | null)[] = [terminalEval(c.fen(), c)];
    moves.forEach((u, i) => {
      const before = c.fen();
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      parsed.push({ ply: i + 1, san: mv.san, uci: u, color: mv.color, fenBefore: before, fenAfter: c.fen() });
      fens.push(c.fen());
      terminal.push(terminalEval(c.fen(), c));
    });
    return { parsed, fens, terminal };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const cache = useRef(new Map<string, { ev: PositionEval; depth: number }>());
  const results = useRef(new Map<string, MoveReview>());
  const [, force] = useState(0);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || parsed.length === 0) { setChecking(false); return; }
    const engine = getEngine('coach');
    let alive = true;
    const evalAt = async (i: number, depth: number): Promise<PositionEval> => {
      if (terminal[i]) return terminal[i]!;
      const hit = cache.current.get(fens[i]);
      if (hit && hit.depth >= depth) return hit.ev;
      const r = await engine.analyze(fens[i], { depth, multiPv: 2 });
      if (!r.lines.length) throw new Error('no evaluation');
      const ev: PositionEval = { fen: fens[i], score: r.lines[0].score, bestMove: r.bestMove, lines: r.lines, depth: r.depth };
      cache.current.set(fens[i], { ev, depth });
      return ev;
    };
    (async () => {
      setChecking(true);
      try {
        for (let i = 0; i < parsed.length; i++) {
          const k = fens[i] + '|' + parsed[i].uci;
          if (results.current.has(k)) continue;
          let mr = reviewMove(parsed[i], await evalAt(i, DEPTH), await evalAt(i + 1, DEPTH));
          if (!alive) return;
          if (mr.classification === 'mistake' || mr.classification === 'blunder') {
            mr = reviewMove(parsed[i], await evalAt(i, VERIFY_DEPTH), await evalAt(i + 1, VERIFY_DEPTH));
            if (!alive) return;
          }
          results.current.set(k, mr);
          force((x) => x + 1);
        }
        setError(null);
      } catch (e) {
        if (alive && !(e instanceof CancelledError)) setError(String((e as Error).message ?? e));
      } finally {
        if (alive) setChecking(false);
      }
    })();
    return () => { alive = false; engine.cancelAll(); };
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const reviews = parsed.map((m, i) => results.current.get(fens[i] + '|' + m.uci) ?? null);
  return { reviews, checking, error };
}
