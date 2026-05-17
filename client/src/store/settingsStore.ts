import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface KeyBindings {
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
  chat: string;
}

interface SettingsState {
  mouseSensitivity: number;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  fov: number;
  showFps: boolean;
  crosshairStyle: 'dot' | 'cross' | 'circle' | 'none';
  crosshairColor: string;
  crosshairSize: number;
  motionBlur: boolean;
  bloom: boolean;
  showHitMarkers: boolean;
  bindings: KeyBindings;

  setSensitivity(v: number): void;
  setMasterVolume(v: number): void;
  setSfxVolume(v: number): void;
  setMusicVolume(v: number): void;
  setFov(v: number): void;
  setShowFps(v: boolean): void;
  setCrosshairStyle(v: SettingsState['crosshairStyle']): void;
  setCrosshairColor(v: string): void;
  setCrosshairSize(v: number): void;
  setMotionBlur(v: boolean): void;
  setBloom(v: boolean): void;
  setShowHitMarkers(v: boolean): void;
  setBinding(key: keyof KeyBindings, value: string): void;
  resetBindings(): void;
}

const DEFAULT_BINDINGS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'ControlLeft',
  sprint: 'ShiftLeft',
  reload: 'KeyR',
  knife: 'Digit1',
  pistol: 'Digit2',
  rifle: 'Digit3',
  shotgun: 'Digit4',
  sniper: 'Digit5',
  scoreboard: 'Tab',
  chat: 'Enter',
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      mouseSensitivity: 0.002,
      masterVolume: 0.8,
      sfxVolume: 1.0,
      musicVolume: 0.3,
      fov: 90,
      showFps: true,
      crosshairStyle: 'cross',
      crosshairColor: '#00ff88',
      crosshairSize: 10,
      motionBlur: false,
      bloom: true,
      showHitMarkers: true,
      bindings: DEFAULT_BINDINGS,

      setSensitivity: (v) => set({ mouseSensitivity: v }),
      setMasterVolume: (v) => set({ masterVolume: v }),
      setSfxVolume: (v) => set({ sfxVolume: v }),
      setMusicVolume: (v) => set({ musicVolume: v }),
      setFov: (v) => set({ fov: v }),
      setShowFps: (v) => set({ showFps: v }),
      setCrosshairStyle: (v) => set({ crosshairStyle: v }),
      setCrosshairColor: (v) => set({ crosshairColor: v }),
      setCrosshairSize: (v) => set({ crosshairSize: v }),
      setMotionBlur: (v) => set({ motionBlur: v }),
      setBloom: (v) => set({ bloom: v }),
      setShowHitMarkers: (v) => set({ showHitMarkers: v }),
      setBinding: (key, value) =>
        set((s) => ({ bindings: { ...s.bindings, [key]: value } })),
      resetBindings: () => set({ bindings: DEFAULT_BINDINGS }),
    }),
    { name: 'fps-settings' }
  )
);
