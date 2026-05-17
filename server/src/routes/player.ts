import { Router, Response } from 'express';
import * as PlayerModel from '../models/Player';
import { getMatchHistory } from '../models/Player';
import { requireAuth, AuthRequest } from '../middleware/auth';
import type { WeaponId } from '../../../shared/types/index';

const router = Router();

// GET /api/player/leaderboard/top  (must be before /:id)
router.get('/leaderboard/top', async (_req, res: Response) => {
  try {
    const rows = await PlayerModel.getLeaderboard(100);
    const leaderboard = rows.map((p, i) => ({
      rank: i + 1,
      username: p.username,
      level: p.level,
      kills: p.total_kills,
      kd: p.total_deaths > 0
        ? +(p.total_kills / p.total_deaths).toFixed(2)
        : p.total_kills,
      wins: p.total_wins,
      mmr: p.mmr,
    }));
    res.json({ leaderboard });
  } catch {
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

// GET /api/player/:id
router.get('/:id', async (req, res: Response) => {
  try {
    const player = await PlayerModel.findById(req.params.id);
    if (!player) {
      res.status(404).json({ message: 'Player not found', code: 'NOT_FOUND' });
      return;
    }
    // Strip sensitive fields before returning
    const profile = PlayerModel.rowToProfile(player);
    res.json({ player: profile });
  } catch {
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

// GET /api/player/:id/history
router.get('/:id/history', async (req, res: Response) => {
  try {
    const matches = await getMatchHistory(req.params.id);
    res.json({ matches });
  } catch {
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

// PATCH /api/player/loadout
router.patch('/loadout', requireAuth, async (req: AuthRequest, res: Response) => {
  const { loadout } = req.body as { loadout: WeaponId[] };
  const valid: WeaponId[] = ['knife', 'pistol', 'assault_rifle', 'shotgun', 'sniper'];

  if (!Array.isArray(loadout) || loadout.length < 1 || loadout.length > 4) {
    res.status(400).json({ message: 'Invalid loadout', code: 'INVALID_LOADOUT' });
    return;
  }
  if (!loadout.every((w) => valid.includes(w))) {
    res.status(400).json({ message: 'Invalid weapon in loadout', code: 'INVALID_WEAPON' });
    return;
  }

  try {
    const player = await PlayerModel.findById(req.playerId!);
    if (!player) {
      res.status(404).json({ message: 'Player not found', code: 'NOT_FOUND' });
      return;
    }
    const owned = player.unlocked_weapons as WeaponId[];
    if (!loadout.every((w) => owned.includes(w))) {
      res.status(403).json({ message: 'Weapon not unlocked', code: 'NOT_UNLOCKED' });
      return;
    }
    await PlayerModel.updateLoadout(req.playerId!, loadout);
    res.json({ loadout });
  } catch {
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

// PATCH /api/player/skin
router.patch('/skin', requireAuth, async (req: AuthRequest, res: Response) => {
  const { skin } = req.body as { skin: string };
  try {
    const player = await PlayerModel.findById(req.playerId!);
    if (!player) {
      res.status(404).json({ message: 'Player not found', code: 'NOT_FOUND' });
      return;
    }
    if (!player.cosmetics.includes(skin)) {
      res.status(403).json({ message: 'Cosmetic not owned', code: 'NOT_OWNED' });
      return;
    }
    await PlayerModel.updateSkin(req.playerId!, skin);
    res.json({ equippedSkin: skin });
  } catch {
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

export default router;
