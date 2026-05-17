import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { InputSnapshot } from './InputManager';
import type { WeaponId } from '@shared/types/index';
import weaponsJson from '../../../assets/weapons/weapons.json';

const BASE_SPEED  = (weaponsJson as any).baseSpeed as number;
const SPRINT_MULT = (weaponsJson as any).sprintSpeedMultiplier as number;
const CROUCH_MULT = (weaponsJson as any).crouchSpeedMultiplier as number;
const JUMP_FORCE  = (weaponsJson as any).jumpForce as number;
const GRAVITY     = (weaponsJson as any).gravity as number;

const CAMERA_HEIGHT_STAND  = 0.85;
const CAMERA_HEIGHT_CROUCH = 0.45;
const BOB_FREQ_WALK   = 8;
const BOB_FREQ_SPRINT  = 14;
const BOB_AMPLITUDE   = 0.025;
const FOV_NORMAL  = 90;
const FOV_SPRINT  = 98;
const FOV_ADS     = 60;

export class PlayerController {
  readonly body: CANNON.Body;
  readonly mesh: THREE.Object3D;

  private yaw = 0;
  private pitch = 0;
  private isGrounded = false;
  private isCrouching = false;
  private isSprinting = false;
  private coyoteTime = 0;         // allows jump slightly after walking off edge
  private jumpCooldown = 0;
  private footstepTimer = 0;
  private bobTimer = 0;
  private cameraShake = { x: 0, y: 0 };
  private recoilOffset = { x: 0, y: 0 };
  private slideVelocity = new THREE.Vector3();
  private isSliding = false;
  private slideCooldown = 0;

  currentWeapon: WeaponId = 'assault_rifle';
  sensitivity = 0.002;
  fov = FOV_NORMAL;

  constructor(startPos: THREE.Vector3) {
    // Physics body — capsule approximated as sphere
    const shape = new CANNON.Sphere(0.45);
    this.body = new CANNON.Body({
      mass: 70,
      shape,
      fixedRotation: true,
      linearDamping: 0.99,
    });
    this.body.position.set(startPos.x, startPos.y + 1, startPos.z);

    this.mesh = new THREE.Object3D();
    this.mesh.position.copy(startPos);
  }

  update(
    input: InputSnapshot,
    dt: number,
    camera: THREE.PerspectiveCamera,
    onFootstep: (surface: 'concrete' | 'metal') => void,
    onWeaponSwitch: (weapon: WeaponId) => void
  ): void {
    this.updateRotation(input, dt, camera);
    this.updateMovement(input, dt, onFootstep);
    this.updateWeapon(input, onWeaponSwitch);
    this.updateCameraEffects(input, dt, camera);
    this.syncMeshToBody();
  }

  private updateRotation(input: InputSnapshot, dt: number, camera: THREE.PerspectiveCamera): void {
    this.yaw   -= input.mouseDX * this.sensitivity;
    this.pitch -= input.mouseDY * this.sensitivity;
    this.pitch  = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));

    // Apply recoil recovery
    this.recoilOffset.x *= Math.pow(0.05, dt);
    this.recoilOffset.y *= Math.pow(0.05, dt);

    this.mesh.rotation.y = this.yaw;
    camera.rotation.x    = this.pitch + this.recoilOffset.y;
    camera.rotation.y    = 0;
    camera.rotation.z    = this.cameraShake.x;
  }

  private updateMovement(
    input: InputSnapshot,
    dt: number,
    onFootstep: (s: 'concrete' | 'metal') => void
  ): void {
    // Ground check
    const vel = this.body.velocity;
    this.isGrounded = Math.abs(vel.y) < 0.5 && this.body.position.y < 1.6;
    if (this.isGrounded) this.coyoteTime = 0.12;
    else this.coyoteTime = Math.max(0, this.coyoteTime - dt);

    this.isCrouching = input.crouch && !this.isSliding;
    this.isSprinting = input.sprint && !this.isCrouching && this.isGrounded &&
      (input.forward || input.left || input.right);

    // Speed
    let speed = BASE_SPEED;
    if (this.isCrouching) speed *= CROUCH_MULT;
    else if (this.isSprinting) speed *= SPRINT_MULT;

    // Sliding mechanic
    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    if (input.sprint && input.crouch && this.isGrounded && this.slideCooldown === 0 &&
        (input.forward || input.backward || input.left || input.right)) {
      this.startSlide();
    }
    if (this.isSliding) {
      this.updateSlide(dt, input);
      return;
    }

    // Direction relative to yaw
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right   = new THREE.Vector3( Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move    = new THREE.Vector3();

    if (input.forward)  move.add(forward);
    if (input.backward) move.sub(forward);
    if (input.right)    move.add(right);
    if (input.left)     move.sub(right);

    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(speed);
    }

    // Air strafing — retain some lateral momentum in air
    if (!this.isGrounded) {
      move.multiplyScalar(0.3);
      this.body.velocity.x += move.x * dt * 15;
      this.body.velocity.z += move.z * dt * 15;
      // Clamp horizontal air speed
      const hspeed = Math.sqrt(this.body.velocity.x ** 2 + this.body.velocity.z ** 2);
      if (hspeed > speed * 1.4) {
        this.body.velocity.x = (this.body.velocity.x / hspeed) * speed * 1.4;
        this.body.velocity.z = (this.body.velocity.z / hspeed) * speed * 1.4;
      }
    } else {
      this.body.velocity.x = move.x;
      this.body.velocity.z = move.z;
    }

    // Jump (with coyote time + bunny hop)
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (input.jump && this.coyoteTime > 0 && this.jumpCooldown === 0) {
      this.body.velocity.y = JUMP_FORCE;
      this.coyoteTime = 0;
      this.jumpCooldown = 0.3;
      this.isGrounded = false;
    }

    // Gravity
    if (!this.isGrounded) {
      this.body.velocity.y += GRAVITY * dt;
    }

    // Floor clamp
    if (this.body.position.y < 1.0) {
      this.body.position.y = 1.0;
      if (this.body.velocity.y < 0) this.body.velocity.y = 0;
      this.isGrounded = true;
    }

    // Footstep sounds
    const moving = move.lengthSq() > 0 && this.isGrounded;
    if (moving) {
      const stepInterval = this.isSprinting ? 0.28 : 0.48;
      this.footstepTimer += dt;
      if (this.footstepTimer >= stepInterval) {
        this.footstepTimer = 0;
        onFootstep('concrete');
      }
    } else {
      this.footstepTimer = 0;
    }
  }

  private startSlide(): void {
    this.isSliding = true;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.slideVelocity.copy(forward).multiplyScalar(BASE_SPEED * SPRINT_MULT * 1.4);
    this.slideCooldown = 1.2;
    setTimeout(() => { this.isSliding = false; }, 500);
  }

  private updateSlide(dt: number, input: InputSnapshot): void {
    this.slideVelocity.multiplyScalar(Math.pow(0.05, dt));
    this.body.velocity.x = this.slideVelocity.x;
    this.body.velocity.z = this.slideVelocity.z;
    if (!input.crouch) this.isSliding = false;
  }

  private updateWeapon(input: InputSnapshot, onSwitch: (w: WeaponId) => void): void {
    if (input.switchWeapon && input.switchWeapon !== this.currentWeapon) {
      this.currentWeapon = input.switchWeapon;
      onSwitch(this.currentWeapon);
    }
  }

  private updateCameraEffects(
    input: InputSnapshot,
    dt: number,
    camera: THREE.PerspectiveCamera
  ): void {
    // Camera bob
    const moving = input.forward || input.backward || input.left || input.right;
    const bobFreq = this.isSprinting ? BOB_FREQ_SPRINT : BOB_FREQ_WALK;
    if (moving && this.isGrounded) {
      this.bobTimer += dt * bobFreq;
    } else {
      this.bobTimer *= Math.pow(0.05, dt);
    }
    const bobY = Math.sin(this.bobTimer) * BOB_AMPLITUDE;
    const bobX = Math.cos(this.bobTimer * 0.5) * BOB_AMPLITUDE * 0.5;

    // Camera height based on crouch/slide
    const targetHeight = (this.isCrouching || this.isSliding)
      ? CAMERA_HEIGHT_CROUCH
      : CAMERA_HEIGHT_STAND;
    camera.position.y += (targetHeight - camera.position.y) * Math.min(1, dt * 10);
    camera.position.y += bobY;
    camera.position.x = bobX;

    // FOV smoothing
    const targetFov = this.isSprinting ? FOV_SPRINT : FOV_NORMAL;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
    camera.updateProjectionMatrix();

    // Shake recovery
    this.cameraShake.x *= Math.pow(0.01, dt);
    this.cameraShake.y *= Math.pow(0.01, dt);
  }

  applyRecoil(recoilX: number, recoilY: number): void {
    this.recoilOffset.x += recoilX * (Math.random() - 0.5) * 2;
    this.recoilOffset.y += recoilY;
    this.pitch -= recoilY * 0.35;
  }

  applyDamageShake(): void {
    this.cameraShake.x = (Math.random() - 0.5) * 0.06;
    this.cameraShake.y = (Math.random() - 0.5) * 0.06;
  }

  getYaw(): number   { return this.yaw; }
  getPitch(): number { return this.pitch; }

  getPosition(): THREE.Vector3 {
    return new THREE.Vector3(
      this.body.position.x,
      this.body.position.y,
      this.body.position.z
    );
  }

  teleport(pos: THREE.Vector3): void {
    this.body.position.set(pos.x, pos.y + 1, pos.z);
    this.body.velocity.set(0, 0, 0);
  }

  private syncMeshToBody(): void {
    this.mesh.position.set(
      this.body.position.x,
      this.body.position.y - 1,
      this.body.position.z
    );
  }

  isOnGround(): boolean { return this.isGrounded; }
  getCrouching(): boolean { return this.isCrouching; }
  getSprinting(): boolean { return this.isSprinting; }
}
