// Game Review: analyse every move with Stockfish and classify it.
//
// METHOD (documented so nobody thinks it is a secret formula):
// 1. For every position before a move we ask Stockfish for its 2 best lines (MultiPV 2).
// 2. The evaluation is turned into a "win %" with the open Lichess logistic model (see uci.ts).
// 3. Win-% loss = mover's win % after best play  −  mover's win % after the played move.
// 4. Classification by win-% loss (our own thresholds, NOT Chess.com's):
//      Best        played move == Stockfish's top move
//      Excellent   loss < 2
//      Good        loss < 5
//      Inaccuracy  loss < 10
//      Mistake     loss < 20
//      Blunder     loss >= 20
//    "Great" = the played move is Stockfish's top move AND the 2nd-best move would lose
//    at least 20 win-% points (it was the only good move), and the position was not
//    already completely won/lost (mover's win % between 5 and 95).
//    "Brilliant" is NOT implemented (no reliable open criteria).
//    Double-check: every move first marked Mistake/Blunder is re-analysed (position before
//    and after) at depth + 6, because shallow searches can miss sacrifices.
// 5. Move accuracy uses the published Lichess formula:
//      acc = 103.1668 * exp(-0.04354 * winLoss) - 3.1669   (clamped 0..100)
//    Game accuracy = simple average of move accuracies for that side.

import { Chess } from 'chess.js';
import type { ParsedGame, ParsedMove } from './pgn';
import { type Score, type PvLine, winPercent } from './uci';
import { CancelledError, type StockfishEngine } from './engine';

export type Classification =
  | 'great' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export const CLASS_ORDER: Classification[] = ['great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];

export const CLASS_INFO: Record<Classification, { label: string; color: string; symbol: string }> = {
  great:      { label: 'Great',      color: '#38bdf8', symbol: '!' },
  best:       { label: 'Best',       color: '#22c55e', symbol: '★' },
  excellent:  { label: 'Excellent',  color: '#4ade80', symbol: '👍' },
  good:       { label: 'Good',       color: '#94a3b8', symbol: '✓' },
  inaccuracy: { label: 'Inaccuracy', color: '#facc15', symbol: '?!' },
  mistake:    { label: 'Mistake',    color: '#fb923c', symbol: '?' },
  blunder:    { label: 'Blunder',    color: '#ef4444', symbol: '??' },
};

export interface PositionEval {
  fen: string;
  /** White-perspective score of the position (best play). */
  score: Score;
  bestMove: string | null;
  lines: PvLine[];
  depth: number;
  terminal?: 'checkmate' | 'draw';
}

export interface MoveReview {
  ply: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  evalBefore: Score;      // White perspective, best play from the position before
  evalAfter: Score;       // White perspective, after the played move
  winBefore: number;      // mover's win %
  winAfter: number;       // mover's win %
  winLoss: number;        // >= 0
  cpLoss: number | null;  // centipawns lost (mover perspective), null if mate involved
  bestLineSan: string[];  // Stockfish's best continuation from the position before
  replyLineSan: string[]; // Stockfish's best continuation after the played move
  secondBestScore: Score | null;
  classification: Classification;
  accuracy: number;
}

export interface GameReview {
  gameId: string;
  depth: number;
  /** Mistakes/blunders were re-checked at this deeper depth (fewer false alarms). */
  verifyDepth?: number;
  engine: string;
  createdAt: number;
  positions: PositionEval[]; // positions[0] = start, positions[i] = after move i
  moves: MoveReview[];
  summary: ReviewSummary;
}

export interface SideSummary {
  accuracy: number | null;
  counts: Record<Classification, number>;
  avgCpLoss: number | null;
}
export interface ReviewSummary { w: SideSummary; b: SideSummary }

export function emptyCounts(): Record<Classification, number> {
  return { great: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
}

/** Win % for a given colour from a White-perspective score. */
export function winFor(color: 'w' | 'b', score: Score): number {
  const w = winPercent(score);
  return color === 'w' ? w : 100 - w;
}

export function moveAccuracy(winLoss: number): number {
  const a = 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

export function classify(params: {
  playedIsBest: boolean;
  winLoss: number;
  moverWinBefore: number;
  secondBestWin: number | null; // mover's win % after 2nd best move
  bestWin: number;              // mover's win % after best move
  legalMoves: number;
}): Classification {
  const { playedIsBest, winLoss, moverWinBefore, secondBestWin, bestWin, legalMoves } = params;
  if (playedIsBest) {
    if (
      legalMoves > 1 && secondBestWin !== null &&
      bestWin - secondBestWin >= 20 &&
      moverWinBefore > 5 && moverWinBefore < 95
    ) return 'great';
    return 'best';
  }
  if (winLoss < 2) return 'excellent';
  if (winLoss < 5) return 'good';
  if (winLoss < 10) return 'inaccuracy';
  if (winLoss < 20) return 'mistake';
  return 'blunder';
}

/** Convert a UCI line to SAN starting from fen. Stops at the first illegal move (never invents moves). */
export function uciLineToSan(fen: string, uci: string[], max = 10): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of uci.slice(0, max)) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      out.push(m.san);
    } catch {
      break;
    }
  }
  return out;
}

export function terminalEval(fen: string, chess?: Chess): PositionEval | null {
  const c = chess ?? new Chess(fen);
  if (c.isCheckmate()) {
    // The side to move is mated. "mate 0" with winner = other side.
    const winnerIsWhite = c.turn() === 'b';
    return { fen, score: { type: 'mate', value: winnerIsWhite ? 0.5 : -0.5 }, bestMove: null, lines: [], depth: 0, terminal: 'checkmate' };
  }
  if (c.isDraw()) {
    return { fen, score: { type: 'cp', value: 0 }, bestMove: null, lines: [], depth: 0, terminal: 'draw' };
  }
  return null;
}

/** Build review data from already computed position evaluations (pure → unit-testable). */
export function buildReview(gameId: string, game: ParsedGame, positions: PositionEval[], depth: number, engine: string): GameReview {
  const moves: MoveReview[] = game.moves.map((m, i) => reviewMove(m, positions[i], positions[i + 1]));
  return { gameId, depth, engine, createdAt: Date.now(), positions, moves, summary: summarize(moves) };
}

/** Classify ONE move from the evaluations of the position before and after it (same method as Game Review). */
export function reviewMove(m: ParsedMove, before: PositionEval, after: PositionEval): MoveReview {
  {
    const best = before.lines[0];
    const second = before.lines[1] ?? null;
    const playedIsBest = before.bestMove === m.uci;

    const evalBefore = before.score;
    // If the played move IS the best move, use the "before" evaluation for "after"
    // as well. This removes noise from searching the next position separately.
    const evalAfter = playedIsBest && !after.terminal ? before.score : after.score;

    const bestWin = winFor(m.color, evalBefore);
    const afterWin = winFor(m.color, evalAfter);
    const winLoss = Math.max(0, bestWin - afterWin);
    const secondBestWin = second ? winFor(m.color, second.score) : null;
    const sign = m.color === 'w' ? 1 : -1;
    const cpLoss = evalBefore.type === 'cp' && evalAfter.type === 'cp'
      ? Math.max(0, sign * (evalBefore.value - evalAfter.value))
      : null;

    const chessBefore = new Chess(m.fenBefore);
    const classification = classify({
      playedIsBest,
      winLoss,
      moverWinBefore: bestWin,
      secondBestWin,
      bestWin,
      legalMoves: chessBefore.moves().length,
    });

    return {
      ply: m.ply,
      color: m.color,
      san: m.san,
      uci: m.uci,
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      bestMoveUci: before.bestMove,
      bestMoveSan: before.bestMove ? uciLineToSan(m.fenBefore, [before.bestMove])[0] ?? null : null,
      evalBefore,
      evalAfter,
      winBefore: bestWin,
      winAfter: afterWin,
      winLoss,
      cpLoss,
      bestLineSan: best ? uciLineToSan(m.fenBefore, best.pv, 8) : [],
      replyLineSan: after.lines[0] ? uciLineToSan(m.fenAfter, after.lines[0].pv, 8) : [],
      secondBestScore: second ? second.score : null,
      classification,
      accuracy: moveAccuracy(winLoss),
    };
  }
}

export function summarize(moves: MoveReview[]): ReviewSummary {
  const side = (c: 'w' | 'b'): SideSummary => {
    const ms = moves.filter((m) => m.color === c);
    const counts = emptyCounts();
    ms.forEach((m) => counts[m.classification]++);
    const cps = ms.map((m) => m.cpLoss).filter((x): x is number => x !== null);
    return {
      accuracy: ms.length ? ms.reduce((s, m) => s + m.accuracy, 0) / ms.length : null,
      counts,
      avgCpLoss: cps.length ? cps.reduce((s, x) => s + Math.min(x, 1000), 0) / cps.length : null,
    };
  };
  return { w: side('w'), b: side('b') };
}

/** Analyse all positions of a game. Calls onProgress(done, total). Can be cancelled via engine.cancelAll(). */
export async function reviewGame(
  engine: StockfishEngine,
  gameId: string,
  game: ParsedGame,
  depth: number,
  onProgress?: (done: number, total: number, phase: 'analyse' | 'verify') => void,
): Promise<GameReview> {
  await engine.init();
  const fens = [game.startFen, ...game.moves.map((m) => m.fenAfter)];
  const positions: PositionEval[] = [];
  // Replay with chess.js so threefold repetition (needs history) is detected correctly.
  const replay = new Chess(game.startFen);
  for (let i = 0; i < fens.length; i++) {
    if (i > 0) {
      const u = game.moves[i - 1].uci;
      replay.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    }
    const term = terminalEval(fens[i], replay);
    positions.push(term ?? (await evalPosition(engine, fens[i], depth)));
    onProgress?.(i + 1, fens.length, 'analyse');
  }
  let review = buildReview(gameId, game, positions, depth, engine.name);

  // Pass 2: double-check suspected mistakes/blunders with a deeper search.
  const verifyDepth = Math.min(depth + 6, 24);
  const toCheck = new Set<number>();
  review.moves.forEach((m, i) => {
    if (m.classification === 'mistake' || m.classification === 'blunder') {
      if (!positions[i].terminal) toCheck.add(i);
      if (!positions[i + 1].terminal) toCheck.add(i + 1);
    }
  });
  let done = 0;
  for (const idx of [...toCheck].sort((a, b) => a - b)) {
    positions[idx] = await evalPosition(engine, fens[idx], verifyDepth);
    onProgress?.(++done, toCheck.size, 'verify');
  }
  if (toCheck.size) review = buildReview(gameId, game, positions, depth, engine.name);
  review.verifyDepth = verifyDepth;
  return review;
}

async function evalPosition(engine: StockfishEngine, fen: string, depth: number): Promise<PositionEval> {
  const r = await engine.analyze(fen, { depth, multiPv: 2 });
  if (!r.lines.length) throw new Error('Engine returned no evaluation for ' + fen);
  return { fen, score: r.lines[0].score, bestMove: r.bestMove, lines: r.lines, depth: r.depth };
}

export { CancelledError };
