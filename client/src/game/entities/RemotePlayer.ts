import * as THREE from 'three';
import type { PlayerSnapshot, WeaponId } from '@shared/types/index';

const PLAYER_HEIGHT  = 1.8;
const PLAYER_RADIUS  = 0.35;
const HEAD_RADIUS    = 0.22;

// Material cache — one set per team/skin
const mat_body  = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.8 });
const mat_head  = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.9 });
const mat_enemy = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.8 });

export class RemotePlayerEntity {
  readonly id: string;
  readonly root: THREE.Group;
  private bodyMesh: THREE.Mesh;
  private headMesh: THREE.Mesh;
  private nameTag: THREE.Sprite | null = null;
  private lastState: PlayerSnapshot | null = null;
  private deathTimer = 0;

  constructor(id: string, username: string, isEnemy = true) {
    this.id = id;

    this.root = new THREE.Group();
    this.root.userData.playerId = id;

    // Body
    const bodyGeo = new THREE.CapsuleGeometry(PLAYER_RADIUS, PLAYER_HEIGHT - HEAD_RADIUS * 2, 4, 8);
    this.bodyMesh = new THREE.Mesh(bodyGeo, isEnemy ? mat_enemy : mat_body);
    this.bodyMesh.position.y = PLAYER_HEIGHT / 2;
    this.bodyMesh.castShadow = true;
    this.bodyMesh.userData.playerId = id;

    // Head — distinct hitbox zone
    const headGeo = new THREE.SphereGeometry(HEAD_RADIUS, 8, 8);
    this.headMesh = new THREE.Mesh(headGeo, mat_head);
    this.headMesh.position.y = PLAYER_HEIGHT - HEAD_RADIUS;
    this.headMesh.userData.playerId = id;
    this.headMesh.userData.hitZone = 'head';

    this.root.add(this.bodyMesh, this.headMesh);
  }

  update(snapshot: PlayerSnapshot, dt: number): void {
    this.lastState = snapshot;

    // Smooth position
    this.root.position.x += (snapshot.position.x - this.root.position.x) * Math.min(1, dt * 25);
    this.root.position.y += (snapshot.position.y - this.root.position.y) * Math.min(1, dt * 25);
    this.root.position.z += (snapshot.position.z - this.root.position.z) * Math.min(1, dt * 25);

    // Rotation
    this.root.rotation.y = snapshot.yaw;

    // Crouch squish
    const crouchScale = snapshot.isCrouching ? 0.65 : 1;
    this.root.scale.y += (crouchScale - this.root.scale.y) * Math.min(1, dt * 12);

    // Death fade
    if (snapshot.state === 'dead') {
      this.deathTimer += dt;
      const alpha = Math.max(0, 1 - this.deathTimer * 3);
      (this.bodyMesh.material as THREE.MeshStandardMaterial).opacity = alpha;
      (this.bodyMesh.material as THREE.MeshStandardMaterial).transparent = true;
      (this.headMesh.material as THREE.MeshStandardMaterial).opacity = alpha;
      (this.headMesh.material as THREE.MeshStandardMaterial).transparent = true;
      this.root.rotation.z = this.deathTimer * 2;
    } else {
      this.deathTimer = 0;
      (this.bodyMesh.material as THREE.MeshStandardMaterial).opacity = 1;
      (this.bodyMesh.material as THREE.MeshStandardMaterial).transparent = false;
      this.root.rotation.z = 0;
    }
  }

  setPosition(pos: { x: number; y: number; z: number }): void {
    this.root.position.set(pos.x, pos.y, pos.z);
  }

  getHitboxes(): THREE.Object3D[] {
    return [this.bodyMesh, this.headMesh];
  }

  isAlive(): boolean {
    return this.lastState?.state === 'alive';
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    this.bodyMesh.geometry.dispose();
    this.headMesh.geometry.dispose();
  }
}
