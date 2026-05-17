import React from 'react';

interface Props {
  message?: string;
  progress?: number;
}

export default function LoadingScreen({ message = 'Loading...', progress }: Props) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-surface z-50">
      <div className="mb-8">
        <h1 className="game-title text-white text-4xl font-black tracking-[0.3em]">
          BLADE<span className="text-accent">RUNNER</span>
        </h1>
      </div>

      <div className="flex flex-col items-center gap-4">
        {/* Spinner */}
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 border-2 border-accent/20 rounded-full" />
          <div
            className="absolute inset-0 border-2 border-transparent border-t-accent rounded-full animate-spin"
          />
        </div>

        {progress !== undefined && (
          <div className="w-64 h-1 bg-surface-3 rounded-full overflow-hidden">
            <div
              className="h-full bg-accent rounded-full transition-all duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}

        <p className="text-slate-500 font-mono text-sm tracking-widest uppercase animate-pulse">
          {message}
        </p>
      </div>
    </div>
  );
}
