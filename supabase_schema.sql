-- ============================================================
-- BLADERUNNER FPS — Supabase Schema
-- Run this in your Supabase project → SQL Editor → New Query
-- ============================================================

-- Players table
CREATE TABLE IF NOT EXISTS players (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username        VARCHAR(20)  UNIQUE NOT NULL,
  email           VARCHAR(255) UNIQUE NOT NULL,
  password_hash   TEXT         NOT NULL,
  level           INTEGER      NOT NULL DEFAULT 1,
  xp              INTEGER      NOT NULL DEFAULT 0,
  total_kills     INTEGER      NOT NULL DEFAULT 0,
  total_deaths    INTEGER      NOT NULL DEFAULT 0,
  total_assists   INTEGER      NOT NULL DEFAULT 0,
  total_wins      INTEGER      NOT NULL DEFAULT 0,
  total_matches   INTEGER      NOT NULL DEFAULT 0,
  rank            VARCHAR(50)  NOT NULL DEFAULT 'Unranked',
  mmr             INTEGER      NOT NULL DEFAULT 1000,
  cosmetics               TEXT[]  NOT NULL DEFAULT ARRAY['default_skin'],
  equipped_skin           TEXT    NOT NULL DEFAULT 'default_skin',
  equipped_knife_skin     TEXT    NOT NULL DEFAULT 'default_knife',
  unlocked_weapons        TEXT[]  NOT NULL DEFAULT ARRAY['knife','pistol','assault_rifle'],
  loadout                 TEXT[]  NOT NULL DEFAULT ARRAY['knife','pistol','assault_rifle'],
  daily_reward_last_claimed TIMESTAMPTZ,
  daily_reward_streak     INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER players_updated_at
  BEFORE UPDATE ON players
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Matches table
CREATE TABLE IF NOT EXISTS matches (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  mode        VARCHAR(20) NOT NULL,
  map         VARCHAR(50) NOT NULL,
  players     JSONB       NOT NULL DEFAULT '[]',
  winner      TEXT,
  duration    INTEGER,
  red_score   INTEGER     NOT NULL DEFAULT 0,
  blue_score  INTEGER     NOT NULL DEFAULT 0,
  started_at  TIMESTAMPTZ,
  ended_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Useful indexes
CREATE INDEX IF NOT EXISTS idx_players_username ON players(username);
CREATE INDEX IF NOT EXISTS idx_players_mmr      ON players(mmr DESC);
CREATE INDEX IF NOT EXISTS idx_matches_ended    ON matches(ended_at DESC);

-- Row-level security: disable for server-side service role access
ALTER TABLE players DISABLE ROW LEVEL SECURITY;
ALTER TABLE matches DISABLE ROW LEVEL SECURITY;
