import { Chessboard, type ChessboardOptions } from 'react-chessboard';
import type { Score } from '../lib/uci';
import { formatScore, winPercent } from '../lib/uci';
import { useApp } from './ui';
import { pieces3D } from './Pieces3D';

export type Arrow = { startSquare: string; endSquare: string; color: string };

interface Props extends Omit<ChessboardOptions, 'position'> {
  fen: string;
  id: string;
}

/** Themed chessboard. It fills the width of its parent and stays square. */
export function Board({ fen, id, ...rest }: Props) {
  const { settings } = useApp();
  return (
    // A chunky yellow frame, like a toy board.
    <div className="w-full aspect-square rounded-[14px] overflow-hidden select-none touch-none border-[6px] border-accent shadow-[0_6px_0_var(--color-sunshade),0_14px_30px_rgb(0_0_0/0.35)]">
      <Chessboard
        options={{
          id,
          position: fen,
          darkSquareStyle: { backgroundColor: '#6f88d9' },
          lightSquareStyle: { backgroundColor: '#fff4dc' },
          dropSquareStyle: { boxShadow: 'inset 0 0 0 4px #ffc93c' },
          animationDurationInMs: 180,
          ...(settings.pieceStyle === '3d' ? { pieces: pieces3D } : {}),
          ...rest,
        }}
      />
    </div>
  );
}

/** Vertical evaluation bar. White share grows from the bottom (or top if board is flipped). */
export function EvalBar({ score, flipped, loading }: { score: Score | null; flipped?: boolean; loading?: boolean }) {
  const white = score ? winPercent(score) : 50;
  const label = score ? formatScore(score) : loading ? '…' : '0.00';
  const whiteAhead = white >= 50;
  return (
    <div className="relative w-5 sm:w-6 self-stretch rounded-full overflow-hidden bg-ink-950 border-2 border-ink-600" aria-label={`Evaluation ${label}`} data-testid="eval-bar">
      <div
        className="absolute left-0 right-0 bg-slate-100 transition-all duration-500"
        style={flipped ? { top: 0, height: `${white}%` } : { bottom: 0, height: `${white}%` }}
      />
      <div
        className={`absolute left-0 right-0 text-[9px] sm:text-[10px] font-bold text-center ${whiteAhead ? 'text-ink-900' : 'text-slate-100'}`}
        style={(whiteAhead !== !!flipped) ? { bottom: 2 } : { top: 2 }}
      >
        {label.replace('+', '')}
      </div>
    </div>
  );
}
