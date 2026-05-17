# BLADERUNNER — Multiplayer Browser FPS

A complete, production-grade browser-based multiplayer FPS game built with React, Three.js, Socket.IO, and Node.js.

## Tech Stack

| Layer        | Technology                          |
|--------------|-------------------------------------|
| Frontend     | React 18 + TypeScript + Vite        |
| 3D Engine    | Three.js                            |
| Physics      | Cannon-ES (client) / Server-side    |
| Backend      | Node.js + Express                   |
| Networking   | Socket.IO (WebSocket)               |
| Database     | MongoDB + Mongoose                  |
| Auth         | JWT (bcrypt passwords)              |
| State        | Zustand                             |
| Styling      | TailwindCSS                         |

---

## Quick Start

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)

### 1. Install dependencies

```bash
# From root
cd server && npm install
cd ../client && npm install
```

### 2. Configure environment

```bash
cp .env.example server/.env
```

Edit `server/.env`:
```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017/fps_game
JWT_SECRET=your_very_long_random_secret_here
CLIENT_ORIGIN=http://localhost:5173
```

### 3. Start MongoDB

```bash
# macOS/Linux (local)
mongod --dbpath ./data

# Or use MongoDB Atlas free tier — just paste the connection string
```

### 4. Run in development

```bash
# Terminal 1 — Backend
cd server && npm run dev

# Terminal 2 — Frontend
cd client && npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Game Controls

| Key          | Action                |
|--------------|-----------------------|
| W/A/S/D      | Move                  |
| Mouse        | Look                  |
| Left Click   | Shoot / Slash         |
| Right Click  | Alt fire / Stab       |
| Space        | Jump                  |
| Shift        | Sprint                |
| Ctrl         | Crouch                |
| Shift+Ctrl   | Slide                 |
| 1–5          | Switch weapon         |
| R            | Reload                |
| Tab          | Scoreboard            |
| Enter        | Chat                  |
| Escape       | Release mouse         |

---

## Project Structure

```
rbx/
├── client/                    # Vite + React + Three.js frontend
│   └── src/
│       ├── game/              # 3D engine systems
│       │   ├── GameEngine.ts          # Main game loop & orchestration
│       │   ├── PlayerController.ts    # FPS movement (jump, slide, sprint, bob)
│       │   ├── WeaponSystem.ts        # Shooting, recoil, reload, view model
│       │   ├── NetworkManager.ts      # Socket.IO + client prediction
│       │   ├── InputManager.ts        # Keyboard/mouse/pointer lock
│       │   ├── AudioManager.ts        # Web Audio procedural sounds
│       │   ├── ParticleSystem.ts      # Blood, muzzle flash, impacts
│       │   ├── maps/MapBuilder.ts     # Arena, Warehouse, Training maps
│       │   └── entities/RemotePlayer.ts
│       ├── components/
│       │   ├── game/          # HUD, Crosshair, KillFeed, Minimap, Scoreboard
│       │   ├── menu/          # MainMenu, Lobby, Settings
│       │   ├── auth/          # Login, Register
│       │   └── ui/            # LoadingScreen, ResultsScreen
│       └── store/             # Zustand (authStore, gameStore, settingsStore)
│
├── server/                    # Express + Socket.IO backend
│   └── src/
│       ├── game/
│       │   ├── GameServer.ts      # Lobby, matchmaking, rooms orchestration
│       │   ├── GameRoom.ts        # Match state, tick loop, kill handling
│       │   ├── ServerPlayer.ts    # Server-side player physics & ammo
│       │   ├── AntiCheat.ts       # Fire rate, speed, range validation
│       │   └── WeaponConfig.ts    # Damage formulas
│       ├── models/            # Mongoose Player, Match schemas
│       ├── routes/            # REST: auth, player, leaderboard
│       ├── middleware/        # JWT auth, rate limiting
│       └── socket/            # Socket.IO event registration
│
├── shared/
│   └── types/index.ts         # Shared TypeScript types (both client & server)
│
└── assets/
    └── weapons/weapons.json   # All weapon configs (damage, fire rate, recoil…)
```

---

## Game Modes

| Mode       | Description                                   |
|------------|-----------------------------------------------|
| FFA        | Free For All — first to score limit wins      |
| TDM        | Team Deathmatch — Red vs Blue team score      |
| Knife Only | No guns — melee only                         |

---

## Maps

| Map        | Description                                       |
|------------|---------------------------------------------------|
| `arena`    | Compact symmetrical arena with pillars & platforms|
| `warehouse`| Industrial shelving, catwalks, vertical play      |
| `training` | Open practice range with static targets           |

---

## Adding a New Weapon

1. Add entry to `assets/weapons/weapons.json`
2. Add the `WeaponId` to the union type in `shared/types/index.ts`
3. Add view model mesh in `client/src/game/WeaponSystem.ts` → `buildViewModel()`
4. Add sound config in `AudioManager.ts` → `playWeaponShot()`
5. Add icon/name to HUD in `components/game/HUD.tsx`

## Adding a New Map

1. Create a builder function in `client/src/game/maps/MapBuilder.ts` (returns `{ colliders, scene }`)
2. Export it from the `buildMap()` switch statement
3. Add spawn points in `server/src/game/GameRoom.ts` → `SPAWN_POINTS`
4. Add the `MapId` literal to `shared/types/index.ts`

---

## Deployment

### Docker (recommended)

```dockerfile
# Build server
FROM node:20-alpine AS server
WORKDIR /app
COPY server ./server
COPY shared ./shared
COPY assets ./assets
RUN cd server && npm ci && npm run build

# Serve static client
FROM node:20-alpine AS client
WORKDIR /app
COPY client ./client
COPY shared ./shared
COPY assets ./assets
RUN cd client && npm ci && npm run build

# Production image
FROM node:20-alpine
WORKDIR /app
COPY --from=server /app/server/dist ./dist
COPY --from=server /app/server/node_modules ./node_modules
COPY --from=client /app/client/dist ./public
# Serve static files from Express static middleware
ENV NODE_ENV=production
CMD ["node", "dist/index.js"]
```

### Environment variables (production)

```env
PORT=3000
NODE_ENV=production
MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/fps_game
JWT_SECRET=<256-bit random string>
CLIENT_ORIGIN=https://yourdomain.com
```

---

## Scaling to 100+ Concurrent Players per Region

1. **Horizontal scaling**: Run multiple Node.js instances behind a load balancer (e.g., nginx / AWS ALB)
2. **Socket.IO adapter**: Use `@socket.io/redis-adapter` so all instances share room state
3. **MongoDB Atlas**: Use M10+ cluster with read replicas for stats queries
4. **Region routing**: Deploy to AWS/GCP/Azure per-region — route players to nearest server by latency
5. **Match server isolation**: Move `GameRoom` to separate worker processes with `child_process` or dedicated match servers
6. **CDN static assets**: Serve `client/dist` from CloudFront / Cloudflare
7. **Rate limiting**: Tune `express-rate-limit` and add DDoS protection (Cloudflare WAF)
8. **Monitoring**: Add Prometheus metrics + Grafana dashboards for player count, tick rate, memory

---

## Performance Optimization

- Object pooling in `ParticleSystem` (max 200 pooled meshes)
- LOD levels for remote player meshes at distance
- Frustum culling (built into Three.js renderer)
- Snapshot compression: only send changed fields (delta encoding)
- Client-side interpolation buffer (100ms) smooths remote players
- Texture atlases for map geometry
- Web Workers for physics calculations (future enhancement)
- Lazy-load map geometries per match

---

## API Routes

```
POST /api/auth/register         Create account
POST /api/auth/login            Login (returns JWT)
GET  /api/auth/me               Get own profile
POST /api/auth/daily-reward     Claim daily XP reward

GET  /api/player/:id            Get player profile
GET  /api/player/:id/history    Match history
PATCH /api/player/loadout       Update weapon loadout
PATCH /api/player/skin          Equip cosmetic skin
GET  /api/player/leaderboard/top  Top 100 by MMR
```

## Socket Events

```
auth:ok / auth:fail             Auth handshake result
lobby:join / leave / ready      Lobby management
match:snapshot                  20hz game state broadcast
player:input                    Client → Server movement input
combat:hit (C→S)                Client reports hit with target+zone
combat:hit (S→C)                Server confirms hit marker
combat:kill                     Kill event broadcast
player:spawn / respawn          Spawn position
chat:message                    Player chat
ping / pong                     Latency measurement
```
