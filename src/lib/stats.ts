// Statistics for Dashboard / My Progress — computed only from REAL stored games & reviews.
import type { StoredGame } from './db';
import { emptyCounts, type Classification, type GameReview, type MoveReview } from './review';
import { explainMove, type Theme } from './coach';

export interface PlayerStats {
  totalGames: number;
  myGames: number;           // games where we know which side you played
  wins: number;
  losses: number;
  draws: number;
  unfinished: number;
  reviewedMyGames: number;
  moveCounts: Record<Classification, number>;
  avgAccuracy: number | null;
  themes: { theme: Theme; count: number; example?: { gameId: string; ply: number; san: string } }[];
  trend: { gameId: string; label: string; date: number; accuracy: number; blunders: number; mistakes: number; inaccuracies: number }[];
}

export function outcomeFor(g: StoredGame): 'win' | 'loss' | 'draw' | 'unfinished' | null {
  if (!g.playerColor) return null;
  if (g.result === '1/2-1/2') return 'draw';
  if (g.result === '1-0') return g.playerColor === 'w' ? 'win' : 'loss';
  if (g.result === '0-1') return g.playerColor === 'b' ? 'win' : 'loss';
  return 'unfinished';
}

export function myMoves(g: StoredGame, r: GameReview): MoveReview[] {
  return g.playerColor ? r.moves.filter((m) => m.color === g.playerColor) : [];
}

export function computeStats(games: StoredGame[], reviews: GameReview[]): PlayerStats {
  const rmap = new Map(reviews.map((r) => [r.gameId, r]));
  const s: PlayerStats = {
    totalGames: games.length, myGames: 0, wins: 0, losses: 0, draws: 0, unfinished: 0,
    reviewedMyGames: 0, moveCounts: emptyCounts(), avgAccuracy: null, themes: [], trend: [],
  };
  const themeMap = new Map<Theme, PlayerStats['themes'][number]>();
  const accs: number[] = [];
  for (const g of games) {
    const o = outcomeFor(g);
    if (o) {
      s.myGames++;
      if (o === 'win') s.wins++; else if (o === 'loss') s.losses++; else if (o === 'draw') s.draws++; else s.unfinished++;
    }
    const r = rmap.get(g.id);
    if (!r || !g.playerColor) continue;
    const mine = myMoves(g, r);
    if (!mine.length) continue;
    s.reviewedMyGames++;
    mine.forEach((m) => s.moveCounts[m.classification]++);
    const acc = r.summary[g.playerColor].accuracy;
    if (acc !== null) accs.push(acc);
    for (const m of mine) {
      if (!['inaccuracy', 'mistake', 'blunder'].includes(m.classification)) continue;
      for (const t of explainMove(m).themes) {
        const e = themeMap.get(t) ?? { theme: t, count: 0 };
        e.count++;
        if (!e.example || m.classification === 'blunder') e.example = { gameId: g.id, ply: m.ply, san: m.san };
        themeMap.set(t, e);
      }
    }
    s.trend.push({
      gameId: g.id,
      label: new Date(g.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      date: g.createdAt,
      accuracy: acc !== null ? Math.round(acc * 10) / 10 : 0,
      blunders: mine.filter((m) => m.classification === 'blunder').length,
      mistakes: mine.filter((m) => m.classification === 'mistake').length,
      inaccuracies: mine.filter((m) => m.classification === 'inaccuracy').length,
    });
  }
  s.avgAccuracy = accs.length ? accs.reduce((a, b) => a + b, 0) / accs.length : null;
  s.themes = [...themeMap.values()].sort((a, b) => b.count - a.count);
  s.trend.sort((a, b) => a.date - b.date);
  return s;
}
