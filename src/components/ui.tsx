// Small shared UI pieces + app-wide context (route, settings, toasts).
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { setSoundEnabled } from '../lib/fx';
import { Pip, type PipMood } from './Pip';
import { DEFAULT_SETTINGS, getSettings, saveSettings, type Settings } from '../lib/db';
import { CLASS_INFO, type Classification } from '../lib/review';

// ---------- Hash router (works on any static host, no server config needed) ----------
export interface Route { page: string; id?: string; params: URLSearchParams }
export function parseHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const [page = 'dashboard', id] = path.split('/');
  return { page: page || 'dashboard', id: id ? decodeURIComponent(id) : undefined, params: new URLSearchParams(query) };
}
export function useRoute(): Route {
  const [r, setR] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setR(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}
export function navigate(to: string) { window.location.hash = to.startsWith('#') ? to : '#/' + to.replace(/^\//, ''); }

// ---------- App context ----------
interface AppCtx {
  settings: Settings;
  updateSettings: (s: Partial<Settings>) => void;
  toast: (msg: ReactNode, kind?: 'ok' | 'err' | 'big') => void;
  dataVersion: number;
  bumpData: () => void;
}
const Ctx = createContext<AppCtx | null>(null);
export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [toasts, setToasts] = useState<{ id: number; msg: ReactNode; kind: 'ok' | 'err' | 'big' }[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  useEffect(() => { getSettings().then(setSettings).catch(() => {}); }, []);
  useEffect(() => { setSoundEnabled(settings.sound); }, [settings.sound]);
  const value: AppCtx = {
    settings,
    updateSettings: (p) => setSettings((s) => { const n = { ...s, ...p }; saveSettings(n).catch(() => {}); return n; }),
    toast: (msg, kind = 'ok') => {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t, { id, msg, kind }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'err' ? 6000 : kind === 'big' ? 5000 : 3000);
    },
    dataVersion,
    bumpData: () => setDataVersion((v) => v + 1),
  };
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="fixed z-50 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-6 bottom-20 md:bottom-6 flex flex-col gap-2 w-[min(92vw,360px)]" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`animate-pop rounded-2xl px-4 py-3 text-sm font-bold shadow-[0_4px_0_rgb(0_0_0/0.3)] border-2 ${t.kind === 'err' ? 'bg-[#4a1d2e] border-coral/60 text-red-100' : t.kind === 'big' ? 'bg-[#fff4dc] border-accent text-ink-950' : 'bg-ink-800 border-accent/60 text-slate-100'}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

// ---------- Little components ----------
export function ClassBadge({ c, small }: { c: Classification; small?: boolean }) {
  const i = CLASS_INFO[c];
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-bold text-ink-950 ${small ? 'h-4 min-w-4 px-1 text-[9px]' : 'h-6 min-w-6 px-1.5 text-xs'}`}
      style={{ background: i.color }}
      title={i.label}
    >
      {i.symbol}
    </span>
  );
}

export function Empty({ title, children, action, mood = 'think' }: { title: string; children?: ReactNode; action?: ReactNode; mood?: PipMood }) {
  return (
    <div className="card p-8 text-center flex flex-col items-center gap-3">
      <Pip mood={mood} size={64} bob />
      <h3 className="text-xl font-bold text-slate-50">{title}</h3>
      {children && <p className="text-sm text-slate-400 max-w-md">{children}</p>}
      {action}
    </div>
  );
}

export function StatCard({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className="font-display text-3xl md:text-4xl font-extrabold text-slate-50 mt-1 tabular-nums leading-tight">{value}</div>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-50 leading-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-400 mt-1">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/x-chess-pgn' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
