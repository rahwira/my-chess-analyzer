import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Board } from '../components/Board';
import { PageHeader, navigate, useApp } from '../components/ui';
import { PlayModeTabs } from '../components/PlayModeTabs';
import { PipSays } from '../components/Pip';
import { confetti, moveSound, play } from '../lib/fx';
import { pipGameOver, pipReaction, type PipLine } from '../lib/pipLines';
import { useMoveCoach } from '../lib/useMoveCoach';
import { CoachTally, KidBadge, MoveVerdictCard, moveNumber } from '../components/MoveCoach';
import { kidGroup } from '../lib/moveComment';
import type { Link, LinkHandlers, LinkStatus } from '../lib/linkTypes';
import { FirebaseLink, configSource, getFirebaseConfig, parseFirebaseConfig, saveDeviceConfig } from '../lib/firebaseLink';
import {
  PROTOCOL_VERSION, applyAction, colorOf, isValidCode, newGame, newRoomCode, normalizeCode, replay, sanMoves, validateGame,
  type Color, type Msg, type OnlineGame,
} from '../lib/onlineGame';
import { buildPgn } from '../lib/pgn';
import { getGame, newId, saveGame } from '../lib/db';

type Role = 'host' | 'guest';

/** Firebase relay when configured (works on any network); otherwise PeerJS (direct, same Wi-Fi only in practice). */
// PeerJS is loaded only when needed: it requires WebRTC as soon as it loads.
async function createLink(role: Role, code: string, h: LinkHandlers): Promise<Link> {
  if (getFirebaseConfig()) return new FirebaseLink(role, code, h);
  const { OnlineLink } = await import('../lib/online');
  return new OnlineLink(role, code, h);
}
interface Session { role: Role; code: string; myName: string; game: OnlineGame | null }
const STORE = 'mca-online-session';
const PROMO = ['q', 'r', 'b', 'n'] as const;
const PROMO_ICON: Record<string, [string, string]> = { q: ['♕', '♛'], r: ['♖', '♜'], b: ['♗', '♝'], n: ['♘', '♞'] };

function loadSession(): Session | null {
  try { const s = JSON.parse(localStorage.getItem(STORE) ?? 'null'); return s && s.code ? s : null; } catch { return null; }
}
function storeSession(s: Session | null) {
  try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch { /* storage may be blocked */ }
}

export default function Online({ joinCode }: { joinCode?: string | null }) {
  const [session, setSession] = useState<Session | null>(null);
  if (!session) return <Lobby joinCode={joinCode} onStart={setSession} />;
  return <Room key={session.role + session.code} initial={session} onLeave={() => { storeSession(null); setSession(null); navigate('online'); }} />;
}

// ---------------------------------------------------------------------------------------
function Lobby({ joinCode, onStart }: { joinCode?: string | null; onStart: (s: Session) => void }) {
  const { settings, updateSettings } = useApp();
  const [name, setName] = useState(settings.playerName || '');
  const [color, setColor] = useState<Color | 'random'>('w');
  const [code, setCode] = useState(normalizeCode(joinCode ?? ''));
  const saved = useMemo(loadSession, []);
  useEffect(() => { setName(settings.playerName || ''); }, [settings.playerName]);
  // An invite link opened while the app is already open still fills in the code.
  useEffect(() => { if (joinCode) setCode(normalizeCode(joinCode)); }, [joinCode]);

  const myName = name.trim() || 'Player';
  function saveName() { if (name.trim() && name.trim() !== settings.playerName) updateSettings({ playerName: name.trim() }); }

  function host() {
    saveName();
    const c: Color = color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
    const s: Session = { role: 'host', code: newRoomCode(), myName, game: newGame(newId(), c, myName, '') };
    storeSession(s);
    onStart(s);
  }
  function join() {
    saveName();
    const s: Session = { role: 'guest', code, myName, game: null };
    storeSession(s);
    onStart(s);
  }

  return (
    <div>
      <PlayModeTabs active="online" />
      <PageHeader title="Play a Friend" subtitle="Play on two phones. One player creates a room, the other types the 6-letter code." />
      {saved && saved.game && !saved.game.result && (
        <div className="card p-4 mb-4 flex flex-wrap items-center gap-3 border-accent/50">
          <div className="flex-1 text-sm">You have an unfinished online game (room <b className="font-mono">{saved.code}</b>, {saved.game.moves.length} moves).</div>
          <button className="btn-primary" onClick={() => onStart(saved)} data-testid="resume">Resume</button>
          <button className="btn-ghost" onClick={() => { storeSession(null); location.reload(); }}>Forget it</button>
        </div>
      )}
      <div className="card p-4 mb-4 max-w-md">
        <label className="text-xs text-slate-400">Your name
          <input className="input w-full mt-1" value={name} maxLength={24} placeholder="e.g. Dad" onChange={(e) => setName(e.target.value)} data-testid="online-name" />
        </label>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-5 space-y-3">
          <div className="text-lg font-bold text-slate-50">Create a room</div>
          <div className="label">I play</div>
          <div className="grid grid-cols-3 gap-2">
            {(['w', 'b', 'random'] as const).map((c) => (
              <button key={c} onClick={() => setColor(c)} className={`btn ${color === c ? 'bg-accent/20 text-accent ring-1 ring-accent/50' : 'bg-ink-800 text-slate-300'}`}>
                {c === 'w' ? '⚪ White' : c === 'b' ? '⚫ Black' : '🎲 Random'}
              </button>
            ))}
          </div>
          <button className="btn-primary w-full" onClick={host} data-testid="create-room">Create room</button>
          <p className="text-xs text-slate-500">You get a code to give to the other player. Keep this screen open until they join.</p>
        </div>
        <div className="card p-5 space-y-3">
          <div className="text-lg font-bold text-slate-50">Join a room</div>
          <input className="input w-full text-center font-mono text-2xl tracking-[0.3em] uppercase" placeholder="ABC123" value={code} inputMode="text" autoCapitalize="characters"
            onChange={(e) => setCode(normalizeCode(e.target.value))} data-testid="join-code" />
          <button className="btn-primary w-full" disabled={!isValidCode(code)} onClick={join} data-testid="join-room">Join</button>
          <p className="text-xs text-slate-500">Ask the other player for the code shown on their screen.</p>
        </div>
      </div>
      <ConnectionSettings />
    </div>
  );
}

// ---------------------------------------------------------------------------------------
function Room({ initial, onLeave }: { initial: Session; onLeave: () => void }) {
  const { toast, bumpData, settings } = useApp();
  const { role, code, myName } = initial;
  const [game, setGame] = useState<OnlineGame | null>(initial.game);
  const [status, setStatus] = useState<LinkStatus>('starting');
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const linkRef = useRef<Link | null>(null);
  const gameRef = useRef<OnlineGame | null>(initial.game);
  const savedRef = useRef<Set<string>>(new Set());

  function commit(g: OnlineGame | null) {
    gameRef.current = g;
    setGame(g);
    storeSession({ role, code, myName, game: g });
  }
  const send = (m: Msg) => linkRef.current?.send(m) ?? false;
  const sync = () => { if (gameRef.current) send({ t: 'sync', game: gameRef.current }); };

  // ---- Connection ----
  useEffect(() => {
    let alive = true;
    let link: Link | null = null;
    createLink(role, code, {
      onStatus: (s, err) => { setStatus(s); if (err) setError(err); if (s === 'connected') setError(null); },
      onPeerConnected: () => { if (role === 'guest') send({ t: 'hello', name: myName, v: PROTOCOL_VERSION }); },
      onMessage: (m) => handle(m),
    }).then((l) => {
      if (!alive) return;
      link = l;
      linkRef.current = l;
      l.start();
    }).catch((e) => { setStatus('error'); setError('Online play could not start: ' + (e as Error).message); });
    return () => { alive = false; link?.close(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handle(m: Msg) {
    const g = gameRef.current;
    if (m.t === 'hello') {
      if (role !== 'host' || !g) return;
      if (m.v !== PROTOCOL_VERSION) { setError('The other device has a different app version. Reload both pages.'); return; }
      const next = { ...g, guestName: m.name.slice(0, 24) || 'Friend' };
      commit(next);
      send({ t: 'sync', game: next });
      return;
    }
    if (m.t === 'sync') {
      if (role !== 'guest') return;
      if (!validateGame(m.game)) { setError('Received a broken game from the other device.'); return; }
      const prev = gameRef.current;
      commit(m.game);
      if (prev && prev.id !== m.game.id) toast('New game started!');
      return;
    }
    if (m.t === 'needSync') { if (role === 'host') sync(); return; }
    if (!g) { if (role === 'guest') send({ t: 'needSync' }); return; }
    const opp: Color = colorOf(g, role) === 'w' ? 'b' : 'w';

    if (m.t === 'rematchAnswer') {
      if (!m.accept) { commit({ ...g, rematchFrom: null }); toast('Rematch declined.'); return; }
      if (role === 'host') startRematch(g);
      return;
    }
    const r = applyAction(g, opp, m);
    if (!r.ok) {
      // Phones disagree → host's copy wins.
      if (role === 'host') sync(); else send({ t: 'needSync' });
      return;
    }
    commit(r.game);
    if (m.t === 'drawOffer') toast('Your opponent offers a draw.');
    if (m.t === 'takebackOffer') toast('Your opponent asks to take back their move.');
    if (m.t === 'rematchOffer') toast('Your opponent wants a rematch!');
    if (m.t === 'takebackAnswer') toast(m.accept ? 'Takeback accepted.' : 'Takeback declined.');
    if (m.t === 'drawAnswer' && !m.accept) toast('Draw declined.');
  }

  function startRematch(g: OnlineGame) {
    const next = newGame(newId(), g.hostColor === 'w' ? 'b' : 'w', g.hostName, g.guestName);
    commit(next);
    send({ t: 'sync', game: next });
    toast('New game — colours swapped!');
  }

  /** Do an action yourself: apply locally, then tell the other device. */
  function act(m: Msg): boolean {
    const g = gameRef.current;
    if (!g || !linkRef.current?.isOpen) { toast('Not connected to the other player.', 'err'); return false; }
    if (m.t === 'rematchAnswer') {
      if (m.accept && role === 'host') startRematch(g);
      else { if (!m.accept) commit({ ...g, rematchFrom: null }); send(m); }
      return true;
    }
    const r = applyAction(g, colorOf(g, role), m);
    if (!r.ok) { toast(r.error, 'err'); return false; }
    commit(r.game);
    send(m);
    return true;
  }

  // ---- Save finished games (each device saves its own copy) ----
  useEffect(() => {
    if (!game?.result || savedRef.current.has(game.id) || game.moves.length === 0) return;
    savedRef.current.add(game.id);
    const id = `online-${game.id}`;
    (async () => {
      if (await getGame(id)) return;
      const white = game.hostColor === 'w' ? game.hostName : game.guestName || 'Friend';
      const black = game.hostColor === 'b' ? game.hostName : game.guestName || 'Friend';
      const d = new Date(game.startedAt);
      const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
      const headers = { Event: 'Online friendly game', Site: 'My Chess Analyzer (online)', Date: date, White: white, Black: black, Result: game.result!, Termination: game.reason ?? '' };
      const pgn = buildPgn(headers, sanMoves(game.moves));
      await saveGame({ id, createdAt: Date.now(), source: 'online', headers, pgn, white, black, result: game.result!, date, moveCount: game.moves.length, playerColor: colorOf(game, role), termination: game.reason ?? undefined });
      bumpData();
      toast('Game saved on this device.');
    })().catch((e) => toast('Could not save game: ' + e.message, 'err'));
  }, [game?.result]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Board ----
  const chess = useMemo(() => (game ? replay(game.moves) : new Chess()), [game]);
  const myColor: Color = game ? colorOf(game, role) : role === 'host' ? 'w' : 'b';
  const connected = status === 'connected';
  const ready = !!game && (role === 'guest' || !!game.guestName);
  const myTurn = ready && connected && !game!.result && chess.turn() === myColor;
  const history = chess.history({ verbose: true });
  // Live move coach (each phone checks the moves itself; no hints about next moves).
  const coach = useMoveCoach(game?.moves ?? [], settings.moveCoach);

  // ---- Little reactions: sound + Pip after each new move, celebration at the end ----
  const [pip, setPip] = useState<PipLine | null>(null);
  const lastCount = useRef<{ id: string; n: number } | null>(null);
  useEffect(() => {
    if (!game) return;
    const prev = lastCount.current;
    lastCount.current = { id: game.id, n: game.moves.length };
    if (!prev || prev.id !== game.id || game.moves.length <= prev.n) return; // first load, new game or takeback
    const mv = history[history.length - 1];
    if (!mv) return;
    moveSound(mv);
    const oppName = (role === 'host' ? game.guestName : game.hostName) || 'Your friend';
    setPip(pipReaction(mv, mv.color === colorOf(game, role), history.length, oppName));
  }, [game?.id, game?.moves.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!game?.result) return;
    const me = colorOf(game, role);
    const outcome = game.result === '1/2-1/2' ? 'draw' : (game.result === '1-0') === (me === 'w') ? 'win' : 'loss';
    setPip(pipGameOver(outcome, game.reason ?? ''));
    if (outcome === 'win') { play('win'); confetti(); } else if (outcome === 'loss') play('lose');
  }, [game?.result]); // eslint-disable-line react-hooks/exhaustive-deps

  function tryMove(from: Square, to: Square, promotion?: string): boolean {
    if (!myTurn) return false;
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return false;
    if (legal.some((m) => m.promotion) && !promotion) { setPromo({ from, to }); return false; }
    setSelected(null);
    return act({ t: 'move', ply: game!.moves.length, uci: from + to + (promotion ?? '') });
  }
  function onSquareClick({ square, piece }: { square: string; piece: { pieceType: string } | null }) {
    const sq = square as Square;
    if (selected) { if (selected === sq) { setSelected(null); return; } if (tryMove(selected, sq)) return; }
    setSelected(piece && piece.pieceType[0] === myColor && myTurn ? sq : null);
  }
  const squareStyles: Record<string, React.CSSProperties> = {};
  const last = history[history.length - 1];
  if (last) { squareStyles[last.from] = { background: 'rgba(255,201,60,0.45)' }; squareStyles[last.to] = { background: 'rgba(255,201,60,0.65)' }; }
  if (chess.inCheck()) {
    const k = chess.board().flat().find((p) => p && p.type === 'k' && p.color === chess.turn());
    if (k) squareStyles[k.square] = { background: 'radial-gradient(circle, rgba(239,68,68,0.9) 20%, rgba(239,68,68,0.2) 75%)' };
  }
  if (selected) {
    squareStyles[selected] = { background: 'rgba(34,211,238,0.5)' };
    for (const m of chess.moves({ square: selected, verbose: true })) {
      squareStyles[m.to] = m.captured ? { background: 'radial-gradient(circle, transparent 55%, rgba(15,23,40,0.45) 56%)' } : { background: 'radial-gradient(circle, rgba(15,23,40,0.45) 18%, transparent 20%)' };
    }
  }

  const oppName = game ? (role === 'host' ? game.guestName || 'Waiting for friend…' : game.hostName) : '…';
  const shareUrl = `${location.origin}${location.pathname}${location.search}#/online?join=${code}`;
  const iWon = game?.result && ((game.result === '1-0' && myColor === 'w') || (game.result === '0-1' && myColor === 'b'));
  const pairs: number[][] = [];
  history.forEach((_, i) => { if (i % 2 === 0) pairs.push([i]); else pairs[pairs.length - 1].push(i); });
  const lastIdx = history.length - 1;
  const lastVerdict = lastIdx >= 0 ? coach.reviews[lastIdx] : null;
  useEffect(() => {
    if (!lastVerdict || history[lastIdx]?.color !== myColor) return;
    const g = kidGroup(lastVerdict.classification);
    setPip((p) => (p ? { ...p, mood: g === 'super' ? 'cheer' : g === 'okay' ? 'happy' : g === 'weak' ? 'think' : 'oops' } : p));
  }, [lastVerdict]); // eslint-disable-line react-hooks/exhaustive-deps
  const opp: Color = myColor === 'w' ? 'b' : 'w';

  const dot = { connected: 'bg-green-400', waiting: 'bg-yellow-400 animate-pulse', connecting: 'bg-yellow-400 animate-pulse', starting: 'bg-yellow-400 animate-pulse', reconnecting: 'bg-orange-400 animate-pulse', error: 'bg-red-500', closed: 'bg-slate-500' }[status];
  const statusText = {
    starting: 'Starting…', waiting: role === 'host' ? 'Waiting for your friend to join…' : 'Waiting…', connecting: 'Connecting to room…',
    connected: 'Connected', reconnecting: 'Connection lost — reconnecting…', error: 'Connection problem', closed: 'Closed',
  }[status];

  return (
    <div>
      <PlayModeTabs active="online" />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-slate-50">Online game</h1>
          <div className="flex items-center gap-2 text-sm text-slate-300 mt-1" data-testid="link-status"><span className={`w-2.5 h-2.5 rounded-full ${dot}`} />{statusText}</div>
        </div>
        <div className="card px-4 py-2 text-center">
          <div className="label">Room code</div>
          <div className="font-mono text-2xl font-bold tracking-[0.25em] text-accent" data-testid="room-code">{code}</div>
        </div>
        <button className="btn-ghost" onClick={async () => {
          // The room owner deletes the finished/abandoned room; an unfinished game can still be resumed if you just navigate away.
          if (role === 'host' && linkRef.current?.leave) await linkRef.current.leave();
          onLeave();
        }}>Leave</button>
      </div>

      {error && <div className="card p-3 mb-4 text-sm text-red-200 border-red-500/50" data-testid="online-error">{error}{status === 'error' && <button className="btn-ghost ml-3 !py-1" onClick={() => location.reload()}>Try again</button>}</div>}

      {role === 'host' && game && !game.guestName && (
        <div className="card p-5 mb-4 border-accent/50">
          <div className="text-slate-100 font-semibold">Tell your friend this code: <span className="font-mono text-accent text-xl tracking-widest">{code}</span></div>
          <p className="text-sm text-slate-400 mt-1">They open My Chess Analyzer → Play → vs Friend → Join. Or send them this link:</p>
          <div className="flex gap-2 mt-3">
            <input readOnly className="input flex-1 text-xs" value={shareUrl} onFocus={(e) => e.target.select()} />
            <button className="btn-primary" onClick={async () => {
              try { if (navigator.share) await navigator.share({ title: 'Play chess with me', text: `Join my chess game, code ${code}`, url: shareUrl }); else { await navigator.clipboard.writeText(shareUrl); toast('Link copied'); } } catch { /* user cancelled */ }
            }}>Share</button>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        <div className="mx-auto w-full max-w-[min(100%,calc(100vh-220px))]">
          <div className="text-sm mb-2 px-1 font-semibold">{opp === 'w' ? '⚪' : '⚫'} {oppName}</div>
          <div className="relative">
            <Board id="online-board" fen={chess.fen()} boardOrientation={myColor === 'w' ? 'white' : 'black'} squareStyles={squareStyles}
              allowDragging={myTurn} canDragPiece={({ piece }) => piece.pieceType[0] === myColor && myTurn}
              onPieceDrop={({ sourceSquare, targetSquare }) => (targetSquare ? tryMove(sourceSquare as Square, targetSquare as Square) : false)}
              onSquareClick={onSquareClick} />
            {promo && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center rounded-lg" role="dialog" aria-label="Choose promotion piece">
                <div className="card p-4">
                  <div className="label mb-3 text-center">Promote to</div>
                  <div className="flex gap-2">
                    {PROMO.map((p) => (
                      <button key={p} className="w-14 h-14 text-4xl rounded-xl bg-ink-800 hover:bg-ink-700" aria-label={`Promote to ${p}`}
                        onClick={() => { const pr = promo; setPromo(null); tryMove(pr.from, pr.to, p); }}>{PROMO_ICON[p][myColor === 'w' ? 0 : 1]}</button>
                    ))}
                  </div>
                  <button className="mt-3 w-full text-xs text-slate-400" onClick={() => setPromo(null)}>Cancel</button>
                </div>
              </div>
            )}
          </div>
          <div className="text-sm mt-2 px-1 font-semibold">{myColor === 'w' ? '⚪' : '⚫'} {myName} (you)</div>
        </div>

        <div className="flex flex-col gap-4">
          {settings.moveCoach && game && lastIdx >= 0 && (
            <MoveVerdictCard review={coach.reviews[lastIdx]} san={history[lastIdx].san} moveNo={moveNumber(lastIdx)}
              who={history[lastIdx].color === myColor ? 'you' : 'opponent'} opponentName={(role === 'host' ? game.guestName : game.hostName) || 'Your friend'} checking={coach.checking} error={coach.error} />
          )}
          {pip && <PipSays mood={pip.mood} testid="pip">{pip.text}</PipSays>}
          {game?.result ? (
            <div className={`card p-4 border-2 ${iWon ? 'border-accent' : game.result === '1/2-1/2' ? 'border-slate-500' : 'border-coral/60'}`} data-testid="online-over">
              <div className="text-xl font-bold text-slate-50">{iWon ? 'You won! 🎉' : game.result === '1/2-1/2' ? 'Draw' : `${oppName} won`}</div>
              <div className="text-sm text-slate-400 mt-1">{game.reason} · {game.result}</div>
              {settings.moveCoach && <CoachTally reviews={coach.reviews} color={myColor} />}
              <div className="flex flex-wrap gap-2 mt-3">
                <button className="btn-primary flex-1" onClick={() => navigate(`review/online-${game.id}`)}>Review game</button>
                {game.rematchFrom === opp ? (
                  <button className="btn-primary flex-1" onClick={() => act({ t: 'rematchAnswer', accept: true })} data-testid="accept-rematch">Accept rematch</button>
                ) : (
                  <button className="btn-ghost flex-1" disabled={game.rematchFrom === myColor || !connected} onClick={() => act({ t: 'rematchOffer' })} data-testid="rematch">{game.rematchFrom === myColor ? 'Rematch asked…' : 'Rematch'}</button>
                )}
              </div>
            </div>
          ) : ready ? (
            <div className={`card p-3 text-sm font-bold ${myTurn ? 'text-accent border-accent/60' : 'text-slate-300'}`} data-testid="online-turn">
              {myTurn ? `Your move${chess.inCheck() ? ' — you are in check!' : ''}` : connected ? `${oppName} is thinking…` : 'Waiting for connection…'}
            </div>
          ) : null}

          {game && !game.result && game.drawOfferFrom === opp && (
            <Offer text={`${oppName} offers a draw.`} onYes={() => act({ t: 'drawAnswer', accept: true })} onNo={() => act({ t: 'drawAnswer', accept: false })} testid="draw-offer" />
          )}
          {game && !game.result && game.takebackFrom === opp && (
            <Offer text={`${oppName} wants to take back their last move.`} onYes={() => act({ t: 'takebackAnswer', accept: true })} onNo={() => act({ t: 'takebackAnswer', accept: false })} testid="takeback-offer" />
          )}

          <div className="card p-4">
            <div className="label mb-2">Moves</div>
            <div className="max-h-56 overflow-y-auto scroll-thin text-sm font-mono grid grid-cols-[2.5rem_1fr_1fr] gap-y-1" data-testid="online-moves">
              {pairs.length === 0 && <div className="col-span-3 text-slate-500 font-sans">No moves yet. White starts.</div>}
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
            {game && !game.result && ready && (
              <div className="grid grid-cols-3 gap-2 mt-3">
                <button className="btn-ghost !px-2" disabled={!connected || game.takebackFrom === myColor || history.length === 0 || chess.turn() === myColor}
                  onClick={() => act({ t: 'takebackOffer' })} data-testid="takeback">{game.takebackFrom === myColor ? 'Asked…' : '↶ Takeback'}</button>
                <button className="btn-ghost !px-2" disabled={!connected || game.drawOfferFrom === myColor} onClick={() => act({ t: 'drawOffer' })} data-testid="offer-draw">{game.drawOfferFrom === myColor ? 'Offered…' : '½ Draw'}</button>
                <ConfirmButton label="Resign" onConfirm={() => act({ t: 'resign' })} disabled={!connected} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ConnectionSettings() {
  const { toast } = useApp();
  const src = configSource();
  const cfg = getFirebaseConfig();
  const [open, setOpen] = useState(!src);
  const [text, setText] = useState('');
  return (
    <div className="card p-4 mt-6 max-w-2xl" data-testid="connection-settings">
      <button className="w-full flex items-center justify-between text-left" onClick={() => setOpen((o) => !o)}>
        <span className="text-sm">
          <span className={`inline-block w-2.5 h-2.5 rounded-full mr-2 ${src ? 'bg-green-400' : 'bg-yellow-400'}`} />
          {src ? <>Connection: <b>Firebase</b> ({cfg?.projectId}{src === 'this-device' ? ', set on this device' : ''}) — works on any network</> : <>Connection: <b>PeerJS direct</b> — usually only works on the <b>same Wi-Fi</b></>}
        </span>
        <span className="text-slate-500 text-xs">{open ? 'Hide' : 'Settings'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-2 text-xs text-slate-400">
          {!src && <p>To play from different places (mobile data, another house), connect a free Firebase project. Follow <b>FIREBASE_SETUP.md</b>. The best way is to put the config in <code>src/firebaseConfig.ts</code> and publish again, so every phone has it. For a quick test you can paste it here (this device only — the other phone must paste the same config).</p>}
          {src === 'built-in' && <p>Firebase config is built into this app. Nothing to do.</p>}
          {src === 'emulator' && <p>Using local Firebase emulators (test mode).</p>}
          {src !== 'built-in' && src !== 'emulator' && (
            <>
              <textarea className="input w-full h-28 font-mono" placeholder={'const firebaseConfig = {\n  apiKey: "...",\n  ...\n};'} value={text} onChange={(e) => setText(e.target.value)} data-testid="fb-config-input" />
              <div className="flex gap-2">
                <button className="btn-primary" disabled={!text.trim()} onClick={() => {
                  try { saveDeviceConfig(parseFirebaseConfig(text)); toast('Firebase saved on this device. Reloading…'); setTimeout(() => location.reload(), 800); }
                  catch (e) { toast((e as Error).message, 'err'); }
                }} data-testid="fb-config-save">Save on this device</button>
                {src === 'this-device' && <button className="btn-ghost" onClick={() => { saveDeviceConfig(null); location.reload(); }}>Remove</button>}
              </div>
            </>
          )}
          <p>Moves go through your own Firebase Realtime Database (Google). No game data is sent anywhere else. Finished games are saved on each phone and can be reviewed with Stockfish.</p>
        </div>
      )}
    </div>
  );
}

function Offer({ text, onYes, onNo, testid }: { text: string; onYes: () => void; onNo: () => void; testid: string }) {
  return (
    <div className="card p-4 border-accent-2/60" data-testid={testid}>
      <p className="text-sm text-slate-100">{text}</p>
      <div className="flex gap-2 mt-3">
        <button className="btn-primary flex-1" onClick={onYes}>Accept</button>
        <button className="btn-ghost flex-1" onClick={onNo}>Decline</button>
      </div>
    </div>
  );
}

function ConfirmButton({ label, onConfirm, disabled }: { label: string; onConfirm: () => void; disabled?: boolean }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => { if (!ask) return; const t = setTimeout(() => setAsk(false), 4000); return () => clearTimeout(t); }, [ask]);
  return ask ? (
    <button className="btn-danger !px-2" onClick={() => { setAsk(false); onConfirm(); }} data-testid="confirm-resign">Sure?</button>
  ) : (
    <button className="btn-danger !px-2" disabled={disabled} onClick={() => setAsk(true)} data-testid="resign">{label}</button>
  );
}
