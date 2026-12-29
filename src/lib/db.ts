// Local database (IndexedDB) — everything stays on this device. No account needed.
import { openDB, type IDBPDatabase } from 'idb';
import type { GameReview } from './review';

export interface StoredGame {
  id: string;
  createdAt: number;
  source: 'play' | 'import' | 'online';
  headers: Record<string, string>;
  pgn: string;
  white: string;
  black: string;
  result: string;              // "1-0", "0-1", "1/2-1/2", "*"
  date: string;
  moveCount: number;           // number of plies
  /** Which side YOU played. null = not your game (only counted in totals). */
  playerColor: 'w' | 'b' | null;
  termination?: string;
  engineLevel?: number;
}

export interface Settings {
  playerName: string;
  engineLevel: number;   // 1..10 for Play
  reviewDepth: number;   // depth for Game Review
  liveDepth: number;     // depth for live position analysis
  multiPv: number;       // lines shown in live analysis
  sound: boolean;        // little sound effects
  pieceStyle: '3d' | 'classic';
  moveCoach: boolean;    // live Super/Okay/Weak/Blunder verdict for every move
}

export const DEFAULT_SETTINGS: Settings = {
  playerName: 'Me',
  engineLevel: 3,
  reviewDepth: 12,
  liveDepth: 16,
  multiPv: 3,
  sound: true,
  pieceStyle: '3d',
  moveCoach: true,
};

const DB_NAME = 'my-chess-analyzer';
let dbp: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbp) {
    dbp = openDB(DB_NAME, 1, {
      upgrade(d) {
        const games = d.createObjectStore('games', { keyPath: 'id' });
        games.createIndex('createdAt', 'createdAt');
        d.createObjectStore('reviews', { keyPath: 'gameId' });
        d.createObjectStore('settings');
      },
    });
  }
  return dbp;
}

export function newId(): string {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
}

export async function saveGame(g: StoredGame): Promise<void> { await (await db()).put('games', g); }
export async function getGame(id: string): Promise<StoredGame | undefined> { return (await db()).get('games', id); }
export async function listGames(): Promise<StoredGame[]> {
  const all = (await (await db()).getAll('games')) as StoredGame[];
  return all.sort((a, b) => b.createdAt - a.createdAt);
}
export async function deleteGame(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['games', 'reviews'], 'readwrite');
  await Promise.all([tx.objectStore('games').delete(id), tx.objectStore('reviews').delete(id), tx.done]);
}

export async function saveReview(r: GameReview): Promise<void> { await (await db()).put('reviews', r); }
export async function getReview(gameId: string): Promise<GameReview | undefined> { return (await db()).get('reviews', gameId); }
export async function listReviews(): Promise<GameReview[]> { return (await db()).getAll('reviews'); }

export async function getSettings(): Promise<Settings> {
  const s = (await (await db()).get('settings', 'main')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}
export async function saveSettings(s: Settings): Promise<void> { await (await db()).put('settings', s, 'main'); }

/** For tests only. */
export function _resetDbHandle(): void { dbp = null; }
