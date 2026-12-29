import type { MoveReview } from '../lib/review';
import { CLASS_INFO } from '../lib/review';
import { KID_GROUP, kidGroup, moveComment, type KidGroup } from '../lib/moveComment';

export function KidBadge({ group, small }: { group: KidGroup; small?: boolean }) {
  const g = KID_GROUP[group];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-extrabold ${small ? 'px-1.5 text-[10px] leading-4' : 'px-3 py-1 text-sm'}`}
      style={{ background: g.color, color: g.text }} title={g.label}>
      {small ? g.emoji : <>{g.emoji} {g.label}</>}
    </span>
  );
}

/** Verdict for the latest move. Shows no best move and no future moves on purpose. */
export function MoveVerdictCard({ review, san, moveNo, who, opponentName, checking, error }: {
  review: MoveReview | null; san: string | null; moveNo: string; who: 'you' | 'opponent'; opponentName: string; checking: boolean; error: string | null;
}) {
  if (!san) return null;
  const group = review ? kidGroup(review.classification) : null;
  return (
    <div className="card p-4 border-2" style={group ? { borderColor: KID_GROUP[group].color } : undefined} data-testid="coach-card" aria-live="polite">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-display text-lg font-extrabold text-slate-50">{moveNo} {san}</span>
        <span className="text-xs text-slate-400">{who === 'you' ? 'your move' : `${opponentName}'s move`}</span>
        <span className="ml-auto">{group ? <KidBadge group={group} /> : null}</span>
      </div>
      {review ? (
        <>
          <p className="text-[15px] font-semibold text-slate-100 mt-2" data-testid="coach-comment">{moveComment(review, who, opponentName)}</p>
          <p className="text-xs text-slate-400 mt-1">Detailed: <span style={{ color: CLASS_INFO[review.classification].color }} className="font-bold">{CLASS_INFO[review.classification].label}</span></p>
        </>
      ) : error ? (
        <p className="text-sm text-coral mt-2">Move check failed: {error}</p>
      ) : (
        <p className="text-sm text-slate-300 mt-2 animate-pulse">{checking ? 'Checking this move…' : 'Waiting…'}</p>
      )}
    </div>
  );
}

/** How many Super / Okay / Weak / Blunder moves one side played. */
export function CoachTally({ reviews, color }: { reviews: (MoveReview | null)[]; color: 'w' | 'b' }) {
  const counts: Record<KidGroup, number> = { super: 0, okay: 0, weak: 0, blunder: 0 };
  reviews.forEach((r) => { if (r && r.color === color) counts[kidGroup(r.classification)]++; });
  if (!Object.values(counts).some(Boolean)) return null;
  return (
    <div className="flex flex-wrap gap-2 mt-3" data-testid="coach-tally">
      {(Object.keys(counts) as KidGroup[]).map((g) => (
        <span key={g} className="inline-flex items-center gap-1.5 rounded-full bg-ink-950 px-3 py-1 text-sm font-bold">
          <span>{KID_GROUP[g].emoji}</span><span className="text-slate-300">{KID_GROUP[g].label}</span><span className="text-slate-50 tabular-nums">{counts[g]}</span>
        </span>
      ))}
    </div>
  );
}

/** "12." or "12..." for a move index (0-based) in a game that starts with White. */
export function moveNumber(index: number): string {
  return `${Math.floor(index / 2) + 1}${index % 2 === 0 ? '.' : '...'}`;
}
