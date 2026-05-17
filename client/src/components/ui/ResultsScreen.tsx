import React from 'react';
import { useGameStore } from '../../store/gameStore';
import { useAuthStore } from '../../store/authStore';

interface Props {
  onReturn(): void;
}

export default function ResultsScreen({ onReturn }: Props) {
  const { matchState, myPlayerId } = useGameStore();
  const { fetchMe } = useAuthStore();

  React.useEffect(() => {
    // Refresh player stats after match
    fetchMe();
  }, []);

  if (!matchState) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-surface z-50">
        <button onClick={onReturn} className="btn-primary">Return to Menu</button>
      </div>
    );
  }

  const players = Object.values(matchState.players);
  const stats = matchState.playerStats;

  const sorted = players.slice().sort((a, b) => {
    return (stats[b.id]?.score ?? 0) - (stats[a.id]?.score ?? 0);
  });

  const myStats = myPlayerId ? stats[myPlayerId] : null;
  const winner = sorted[0];
  const isWinner = winner?.id === myPlayerId;

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-surface/98 z-50 overflow-y-auto py-8">
      {/* Win/Loss banner */}
      <div className="text-center mb-8">
        <div className={`game-title font-black text-6xl mb-2 ${isWinner ? 'text-accent' : 'text-slate-400'}`}>
          {isWinner ? '🏆 VICTORY!' : '💀 DEFEAT'}
        </div>
        <div className="text-slate-400 text-sm font-mono uppercase tracking-widest">
          {matchState.config.mode.replace('_', ' ')} · {matchState.config.map}
        </div>
      </div>

      {/* My stats */}
      {myStats && (
        <div className="panel px-8 py-4 mb-6 grid grid-cols-4 gap-6 text-center">
          {[
            ['Kills', myStats.kills, 'text-green-400'],
            ['Deaths', myStats.deaths, 'text-red-400'],
            ['Assists', myStats.assists, 'text-yellow-400'],
            ['Score', myStats.score, 'text-accent'],
          ].map(([label, val, color]) => (
            <div key={String(label)}>
              <div className={`font-game font-black text-3xl ${color}`}>{val}</div>
              <div className="text-slate-500 text-xs font-mono uppercase">{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Full leaderboard */}
      <div className="panel p-4 w-full max-w-xl mb-6">
        <div className="grid grid-cols-6 gap-2 text-xs text-slate-500 font-mono uppercase mb-2 px-2">
          <span>#</span>
          <span className="col-span-2">Player</span>
          <span className="text-center">K</span>
          <span className="text-center">D</span>
          <span className="text-center">Score</span>
        </div>
        {sorted.map((p, i) => {
          const s = stats[p.id];
          const isMe = p.id === myPlayerId;
          return (
            <div
              key={p.id}
              className={`grid grid-cols-6 gap-2 px-2 py-1.5 rounded mb-1 text-sm font-game
                ${isMe ? 'bg-accent/20 border border-accent/40' : 'bg-white/5'}`}
            >
              <span className={`font-bold ${i === 0 ? 'text-yellow-400' : 'text-slate-400'}`}>{i + 1}</span>
              <span className="col-span-2 text-white truncate">
                {p.id.slice(0, 12)}{isMe && ' (you)'}
              </span>
              <span className="text-center text-green-400 font-bold">{s?.kills ?? 0}</span>
              <span className="text-center text-red-400">{s?.deaths ?? 0}</span>
              <span className="text-center text-accent font-bold">{s?.score ?? 0}</span>
            </div>
          );
        })}
      </div>

      <button onClick={onReturn} className="btn-primary text-lg px-12">
        Return to Menu
      </button>
    </div>
  );
}
