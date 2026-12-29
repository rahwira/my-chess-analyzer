// Online game rules shared by both players (pure functions → easy to test).
// Both phones keep the same game state. Every incoming message is checked with chess.js,
// so an illegal or out-of-order move is rejected and the phones re-sync from the host.
import { Chess } from 'chess.js';
import { gameOverReason, resultOf } from './pgn';

export type Color = 'w' | 'b';

export interface OnlineGame {
  id: string;
  hostColor: Color;
  hostName: string;
  guestName: string;
  moves: string[];                 // UCI moves, e.g. "e2e4"
  result: '1-0' | '0-1' | '1/2-1/2' | null;
  reason: string | null;
  drawOfferFrom: Color | null;
  takebackFrom: Color | null;
  rematchFrom: Color | null;
  startedAt: number;
}

export type Msg =
  | { t: 'hello'; name: string; v: number }
  | { t: 'sync'; game: OnlineGame }
  | { t: 'needSync' }
  | { t: 'move'; ply: number; uci: string }
  | { t: 'resign' }
  | { t: 'drawOffer' } | { t: 'drawAnswer'; accept: boolean }
  | { t: 'takebackOffer' } | { t: 'takebackAnswer'; accept: boolean }
  | { t: 'rematchOffer' } | { t: 'rematchAnswer'; accept: boolean }
  | { t: 'ping' } | { t: 'pong' };

export const PROTOCOL_VERSION = 1;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L confusion

export function newRoomCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
export function isValidCode(code: string): boolean {
  return code.length === 6 && [...code].every((c) => CODE_CHARS.includes(c));
}

export function newGame(id: string, hostColor: Color, hostName: string, guestName: string): OnlineGame {
  return { id, hostColor, hostName, guestName, moves: [], result: null, reason: null, drawOfferFrom: null, takebackFrom: null, rematchFrom: null, startedAt: Date.now() };
}

export function replay(moves: string[]): Chess {
  const c = new Chess();
  for (const u of moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c;
}

/** Returns the colour that `role` plays. */
export function colorOf(g: OnlineGame, role: 'host' | 'guest'): Color {
  return role === 'host' ? g.hostColor : g.hostColor === 'w' ? 'b' : 'w';
}
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

function withGameOver(g: OnlineGame): OnlineGame {
  if (g.result) return g;
  const c = replay(g.moves);
  const reason = gameOverReason(c);
  if (!reason) return g;
  const r = resultOf(c);
  return { ...g, result: r === '*' ? null : r, reason };
}

export type ApplyResult = { ok: true; game: OnlineGame } | { ok: false; error: string };

/** Apply an action made by player `by` (the sender of a message, or yourself). */
export function applyAction(g: OnlineGame, by: Color, msg: Msg): ApplyResult {
  switch (msg.t) {
    case 'move': {
      if (g.result) return { ok: false, error: 'game is over' };
      if (msg.ply !== g.moves.length) return { ok: false, error: `out of order (ply ${msg.ply}, have ${g.moves.length})` };
      const c = replay(g.moves);
      if (c.turn() !== by) return { ok: false, error: 'not your turn' };
      try {
        c.move({ from: msg.uci.slice(0, 2), to: msg.uci.slice(2, 4), promotion: msg.uci[4] });
      } catch {
        return { ok: false, error: 'illegal move ' + msg.uci };
      }
      return { ok: true, game: withGameOver({ ...g, moves: [...g.moves, msg.uci], drawOfferFrom: null, takebackFrom: null }) };
    }
    case 'resign':
      if (g.result) return { ok: false, error: 'game is over' };
      return { ok: true, game: { ...g, result: by === 'w' ? '0-1' : '1-0', reason: `${by === 'w' ? 'White' : 'Black'} resigned`, drawOfferFrom: null, takebackFrom: null } };
    case 'drawOffer':
      if (g.result) return { ok: false, error: 'game is over' };
      return { ok: true, game: { ...g, drawOfferFrom: by } };
    case 'drawAnswer':
      if (g.drawOfferFrom !== other(by)) return { ok: false, error: 'no draw offer to answer' };
      return { ok: true, game: msg.accept ? { ...g, result: '1/2-1/2', reason: 'Draw agreed', drawOfferFrom: null } : { ...g, drawOfferFrom: null } };
    case 'takebackOffer': {
      // You may take back only your own last move (it is now the opponent's turn).
      if (g.result || g.moves.length === 0) return { ok: false, error: 'nothing to take back' };
      if (replay(g.moves).turn() === by) return { ok: false, error: 'can only take back your own last move' };
      return { ok: true, game: { ...g, takebackFrom: by } };
    }
    case 'takebackAnswer':
      if (g.takebackFrom !== other(by)) return { ok: false, error: 'no takeback request to answer' };
      return { ok: true, game: msg.accept ? { ...g, moves: g.moves.slice(0, -1), takebackFrom: null, drawOfferFrom: null } : { ...g, takebackFrom: null } };
    case 'rematchOffer':
      if (!g.result) return { ok: false, error: 'game not finished' };
      return { ok: true, game: { ...g, rematchFrom: by } };
    default:
      return { ok: false, error: 'not a game action' };
  }
}

/** Check a game received from the other phone (sync) before trusting it. */
export function validateGame(g: unknown): g is OnlineGame {
  if (!g || typeof g !== 'object') return false;
  const x = g as OnlineGame;
  if (typeof x.id !== 'string' || (x.hostColor !== 'w' && x.hostColor !== 'b') || !Array.isArray(x.moves)) return false;
  try { replay(x.moves); } catch { return false; }
  return true;
}

export function sanMoves(moves: string[]): string[] {
  const c = new Chess();
  return moves.map((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
}
