import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Board } from '../components/Board';
import { PipSays, type PipMood } from '../components/Pip';
import { navigate, useApp } from '../components/ui';
import { CATEGORY_INFO, TRICKS, trickById, type Trick, type TrickCategory, type TrickLevel } from '../lib/tricks';
import { confetti, moveSound, play } from '../lib/fx';
import { learnedTricks, markLearned } from '../lib/trickProgress';

export default function Tricks({ id }: { id?: string }) {
  const t = id ? trickById(id) : undefined;
  if (id && !t) return <div className="card p-6">Trick not found. <a className="text-accent underline" href="#/tricks">Back to all tricks</a></div>;
  return t ? <Lesson key={t.id} t={t} /> : <Library />;
}

// =======================================================================================
function Library() {
  const [cat, setCat] = useState<TrickCategory | 'all'>('all');
  const [level, setLevel] = useState<TrickLevel | 'all'>('all');
  const [q, setQ] = useState('');
  const learned = useMemo(learnedTricks, []);
  const list = TRICKS.filter((t) => (cat === 'all' || t.category === cat) && (level === 'all' || t.level === level)
    && (!q.trim() || (t.name + ' ' + t.summary).toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-slate-50 leading-tight">Pro Tricks</h1>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">{TRICKS.length} famous traps, tactics, mating patterns and endgame methods. Watch each one, then try it yourself. Every line is checked by Stockfish.</p>
        </div>
        <div className="text-sm font-bold text-accent" data-testid="tricks-progress">{learned.length} of {TRICKS.length} done</div>
      </div>

      <div className="flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Category">
        {(['all', 'trap', 'tactic', 'mate', 'endgame'] as const).map((c) => (
          <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)} data-testid={`cat-${c}`}
            className={`px-4 py-2 rounded-full text-sm font-bold border-2 ${cat === c ? 'bg-accent text-ink-950 border-accent' : 'bg-ink-850 border-ink-700 text-slate-200'}`}>
            {c === 'all' ? `All (${TRICKS.length})` : `${CATEGORY_INFO[c].emoji} ${CATEGORY_INFO[c].label} (${TRICKS.filter((t) => t.category === c).length})`}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mb-5">
        <input className="input flex-1 min-w-[180px]" placeholder="Search tricks…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search tricks" data-testid="tricks-search" />
        <select className="input" value={level} onChange={(e) => setLevel(e.target.value as TrickLevel | 'all')} aria-label="Level">
          <option value="all">All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option>
        </select>
      </div>

      {list.length === 0 ? <div className="card p-6 text-slate-300">No tricks match. Try another word or category.</div> : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3" data-testid="tricks-list">
          {list.map((t) => (
            <a key={t.id} href={`#/tricks/${t.id}`} className="card p-4 hover:border-accent transition-colors flex flex-col gap-2" data-trick={t.id}>
              <div className="flex items-center gap-2">
                <span className="text-xl" aria-hidden>{CATEGORY_INFO[t.category].emoji}</span>
                <span className="font-display text-lg font-extrabold text-slate-50 leading-tight flex-1">{t.name}</span>
                {learned.includes(t.id) && <span className="text-mint font-bold text-sm" title="Done">✓</span>}
              </div>
              <div className="flex gap-2 text-[11px] font-bold">
                <span className={`rounded-full px-2 py-0.5 ${t.level === 'Beginner' ? 'bg-mint/20 text-mint' : t.level === 'Intermediate' ? 'bg-accent/20 text-accent' : 'bg-coral/20 text-coral'}`}>{t.level}</span>
                <span className="rounded-full px-2 py-0.5 bg-ink-950 text-slate-300">{t.side === 'w' ? '⚪ White plays it' : '⚫ Black plays it'}</span>
              </div>
              <p className="text-sm text-slate-300 line-clamp-3">{t.summary}</p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

// =======================================================================================
function positions(t: Trick) {
  const c = new Chess(t.fen);
  const fens = [c.fen()];
  const moves = t.moves.map((san) => { const m = c.move(san); fens.push(c.fen()); return m; });
  return { fens, moves };
}

function Lesson({ t }: { t: Trick }) {
  const { toast, bumpData } = useApp();
  const { fens, moves } = useMemo(() => positions(t), [t]);
  const [mode, setMode] = useState<'watch' | 'try'>('watch');
  const [ply, setPly] = useState(0);              // number of moves shown
  const [auto, setAuto] = useState(false);
  const idx = TRICKS.findIndex((x) => x.id === t.id);
  const next = TRICKS[(idx + 1) % TRICKS.length];

  // ---- Watch mode ----
  useEffect(() => {
    if (!auto || mode !== 'watch') return;
    if (ply >= moves.length) { setAuto(false); return; }
    const tm = setTimeout(() => { moveSound(moves[ply]); setPly((p) => p + 1); }, ply === 0 ? 500 : 1100);
    return () => clearTimeout(tm);
  }, [auto, ply, mode, moves]);

  const go = (p: number) => { setAuto(false); setPly(Math.max(0, Math.min(moves.length, p))); };
  const last = ply > 0 ? moves[ply - 1] : null;
  const note = ply > 0 ? t.notes?.[ply - 1] : null;
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (last) { squareStyles[last.from] = { background: 'rgba(255,201,60,0.45)' }; squareStyles[last.to] = { background: 'rgba(255,201,60,0.65)' }; }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <a href="#/tricks" className="btn-ghost !px-3" aria-label="Back to all tricks">←</a>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-50 leading-tight">{CATEGORY_INFO[t.category].emoji} {t.name}</h1>
          <div className="text-xs text-slate-400 mt-0.5">{CATEGORY_INFO[t.category].label} · {t.level} · {t.side === 'w' ? 'White' : 'Black'} plays the trick</div>
        </div>
        <div className="inline-flex rounded-full bg-ink-850 border-2 border-ink-700 p-1">
          <button className={`px-4 py-2 rounded-full text-sm font-bold ${mode === 'watch' ? 'bg-accent text-ink-950' : 'text-slate-300'}`} onClick={() => setMode('watch')} data-testid="mode-watch">Watch</button>
          <button className={`px-4 py-2 rounded-full text-sm font-bold ${mode === 'try' ? 'bg-accent text-ink-950' : 'text-slate-300'}`} onClick={() => { setAuto(false); setMode('try'); }} data-testid="mode-try">Try it yourself</button>
        </div>
      </div>

      {mode === 'watch' ? (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
          <div className="mx-auto w-full max-w-[min(100%,calc(100vh-230px))]">
            <Board id="trick-board" fen={fens[ply]} boardOrientation={t.side === 'w' ? 'white' : 'black'} allowDragging={false} squareStyles={squareStyles} />
            <div className="grid grid-cols-5 gap-2 mt-3">
              <button className="btn-ghost" onClick={() => go(0)} aria-label="Start">⏮</button>
              <button className="btn-ghost" onClick={() => go(ply - 1)} aria-label="Previous move">◀</button>
              <button className="btn-primary" onClick={() => { if (ply >= moves.length) setPly(0); setAuto((a) => !a); }} data-testid="autoplay">{auto ? '⏸' : '▶ Play'}</button>
              <button className="btn-ghost" onClick={() => { if (ply < moves.length) moveSound(moves[ply]); go(ply + 1); }} aria-label="Next move" data-testid="trick-next">▶</button>
              <button className="btn-ghost" onClick={() => go(moves.length)} aria-label="End">⏭</button>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <div className="card p-4" data-testid="trick-step">
              <div className="label mb-1">{ply === 0 ? 'Start position' : `Move ${ply} of ${moves.length}`}</div>
              <div className="font-display text-xl font-extrabold text-slate-50">{last ? `${fens[ply - 1].split(' ')[5]}${last.color === 'w' ? '.' : '...'} ${last.san}` : 'Press ▶ Play'}</div>
              {note && <p className="text-[15px] text-slate-100 mt-1 font-semibold">{note}</p>}
              {ply === moves.length && <p className="text-mint font-bold mt-2">That's the trick! Now press "Try it yourself".</p>}
            </div>
            <div className="card p-4">
              <h2 className="text-xl font-extrabold text-slate-50">What is it?</h2>
              <p className="text-[15px] text-slate-200 mt-1">{t.summary}</p>
              <h2 className="text-xl font-extrabold text-slate-50 mt-4">How to play it</h2>
              <ol className="mt-1 space-y-1.5">
                {t.howTo.map((h, i) => <li key={i} className="flex gap-2 text-[15px] text-slate-200"><span className="shrink-0 w-6 h-6 rounded-full bg-accent text-ink-950 font-extrabold text-sm grid place-items-center">{i + 1}</span>{h}</li>)}
              </ol>
            </div>
            <div className="card p-3">
              <div className="label mb-2 px-1">Moves</div>
              <div className="flex flex-wrap gap-1.5 text-sm font-mono">
                {moves.map((m, i) => (
                  <button key={i} onClick={() => go(i + 1)} className={`px-2 py-1 rounded-lg ${ply === i + 1 ? 'bg-accent text-ink-950 font-bold' : i >= t.keyFrom && m.color === t.side ? 'bg-ink-800 text-accent' : 'bg-ink-950 text-slate-300'}`}>{m.san}</button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-2 px-1">Yellow moves are the trick's key moves; you will play them in "Try it yourself".</p>
            </div>
          </div>
        </div>
      ) : (
        <Practice t={t} fens={fens} onDone={() => { markLearned(t.id); bumpData(); toast(`Trick learned: ${t.name}!`, 'big'); }} next={next} />
      )}
    </div>
  );
}

// =======================================================================================
function Practice({ t, fens, onDone, next }: { t: Trick; fens: string[]; onDone: () => void; next: Trick }) {
  const [ply, setPly] = useState(t.keyFrom);
  const [selected, setSelected] = useState<Square | null>(null);
  const [hint, setHint] = useState(false);
  const [msg, setMsg] = useState<{ mood: PipMood; text: string }>({ mood: 'think', text: `Your move as ${t.side === 'w' ? 'White' : 'Black'}. Find the trick!` });
  const [done, setDone] = useState(false);
  const busy = useRef(false);
  const chess = useMemo(() => new Chess(fens[ply]), [fens, ply]);
  const expected = t.moves[ply];

  // Opponent replies automatically
  useEffect(() => {
    if (done || ply >= t.moves.length) return;
    if (chess.turn() === t.side) return;
    busy.current = true;
    const tm = setTimeout(() => {
      const m = new Chess(fens[ply]).move(t.moves[ply]);
      moveSound(m);
      setPly((p) => p + 1);
      busy.current = false;
    }, 700);
    return () => clearTimeout(tm);
  }, [ply, chess, done, fens, t]);

  function finishIfLast(newPly: number) {
    if (newPly >= t.moves.length) {
      setDone(true);
      setMsg({ mood: 'cheer', text: 'You did it! Trick complete. 🎉' });
      play('win'); confetti();
      onDone();
    }
  }

  function tryMove(from: Square, to: Square): boolean {
    if (done || busy.current || chess.turn() !== t.side) return false;
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return false;
    const exp = new Chess(fens[ply]).move(expected);
    // Promotion: use the piece of the expected move when squares match.
    const promo = legal.some((m) => m.promotion) ? (exp.from === from && exp.to === to ? exp.promotion : 'q') : undefined;
    const c = new Chess(fens[ply]);
    const m = c.move({ from, to, promotion: promo });
    const correct = m.san === exp.san || (exp.san.includes('#') && c.isCheckmate());
    if (!correct) {
      play('lose');
      setMsg({ mood: 'oops', text: `Not this one (${m.san}). Look again — ${hint ? 'the glowing piece moves.' : 'tap "Hint" if you are stuck.'}` });
      setSelected(null);
      return false;
    }
    moveSound(m);
    setSelected(null);
    setHint(false);
    setMsg({ mood: m.san.includes('#') ? 'cheer' : 'happy', text: t.notes?.[ply] ? `Yes! ${t.notes[ply]}` : 'Yes! Keep going.' });
    // Use the line's position (identical unless a different mate was found)
    setPly(ply + 1);
    finishIfLast(ply + 1);
    return true;
  }

  function showMe() {
    if (done || chess.turn() !== t.side) return;
    const m = new Chess(fens[ply]).move(expected);
    moveSound(m);
    setMsg({ mood: 'think', text: `The move was ${m.san}. ${t.notes?.[ply] ?? ''}` });
    setPly(ply + 1);
    finishIfLast(ply + 1);
  }

  const myMoveCount = fens.slice(t.keyFrom, t.moves.length).filter((f) => f.split(' ')[1] === t.side).length;
  const exp = ply < t.moves.length && chess.turn() === t.side ? new Chess(fens[ply]).move(expected) : null;
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (hint && exp) squareStyles[exp.from] = { boxShadow: 'inset 0 0 0 4px #7cc4ff', background: 'rgba(124,196,255,0.45)' };
  if (selected) {
    squareStyles[selected] = { background: 'rgba(124,196,255,0.5)' };
    for (const m of chess.moves({ square: selected, verbose: true })) squareStyles[m.to] = { background: 'radial-gradient(circle, rgba(19,26,66,0.45) 18%, transparent 20%)' };
  }

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
      <div className="mx-auto w-full max-w-[min(100%,calc(100vh-230px))]">
        <Board id="practice-board" fen={fens[ply]} boardOrientation={t.side === 'w' ? 'white' : 'black'} squareStyles={squareStyles}
          allowDragging={!done} canDragPiece={({ piece }) => piece.pieceType[0] === t.side}
          onPieceDrop={({ sourceSquare, targetSquare }) => (targetSquare ? tryMove(sourceSquare as Square, targetSquare as Square) : false)}
          onSquareClick={({ square, piece }) => {
            const sq = square as Square;
            if (selected && selected !== sq && tryMove(selected, sq)) return;
            setSelected(piece && piece.pieceType[0] === t.side ? sq : null);
          }} />
      </div>
      <div className="flex flex-col gap-4">
        <PipSays mood={msg.mood} testid="practice-pip">{msg.text}</PipSays>
        <div className="card p-4 space-y-2">
          <div className="text-sm text-slate-300">Moves to find: <b className="text-slate-50">{myMoveCount}</b> · {done ? 'finished' : chess.turn() === t.side ? 'your turn' : 'opponent is moving…'}</div>
          {!done ? (
            <div className="grid grid-cols-3 gap-2">
              <button className="btn-ghost" onClick={() => setHint(true)} disabled={chess.turn() !== t.side} data-testid="hint">💡 Hint</button>
              <button className="btn-ghost" onClick={showMe} disabled={chess.turn() !== t.side} data-testid="show-me">Show me</button>
              <button className="btn-ghost" onClick={() => { setPly(t.keyFrom); setDone(false); setHint(false); setMsg({ mood: 'think', text: 'Again from the start!' }); }}>↺ Restart</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2" data-testid="practice-done">
              <button className="btn-ghost" onClick={() => { setPly(t.keyFrom); setDone(false); setMsg({ mood: 'think', text: 'Once more!' }); }}>↺ Again</button>
              <button className="btn-primary" onClick={() => navigate(`tricks/${next.id}`)}>Next trick →</button>
            </div>
          )}
        </div>
        <div className="card p-4 text-sm text-slate-300">
          <b className="text-slate-100">Remember:</b> {t.howTo[t.howTo.length - 1]}
        </div>
      </div>
    </div>
  );
}
