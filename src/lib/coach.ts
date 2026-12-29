// Chess Coach: turns Stockfish numbers into simple explanations.
// Every fact here comes from Stockfish's lines + chess.js replay. Nothing is made up:
// if the engine line doesn't show something, the coach doesn't say it.

import { Chess } from 'chess.js';
import type { MoveReview } from './review';
import { formatScore } from './uci';

export type Theme =
  | 'missed-mate'
  | 'allowed-mate'
  | 'hung-material'
  | 'missed-material'
  | 'positional-slip';

export const THEME_INFO: Record<Theme, { title: string; tip: string }> = {
  'missed-mate': {
    title: 'Missed checkmate',
    tip: 'Every move, look at all your checks first. A forced checkmate beats everything else.',
  },
  'allowed-mate': {
    title: 'Allowed a checkmate',
    tip: 'Before you move, ask: "What checks can my opponent give after this?" Keep your king safe.',
  },
  'hung-material': {
    title: 'Left a piece or pawn undefended',
    tip: 'Before you let go of a piece, check: can it be captured? Is it defended?',
  },
  'missed-material': {
    title: 'Missed a chance to win material',
    tip: 'Look for captures, checks and attacks (CCA) on every move — your opponent makes mistakes too!',
  },
  'positional-slip': {
    title: 'Weaker plan / position',
    tip: 'Develop pieces, control the centre, and make sure every piece has a job.',
  },
};

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Material for White minus Black (in pawns) for a FEN. */
export function materialBalance(fen: string): number {
  const board = fen.split(' ')[0];
  let s = 0;
  for (const ch of board) {
    const v = VALUES[ch.toLowerCase()];
    if (v === undefined) continue;
    s += ch === ch.toUpperCase() ? v : -v;
  }
  return s;
}

/**
 * Material change for `color` after playing a SAN line from `fen`.
 * Uses an even number of plies when possible so a capture and the recapture both count.
 */
export function materialSwing(fen: string, sanLine: string[], color: 'w' | 'b', maxPlies = 4): number {
  if (sanLine.length === 0) return 0;
  let n = Math.min(maxPlies, sanLine.length);
  if (n > 1 && n % 2 === 1) n -= 1;
  const c = new Chess(fen);
  const start = materialBalance(fen);
  for (const san of sanLine.slice(0, n)) {
    try { c.move(san); } catch { break; }
  }
  const diff = materialBalance(c.fen()) - start;
  return color === 'w' ? diff : -diff;
}

const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export interface Explanation {
  headline: string;
  details: string[];
  themes: Theme[];
  tip: string | null;
}

export function explainMove(m: MoveReview): Explanation {
  const you = m.color === 'w' ? 'White' : 'Black';
  const details: string[] = [];
  const themes: Theme[] = [];
  const best = m.bestMoveSan ?? '—';
  const bestLine = m.bestLineSan.slice(0, 6).join(' ');
  const replyLine = m.replyLineSan.slice(0, 6).join(' ');
  const mateFor = (s: typeof m.evalBefore, c: 'w' | 'b') =>
    s.type === 'mate' && Math.abs(s.value) >= 1 && (c === 'w' ? s.value > 0 : s.value < 0);

  const isGood = ['great', 'best', 'excellent', 'good'].includes(m.classification);

  // --- Mate themes ---
  if (mateFor(m.evalBefore, m.color) && !mateFor(m.evalAfter, m.color) && m.evalAfter.type !== 'mate') {
    themes.push('missed-mate');
    details.push(`${you} had a forced checkmate (${formatScore(m.evalBefore)}) starting with ${best}. Line: ${bestLine}.`);
  }
  const opp = m.color === 'w' ? 'b' : 'w';
  if (mateFor(m.evalAfter, opp) && !mateFor(m.evalBefore, opp)) {
    themes.push('allowed-mate');
    details.push(`After ${m.san}, the opponent can force checkmate: ${replyLine}.`);
  }

  // --- Material themes (from the engine's own lines) ---
  if (!isGood && themes.length === 0) {
    // Count from BEFORE the move, so a capture you just made (a trade) is included.
    const lossAfter = materialSwing(m.fenBefore, [m.san, ...m.replyLineSan], m.color);
    const gainBest = materialSwing(m.fenBefore, m.bestLineSan, m.color);
    if (lossAfter <= -2) {
      themes.push('hung-material');
      const cap = captureTarget(m.fenAfter, m.replyLineSan[0]);
      details.push(
        `After ${m.san}, the opponent can win about ${Math.abs(lossAfter)} point${Math.abs(lossAfter) === 1 ? '' : 's'} of material` +
        (cap ? ` (first ${m.replyLineSan[0]} takes your ${cap})` : '') +
        `. Engine line: ${replyLine}.`,
      );
    }
    if (gainBest >= 2 && gainBest - lossAfter >= 2) {
      themes.push('missed-material');
      details.push(`${best} would have won about ${gainBest} points of material. Engine line: ${bestLine}.`);
    }
    if (themes.length === 0 && (m.classification === 'mistake' || m.classification === 'blunder' || m.classification === 'inaccuracy')) {
      themes.push('positional-slip');
    }
  }

  // --- Headline ---
  let headline: string;
  switch (m.classification) {
    case 'great': headline = `${m.san} is a great move — it was the only move that keeps the advantage.`; break;
    case 'best': headline = `${m.san} is the engine's top choice. Well played!`; break;
    case 'excellent': headline = `${m.san} is excellent — almost as good as the best move ${best}.`; break;
    case 'good': headline = `${m.san} is a good move. The engine slightly preferred ${best}.`; break;
    case 'inaccuracy': headline = `${m.san} is an inaccuracy. ${best} was better.`; break;
    case 'mistake': headline = `${m.san} is a mistake. ${best} was the best move.`; break;
    default: headline = `${m.san} is a blunder. ${best} was the best move.`;
  }

  details.push(
    `Evaluation: ${formatScore(m.evalBefore)} → ${formatScore(m.evalAfter)} (${you}'s winning chances ${m.winBefore.toFixed(0)}% → ${m.winAfter.toFixed(0)}%).`,
  );
  if (!isGood && m.classification !== 'great' && bestLine) details.push(`Best continuation: ${bestLine}`);

  const tip = themes.length ? THEME_INFO[themes[0]].tip : null;
  return { headline, details, themes, tip };
}

function captureTarget(fen: string, san: string | undefined): string | null {
  if (!san || !san.includes('x')) return null;
  try {
    const c = new Chess(fen);
    const mv = c.move(san);
    return mv.captured ? PIECE_NAMES[mv.captured] : null;
  } catch {
    return null;
  }
}
