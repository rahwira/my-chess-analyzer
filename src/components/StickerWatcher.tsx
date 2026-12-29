import { useEffect } from 'react';
import { useApp } from './ui';
import { useData } from '../pages/useData';
import { learnedTricks } from '../lib/trickProgress';
import { earnedStickers, markStickersSeen, newStickers } from '../lib/stickers';
import { confetti, play } from '../lib/fx';

/** Watches saved games; when a new sticker is earned, shows it with confetti and a sound. */
export function StickerWatcher() {
  const data = useData();
  const { toast } = useApp();
  useEffect(() => {
    if (!data) return;
    const fresh = newStickers(earnedStickers(data.games, data.reviews, learnedTricks().length));
    if (!fresh.length) return;
    const t = setTimeout(() => {
      markStickersSeen(fresh.map((s) => s.id));
      confetti(90);
      play('sticker');
      toast(
        <a href="#/dashboard" className="flex items-center gap-3" data-testid="new-sticker">
          <span className="flex -space-x-2">{fresh.slice(0, 3).map((s) => <span key={s.id} className="w-11 h-11 rounded-full grid place-items-center text-2xl border-2 border-ink-950" style={{ background: s.color }}>{s.art}</span>)}</span>
          <span><span className="block text-base font-display">New sticker{fresh.length > 1 ? 's' : ''}!</span><span className="font-semibold">{fresh.map((s) => s.title).join(', ')}</span></span>
        </a>,
        'big',
      );
    }, 900); // after the game-over moment
    return () => clearTimeout(t);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
