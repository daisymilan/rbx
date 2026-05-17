export const TICK_RATE = parseInt(process.env.TICK_RATE ?? '64');
export const TICK_INTERVAL = 1000 / TICK_RATE;
export const SNAPSHOT_RATE = parseInt(process.env.SNAPSHOT_RATE ?? '20');
export const SNAPSHOT_INTERVAL = 1000 / SNAPSHOT_RATE;

export const MAX_PLAYERS_PER_ROOM = parseInt(process.env.MAX_PLAYERS_PER_ROOM ?? '16');
export const MAX_INPUT_BUFFER = 128;
export const MAX_POSITION_DELTA = 8;      // units per tick max, anti-teleport
export const MAX_SPEED = 12;              // units/s absolute cap
export const RESPAWN_DELAY = 3000;        // ms
export const SPAWN_INVULNERABILITY = 2000;// ms
export const MAX_HEALTH = 100;
export const MAX_ARMOR = 100;
export const MATCH_TIME = 600;            // seconds
export const SCORE_LIMIT_FFA = 30;
export const SCORE_LIMIT_TDM = 50;

// XP rewards
export const XP_PER_KILL = 100;
export const XP_PER_ASSIST = 25;
export const XP_PER_HEADSHOT_BONUS = 50;
export const XP_PER_WIN = 200;
export const XP_PER_MATCH = 50;

// Leveling formula: level = floor(sqrt(xp / 100))
export function xpForLevel(level: number): number {
  return level * level * 100;
}
export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 100));
}

// Kill streak rewards
export const KILL_STREAK_MESSAGES: Record<number, string> = {
  3:  'Killing Spree',
  5:  'Rampage',
  7:  'Dominating',
  10: 'Godlike',
  15: 'Unstoppable',
};
