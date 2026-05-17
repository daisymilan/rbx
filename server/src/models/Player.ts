import bcrypt from 'bcryptjs';
import { supabase } from '../config/supabase';
import type { PlayerProfile, WeaponId } from '../../../shared/types/index';
import { levelFromXp } from '../config/constants';

// ─── DB row shape ─────────────────────────────────────────────

export interface PlayerRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  level: number;
  xp: number;
  total_kills: number;
  total_deaths: number;
  total_assists: number;
  total_wins: number;
  total_matches: number;
  rank: string;
  mmr: number;
  cosmetics: string[];
  equipped_skin: string;
  equipped_knife_skin: string;
  unlocked_weapons: string[];
  loadout: string[];
  daily_reward_last_claimed: string | null;
  daily_reward_streak: number;
  created_at: string;
  updated_at: string;
}

// ─── Helpers ──────────────────────────────────────────────────

export function rowToProfile(row: PlayerRow): PlayerProfile {
  return {
    id: row.id,
    username: row.username,
    level: row.level,
    xp: row.xp,
    totalKills: row.total_kills,
    totalDeaths: row.total_deaths,
    totalWins: row.total_wins,
    totalMatches: row.total_matches,
    rank: row.rank,
    mmr: row.mmr,
    cosmetics: row.cosmetics,
    equippedSkin: row.equipped_skin,
    equippedKnifeSkin: row.equipped_knife_skin,
    unlockedWeapons: row.unlocked_weapons as WeaponId[],
    loadout: row.loadout as WeaponId[],
    createdAt: row.created_at,
  };
}

// ─── CRUD ─────────────────────────────────────────────────────

export async function findById(id: string): Promise<PlayerRow | null> {
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .eq('id', id)
    .single();
  if (error) return null;
  return data as PlayerRow;
}

export async function findByUsernameOrEmail(
  username: string,
  email: string
): Promise<PlayerRow | null> {
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .or(`username.eq.${username},email.eq.${email.toLowerCase()}`)
    .maybeSingle();
  if (error) return null;
  return (data as PlayerRow) ?? null;
}

export async function findByLogin(usernameOrEmail: string): Promise<PlayerRow | null> {
  const lower = usernameOrEmail.toLowerCase();
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .or(`username.eq.${usernameOrEmail},email.eq.${lower}`)
    .maybeSingle();
  if (error) return null;
  return (data as PlayerRow) ?? null;
}

export async function createPlayer(params: {
  username: string;
  email: string;
  password: string;
}): Promise<PlayerRow> {
  const passwordHash = await bcrypt.hash(params.password, 12);
  const { data, error } = await supabase
    .from('players')
    .insert({
      username: params.username,
      email: params.email.toLowerCase(),
      password_hash: passwordHash,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as PlayerRow;
}

export async function comparePassword(
  row: PlayerRow,
  candidate: string
): Promise<boolean> {
  return bcrypt.compare(candidate, row.password_hash);
}

export async function incrementStats(
  id: string,
  delta: Partial<{
    xp: number;
    total_kills: number;
    total_deaths: number;
    total_assists: number;
    total_wins: number;
    total_matches: number;
  }>
): Promise<void> {
  // Fetch current values, add delta, update — Supabase doesn't have $inc
  const { data, error } = await supabase
    .from('players')
    .select('xp,total_kills,total_deaths,total_assists,total_wins,total_matches')
    .eq('id', id)
    .single();
  if (error || !data) return;

  const row = data as Pick<PlayerRow, 'xp' | 'total_kills' | 'total_deaths' | 'total_assists' | 'total_wins' | 'total_matches'>;
  const newXp = (row.xp ?? 0) + (delta.xp ?? 0);

  await supabase.from('players').update({
    xp:            newXp,
    level:         levelFromXp(newXp),
    total_kills:   (row.total_kills   ?? 0) + (delta.total_kills   ?? 0),
    total_deaths:  (row.total_deaths  ?? 0) + (delta.total_deaths  ?? 0),
    total_assists: (row.total_assists ?? 0) + (delta.total_assists ?? 0),
    total_wins:    (row.total_wins    ?? 0) + (delta.total_wins    ?? 0),
    total_matches: (row.total_matches ?? 0) + (delta.total_matches ?? 0),
  }).eq('id', id);
}

export async function updateLoadout(id: string, loadout: WeaponId[]): Promise<void> {
  await supabase.from('players').update({ loadout }).eq('id', id);
}

export async function updateSkin(id: string, skin: string): Promise<void> {
  await supabase.from('players').update({ equipped_skin: skin }).eq('id', id);
}

export async function updateDailyReward(
  id: string,
  xpReward: number,
  streak: number
): Promise<{ newXp: number; newLevel: number }> {
  const { data } = await supabase
    .from('players')
    .select('xp')
    .eq('id', id)
    .single();

  const currentXp = (data as any)?.xp ?? 0;
  const newXp = currentXp + xpReward;
  const newLevel = levelFromXp(newXp);

  await supabase.from('players').update({
    xp: newXp,
    level: newLevel,
    daily_reward_last_claimed: new Date().toISOString(),
    daily_reward_streak: streak,
  }).eq('id', id);

  return { newXp, newLevel };
}

export async function getLeaderboard(limit = 100): Promise<PlayerRow[]> {
  const { data, error } = await supabase
    .from('players')
    .select('id,username,level,total_kills,total_deaths,total_wins,mmr,rank')
    .order('mmr', { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []) as PlayerRow[];
}

export async function getMatchHistory(playerId: string, limit = 20) {
  const { data, error } = await supabase
    .from('matches')
    .select('*')
    .contains('players', JSON.stringify([{ playerId }]))
    .order('ended_at', { ascending: false })
    .limit(limit);
  if (error) return [];
  return data ?? [];
}
