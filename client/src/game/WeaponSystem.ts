import * as THREE from 'three';
import type { WeaponId } from '@shared/types/index';
import weaponsJson from '../../../assets/weapons/weapons.json';

type WeaponConfig = typeof weaponsJson.weapons.pistol & { id: string; isMelee?: boolean; meleeRange?: number; pellets?: number };
const WEAPONS = weaponsJson.weapons as Record<WeaponId, WeaponConfig>;

interface AmmoState {
  clip: number;
  reserve: number;
  isReloading: boolean;
  reloadEnd: number;
}

export interface ShootResult {
  hit: boolean;
  hitPlayerId?: string;
  hitZone?: 'head' | 'body' | 'leg';
  hitPosition?: THREE.Vector3;
  hitNormal?: THREE.Vector3;
  isMelee?: boolean;
}

export class WeaponSystem {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private weapon: WeaponId = 'assault_rifle';
  private ammoMap = new Map<WeaponId, AmmoState>();
  private lastFireTime = 0;
  private comboStep = 0;
  private comboTimer = 0;

  // Weapon view model mesh
  private viewModel: THREE.Group;
  private viewModelPosition = new THREE.Vector3();
  private viewModelBasePos = new THREE.Vector3(0.2, -0.3, -0.5);
  private recoilAnim = 0;
  private swayAngle = 0;

  // Muzzle flash light
  private muzzleLight: THREE.PointLight;

  onShoot?: (result: ShootResult) => void;
  onReload?: (weapon: WeaponId) => void;
  onAmmoChange?: (clip: number, reserve: number) => void;
  onWeaponSwitch?: (weapon: WeaponId) => void;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;

    this.viewModel = new THREE.Group();
    camera.add(this.viewModel);

    this.muzzleLight = new THREE.PointLight(0xffcc44, 0, 2);
    camera.add(this.muzzleLight);

    this.initAmmo();
    this.buildViewModel();
  }

  private initAmmo(): void {
    for (const [id, cfg] of Object.entries(WEAPONS)) {
      this.ammoMap.set(id as WeaponId, {
        clip: cfg.clipSize === -1 ? Infinity : cfg.clipSize,
        reserve: cfg.reserveAmmo === -1 ? Infinity : cfg.reserveAmmo,
        isReloading: false,
        reloadEnd: 0,
      });
    }
  }

  private buildViewModel(): void {
    // Procedural weapon meshes — replace with GLTF models in production
    this.viewModel.clear();

    const cfg = WEAPONS[this.weapon];
    const isKnife = cfg.isMelee;

    if (isKnife) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.02, 0.35),
        new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.9, roughness: 0.1 })
      );
      blade.position.set(0, 0, -0.2);
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.04, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x553300, roughness: 0.8 })
      );
      handle.position.set(0, 0, 0.05);
      this.viewModel.add(blade, handle);
    } else {
      // Gun body
      const barrel = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.3 })
      );
      barrel.position.set(0, 0, -0.3);

      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.14, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 })
      );
      grip.position.set(0, -0.1, -0.05);

      this.viewModel.add(barrel, grip);

      // Sniper scope
      if (this.weapon === 'sniper') {
        const scope = new THREE.Mesh(
          new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8),
          new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.7 })
        );
        scope.rotation.x = Math.PI / 2;
        scope.position.set(0, 0.055, -0.28);
        this.viewModel.add(scope);
      }
    }

    this.viewModel.position.copy(this.viewModelBasePos);
  }

  switchWeapon(weapon: WeaponId): void {
    if (weapon === this.weapon) return;
    // Interrupt reload
    const ammo = this.ammoMap.get(this.weapon);
    if (ammo) ammo.isReloading = false;
    this.weapon = weapon;
    this.buildViewModel();
    this.onWeaponSwitch?.(weapon);
    this.notifyAmmo();
  }

  tryShoot(raycaster: THREE.Raycaster, targets: THREE.Object3D[]): boolean {
    const cfg = WEAPONS[this.weapon];
    if (!cfg) return false;

    const now = performance.now();
    if (now - this.lastFireTime < cfg.fireRate) return false;

    const ammo = this.ammoMap.get(this.weapon);
    if (!ammo) return false;
    if (ammo.isReloading && now < ammo.reloadEnd) return false;
    if (ammo.isReloading) ammo.isReloading = false;
    if (!cfg.isMelee && ammo.clip <= 0) {
      this.tryReload();
      return false;
    }

    this.lastFireTime = now;
    if (!cfg.isMelee) {
      ammo.clip--;
      this.notifyAmmo();
    }

    // Combo for knife
    if (cfg.isMelee) {
      this.comboStep = now - this.comboTimer > 1200 ? 0 : this.comboStep;
      this.comboTimer = now;
      this.comboStep = (this.comboStep + 1) % 3;
    }

    const pellets = cfg.pellets ?? 1;
    const results: ShootResult[] = [];

    for (let p = 0; p < pellets; p++) {
      results.push(this.castShot(raycaster, targets, cfg));
    }

    // Trigger best result
    const hit = results.find((r) => r.hit) ?? results[0];
    this.onShoot?.(hit);

    // Recoil anim
    this.recoilAnim = 1;

    // Muzzle flash
    if (!cfg.isMelee) {
      this.muzzleLight.intensity = 3;
      setTimeout(() => { this.muzzleLight.intensity = 0; }, 40);
    }

    return hit.hit;
  }

  private castShot(
    raycaster: THREE.Raycaster,
    targets: THREE.Object3D[],
    cfg: WeaponConfig
  ): ShootResult {
    // Apply spread
    const spreadAngle = cfg.spread;
    const origin = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    const dir = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.camera.quaternion)
      .normalize();

    if (spreadAngle > 0) {
      dir.x += (Math.random() - 0.5) * spreadAngle * 2;
      dir.y += (Math.random() - 0.5) * spreadAngle * 2;
      dir.normalize();
    }

    raycaster.set(origin, dir);
    raycaster.far = cfg.isMelee ? (cfg.meleeRange ?? 2.5) : cfg.range;

    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return { hit: false };

    const first = hits[0];
    const hitObj = first.object;

    // Determine if this hit a player by traversing to named parent
    let current: THREE.Object3D | null = hitObj;
    while (current) {
      if (current.userData?.playerId) {
        const hitZone = this.classifyHitZone(first.point, current);
        return {
          hit: true,
          hitPlayerId: current.userData.playerId as string,
          hitZone,
          hitPosition: first.point.clone(),
          hitNormal: first.face?.normal.clone(),
          isMelee: cfg.isMelee,
        };
      }
      current = current.parent;
    }

    // World geometry hit
    return {
      hit: false,
      hitPosition: first.point.clone(),
      hitNormal: first.face?.normal.clone(),
    };
  }

  private classifyHitZone(
    point: THREE.Vector3,
    playerObj: THREE.Object3D
  ): 'head' | 'body' | 'leg' {
    const local = playerObj.worldToLocal(point.clone());
    if (local.y > 0.6) return 'head';
    if (local.y > 0) return 'body';
    return 'leg';
  }

  tryReload(): void {
    const cfg = WEAPONS[this.weapon];
    if (!cfg || cfg.isMelee) return;
    const ammo = this.ammoMap.get(this.weapon);
    if (!ammo || ammo.isReloading || ammo.clip >= cfg.clipSize || ammo.reserve <= 0) return;

    ammo.isReloading = true;
    ammo.reloadEnd = performance.now() + cfg.reloadTime;
    this.onReload?.(this.weapon);

    setTimeout(() => {
      if (!ammo.isReloading) return; // interrupted
      const needed = cfg.clipSize - ammo.clip;
      const take = Math.min(needed, ammo.reserve);
      ammo.clip += take;
      ammo.reserve -= take;
      ammo.isReloading = false;
      this.notifyAmmo();
    }, cfg.reloadTime);
  }

  update(dt: number, velocity: THREE.Vector3): void {
    // View model sway
    const speed = Math.sqrt(velocity.x ** 2 + velocity.z ** 2);
    this.swayAngle += dt * speed * 2;
    const sway = Math.sin(this.swayAngle) * 0.003 * Math.min(speed / 5, 1);

    // Recoil recovery
    this.recoilAnim *= Math.pow(0.001, dt);

    this.viewModel.position.set(
      this.viewModelBasePos.x + sway,
      this.viewModelBasePos.y - this.recoilAnim * 0.05,
      this.viewModelBasePos.z + this.recoilAnim * 0.15
    );
    this.viewModel.rotation.x = this.recoilAnim * 0.15;
  }

  private notifyAmmo(): void {
    const ammo = this.ammoMap.get(this.weapon);
    if (ammo) this.onAmmoChange?.(ammo.clip, ammo.reserve);
  }

  getAmmo(): { clip: number; reserve: number; isReloading: boolean } {
    const ammo = this.ammoMap.get(this.weapon);
    return {
      clip: ammo?.clip ?? 0,
      reserve: ammo?.reserve ?? 0,
      isReloading: ammo?.isReloading ?? false,
    };
  }

  getCurrentWeapon(): WeaponId { return this.weapon; }

  dispose(): void {
    this.camera.remove(this.viewModel);
    this.camera.remove(this.muzzleLight);
  }
}
