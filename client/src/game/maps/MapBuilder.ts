import * as THREE from 'three';
import type { MapId } from '@shared/types/index';

interface MapGeometry {
  colliders: THREE.Mesh[];
  scene: THREE.Group;
}

// ─── Material cache ────────────────────────────────────────────
const mats = {
  floor:  new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.9, metalness: 0.1 }),
  wall:   new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.8, metalness: 0.05 }),
  ceil:   new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 1.0 }),
  crate:  new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.95 }),
  metal:  new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.3, metalness: 0.7 }),
  grid:   new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.8, wireframe: false }),
  accent: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, emissive: 0xf97316, emissiveIntensity: 0.3 }),
};

function box(
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  mat: THREE.Material
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(
  r: number, h: number,
  x: number, y: number, z: number
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, h, 12),
    mats.metal
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// ─── Arena map ─────────────────────────────────────────────────
function buildArena(): MapGeometry {
  const group = new THREE.Group();
  const colliders: THREE.Mesh[] = [];

  const add = (m: THREE.Mesh) => { group.add(m); colliders.push(m); };

  // Floor
  add(box(40, 0.3, 40, 0, -0.15, 0, mats.floor));

  // Outer walls
  add(box(40, 6, 0.5,  0,  3, -20,  mats.wall));  // north
  add(box(40, 6, 0.5,  0,  3,  20,  mats.wall));  // south
  add(box(0.5, 6, 40, -20, 3,   0,  mats.wall));  // west
  add(box(0.5, 6, 40,  20, 3,   0,  mats.wall));  // east

  // Ceiling
  group.add(box(40, 0.3, 40, 0, 6.15, 0, mats.ceil));

  // Center pillar cluster
  add(cylinder(0.7, 6,  0, 3,  0));
  add(cylinder(0.5, 6,  4, 3,  4));
  add(cylinder(0.5, 6, -4, 3, -4));
  add(cylinder(0.5, 6, -4, 3,  4));
  add(cylinder(0.5, 6,  4, 3, -4));

  // Cover boxes — symmetrical layout
  const cratePositions: [number, number][] = [
    [6, 0], [-6, 0], [0, 6], [0, -6],
    [10, 8], [-10, 8], [10, -8], [-10, -8],
    [14, 3], [-14, 3], [14, -3], [-14, -3],
  ];
  for (const [cx, cz] of cratePositions) {
    add(box(1.4, 1.2, 1.4, cx, 0.6, cz, mats.crate));
  }

  // Raised platforms
  add(box(6, 0.5, 4,  14, 1.0,  0, mats.metal));  // east platform
  add(box(6, 0.5, 4, -14, 1.0,  0, mats.metal));  // west platform
  add(box(4, 0.5, 6,   0, 1.0, 14, mats.metal));  // south platform
  add(box(4, 0.5, 6,   0, 1.0,-14, mats.metal));  // north platform

  // Platform edge rails
  add(box(6, 0.6, 0.15,  14, 1.55,  2, mats.metal));
  add(box(6, 0.6, 0.15,  14, 1.55, -2, mats.metal));
  add(box(6, 0.6, 0.15, -14, 1.55,  2, mats.metal));
  add(box(6, 0.6, 0.15, -14, 1.55, -2, mats.metal));

  // Accent strips on floor
  for (let i = -3; i <= 3; i++) {
    const strip = box(0.1, 0.02, 40, i * 5, 0.16, 0, mats.accent);
    strip.castShadow = false;
    group.add(strip);
  }

  // Lighting
  const ambient = new THREE.AmbientLight(0x334155, 1.5);
  group.add(ambient);

  const lights: [number, number, number][] = [
    [0, 5.5, 0], [12, 5.5, 12], [-12, 5.5, 12], [12, 5.5, -12], [-12, 5.5, -12],
  ];
  for (const [lx, ly, lz] of lights) {
    const pt = new THREE.PointLight(0x94a3ff, 40, 18);
    pt.position.set(lx, ly, lz);
    pt.castShadow = true;
    pt.shadow.mapSize.width  = 512;
    pt.shadow.mapSize.height = 512;
    group.add(pt);

    // Visible lamp
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x94a3ff })
    );
    lamp.position.set(lx, ly, lz);
    group.add(lamp);
  }

  // Skybox-like background color set in GameEngine
  return { colliders, scene: group };
}

// ─── Warehouse map ─────────────────────────────────────────────
function buildWarehouse(): MapGeometry {
  const group = new THREE.Group();
  const colliders: THREE.Mesh[] = [];
  const add = (m: THREE.Mesh) => { group.add(m); colliders.push(m); };

  // Floor
  add(box(60, 0.3, 50, 0, -0.15, 0, mats.floor));

  // Walls
  add(box(60, 8, 0.5,  0,  4, -25, mats.wall));
  add(box(60, 8, 0.5,  0,  4,  25, mats.wall));
  add(box(0.5, 8, 50, -30, 4,   0, mats.wall));
  add(box(0.5, 8, 50,  30, 4,   0, mats.wall));

  // Ceiling
  group.add(box(60, 0.3, 50, 0, 8.15, 0, mats.ceil));

  // Shelving rows
  const shelfX = [-20, -8, 8, 20];
  for (const sx of shelfX) {
    add(box(1.5, 5, 18, sx, 2.5, 0, mats.metal));
    add(box(2.5, 0.15, 18, sx, 1.0, 0, mats.metal));
    add(box(2.5, 0.15, 18, sx, 2.5, 0, mats.metal));
    add(box(2.5, 0.15, 18, sx, 4.0, 0, mats.metal));
  }

  // Crates scattered
  const cratePos: [number, number][] = [
    [-24, 15], [-24, -15], [24, 15], [24, -15],
    [-15, 22], [15, 22], [-15, -22], [15, -22],
    [0, 22], [0, -22],
  ];
  for (const [cx, cz] of cratePos) {
    add(box(2, 2, 2, cx, 1, cz, mats.crate));
    if (Math.abs(cx) > 10) add(box(2, 2, 2, cx, 3, cz, mats.crate));
  }

  // Ramp to raised catwalk
  add(box(4, 0.2, 8, -28, 2.1, 0, mats.metal));
  // Catwalk
  add(box(4, 0.3, 40, -28, 4, 0, mats.metal));
  add(box(4, 0.3, 40,  28, 4, 0, mats.metal));
  // Catwalk rails
  add(box(0.1, 0.8, 40, -26, 4.5, 0, mats.metal));
  add(box(0.1, 0.8, 40,  26, 4.5, 0, mats.metal));

  // Industrial lights
  const ambient = new THREE.AmbientLight(0x253040, 1.2);
  group.add(ambient);

  for (let lx = -20; lx <= 20; lx += 10) {
    for (let lz = -20; lz <= 20; lz += 10) {
      const pt = new THREE.PointLight(0xfff5e0, 30, 20);
      pt.position.set(lx, 7.5, lz);
      pt.castShadow = true;
      pt.shadow.mapSize.width = 256;
      pt.shadow.mapSize.height = 256;
      group.add(pt);
    }
  }

  return { colliders, scene: group };
}

// ─── Training map ──────────────────────────────────────────────
function buildTraining(): MapGeometry {
  const group = new THREE.Group();
  const colliders: THREE.Mesh[] = [];
  const add = (m: THREE.Mesh) => { group.add(m); colliders.push(m); };

  add(box(30, 0.3, 30, 0, -0.15, 0, mats.floor));
  add(box(30, 5, 0.5,  0,  2.5, -15, mats.wall));
  add(box(30, 5, 0.5,  0,  2.5,  15, mats.wall));
  add(box(0.5, 5, 30, -15, 2.5,   0, mats.wall));
  add(box(0.5, 5, 30,  15, 2.5,   0, mats.wall));

  // Target dummies
  for (let i = -3; i <= 3; i++) {
    add(box(0.4, 1.8, 0.4, i * 3, 0.9, -10, mats.accent));
  }

  // Obstacle course
  add(box(4, 0.4, 1, 5, 0.8, 5, mats.crate));
  add(box(2, 0.4, 4, -5, 1.4, 5, mats.crate));
  add(box(3, 1.0, 0.3, 0, 2.5, 10, mats.wall));

  const ambient = new THREE.AmbientLight(0x334155, 2.5);
  const dir = new THREE.DirectionalLight(0xffffff, 1.5);
  dir.position.set(5, 10, 5);
  group.add(ambient, dir);

  return { colliders, scene: group };
}

export function buildMap(id: MapId): MapGeometry {
  switch (id) {
    case 'arena':     return buildArena();
    case 'warehouse': return buildWarehouse();
    case 'training':  return buildTraining();
    default:          return buildArena();
  }
}
