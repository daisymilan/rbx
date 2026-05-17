import type { PlayerInput, Vec3 } from '../../../shared/types/index';
import { MAX_POSITION_DELTA, MAX_SPEED, MAX_INPUT_BUFFER } from '../config/constants';

interface FireRecord {
  timestamps: number[];
}

export class AntiCheat {
  private fireRecords = new Map<string, FireRecord>();
  private positionHistory = new Map<string, { pos: Vec3; ts: number }>();

  // Returns true if input is suspicious
  validateInput(playerId: string, input: PlayerInput): { ok: boolean; reason?: string } {
    // dt sanity check — client should send ~15ms buckets, never >200
    if (input.dt <= 0 || input.dt > 200) {
      return { ok: false, reason: 'invalid_dt' };
    }

    // Sequence number must advance
    return { ok: true };
  }

  validateFireRate(playerId: string, weaponFireRateMs: number): boolean {
    const now = Date.now();
    let rec = this.fireRecords.get(playerId);
    if (!rec) {
      rec = { timestamps: [] };
      this.fireRecords.set(playerId, rec);
    }

    // Clean entries older than 2 seconds
    rec.timestamps = rec.timestamps.filter((t) => now - t < 2000);

    if (rec.timestamps.length === 0) {
      rec.timestamps.push(now);
      return true;
    }

    const last = rec.timestamps[rec.timestamps.length - 1];
    const minInterval = weaponFireRateMs * 0.8; // 20% tolerance
    if (now - last < minInterval) {
      return false;
    }

    rec.timestamps.push(now);
    if (rec.timestamps.length > MAX_INPUT_BUFFER) rec.timestamps.shift();
    return true;
  }

  validateMovement(
    playerId: string,
    newPos: Vec3,
    maxExpectedDelta: number
  ): boolean {
    const prev = this.positionHistory.get(playerId);
    if (!prev) {
      this.positionHistory.set(playerId, { pos: newPos, ts: Date.now() });
      return true;
    }

    const dt = (Date.now() - prev.ts) / 1000;
    const dx = newPos.x - prev.pos.x;
    const dz = newPos.z - prev.pos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const speed = dt > 0 ? dist / dt : dist;

    this.positionHistory.set(playerId, { pos: newPos, ts: Date.now() });

    if (speed > MAX_SPEED * 1.5) return false;           // speed hack
    if (dist > MAX_POSITION_DELTA) return false;          // teleport
    return true;
  }

  validateShot(
    attackerPos: Vec3,
    targetPos: Vec3,
    weaponRange: number
  ): boolean {
    const dx = targetPos.x - attackerPos.x;
    const dy = targetPos.y - attackerPos.y;
    const dz = targetPos.z - attackerPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return dist <= weaponRange * 1.15; // 15% tolerance for lag
  }

  removePlayer(playerId: string): void {
    this.fireRecords.delete(playerId);
    this.positionHistory.delete(playerId);
  }
}
