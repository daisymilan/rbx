import { v4 as uuid } from 'uuid';
import type {
  Vec3,
  PlayerSnapshot,
  PlayerStats,
  PlayerState,
  WeaponId,
  Team,
  PlayerInput,
} from '../../../shared/types/index';
import {
  MAX_HEALTH,
  MAX_ARMOR,
  SPAWN_INVULNERABILITY,
  RESPAWN_DELAY,
} from '../config/constants';
import { WEAPONS } from './WeaponConfig';
import weaponsJson from '../../../assets/weapons/weapons.json';

interface AmmoState {
  clip: number;
  reserve: number;
  reloading: boolean;
  reloadEndTime: number;
}

export class ServerPlayer {
  readonly id: string;
  readonly socketId: string;
  username: string;
  dbId: string;

  // World state
  position: Vec3 = { x: 0, y: 1, z: 0 };
  velocity: Vec3 = { x: 0, y: 0, z: 0 };
  yaw = 0;
  pitch = 0;

  // Vitals
  health = MAX_HEALTH;
  armor = MAX_ARMOR;
  state: PlayerState = 'lobby';
  team: Team = 'none';

  // Combat
  weapon: WeaponId = 'pistol';
  ammoMap: Map<WeaponId, AmmoState> = new Map();
  lastFireTime = 0;
  comboStep = 0;
  comboResetTime = 0;
  invulnerableUntil = 0;

  // Match stats
  stats: PlayerStats = {
    kills: 0, deaths: 0, assists: 0,
    headshotKills: 0, damage: 0, score: 0,
  };
  killStreak = 0;
  assistTargets: Map<string, number> = new Map(); // victimId -> damage dealt
  lastInputSeq = 0;

  isGrounded = false;
  isCrouching = false;
  isSprinting = false;

  respawnAt = 0;
  loadout: WeaponId[] = ['knife', 'pistol', 'assault_rifle'];

  constructor(socketId: string, username: string, dbId: string) {
    this.id = uuid();
    this.socketId = socketId;
    this.username = username;
    this.dbId = dbId;
    this.initAmmo();
  }

  initAmmo(): void {
    for (const [id, cfg] of Object.entries(WEAPONS)) {
      this.ammoMap.set(id as WeaponId, {
        clip: cfg.clipSize,
        reserve: cfg.reserveAmmo,
        reloading: false,
        reloadEndTime: 0,
      });
    }
  }

  spawn(position: Vec3): void {
    this.position = { ...position };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.health = MAX_HEALTH;
    this.armor = MAX_ARMOR;
    this.state = 'alive';
    this.killStreak = 0;
    this.invulnerableUntil = Date.now() + SPAWN_INVULNERABILITY;
    this.initAmmo();
    this.weapon = this.loadout[0] ?? 'knife';
    this.isGrounded = false;
    this.isCrouching = false;
    this.isSprinting = false;
  }

  applyDamage(
    amount: number,
    attackerId: string,
    serverPlayers: Map<string, ServerPlayer>
  ): { died: boolean; actualDamage: number } {
    if (this.state !== 'alive') return { died: false, actualDamage: 0 };
    if (Date.now() < this.invulnerableUntil) return { died: false, actualDamage: 0 };

    // Armor absorbs 40% of damage up to armor remaining
    let dmg = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.4);
      this.armor -= absorbed;
      dmg -= absorbed;
    }

    const actual = Math.round(Math.min(dmg, this.health));
    this.health -= actual;
    this.stats.damage += actual;

    // Track assists for attacker
    const attacker = serverPlayers.get(attackerId);
    if (attacker) {
      const prev = attacker.assistTargets.get(this.id) ?? 0;
      attacker.assistTargets.set(this.id, prev + actual);
    }

    const died = this.health <= 0;
    if (died) this.die();
    return { died, actualDamage: actual };
  }

  die(): void {
    this.state = 'dead';
    this.health = 0;
    this.stats.deaths++;
    this.killStreak = 0;
    this.respawnAt = Date.now() + RESPAWN_DELAY;
  }

  canFire(): boolean {
    const cfg = WEAPONS[this.weapon];
    if (!cfg) return false;
    if (Date.now() < this.lastFireTime + cfg.fireRate) return false;
    if (cfg.isMelee) return true;
    const ammo = this.ammoMap.get(this.weapon);
    if (!ammo) return false;
    if (ammo.reloading && Date.now() < ammo.reloadEndTime) return false;
    if (ammo.reloading) ammo.reloading = false; // reload finished
    return ammo.clip > 0;
  }

  consumeAmmo(): void {
    const ammo = this.ammoMap.get(this.weapon);
    if (!ammo || ammo.clip <= 0) return;
    ammo.clip--;
    this.lastFireTime = Date.now();
  }

  startReload(): boolean {
    const cfg = WEAPONS[this.weapon];
    if (!cfg || cfg.isMelee) return false;
    const ammo = this.ammoMap.get(this.weapon);
    if (!ammo || ammo.reloading || ammo.clip === cfg.clipSize || ammo.reserve <= 0) return false;
    ammo.reloading = true;
    ammo.reloadEndTime = Date.now() + cfg.reloadTime;
    return true;
  }

  finishReloadIfReady(): void {
    const cfg = WEAPONS[this.weapon];
    if (!cfg || cfg.isMelee) return;
    const ammo = this.ammoMap.get(this.weapon);
    if (!ammo || !ammo.reloading) return;
    if (Date.now() >= ammo.reloadEndTime) {
      const needed = cfg.clipSize - ammo.clip;
      const take = Math.min(needed, ammo.reserve);
      ammo.clip += take;
      ammo.reserve -= take;
      ammo.reloading = false;
    }
  }

  applyInput(input: PlayerInput, spawnPoints: Vec3[]): void {
    if (this.state !== 'alive') return;
    this.lastInputSeq = input.seq;
    this.yaw = input.yaw;
    this.pitch = input.pitch;
    this.isCrouching = input.crouch;
    this.isSprinting = input.sprint && !input.crouch;

    // Server movement simulation (simplified physics tick)
    const baseSpeed = (weaponsJson as any).baseSpeed as number;
    const speed = input.crouch
      ? baseSpeed * (weaponsJson as any).crouchSpeedMultiplier
      : input.sprint
      ? baseSpeed * (weaponsJson as any).sprintSpeedMultiplier
      : baseSpeed;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let mx = 0, mz = 0;
    if (input.forward)  { mx -= sin; mz -= cos; }
    if (input.backward) { mx += sin; mz += cos; }
    if (input.left)     { mx -= cos; mz += sin; }
    if (input.right)    { mx += cos; mz -= sin; }

    const len = Math.sqrt(mx * mx + mz * mz);
    if (len > 0) { mx = mx / len * speed; mz = mz / len * speed; }

    const dt = input.dt / 1000;
    this.velocity.x = mx;
    this.velocity.z = mz;

    // Gravity
    if (!this.isGrounded) this.velocity.y += (weaponsJson as any).gravity * dt;

    if (input.jump && this.isGrounded) {
      this.velocity.y = (weaponsJson as any).jumpForce;
      this.isGrounded = false;
    }

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Floor check
    const floorY = 0;
    if (this.position.y <= floorY) {
      this.position.y = floorY;
      this.velocity.y = 0;
      this.isGrounded = true;
    }

    // Reload tick
    this.finishReloadIfReady();
    if (input.reload) this.startReload();
    if (input.switchWeapon && this.loadout.includes(input.switchWeapon)) {
      this.weapon = input.switchWeapon;
    }
  }

  toSnapshot(): PlayerSnapshot {
    const ammo = this.ammoMap.get(this.weapon);
    const cfg = WEAPONS[this.weapon];
    return {
      id: this.id,
      position: { ...this.position },
      velocity: { ...this.velocity },
      yaw: this.yaw,
      pitch: this.pitch,
      health: this.health,
      armor: this.armor,
      state: this.state,
      weapon: this.weapon,
      ammo: ammo?.clip ?? 0,
      reserveAmmo: ammo?.reserve ?? 0,
      isCrouching: this.isCrouching,
      isSprinting: this.isSprinting,
      isGrounded: this.isGrounded,
      killStreak: this.killStreak,
      lastInputSeq: this.lastInputSeq,
    };
  }
}
