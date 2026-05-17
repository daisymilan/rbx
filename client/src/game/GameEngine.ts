import * as THREE from 'three';
import type { MapId, WeaponId, MatchState, KillEvent, Vec3 } from '@shared/types/index';
import { buildMap } from './maps/MapBuilder';
import { PlayerController } from './PlayerController';
import { WeaponSystem } from './WeaponSystem';
import { InputManager } from './InputManager';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { NetworkManager } from './NetworkManager';
import { RemotePlayerEntity } from './entities/RemotePlayer';
import { useGameStore } from '../store/gameStore';
import { useSettingsStore } from '../store/settingsStore';
import weaponsJson from '../../../assets/weapons/weapons.json';

interface GameEngineOptions {
  canvas: HTMLCanvasElement;
  token: string;
  serverUrl?: string;
  myDbId: string;
  username: string;
}

export class GameEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private animFrame = 0;
  private running = false;

  private player!: PlayerController;
  private weaponSystem!: WeaponSystem;
  private input!: InputManager;
  private audio!: AudioManager;
  private particles!: ParticleSystem;
  private network: NetworkManager;

  private mapColliders: THREE.Mesh[] = [];
  private remoteEntities = new Map<string, RemotePlayerEntity>();
  private myPlayerId: string | null = null;
  private currentMap: MapId = 'arena';
  private raycaster = new THREE.Raycaster();

  // Bullet tracer pool
  private tracers: { mesh: THREE.Mesh; life: number }[] = [];

  // FPS counter
  private fpsCounter = 0;
  private fpsSamples: number[] = [];
  private lastFpsUpdate = 0;
  displayFps = 0;

  constructor(private opts: GameEngineOptions) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: opts.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0e1a);
    this.scene.fog = new THREE.Fog(0x0a0e1a, 40, 80);

    const settings = useSettingsStore.getState();
    this.camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.05, 300);
    this.camera.position.set(0, CAMERA_Y, 0);

    this.network = new NetworkManager();

    window.addEventListener('resize', this.onResize);
  }

  async init(): Promise<void> {
    const settings = useSettingsStore.getState();

    // Systems
    this.audio = new AudioManager();
    this.audio.setMasterVolume(settings.masterVolume);
    this.audio.setSfxVolume(settings.sfxVolume);

    this.input = new InputManager(settings.bindings);
    this.particles = new ParticleSystem(this.scene);

    this.input.setLockChangeHandler((locked) => {
      useGameStore.getState().setScreen(locked ? 'game' : 'game');
    });

    // Connect to server
    const url = this.opts.serverUrl ?? window.location.origin;
    await this.network.connect(url, this.opts.token);

    this.registerNetworkHandlers();
  }

  private registerNetworkHandlers(): void {
    const store = useGameStore.getState();

    this.network.onAuthOk = (player) => {
      store.setMyPlayerId(player.id);
      this.myPlayerId = player.id;
    };

    this.network.onPlayerSpawn = (pos) => {
      if (this.player) {
        this.player.teleport(new THREE.Vector3(pos.x, pos.y, pos.z));
      }
      this.audio.resume();
    };

    this.network.onMatchState = (state: MatchState) => {
      store.setMatchState(state);
      this.syncRemotePlayers(state);

      // Update own HUD from snapshot
      if (this.myPlayerId && state.players[this.myPlayerId]) {
        const snap = state.players[this.myPlayerId];
        store.updateHUD(snap);
      }
    };

    this.network.onKill = (e: KillEvent) => {
      store.addKillEvent(e);
      this.audio.playHitMarker(true);
    };

    this.network.onHitMarker = (isHeadshot, isKill, damage) => {
      store.addHitMarker(isHeadshot, isKill, damage);
      this.audio.playHitMarker(isKill);
    };

    this.network.onHitOverlay = () => {
      store.triggerHitOverlay();
      if (this.player) this.player.applyDamageShake();
      this.audio.resume();
    };

    this.network.onMatchStart = (data) => {
      this.loadMap(data.config?.map ?? 'arena');
      this.audio.playCountdown(true);
    };

    this.network.onMatchEnd = () => {
      useGameStore.getState().setScreen('results');
    };

    this.network.onPlayerJoin = (data) => {
      this.getOrCreateRemote(data.id, data.username);
    };

    this.network.onPlayerLeave = (data) => {
      const entity = this.remoteEntities.get(data.id);
      if (entity) {
        entity.dispose(this.scene);
        this.remoteEntities.delete(data.id);
      }
    };

    this.network.onCountdown = (n) => {
      this.audio.playCountdown(n === 0);
    };

    this.network.onLobbyState = (state) => {
      useGameStore.getState().setLobbyState(state);
    };
  }

  loadMap(mapId: MapId): void {
    // Clear old map
    for (const c of this.mapColliders) {
      this.scene.remove(c);
      c.geometry.dispose();
    }
    this.mapColliders = [];
    this.currentMap = mapId;

    const { colliders, scene: mapScene } = buildMap(mapId);
    this.mapColliders = colliders;
    this.scene.add(mapScene);

    // Spawn local player
    const spawnPos = new THREE.Vector3(0, 1, 0);
    this.player = new PlayerController(spawnPos);
    this.scene.add(this.player.mesh);

    // Camera
    this.player.mesh.add(this.camera);
    this.camera.position.set(0, CAMERA_Y, 0);

    // Weapon system
    if (this.weaponSystem) this.weaponSystem.dispose();
    this.weaponSystem = new WeaponSystem(this.scene, this.camera);

    this.weaponSystem.onShoot = (result) => {
      if (result.hitPlayerId) {
        this.network.sendShoot(
          result.hitPlayerId,
          result.hitZone ?? 'body',
          result.hitPosition
            ? { x: result.hitPosition.x, y: result.hitPosition.y, z: result.hitPosition.z }
            : { x: 0, y: 0, z: 0 }
        );
        if (result.hitPosition) {
          this.particles.spawnBloodHit(result.hitPosition);
        }
      }
      if (result.hitPosition && result.hitNormal) {
        this.particles.spawnBulletImpact(result.hitPosition, result.hitNormal);
        this.spawnTracer(result.hitPosition);
      }
      const wp = this.weaponSystem.getCurrentWeapon();
      this.audio.playWeaponShot(wp);
      const wCfg = getWeaponFromAssets(wp);
      if (wCfg) this.player.applyRecoil(wCfg.recoil.x, wCfg.recoil.y);
    };

    this.weaponSystem.onReload = (weapon) => {
      this.audio.playReload(weapon);
    };

    this.weaponSystem.onAmmoChange = (clip, reserve) => {
      // Reflected in snapshot from server; but we update optimistically
      const store = useGameStore.getState();
      store.setMatchState({ ...store.matchState!, players: store.matchState!.players } as MatchState);
    };

    this.weaponSystem.onWeaponSwitch = (weapon) => {
      this.audio.playUiClick();
    };
  }

  startLoop(): void {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.animate();
  }

  stopLoop(): void {
    this.running = false;
    cancelAnimationFrame(this.animFrame);
  }

  private animate = (): void => {
    if (!this.running) return;
    this.animFrame = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.updateFps(dt);
  };

  private update(dt: number): void {
    if (!this.player || !this.weaponSystem) return;

    const settings = useSettingsStore.getState();
    const store    = useGameStore.getState();
    this.player.sensitivity = settings.mouseSensitivity;

    const inputSnap = this.input.poll();

    // Scoreboard toggle
    store.setShowScoreboard(inputSnap.scoreboardOpen);

    if (!this.input.isLocked()) return;

    // Player update
    this.player.update(
      inputSnap, dt, this.camera,
      (surface) => this.audio.playFootstep(surface),
      (weapon) => this.weaponSystem.switchWeapon(weapon)
    );

    // Weapon update
    const pVel = this.player.getPosition();
    this.weaponSystem.update(dt, new THREE.Vector3(0, 0, 0)); // pass velocity in future

    // Shooting
    if (inputSnap.shoot) {
      const allTargets = [...this.remoteEntities.values()]
        .filter((e) => e.id !== this.myPlayerId)
        .flatMap((e) => e.getHitboxes());
      this.weaponSystem.tryShoot(this.raycaster, [...this.mapColliders, ...allTargets]);
    }

    if (inputSnap.reload) {
      this.weaponSystem.tryReload();
    }

    // Send network input
    const pos = this.player.getPosition();
    this.network.sendInput({
      forward:  inputSnap.forward,
      backward: inputSnap.backward,
      left:     inputSnap.left,
      right:    inputSnap.right,
      jump:     inputSnap.jump,
      crouch:   inputSnap.crouch,
      sprint:   inputSnap.sprint,
      shoot:    inputSnap.shoot,
      altShoot: inputSnap.altShoot,
      reload:   inputSnap.reload,
      switchWeapon: inputSnap.switchWeapon,
      yaw:   this.player.getYaw(),
      pitch: this.player.getPitch(),
      dt:    dt * 1000,
    });

    // Update remote players
    for (const [id, entity] of this.remoteEntities) {
      if (id === this.myPlayerId) continue;
      const snap = this.network.getInterpolatedSnapshot(id);
      if (snap) entity.update(snap, dt);
    }

    // Particles
    this.particles.update(dt);

    // Tracer cleanup
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }

    // Ping measurement every 2 seconds
    if (Math.floor(Date.now() / 2000) > this.fpsCounter) {
      this.fpsCounter = Math.floor(Date.now() / 2000);
      this.network.measurePing().then((ms) => {
        useGameStore.getState().setPing(ms);
      });
    }
  }

  private syncRemotePlayers(state: MatchState): void {
    for (const [pid, snap] of Object.entries(state.players)) {
      if (pid === this.myPlayerId) continue;
      this.getOrCreateRemote(pid, pid); // username comes from join event
    }
  }

  private getOrCreateRemote(id: string, username: string): RemotePlayerEntity {
    let entity = this.remoteEntities.get(id);
    if (!entity) {
      entity = new RemotePlayerEntity(id, username, true);
      this.scene.add(entity.root);
      this.remoteEntities.set(id, entity);
    }
    return entity;
  }

  private spawnTracer(end: THREE.Vector3): void {
    const start = new THREE.Vector3();
    this.camera.getWorldPosition(start);

    const dir = end.clone().sub(start);
    const len = dir.length();
    const mid = start.clone().addScaledVector(dir.normalize(), len / 2);

    const geo = new THREE.BoxGeometry(0.015, 0.015, len);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.7 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(mid);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.06 });
  }

  lockPointer(): void {
    this.input.requestPointerLock(this.renderer.domElement);
    this.audio.resume();
  }

  unlockPointer(): void {
    this.input.exitPointerLock();
  }

  getNetwork(): NetworkManager { return this.network; }

  private updateFps(dt: number): void {
    this.fpsSamples.push(1 / dt);
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();
    if (Date.now() - this.lastFpsUpdate > 500) {
      const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
      this.displayFps = Math.round(avg);
      this.lastFpsUpdate = Date.now();
    }
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  dispose(): void {
    this.stopLoop();
    this.input.destroy();
    this.audio.destroy();
    this.particles.dispose();
    this.network.disconnect();
    this.renderer.dispose();
    window.removeEventListener('resize', this.onResize);
  }
}

const CAMERA_Y = 0.85;

function getWeaponFromAssets(weapon: WeaponId): { recoil: { x: number; y: number } } | null {
  return (weaponsJson as any).weapons[weapon] ?? null;
}
