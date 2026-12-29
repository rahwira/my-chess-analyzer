// Live top-player lists from public APIs (no key needed):
//  • Lichess:   GET https://lichess.org/api/player/top/{nb}/{perfType}  (nb ≤ 200, live)
//               GET https://lichess.org/api/user/{username}
//  • Chess.com: GET https://api.chess.com/pub/leaderboards               (top 50 per category)
//               GET https://api.chess.com/pub/player/{username}  and  /stats
// Official FIDE ratings are published monthly and have no open API, so they are linked, not shown.
// Player photos are intentionally NOT shown; each player gets an initials avatar instead.

export type Source = 'lichess' | 'chesscom';
export interface RankRow {
  rank: number;
  username: string;
  name?: string;
  title?: string;
  rating: number;
  change?: number;       // recent rating change (Lichess "progress", Chess.com trend)
  country?: string;      // ISO code
  url: string;
}
export interface PlayerProfile {
  username: string;
  name?: string;
  title?: string;
  country?: string;
  location?: string;
  joined?: number;       // ms
  fideRating?: number;
  bio?: string;
  record?: { win: number; draw: number; loss: number; label: string };
  ratings: { label: string; rating: number }[];
  url: string;
}

export const LICHESS_PERFS = [
  { id: 'blitz', label: 'Blitz' }, { id: 'bullet', label: 'Bullet' }, { id: 'rapid', label: 'Rapid' }, { id: 'classical', label: 'Classical' },
] as const;
export const CHESSCOM_CATS = [
  { id: 'live_blitz', label: 'Blitz', stats: 'chess_blitz' }, { id: 'live_bullet', label: 'Bullet', stats: 'chess_bullet' },
  { id: 'live_rapid', label: 'Rapid', stats: 'chess_rapid' }, { id: 'daily', label: 'Daily', stats: 'chess_daily' },
] as const;

const TIMEOUT = 12000;

async function getJson(url: string, headers?: Record<string, string>): Promise<unknown> {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(url, { headers, signal: ctl.signal });
    if (r.status === 404) throw Object.assign(new Error('Not found'), { status: 404 });
    if (r.status === 429) throw new Error('The server is busy (too many requests). Try again in a minute.');
    if (!r.ok) throw new Error(`Server answered ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(tm);
  }
}

/** JSONP fallback (Chess.com documents a `callback` parameter) for browsers where a plain request is blocked. */
let jsonpN = 0;
function jsonp(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const cb = `__mcaJsonp${Date.now()}_${jsonpN++}`;
    const s = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const done = () => { delete w[cb]; s.remove(); clearTimeout(tm); };
    const tm = setTimeout(() => { done(); reject(new Error('No answer from Chess.com')); }, TIMEOUT);
    w[cb] = (data: unknown) => { done(); resolve(data); };
    s.onerror = () => { done(); reject(new Error('Could not reach Chess.com')); };
    s.src = `${url}${url.includes('?') ? '&' : '?'}callback=${cb}`;
    document.head.appendChild(s);
  });
}
async function chessCom(url: string): Promise<unknown> {
  try { return await getJson(url); }
  catch (e) {
    if ((e as { status?: number }).status === 404) throw e;
    return jsonp(url);
  }
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const countryFromUrl = (u: unknown) => str(u)?.match(/\/country\/([A-Z]{2})$/i)?.[1]?.toUpperCase();

export async function fetchLichessTop(perf: string, nb = 100): Promise<RankRow[]> {
  const data = (await getJson(`https://lichess.org/api/player/top/${nb}/${perf}`, { Accept: 'application/vnd.lichess.v3+json' })) as { users?: unknown[] };
  if (!Array.isArray(data.users)) throw new Error('Unexpected answer from Lichess');
  return data.users.map((u, i) => {
    const x = u as { username?: string; id?: string; title?: string; perfs?: Record<string, { rating?: number; progress?: number }> };
    const p = x.perfs?.[perf] ?? Object.values(x.perfs ?? {})[0] ?? {};
    const username = str(x.username) ?? str(x.id) ?? '?';
    return { rank: i + 1, username, title: str(x.title), rating: num(p.rating) ?? 0, change: num(p.progress), url: `https://lichess.org/@/${encodeURIComponent(username)}` };
  });
}

export async function fetchChessComTop(cat: string): Promise<RankRow[]> {
  const data = (await chessCom('https://api.chess.com/pub/leaderboards')) as Record<string, unknown>;
  const list = data[cat];
  if (!Array.isArray(list)) throw new Error('Unexpected answer from Chess.com');
  return list.map((u, i) => {
    const x = u as Record<string, unknown> & { trend_score?: { direction?: number; delta?: number } };
    const username = str(x.username) ?? '?';
    const delta = num(x.trend_score?.delta);
    const dir = num(x.trend_score?.direction);
    return {
      rank: num(x.rank) ?? i + 1, username, name: str(x.name), title: str(x.title), rating: num(x.score) ?? 0,
      change: delta !== undefined && dir !== undefined ? delta * (dir < 0 ? -1 : 1) : undefined,
      country: countryFromUrl(x.country), url: str(x.url) ?? `https://www.chess.com/member/${encodeURIComponent(username)}`,
    };
  });
}

export async function fetchLichessProfile(username: string): Promise<PlayerProfile> {
  const u = (await getJson(`https://lichess.org/api/user/${encodeURIComponent(username)}`)) as Record<string, unknown> & {
    profile?: Record<string, unknown>; perfs?: Record<string, { rating?: number; games?: number }>; count?: Record<string, number>;
  };
  const p = u.profile ?? {};
  const name = str(p.realName) ?? ([str(p.firstName), str(p.lastName)].filter(Boolean).join(' ') || undefined);
  const flag = str(p.flag) ?? str(p.country);
  const ratings = Object.entries(u.perfs ?? {})
    .filter(([k, v]) => ['bullet', 'blitz', 'rapid', 'classical'].includes(k) && num(v.rating) && (v.games ?? 1) > 0)
    .map(([k, v]) => ({ label: k[0].toUpperCase() + k.slice(1), rating: v.rating! }));
  const c = u.count ?? {};
  return {
    username: str(u.username) ?? username, name, title: str(u.title),
    country: flag && /^[A-Z]{2}$/i.test(flag) ? flag.toUpperCase() : undefined,
    location: str(p.location), joined: num(u.createdAt), fideRating: num(p.fideRating), bio: str(p.bio),
    record: num(c.win) !== undefined ? { win: c.win, draw: c.draw ?? 0, loss: c.loss ?? 0, label: 'All rated & casual games on Lichess' } : undefined,
    ratings, url: `https://lichess.org/@/${encodeURIComponent(username)}`,
  };
}

export async function fetchChessComProfile(username: string, statsKey: string): Promise<PlayerProfile> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}`;
  const [p, s] = await Promise.all([chessCom(base) as Promise<Record<string, unknown>>, (chessCom(`${base}/stats`) as Promise<Record<string, unknown>>).catch((): Record<string, unknown> => ({}))]);
  const stat = (k: string) => s[k] as { last?: { rating?: number }; record?: { win?: number; loss?: number; draw?: number } } | undefined;
  const ratings: { label: string; rating: number }[] = [];
  for (const c of CHESSCOM_CATS) { const r = num(stat(c.stats)?.last?.rating); if (r !== undefined) ratings.push({ label: c.label, rating: r }); }
  const rec = stat(statsKey)?.record;
  const joined = num(p.joined);
  return {
    username: str(p.username) ?? username, name: str(p.name), title: str(p.title), country: countryFromUrl(p.country),
    location: str(p.location), joined: joined ? joined * 1000 : undefined, fideRating: num(p.fide),
    record: rec && num(rec.win) !== undefined ? { win: rec.win!, draw: rec.draw ?? 0, loss: rec.loss ?? 0, label: `Chess.com ${CHESSCOM_CATS.find((c) => c.stats === statsKey)?.label ?? ''} games` } : undefined,
    ratings, url: str(p.url) ?? `https://www.chess.com/member/${encodeURIComponent(username)}`,
  };
}

/** 🇳🇴 from "NO". Unknown/“XX” codes give a white flag. */
export function flagEmoji(code?: string): string {
  if (!code || !/^[A-Z]{2}$/.test(code) || code.startsWith('X')) return '🏳️';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export const TITLE_NAMES: Record<string, string> = {
  GM: 'Grandmaster', IM: 'International Master', FM: 'FIDE Master', CM: 'Candidate Master', NM: 'National Master',
  WGM: 'Woman Grandmaster', WIM: 'Woman International Master', WFM: 'Woman FIDE Master', WCM: 'Woman Candidate Master', LM: 'Lichess Master', BOT: 'Computer account',
};
