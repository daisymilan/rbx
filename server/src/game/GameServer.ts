import { Server, Socket } from 'socket.io';
import type { MatchConfig, WeaponId, LobbyState, LobbyPlayer } from '../../../shared/types/index';
import { SocketEvents } from '../../../shared/types/index';
import { GameRoom } from './GameRoom';
import { MAX_PLAYERS_PER_ROOM } from '../config/constants';
import { v4 as uuid } from 'uuid';

interface AuthedSocket {
  socket: Socket;
  playerId: string;
  dbId: string;
  username: string;
  level: number;
  loadout: WeaponId[];
  ping: number;
  lobbyId: string | null;
  roomId: string | null;
}

interface LobbyEntry {
  id: string;
  host: string;          // socketId
  players: Map<string, AuthedSocket>;
  config: MatchConfig;
  readySet: Set<string>;
  countdown: NodeJS.Timeout | null;
}

export class GameServer {
  private authed = new Map<string, AuthedSocket>();    // socketId -> data
  private rooms = new Map<string, GameRoom>();          // roomId -> room
  private lobbies = new Map<string, LobbyEntry>();      // lobbyId -> lobby

  constructor(private io: Server) {}

  registerSocket(
    socket: Socket,
    playerId: string,
    dbId: string,
    username: string,
    level: number,
    loadout: WeaponId[]
  ): void {
    this.authed.set(socket.id, {
      socket, playerId, dbId, username, level, loadout,
      ping: 0, lobbyId: null, roomId: null,
    });

    socket.on(SocketEvents.LOBBY_JOIN,    (data) => this.handleLobbyJoin(socket, data));
    socket.on(SocketEvents.LOBBY_LEAVE,   ()     => this.handleLobbyLeave(socket));
    socket.on(SocketEvents.LOBBY_READY,   ()     => this.handleLobbyReady(socket));
    socket.on(SocketEvents.PLAYER_INPUT,  (input) => this.handleInput(socket, input));
    socket.on(SocketEvents.COMBAT_HIT,    (data)  => this.handleShoot(socket, data));
    socket.on(SocketEvents.PING,          (ts)    => socket.emit(SocketEvents.PONG, ts));
    socket.on('disconnect',               ()     => this.handleDisconnect(socket));
  }

  // ─── Lobby ───────────────────────────────────────────────────

  private handleLobbyJoin(
    socket: Socket,
    data: { lobbyId?: string; config?: Partial<MatchConfig> }
  ): void {
    const auth = this.authed.get(socket.id);
    if (!auth) return;

    // Leave current lobby if in one
    if (auth.lobbyId) this.leaveLobby(socket);

    let lobby: LobbyEntry;
    if (data.lobbyId && this.lobbies.has(data.lobbyId)) {
      lobby = this.lobbies.get(data.lobbyId)!;
      if (lobby.players.size >= lobby.config.maxPlayers) {
        socket.emit(SocketEvents.ERROR, { message: 'Lobby is full' });
        return;
      }
    } else {
      // Create new lobby
      const config: MatchConfig = {
        mode: data.config?.mode ?? 'ffa',
        map: data.config?.map ?? 'arena',
        maxPlayers: data.config?.maxPlayers ?? 8,
        scoreLimit: data.config?.scoreLimit ?? 30,
        timeLimit: data.config?.timeLimit ?? 600,
        respawnDelay: 3000,
        friendlyFire: false,
      };
      lobby = {
        id: uuid(),
        host: socket.id,
        players: new Map(),
        config,
        readySet: new Set(),
        countdown: null,
      };
      this.lobbies.set(lobby.id, lobby);
    }

    auth.lobbyId = lobby.id;
    lobby.players.set(socket.id, auth);
    socket.join(`lobby:${lobby.id}`);

    this.broadcastLobbyState(lobby);
  }

  private handleLobbyLeave(socket: Socket): void {
    this.leaveLobby(socket);
  }

  private handleLobbyReady(socket: Socket): void {
    const auth = this.authed.get(socket.id);
    if (!auth?.lobbyId) return;
    const lobby = this.lobbies.get(auth.lobbyId);
    if (!lobby) return;

    if (lobby.readySet.has(socket.id)) {
      lobby.readySet.delete(socket.id);
    } else {
      lobby.readySet.add(socket.id);
    }

    // All ready → start countdown
    if (lobby.players.size >= 2 && lobby.readySet.size === lobby.players.size) {
      this.startLobbyCountdown(lobby);
    }

    this.broadcastLobbyState(lobby);
  }

  private startLobbyCountdown(lobby: LobbyEntry): void {
    if (lobby.countdown) return;
    let count = 5;
    this.io.to(`lobby:${lobby.id}`).emit(SocketEvents.LOBBY_STATE, {
      ...this.buildLobbyState(lobby), phase: 'countdown', countdown: count,
    });

    lobby.countdown = setInterval(() => {
      count--;
      if (count <= 0) {
        if (lobby.countdown) clearInterval(lobby.countdown);
        lobby.countdown = null;
        this.startMatchFromLobby(lobby);
      } else {
        this.io.to(`lobby:${lobby.id}`).emit(SocketEvents.LOBBY_STATE, {
          ...this.buildLobbyState(lobby), phase: 'countdown', countdown: count,
        });
      }
    }, 1000);
  }

  private startMatchFromLobby(lobby: LobbyEntry): void {
    const room = new GameRoom(this.io, lobby.config);
    this.rooms.set(room.id, room);

    for (const [sid, auth] of lobby.players) {
      auth.lobbyId = null;
      auth.roomId = room.id;
      const player = room.addPlayer(auth.socket, auth.username, auth.dbId, auth.loadout);
      auth.playerId = player.id;
    }

    this.lobbies.delete(lobby.id);
  }

  private leaveLobby(socket: Socket): void {
    const auth = this.authed.get(socket.id);
    if (!auth?.lobbyId) return;
    const lobby = this.lobbies.get(auth.lobbyId);
    if (!lobby) return;

    lobby.players.delete(socket.id);
    lobby.readySet.delete(socket.id);
    socket.leave(`lobby:${lobby.id}`);
    auth.lobbyId = null;

    if (lobby.countdown) { clearInterval(lobby.countdown); lobby.countdown = null; }

    if (lobby.players.size === 0) {
      this.lobbies.delete(lobby.id);
    } else {
      if (lobby.host === socket.id) {
        lobby.host = [...lobby.players.keys()][0];
      }
      this.broadcastLobbyState(lobby);
    }
  }

  private buildLobbyState(lobby: LobbyEntry): LobbyState {
    const players: LobbyPlayer[] = [];
    for (const [sid, auth] of lobby.players) {
      players.push({
        id: auth.playerId,
        username: auth.username,
        level: auth.level,
        isReady: lobby.readySet.has(sid),
        isHost: sid === lobby.host,
        team: 'none',
        ping: auth.ping,
      });
    }
    return {
      id: lobby.id,
      players,
      config: lobby.config,
      phase: 'waiting',
      countdown: 0,
    };
  }

  private broadcastLobbyState(lobby: LobbyEntry): void {
    this.io.to(`lobby:${lobby.id}`).emit(SocketEvents.LOBBY_STATE, this.buildLobbyState(lobby));
  }

  // ─── In-match ────────────────────────────────────────────────

  private handleInput(socket: Socket, input: unknown): void {
    const auth = this.authed.get(socket.id);
    if (!auth?.roomId) return;
    const room = this.rooms.get(auth.roomId);
    room?.handleInput(socket.id, input as any);
  }

  private handleShoot(
    socket: Socket,
    data: { targetId: string; hitZone: 'head' | 'body' | 'leg'; hitPosition: any }
  ): void {
    const auth = this.authed.get(socket.id);
    if (!auth?.roomId) return;
    const room = this.rooms.get(auth.roomId);
    room?.handleShoot(socket.id, data.targetId, data.hitZone, data.hitPosition);
  }

  private handleDisconnect(socket: Socket): void {
    const auth = this.authed.get(socket.id);
    if (!auth) return;

    if (auth.lobbyId) this.leaveLobby(socket);
    if (auth.roomId) {
      const room = this.rooms.get(auth.roomId);
      room?.removePlayer(socket.id);
      if (room && room.playerCount === 0) {
        room.stop();
        this.rooms.delete(auth.roomId);
      }
    }
    this.authed.delete(socket.id);
  }

  // ─── Quick-join matchmaking ───────────────────────────────────

  quickJoin(
    socket: Socket,
    mode: string,
    map: string
  ): void {
    // Try to find an existing room with space
    for (const [, room] of this.rooms) {
      if (
        room.config.mode === mode &&
        room.config.map === map &&
        !room.isFull &&
        (room.phase === 'waiting' || room.phase === 'active')
      ) {
        const auth = this.authed.get(socket.id);
        if (!auth) return;
        auth.roomId = room.id;
        const p = room.addPlayer(socket, auth.username, auth.dbId, auth.loadout);
        auth.playerId = p.id;
        return;
      }
    }

    // No room found — create lobby
    this.handleLobbyJoin(socket, {
      config: {
        mode: mode as any,
        map: map as any,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        scoreLimit: 30,
        timeLimit: 600,
        respawnDelay: 3000,
        friendlyFire: false,
      },
    });
  }
}
