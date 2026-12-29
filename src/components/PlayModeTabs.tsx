/** Switch between playing Stockfish and playing a friend online. */
export function PlayModeTabs({ active }: { active: 'engine' | 'online' }) {
  return (
    <div className="inline-flex rounded-full bg-ink-850 border-2 border-ink-700 p-1 mb-4" role="tablist">
      <a href="#/play" role="tab" aria-selected={active === 'engine'} className={`px-3 sm:px-4 py-2 rounded-full text-sm font-bold ${active === 'engine' ? 'bg-accent text-ink-950' : 'text-slate-300'}`}>vs Stockfish</a>
      <a href="#/online" role="tab" aria-selected={active === 'online'} data-testid="tab-online" className={`px-3 sm:px-4 py-2 rounded-full text-sm font-bold ${active === 'online' ? 'bg-accent text-ink-950' : 'text-slate-300'}`}>vs Friend (online)</a>
    </div>
  );
}
