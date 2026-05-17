import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  type: 'blood' | 'muzzle' | 'impact' | 'spark';
}

export class ParticleSystem {
  private scene: THREE.Scene;
  private particles: Particle[] = [];
  private pool: THREE.Mesh[] = [];
  private geometry: THREE.SphereGeometry;
  private materials: Record<string, THREE.MeshBasicMaterial>;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.geometry = new THREE.SphereGeometry(0.04, 4, 4);
    this.materials = {
      blood:  new THREE.MeshBasicMaterial({ color: 0xbb0000 }),
      muzzle: new THREE.MeshBasicMaterial({ color: 0xffcc44 }),
      impact: new THREE.MeshBasicMaterial({ color: 0xaaaaaa }),
      spark:  new THREE.MeshBasicMaterial({ color: 0xffff00 }),
    };
  }

  private getMesh(type: string): THREE.Mesh {
    const pooled = this.pool.pop();
    if (pooled) {
      (pooled.material as THREE.MeshBasicMaterial) = this.materials[type];
      return pooled;
    }
    return new THREE.Mesh(this.geometry, this.materials[type]);
  }

  private returnMesh(mesh: THREE.Mesh): void {
    this.scene.remove(mesh);
    if (this.pool.length < 200) this.pool.push(mesh);
  }

  spawnBloodHit(position: THREE.Vector3, count = 8): void {
    for (let i = 0; i < count; i++) {
      const mesh = this.getMesh('blood');
      mesh.position.copy(position);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        Math.random() * 5 + 2,
        (Math.random() - 0.5) * 6
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, velocity: vel, life: 1, maxLife: 1, type: 'blood' });
    }
  }

  spawnMuzzleFlash(position: THREE.Vector3, direction: THREE.Vector3): void {
    for (let i = 0; i < 12; i++) {
      const mesh = this.getMesh('muzzle');
      mesh.position.copy(position);
      const spread = 0.3;
      const vel = new THREE.Vector3(
        direction.x * 8 + (Math.random() - 0.5) * spread,
        direction.y * 8 + (Math.random() - 0.5) * spread,
        direction.z * 8 + (Math.random() - 0.5) * spread
      );
      const life = 0.06 + Math.random() * 0.06;
      this.scene.add(mesh);
      this.particles.push({ mesh, velocity: vel, life, maxLife: life, type: 'muzzle' });
    }
  }

  spawnBulletImpact(position: THREE.Vector3, normal: THREE.Vector3): void {
    for (let i = 0; i < 6; i++) {
      const mesh = this.getMesh('impact');
      mesh.position.copy(position);
      const vel = new THREE.Vector3(
        normal.x * 3 + (Math.random() - 0.5) * 4,
        normal.y * 3 + Math.random() * 3,
        normal.z * 3 + (Math.random() - 0.5) * 4
      );
      const life = 0.4 + Math.random() * 0.3;
      this.scene.add(mesh);
      this.particles.push({ mesh, velocity: vel, life, maxLife: life, type: 'impact' });
    }
  }

  spawnSpark(position: THREE.Vector3): void {
    for (let i = 0; i < 4; i++) {
      const mesh = this.getMesh('spark');
      mesh.position.copy(position);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        Math.random() * 5 + 1,
        (Math.random() - 0.5) * 8
      );
      const life = 0.3 + Math.random() * 0.2;
      this.scene.add(mesh);
      this.particles.push({ mesh, velocity: vel, life, maxLife: life, type: 'spark' });
    }
  }

  update(dt: number): void {
    const gravity = -20;
    const toRemove: Particle[] = [];

    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) {
        toRemove.push(p);
        continue;
      }

      p.velocity.y += gravity * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);

      // Fade out
      const alpha = p.life / p.maxLife;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = alpha;
      mat.transparent = true;

      // Scale down
      const scale = Math.max(0.1, alpha);
      p.mesh.scale.setScalar(scale);
    }

    for (const p of toRemove) {
      this.returnMesh(p.mesh);
      const idx = this.particles.indexOf(p);
      if (idx !== -1) this.particles.splice(idx, 1);
    }
  }

  dispose(): void {
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    this.geometry.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
  }
}
