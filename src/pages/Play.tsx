import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Board } from '../components/Board';
import { navigate, useApp } from '../components/ui';
import { CancelledError, difficultySettings, getEngine } from '../lib/engine';
import { buildPgn, gameOverReason, resultOf } from '../lib/pgn';
import { newId, saveGame } from '../lib/db';
import { PlayModeTabs } from '../components/PlayModeTabs';
import { PipSays } from '../components/Pip';
import { SoundToggle } from '../components/SoundToggle';
import { confetti, moveSound, play } from '../lib/fx';
import { pipGameOver, pipReaction, type PipLine } from '../lib/pipLines';
import { useMoveCoach } from '../lib/useMoveCoach';
import { CoachTally, KidBadge, MoveVerdictCard, moveNumber } from '../components/MoveCoach';
import { kidGroup } from '../lib/moveComment';

type Color = 'w' | 'b';
const PROMO = ['q', 'r', 'b', 'n'] as const;
const PROMO_ICON: Record<string, [string, string]> = { q: ['♕', '♛'], r: ['♖', '♜'], b: ['♗', '♝'], n: ['♘', '♞'] };

export default function Play() {
  const { settings, updateSettings, toast, bumpData } = useApp();
  const chessRef = useRef(new Chess());
  const [fen, setFen] = useState(chessRef.current.fen());
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [nextColor, setNextColor] = useState<Color | 'random'>('w');
  const [token, setToken] = useState(0); // changes on new game / undo → ignore stale engine replies
  const [thinking, setThinking] = useState(false);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [resigned, setResigned] = useState<Color | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [pip, setPip] = useState<PipLine>({ mood: 'happy', text: "Let's play! Drag a piece, or tap it and then tap where it goes." });
  const level = settings.engineLevel;

  const chess = chessRef.current;
  const history = useMemo(() => chess.history({ verbose: true }), [fen]); // eslint-disable-line react-hooks/exhaustive-deps
  // Live move coach: Super / Okay / Weak / Blunder for every move (no hints about next moves).
  const coach = useMoveCoach(history.map((m) => m.from + m.to + (m.promotion ?? '')), settings.moveCoach);
  const overReason = resigned ? `${resigned === 'w' ? 'White' : 'Black'} resigned` : gameOverReason(chess);
  const isOver = !!overReason;
  const result = resigned ? (resigned === 'w' ? '0-1' : '1-0') : resultOf(chess);

  // ---- Engine's turn ----
  useEffect(() => {
    if (isOver || chess.turn() === playerColor) return;
    const engine = getEngine('play');
    const s = difficultySettings(level);
    let alive = true;
    setThinking(true);
    setEngineError(null);
    engine
      .analyze(chess.fen(), { skillLevel: s.skillLevel, movetimeMs: s.movetimeMs, depth: s.depth, multiPv: 1 })
      .then((r) => {
        if (!alive || !r.bestMove) return;
        const u = r.bestMove;
        const mv = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); // engine moves are legal; chess.js would throw otherwise
        moveSound(mv);
        setPip(pipReaction(mv, false, chess.history().length));
        setFen(chess.fen());
      })
      .catch((e) => { if (alive && !(e instanceof CancelledError)) setEngineError(String(e.message ?? e)); })
      .finally(() => { if (alive) setThinking(false); });
    return () => { alive = false; engine.cancelAll(); setThinking(false); };
  }, [fen, playerColor, token, isOver, level]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Game over: celebrate (or cheer up) ----
  useEffect(() => {
    if (!isOver || history.length === 0) return;
    const youW = (result === '1-0' && playerColor === 'w') || (result === '0-1' && playerColor === 'b');
    const outcome = result === '1/2-1/2' ? 'draw' : youW ? 'win' : 'loss';
    setPip(pipGameOver(outcome, overReason ?? ''));
    if (outcome === 'win') { play('win'); confetti(); } else if (outcome === 'loss') play('lose');
  }, [isOver]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Save finished games automatically ----
  useEffect(() => {
    if (!isOver || savedId || history.length === 0) return;
    const id = newId();
    const you = settings.playerName || 'Me';
    const white = playerColor === 'w' ? you : `Stockfish (level ${level})`;
    const black = playerColor === 'b' ? you : `Stockfish (level ${level})`;
    const d = new Date();
    const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    const headers = { Event: 'My Chess Analyzer game', Site: 'My Chess Analyzer', Date: date, White: white, Black: black, Result: result, Termination: overReason! };
    const pgn = buildPgn(headers, history.map((m) => m.san));
    setSavedId(id);
    saveGame({ id, createdAt: Date.now(), source: 'play', headers, pgn, white, black, result, date, moveCount: history.length, playerColor, termination: overReason!, engineLevel: level })
      .then(() => { toast('Game saved. You can review it now!'); bumpData(); })
      .catch((e) => { setSavedId(null); toast('Could not save game: ' + e.message, 'err'); });
  }, [isOver]); // eslint-disable-line react-hooks/exhaustive-deps

  function tryMove(from: Square, to: Square, promotion?: string): boolean {
    if (isOver || thinking || chess.turn() !== playerColor) return false;
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (legal.length === 0) return false;
    if (legal.some((m) => m.promotion) && !promotion) { setPromo({ from, to }); return false; }
    try {
      const mv = chess.move({ from, to, promotion });
      moveSound(mv);
      setPip(pipReaction(mv, true, chess.history().length));
    } catch {
      return false; // illegal → board snaps back
    }
    setSelected(null);
    setFen(chess.fen());
    return true;
  }

  function newGame() {
    getEngine('play').cancelAll();
    chessRef.current = new Chess();
    const c: Color = nextColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : nextColor;
    setPlayerColor(c);
    setResigned(null);
    setSavedId(null);
    setSelected(null);
    setPromo(null);
    setFen(chessRef.current.fen());
    setToken((t) => t + 1);
    setPip({ mood: 'happy', text: c === 'w' ? 'New game! You are White, so you move first.' : 'New game! You are Black. Stockfish moves first.' });
  }

  function undo() {
    if (isOver || history.length === 0) return;
    getEngine('play').cancelAll();
    chess.undo();
    // Undo until it's your turn again (removes the engine reply + your move).
    if (chess.turn() !== playerColor && chess.history().length > 0) chess.undo();
    setSelected(null);
    setFen(chess.fen());
    setToken((t) => t + 1);
  }

  // ---- Board highlights ----
  const squareStyles: Record<string, React.CSSProperties> = {};
  const last = history[history.length - 1];
  if (last) {
    squareStyles[last.from] = { background: 'rgba(255,201,60,0.45)' };
    squareStyles[last.to] = { background: 'rgba(255,201,60,0.65)' };
  }
  if (chess.inCheck()) {
    const k = chess.board().flat().find((p) => p && p.type === 'k' && p.color === chess.turn());
    if (k) squareStyles[k.square] = { background: 'radial-gradient(circle, rgba(239,68,68,0.9) 20%, rgba(239,68,68,0.2) 75%)' };
  }
  if (selected) {
    squareStyles[selected] = { background: 'rgba(34,211,238,0.5)' };
    for (const m of chess.moves({ square: selected, verbose: true })) {
      squareStyles[m.to] = m.captured
        ? { background: 'radial-gradient(circle, transparent 55%, rgba(15,23,40,0.45) 56%)' }
        : { background: 'radial-gradient(circle, rgba(15,23,40,0.45) 18%, transparent 20%)' };
    }
  }

  function onSquareClick({ square, piece }: { square: string; piece: { pieceType: string } | null }) {
    const sq = square as Square;
    if (selected) {
      if (selected === sq) { setSelected(null); return; }
      if (tryMove(selected, sq)) return;
    }
    if (piece && piece.pieceType[0] === playerColor && chess.turn() === playerColor && !isOver) setSelected(sq);
    else setSelected(null);
  }

  const youWon = (result === '1-0' && playerColor === 'w') || (result === '0-1' && playerColor === 'b');
  const pairs: number[][] = []; // indices into history, two per row
  history.forEach((_, i) => { if (i % 2 === 0) pairs.push([i]); else pairs[pairs.length - 1].push(i); });
  const lastIdx = history.length - 1;
  const lastVerdict = lastIdx >= 0 ? coach.reviews[lastIdx] : null;
  useEffect(() => {
    if (!lastVerdict || history[lastIdx]?.color !== playerColor) return;
    const g = kidGroup(lastVerdict.classification);
    setPip((p) => (p ? { ...p, mood: g === 'super' ? 'cheer' : g === 'okay' ? 'happy' : g === 'weak' ? 'think' : 'oops' } : p));
  }, [lastVerdict]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="flex items-center justify-between gap-2"><PlayModeTabs active="engine" /><SoundToggle className="md:hidden !px-2.5 mb-4 [&>span]:hidden" /></div>
      <div className="mb-3 md:mb-5">
        <h1 className="text-2xl md:text-4xl font-extrabold text-slate-50 leading-tight">Play Chess</h1>
        <p className="hidden md:block text-sm text-slate-400 mt-1">Play against Stockfish. Drag a piece or tap it, then tap where it should go.</p>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        <div className="mx-auto w-full max-w-[min(100%,calc(100vh-180px))] lg:max-w-[min(100%,calc(100vh-140px))]">
          <div className="flex items-center justify-between text-sm mb-2 px-1">
            <span className="font-semibold">{playerColor === 'w' ? '⚫' : '⚪'} Stockfish · level {level}</span>
            {thinking && <span className="text-accent animate-pulse" data-testid="thinking">Thinking…</span>}
          </div>
          <div className="relative">
            <Board
              id="play-board"
              fen={fen}
              boardOrientation={playerColor === 'w' ? 'white' : 'black'}
              squareStyles={squareStyles}
              allowDragging={!isOver && !thinking}
              canDragPiece={({ piece }) => piece.pieceType[0] === playerColor && chess.turn() === playerColor}
              onPieceDrop={({ sourceSquare, targetSquare }) => (targetSquare ? tryMove(sourceSquare as Square, targetSquare as Square) : false)}
              onSquareClick={onSquareClick}
            />
            {promo && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center rounded-lg" role="dialog" aria-label="Choose promotion piece">
                <div className="card p-4">
                  <div className="label mb-3 text-center">Promote to</div>
                  <div className="flex gap-2">
                    {PROMO.map((p) => (
                      <button key={p} className="w-14 h-14 text-4xl rounded-xl bg-ink-800 hover:bg-ink-700" aria-label={`Promote to ${p}`}
                        onClick={() => { const pr = promo; setPromo(null); tryMove(pr.from, pr.to, p); }}>
                        {PROMO_ICON[p][playerColor === 'w' ? 0 : 1]}
                      </button>
                    ))}
                  </div>
                  <button className="mt-3 w-full text-xs text-slate-400" onClick={() => setPromo(null)}>Cancel</button>
                </div>
              </div>
            )}
          </div>
          <div className="text-sm mt-2 px-1 font-semibold">{playerColor === 'w' ? '⚪' : '⚫'} {settings.playerName || 'You'}</div>
        </div>

        <div className="flex flex-col gap-4">
          {isOver && (
            <div className={`card p-4 border-2 ${youWon ? 'border-accent' : result === '1/2-1/2' ? 'border-slate-500' : 'border-coral/60'}`} data-testid="game-over">
              <div className="font-display text-2xl font-extrabold text-slate-50">{youWon ? 'You won! 🏆' : result === '1/2-1/2' ? 'Draw 🤝' : 'Stockfish won'}</div>
              <div className="text-sm text-slate-400 mt-1">{overReason} · {result}</div>
              {settings.moveCoach && <CoachTally reviews={coach.reviews} color={playerColor} />}
              <div className="flex gap-2 mt-3">
                <button className="btn-primary flex-1" disabled={!savedId} onClick={() => savedId && navigate(`review/${savedId}`)}>Review game</button>
                <button className="btn-ghost" onClick={newGame}>New game</button>
              </div>
            </div>
          )}
          {engineError && <div className="card p-3 text-sm text-red-300 border-red-500/40">Engine error: {engineError}</div>}
          {settings.moveCoach && lastIdx >= 0 && (
            <MoveVerdictCard review={coach.reviews[lastIdx]} san={history[lastIdx].san} moveNo={moveNumber(lastIdx)}
              who={history[lastIdx].color === playerColor ? 'you' : 'opponent'} opponentName="Stockfish" checking={coach.checking} error={coach.error} />
          )}
          <PipSays mood={pip.mood} testid="pip">{pip.text}</PipSays>
          {!isOver && !thinking && chess.turn() === playerColor && <div className="text-sm font-bold text-accent px-1" data-testid="your-turn">Your move{chess.inCheck() ? ' — you are in check!' : ''}</div>}

          <div className="card p-4">
            <div className="label mb-2">Moves</div>
            <div className="max-h-56 overflow-y-auto scroll-thin text-sm font-mono grid grid-cols-[2.5rem_1fr_1fr] gap-y-1" data-testid="move-list">
              {pairs.length === 0 && <div className="col-span-3 text-slate-500 font-sans">No moves yet.</div>}
              {pairs.map((p, i) => (
                <div key={i} className="contents">
                  <span className="text-slate-500">{i + 1}.</span>
                  {[0, 1].map((k) => {
                    const idx = p[k];
                    if (idx === undefined) return <span key={k} />;
                    const r = coach.reviews[idx];
                    return (
                      <span key={k} className="flex items-center gap-1.5">
                        <span data-san>{history[idx].san}</span>
                        {settings.moveCoach && (r ? <KidBadge group={kidGroup(r.classification)} small /> : <span className="text-slate-500 text-[10px] animate-pulse">…</span>)}
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3">
              <button className="btn-ghost" onClick={undo} disabled={isOver || history.length === 0}>↶ Undo</button>
              <button className="btn-ghost" onClick={newGame}>⟲ Restart</button>
              <button className="btn-danger" disabled={isOver || history.length < 2} onClick={() => setResigned(playerColor)}>Resign</button>
            </div>
          </div>

          <div className="card p-4 space-y-4">
            <div>
              <div className="flex justify-between"><span className="label">Difficulty</span><span className="text-sm font-bold text-accent">{level} / 10</span></div>
              <input type="range" min={1} max={10} value={level} className="w-full accent-yellow-400 mt-2" aria-label="Engine difficulty"
                onChange={(e) => updateSettings({ engineLevel: Number(e.target.value) })} />
              <div className="flex justify-between text-[11px] text-slate-500"><span>Beginner</span><span>Full strength</span></div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="label">Move comments</span>
              <div className="inline-flex rounded-full bg-ink-950 p-1 border-2 border-ink-700">
                {([true, false] as const).map((on) => (
                  <button key={String(on)} onClick={() => updateSettings({ moveCoach: on })} data-testid={on ? 'coach-on' : 'coach-off'}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${settings.moveCoach === on ? 'bg-accent text-ink-950' : 'text-slate-300'}`}>{on ? 'On' : 'Off'}</button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="label">Pieces</span>
              <div className="inline-flex rounded-full bg-ink-950 p-1 border-2 border-ink-700">
                {(['3d', 'classic'] as const).map((p) => (
                  <button key={p} onClick={() => updateSettings({ pieceStyle: p })} className={`px-3 py-1 rounded-full text-xs font-bold ${settings.pieceStyle === p ? 'bg-accent text-ink-950' : 'text-slate-300'}`}>{p === '3d' ? '3D toy' : 'Classic'}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="label mb-2">Next game: play as</div>
              <div className="grid grid-cols-3 gap-2">
                {(['w', 'b', 'random'] as const).map((c) => (
                  <button key={c} onClick={() => setNextColor(c)}
                    className={`btn ${nextColor === c ? 'bg-accent/20 text-accent ring-1 ring-accent/50' : 'bg-ink-800 text-slate-300'}`}>
                    {c === 'w' ? '⚪ White' : c === 'b' ? '⚫ Black' : '🎲 Random'}
                  </button>
                ))}
              </div>
              <button className="btn-primary w-full mt-3" onClick={newGame} data-testid="new-game">Start new game</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
