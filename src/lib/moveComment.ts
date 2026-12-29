// Kid-friendly verdict and comment for ONE move that was just played.
// Rule: talk only about the move that was played and how much it changed the winning chances.
// Never mention the best move, a continuation, or what the opponent could do next.
import type { Classification, MoveReview } from './review';
import { explainMove } from './coach';

export type KidGroup = 'super' | 'okay' | 'weak' | 'blunder';

export const KID_GROUP: Record<KidGroup, { label: string; emoji: string; color: string; text: string }> = {
  super:   { label: 'Super',   emoji: '⭐', color: '#34d399', text: '#0b3b2a' },
  okay:    { label: 'Okay',    emoji: '👌', color: '#7cc4ff', text: '#0c2c4d' },
  weak:    { label: 'Weak',    emoji: '👎', color: '#ffb44d', text: '#4a2a00' },
  blunder: { label: 'Blunder', emoji: '💥', color: '#ff7a6b', text: '#4a0f08' },
};

export function kidGroup(c: Classification): KidGroup {
  if (c === 'great' || c === 'best' || c === 'excellent') return 'super';
  if (c === 'good') return 'okay';
  if (c === 'inaccuracy' || c === 'mistake') return 'weak';
  return 'blunder';
}

const pct = (x: number) => `${Math.round(x)}%`;

export function moveComment(m: MoveReview, who: 'you' | 'opponent', opponentName = 'Stockfish'): string {
  const change = `${pct(m.winBefore)} → ${pct(m.winAfter)}`;
  if (who === 'you') {
    switch (m.classification) {
      case 'great': return 'That was the only good move in this position, and you found it!';
      case 'best': return "That's the strongest move. The engine would play it too!";
      case 'excellent': return 'Almost perfect. Very nice!';
      case 'good': return 'A solid move. There was something a little stronger.';
      case 'inaccuracy': return `Not the best. Your winning chances went ${change}.`;
      case 'mistake': return `That gave away a lot. Your winning chances went ${change}.`;
      default: {
        const missedMate = explainMove(m).themes.includes('missed-mate');
        return `Ouch! Your winning chances dropped ${change}.${missedMate ? ' There was a checkmate somewhere before this move!' : ''}`;
      }
    }
  }
  switch (kidGroup(m.classification)) {
    case 'super': return `${opponentName} played a strong move.`;
    case 'okay': return `${opponentName} played an okay move.`;
    case 'weak': return `${opponentName} made a weak move. Their winning chances went ${change}.`;
    default: return `${opponentName} blundered! Their winning chances dropped ${change}.`;
  }
}
