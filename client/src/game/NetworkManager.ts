import { io, Socket } from 'socket.io-client';
import type {
  PlayerInput,
  PlayerSnapshot,
  MatchState,
  KillEvent,
  LobbyState,
  Vec3,
  WeaponId,
} from '@shared/types/index';
import { SocketEvents } from '@shared/types/index';

interface RemoteState {
  snapshot: PlayerSnapshot;
  timestamp: number;
}

export interface RemotePlayer {
  id: string;
  username: string;
  states: RemoteState[];  // ring buffer for interpolation
}

const INTERPOLATION_DELAY = 100; // ms — render this far behind server time
const STATE_BUFFER_SIZE   = 16;

export class NetworkManager {
  private socket: Socket | null = null;
  private inputSeq = 0;
  private pendingInputs: PlayerInput[] = [];
  private lastServerState: PlayerSnapshot | null = null;

  remotePlayers = new Map<string, RemotePlayer>();

  // Callbacks
  onMatchState?: (state: MatchState) => void;
  onPlayerSpawn?: (pos: Vec3) => void;
  onKill?: (e: KillEvent) => void;
  onHitMarker?: (isHeadshot: boolean, isKill: boolean, damage: number) => void;
  onHitOverlay?: () => void;
  onLobbyState?: (state: LobbyState) => void;
  onMatchStart?: (config: any) => void;
  onMatchEnd?: (data: any) => void;
  onSystemChat?: (msg: string) => void;
  onAuthOk?: (player: any) => void;
  onAuthFail?: (reason: string) => void;
  onPlayerJoin?: (data: { id: string; username: string }) => void;
  onPlayerLeave?: (data: { id: string }) => void;
  onCountdown?: (n: number) => void;

  connect(serverUrl: string, token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket = io(serverUrl, {
        auth: { token },
        transports: ['websocket'],
        reconnectionDelay: 1000,
        reconnectionAttempts: 5,
      });

      this.socket.on('connect', () => {
        console.log('[Net] Connected');
        resolve();
      });

      this.socket.on('connect_error', (err) => {
        reject(err);
      });

      this.registerHandlers();
    });
  }

  private registerHandlers(): void {
    if (!this.socket) return;

    this.socket.on(SocketEvents.AUTH_OK, (data: any) => {
      this.onAuthOk?.(data.player);
    });

    this.socket.on(SocketEvents.AUTH_FAIL, (data: any) => {
      this.onAuthFail?.(data.message);
    });

    this.socket.on(SocketEvents.MATCH_SNAPSHOT, (state: MatchState) => {
      this.handleSnapshot(state);
    });

    this.socket.on(SocketEvents.MATCH_START, (data: any) => {
      this.onMatchStart?.(data);
    });

    this.socket.on(SocketEvents.MATCH_END, (data: any) => {
      this.onMatchEnd?.(data);
    });

    this.socket.on(SocketEvents.PLAYER_SPAWN, (data: { position: Vec3 }) => {
      this.onPlayerSpawn?.(data.position);
    });

    this.socket.on(SocketEvents.COMBAT_KILL, (e: KillEvent) => {
      this.onKill?.(e);
    });

    this.socket.on(SocketEvents.COMBAT_HIT, (data: any) => {
      this.onHitMarker?.(data.isHeadshot, data.isKill, data.damage);
    });

    this.socket.on(SocketEvents.COMBAT_DAMAGE, (data: any) => {
      // We were damaged (check if victim is local player — handled by snapshot)
      this.onHitOverlay?.();
    });

    this.socket.on(SocketEvents.LOBBY_STATE, (state: LobbyState) => {
      this.onLobbyState?.(state);
    });

    this.socket.on(SocketEvents.CHAT_SYSTEM, (data: { message: string }) => {
      this.onSystemChat?.(data.message);
    });

    this.socket.on(SocketEvents.PLAYER_JOIN, (data: any) => {
      this.onPlayerJoin?.(data);
    });

    this.socket.on(SocketEvents.PLAYER_LEAVE, (data: any) => {
      this.remotePlayers.delete(data.id);
      this.onPlayerLeave?.(data);
    });

    this.socket.on(SocketEvents.MATCH_PHASE, (data: any) => {
      if (data.countdown !== undefined) this.onCountdown?.(data.countdown);
    });
  }

  private handleSnapshot(state: MatchState): void {
    const now = Date.now();

    // Update remote players
    for (const [pid, snap] of Object.entries(state.players)) {
      let remote = this.remotePlayers.get(pid);
      if (!remote) {
        remote = { id: pid, username: '', states: [] };
        this.remotePlayers.set(pid, remote);
      }
      remote.states.push({ snapshot: snap, timestamp: now });
      if (remote.states.length > STATE_BUFFER_SIZE) remote.states.shift();
    }

    // Remove players no longer in match
    for (const [pid] of this.remotePlayers) {
      if (!state.players[pid]) this.remotePlayers.delete(pid);
    }

    this.onMatchState?.(state);
  }

  /** Get interpolated position for a remote player */
  getInterpolatedSnapshot(playerId: string): PlayerSnapshot | null {
    const remote = this.remotePlayers.get(playerId);
    if (!remote || remote.states.length < 2) {
      return remote?.states[remote.states.length - 1]?.snapshot ?? null;
    }

    const renderTime = Date.now() - INTERPOLATION_DELAY;

    // Find two bounding states
    let before = remote.states[0];
    let after  = remote.states[remote.states.length - 1];

    for (let i = 0; i < remote.states.length - 1; i++) {
      if (remote.states[i].timestamp <= renderTime && remote.states[i+1].timestamp >= renderTime) {
        before = remote.states[i];
        after  = remote.states[i+1];
        break;
      }
    }

    if (before === after) return after.snapshot;

    const t = (renderTime - before.timestamp) / (after.timestamp - before.timestamp);
    const clamped = Math.max(0, Math.min(1, t));

    return {
      ...after.snapshot,
      position: {
        x: before.snapshot.position.x + (after.snapshot.position.x - before.snapshot.position.x) * clamped,
        y: before.snapshot.position.y + (after.snapshot.position.y - before.snapshot.position.y) * clamped,
        z: before.snapshot.position.z + (after.snapshot.position.z - before.snapshot.position.z) * clamped,
      },
      yaw: lerpAngle(before.snapshot.yaw, after.snapshot.yaw, clamped),
      pitch: before.snapshot.pitch + (after.snapshot.pitch - before.snapshot.pitch) * clamped,
    };
  }

  sendInput(input: Omit<PlayerInput, 'seq' | 'timestamp'>): PlayerInput {
    const full: PlayerInput = {
      ...input,
      seq: ++this.inputSeq,
      timestamp: Date.now(),
    };
    this.socket?.emit(SocketEvents.PLAYER_INPUT, full);
    this.pendingInputs.push(full);
    if (this.pendingInputs.length > 128) this.pendingInputs.shift();
    return full;
  }

  sendShoot(targetId: string, hitZone: 'head' | 'body' | 'leg', hitPosition: Vec3): void {
    this.socket?.emit(SocketEvents.COMBAT_HIT, { targetId, hitZone, hitPosition });
  }

  joinLobby(lobbyId?: string, config?: any): void {
    this.socket?.emit(SocketEvents.LOBBY_JOIN, { lobbyId, config });
  }

  readyUp(): void {
    this.socket?.emit(SocketEvents.LOBBY_READY);
  }

  quickJoin(mode: string, map: string): void {
    this.socket?.emit('matchmaking:join', { mode, map });
  }

  sendChat(message: string): void {
    this.socket?.emit(SocketEvents.CHAT_MESSAGE, message);
  }

  measurePing(): Promise<number> {
    return new Promise((resolve) => {
      const start = Date.now();
      this.socket?.emit(SocketEvents.PING, start, () => {
        resolve(Date.now() - start);
      });
    });
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }

  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff >  Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
