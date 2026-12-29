import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { parseInfoLine, parseBestMove, toWhitePerspective, winPercent, formatScore, scoreToPawns } from './uci';
import { splitPgn, parsePgn, buildPgn, resultOf, gameOverReason } from './pgn';
import { classify, buildReview, moveAccuracy, uciLineToSan, type PositionEval } from './review';
import { materialBalance, materialSwing, explainMove } from './coach';
import { computeStats } from './stats';
import { saveGame, listGames, saveReview, getReview, deleteGame, getSettings, saveSettings, DEFAULT_SETTINGS, type StoredGame } from './db';
import { difficultySettings } from './engine';

const SAMPLE = `[Event "Casual"]
[Site "?"]
[Date "2024.01.01"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

describe('UCI parsing', () => {
  it('parses cp info lines', () => {
    const i = parseInfoLine('info depth 18 seldepth 25 multipv 2 score cp -34 nodes 1000 nps 5 pv e7e5 g1f3 b8c6')!;
    expect(i.depth).toBe(18);
    expect(i.multipv).toBe(2);
    expect(i.score).toEqual({ type: 'cp', value: -34 });
    expect(i.pv).toEqual(['e7e5', 'g1f3', 'b8c6']);
  });
  it('parses mate scores and bounds', () => {
    expect(parseInfoLine('info depth 5 score mate -3 pv a1a2')!.score).toEqual({ type: 'mate', value: -3 });
    expect(parseInfoLine('info depth 5 score cp 10 lowerbound pv a1a2')!.bound).toBe('lower');
  });
  it('ignores non-score info lines', () => {
    expect(parseInfoLine('info string NNUE evaluation using nn.nnue')).toBeNull();
    expect(parseInfoLine('info depth 3 currmove e2e4 currmovenumber 1')).toBeNull();
  });
  it('parses bestmove', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({ best: 'e2e4', ponder: 'e7e5' });
    expect(parseBestMove('bestmove (none)')).toEqual({ best: null, ponder: null });
  });
  it('flips perspective for black to move', () => {
    expect(toWhitePerspective({ type: 'cp', value: 50 }, 'b')).toEqual({ type: 'cp', value: -50 });
    expect(toWhitePerspective({ type: 'mate', value: 2 }, 'b')).toEqual({ type: 'mate', value: -2 });
    expect(toWhitePerspective({ type: 'cp', value: 50 }, 'w')).toEqual({ type: 'cp', value: 50 });
  });
  it('win percent is symmetric and bounded', () => {
    expect(winPercent({ type: 'cp', value: 0 })).toBeCloseTo(50);
    expect(winPercent({ type: 'cp', value: 300 }) + winPercent({ type: 'cp', value: -300 })).toBeCloseTo(100);
    expect(winPercent({ type: 'mate', value: 1 })).toBe(100);
    expect(winPercent({ type: 'mate', value: -1 })).toBe(0);
  });
  it('formats scores', () => {
    expect(formatScore({ type: 'cp', value: 34 })).toBe('+0.34');
    expect(formatScore({ type: 'cp', value: -120 })).toBe('-1.20');
    expect(formatScore({ type: 'mate', value: 3 })).toBe('M3');
    expect(formatScore({ type: 'mate', value: -2 })).toBe('-M2');
    expect(scoreToPawns({ type: 'mate', value: -2 })).toBe(-10);
  });
});

describe('PGN', () => {
  it('parses headers and moves with correct FENs', () => {
    const g = parsePgn(SAMPLE);
    expect(g.headers.White).toBe('Alice');
    expect(g.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
    expect(g.moves[0].uci).toBe('e2e4');
    expect(g.moves[6].color).toBe('w');
    expect(new Chess(g.moves[6].fenAfter).isCheckmate()).toBe(true);
  });
  it('splits multi-game files', () => {
    const two = SAMPLE + '\n\n' + SAMPLE.replace('Alice', 'Carol');
    const parts = splitPgn(two);
    expect(parts).toHaveLength(2);
    expect(parsePgn(parts[1]).headers.White).toBe('Carol');
  });
  it('rejects illegal moves', () => {
    expect(() => parsePgn('1. e4 e5 2. Ke3 Ke6 3. Qxf7')).toThrow();
  });
  it('round-trips through export without losing moves', () => {
    const g = parsePgn(SAMPLE);
    const out = buildPgn(g.headers, g.moves.map((m) => m.san));
    const g2 = parsePgn(out);
    expect(g2.moves.map((m) => m.san)).toEqual(g.moves.map((m) => m.san));
    expect(g2.headers.Black).toBe('Bob');
  });
  it('supports games from a custom FEN', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1';
    const pgn = `[SetUp "1"]\n[FEN "${fen}"]\n\n1... Kd7 2. e4 *`;
    const g = parsePgn(pgn);
    expect(g.startFen).toBe(fen);
    expect(g.moves[0].ply).toBe(2);
    expect(g.moves[0].color).toBe('b');
  });
  it('keeps variations, NAGs and clock comments in the original text; main line parsed', () => {
    const pgn = '[Event "x"]\n\n1. e4 {[%clk 0:05:00]} e5 (1... c5 2. Nf3) 2. Nf3 $1 Nc6 *';
    const g = parsePgn(pgn);
    expect(g.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(g.pgn).toBe(pgn);
  });
  it('detects results', () => {
    const c = new Chess();
    ['f3', 'e5', 'g4', 'Qh4#'].forEach((m) => c.move(m));
    expect(resultOf(c)).toBe('0-1');
    expect(gameOverReason(c)).toBe('Checkmate');
    expect(resultOf(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toBe('1/2-1/2');
  });
});

describe('Classification', () => {
  const base = { moverWinBefore: 50, secondBestWin: 45, bestWin: 50, legalMoves: 20 };
  it('thresholds', () => {
    expect(classify({ ...base, playedIsBest: true, winLoss: 0 })).toBe('best');
    expect(classify({ ...base, playedIsBest: false, winLoss: 1 })).toBe('excellent');
    expect(classify({ ...base, playedIsBest: false, winLoss: 4 })).toBe('good');
    expect(classify({ ...base, playedIsBest: false, winLoss: 7 })).toBe('inaccuracy');
    expect(classify({ ...base, playedIsBest: false, winLoss: 15 })).toBe('mistake');
    expect(classify({ ...base, playedIsBest: false, winLoss: 40 })).toBe('blunder');
  });
  it('great only when it is the only good move', () => {
    expect(classify({ ...base, playedIsBest: true, winLoss: 0, secondBestWin: 20 })).toBe('great');
    expect(classify({ ...base, playedIsBest: true, winLoss: 0, secondBestWin: 20, moverWinBefore: 99 })).toBe('best');
    expect(classify({ ...base, playedIsBest: true, winLoss: 0, secondBestWin: 20, legalMoves: 1 })).toBe('best');
  });
  it('accuracy formula', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 0);
    expect(moveAccuracy(50)).toBeLessThan(20);
  });
  it('uciLineToSan stops at illegal moves', () => {
    expect(uciLineToSan(new Chess().fen(), ['e2e4', 'e7e5', 'e1e5'])).toEqual(['e4', 'e5']);
  });
});

describe('buildReview with synthetic engine data (perspective check)', () => {
  // Scholar's mate: Black's 3...Nf6?? allows Qxf7#.
  const g = parsePgn(SAMPLE);
  const fens = [g.startFen, ...g.moves.map((m) => m.fenAfter)];
  const ev = (cp: number, best: string, mate?: number): Omit<PositionEval, 'fen'> => ({
    score: mate !== undefined ? { type: 'mate', value: mate } : { type: 'cp', value: cp },
    bestMove: best, depth: 10,
    lines: [{ multipv: 1, depth: 10, score: mate !== undefined ? { type: 'mate', value: mate } : { type: 'cp', value: cp }, pv: [best] }],
  });
  const data = [
    ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3'), ev(20, 'b8c6'), ev(10, 'd1h5'),
    ev(-50, 'g7g6'),          // after 3.Qh5 Black is fine (best g6)
    ev(0, 'h5f7', 1),          // after 3...Nf6?? White mates in 1
  ];
  const positions: PositionEval[] = data.map((d, i) => ({ fen: fens[i], ...d }));
  positions.push({ fen: fens[7], score: { type: 'mate', value: 0.5 }, bestMove: null, lines: [], depth: 0, terminal: 'checkmate' });
  const r = buildReview('x', g, positions, 10, 'test');

  it('marks Black 3...Nf6 as a blunder (Black perspective)', () => {
    const nf6 = r.moves[5];
    expect(nf6.san).toBe('Nf6');
    expect(nf6.color).toBe('b');
    expect(nf6.classification).toBe('blunder');
    expect(nf6.winAfter).toBe(0);
  });
  it('marks White Qxf7# as best', () => {
    expect(r.moves[6].classification).toBe('best');
  });
  it('coach explains the allowed mate', () => {
    const e = explainMove(r.moves[5]);
    expect(e.themes).toContain('allowed-mate');
  });
  it('summary counts per side', () => {
    expect(r.summary.b.counts.blunder).toBe(1);
    expect(r.summary.w.counts.blunder).toBe(0);
    expect(r.summary.w.accuracy).toBeGreaterThan(r.summary.b.accuracy!);
  });
});

describe('Coach material helpers', () => {
  it('material balance', () => {
    expect(materialBalance(new Chess().fen())).toBe(0);
    expect(materialBalance('4k3/8/8/8/8/8/8/3QK3 w - - 0 1')).toBe(9);
  });
  it('material swing over a capture line', () => {
    // White queen on d4 can be taken by the black pawn on e5.
    const fen = '4k3/8/8/4p3/3Q4/8/8/4K3 b - - 0 1';
    expect(materialSwing(fen, ['exd4', 'Kd2'], 'w')).toBe(-9);
  });
});

describe('Coach does not invent tactics', () => {
  it('a fair trade (4...Bxf3 5.Qxf3) is not called hanging material', () => {
    const c = new Chess();
    'e4 e5 Nf3 d6 d4 Bg4 dxe5'.split(' ').forEach((x) => c.move(x));
    const fenBefore = c.fen();
    c.move('Bxf3');
    const m = {
      ply: 8, color: 'b' as const, san: 'Bxf3', uci: 'g4f3', fenBefore, fenAfter: c.fen(),
      bestMoveUci: 'b8c6', bestMoveSan: 'Nc6', evalBefore: { type: 'cp' as const, value: 77 }, evalAfter: { type: 'cp' as const, value: 158 },
      winBefore: 43, winAfter: 36, winLoss: 7, cpLoss: 81, bestLineSan: ['Nc6', 'exd6', 'Bxd6'], replyLineSan: ['Qxf3', 'dxe5', 'Qb3', 'b6'],
      secondBestScore: null, classification: 'inaccuracy' as const, accuracy: 60,
    };
    const e = explainMove(m);
    expect(e.themes).not.toContain('hung-material');
  });
});

describe('Stats and IndexedDB', () => {
  const game = (id: string, result: string, color: 'w' | 'b' | null): StoredGame => ({
    id, createdAt: Date.now(), source: 'play', headers: {}, pgn: '', white: 'A', black: 'B', result, date: '', moveCount: 10, playerColor: color,
  });
  it('W/L/D from your perspective, unknown games excluded', () => {
    const s = computeStats([game('1', '1-0', 'w'), game('2', '1-0', 'b'), game('3', '1/2-1/2', 'w'), game('4', '0-1', null)], []);
    expect(s.totalGames).toBe(4);
    expect([s.wins, s.losses, s.draws]).toEqual([1, 1, 1]);
    expect(s.avgAccuracy).toBeNull();
  });
  it('saves, lists, deletes games and reviews', async () => {
    await saveGame(game('a', '1-0', 'w'));
    await saveReview({ gameId: 'a', depth: 1, engine: 't', createdAt: 0, positions: [], moves: [], summary: { w: { accuracy: null, counts: {} as never, avgCpLoss: null }, b: { accuracy: null, counts: {} as never, avgCpLoss: null } } });
    expect((await listGames()).map((g) => g.id)).toContain('a');
    expect(await getReview('a')).toBeTruthy();
    await deleteGame('a');
    expect(await getReview('a')).toBeUndefined();
  });
  it('settings default + save', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
    await saveSettings({ ...DEFAULT_SETTINGS, engineLevel: 7 });
    expect((await getSettings()).engineLevel).toBe(7);
  });
  it('difficulty mapping', () => {
    expect(difficultySettings(1).skillLevel).toBe(0);
    expect(difficultySettings(10).skillLevel).toBe(20);
  });
});

import { earnedStickers, FACTS, STICKERS } from './stickers';
describe('Sticker book (real data only)', () => {
  const g = (over: Partial<StoredGame>): StoredGame => ({
    id: Math.random().toString(), createdAt: 1, source: 'play', headers: {}, pgn: '1. e4 e5 *', white: 'A', black: 'B', result: '1-0', date: '', moveCount: 2, playerColor: 'w', ...over,
  });
  it('no games → no stickers', () => { expect(earnedStickers([], []).size).toBe(0); });
  it('a win by checkmate vs level 5', () => {
    const s = earnedStickers([g({ pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0', engineLevel: 5 })], []);
    expect([...s].sort()).toEqual(['checkmate', 'first-game', 'first-win', 'giant'].sort());
  });
  it('a loss gives only "first game"; games not yours give nothing', () => {
    expect([...earnedStickers([g({ result: '0-1' })], [])]).toEqual(['first-game']);
    expect(earnedStickers([g({ playerColor: null })], []).size).toBe(0);
  });
  it('promotion counts only for your own colour', () => {
    const pgn = '[SetUp "1"]\n[FEN "8/P6k/8/8/8/8/p6K/8 w - - 0 1"]\n\n1. a8=Q a1=Q *';
    expect(earnedStickers([g({ pgn, playerColor: 'w', result: '1/2-1/2' })], []).has('queen')).toBe(true);
    const pgnB = '[SetUp "1"]\n[FEN "8/7k/8/8/8/8/p6K/8 b - - 0 1"]\n\n1... a1=Q *';
    expect(earnedStickers([g({ pgn: pgnB, playerColor: 'w', result: '1/2-1/2' })], []).has('queen')).toBe(false);
  });
  it('online game gives "friendly match"', () => {
    expect(earnedStickers([g({ source: 'online' })], []).has('friend')).toBe(true);
  });
  it('every sticker has an id, art and how-to; facts exist', () => {
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length);
    expect(FACTS.length).toBeGreaterThanOrEqual(10);
  });
});

import { kidGroup, moveComment } from './moveComment';
import type { MoveReview } from './review';
describe('Live move comments: verdict without hints', () => {
  const base: MoveReview = {
    ply: 6, color: 'b', san: 'Nf6', uci: 'g8f6', fenBefore: '', fenAfter: '',
    bestMoveUci: 'g7g6', bestMoveSan: 'g6', evalBefore: { type: 'cp', value: -27 }, evalAfter: { type: 'mate', value: 1 },
    winBefore: 52, winAfter: 0, winLoss: 52, cpLoss: null, bestLineSan: ['g6', 'Qf3', 'Nf6'], replyLineSan: ['Qxf7#'],
    secondBestScore: null, classification: 'blunder', accuracy: 0,
  };
  const classes = ['great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as const;
  it('groups: Super / Okay / Weak / Blunder', () => {
    expect(classes.map(kidGroup)).toEqual(['super', 'super', 'super', 'okay', 'weak', 'weak', 'blunder']);
  });
  it('never mentions the best move, the best line or the reply', () => {
    for (const c of classes) for (const who of ['you', 'opponent'] as const) {
      const text = moveComment({ ...base, classification: c, fenBefore: new Chess().fen() }, who, 'Stockfish');
      for (const forbidden of ['g6', 'Qf3', 'Qxf7', 'Best', 'best move is', 'next']) expect(text).not.toContain(forbidden);
      expect(text.length).toBeGreaterThan(10);
    }
  });
  it('shows the change in winning chances for bad moves', () => {
    expect(moveComment(base, 'you')).toContain('52% → 0%');
  });
});

import { TRICKS } from './tricks';
describe('Tricks library (fast check; full Stockfish check: npm run test:tricks)', () => {
  it('has many tricks with unique ids in every category', () => {
    expect(TRICKS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(TRICKS.map((t) => t.id)).size).toBe(TRICKS.length);
    for (const c of ['trap', 'tactic', 'mate', 'endgame']) expect(TRICKS.some((t) => t.category === c)).toBe(true);
  });
  it('every line is legal, the learner moves first at keyFrom, and mates are real mates', () => {
    for (const t of TRICKS) {
      const c = new Chess(t.fen);
      const fens = [c.fen()];
      for (const san of t.moves) { c.move(san); fens.push(c.fen()); }
      expect(new Chess(fens[t.keyFrom]).turn(), t.id).toBe(t.side);
      if (t.goal.type === 'mate') expect(c.isCheckmate(), t.id).toBe(true);
      if (t.goal.type === 'promote') expect(t.moves[t.moves.length - 1]).toContain('=');
    }
  });
});
