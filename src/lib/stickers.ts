// Sticker book: small rewards earned from REAL games stored on this device.
import type { StoredGame } from './db';
import type { GameReview } from './review';
import { outcomeFor, myMoves } from './stats';
import { parsePgn } from './pgn';

export interface Sticker {
  id: string;
  art: string;     // big emoji used as the sticker picture
  title: string;
  how: string;     // how to earn it (shown while locked)
  color: string;   // sticker background
}

export const STICKERS: Sticker[] = [
  { id: 'first-game', art: '🎉', title: 'First game', how: 'Finish a game', color: '#7cc4ff' },
  { id: 'first-win', art: '🏆', title: 'First win', how: 'Win a game', color: '#ffc93c' },
  { id: 'checkmate', art: '👑', title: 'Checkmate hero', how: 'Win by checkmate', color: '#ffb4e1' },
  { id: 'giant', art: '🐉', title: 'Giant slayer', how: 'Beat Stockfish level 5 or higher', color: '#ff7a6b' },
  { id: 'queen', art: '✨', title: 'Pawn power-up', how: 'Promote a pawn', color: '#c4a7ff' },
  { id: 'friend', art: '🤝', title: 'Friendly match', how: 'Finish an online game with a friend', color: '#34d399' },
  { id: 'detective', art: '🔍', title: 'Detective', how: 'Review 3 of your games', color: '#9be7ff' },
  { id: 'clean', art: '🧼', title: 'Clean game', how: 'A reviewed game with no blunders (10+ moves)', color: '#b8f2c9' },
  { id: 'sharp', art: '🎯', title: 'Sharp eye', how: 'Get 80+ accuracy in a reviewed game', color: '#ffd59e' },
  { id: 'great', art: '💡', title: 'Only move!', how: 'Find a "Great" move (the only good one)', color: '#a5d8ff' },
  { id: 'marathon', art: '🏃', title: 'Marathon', how: 'Play a game of 40+ moves', color: '#ffe08a' },
  { id: 'ten', art: '🔟', title: 'Ten games', how: 'Finish 10 of your games', color: '#d0bfff' },
  { id: 'trickster', art: '🎩', title: 'Trick master', how: 'Complete 10 tricks in "Try it yourself"', color: '#ffcf99' },
];

/** Which stickers are earned. Pure function over stored data. */
export function earnedStickers(games: StoredGame[], reviews: GameReview[], tricksDone = 0): Set<string> {
  const got = new Set<string>();
  if (tricksDone >= 10) got.add('trickster');
  const mine = games.filter((g) => g.playerColor && g.result !== '*');
  const rmap = new Map(reviews.map((r) => [r.gameId, r]));
  if (mine.length >= 1) got.add('first-game');
  if (mine.length >= 10) got.add('ten');
  let reviewedMine = 0;
  for (const g of mine) {
    const won = outcomeFor(g) === 'win';
    if (won) got.add('first-win');
    if (won && /#\s*(\{[^}]*\}\s*)?(1-0|0-1)?\s*$/.test(g.pgn.trim())) got.add('checkmate');
    if (won && g.source === 'play' && (g.engineLevel ?? 0) >= 5) got.add('giant');
    if (g.source === 'online') got.add('friend');
    if (g.moveCount >= 80) got.add('marathon');
    if (myPromotion(g)) got.add('queen');
    const r = rmap.get(g.id);
    if (!r) continue;
    const mv = myMoves(g, r);
    if (!mv.length) continue;
    reviewedMine++;
    if (mv.length >= 10 && !mv.some((m) => m.classification === 'blunder')) got.add('clean');
    const acc = r.summary[g.playerColor!].accuracy;
    if (mv.length >= 10 && acc !== null && acc >= 80) got.add('sharp');
    if (mv.some((m) => m.classification === 'great')) got.add('great');
  }
  if (reviewedMine >= 3) got.add('detective');
  return got;
}

/** Did you promote a pawn? Uses chess.js to read the moves, so colours are always right. */
function myPromotion(g: StoredGame): boolean {
  if (!g.pgn.includes('=')) return false;
  try { return parsePgn(g.pgn).moves.some((m) => m.color === g.playerColor && m.san.includes('=')); } catch { return false; }
}

const SEEN_KEY = 'mca-stickers-seen';
function seenIds(): string[] {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); } catch { return []; }
}
/** Earned stickers that have not been celebrated yet. */
export function newStickers(earned: Set<string>): Sticker[] {
  const seen = seenIds();
  return STICKERS.filter((s) => earned.has(s.id) && !seen.includes(s.id));
}
export function markStickersSeen(ids: string[]): void {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seenIds(), ...ids])])); } catch { /* ignore */ }
}

/** Fun chess facts Pip shares on the home screen. */
export const FACTS: string[] = [
  'The knight is the only piece that can jump over other pieces.',
  'White has 20 possible first moves: 16 pawn moves and 4 knight moves.',
  'After one move each, there are already 400 possible positions.',
  "The fastest checkmate, called Fool's Mate, happens on Black's 2nd move.",
  'Castling is the only move where you move two of your own pieces at once.',
  'A pawn that reaches the far side can become a queen, rook, bishop or knight. You choose!',
  'Bishops stay on the same colour squares for the whole game.',
  'Players count material: a pawn is 1, knight and bishop about 3, rook 5, queen 9.',
  'Stalemate is a draw: the player to move has no legal move but is not in check.',
  'En passant: if a pawn jumps two squares and lands right next to yours, you may capture it as if it moved one.',
  'The word "checkmate" comes from Persian "shāh māt", roughly "the king is helpless".',
  'The queen got her long-range powers around 500 years ago. Before that she moved just one square diagonally.',
];
