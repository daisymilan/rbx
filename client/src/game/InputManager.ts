import type { WeaponId } from '@shared/types/index';

export interface InputSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  shoot: boolean;
  altShoot: boolean;
  reload: boolean;
  switchWeapon: WeaponId | null;
  mouseDX: number;
  mouseDY: number;
  scoreboardOpen: boolean;
}

interface Bindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  crouch: string;
  sprint: string;
  reload: string;
  knife: string;
  pistol: string;
  rifle: string;
  shotgun: string;
  sniper: string;
  scoreboard: string;
}

export class InputManager {
  private keys = new Set<string>();
  private mouseButtons = new Set<number>();
  private mouseDX = 0;
  private mouseDY = 0;
  private locked = false;
  private bindings: Bindings;
  private onLockChange?: (locked: boolean) => void;

  constructor(bindings: Bindings) {
    this.bindings = bindings;
    this.attach();
  }

  private attach(): void {
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup',   this.onKeyUp);
    document.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('mouseup',   this.onMouseUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  requestPointerLock(element: HTMLElement): void {
    element.requestPointerLock();
  }

  exitPointerLock(): void {
    document.exitPointerLock();
  }

  setLockChangeHandler(fn: (locked: boolean) => void): void {
    this.onLockChange = fn;
  }

  isLocked(): boolean { return this.locked; }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.keys.add(e.code);
    e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent): void => {
    this.mouseButtons.add(e.button);
  };

  private onMouseUp = (e: MouseEvent): void => {
    this.mouseButtons.delete(e.button);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.locked) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };

  private onPointerLockChange = (): void => {
    this.locked = document.pointerLockElement !== null;
    this.onLockChange?.(this.locked);
  };

  /** Called once per frame — returns current input and resets deltas */
  poll(): InputSnapshot {
    const b = this.bindings;
    let switchWeapon: WeaponId | null = null;
    if (this.keys.has(b.knife))    switchWeapon = 'knife';
    else if (this.keys.has(b.pistol))  switchWeapon = 'pistol';
    else if (this.keys.has(b.rifle))   switchWeapon = 'assault_rifle';
    else if (this.keys.has(b.shotgun)) switchWeapon = 'shotgun';
    else if (this.keys.has(b.sniper))  switchWeapon = 'sniper';

    const snap: InputSnapshot = {
      forward: this.keys.has(b.forward),
      backward: this.keys.has(b.backward),
      left: this.keys.has(b.left),
      right: this.keys.has(b.right),
      jump: this.keys.has(b.jump),
      crouch: this.keys.has(b.crouch),
      sprint: this.keys.has(b.sprint),
      shoot: this.mouseButtons.has(0),
      altShoot: this.mouseButtons.has(2),
      reload: this.keys.has(b.reload),
      switchWeapon,
      mouseDX: this.mouseDX,
      mouseDY: this.mouseDY,
      scoreboardOpen: this.keys.has(b.scoreboard),
    };

    this.mouseDX = 0;
    this.mouseDY = 0;
    return snap;
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup',   this.onKeyUp);
    document.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('mouseup',   this.onMouseUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }
}
