import { useEffect, useState } from 'react';
import { listGames, listReviews, type StoredGame } from '../lib/db';
import type { GameReview } from '../lib/review';
import { computeStats, type PlayerStats } from '../lib/stats';
import { useApp } from '../components/ui';

export interface Data { games: StoredGame[]; reviews: GameReview[]; stats: PlayerStats }

/** Loads games + reviews from IndexedDB and computes stats. Reloads when data changes. */
export function useData(): Data | null {
  const { dataVersion } = useApp();
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([listGames(), listReviews()]).then(([games, reviews]) => {
      if (alive) setD({ games, reviews, stats: computeStats(games, reviews) });
    });
    return () => { alive = false; };
  }, [dataVersion]);
  return d;
}
