import { Server, Socket } from 'socket.io';
import { v4 as uuid } from 'uuid';
import type {
  MatchConfig,
  MatchState,
  MatchPhase,
  PlayerInput,
  KillEvent,
  DamageEvent,
  Team,
  Vec3,
  WeaponId,
} from '../../../shared/types/index';
import { SocketEvents } from '../../../shared/types/index';
import { ServerPlayer } from './ServerPlayer';
import { AntiCheat } from './AntiCheat';
import { WEAPONS, calcDamage } from './WeaponConfig';
import {
  SNAPSHOT_INTERVAL,
  TICK_INTERVAL,
  XP_PER_KILL,
  XP_PER_ASSIST,
  XP_PER_HEADSHOT_BONUS,
  XP_PER_WIN,
  XP_PER_MATCH,
  KILL_STREAK_MESSAGES,
  levelFromXp,
  RESPAWN_DELAY,
} from '../config/constants';
import { incrementStats } from '../models/Player';
import { saveMatch } from '../models/Match';

// Spawn points per map
const SPAWN_POINTS: Record<string, Vec3[]> = {
  arena: [
    { x: 0, y: 0, z: 8 }, { x: 0, y: 0, z: -8 },
    { x: 8, y: 0, z: 0 }, { x: -8, y: 0, z: 0 },
    { x: 5, y: 0, z: 5 }, { x: -5, y: 0, z: -5 },
    { x: 5, y: 0, z: -5 }, { x: -5, y: 0, z: 5 },
  ],
  warehouse: [
    { x: -15, y: 0, z: 10 }, { x: 15, y: 0, z: -10 },
    { x: -15, y: 0, z: -10 }, { x: 15, y: 0, z: 10 },
    { x: 0, y: 0, z: 15 }, { x: 0, y: 0, z: -15 },
    { x: -8, y: 0, z: 0 }, { x: 8, y: 0, z: 0 },
  ],
  training: [
    { x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 5 },
    { x: -5, y: 0, z: 5 }, { x: 5, y: 0, z: -5 },
  ],
};

export class GameRoom {
  readonly id: string;
  readonly config: MatchConfig;

  private io: Server;
  private players = new Map<string, ServerPlayer>(); // socketId -> player
  private anticheat = new AntiCheat();

  phase: MatchPhase = 'waiting';
  private timeRemaining: number;
  private redScore = 0;
  private blueScore = 0;
  private startedAt: Date | null = null;

  private tickTimer: NodeJS.Timeout | null = null;
  private snapshotTimer: NodeJS.Timeout | null = null;
  private phaseTimer: NodeJS.Timeout | null = null;

  private spawnUsed = new Set<number>();

  constructor(io: Server, config: MatchConfig) {
    this.id = uuid();
    this.io = io;
    this.config = config;
    this.timeRemaining = config.timeLimit;
  }

  get playerCount(): number { return this.players.size; }
  get isFull(): boolean { return this.players.size >= this.config.maxPlayers; }

  addPlayer(socket: Socket, username: string, dbId: string, loadout: WeaponId[]): ServerPlayer {
    const p = new ServerPlayer(socket.id, username, dbId);
    p.loadout = loadout;
    p.team = this.assignTeam();
    this.players.set(socket.id, p);

    socket.join(this.id);
    this.io.to(this.id).emit(SocketEvents.PLAYER_JOIN, {
      id: p.id, username, team: p.team,
    });

    if (this.phase === 'active') this.spawnPlayer(p);
    if (this.phase === 'waiting' && this.players.size >= 2) this.beginCountdown();

    return p;
  }

  removePlayer(socketId: string): void {
    const p = this.players.get(socketId);
    if (!p) return;
    this.players.delete(socketId);
    this.anticheat.removePlayer(p.id);
    this.io.to(this.id).emit(SocketEvents.PLAYER_LEAVE, { id: p.id, username: p.username });
    if (this.players.size === 0) this.stop();
  }

  handleInput(socketId: string, input: PlayerInput): void {
    const p = this.players.get(socketId);
    if (!p || p.state !== 'alive' || this.phase !== 'active') return;

    const check = this.anticheat.validateInput(p.id, input);
    if (!check.ok) return;

    // Validate movement
    this.anticheat.validateMovement(p.id, p.position, 12);

    const spawnPts = SPAWN_POINTS[this.config.map] ?? SPAWN_POINTS.arena;
    p.applyInput(input, spawnPts);
  }

  handleShoot(
    socketId: string,
    targetId: string,
    hitZone: 'head' | 'body' | 'leg',
    hitPosition: Vec3
  ): void {
    const attacker = this.players.get(socketId);
    if (!attacker || attacker.state !== 'alive' || this.phase !== 'active') return;

    const cfg = WEAPONS[attacker.weapon];
    if (!cfg) return;

    if (!attacker.canFire()) return;

    // Anti-cheat: fire rate
    if (!cfg.isMelee && !this.anticheat.validateFireRate(attacker.id, cfg.fireRate)) return;

    // Find victim by player id
    let victim: ServerPlayer | undefined;
    for (const [, p] of this.players) {
      if (p.id === targetId) { victim = p; break; }
    }
    if (!victim || victim.state !== 'alive') return;

    // Anti-cheat: range validation
    if (!this.anticheat.validateShot(attacker.position, victim.position, cfg.range)) return;

    const dx = victim.position.x - attacker.position.x;
    const dy = victim.position.y - attacker.position.y;
    const dz = victim.position.z - attacker.position.z;
    const distance = Math.sqrt(dx*dx + dy*dy + dz*dz);

    const damage = calcDamage(cfg, distance, hitZone);
    const isHeadshot = hitZone === 'head';
    attacker.consumeAmmo();

    const dmgEvent: DamageEvent = {
      attackerId: attacker.id,
      victimId: victim.id,
      damage,
      weapon: attacker.weapon,
      isHeadshot,
      hitPosition,
    };
    this.io.to(this.id).emit(SocketEvents.COMBAT_DAMAGE, dmgEvent);

    // Send hit marker to attacker
    const attackerSocket = this.io.sockets.sockets.get(attacker.socketId);

    const { died } = victim.applyDamage(damage, attacker.id, this.players);

    if (died) {
      this.handleKill(attacker, victim, isHeadshot);
    } else {
      attackerSocket?.emit(SocketEvents.COMBAT_HIT, {
        damage, isHeadshot, isKill: false,
      });
    }
  }

  private handleKill(attacker: ServerPlayer, victim: ServerPlayer, isHeadshot: boolean): void {
    attacker.stats.kills++;
    attacker.stats.score += 100 + (isHeadshot ? 50 : 0);
    if (isHeadshot) attacker.stats.headshotKills++;
    attacker.killStreak++;

    if (this.config.mode === 'tdm') {
      if (attacker.team === 'red') this.redScore++;
      else this.blueScore++;
    } else {
      attacker.stats.score += 10; // FFA score
    }

    // Check assists (other players who dealt damage to victim)
    for (const [, p] of this.players) {
      if (p.id === attacker.id || p.id === victim.id) continue;
      const dmg = p.assistTargets.get(victim.id) ?? 0;
      if (dmg >= 10) {
        p.stats.assists++;
        p.stats.score += 25;
        p.assistTargets.delete(victim.id);
        const as = this.io.sockets.sockets.get(p.socketId);
        as?.emit(SocketEvents.COMBAT_HIT, { damage: 0, isHeadshot: false, isKill: false });
      }
    }

    const killEvent: KillEvent = {
      killerId: attacker.id,
      killerName: attacker.username,
      victimId: victim.id,
      victimName: victim.username,
      weapon: attacker.weapon,
      isHeadshot,
      timestamp: Date.now(),
    };
    this.io.to(this.id).emit(SocketEvents.COMBAT_KILL, killEvent);

    const attackerSocket = this.io.sockets.sockets.get(attacker.socketId);
    attackerSocket?.emit(SocketEvents.COMBAT_HIT, { damage: 0, isHeadshot, isKill: true });

    // Kill streak announcement
    const streakMsg = KILL_STREAK_MESSAGES[attacker.killStreak];
    if (streakMsg) {
      this.io.to(this.id).emit(SocketEvents.CHAT_SYSTEM, {
        message: `${attacker.username} is on a ${streakMsg}!`,
      });
    }

    victim.assistTargets.clear();

    // Schedule respawn
    setTimeout(() => this.spawnPlayer(victim), RESPAWN_DELAY);

    // Check win condition
    this.checkWinCondition();
  }

  private spawnPlayer(p: ServerPlayer): void {
    const pts = SPAWN_POINTS[this.config.map] ?? SPAWN_POINTS.arena;
    const pos = this.getFreeSpawnPoint(pts);
    p.spawn(pos);
    const victimSocket = this.io.sockets.sockets.get(p.socketId);
    victimSocket?.emit(SocketEvents.PLAYER_SPAWN, { position: pos });
    this.io.to(this.id).emit(SocketEvents.PLAYER_RESPAWN, { id: p.id, position: pos });
  }

  private getFreeSpawnPoint(pts: Vec3[]): Vec3 {
    // Prefer spawn far from enemies
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      let safe = true;
      for (const [, p] of this.players) {
        if (p.state !== 'alive') continue;
        const dx = p.position.x - pt.x;
        const dz = p.position.z - pt.z;
        if (Math.sqrt(dx*dx + dz*dz) < 5) { safe = false; break; }
      }
      if (safe) return pt;
    }
    return pts[Math.floor(Math.random() * pts.length)];
  }

  private assignTeam(): Team {
    if (this.config.mode !== 'tdm') return 'none';
    let red = 0, blue = 0;
    for (const [, p] of this.players) {
      if (p.team === 'red') red++;
      else if (p.team === 'blue') blue++;
    }
    return red <= blue ? 'red' : 'blue';
  }

  private beginCountdown(): void {
    if (this.phase !== 'waiting') return;
    this.phase = 'countdown';
    this.io.to(this.id).emit(SocketEvents.MATCH_PHASE, { phase: 'countdown', countdown: 5 });

    let countdown = 5;
    const timer = setInterval(() => {
      countdown--;
      this.io.to(this.id).emit(SocketEvents.MATCH_PHASE, { phase: 'countdown', countdown });
      if (countdown <= 0) {
        clearInterval(timer);
        this.startMatch();
      }
    }, 1000);
  }

  private startMatch(): void {
    this.phase = 'active';
    this.startedAt = new Date();
    this.redScore = 0;
    this.blueScore = 0;

    for (const [, p] of this.players) {
      this.spawnPlayer(p);
      p.stats = { kills: 0, deaths: 0, assists: 0, headshotKills: 0, damage: 0, score: 0 };
    }

    this.io.to(this.id).emit(SocketEvents.MATCH_START, {
      config: this.config,
      timeRemaining: this.timeRemaining,
    });

    this.tickTimer = setInterval(() => this.tick(), TICK_INTERVAL);
    this.snapshotTimer = setInterval(() => this.sendSnapshot(), SNAPSHOT_INTERVAL);

    // Match timer
    this.phaseTimer = setInterval(() => {
      this.timeRemaining--;
      if (this.timeRemaining <= 0) this.endMatch();
    }, 1000);
  }

  private tick(): void {
    // Respawn checks happen via setTimeout in handleKill
    // This tick handles server-side validation
  }

  private sendSnapshot(): void {
    const snapshot: MatchState = {
      id: this.id,
      config: this.config,
      phase: this.phase,
      timeRemaining: this.timeRemaining,
      redScore: this.redScore,
      blueScore: this.blueScore,
      players: {},
      playerStats: {},
      playerTeams: {},
    };

    for (const [, p] of this.players) {
      snapshot.players[p.id] = p.toSnapshot();
      snapshot.playerStats[p.id] = { ...p.stats };
      snapshot.playerTeams[p.id] = p.team;
    }

    this.io.to(this.id).emit(SocketEvents.MATCH_SNAPSHOT, snapshot);
  }

  private checkWinCondition(): void {
    const limit = this.config.mode === 'tdm'
      ? this.config.scoreLimit
      : this.config.scoreLimit;

    if (this.config.mode === 'tdm') {
      if (this.redScore >= limit || this.blueScore >= limit) this.endMatch();
    } else {
      for (const [, p] of this.players) {
        if (p.stats.kills >= limit) { this.endMatch(); return; }
      }
    }
  }

  private async endMatch(): Promise<void> {
    if (this.phase === 'ended') return;
    this.phase = 'ended';

    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.snapshotTimer) clearInterval(this.snapshotTimer);
    if (this.phaseTimer) clearInterval(this.phaseTimer);

    // Determine winner
    let winnerId: string | null = null;
    let topScore = -1;
    for (const [, p] of this.players) {
      if (p.stats.score > topScore) { topScore = p.stats.score; winnerId = p.id; }
    }

    // Award XP & save stats
    await this.persistResults(winnerId);

    const finalSnapshot = this.buildFinalState();
    this.io.to(this.id).emit(SocketEvents.MATCH_END, { winner: winnerId, state: finalSnapshot });
  }

  private async persistResults(winnerId: string | null): Promise<void> {
    const matchPlayers = [];
    const duration = this.startedAt
      ? Math.round((Date.now() - this.startedAt.getTime()) / 1000)
      : 0;

    for (const [, p] of this.players) {
      const isWinner = p.id === winnerId ||
        (this.config.mode === 'tdm' && this.redScore > this.blueScore && p.team === 'red') ||
        (this.config.mode === 'tdm' && this.blueScore > this.redScore && p.team === 'blue');

      let xp = XP_PER_MATCH;
      xp += p.stats.kills * XP_PER_KILL;
      xp += p.stats.assists * XP_PER_ASSIST;
      xp += p.stats.headshotKills * XP_PER_HEADSHOT_BONUS;
      if (isWinner) xp += XP_PER_WIN;

      matchPlayers.push({
        playerId: p.dbId,
        username: p.username,
        kills: p.stats.kills,
        deaths: p.stats.deaths,
        assists: p.stats.assists,
        headshots: p.stats.headshotKills,
        damage: p.stats.damage,
        score: p.stats.score,
        team: p.team,
        xpEarned: xp,
      });

      try {
        await incrementStats(p.dbId, {
          xp,
          total_kills:   p.stats.kills,
          total_deaths:  p.stats.deaths,
          total_assists: p.stats.assists,
          total_matches: 1,
          total_wins:    isWinner ? 1 : 0,
        });
      } catch (e) {
        console.error('[GameRoom] Failed to update player stats:', e);
      }
    }

    try {
      await saveMatch({
        mode: this.config.mode,
        map: this.config.map,
        players: matchPlayers,
        winner: winnerId,
        duration,
        redScore: this.redScore,
        blueScore: this.blueScore,
        startedAt: this.startedAt ?? new Date(),
      });
    } catch (e) {
      console.error('[GameRoom] Failed to save match:', e);
    }
  }

  private buildFinalState(): MatchState {
    const state: MatchState = {
      id: this.id,
      config: this.config,
      phase: 'ended',
      timeRemaining: 0,
      redScore: this.redScore,
      blueScore: this.blueScore,
      players: {},
      playerStats: {},
      playerTeams: {},
    };
    for (const [, p] of this.players) {
      state.players[p.id] = p.toSnapshot();
      state.playerStats[p.id] = { ...p.stats };
      state.playerTeams[p.id] = p.team;
    }
    return state;
  }

  stop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.snapshotTimer) clearInterval(this.snapshotTimer);
    if (this.phaseTimer) clearInterval(this.phaseTimer);
  }
}
