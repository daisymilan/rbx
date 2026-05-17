import { supabase } from '../config/supabase';
import type { GameMode, MapId } from '../../../shared/types/index';

interface MatchPlayerRecord {
  playerId: string;
  username: string;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  damage: number;
  score: number;
  team: string;
  xpEarned: number;
}

export async function saveMatch(params: {
  mode: GameMode;
  map: MapId;
  players: MatchPlayerRecord[];
  winner: string | null;
  duration: number;
  redScore: number;
  blueScore: number;
  startedAt: Date;
}): Promise<void> {
  const { error } = await supabase.from('matches').insert({
    mode:        params.mode,
    map:         params.map,
    players:     params.players,
    winner:      params.winner,
    duration:    params.duration,
    red_score:   params.redScore,
    blue_score:  params.blueScore,
    started_at:  params.startedAt.toISOString(),
    ended_at:    new Date().toISOString(),
  });

  if (error) {
    console.error('[Match] Failed to save match:', error.message);
  }
}
