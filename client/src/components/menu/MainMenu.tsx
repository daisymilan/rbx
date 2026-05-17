import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import Login from '../auth/Login';
import Register from '../auth/Register';
import Settings from './Settings';
import axios from 'axios';

type MenuView = 'main' | 'login' | 'register' | 'settings' | 'leaderboard';

interface Props {
  onPlay(mode: string, map: string): void;
}

export default function MainMenu({ onPlay }: Props) {
  const { player, logout, fetchMe, token } = useAuthStore();
  const [view, setView] = useState<MenuView>(player ? 'main' : 'login');
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [selectedMode, setSelectedMode] = useState('ffa');
  const [selectedMap, setSelectedMap] = useState('arena');

  useEffect(() => {
    if (token && !player) fetchMe();
  }, [token]);

  useEffect(() => {
    if (player) setView('main');
  }, [player]);

  const fetchLeaderboard = async () => {
    try {
      const res = await axios.get('/api/player/leaderboard/top');
      setLeaderboard(res.data.leaderboard.slice(0, 10));
    } catch {}
  };

  const handleLeaderboard = () => {
    fetchLeaderboard();
    setView('leaderboard');
  };

  if (view === 'login')    return <AuthScreen><Login onSwitchToRegister={() => setView('register')} /></AuthScreen>;
  if (view === 'register') return <AuthScreen><Register onSwitchToLogin={() => setView('login')} /></AuthScreen>;
  if (view === 'settings') return <Settings onBack={() => setView('main')} />;

  if (view === 'leaderboard') {
    return (
      <MenuWrapper>
        <button onClick={() => setView('main')} className="btn-secondary mb-6 self-start">← Back</button>
        <h2 className="game-title text-accent text-2xl mb-4 tracking-widest text-center">LEADERBOARD</h2>
        <div className="w-full max-w-lg">
          <div className="grid grid-cols-5 gap-2 text-xs text-slate-500 font-mono uppercase mb-2 px-2">
            <span>#</span><span className="col-span-2">Player</span>
            <span className="text-center">K/D</span><span className="text-center">MMR</span>
          </div>
          {leaderboard.map((e) => (
            <div key={e.rank} className="grid grid-cols-5 gap-2 px-2 py-1.5 rounded bg-white/5 mb-1 text-sm font-game">
              <span className="text-accent font-bold">{e.rank}</span>
              <span className="col-span-2 text-white truncate">{e.username}</span>
              <span className="text-center text-green-400">{e.kd}</span>
              <span className="text-center text-yellow-400">{e.mmr}</span>
            </div>
          ))}
        </div>
      </MenuWrapper>
    );
  }

  return (
    <MenuWrapper>
      {/* Title */}
      <div className="text-center mb-10">
        <h1 className="game-title text-white text-6xl font-black tracking-[0.3em] drop-shadow-lg">
          BLADE<span className="text-accent">RUNNER</span>
        </h1>
        <p className="text-slate-500 text-sm tracking-[0.4em] mt-2 font-mono uppercase">
          Multiplayer FPS
        </p>
      </div>

      {/* Player info */}
      {player && (
        <div className="panel px-5 py-3 flex items-center gap-4 mb-6 w-full max-w-md">
          <div className="w-10 h-10 rounded-full bg-accent/20 border border-accent flex items-center justify-center">
            <span className="text-accent font-game font-black text-lg">
              {player.username.charAt(0).toUpperCase()}
            </span>
          </div>
          <div className="flex-1">
            <div className="text-white font-game font-bold">{player.username}</div>
            <div className="text-slate-400 text-xs font-mono">
              Level {player.level} · {player.xp.toLocaleString()} XP
            </div>
          </div>
          <div className="text-right">
            <div className="text-accent font-mono text-sm font-bold">
              {player.totalKills}K / {player.totalDeaths}D
            </div>
            <div className="text-slate-500 text-xs">
              {player.totalDeaths > 0
                ? (player.totalKills / player.totalDeaths).toFixed(2)
                : player.totalKills} KD
            </div>
          </div>
        </div>
      )}

      {/* Game mode selector */}
      <div className="w-full max-w-md mb-4">
        <label className="text-slate-400 text-xs uppercase tracking-widest font-mono mb-2 block">Mode</label>
        <div className="grid grid-cols-3 gap-2">
          {['ffa', 'tdm', 'knife_only'].map((m) => (
            <button
              key={m}
              onClick={() => setSelectedMode(m)}
              className={`py-2 rounded border text-sm font-game font-semibold uppercase tracking-wider transition-colors
                ${selectedMode === m
                  ? 'bg-accent border-accent text-white'
                  : 'bg-surface-3 border-white/10 text-slate-300 hover:border-accent/50'}`}
            >
              {m === 'ffa' ? 'Free For All' : m === 'tdm' ? 'Team DM' : 'Knife Only'}
            </button>
          ))}
        </div>
      </div>

      {/* Map selector */}
      <div className="w-full max-w-md mb-8">
        <label className="text-slate-400 text-xs uppercase tracking-widest font-mono mb-2 block">Map</label>
        <div className="grid grid-cols-3 gap-2">
          {['arena', 'warehouse', 'training'].map((m) => (
            <button
              key={m}
              onClick={() => setSelectedMap(m)}
              className={`py-2 rounded border text-sm font-game font-semibold uppercase tracking-wider transition-colors
                ${selectedMap === m
                  ? 'bg-accent border-accent text-white'
                  : 'bg-surface-3 border-white/10 text-slate-300 hover:border-accent/50'}`}
            >
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Buttons */}
      <div className="flex flex-col gap-3 w-full max-w-md">
        <button
          onClick={() => onPlay(selectedMode, selectedMap)}
          className="btn-primary text-lg py-3 tracking-[0.3em]"
        >
          ⚡ PLAY NOW
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setView('settings')} className="btn-secondary">Settings</button>
          <button onClick={handleLeaderboard} className="btn-secondary">Leaderboard</button>
        </div>
        <button
          onClick={() => { logout(); setView('login'); }}
          className="text-slate-600 hover:text-slate-400 text-xs font-mono uppercase tracking-widest
                     transition-colors text-center py-1"
        >
          Logout
        </button>
      </div>

      {/* Version */}
      <div className="absolute bottom-4 right-4 text-slate-700 text-xs font-mono">v1.0.0</div>
    </MenuWrapper>
  );
}

function MenuWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-surface z-50 overflow-y-auto py-8">
      {/* Animated background grid */}
      <div
        className="absolute inset-0 opacity-5 pointer-events-none"
        style={{
          backgroundImage: 'linear-gradient(#f97316 1px, transparent 1px), linear-gradient(90deg, #f97316 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />
      <div className="relative z-10 flex flex-col items-center w-full px-4">
        {children}
      </div>
    </div>
  );
}

function AuthScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-surface z-50">
      <div className="mb-8 text-center">
        <h1 className="game-title text-white text-4xl font-black tracking-[0.3em]">
          BLADE<span className="text-accent">RUNNER</span>
        </h1>
      </div>
      <div className="panel p-8 w-full max-w-sm bg-surface-2/95">
        {children}
      </div>
    </div>
  );
}
