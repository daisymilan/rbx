import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthRequest extends Request {
  playerId?: string;
  username?: string;
}

interface JwtPayload {
  id: string;
  username: string;
  iat: number;
  exp: number;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ message: 'No token provided', code: 'NO_TOKEN' });
    return;
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET ?? 'secret') as JwtPayload;
    req.playerId = payload.id;
    req.username = payload.username;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token', code: 'INVALID_TOKEN' });
  }
}

export function signToken(id: string, username: string): string {
  return jwt.sign(
    { id, username },
    process.env.JWT_SECRET ?? 'secret',
    { expiresIn: '7d' } as jwt.SignOptions
  );
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, process.env.JWT_SECRET ?? 'secret') as JwtPayload;
  } catch {
    return null;
  }
}
