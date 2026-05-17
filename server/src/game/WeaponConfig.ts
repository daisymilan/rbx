import type { WeaponConfig, WeaponId } from '../../../shared/types/index';
import weaponsJson from '../../../assets/weapons/weapons.json';

export const WEAPONS: Record<WeaponId, WeaponConfig> = weaponsJson.weapons as unknown as Record<WeaponId, WeaponConfig>;

export function getWeapon(id: WeaponId): WeaponConfig {
  const w = WEAPONS[id];
  if (!w) throw new Error(`Unknown weapon: ${id}`);
  return w;
}

export function calcDamage(
  weapon: WeaponConfig,
  distance: number,
  hitZone: 'head' | 'body' | 'leg'
): number {
  let dmg = weapon.damage;

  // Distance falloff past half-range
  const halfRange = weapon.range / 2;
  if (distance > halfRange) {
    const excess = distance - halfRange;
    const falloffFactor = Math.max(0.1, 1 - excess * weapon.falloff / weapon.range);
    dmg *= falloffFactor;
  }

  // Hit-zone multiplier
  if (hitZone === 'head') dmg *= weapon.headMultiplier;
  else if (hitZone === 'leg') dmg *= weapon.legMultiplier;

  return Math.round(Math.max(1, dmg));
}
