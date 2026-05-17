import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import axios from 'axios';
import type { PlayerProfile } from '@shared/types/index';

// In production VITE_SERVER_URL points to the Railway backend
if (import.meta.env.VITE_SERVER_URL) {
  axios.defaults.baseURL = import.meta.env.VITE_SERVER_URL;
}

interface AuthState {
  token: string | null;
  player: PlayerProfile | null;
  isLoading: boolean;
  error: string | null;

  login(username: string, password: string): Promise<void>;
  register(username: string, email: string, password: string): Promise<void>;
  logout(): void;
  fetchMe(): Promise<void>;
  clearError(): void;
  updatePlayer(partial: Partial<PlayerProfile>): void;
}

const API = '/api/auth';

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      player: null,
      isLoading: false,
      error: null,

      login: async (username, password) => {
        set({ isLoading: true, error: null });
        try {
          const res = await axios.post(`${API}/login`, { username, password });
          const { token, player } = res.data;
          axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
          set({ token, player, isLoading: false });
        } catch (e: any) {
          set({ error: e.response?.data?.message ?? 'Login failed', isLoading: false });
          throw e;
        }
      },

      register: async (username, email, password) => {
        set({ isLoading: true, error: null });
        try {
          const res = await axios.post(`${API}/register`, { username, email, password });
          const { token, player } = res.data;
          axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
          set({ token, player, isLoading: false });
        } catch (e: any) {
          set({ error: e.response?.data?.message ?? 'Registration failed', isLoading: false });
          throw e;
        }
      },

      logout: () => {
        delete axios.defaults.headers.common['Authorization'];
        set({ token: null, player: null });
      },

      fetchMe: async () => {
        const { token } = get();
        if (!token) return;
        axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        try {
          const res = await axios.get(`${API}/me`);
          set({ player: res.data.player });
        } catch {
          set({ token: null, player: null });
        }
      },

      clearError: () => set({ error: null }),

      updatePlayer: (partial) =>
        set((s) => ({ player: s.player ? { ...s.player, ...partial } : s.player })),
    }),
    {
      name: 'fps-auth',
      partialize: (s) => ({ token: s.token }),
    }
  )
);
