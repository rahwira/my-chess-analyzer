import type { Msg } from './onlineGame';

export type LinkStatus = 'starting' | 'waiting' | 'connecting' | 'connected' | 'reconnecting' | 'error' | 'closed';

export interface LinkHandlers {
  onStatus: (s: LinkStatus, error?: string) => void;
  onMessage: (m: Msg) => void;
  onPeerConnected?: () => void;
}

/** A two-player message channel (Firebase relay or PeerJS direct). */
export interface Link {
  start(): void;
  send(m: Msg): boolean;
  readonly isOpen: boolean;
  close(): void;
  /** The room owner leaves for good: delete the room (Firebase only). */
  leave?(): Promise<void>;
}
