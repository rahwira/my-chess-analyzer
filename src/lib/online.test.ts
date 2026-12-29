import { describe, it, expect } from 'vitest';
import { applyAction, colorOf, isValidCode, newGame, newRoomCode, normalizeCode, replay, validateGame, type OnlineGame } from './onlineGame';

const g0 = (): OnlineGame => newGame('g1', 'w', 'Dad', 'Kid');
const ok = (r: ReturnType<typeof applyAction>) => { if (!r.ok) throw new Error(r.error); return r.game; };

describe('room codes', () => {
  it('generates valid 6-char codes without confusing letters', () => {
    for (let i = 0; i < 200; i++) { const c = newRoomCode(); expect(isValidCode(c)).toBe(true); expect(c).not.toMatch(/[01OIL]/); }
  });
  it('normalizes typed codes', () => {
    expect(normalizeCode(' ab-c2 3d ')).toBe('ABC23D');
  });
});

describe('online game sync rules', () => {
  it('colours: host White → guest Black', () => {
    expect(colorOf(g0(), 'host')).toBe('w');
    expect(colorOf(g0(), 'guest')).toBe('b');
  });
  it('accepts legal moves in order and rejects wrong turn / wrong ply / illegal', () => {
    let g = ok(applyAction(g0(), 'w', { t: 'move', ply: 0, uci: 'e2e4' }));
    expect(applyAction(g, 'w', { t: 'move', ply: 1, uci: 'd2d4' }).ok).toBe(false); // not White's turn
    expect(applyAction(g, 'b', { t: 'move', ply: 0, uci: 'e7e5' }).ok).toBe(false); // stale ply
    expect(applyAction(g, 'b', { t: 'move', ply: 1, uci: 'e7e4' }).ok).toBe(false); // illegal
    g = ok(applyAction(g, 'b', { t: 'move', ply: 1, uci: 'e7e5' }));
    expect(g.moves).toEqual(['e2e4', 'e7e5']);
  });
  it('detects checkmate (fool\'s mate)', () => {
    let g = g0();
    for (const [c, u] of [['w', 'f2f3'], ['b', 'e7e5'], ['w', 'g2g4'], ['b', 'd8h4']] as const) g = ok(applyAction(g, c, { t: 'move', ply: g.moves.length, uci: u }));
    expect(g.result).toBe('0-1');
    expect(g.reason).toBe('Checkmate');
    expect(applyAction(g, 'w', { t: 'move', ply: 4, uci: 'a2a3' }).ok).toBe(false);
  });
  it('promotion with piece choice', () => {
    const g: OnlineGame = { ...g0(), moves: ['h2h4', 'g7g5', 'h4g5', 'g8f6', 'g5g6', 'f6e4', 'g6g7', 'e4f6'] };
    const r = ok(applyAction(g, 'w', { t: 'move', ply: 8, uci: 'g7h8n' }));
    expect(replay(r.moves).get('h8')).toEqual({ type: 'n', color: 'w' });
  });
  it('resign, draw offer/accept/decline', () => {
    expect(ok(applyAction(g0(), 'b', { t: 'resign' })).result).toBe('1-0');
    let g = ok(applyAction(g0(), 'w', { t: 'drawOffer' }));
    expect(applyAction(g, 'w', { t: 'drawAnswer', accept: true }).ok).toBe(false); // can't accept own offer
    expect(ok(applyAction(g, 'b', { t: 'drawAnswer', accept: false })).result).toBeNull();
    g = ok(applyAction(g, 'b', { t: 'drawAnswer', accept: true }));
    expect(g.result).toBe('1/2-1/2');
  });
  it('takeback only of your own last move', () => {
    let g = ok(applyAction(g0(), 'w', { t: 'move', ply: 0, uci: 'e2e4' }));
    expect(applyAction(g, 'b', { t: 'takebackOffer' }).ok).toBe(false);
    g = ok(applyAction(g, 'w', { t: 'takebackOffer' }));
    g = ok(applyAction(g, 'b', { t: 'takebackAnswer', accept: true }));
    expect(g.moves).toEqual([]);
  });
  it('a move clears pending offers', () => {
    let g = ok(applyAction(g0(), 'w', { t: 'drawOffer' }));
    g = ok(applyAction(g, 'w', { t: 'move', ply: 0, uci: 'e2e4' }));
    expect(g.drawOfferFrom).toBeNull();
  });
  it('rejects a broken synced game', () => {
    expect(validateGame({ ...g0(), moves: ['e2e5'] })).toBe(false);
    expect(validateGame({ foo: 1 })).toBe(false);
    expect(validateGame(g0())).toBe(true);
  });
});

import { parseFirebaseConfig } from './firebaseLink';
describe('pasting the Firebase config', () => {
  const js = `// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyTEST",
  authDomain: "my-chess-analyzer.firebaseapp.com",
  databaseURL: "https://my-chess-analyzer-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "my-chess-analyzer",
  storageBucket: "my-chess-analyzer.firebasestorage.app",
  messagingSenderId: "123",
  appId: "1:123:web:abc",
};`;
  it('accepts the JavaScript snippet from the console', () => {
    const c = parseFirebaseConfig(js);
    expect(c.projectId).toBe('my-chess-analyzer');
    expect(c.databaseURL).toContain('asia-southeast1');
  });
  it('accepts plain JSON', () => {
    expect(parseFirebaseConfig(JSON.stringify({ apiKey: 'a', projectId: 'p', databaseURL: 'https://p-default-rtdb.firebaseio.com' })).projectId).toBe('p');
  });
  it('explains a missing databaseURL (database not created yet)', () => {
    expect(() => parseFirebaseConfig(js.replace(/databaseURL.*\n/, ''))).toThrow(/databaseURL is missing/);
  });
  it('rejects garbage', () => {
    expect(() => parseFirebaseConfig('hello')).toThrow();
  });
});
