import Peer, { type DataConnection } from 'peerjs';
import type { Color, PieceSymbol, Square } from 'chess.js';
import type { OnlineConnectionStatus, OnlineRole, TimeControlId } from '../types/chess';

const PEER_PREFIX = 'crownfall-chess-v1-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type OnlineMessage =
  | { type: 'start'; guestColor: Color; timeControl: TimeControlId; roomCode: string }
  | {
      type: 'move';
      from: Square;
      to: Square;
      promotion?: PieceSymbol;
      whiteSeconds?: number;
      blackSeconds?: number;
    }
  | { type: 'resign' }
  | { type: 'draw_offer' }
  | { type: 'draw_accept' }
  | { type: 'draw_decline' }
  | { type: 'rematch_offer' }
  | { type: 'rematch_accept'; nextGuestColor: Color };

export interface OnlineCallbacks {
  onStatusChange: (status: OnlineConnectionStatus, detail?: string) => void;
  onPeerConnected: (role: OnlineRole, roomCode: string) => void;
  onMessage: (msg: OnlineMessage) => void;
  onPeerDisconnected: () => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export function generateRoomCode(length = 4): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function buildInviteLink(roomCode: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export class OnlineRoomManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private role: OnlineRole | null = null;
  private roomCode = '';
  private callbacks: OnlineCallbacks | null = null;
  private connectTimeout: number | null = null;

  public setCallbacks(cb: OnlineCallbacks) {
    this.callbacks = cb;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getRole(): OnlineRole | null {
    return this.role;
  }

  public isConnected(): boolean {
    return !!this.conn && this.conn.open;
  }

  public createRoom(attempt = 0): Promise<string> {
    this.disconnect(true);
    this.role = 'host';
    const code = generateRoomCode(4);
    this.roomCode = code;
    this.callbacks?.onStatusChange('creating', 'Opening room…');

    return new Promise<string>((resolve, reject) => {
      const peer = new Peer(`${PEER_PREFIX}${code}`, {
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;

      const openTimeout = window.setTimeout(() => {
        if (this.peer === peer && !peer.open) {
          this.disconnect(true);
          const msg = 'Could not reach PeerJS signaling server. Check your internet connection.';
          this.callbacks?.onStatusChange('error', msg);
          reject(new Error(msg));
        }
      }, 12000);

      peer.on('open', () => {
        window.clearTimeout(openTimeout);
        this.callbacks?.onStatusChange('waiting', code);
        resolve(code);
      });

      peer.on('connection', (incoming) => {
        // Only allow 1 opponent in a room
        if (this.conn && this.conn.open) {
          incoming.close();
          return;
        }
        this.attachConnection(incoming, 'host', code);
      });

      peer.on('error', (err) => {
        window.clearTimeout(openTimeout);
        const type = (err as { type?: string })?.type;
        if (type === 'unavailable-id' && attempt < 3) {
          peer.destroy();
          this.createRoom(attempt + 1).then(resolve, reject);
          return;
        }
        const message =
          type === 'network' || type === 'server-error'
            ? 'Network error connecting to room server.'
            : `Room error: ${err.message || 'Unable to create room.'}`;
        this.callbacks?.onStatusChange('error', message);
        reject(new Error(message));
      });
    });
  }

  public joinRoom(rawCode: string): Promise<void> {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      const msg = 'Please enter a valid 4-character room code.';
      this.callbacks?.onStatusChange('error', msg);
      return Promise.reject(new Error(msg));
    }

    this.disconnect(true);
    this.role = 'guest';
    this.roomCode = code;
    this.callbacks?.onStatusChange('joining', `Connecting to ${code}…`);

    return new Promise<void>((resolve, reject) => {
      const peer = new Peer({
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;

      let settled = false;
      const fail = (msg: string) => {
        if (settled) return;
        settled = true;
        this.clearTimeout();
        this.disconnect(true);
        this.callbacks?.onStatusChange('error', msg);
        reject(new Error(msg));
      };

      this.connectTimeout = window.setTimeout(() => {
        fail(`Room ${code} not found — make sure your friend has the room open.`);
      }, 14000);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${code}`, {
          reliable: true,
        });
        this.attachConnection(conn, 'guest', code, () => {
          if (!settled) {
            settled = true;
            this.clearTimeout();
            resolve();
          }
        });
      });

      peer.on('error', (err) => {
        const type = (err as { type?: string })?.type;
        if (type === 'peer-unavailable') {
          fail(`Room ${code} wasn't found. Double-check the code with your friend.`);
        } else {
          fail(err.message || 'Could not join room.');
        }
      });
    });
  }

  private attachConnection(
    conn: DataConnection,
    role: OnlineRole,
    code: string,
    onOpenExtra?: () => void
  ) {
    this.conn = conn;

    conn.on('open', () => {
      this.clearTimeout();
      this.callbacks?.onStatusChange('connected', code);
      this.callbacks?.onPeerConnected(role, code);
      onOpenExtra?.();
    });

    conn.on('data', (raw) => {
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.callbacks?.onMessage(raw as OnlineMessage);
      }
    });

    conn.on('close', () => {
      if (this.conn === conn) {
        this.conn = null;
        this.callbacks?.onStatusChange('disconnected', 'Opponent disconnected');
        this.callbacks?.onPeerDisconnected();
      }
    });

    conn.on('error', () => {
      if (this.conn === conn) {
        this.callbacks?.onStatusChange('error', 'Connection lost with opponent.');
      }
    });
  }

  public send(msg: OnlineMessage): boolean {
    if (!this.conn || !this.conn.open) return false;
    try {
      this.conn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  private clearTimeout() {
    if (this.connectTimeout !== null) {
      window.clearTimeout(this.connectTimeout);
      this.connectTimeout = null;
    }
  }

  public disconnect(silent = false) {
    this.clearTimeout();
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = null;
    this.roomCode = '';
    if (!silent) {
      this.callbacks?.onStatusChange('idle');
    }
  }
}

export const onlineRoom = new OnlineRoomManager();
