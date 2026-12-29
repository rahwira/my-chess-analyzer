// PGN = Portable Game Notation, the standard text format for chess games.
import { Chess, DEFAULT_POSITION, type Move } from 'chess.js';

export interface ParsedMove {
  ply: number;          // 1 = White's first move
  san: string;          // e.g. "Nf3"
  uci: string;          // e.g. "g1f3"
  color: 'w' | 'b';
  fenBefore: string;
  fenAfter: string;
}

export interface ParsedGame {
  headers: Record<string, string>;
  startFen: string;
  moves: ParsedMove[];
  pgn: string;          // original text, kept so nothing is lost on export
}

/** Split a file that may contain many games into one string per game. */
export function splitPgn(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/^﻿/, '').split('\n');
  const games: string[] = [];
  let cur: string[] = [];
  let seenMoves = false;
  for (const line of lines) {
    const isHeader = /^\s*\[\w+\s+".*"\]\s*$/.test(line);
    if (isHeader && seenMoves) {
      games.push(cur.join('\n').trim());
      cur = [];
      seenMoves = false;
    }
    if (!isHeader && line.trim() !== '') seenMoves = true;
    cur.push(line);
  }
  const last = cur.join('\n').trim();
  if (last) games.push(last);
  return games.filter((g) => g.length > 0);
}

function uciOf(m: Move): string {
  return m.from + m.to + (m.promotion ?? '');
}

/** Parse one game. Throws a friendly Error if the PGN is invalid or has an illegal move. */
export function parsePgn(pgn: string): ParsedGame {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn, { strict: false });
  } catch (e) {
    throw new Error('Could not read this PGN: ' + (e instanceof Error ? e.message : String(e)));
  }
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(chess.getHeaders())) if (v != null) headers[k] = String(v);
  const history = chess.history({ verbose: true });
  const startFen = history.length > 0 ? history[0].before : headers.FEN ?? DEFAULT_POSITION;
  const firstColor = new Chess(startFen).turn();
  const startPly = firstColor === 'w' ? 1 : 2;
  const moves: ParsedMove[] = history.map((m, i) => ({
    ply: startPly + i,
    san: m.san,
    uci: uciOf(m),
    color: m.color,
    fenBefore: m.before,
    fenAfter: m.after,
  }));
  return { headers, startFen, moves, pgn: pgn.trim() };
}

/** Build a PGN from a list of SAN moves (used for games played in the app). */
export function buildPgn(headers: Record<string, string>, sanMoves: string[], startFen?: string): string {
  const chess = new Chess(startFen ?? DEFAULT_POSITION);
  for (const san of sanMoves) chess.move(san);
  for (const [k, v] of Object.entries(headers)) chess.setHeader(k, v);
  if (startFen && startFen !== DEFAULT_POSITION) {
    chess.setHeader('SetUp', '1');
    chess.setHeader('FEN', startFen);
  }
  return chess.pgn();
}

/** Result string from a finished chess.js position. */
export function resultOf(chess: Chess): '1-0' | '0-1' | '1/2-1/2' | '*' {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? '0-1' : '1-0';
  if (chess.isDraw() || chess.isStalemate()) return '1/2-1/2';
  return '*';
}

export function gameOverReason(chess: Chess): string | null {
  if (chess.isCheckmate()) return 'Checkmate';
  if (chess.isStalemate()) return 'Stalemate (draw)';
  if (chess.isInsufficientMaterial()) return 'Draw — not enough pieces to checkmate';
  if (chess.isThreefoldRepetition()) return 'Draw — same position three times';
  if (chess.isDrawByFiftyMoves()) return 'Draw — 50-move rule';
  return null;
}
