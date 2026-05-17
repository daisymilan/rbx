import React, { useState } from 'react';
import { useAuthStore } from '../../store/authStore';

interface Props {
  onSwitchToRegister(): void;
}

export default function Login({ onSwitchToRegister }: Props) {
  const { login, isLoading, error, clearError } = useAuthStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    try {
      await login(username.trim(), password);
    } catch {}
  };

  return (
    <div className="flex flex-col items-center w-full max-w-sm">
      <h2 className="game-title text-accent text-2xl mb-6 tracking-[0.2em]">LOGIN</h2>

      <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-slate-400 text-xs uppercase tracking-widest font-mono">Username</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="bg-surface-3 border border-white/10 focus:border-accent rounded px-4 py-2.5
                       text-white font-mono outline-none transition-colors"
            placeholder="your_username"
            autoComplete="username"
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-slate-400 text-xs uppercase tracking-widest font-mono">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="bg-surface-3 border border-white/10 focus:border-accent rounded px-4 py-2.5
                       text-white font-mono outline-none transition-colors"
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
        </div>

        {error && (
          <div className="bg-red-500/20 border border-red-500/50 rounded px-3 py-2 text-red-400 text-sm">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? 'Logging in...' : 'Enter Game'}
        </button>
      </form>

      <div className="mt-4 text-slate-500 text-sm">
        No account?{' '}
        <button
          onClick={onSwitchToRegister}
          className="text-accent hover:text-accent-dark transition-colors underline"
        >
          Register
        </button>
      </div>
    </div>
  );
}
