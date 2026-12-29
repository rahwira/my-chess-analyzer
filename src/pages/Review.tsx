import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Board, EvalBar, type Arrow } from '../components/Board';
import { EvalGraph } from '../components/EvalGraph';
import { EngineLinesPanel, useLiveAnalysis } from '../components/EngineLines';
import { ClassBadge, Empty, PageHeader, downloadText, navigate, useApp } from '../components/ui';
import { deleteGame, getGame, getReview, listGames, listReviews, newId, saveGame, saveReview, type StoredGame } from '../lib/db';
import { CancelledError, getEngine } from '../lib/engine';
import { parsePgn, splitPgn, type ParsedGame } from '../lib/pgn';
import { CLASS_INFO, CLASS_ORDER, reviewGame, type GameReview } from '../lib/review';
import { explainMove } from '../lib/coach';
import { formatScore } from '../lib/uci';
import { PipSays, type PipMood } from '../components/Pip';
import { confetti, play } from '../lib/fx';

export default function Review({ id, ply }: { id?: string; ply?: string | null }) {
  if (!id) return <Library />;
  return <GameView key={id} id={id} initialPly={ply ? Number(ply) : null} />;
}

// =====================================================================================
// Library: list of saved games + PGN import
// =====================================================================================
function Library() {
  const { dataVersion, bumpData, toast, settings } = useApp();
  const [games, setGames] = useState<StoredGame[] | null>(null);
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());
  const [text, setText] = useState('');
  const [side, setSide] = useState<'auto' | 'w' | 'b' | 'none'>('auto');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([listGames(), listReviews()]).then(([g, r]) => { setGames(g); setReviewed(new Set(r.map((x) => x.gameId))); });
  }, [dataVersion]);

  async function importPgn(raw: string) {
    const chunks = splitPgn(raw);
    if (chunks.length === 0) { toast('No PGN found. Paste a game or choose a .pgn file.', 'err'); return; }
    setBusy(true);
    let ok = 0;
    const errors: string[] = [];
    let lastId = '';
    for (const [i, chunk] of chunks.entries()) {
      try {
        const g = parsePgn(chunk);
        if (g.moves.length === 0) throw new Error('game has no moves');
        const me = (settings.playerName || '').trim().toLowerCase();
        let playerColor: 'w' | 'b' | null = side === 'w' ? 'w' : side === 'b' ? 'b' : null;
        if (side === 'auto' && me) {
          if ((g.headers.White ?? '').toLowerCase() === me) playerColor = 'w';
          else if ((g.headers.Black ?? '').toLowerCase() === me) playerColor = 'b';
        }
        const id = newId();
        await saveGame({
          id, createdAt: Date.now() + i, source: 'import', headers: g.headers, pgn: g.pgn,
          white: g.headers.White ?? '?', black: g.headers.Black ?? '?', result: g.headers.Result ?? '*',
          date: g.headers.Date ?? '', moveCount: g.moves.length, playerColor, termination: g.headers.Termination,
        });
        ok++;
        lastId = id;
      } catch (e) {
        errors.push(`Game ${i + 1}: ${(e as Error).message}`);
      }
    }
    setBusy(false);
    bumpData();
    if (ok) toast(`Imported ${ok} game${ok > 1 ? 's' : ''}.${errors.length ? ` ${errors.length} failed.` : ''}`);
    if (errors.length) toast(errors.slice(0, 3).join(' · '), 'err');
    if (ok) setText('');
    if (ok === 1 && chunks.length === 1) navigate(`review/${lastId}`);
  }

  return (
    <div>
      <PageHeader title="Game Review" subtitle="Import a PGN or pick a saved game. Stockfish checks every move." right={<a className="btn-ghost" href="#/analyze">Analysis board (FEN)</a>} />
      <div className="grid lg:grid-cols-[1fr_380px] gap-5 items-start">
        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-ink-700 label">Saved games {games ? `(${games.length})` : ''}</div>
          {games === null ? <div className="p-6 text-slate-400">Loading…</div> : games.length === 0 ? (
            <div className="p-4"><Empty title="No games yet" action={<a href="#/play" className="btn-primary">Play a game</a>}>Play a game against Stockfish or import a PGN on the right.</Empty></div>
          ) : (
            <ul className="divide-y divide-ink-700" data-testid="game-list">
              {games.map((g) => (
                <li key={g.id}>
                  <a href={`#/review/${g.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-ink-800">
                    <span className={`w-14 text-center text-xs font-bold rounded-md py-1 ${g.result === '1-0' ? 'bg-slate-100 text-ink-900' : g.result === '0-1' ? 'bg-ink-950 ring-1 ring-ink-600' : 'bg-ink-700'}`}>{g.result}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-100 truncate">{g.white} vs {g.black}</div>
                      <div className="text-xs text-slate-500">{g.date || new Date(g.createdAt).toLocaleDateString()} · {Math.ceil(g.moveCount / 2)} moves · {g.source === 'play' ? 'vs Stockfish' : g.source === 'online' ? 'online vs friend' : 'imported'}{g.playerColor ? ` · you: ${g.playerColor === 'w' ? 'White' : 'Black'}` : ''}</div>
                    </div>
                    {reviewed.has(g.id) ? <span className="text-xs text-accent">Reviewed ✓</span> : <span className="text-xs text-slate-500">Not reviewed</span>}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-4 space-y-3">
          <div className="label">Import PGN</div>
          <textarea className="input w-full h-44 font-mono text-xs" placeholder={'[White "Me"]\n[Black "Friend"]\n\n1. e4 e5 2. Nf3 Nc6 ...'} value={text} onChange={(e) => setText(e.target.value)} data-testid="pgn-input" />
          <div className="flex gap-2 items-center">
            <label className="text-xs text-slate-400 shrink-0">I played as</label>
            <select className="input flex-1" value={side} onChange={(e) => setSide(e.target.value as typeof side)}>
              <option value="auto">Auto (match my name “{settings.playerName}”)</option>
              <option value="w">White</option>
              <option value="b">Black</option>
              <option value="none">Not my game</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={busy || !text.trim()} onClick={() => importPgn(text)} data-testid="import-btn">Import</button>
            <button className="btn-ghost" onClick={() => fileRef.current?.click()}>Open .pgn file</button>
            <input ref={fileRef} type="file" accept=".pgn,text/plain,application/x-chess-pgn" className="hidden"
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) await importPgn(await f.text()); e.target.value = ''; }} />
          </div>
          <p className="text-xs text-slate-500">Files with many games are supported. The original PGN text is kept exactly, so exporting gives back what you imported.</p>
        </div>
      </div>
    </div>
  );
}

// =====================================================================================
// One game: board, navigation, review
// =====================================================================================
function GameView({ id, initialPly }: { id: string; initialPly: number | null }) {
  const { settings, updateSettings, toast, bumpData } = useApp();
  const [game, setGame] = useState<StoredGame | null | undefined>(undefined);
  const [parsed, setParsed] = useState<ParsedGame | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [review, setReview] = useState<GameReview | null>(null);
  const [cur, setCur] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number; phase: 'analyse' | 'verify' } | null>(null);
  const [live, setLive] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    (async () => {
      const g = await getGame(id);
      setGame(g ?? null);
      if (!g) return;
      try {
        const p = parsePgn(g.pgn);
        setParsed(p);
        setFlipped(g.playerColor === 'b');
        setCur(initialPly !== null && !Number.isNaN(initialPly) ? Math.max(0, Math.min(p.moves.length, initialPly)) : 0);
      } catch (e) { setParseError((e as Error).message); }
      setReview((await getReview(id)) ?? null);
    })();
    return () => { getEngine('review').cancelAll(); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = parsed?.moves.length ?? 0;
  // Jump when a link with ?ply= is opened while this game is already shown.
  useEffect(() => {
    if (parsed && initialPly !== null && !Number.isNaN(initialPly)) setCur(Math.max(0, Math.min(parsed.moves.length, initialPly)));
  }, [initialPly, parsed]);
  const go = useCallback((i: number) => setCur(Math.max(0, Math.min(n, i))), [n]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
      if (e.key === 'ArrowRight') { e.preventDefault(); setCur((c) => Math.min(n, c + 1)); }
      if (e.key === 'Home') setCur(0);
      if (e.key === 'End') setCur(n);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [n]);

  const fen = parsed ? (cur === 0 ? parsed.startFen : parsed.moves[cur - 1].fenAfter) : new Chess().fen();
  const liveState = useLiveAnalysis(fen, live && !progress, settings.liveDepth, settings.multiPv);

  async function runReview() {
    if (!parsed || !game) return;
    setLive(false);
    setProgress({ done: 0, total: n + 1, phase: 'analyse' });
    try {
      const r = await reviewGame(getEngine('review'), game.id, parsed, settings.reviewDepth, (done, total, phase) => setProgress({ done, total, phase }));
      await saveReview(r);
      setReview(r);
      bumpData();
      toast('Review finished!');
      const side = game.playerColor;
      if (side && r.moves.some((m) => m.color === side) && r.summary[side].counts.blunder === 0) { confetti(80); play('sticker'); }
    } catch (e) {
      if (e instanceof CancelledError) toast('Review cancelled.');
      else toast('Review failed: ' + (e as Error).message, 'err');
    } finally {
      setProgress(null);
    }
  }

  async function setPlayerColor(c: 'w' | 'b' | null) {
    if (!game) return;
    const g = { ...game, playerColor: c };
    await saveGame(g);
    setGame(g);
    bumpData();
  }

  function exportAnnotated() {
    if (!parsed || !review || !game) return;
    const c = new Chess(parsed.startFen);
    for (const [k, v] of Object.entries(parsed.headers)) c.setHeader(k, v);
    c.setHeader('Annotator', `My Chess Analyzer (${review.engine}, depth ${review.depth})`);
    for (const m of review.moves) {
      c.move(m.san);
      const sc = m.evalAfter;
      const evalTag = sc.type === 'mate' ? (Math.abs(sc.value) < 1 ? '' : `[%eval #${sc.value}]`) : `[%eval ${(sc.value / 100).toFixed(2)}]`;
      const note = ['best', 'great'].includes(m.classification) ? CLASS_INFO[m.classification].label : `${CLASS_INFO[m.classification].label}. Best was ${m.bestMoveSan}`;
      c.setComment(`${evalTag} ${note}`.trim());
    }
    downloadText(`${safeName(game)}-analysis.pgn`, c.pgn());
  }

  if (game === undefined) return <div className="text-slate-400 p-6">Loading…</div>;
  if (game === null) return <Empty title="Game not found" action={<a className="btn-primary" href="#/review">Back to games</a>}>It may have been deleted.</Empty>;
  if (parseError || !parsed) return <Empty title="This PGN could not be read" action={<a className="btn-primary" href="#/review">Back</a>}>{parseError}</Empty>;

  const mv = cur > 0 ? parsed.moves[cur - 1] : null;
  const mr = review && cur > 0 ? review.moves[cur - 1] : null;
  const expl = mr ? explainMove(mr) : null;

  // Board decoration
  const arrows: Arrow[] = [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (mv) {
    const color = mr ? CLASS_INFO[mr.classification].color : '#ffc93c';
    squareStyles[mv.uci.slice(0, 2)] = { background: color + '66' };
    squareStyles[mv.uci.slice(2, 4)] = { background: color + 'aa' };
  }
  if (mr && mr.bestMoveUci && mr.bestMoveUci !== mr.uci) arrows.push({ startSquare: mr.bestMoveUci.slice(0, 2), endSquare: mr.bestMoveUci.slice(2, 4), color: 'rgba(34,197,94,0.85)' });
  if (live && liveState.lines[0]?.pv[0]) {
    const u = liveState.lines[0].pv[0];
    arrows.push({ startSquare: u.slice(0, 2), endSquare: u.slice(2, 4), color: 'rgba(56,189,248,0.8)' });
  }
  const barScore = live && liveState.lines[0] ? liveState.lines[0].score : review ? review.positions[cur]?.score ?? null : null;

  const pairs: { no: number; w?: number; b?: number }[] = [];
  parsed.moves.forEach((m, i) => {
    const no = Math.ceil(m.ply / 2);
    if (m.color === 'w' || pairs.length === 0) pairs.push({ no });
    pairs[pairs.length - 1][m.color] = i + 1;
  });

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <a href="#/review" className="btn-ghost !px-3" aria-label="Back to games">←</a>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg md:text-2xl font-bold text-slate-50 truncate">{game.white} <span className="text-slate-500">vs</span> {game.black}</h1>
          <div className="text-xs text-slate-400">{game.result} · {game.date} {parsed.headers.Event ? `· ${parsed.headers.Event}` : ''}</div>
        </div>
        <select className="input" value={game.playerColor ?? ''} onChange={(e) => setPlayerColor((e.target.value || null) as 'w' | 'b' | null)} aria-label="Which side did you play">
          <option value="">Not my game</option>
          <option value="w">I was White</option>
          <option value="b">I was Black</option>
        </select>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        {/* Board column */}
        <div className="min-w-0">
          <div className="mx-auto w-full max-w-[min(100%,calc(100vh-230px))] flex gap-2">
            <EvalBar score={barScore} flipped={flipped} loading={live && liveState.running} />
            <div className="flex-1 min-w-0">
              <Board id="review-board" fen={fen} boardOrientation={flipped ? 'black' : 'white'} allowDragging={false} arrows={arrows} squareStyles={squareStyles} />
            </div>
          </div>
          <div className="mx-auto w-full max-w-[min(100%,calc(100vh-230px))] grid grid-cols-5 gap-2 mt-3">
            <button className="btn-ghost" onClick={() => go(0)} aria-label="First move">⏮</button>
            <button className="btn-ghost" onClick={() => go(cur - 1)} aria-label="Previous move" data-testid="prev">◀</button>
            <button className="btn-ghost" onClick={() => go(cur + 1)} aria-label="Next move" data-testid="next">▶</button>
            <button className="btn-ghost" onClick={() => go(n)} aria-label="Last move">⏭</button>
            <button className="btn-ghost" onClick={() => setFlipped((f) => !f)} aria-label="Flip board">⇅</button>
          </div>
          {review && <div className="card p-3 mt-4"><EvalGraph review={review} current={cur} onSelect={go} /></div>}
        </div>

        {/* Side panel */}
        <div className="flex flex-col gap-4 min-w-0">
          {/* Review controls */}
          <div className="card p-4">
            {progress ? (
              <div data-testid="review-progress">
                <div className="flex justify-between text-sm mb-2"><span>{progress.phase === 'analyse' ? 'Stockfish is checking every move…' : 'Double-checking mistakes deeper…'}</span><span className="tabular-nums">{progress.done}/{progress.total}</span></div>
                <div className="h-2 bg-ink-950 rounded-full overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${(100 * progress.done) / progress.total}%` }} /></div>
                <button className="btn-danger w-full mt-3" onClick={() => getEngine('review').cancelAll()}>Cancel</button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 items-center">
                <button className="btn-primary flex-1" onClick={runReview} data-testid="run-review">{review ? 'Re-run review' : 'Run Game Review'}</button>
                <label className="text-xs text-slate-400">Depth
                  <select className="input ml-2 !py-1.5" value={settings.reviewDepth} onChange={(e) => updateSettings({ reviewDepth: Number(e.target.value) })}>
                    {[8, 10, 12, 14, 16, 18].map((d) => <option key={d} value={d}>{d}{d === 12 ? ' (default)' : d >= 16 ? ' (slow)' : ''}</option>)}
                  </select>
                </label>
              </div>
            )}
            {review && !progress && <div className="text-[11px] text-slate-500 mt-2">Reviewed with {review.engine} at depth {review.depth}{review.verifyDepth ? `; mistakes & blunders re-checked at depth ${review.verifyDepth}` : ''}.</div>}
          </div>

          {/* Summary */}
          {review && cur === 0 && <SummaryCard review={review} white={game.white} black={game.black} you={game.playerColor} />}

          {/* Current move */}
          {mv && (
            <div className="card p-4" data-testid="move-card">
              <div className="flex items-center gap-2 mb-2">
                {mr && <ClassBadge c={mr.classification} />}
                <div className="font-semibold text-slate-50">{Math.ceil(mv.ply / 2)}{mv.color === 'w' ? '.' : '...'} {mv.san}{mr && <span className="ml-2 text-sm" style={{ color: CLASS_INFO[mr.classification].color }}>{CLASS_INFO[mr.classification].label}</span>}</div>
              </div>
              {!mr && <div className="text-sm text-slate-400">Run Game Review to see how good this move was.</div>}
              {mr && expl && (
                <>
                  <p className="text-sm text-slate-200">{expl.headline}</p>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs mt-3">
                    <dt className="text-slate-500">Played</dt><dd className="font-mono">{mr.san}</dd>
                    <dt className="text-slate-500">Best</dt><dd className="font-mono text-green-400">{mr.bestMoveSan ?? '—'}</dd>
                    <dt className="text-slate-500">Eval before → after</dt><dd className="font-mono">{formatScore(mr.evalBefore)} → {formatScore(mr.evalAfter)}</dd>
                    <dt className="text-slate-500">Win chance lost</dt><dd className="font-mono">{mr.winLoss.toFixed(1)}%{mr.cpLoss !== null ? ` (${mr.cpLoss} cp)` : ''}</dd>
                  </dl>
                  {mr.bestLineSan.length > 0 && <div className="text-xs mt-3"><span className="text-slate-500">Best continuation: </span><span className="font-mono text-slate-300">{mr.bestLineSan.join(' ')}</span></div>}
                  {expl.details.slice(0, -1).filter((d) => !d.startsWith('Best continuation')).map((d, i) => <p key={i} className="text-xs text-slate-300 mt-2">• {d}</p>)}
                  {expl.tip && <p className="text-xs mt-3 rounded-lg bg-accent/10 text-accent-2 px-3 py-2">💡 {expl.tip}</p>}
                </>
              )}
            </div>
          )}

          {/* Live engine */}
          <div className="card p-3 flex items-center justify-between">
            <span className="text-sm">Live engine lines</span>
            <button className={`relative w-11 h-6 rounded-full transition ${live ? 'bg-accent' : 'bg-ink-600'}`} onClick={() => setLive((v) => !v)} aria-pressed={live} aria-label="Toggle live engine" data-testid="live-toggle" disabled={!!progress}>
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${live ? 'left-5.5' : 'left-0.5'}`} />
            </button>
          </div>
          {live && <EngineLinesPanel fen={fen} live={liveState} />}

          {/* Move list */}
          <div className="card p-3">
            <div className="label mb-2 px-1">Moves</div>
            <div className="max-h-72 overflow-y-auto scroll-thin text-sm" data-testid="review-moves">
              <button className={`w-full text-left px-2 py-1 rounded ${cur === 0 ? 'bg-accent/20 text-accent' : 'text-slate-400 hover:bg-ink-800'}`} onClick={() => go(0)}>Start position</button>
              {pairs.map((p) => (
                <div key={p.no} className="grid grid-cols-[2.25rem_1fr_1fr] gap-1 items-center">
                  <span className="text-slate-500 text-xs pl-1">{p.no}.</span>
                  {(['w', 'b'] as const).map((c) => {
                    const idx = p[c];
                    if (!idx) return <span key={c} />;
                    const r = review?.moves[idx - 1];
                    return (
                      <button key={c} onClick={() => go(idx)} className={`flex items-center gap-1.5 px-2 py-1 rounded font-mono text-left ${cur === idx ? 'bg-accent/20 text-accent' : 'hover:bg-ink-800'}`}>
                        {r && <ClassBadge c={r.classification} small />}{parsed.moves[idx - 1].san}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost flex-1" onClick={() => downloadText(`${safeName(game)}.pgn`, game.pgn)}>Export PGN</button>
            <button className="btn-ghost flex-1" onClick={() => navigator.clipboard?.writeText(game.pgn).then(() => toast('PGN copied to clipboard'), () => toast('Copy not allowed here', 'err'))}>Copy PGN</button>
            <button className="btn-ghost flex-1" disabled={!review} onClick={exportAnnotated}>Export with analysis</button>
            <a className="btn-ghost flex-1" href={`#/coach/${game.id}`}>Coach</a>
            <button className="btn-danger" onClick={() => setConfirmDel(true)}>Delete</button>
          </div>
          {confirmDel && (
            <div className="card p-4 border-red-500/50" role="alertdialog" aria-label="Confirm delete">
              <p className="text-sm text-slate-200">Delete this game and its review? This cannot be undone.</p>
              <div className="flex gap-2 mt-3">
                <button className="btn-danger flex-1" data-testid="confirm-delete" onClick={async () => { await deleteGame(game.id); bumpData(); navigate('review'); toast('Game deleted.'); }}>Yes, delete</button>
                <button className="btn-ghost flex-1" onClick={() => setConfirmDel(false)}>Keep it</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Longest run of Great/Best/Excellent moves for one side. */
function longestStreak(review: GameReview, side: 'w' | 'b'): number {
  let best = 0, run = 0;
  for (const m of review.moves) {
    if (m.color !== side) continue;
    run = ['great', 'best', 'excellent'].includes(m.classification) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function pipVerdict(review: GameReview, side: 'w' | 'b'): { mood: PipMood; text: string } {
  const sum = review.summary[side];
  const acc = sum.accuracy ?? 0;
  const streak = longestStreak(review, side);
  const streakText = streak >= 3 ? ` Your best streak: ${streak} strong moves in a row! 🔥` : '';
  if (sum.counts.blunder === 0 && acc >= 80) return { mood: 'cheer', text: `Superb game — no blunders at all!${streakText}` };
  if (sum.counts.blunder === 0) return { mood: 'happy', text: `No blunders. Nice and careful!${streakText}` };
  if (sum.counts.great > 0) return { mood: 'wow', text: `You found ${sum.counts.great} "Great" move${sum.counts.great > 1 ? 's' : ''}!${streakText} Tap the red moves to see how to improve.` };
  return { mood: 'think', text: `Let's learn from the red moves (?? and ?). Tap one to see what was better.${streakText}` };
}

function SummaryCard({ review, white, black, you }: { review: GameReview; white: string; black: string; you: 'w' | 'b' | null }) {
  const s = review.summary;
  const verdict = you && review.moves.some((m) => m.color === you) ? pipVerdict(review, you) : null;
  return (
    <div className="card p-4" data-testid="summary">
      {verdict && <div className="mb-4"><PipSays mood={verdict.mood} size={56} testid="pip-verdict">{verdict.text}</PipSays></div>}
      <div className="label mb-3">Game summary</div>
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1.5 text-sm items-center">
        <span />
        <span className="text-xs font-semibold text-slate-300 truncate max-w-24 text-center">⚪ {white}</span>
        <span className="text-xs font-semibold text-slate-300 truncate max-w-24 text-center">⚫ {black}</span>
        <span className="text-slate-400">Accuracy*</span>
        <span className="text-center font-display font-extrabold text-2xl tabular-nums">{s.w.accuracy !== null ? s.w.accuracy.toFixed(1) : '—'}</span>
        <span className="text-center font-display font-extrabold text-2xl tabular-nums">{s.b.accuracy !== null ? s.b.accuracy.toFixed(1) : '—'}</span>
        {CLASS_ORDER.map((c) => (
          <div key={c} className="contents">
            <span className="flex items-center gap-2"><ClassBadge c={c} small />{CLASS_INFO[c].label}</span>
            <span className="text-center tabular-nums">{s.w.counts[c]}</span>
            <span className="text-center tabular-nums">{s.b.counts[c]}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-500 mt-3">*Accuracy uses the open Lichess move-accuracy formula on win-% loss, averaged per side. It is not Chess.com's (private) formula, so numbers will differ.</p>
    </div>
  );
}

function safeName(g: StoredGame): string {
  return `${g.white}-vs-${g.black}`.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, '_').slice(0, 60) || 'game';
}
