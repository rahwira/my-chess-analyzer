// Online play through Firebase Realtime Database (a "relay").
// Both phones talk to Google's servers over a normal web connection, so it works
// on any network: different Wi-Fi, mobile data, behind strict routers.
//
// Data layout (protected by firebase-database.rules.json):
//   rooms/<CODE>/meta      { hostUid, createdAt }   – who created the room
//   rooms/<CODE>/presence  { host: "<session id>", guest: "<session id>" } – removed automatically when a phone goes offline;
//                          a NEW id means the other player just (re)joined, even if the server hadn't noticed the drop yet
//   rooms/<CODE>/msgs/<id> { from: "host"|"guest", m: "<JSON message>" }
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, connectAuthEmulator, type Auth } from 'firebase/auth';
import {
  getDatabase, connectDatabaseEmulator, ref, set, push, remove, onValue, onChildAdded, onDisconnect, serverTimestamp,
  type Database, type DatabaseReference, type DataSnapshot, type Unsubscribe,
} from 'firebase/database';
import type { Msg } from './onlineGame';
import type { Link, LinkHandlers } from './linkTypes';
import { firebaseConfig as builtInConfig, type FirebaseWebConfig } from '../firebaseConfig';

const OVERRIDE_KEY = 'mca-firebase-config';

/** One-time read (a listener that stops after the first value). Works with every server version. */
function readOnce(r: DatabaseReference): Promise<DataSnapshot> {
  return new Promise((resolve, reject) => onValue(r, resolve, reject, { onlyOnce: true }));
}

/** Test hook: ?fbdb=127.0.0.1:5000&fbauth=127.0.0.1:9099 uses local emulators with a demo project. */
function emulatorParams(): { db: string; auth: string | null } | null {
  const q = new URLSearchParams(window.location.search);
  const db = q.get('fbdb');
  return db ? { db, auth: q.get('fbauth') } : null;
}

export function getFirebaseConfig(): FirebaseWebConfig | null {
  const emu = emulatorParams();
  if (emu) return { apiKey: 'demo-key', projectId: 'demo-chess', databaseURL: `http://${emu.db}?ns=demo-chess`, authDomain: 'demo-chess.firebaseapp.com' };
  try {
    const o = localStorage.getItem(OVERRIDE_KEY);
    if (o) return JSON.parse(o) as FirebaseWebConfig;
  } catch { /* ignore */ }
  return builtInConfig;
}

export function configSource(): 'built-in' | 'this-device' | 'emulator' | null {
  if (emulatorParams()) return 'emulator';
  try { if (localStorage.getItem(OVERRIDE_KEY)) return 'this-device'; } catch { /* ignore */ }
  return builtInConfig ? 'built-in' : null;
}

/**
 * Accepts the config pasted from the Firebase console, either as JSON or as the
 * JavaScript snippet `const firebaseConfig = { apiKey: "...", ... };`.
 */
export function parseFirebaseConfig(text: string): FirebaseWebConfig {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Could not find { ... } in the pasted text.');
  const body = text.slice(start, end + 1);
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(body);
  } catch {
    // JS object literal → JSON: quote keys, single → double quotes, drop trailing commas and comments.
    const json = body
      .replace(/^\s*\/\/.*$/gm, '') // whole-line comments only (URLs contain //)
      .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
      .replace(/'([^'\\]*)'/g, '"$1"')
      .replace(/,\s*}/g, '}');
    try { obj = JSON.parse(json); } catch { throw new Error('The pasted config is not valid. Copy the whole firebaseConfig block.'); }
  }
  const cfg: FirebaseWebConfig = { apiKey: '', databaseURL: '', projectId: '' };
  for (const [k, v] of Object.entries(obj)) if (typeof v === 'string') cfg[k] = v;
  if (!cfg.apiKey || !cfg.projectId) throw new Error('apiKey or projectId is missing.');
  if (!cfg.databaseURL) throw new Error('databaseURL is missing. Create the Realtime Database first (guide step 3), then copy the config again.');
  if (!/^https:\/\/.+(firebaseio\.com|firebasedatabase\.app)\/?$/.test(cfg.databaseURL)) throw new Error('databaseURL looks wrong: ' + cfg.databaseURL);
  return cfg;
}

export function saveDeviceConfig(cfg: FirebaseWebConfig | null): void {
  try { if (cfg) localStorage.setItem(OVERRIDE_KEY, JSON.stringify(cfg)); else localStorage.removeItem(OVERRIDE_KEY); } catch { /* ignore */ }
}

let services: Promise<{ app: FirebaseApp; auth: Auth; db: Database; uid: string }> | null = null;
function firebase() {
  if (!services) {
    services = (async () => {
      const cfg = getFirebaseConfig();
      if (!cfg) throw Object.assign(new Error('Firebase is not set up.'), { code: 'no-config' });
      const app = getApps().find((a) => a.name === 'mca') ?? initializeApp(cfg, 'mca');
      const auth = getAuth(app);
      const db = getDatabase(app);
      const emu = emulatorParams();
      if (emu) {
        const [h, p] = emu.db.split(':');
        connectDatabaseEmulator(db, h, Number(p));
        if (emu.auth) connectAuthEmulator(auth, `http://${emu.auth}`, { disableWarnings: true });
      }
      // Anonymous sign-in: no account for the player, but the rules can require "a signed-in app".
      const cred = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
      return { app, auth, db, uid: cred.user.uid };
    })();
    services.catch(() => { services = null; });
  }
  return services;
}

export function friendlyFirebaseError(e: unknown): string {
  const code = String((e as { code?: string })?.code ?? '');
  const msg = String((e as Error)?.message ?? e);
  if (code === 'no-config') return 'Online play is not set up yet (Firebase config missing).';
  if (code === 'room-not-found') return 'Room not found. Check the code — the other player must create the room first.';
  if (code === 'room-busy') return 'That room code is already used. Create a new room.';
  if (code.includes('operation-not-allowed') || code.includes('admin-restricted')) return 'Firebase: turn on "Anonymous" sign-in (guide step 2).';
  if (code.includes('api-key') || code.includes('invalid-api-key')) return 'Firebase config looks wrong (API key). Paste it again.';
  if (code.includes('network-request-failed')) return 'No internet connection.';
  if (/permission[_ -]denied/i.test(code + msg)) return 'Firebase refused access. Did you publish the security rules (guide step 3)?';
  return 'Online connection problem: ' + msg;
}

export class FirebaseLink implements Link {
  private role: 'host' | 'guest';
  private code: string;
  private h: LinkHandlers;
  private unsubs: Unsubscribe[] = [];
  private db: Database | null = null;
  private closed = false;
  private online = false;     // this phone ↔ Firebase
  private otherHere = false;  // the other player's presence flag
  private wasConnected = false;
  private session = Math.random().toString(36).slice(2, 12);
  private otherSession: string | null = null;

  constructor(role: 'host' | 'guest', code: string, h: LinkHandlers) {
    this.role = role;
    this.code = code;
    this.h = h;
  }

  start(): void {
    this.h.onStatus('starting');
    this.run().catch((e) => { if (!this.closed) this.h.onStatus('error', friendlyFirebaseError(e)); });
  }

  private async run(): Promise<void> {
    const { db, uid } = await firebase();
    if (this.closed) return;
    this.db = db;
    const room = `rooms/${this.code}`;
    const metaRef = ref(db, `${room}/meta`);
    const meta = await readOnce(metaRef);

    if (this.role === 'host') {
      if (meta.exists() && meta.val().hostUid !== uid) throw Object.assign(new Error('busy'), { code: 'room-busy' });
      if (!meta.exists()) await set(metaRef, { hostUid: uid, createdAt: serverTimestamp() });
    } else if (!meta.exists()) {
      throw Object.assign(new Error('not found'), { code: 'room-not-found' });
    }
    if (this.closed) return;

    // Presence: set our flag; Firebase removes it by itself if we disappear.
    const myPresence = ref(db, `${room}/presence/${this.role}`);
    const otherRole = this.role === 'host' ? 'guest' : 'host';
    this.unsubs.push(onValue(ref(db, '.info/connected'), (s) => {
      this.online = s.val() === true;
      if (this.online) {
        // Not chained: both requests go out in order on the same connection.
        onDisconnect(myPresence).remove().catch(() => {});
        set(myPresence, this.session).catch((e) => this.h.onStatus('error', friendlyFirebaseError(e)));
      }
      this.report();
    }));
    this.unsubs.push(onValue(ref(db, `${room}/presence/${otherRole}`), (s) => {
      const v = typeof s.val() === 'string' ? (s.val() as string) : null;
      const isNew = !!v && v !== this.otherSession;
      this.otherSession = v;
      this.otherHere = !!v;
      this.report();
      if (isNew) this.h.onPeerConnected?.();
    }, () => { /* permission errors surface via report */ }));

    // Messages: skip everything that was already there when we arrived.
    const msgsRef = ref(db, `${room}/msgs`);
    const existing = await readOnce(msgsRef);
    const seen = new Set<string>(existing.exists() ? Object.keys(existing.val()) : []);
    if (this.closed) return;
    this.unsubs.push(onChildAdded(msgsRef, (s) => {
      if (!s.key || seen.has(s.key)) return;
      seen.add(s.key);
      const v = s.val() as { from?: string; m?: string };
      if (v.from === this.role || typeof v.m !== 'string') return;
      try { this.h.onMessage(JSON.parse(v.m) as Msg); } catch { /* ignore broken message */ }
    }));
  }

  private report(): void {
    if (this.closed) return;
    if (!this.online) { this.h.onStatus(this.wasConnected ? 'reconnecting' : 'connecting'); return; }
    if (this.otherHere) { this.wasConnected = true; this.h.onStatus('connected'); return; }
    this.h.onStatus(this.role === 'host' ? 'waiting' : this.wasConnected ? 'reconnecting' : 'waiting');
  }

  send(m: Msg): boolean {
    if (!this.db || this.closed) return false;
    // Stored as a JSON string: Firebase would otherwise drop empty arrays and null values.
    push(ref(this.db, `rooms/${this.code}/msgs`), { from: this.role, m: JSON.stringify(m) }).catch((e) => this.h.onStatus('error', friendlyFirebaseError(e)));
    return true;
  }

  get isOpen(): boolean { return !this.closed && this.online && this.otherHere; }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    if (this.db) remove(ref(this.db, `rooms/${this.code}/presence/${this.role}`)).catch(() => {});
    this.h.onStatus('closed');
  }

  async leave(): Promise<void> {
    const db = this.db;
    this.close();
    if (db && this.role === 'host') await remove(ref(db, `rooms/${this.code}`)).catch(() => {});
  }
}
