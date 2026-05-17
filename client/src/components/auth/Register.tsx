import React, { useState } from 'react';
import { useAuthStore } from '../../store/authStore';

interface Props {
  onSwitchToLogin(): void;
}

export default function Register({ onSwitchToLogin }: Props) {
  const { register, isLoading, error, clearError } = useAuthStore();
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' });
  const [localError, setLocalError] = useState('');

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError('');

    if (form.password !== form.confirm) {
      setLocalError('Passwords do not match');
      return;
    }
    if (form.password.length < 6) {
      setLocalError('Password must be at least 6 characters');
      return;
    }

    try {
      await register(form.username.trim(), form.email.trim().toLowerCase(), form.password);
    } catch {}
  };

  const displayError = localError || error;

  return (
    <div className="flex flex-col items-center w-full max-w-sm">
      <h2 className="game-title text-accent text-2xl mb-6 tracking-[0.2em]">CREATE ACCOUNT</h2>

      <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
        {(['username', 'email', 'password', 'confirm'] as const).map((field) => (
          <div key={field} className="flex flex-col gap-1">
            <label className="text-slate-400 text-xs uppercase tracking-widest font-mono">
              {field === 'confirm' ? 'Confirm Password' : field}
            </label>
            <input
              type={field === 'password' || field === 'confirm' ? 'password' : field === 'email' ? 'email' : 'text'}
              value={form[field]}
              onChange={set(field)}
              className="bg-surface-3 border border-white/10 focus:border-accent rounded px-4 py-2.5
                         text-white font-mono outline-none transition-colors"
              required
            />
          </div>
        ))}

        {displayError && (
          <div className="bg-red-500/20 border border-red-500/50 rounded px-3 py-2 text-red-400 text-sm">
            {displayError}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? 'Creating...' : 'Create Account'}
        </button>
      </form>

      <div className="mt-4 text-slate-500 text-sm">
        Already have one?{' '}
        <button
          onClick={onSwitchToLogin}
          className="text-accent hover:text-accent-dark transition-colors underline"
        >
          Login
        </button>
      </div>
    </div>
  );
}
