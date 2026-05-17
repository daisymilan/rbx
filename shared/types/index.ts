// ============================================================
// SHARED TYPES — used by both client and server
// ============================================================

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

// ─── Weapon ──────────────────────────────────────────────────

export type WeaponId = 'knife' | 'pistol' | 'assault_rifle' | 'shotgun' | 'sniper';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  damage: number;
  headMultiplier: number;
  bodyMultiplier: number;
  legMultiplier: number;
  fireRate: number;          // ms between shots
  clipSize: number;
  reserveAmmo: number;
  reloadTime: number;        // ms
  spread: number;            // radians
  recoil: Vec2;
  range: number;             // units
  falloff: number;           // damage falloff per unit past half-range
  pellets?: number;          // shotgun pellets
  isMelee?: boolean;
  meleeRange?: number;
  meleeCombo?: number[];     // damage per combo hit
}

// ─── Player ──────────────────────────────────────────────────

export type PlayerState = 'alive' | 'dead' | 'spectating' | 'lobby';

export interface PlayerInput {
  seq: number;
  timestamp: number;
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  shoot: boolean;
  altShoot: boolean;        // knife stab / alt fire
  reload: boolean;
  switchWeapon: WeaponId | null;
  yaw: number;
  pitch: number;
  dt: number;
}

export interface PlayerSnapshot {
  id: string;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  health: number;
  armor: number;
  state: PlayerState;
  weapon: WeaponId;
  ammo: number;
  reserveAmmo: number;
  isCrouching: boolean;
  isSprinting: boolean;
  isGrounded: boolean;
  killStreak: number;
  lastInputSeq: number;
}

export interface PlayerStats {
  kills: number;
  deaths: number;
  assists: number;
  headshotKills: number;
  damage: number;
  score: number;
}

export interface PlayerProfile {
  id: string;
  username: string;
  level: number;
  xp: number;
  totalKills: number;
  totalDeaths: number;
  totalWins: number;
  totalMatches: number;
  rank: string;
  mmr: number;
  cosmetics: string[];
  equippedSkin: string;
  equippedKnifeSkin: string;
  unlockedWeapons: WeaponId[];
  loadout: WeaponId[];
  createdAt: string;
}

// ─── Game State ───────────────────────────────────────────────

export type GameMode = 'ffa' | 'tdm' | 'knife_only';
export type MapId = 'arena' | 'warehouse' | 'training';
export type Team = 'red' | 'blue' | 'none';
export type MatchPhase = 'waiting' | 'countdown' | 'active' | 'ended';

export interface MatchConfig {
  mode: GameMode;
  map: MapId;
  maxPlayers: number;
  scoreLimit: number;
  timeLimit: number;      // seconds
  respawnDelay: number;   // ms
  friendlyFire: boolean;
}

export interface MatchState {
  id: string;
  config: MatchConfig;
  phase: MatchPhase;
  timeRemaining: number;
  redScore: number;
  blueScore: number;
  players: Record<string, PlayerSnapshot>;
  playerStats: Record<string, PlayerStats>;
  playerTeams: Record<string, Team>;
}

// ─── Events ───────────────────────────────────────────────────

export interface KillEvent {
  killerId: string;
  killerName: string;
  victimId: string;
  victimName: string;
  weapon: WeaponId;
  isHeadshot: boolean;
  timestamp: number;
}

export interface DamageEvent {
  attackerId: string;
  victimId: string;
  damage: number;
  weapon: WeaponId;
  isHeadshot: boolean;
  hitPosition: Vec3;
}

export interface HitMarkerEvent {
  damage: number;
  isHeadshot: boolean;
  isKill: boolean;
}

export interface SpawnEvent {
  playerId: string;
  position: Vec3;
  timestamp: number;
}

// ─── Socket Events ────────────────────────────────────────────

export const SocketEvents = {
  // Auth
  AUTH_VALIDATE:    'auth:validate',
  AUTH_OK:          'auth:ok',
  AUTH_FAIL:        'auth:fail',

  // Lobby
  LOBBY_JOIN:       'lobby:join',
  LOBBY_LEAVE:      'lobby:leave',
  LOBBY_STATE:      'lobby:state',
  LOBBY_READY:      'lobby:ready',
  LOBBY_START:      'lobby:start',

  // Match
  MATCH_JOIN:       'match:join',
  MATCH_LEAVE:      'match:leave',
  MATCH_STATE:      'match:state',
  MATCH_SNAPSHOT:   'match:snapshot',
  MATCH_START:      'match:start',
  MATCH_END:        'match:end',
  MATCH_PHASE:      'match:phase',

  // Player
  PLAYER_INPUT:     'player:input',
  PLAYER_SPAWN:     'player:spawn',
  PLAYER_DEATH:     'player:death',
  PLAYER_RESPAWN:   'player:respawn',
  PLAYER_JOIN:      'player:join',
  PLAYER_LEAVE:     'player:leave',

  // Combat
  COMBAT_HIT:       'combat:hit',
  COMBAT_KILL:      'combat:kill',
  COMBAT_DAMAGE:    'combat:damage',

  // Chat
  CHAT_MESSAGE:     'chat:message',
  CHAT_SYSTEM:      'chat:system',

  // Misc
  PING:             'ping',
  PONG:             'pong',
  ERROR:            'error',
} as const;

// ─── Lobby ────────────────────────────────────────────────────

export interface LobbyPlayer {
  id: string;
  username: string;
  level: number;
  isReady: boolean;
  isHost: boolean;
  team: Team;
  ping: number;
}

export interface LobbyState {
  id: string;
  players: LobbyPlayer[];
  config: MatchConfig;
  phase: 'waiting' | 'countdown' | 'starting';
  countdown: number;
}

// ─── API Types ────────────────────────────────────────────────

export interface AuthResponse {
  token: string;
  player: PlayerProfile;
}

export interface ApiError {
  message: string;
  code: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  level: number;
  kills: number;
  kd: number;
  wins: number;
  mmr: number;
}
