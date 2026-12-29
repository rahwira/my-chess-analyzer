// What Pip says after a move. Based only on facts of the move itself (no engine opinion during play).
import type { PipMood } from '../components/Pip';

const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export interface PipLine { mood: PipMood; text: string }
interface MoveFacts { san: string; captured?: string; promotion?: string; flags: string }

const CALM_YOU = ['Nice move! Now watch what your opponent does.', 'Good! Keep your pieces working together.', 'Moving along! Is every piece safe?', 'Your turn is done. Let\'s see the reply…'];
const CALM_OPP = ['Your move! Look for checks, captures and attacks.', 'Your turn. What is your opponent planning?', 'Your move! Can any of your pieces be taken?', 'Think first, then move. You\'ve got this!'];

export function pipReaction(m: MoveFacts, byYou: boolean, ply: number, opponent = 'Stockfish'): PipLine {
  const pick = (arr: string[]) => arr[ply % arr.length];
  if (byYou) {
    if (m.promotion) return { mood: 'cheer', text: `Wow! Your pawn became a ${NAMES[m.promotion]}!` };
    if (m.san.includes('+')) return { mood: 'wow', text: 'Check! Nice attack!' };
    if (m.flags.includes('k') || m.flags.includes('q')) return { mood: 'happy', text: 'Castled! Your king is safe in its castle. 🏰' };
    if (m.captured) return { mood: 'happy', text: `Yum! You captured a ${NAMES[m.captured]}.` };
    return { mood: 'happy', text: pick(CALM_YOU) };
  }
  if (m.promotion) return { mood: 'wow', text: `Whoa, ${opponent} made a new ${NAMES[m.promotion]}!` };
  if (m.san.includes('+')) return { mood: 'wow', text: 'Check! Protect your king!' };
  if (m.captured) return { mood: 'oops', text: `Oh no, your ${NAMES[m.captured]} was taken. Can you win something back?` };
  return { mood: 'think', text: pick(CALM_OPP) };
}

export function pipGameOver(result: 'win' | 'loss' | 'draw', reason: string): PipLine {
  if (result === 'win') return { mood: 'cheer', text: reason === 'Checkmate' ? 'CHECKMATE! You did it! 🎉' : 'You won! Amazing!' };
  if (result === 'draw') return { mood: 'happy', text: 'A draw! Nobody lost — well defended.' };
  return { mood: 'oops', text: 'Good fight! Every loss teaches something. Let\'s review it!' };
}
