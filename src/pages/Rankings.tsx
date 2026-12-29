import { useCallback, useEffect, useState } from 'react';
import {
  CHESSCOM_CATS, LICHESS_PERFS, TITLE_NAMES, fetchChessComProfile, fetchChessComTop, fetchLichessProfile, fetchLichessTop, flagEmoji,
  type PlayerProfile, type RankRow, type Source,
} from '../lib/rankings';

const REFRESH_MS = 2 * 60 * 1000; // refresh while the page is open

function Initials({ name }: { name: string }) {
  // Coloured initials instead of photos (we don't show pictures of real people).
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const letters = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+|(?=[A-Z])/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || name[0]?.toUpperCase() || '?';
  return <span className="shrink-0 w-9 h-9 rounded-full grid place-items-center text-sm font-extrabold text-ink-950" style={{ background: `hsl(${h} 80% 72%)` }} aria-hidden>{letters}</span>;
}

export default function Rankings() {
  const [source, setSource] = useState<Source>('lichess');
  const [cat, setCat] = useState<string>('blitz');
  const [rows, setRows] = useState<RankRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [selected, setSelected] = useState<RankRow | null>(null);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = source === 'lichess' ? await fetchLichessTop(cat, 100) : await fetchChessComTop(cat);
      setRows(r);
      setUpdated(new Date());
    } catch (e) {
      setError((e as Error).message || 'Could not load the list.');
    } finally {
      setLoading(false);
    }
  }, [source, cat]);

  useEffect(() => { setRows(null); setSelected(null); void load(); const t = setInterval(() => void load(), REFRESH_MS); return () => clearInterval(t); }, [load]);

  const cats = source === 'lichess' ? LICHESS_PERFS : CHESSCOM_CATS;
  const shown = (rows ?? []).filter((r) => !q.trim() || (r.username + ' ' + (r.name ?? '')).toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-50 leading-tight">Top Players</h1>
        <p className="text-sm text-slate-300 mt-1 max-w-3xl">
          Live rankings from Lichess (top 100) and Chess.com (top 50). These are online ratings, updated automatically.
          The official FIDE world ranking is published once a month at <a className="text-accent underline" href="https://ratings.fide.com/" target="_blank" rel="noopener noreferrer">ratings.fide.com</a>.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="inline-flex rounded-full bg-ink-850 border-2 border-ink-700 p-1" role="tablist" aria-label="Source">
          {(['lichess', 'chesscom'] as const).map((s) => (
            <button key={s} role="tab" aria-selected={source === s} data-testid={`src-${s}`}
              onClick={() => { setSource(s); setCat(s === 'lichess' ? 'blitz' : 'live_blitz'); }}
              className={`px-4 py-2 rounded-full text-sm font-bold ${source === s ? 'bg-accent text-ink-950' : 'text-slate-300'}`}>
              {s === 'lichess' ? 'Lichess · Top 100' : 'Chess.com · Top 50'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {cats.map((c) => (
            <button key={c.id} onClick={() => setCat(c.id)} className={`px-3 py-1.5 rounded-full text-sm font-bold border-2 ${cat === c.id ? 'border-accent text-accent' : 'border-ink-700 text-slate-300'}`}>{c.label}</button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4 text-xs text-slate-400">
        <input className="input flex-1 min-w-[180px] !text-sm" placeholder="Search a player…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search a player" />
        <span data-testid="rank-updated">{loading ? 'Updating…' : updated ? `Updated ${updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · refreshes every 2 min` : ''}</span>
        <button className="btn-ghost !py-1.5" onClick={() => void load()} disabled={loading}>↻ Refresh</button>
      </div>

      {error && (
        <div className="card p-4 mb-4 border-coral/60" data-testid="rank-error">
          <p className="text-sm text-slate-100">Could not load the live list: {error}</p>
          <p className="text-xs text-slate-400 mt-1">This list needs an internet connection. It also depends on {source === 'lichess' ? 'lichess.org' : 'chess.com'} being reachable.</p>
          <button className="btn-primary mt-3" onClick={() => void load()}>Try again</button>
        </div>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <div className="card overflow-hidden">
          {!rows && !error && <div className="p-6 text-slate-300 animate-pulse">Loading live rankings…</div>}
          {rows && (
            <ol data-testid="rank-list">
              {shown.map((r) => (
                <li key={r.username}>
                  <button onClick={() => setSelected(r)} className={`w-full flex items-center gap-3 px-3 sm:px-4 py-2.5 text-left border-b border-ink-700/70 hover:bg-ink-800 ${selected?.username === r.username ? 'bg-ink-800' : ''}`} data-player={r.username}>
                    <span className={`w-8 text-right font-display font-extrabold tabular-nums ${r.rank <= 3 ? 'text-accent text-lg' : 'text-slate-400'}`}>{r.rank}</span>
                    <Initials name={r.name ?? r.username} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        {r.title && <span className="rounded px-1.5 text-[11px] font-extrabold bg-coral text-ink-950" title={TITLE_NAMES[r.title] ?? r.title}>{r.title}</span>}
                        <span className="font-bold text-slate-50 truncate">{r.name ?? r.username}</span>
                        {r.country && <span aria-label={r.country}>{flagEmoji(r.country)}</span>}
                      </span>
                      {r.name && <span className="block text-xs text-slate-400 truncate">@{r.username}</span>}
                    </span>
                    <span className="text-right">
                      <span className="block font-display text-lg font-extrabold text-slate-50 tabular-nums">{r.rating}</span>
                      {r.change !== undefined && r.change !== 0 && <span className={`block text-[11px] font-bold ${r.change > 0 ? 'text-mint' : 'text-coral'}`}>{r.change > 0 ? '▲' : '▼'} {Math.abs(r.change)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="lg:sticky lg:top-6">
          {selected ? <ProfileCard key={selected.username} row={selected} source={source} cat={cat} onClose={() => setSelected(null)} /> : (
            <div className="card p-5 text-sm text-slate-300 hidden lg:block">Tap a player to see their profile: name, title, country, ratings and results.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileCard({ row, source, cat, onClose }: { row: RankRow; source: Source; cat: string; onClose: () => void }) {
  const [p, setP] = useState<PlayerProfile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const statsKey = CHESSCOM_CATS.find((c) => c.id === cat)?.stats ?? 'chess_blitz';
    (source === 'lichess' ? fetchLichessProfile(row.username) : fetchChessComProfile(row.username, statsKey))
      .then((x) => { if (alive) setP(x); })
      .catch((e) => { if (alive) setErr((e as Error).message); });
    return () => { alive = false; };
  }, [row.username, source, cat]);

  const total = p?.record ? p.record.win + p.record.draw + p.record.loss : 0;
  const pct = (n: number) => (total ? Math.round((100 * n) / total) : 0);
  return (
    <div className="card p-5 fixed inset-x-3 bottom-20 top-auto max-h-[75vh] overflow-y-auto z-30 lg:static lg:max-h-none shadow-[0_10px_40px_rgb(0_0_0/0.5)] lg:shadow-none" data-testid="player-profile">
      <div className="flex items-start gap-3">
        <Initials name={p?.name ?? row.name ?? row.username} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-xl font-extrabold text-slate-50 leading-tight">{p?.name ?? row.name ?? row.username}</div>
          <div className="text-xs text-slate-400">@{row.username} · #{row.rank} · {row.rating}</div>
        </div>
        <button className="btn-ghost !px-2.5 !py-1" onClick={onClose} aria-label="Close profile">✕</button>
      </div>
      {!p && !err && <p className="text-sm text-slate-300 mt-4 animate-pulse">Loading profile…</p>}
      {err && <p className="text-sm text-coral mt-4">Could not load the profile: {err}</p>}
      {p && (
        <div className="mt-4 space-y-3 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            {(p.title ?? row.title) && <><dt className="text-slate-400">Title</dt><dd className="font-bold text-slate-100">{TITLE_NAMES[(p.title ?? row.title)!] ?? p.title ?? row.title}</dd></>}
            {(p.country ?? row.country) && <><dt className="text-slate-400">Country</dt><dd className="text-slate-100">{flagEmoji(p.country ?? row.country)} {p.country ?? row.country}</dd></>}
            {p.location && <><dt className="text-slate-400">Location</dt><dd className="text-slate-100">{p.location}</dd></>}
            {p.fideRating && <><dt className="text-slate-400">FIDE rating</dt><dd className="text-slate-100">{p.fideRating} <span className="text-slate-500">(as listed on the profile)</span></dd></>}
            {p.joined && <><dt className="text-slate-400">Joined</dt><dd className="text-slate-100">{new Date(p.joined).toLocaleDateString()}</dd></>}
          </dl>
          {p.ratings.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {p.ratings.map((r) => <span key={r.label} className="rounded-full bg-ink-950 px-3 py-1 font-bold"><span className="text-slate-400">{r.label}</span> <span className="text-slate-50 tabular-nums">{r.rating}</span></span>)}
            </div>
          )}
          {p.record && total > 0 && (
            <div>
              <div className="text-xs text-slate-400 mb-1">{p.record.label}: {total.toLocaleString()} games</div>
              <div className="flex h-3 rounded-full overflow-hidden" aria-label={`Wins ${pct(p.record.win)}%, draws ${pct(p.record.draw)}%, losses ${pct(p.record.loss)}%`}>
                <span style={{ width: `${pct(p.record.win)}%` }} className="bg-mint" /><span style={{ width: `${pct(p.record.draw)}%` }} className="bg-slate-400" /><span style={{ width: `${pct(p.record.loss)}%` }} className="bg-coral" />
              </div>
              <div className="flex justify-between text-xs mt-1 font-bold"><span className="text-mint">Wins {pct(p.record.win)}%</span><span className="text-slate-300">Draws {pct(p.record.draw)}%</span><span className="text-coral">Losses {pct(p.record.loss)}%</span></div>
            </div>
          )}
          {p.bio && <div><div className="text-xs text-slate-400 mb-1">About (written by the player)</div><p className="whitespace-pre-line text-slate-200 line-clamp-6">{p.bio}</p></div>}
          <a className="btn-primary w-full" href={p.url} target="_blank" rel="noopener noreferrer">Open full profile on {source === 'lichess' ? 'Lichess' : 'Chess.com'} ↗</a>
          <p className="text-[11px] text-slate-500">Information comes live from {source === 'lichess' ? 'Lichess' : 'Chess.com'}. Photos are not shown in this app; you can see them on the full profile.</p>
        </div>
      )}
    </div>
  );
}
