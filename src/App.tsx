import { lazy, Suspense } from 'react';
import { AppProvider, useRoute } from './components/ui';
import { SoundToggle } from './components/SoundToggle';
import { Pip } from './components/Pip';
import { StickerWatcher } from './components/StickerWatcher';
import Dashboard from './pages/Dashboard';
import Play from './pages/Play';

// Bigger pages load on demand (charts library etc.).
const Review = lazy(() => import('./pages/Review'));
const Progress = lazy(() => import('./pages/Progress'));
const Coach = lazy(() => import('./pages/Coach'));
const Analyze = lazy(() => import('./pages/Analyze'));
const Online = lazy(() => import('./pages/Online'));
const Tricks = lazy(() => import('./pages/Tricks'));
const Rankings = lazy(() => import('./pages/Rankings'));

const NAV = [
  { page: 'dashboard', label: 'Home', icon: '🏠' },
  { page: 'play', label: 'Play', icon: '♟️' },
  { page: 'tricks', label: 'Tricks', icon: '🎩' },
  { page: 'review', label: 'Review', icon: '🔍' },
  { page: 'rankings', label: 'Rankings', icon: '🏅' },
  { page: 'progress', label: 'Progress', icon: '📈' },
  { page: 'coach', label: 'Coach', icon: '🦉' },
];
// Phones: 5 buttons; the rest live under "More".
const MOBILE_NAV = [
  { page: 'dashboard', label: 'Home', icon: '🏠' },
  { page: 'play', label: 'Play', icon: '♟️' },
  { page: 'tricks', label: 'Tricks', icon: '🎩' },
  { page: 'review', label: 'Review', icon: '🔍' },
  { page: 'more', label: 'More', icon: '☰' },
];
const IN_MORE = ['more', 'rankings', 'progress', 'coach'];

function More() {
  const items = [
    { href: '#/rankings', icon: '🏅', title: 'Rankings', text: 'Live top 100 players from Lichess and Chess.com.' },
    { href: '#/progress', icon: '📈', title: 'My Progress', text: 'Charts of your accuracy and results.' },
    { href: '#/coach', icon: '🦉', title: 'Chess Coach', text: 'Your key moments explained.' },
    { href: '#/analyze', icon: '🧪', title: 'Analysis board', text: 'Paste any position and ask Stockfish.' },
    { href: '#/dashboard', icon: '⚙️', title: 'Settings', text: 'Name, pieces, analysis depth (at the bottom of Home).' },
  ];
  return (
    <div>
      <h1 className="text-3xl font-extrabold text-slate-50 mb-4">More</h1>
      <div className="grid sm:grid-cols-2 gap-3">
        {items.map((i) => (
          <a key={i.href + i.title} href={i.href} className="card p-4 flex items-center gap-3 hover:border-accent" data-more={i.title}>
            <span className="text-3xl" aria-hidden>{i.icon}</span>
            <span><span className="block font-display text-lg font-extrabold text-slate-50">{i.title}</span><span className="text-sm text-slate-300">{i.text}</span></span>
          </a>
        ))}
      </div>
      <div className="mt-6 flex justify-center"><SoundToggle /></div>
    </div>
  );
}

function Shell() {
  const route = useRoute();
  const active = route.page === 'analyze' ? 'review' : route.page === 'online' ? 'play' : route.page;
  const mActive = IN_MORE.includes(route.page) ? 'more' : active;
  let content;
  switch (route.page) {
    case 'play': content = <Play />; break;
    case 'review': content = <Review id={route.id} ply={route.params.get('ply')} />; break;
    case 'online': content = <Online joinCode={route.params.get('join')} />; break;
    case 'analyze': content = <Analyze initialFen={route.params.get('fen')} />; break;
    case 'progress': content = <Progress />; break;
    case 'coach': content = <Coach id={route.id} />; break;
    case 'tricks': content = <Tricks id={route.id} />; break;
    case 'rankings': content = <Rankings />; break;
    case 'more': content = <More />; break;
    default: content = <Dashboard />;
  }
  return (
    <div className="min-h-full md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 shrink-0 border-r-2 border-ink-700 bg-ink-950/70 sticky top-0 h-screen p-4">
        <a href="#/dashboard" className="flex items-center gap-2 px-1 py-2 mb-5">
          <Pip size={44} />
          <span className="font-display text-xl font-extrabold text-slate-50 leading-[1.05]">My Chess<br /><span className="text-accent">Analyzer</span></span>
        </a>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map((n) => (
            <a key={n.page} href={`#/${n.page}`} data-nav={n.page}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[15px] font-bold transition ${active === n.page ? 'bg-accent text-ink-950 shadow-[0_3px_0_var(--color-sunshade)]' : 'text-slate-200 hover:bg-ink-800'}`}>
              <span className="w-6 text-center text-lg" aria-hidden>{n.icon}</span>{n.label}
            </a>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-3">
          <SoundToggle className="w-full" />
          <div className="text-[11px] text-slate-400 px-2 leading-relaxed">Engine: Stockfish 17.1 (WASM, GPLv3) running on your device.</div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 px-3 sm:px-5 md:px-8 pt-4 md:pt-8 pb-28 md:pb-10 max-w-7xl mx-auto w-full">
        <Suspense fallback={<div className="text-slate-400 p-8">Loading…</div>}>{content}</Suspense>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-ink-950/95 backdrop-blur border-t-2 border-ink-700 safe-bottom" aria-label="Main mobile">
        <div className="grid grid-cols-5">
          {MOBILE_NAV.map((n) => (
            <a key={n.page} href={`#/${n.page}`} data-nav-mobile={n.page}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold ${mActive === n.page ? 'text-accent' : 'text-slate-300'}`}>
              <span className={`text-xl leading-none rounded-full px-3 py-1 ${mActive === n.page ? 'bg-accent/20' : ''}`} aria-hidden>{n.icon}</span>{n.label}
            </a>
          ))}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <StickerWatcher />
      <Shell />
    </AppProvider>
  );
}
