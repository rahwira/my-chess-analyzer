import { useMemo } from 'react';
import { Board } from '../components/Board';
import { ClassBadge, Empty, PageHeader, navigate } from '../components/ui';
import { explainMove, THEME_INFO } from '../lib/coach';
import { CLASS_INFO } from '../lib/review';
import { useData } from './useData';

/** Chess Coach: key moments of a reviewed game, explained from Stockfish's own lines. */
export default function Coach({ id }: { id?: string }) {
  const data = useData();
  const reviewedGames = useMemo(() => (data ? data.games.filter((g) => data.reviews.some((r) => r.gameId === g.id)) : []), [data]);
  if (!data) return <div className="text-slate-400 p-6">Loading…</div>;
  if (reviewedGames.length === 0) {
    return (
      <div>
        <PageHeader title="Chess Coach" subtitle="Simple explanations of your most important moves." />
        <Empty title="No reviewed games yet" action={<a href="#/review" className="btn-primary">Go to Game Review</a>}>
          The coach explains moves using Stockfish's analysis. Run Game Review on a game first.
        </Empty>
      </div>
    );
  }
  const game = reviewedGames.find((g) => g.id === id) ?? reviewedGames[0];
  const review = data.reviews.find((r) => r.gameId === game.id)!;
  const side = game.playerColor;
  const moments = review.moves
    .map((m, idx) => ({ m, idx }))
    .filter(({ m }) => (!side || m.color === side) && ['blunder', 'mistake', 'inaccuracy', 'great'].includes(m.classification))
    .sort((a, b) => b.m.winLoss - a.m.winLoss)
    .slice(0, 8)
    .sort((a, b) => a.idx - b.idx);

  return (
    <div>
      <PageHeader title="Chess Coach" subtitle="Your key moments, explained simply. Every number comes from Stockfish."
        right={
          <select className="input max-w-full" value={game.id} onChange={(e) => navigate(`coach/${e.target.value}`)} aria-label="Choose game">
            {reviewedGames.map((g) => <option key={g.id} value={g.id}>{g.white} vs {g.black} ({g.result})</option>)}
          </select>
        } />

      {!side && <div className="card p-3 mb-4 text-sm text-slate-300">This game isn't marked as yours, so the coach shows moves from <b>both</b> sides. Set “I was White/Black” on the review page to focus on your moves.</div>}

      {data.stats.themes.length > 0 && (
        <div className="card p-4 mb-5">
          <div className="label mb-3">Your top lessons (all reviewed games)</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.stats.themes.slice(0, 3).map((t, i) => (
              <div key={t.theme} className="rounded-xl bg-ink-800 p-3">
                <div className="text-xs text-accent font-bold">LESSON {i + 1} · seen {t.count}×</div>
                <div className="font-semibold text-slate-100 mt-1">{THEME_INFO[t.theme].title}</div>
                <div className="text-sm text-slate-400 mt-1">{THEME_INFO[t.theme].tip}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {moments.length === 0 ? (
        <Empty title="No big moments in this game">No inaccuracies, mistakes, blunders or great moves{side ? ' from your side' : ''}. Nicely played!</Empty>
      ) : (
        <div className="grid md:grid-cols-2 gap-4" data-testid="coach-moments">
          {moments.map(({ m, idx }) => {
            const e = explainMove(m);
            const arrows = m.bestMoveUci ? [{ startSquare: m.bestMoveUci.slice(0, 2), endSquare: m.bestMoveUci.slice(2, 4), color: 'rgba(34,197,94,0.9)' }] : [];
            if (m.uci !== m.bestMoveUci) arrows.push({ startSquare: m.uci.slice(0, 2), endSquare: m.uci.slice(2, 4), color: CLASS_INFO[m.classification].color + 'dd' });
            return (
              <div key={idx} className="card p-4 flex gap-4 flex-col sm:flex-row">
                <div className="w-full sm:w-44 shrink-0">
                  <Board id={`coach-${idx}`} fen={m.fenBefore} boardOrientation={(side ?? m.color) === 'b' ? 'black' : 'white'} allowDragging={false} arrows={arrows} showNotation={false} />
                  <div className="text-[10px] text-slate-500 mt-1">Green = best · coloured = played</div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><ClassBadge c={m.classification} /><span className="font-semibold">{Math.ceil(m.ply / 2)}{m.color === 'w' ? '.' : '...'} {m.san}</span></div>
                  <p className="text-sm text-slate-200 mt-2">{e.headline}</p>
                  {e.details.slice(0, -1).map((d, i) => <p key={i} className="text-xs text-slate-400 mt-1.5">• {d}</p>)}
                  <p className="text-xs text-slate-500 mt-1.5">{e.details[e.details.length - 1]}</p>
                  {e.tip && <p className="text-xs mt-2 rounded-lg bg-accent/10 text-accent-2 px-3 py-2">💡 How to improve: {e.tip}</p>}
                  <a className="text-xs text-accent hover:underline mt-2 inline-block" href={`#/review/${game.id}?ply=${idx + 1}`}>Open in review →</a>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="text-[11px] text-slate-500 mt-6">The coach is rule-based: it reads Stockfish's best lines and counts material with chess.js. It does not use a paid AI service and never invents moves — if Stockfish's line doesn't show a tactic, the coach doesn't mention one.</p>
    </div>
  );
}
