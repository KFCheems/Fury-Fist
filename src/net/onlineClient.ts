import type { BattleVfxEvent, InputSnapshot } from '../types';
import { defaultWsUrl, type NetLobbyState, type NetStatePacket, type ServerMessage } from './netProtocol';

export type OnlineStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface OnlineClientEvents {
  onStatus?: (status: OnlineStatus, error?: string) => void;
  onLobby?: (lobby: NetLobbyState, role: 'host' | 'guest') => void;
  onMatchStart?: (payload: { code: string; hostRole: string; guestRole: string; stageId: string; hazards: boolean; role: 'host' | 'guest' }) => void;
  onPeerLeft?: (reason: string) => void;
  onRemoteInput?: (input: InputSnapshot, seq: number) => void;
  onRemoteState?: (packet: NetStatePacket) => void;
  onRemoteVfx?: (event: BattleVfxEvent) => void;
  onRematch?: () => void;
  onPing?: (rttMs: number) => void;
  onError?: (message: string) => void;
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private status: OnlineStatus = 'disconnected';
  private role: 'host' | 'guest' | null = null;
  private roomCode = '';
  private pingTimer = 0;
  private rttMs = 0;
  private inputSeq = 0;
  private events: OnlineClientEvents;

  constructor(events: OnlineClientEvents) {
    this.events = events;
  }

  getStatus(): OnlineStatus {
    return this.status;
  }

  getRole(): 'host' | 'guest' | null {
    return this.role;
  }

  getRoomCode(): string {
    return this.roomCode;
  }

  getRttMs(): number {
    return this.rttMs;
  }

  isConnected(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  connect(url = defaultWsUrl()): Promise<void> {
    this.disconnect();
    this.setStatus('connecting');
    return new Promise((resolve, reject) => {
      try {
        const ws = new WebSocket(url);
        this.ws = ws;
        let settled = false;

        ws.onopen = () => {
          if (this.ws !== ws) return;
          this.setStatus('connected');
          this.startPing();
          settled = true;
          resolve();
        };

        ws.onmessage = (ev) => {
          if (this.ws !== ws) return;
          try {
            const msg = JSON.parse(String(ev.data)) as ServerMessage;
            this.handleMessage(msg);
          } catch {
            // ignore malformed packet
          }
        };

        ws.onerror = () => {
          if (!settled) {
            settled = true;
            this.setStatus('error', 'WebSocket connection failed');
            reject(new Error('WebSocket connection failed'));
          }
        };

        ws.onclose = () => {
          if (this.ws !== ws) return;
          this.stopPing();
          this.ws = null;
          this.role = null;
          this.roomCode = '';
          this.setStatus('disconnected');
          if (!settled) {
            settled = true;
            reject(new Error('Connection closed'));
          }
        };
      } catch (err) {
        this.setStatus('error', String(err));
        reject(err);
      }
    });
  }

  disconnect(): void {
    this.stopPing();
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        if (old.readyState === WebSocket.OPEN) old.send(JSON.stringify({ type: 'leave_room' }));
        old.close();
      } catch {
        // ignore
      }
    }
    this.role = null;
    this.roomCode = '';
    this.setStatus('disconnected');
  }

  createRoom(roleId: string, stageId: string, hazards: boolean): void {
    this.send({ type: 'create_room', roleId, stageId, hazards });
  }

  joinRoom(code: string, roleId: string): void {
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), roleId });
  }

  updateLobby(payload: { roleId?: string; stageId?: string; hazards?: boolean }): void {
    this.send({ type: 'lobby_update', ...payload });
  }

  startMatch(): void {
    this.send({ type: 'start_match' });
  }

  requestRematch(): void {
    this.send({ type: 'rematch' });
  }

  sendInput(input: InputSnapshot): void {
    this.inputSeq += 1;
    this.send({ type: 'input', seq: this.inputSeq, input });
  }

  sendState(packet: NetStatePacket): void {
    this.send(packet);
  }

  sendVfx(event: BattleVfxEvent): void {
    this.send({ type: 'vfx', event });
  }

  private send(obj: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  private setStatus(status: OnlineStatus, error?: string): void {
    this.status = status;
    this.events.onStatus?.(status, error);
  }

  private startPing(): void {
    this.stopPing();
    this.send({ type: 'ping', ts: performance.now() });
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', ts: performance.now() });
    }, 1500);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = 0;
    }
  }

  private handleMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'pong': {
        this.rttMs = Math.max(0, Math.round(performance.now() - msg.ts));
        this.events.onPing?.(this.rttMs);
        break;
      }
      case 'room_created':
        this.role = 'host';
        this.roomCode = msg.code;
        break;
      case 'room_joined':
        this.role = 'guest';
        this.roomCode = msg.code;
        break;
      case 'lobby_state':
        this.roomCode = msg.code;
        if (this.role) {
          this.events.onLobby?.(msg, this.role);
        }
        break;
      case 'match_start':
        if (this.role) {
          this.events.onMatchStart?.({ ...msg, role: this.role });
        }
        break;
      case 'peer_left':
        this.events.onPeerLeft?.(msg.reason);
        break;
      case 'error':
        this.events.onError?.(msg.message);
        break;
      case 'input':
        this.events.onRemoteInput?.(msg.input, msg.seq);
        break;
      case 'state':
        this.events.onRemoteState?.(msg);
        break;
      case 'vfx':
        this.events.onRemoteVfx?.(msg.event);
        break;
      case 'rematch':
        this.events.onRematch?.();
        break;
    }
  }
}
