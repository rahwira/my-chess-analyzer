// Pure helpers for the UCI protocol (Universal Chess Interface).
// Stockfish talks in plain text lines like:
//   info depth 18 seldepth 25 multipv 1 score cp 34 nodes 123 pv e2e4 e7e5 g1f3
//   bestmove e2e4 ponder e7e5
// Scores from UCI are ALWAYS from the side-to-move's point of view.
// This app converts them to White's point of view so the graph/bar is consistent.

export type Score = { type: 'cp'; value: number } | { type: 'mate'; value: number };

export interface PvLine {
  multipv: number;
  depth: number;
  /** Score from WHITE's perspective. */
  score: Score;
  /** Moves in UCI long algebraic notation, e.g. "e2e4", "e7e8q". */
  pv: string[];
}

export interface InfoLine {
  depth: number;
  multipv: number;
  score: Score;
  pv: string[];
  bound?: 'lower' | 'upper';
}

export function parseInfoLine(line: string): InfoLine | null {
  if (!line.startsWith('info ')) return null;
  const t = line.trim().split(/\s+/);
  let depth = -1;
  let multipv = 1;
  let score: Score | null = null;
  let pv: string[] = [];
  let bound: 'lower' | 'upper' | undefined;
  for (let i = 1; i < t.length; i++) {
    const k = t[i];
    if (k === 'depth') depth = parseInt(t[++i], 10);
    else if (k === 'multipv') multipv = parseInt(t[++i], 10);
    else if (k === 'score') {
      const kind = t[++i];
      const val = parseInt(t[++i], 10);
      if (kind === 'cp' || kind === 'mate') score = { type: kind, value: val };
      if (t[i + 1] === 'lowerbound') { bound = 'lower'; i++; }
      else if (t[i + 1] === 'upperbound') { bound = 'upper'; i++; }
    } else if (k === 'pv') {
      pv = t.slice(i + 1);
      break;
    }
  }
  if (depth < 0 || !score) return null; // e.g. "info string ..." or currmove lines
  return { depth, multipv, score, pv, bound };
}

export function parseBestMove(line: string): { best: string | null; ponder: string | null } | null {
  if (!line.startsWith('bestmove')) return null;
  const t = line.trim().split(/\s+/);
  const best = t[1] && t[1] !== '(none)' ? t[1] : null;
  const ponder = t[2] === 'ponder' && t[3] ? t[3] : null;
  return { best, ponder };
}

/** Convert a side-to-move score into a White-perspective score. */
export function toWhitePerspective(score: Score, sideToMove: 'w' | 'b'): Score {
  if (sideToMove === 'w') return score;
  return { type: score.type, value: -score.value } as Score;
}

/**
 * Win probability (0-100) for WHITE from a White-perspective score.
 * Uses the logistic model published by Lichess (open source, lila repo):
 *   win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
 * Mate scores count as a certain win/loss. Mate 0 never reaches here for a
 * game in progress; if it does, sign rules apply (handled by caller).
 */
export function winPercent(score: Score): number {
  if (score.type === 'mate') {
    if (score.value > 0) return 100;
    if (score.value < 0) return 0;
    return 50;
  }
  const cp = Math.max(-1000, Math.min(1000, score.value));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Numeric pawn value for charts (White perspective), mates clamped to ±10. */
export function scoreToPawns(score: Score, clamp = 10): number {
  if (score.type === 'mate') {
    if (score.value === 0) return 0;
    return score.value > 0 ? clamp : -clamp;
  }
  return Math.max(-clamp, Math.min(clamp, score.value / 100));
}

/** Human-readable score, e.g. "+0.34", "-1.20", "M3", "-M2". */
export function formatScore(score: Score): string {
  if (score.type === 'mate') {
    // |value| < 1 marks a finished checkmate (used by the review for mated positions).
    if (Math.abs(score.value) < 1) return score.value > 0 ? '1-0 #' : score.value < 0 ? '0-1 #' : '#';
    return score.value > 0 ? `M${score.value}` : `-M${Math.abs(score.value)}`;
  }
  const v = score.value / 100;
  return (v > 0 ? '+' : '') + v.toFixed(2);
}
