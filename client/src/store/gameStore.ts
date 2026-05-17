import { create } from 'zustand';
import type {
  MatchState, KillEvent, LobbyState, PlayerSnapshot,
  WeaponId, MatchPhase,
} from '@shared/types/index';

export type Screen = 'menu' | 'lobby' | 'loading' | 'game' | 'results';

interface HitMarker {
  id: number;
  isHeadshot: boolean;
  isKill: boolean;
  damage: number;
}

interface GameState {
  screen: Screen;
  matchState: MatchState | null;
  lobbyState: LobbyState | null;
  myPlayerId: string | null;

  // HUD
  health: number;
  armor: number;
  ammo: number;
  reserveAmmo: number;
  weapon: WeaponId;
  isReloading: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  killStreak: number;
  ping: number;

  // Kill feed
  killFeed: KillEvent[];
  hitMarkers: HitMarker[];
  showHitOverlay: boolean;
  showScoreboard: boolean;

  // Match
  phase: MatchPhase;
  timeRemaining: number;

  // Actions
  setScreen(s: Screen): void;
  setMatchState(s: MatchState): void;
  setLobbyState(s: LobbyState): void;
  setMyPlayerId(id: string): void;
  updateHUD(snap: PlayerSnapshot): void;
  addKillEvent(e: KillEvent): void;
  addHitMarker(isHeadshot: boolean, isKill: boolean, damage: number): void;
  triggerHitOverlay(): void;
  setShowScoreboard(v: boolean): void;
  setPing(ms: number): void;
  resetMatch(): void;
}

let hitMarkerId = 0;

export const useGameStore = create<GameState>((set) => ({
  screen: 'menu',
  matchState: null,
  lobbyState: null,
  myPlayerId: null,

  health: 100,
  armor: 100,
  ammo: 30,
  reserveAmmo: 90,
  weapon: 'assault_rifle',
  isReloading: false,
  isSprinting: false,
  isCrouching: false,
  killStreak: 0,
  ping: 0,

  killFeed: [],
  hitMarkers: [],
  showHitOverlay: false,
  showScoreboard: false,

  phase: 'waiting',
  timeRemaining: 0,

  setScreen: (screen) => set({ screen }),
  setMatchState: (matchState) => set({
    matchState,
    phase: matchState.phase,
    timeRemaining: matchState.timeRemaining,
  }),
  setLobbyState: (lobbyState) => set({ lobbyState }),
  setMyPlayerId: (id) => set({ myPlayerId: id }),

  updateHUD: (snap) => set({
    health: snap.health,
    armor: snap.armor,
    ammo: snap.ammo,
    reserveAmmo: snap.reserveAmmo,
    weapon: snap.weapon,
    isSprinting: snap.isSprinting,
    isCrouching: snap.isCrouching,
    killStreak: snap.killStreak,
  }),

  addKillEvent: (e) =>
    set((s) => ({
      killFeed: [e, ...s.killFeed].slice(0, 6),
    })),

  addHitMarker: (isHeadshot, isKill, damage) => {
    const marker: HitMarker = { id: hitMarkerId++, isHeadshot, isKill, damage };
    set((s) => ({ hitMarkers: [...s.hitMarkers, marker] }));
    setTimeout(() => {
      set((s) => ({ hitMarkers: s.hitMarkers.filter((m) => m.id !== marker.id) }));
    }, 600);
  },

  triggerHitOverlay: () => {
    set({ showHitOverlay: true });
    setTimeout(() => set({ showHitOverlay: false }), 300);
  },

  setShowScoreboard: (v) => set({ showScoreboard: v }),
  setPing: (ms) => set({ ping: ms }),

  resetMatch: () => set({
    matchState: null,
    killFeed: [],
    hitMarkers: [],
    health: 100,
    armor: 100,
    killStreak: 0,
    phase: 'waiting',
    timeRemaining: 0,
  }),
}));
