import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import * as PlayerModel from '../models/Player';
import { signToken, requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: 'Too many attempts, please try again later', code: 'RATE_LIMIT' },
});

// POST /api/auth/register
router.post('/register', authLimiter, async (req: Request, res: Response) => {
  const { username, email, password } = req.body as {
    username: string; email: string; password: string;
  };

  if (!username || !email || !password) {
    res.status(400).json({ message: 'All fields required', code: 'MISSING_FIELDS' });
    return;
  }
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    res.status(400).json({ message: 'Username must be 3–20 alphanumeric/underscore characters', code: 'INVALID_USERNAME' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters', code: 'WEAK_PASSWORD' });
    return;
  }

  try {
    const exists = await PlayerModel.findByUsernameOrEmail(username, email);
    if (exists) {
      res.status(409).json({ message: 'Username or email already taken', code: 'DUPLICATE' });
      return;
    }

    const player = await PlayerModel.createPlayer({ username, email, password });
    const token = signToken(player.id, player.username);
    res.status(201).json({ token, player: PlayerModel.rowToProfile(player) });
  } catch (err: any) {
    console.error('[Auth] Register error:', err.message);
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

// POST /api/auth/login
router.post('/login', authLimiter, async (req: Request, res: Response) => {
  const { username, password } = req.body as { username: string; password: string };

  if (!username || !password) {
    res.status(400).json({ message: 'Username and password required', code: 'MISSING_FIELDS' });
    return;
  }

  try {
    const player = await PlayerModel.findByLogin(username);
    if (!player || !(await PlayerModel.comparePassword(player, password))) {
      res.status(401).json({ message: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
      return;
    }

    const token = signToken(player.id, player.username);
    res.json({ token, player: PlayerModel.rowToProfile(player) });
  } catch (err: any) {
    console.error('[Auth] Login error:', err.message);
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const player = await PlayerModel.findById(req.playerId!);
    if (!player) {
      res.status(404).json({ message: 'Player not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ player: PlayerModel.rowToProfile(player) });
  } catch {
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

// POST /api/auth/daily-reward
router.post('/daily-reward', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const player = await PlayerModel.findById(req.playerId!);
    if (!player) {
      res.status(404).json({ message: 'Player not found', code: 'NOT_FOUND' });
      return;
    }

    const now = Date.now();
    const lastClaimed = player.daily_reward_last_claimed
      ? new Date(player.daily_reward_last_claimed).getTime()
      : 0;
    const hoursSince = (now - lastClaimed) / 3_600_000;

    if (hoursSince < 20) {
      res.status(400).json({ message: 'Daily reward already claimed', code: 'ALREADY_CLAIMED' });
      return;
    }

    const streak = hoursSince < 48 ? player.daily_reward_streak + 1 : 1;
    const xpReward = 100 + streak * 25;
    const { newXp, newLevel } = await PlayerModel.updateDailyReward(req.playerId!, xpReward, streak);

    res.json({ xpReward, streak, newXp, newLevel });
  } catch {
    res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
});

export default router;
