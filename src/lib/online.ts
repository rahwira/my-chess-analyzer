// Connection between two phones using PeerJS (WebRTC).
// The free PeerJS cloud server only introduces the two phones to each other;
// after that, moves go directly phone-to-phone (or via PeerJS's free relay if a
// network blocks direct connections). No account and no game data on a server.
import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import type { Msg } from './onlineGame';
import type { Link, LinkHandlers } from './linkTypes';
export type { LinkStatus } from './linkTypes';

const PREFIX = 'mychessanalyzer-';

/** For testing with a self-hosted PeerServer: ?peerhost=localhost&peerport=9000&peersecure=0 */
function peerOptions(): PeerOptions {
  const q = new URLSearchParams(window.location.search);
  const host = q.get('peerhost');
  if (!host) return { debug: 0 };
  return { host, port: Number(q.get('peerport') ?? 9000), secure: q.get('peersecure') === '1', path: q.get('peerpath') ?? '/', debug: 0 };
}

export function friendlyError(type: string, message: string): string {
  switch (type) {
    case 'peer-unavailable': return 'Room not found. Check the code — the other player must keep the room open.';
    case 'unavailable-id': return 'That room code is busy. Try again in a few seconds.';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed':
      return 'Cannot reach the connection server. Check your internet connection.';
    case 'browser-incompatible': return 'This browser does not support online play. Use Chrome.';
    case 'webrtc': return 'Direct connection failed (network may block it). Try Wi-Fi instead of mobile data.';
    default: return message || 'Connection problem.';
  }
}

type Handlers = LinkHandlers;

/** One side of a two-player link. Host waits for a guest; guest connects (and auto-reconnects). */
export class OnlineLink implements Link {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private closed = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastHeard = 0;
  private role: 'host' | 'guest';
  private code: string;
  private h: Handlers;

  constructor(role: 'host' | 'guest', code: string, h: Handlers) {
    this.role = role;
    this.code = code;
    this.h = h;
  }

  private idRetries = 0;

  start(): void {
    this.h.onStatus('starting');
    const opts = peerOptions();
    const peer = this.role === 'host' ? new Peer(PREFIX + this.code, opts) : new Peer(opts);
    this.peer = peer;
    peer.on('open', () => {
      if (this.role === 'host') this.h.onStatus('waiting');
      else this.connect();
    });
    peer.on('connection', (c) => {
      if (this.role !== 'host') { c.close(); return; }
      // A returning guest replaces the old connection.
      if (this.conn && this.conn !== c) this.conn.close();
      this.attach(c);
    });
    peer.on('disconnected', () => {
      // Lost the signalling server (not the opponent). Try to get it back so the guest can reconnect.
      if (!this.closed && !peer.destroyed) setTimeout(() => { if (!this.closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000);
    });
    peer.on('error', (e: Error & { type?: string }) => {
      const type = e.type ?? '';
      if (this.role === 'host' && type === 'unavailable-id' && this.idRetries < 10 && !this.closed) {
        // After a page reload the server may still hold our old room for a few seconds.
        this.idRetries++;
        this.h.onStatus('starting');
        peer.destroy();
        setTimeout(() => { if (!this.closed) { if (this.pingTimer) clearInterval(this.pingTimer); this.start(); } }, 3000);
        return;
      }
      if (this.role === 'guest' && type === 'peer-unavailable' && this.everConnected) {
        // The host may be briefly away (screen off). Keep trying.
        this.h.onStatus('reconnecting');
        this.scheduleRetry();
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(type) && this.everConnected) {
        this.h.onStatus('reconnecting');
        return;
      }
      this.h.onStatus('error', friendlyError(type, e.message));
    });
    this.pingTimer = setInterval(() => {
      if (!this.conn?.open) return;
      this.send({ t: 'ping' });
      if (Date.now() - this.lastHeard > 12000) {
        this.h.onStatus('reconnecting');
        if (this.role === 'guest') { this.conn.close(); this.scheduleRetry(); }
      }
    }, 4000);
  }

  private everConnected = false;

  private connect(): void {
    if (this.closed || !this.peer || this.peer.destroyed) return;
    this.h.onStatus(this.everConnected ? 'reconnecting' : 'connecting');
    const c = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
    this.attach(c);
    // If it doesn't open in 10 s, try again.
    setTimeout(() => { if (!c.open && this.conn === c && !this.closed) { c.close(); this.scheduleRetry(); } }, 10000);
  }

  private scheduleRetry(): void {
    if (this.closed || this.role !== 'guest' || this.retryTimer) return;
    this.retryTimer = setTimeout(() => { this.retryTimer = null; this.connect(); }, 3000);
  }

  private attach(c: DataConnection): void {
    this.conn = c;
    c.on('open', () => {
      if (this.conn !== c) return;
      this.everConnected = true;
      this.lastHeard = Date.now();
      this.h.onStatus('connected');
      this.h.onPeerConnected?.();
    });
    c.on('data', (d) => {
      if (this.conn !== c) return;
      this.lastHeard = Date.now();
      const m = d as Msg;
      if (!m || typeof m !== 'object' || typeof (m as { t?: unknown }).t !== 'string') return;
      if (m.t === 'ping') { this.send({ t: 'pong' }); return; }
      if (m.t === 'pong') return;
      this.h.onMessage(m);
    });
    c.on('close', () => {
      if (this.conn !== c || this.closed) return;
      this.h.onStatus(this.role === 'host' ? 'waiting' : 'reconnecting');
      if (this.role === 'guest') this.scheduleRetry();
    });
    c.on('error', () => { /* handled by close / retry */ });
  }

  send(m: Msg): boolean {
    if (!this.conn?.open) return false;
    this.conn.send(m);
    return true;
  }

  get isOpen(): boolean { return !!this.conn?.open; }

  close(): void {
    this.closed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.conn?.close();
    this.peer?.destroy();
    this.h.onStatus('closed');
  }
}
