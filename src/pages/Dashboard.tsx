import { useMemo, useState } from 'react';
import { StatCard, ClassBadge, useApp } from '../components/ui';
import { Pip, PipSays } from '../components/Pip';
import { learnedTricks } from '../lib/trickProgress';
import { earnedStickers, FACTS, STICKERS } from '../lib/stickers';
import { CLASS_INFO, CLASS_ORDER } from '../lib/review';
import { THEME_INFO } from '../lib/coach';
import { outcomeFor } from '../lib/stats';
import { useData } from './useData';

export default function Dashboard() {
  const data = useData();
  const { settings, updateSettings } = useApp();
  if (!data) return <div className="text-slate-400 p-6">Loading…</div>;
  const { games, stats } = data;
  const totalMoves = CLASS_ORDER.reduce((s, c) => s + stats.moveCounts[c], 0);

  return (
    <div>
      <Hero name={settings.playerName} hasGames={games.length > 0} wins={stats.wins} />
      <StickerBook earned={earnedStickers(data.games, data.reviews, learnedTricks().length)} />

      {games.length === 0 ? (
        <div className="card p-6 text-center">
          <h3 className="text-xl font-bold text-slate-50">No games yet</h3>
          <p className="text-sm text-slate-300 mt-1">Play a game against Stockfish or import a PGN. Your statistics will appear here — nothing is made up.</p>
          <div className="flex gap-2 justify-center mt-3"><a href="#/play" className="btn-primary">Play your first game</a><a href="#/review" className="btn-ghost">Import a PGN</a></div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-testid="stat-cards">
            <StatCard label="Total games" value={stats.totalGames} sub={`${stats.myGames} where you played`} />
            <StatCard label="Wins / Losses / Draws" value={<span><span className="text-accent">{stats.wins}</span> / <span className="text-red-400">{stats.losses}</span> / <span className="text-slate-300">{stats.draws}</span></span>} sub={stats.unfinished ? `${stats.unfinished} unfinished` : 'from your side of the board'} />
            <StatCard label="Average accuracy" value={stats.avgAccuracy !== null ? stats.avgAccuracy.toFixed(1) : '—'} sub={stats.avgAccuracy !== null ? `over ${stats.reviewedMyGames} reviewed game${stats.reviewedMyGames > 1 ? 's' : ''} · Lichess formula` : 'Review a game to see this'} />
            <StatCard label="Reviewed games" value={stats.reviewedMyGames} sub={`${totalMoves} of your moves checked`} />
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="card p-4">
              <div className="label mb-3">Your move quality</div>
              {totalMoves === 0 ? <p className="text-sm text-slate-400">Review one of your games to see how good your moves are.</p> : (
                <div className="space-y-2" data-testid="move-quality">
                  {CLASS_ORDER.map((c) => {
                    const v = stats.moveCounts[c];
                    const pct = (100 * v) / totalMoves;
                    return (
                      <div key={c} className="flex items-center gap-3 text-sm">
                        <span className="w-28 flex items-center gap-2"><ClassBadge c={c} small />{CLASS_INFO[c].label}</span>
                        <div className="flex-1 h-2.5 bg-ink-950 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: CLASS_INFO[c].color }} /></div>
                        <span className="w-16 text-right tabular-nums text-slate-300">{v} <span className="text-slate-500 text-xs">{pct.toFixed(0)}%</span></span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card p-4">
              <div className="label mb-3">Common mistakes</div>
              {stats.themes.length === 0 ? <p className="text-sm text-slate-400">{stats.reviewedMyGames ? 'No inaccuracies, mistakes or blunders found yet — great job!' : 'Review your games to find patterns in your mistakes.'}</p> : (
                <ul className="space-y-3">
                  {stats.themes.slice(0, 4).map((t) => (
                    <li key={t.theme} className="flex gap-3">
                      <span className="shrink-0 w-9 h-9 rounded-xl bg-orange-500/15 text-orange-300 font-bold flex items-center justify-center">{t.count}</span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-100">{THEME_INFO[t.theme].title}</div>
                        <div className="text-xs text-slate-400">{THEME_INFO[t.theme].tip}</div>
                        {t.example && <a className="text-xs text-accent hover:underline" href={`#/review/${t.example.gameId}?ply=${gamePly(data, t.example.gameId, t.example.ply)}`}>See example: {t.example.san}</a>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-[1fr_340px] gap-5">
            <div className="card overflow-hidden">
              <div className="px-4 py-3 border-b border-ink-700 flex justify-between"><span className="label">Recent games</span><a href="#/review" className="text-xs text-accent">All games →</a></div>
              <ul className="divide-y divide-ink-700">
                {games.slice(0, 6).map((g) => {
                  const o = outcomeFor(g);
                  return (
                    <li key={g.id}>
                      <a href={`#/review/${g.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-ink-800">
                        <span className={`w-12 text-center text-xs font-bold rounded-md py-1 ${o === 'win' ? 'bg-accent/20 text-accent' : o === 'loss' ? 'bg-red-500/15 text-red-300' : 'bg-ink-700 text-slate-300'}`}>{o ? o.toUpperCase().slice(0, 4) : g.result}</span>
                        <span className="text-sm text-slate-100 truncate flex-1">{g.white} vs {g.black}</span>
                        <span className="text-xs text-slate-500">{new Date(g.createdAt).toLocaleDateString()}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="card p-4">
              <div className="label mb-3">Performance trend</div>
              {stats.trend.length < 2 ? <p className="text-sm text-slate-400">Review at least 2 of your games to see a trend.</p> : (
                <TrendSummary trend={stats.trend} />
              )}
              <a href="#/progress" className="btn-ghost w-full mt-4">Open My Progress</a>
            </div>
          </div>
        </div>
      )}

      <div className="card p-4 mt-5">
        <div className="label mb-3">Settings</div>
        <div className="grid sm:grid-cols-4 gap-3">
          <label className="text-xs text-slate-400">Piece style
            <select className="input w-full mt-1" value={settings.pieceStyle} onChange={(e) => updateSettings({ pieceStyle: e.target.value as '3d' | 'classic' })} data-testid="piece-style">
              <option value="3d">3D toy pieces</option>
              <option value="classic">Classic flat pieces</option>
            </select>
          </label>
          <label className="text-xs text-slate-400">Your name (used to find you in imported PGNs)
            <input className="input w-full mt-1" value={settings.playerName} onChange={(e) => updateSettings({ playerName: e.target.value })} />
          </label>
          <label className="text-xs text-slate-400">Game Review depth
            <select className="input w-full mt-1" value={settings.reviewDepth} onChange={(e) => updateSettings({ reviewDepth: Number(e.target.value) })}>
              {[8, 10, 12, 14, 16, 18].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Live analysis depth
            <select className="input w-full mt-1" value={settings.liveDepth} onChange={(e) => updateSettings({ liveDepth: Number(e.target.value) })}>
              {[10, 12, 14, 16, 18, 20, 22, 24].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}

function Hero({ name, hasGames, wins }: { name: string; hasGames: boolean; wins: number }) {
  const [fact, setFact] = useState(() => Math.floor(Math.random() * FACTS.length));
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    return h < 11 ? 'Good morning' : h < 15 ? 'Good afternoon' : h < 19 ? 'Good evening' : 'Hello, night owl';
  }, []);
  return (
    <section className="relative overflow-hidden rounded-[28px] bg-accent text-ink-950 p-5 md:p-7 mb-5 shadow-[0_6px_0_var(--color-sunshade)]">
      {/* checkerboard corner, drawn with CSS */}
      <div aria-hidden className="absolute -right-8 -top-8 w-28 h-28 md:w-48 md:h-48 opacity-15 md:opacity-20 rotate-12"
        style={{ backgroundImage: 'conic-gradient(#131a42 25%, transparent 0 50%, #131a42 0 75%, transparent 0)', backgroundSize: '48px 48px' }} />
      <div className="relative grid md:grid-cols-[auto_1fr] gap-4 md:gap-6 items-center">
        <div className="hidden md:block"><Pip mood={hasGames ? 'happy' : 'wow'} size={120} bob /></div>
        <div>
          <p className="font-bold text-ink-950/70">{greeting}!</p>
          <h1 className="text-4xl md:text-5xl font-extrabold leading-[1.02]">Hi, {name || 'player'}!</h1>
          <p className="mt-2 text-[17px] font-semibold max-w-xl">
            {!hasGames ? "I'm Pip, your chess buddy. Let's play your very first game!" : wins === 0 ? 'Ready for another game? Your first win is coming!' : `You have ${wins} win${wins > 1 ? 's' : ''} so far. Let's go for more!`}
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <a href="#/play" className="btn bg-ink-950 text-accent text-base px-6 py-2.5 shadow-[0_3px_0_#000] hover:brightness-125" data-testid="hero-play">♟️ Play now</a>
            <a href="#/online" className="btn bg-white/70 text-ink-950 shadow-[0_3px_0_rgb(0_0_0/0.25)] hover:bg-white">🤝 Play a friend</a>
            <a href="#/review" className="btn bg-white/70 text-ink-950 shadow-[0_3px_0_rgb(0_0_0/0.25)] hover:bg-white">Import PGN</a>
          </div>
        </div>
      </div>
      <div className="relative mt-5 md:mt-6">
        <div className="md:hidden"><PipSays mood="wow" size={52} testid="fun-fact">Did you know? {FACTS[fact]}</PipSays></div>
        <div className="hidden md:flex items-start gap-3 bg-white/60 rounded-2xl px-4 py-3" data-testid="fun-fact-desktop">
          <span className="font-display text-lg font-extrabold shrink-0">Did you know?</span>
          <span className="text-[15px] font-semibold flex-1">{FACTS[fact]}</span>
          <button className="text-sm font-bold underline shrink-0" onClick={() => setFact((f) => (f + 1) % FACTS.length)}>Another one</button>
        </div>
      </div>
    </section>
  );
}

function StickerBook({ earned }: { earned: Set<string> }) {
  const n = STICKERS.filter((s) => earned.has(s.id)).length;
  return (
    <section className="card p-4 md:p-5 mb-5" data-testid="sticker-book">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-2xl font-extrabold text-slate-50">Sticker book</h2>
        <span className="text-sm font-bold text-accent">{n} of {STICKERS.length} collected</span>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-13 gap-3">
        {STICKERS.map((s) => {
          const got = earned.has(s.id);
          return (
            <div key={s.id} className="flex flex-col items-center text-center gap-1" title={got ? s.title : `Locked: ${s.how}`}>
              <div className={`w-14 h-14 rounded-full grid place-items-center text-[28px] border-[3px] ${got ? 'border-white shadow-[0_3px_0_rgb(0_0_0/0.3)] -rotate-6' : 'border-dashed border-ink-600 bg-ink-950 grayscale opacity-40'}`}
                style={got ? { background: s.color } : undefined} aria-label={got ? s.title : `Locked sticker: ${s.how}`} role="img">
                {got ? s.art : '?'}
              </div>
              <span className={`text-[11px] leading-tight font-bold ${got ? 'text-slate-100' : 'text-slate-400'}`}>{got ? s.title : s.how}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function gamePly(data: NonNullable<ReturnType<typeof useData>>, gameId: string, ply: number): number {
  // Convert the move's ply number into the index used by the review page.
  const r = data.reviews.find((x) => x.gameId === gameId);
  const idx = r ? r.moves.findIndex((m) => m.ply === ply) : -1;
  return idx >= 0 ? idx + 1 : 0;
}

function TrendSummary({ trend }: { trend: { accuracy: number; blunders: number }[] }) {
  const half = Math.floor(trend.length / 2);
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const early = trend.slice(0, half), late = trend.slice(half);
  const accDiff = avg(late.map((t) => t.accuracy)) - avg(early.map((t) => t.accuracy));
  const blDiff = avg(late.map((t) => t.blunders)) - avg(early.map((t) => t.blunders));
  return (
    <div className="space-y-2 text-sm">
      <div className="flex justify-between"><span className="text-slate-400">Accuracy (recent vs older)</span><span className={accDiff >= 0 ? 'text-accent font-semibold' : 'text-red-300 font-semibold'}>{accDiff >= 0 ? '▲' : '▼'} {Math.abs(accDiff).toFixed(1)}</span></div>
      <div className="flex justify-between"><span className="text-slate-400">Blunders per game</span><span className={blDiff <= 0 ? 'text-accent font-semibold' : 'text-red-300 font-semibold'}>{blDiff <= 0 ? '▼' : '▲'} {Math.abs(blDiff).toFixed(1)}</span></div>
      <p className="text-[11px] text-slate-500">Compares your newer half of reviewed games with the older half ({trend.length} games).</p>
    </div>
  );
}
