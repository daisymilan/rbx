import { Server, Socket } from 'socket.io';
import { verifyToken } from '../middleware/auth';
import * as PlayerModel from '../models/Player';
import { GameServer } from '../game/GameServer';
import { SocketEvents } from '../../../shared/types/index';
import type { WeaponId } from '../../../shared/types/index';

export function initSocketManager(io: Server): void {
  const gameServer = new GameServer(io);

  io.on('connection', async (socket: Socket) => {
    console.log(`[Socket] New connection: ${socket.id}`);

    // Auth handshake — client sends token on connect
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      socket.emit(SocketEvents.AUTH_FAIL, { message: 'No auth token' });
      socket.disconnect(true);
      return;
    }

    const payload = verifyToken(token);
    if (!payload) {
      socket.emit(SocketEvents.AUTH_FAIL, { message: 'Invalid token' });
      socket.disconnect(true);
      return;
    }

    let playerDoc;
    try {
      playerDoc = await PlayerModel.findById(payload.id);
    } catch {
      socket.emit(SocketEvents.AUTH_FAIL, { message: 'DB error' });
      socket.disconnect(true);
      return;
    }

    if (!playerDoc) {
      socket.emit(SocketEvents.AUTH_FAIL, { message: 'Player not found' });
      socket.disconnect(true);
      return;
    }

    socket.emit(SocketEvents.AUTH_OK, { player: PlayerModel.rowToProfile(playerDoc) });
    console.log(`[Socket] Authenticated: ${playerDoc.username} (${socket.id})`);

    // Register with game server
    gameServer.registerSocket(
      socket,
      playerDoc.id,
      playerDoc.id,
      playerDoc.username,
      playerDoc.level,
      playerDoc.loadout as WeaponId[]
    );

    // Quick join matchmaking
    socket.on('matchmaking:join', (data: { mode?: string; map?: string }) => {
      gameServer.quickJoin(socket, data.mode ?? 'ffa', data.map ?? 'arena');
    });

    // Chat
    socket.on(SocketEvents.CHAT_MESSAGE, (msg: string) => {
      const clean = String(msg).slice(0, 200).replace(/<[^>]*>/g, '');
      socket.broadcast.emit(SocketEvents.CHAT_MESSAGE, {
        from: playerDoc.username,
        message: clean,
        timestamp: Date.now(),
      });
    });
  });
}
