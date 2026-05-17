import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

import { testConnection } from './config/supabase';
import authRoutes from './routes/auth';
import playerRoutes from './routes/player';
import { initSocketManager } from './socket/SocketManager';

const app = express();
const httpServer = createServer(app);

// Accept multiple origins — comma-separated list in CLIENT_ORIGIN
const allowedOrigins = (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

const corsOrigin = (origin: string | undefined, cb: (e: Error | null, allow?: boolean) => void) => {
  if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
    cb(null, true);
  } else {
    cb(new Error(`CORS blocked: ${origin}`));
  }
};

// ─── Socket.IO ────────────────────────────────────────────────
const io = new SocketServer(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: 20000,
  pingInterval: 10000,
});

// ─── Express Middleware ───────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
});
app.use('/api', globalLimiter);

// ─── Routes ───────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/player', playerRoutes);

app.get('/health', (_req, res) => res.json({ status: 'ok', ts: Date.now() }));

// ─── Error handler ────────────────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Express]', err);
  res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
});

// ─── Boot ─────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT ?? '3000');

async function boot(): Promise<void> {
  await testConnection();
  initSocketManager(io);

  httpServer.listen(PORT, () => {
    console.log(`[Server] Running on port ${PORT} (${process.env.NODE_ENV ?? 'development'})`);
  });
}

boot().catch((err) => {
  console.error('[Server] Fatal boot error:', err);
  process.exit(1);
});

export { io };
