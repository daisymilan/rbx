import React from 'react';
import { useGameStore } from '../../store/gameStore';

export default function Scoreboard() {
  const { matchState, myPlayerId, showScoreboard } = useGameStore();
  if (!matchState || !showScoreboard) return null;

  const players = Object.values(matchState.players);
  const stats = matchState.playerStats;

  const sorted = players.slice().sort((a, b) => {
    const sa = stats[a.id]?.score ?? 0;
    const sb = stats[b.id]?.score ?? 0;
    return sb - sa;
  });

  return (
    <div className="fixed inset-0 flex items-center justify-center z-40 pointer-events-none">
      <div className="panel p-4 w-[600px] max-w-[95vw] bg-black/85 backdrop-blur-sm">
        <h2 className="game-title text-accent text-xl text-center mb-4 tracking-widest">
          SCOREBOARD
        </h2>

        <div className="grid grid-cols-6 gap-2 text-xs text-slate-400 font-mono uppercase mb-2 px-2">
          <span className="col-span-2">Player</span>
          <span className="text-center">K</span>
          <span className="text-center">D</span>
          <span className="text-center">A</span>
          <span className="text-center">Score</span>
        </div>

        <div className="flex flex-col gap-1">
          {sorted.map((p, i) => {
            const s = stats[p.id];
            const isMe = p.id === myPlayerId;
            const team = matchState.playerTeams[p.id];
            const teamColor = team === 'red' ? 'text-red-400' : team === 'blue' ? 'text-blue-400' : 'text-slate-300';

            return (
              <div
                key={p.id}
                className={`grid grid-cols-6 gap-2 px-2 py-1.5 rounded text-sm font-game
                  ${isMe ? 'bg-accent/20 border border-accent/40' : 'bg-white/5'}`}
              >
                <div className="col-span-2 flex items-center gap-2 truncate">
                  <span className="text-slate-500 text-xs w-4">{i + 1}</span>
                  <span className={`font-semibold truncate ${teamColor}`}>{p.id.slice(0, 8)}</span>
                  {isMe && <span className="text-accent text-xs">(you)</span>}
                </div>
                <span className="text-center font-bold text-green-400">{s?.kills ?? 0}</span>
                <span className="text-center text-red-400">{s?.deaths ?? 0}</span>
                <span className="text-center text-yellow-400">{s?.assists ?? 0}</span>
                <span className="text-center text-accent font-bold">{s?.score ?? 0}</span>
              </div>
            );
          })}
        </div>

        {matchState.config.mode === 'tdm' && (
          <div className="flex justify-center gap-8 mt-4 pt-3 border-t border-white/10">
            <div className="text-center">
              <div className="text-red-400 font-game font-black text-3xl">{matchState.redScore}</div>
              <div className="text-red-400/70 text-xs uppercase">Red Team</div>
            </div>
            <div className="text-slate-600 font-bold text-2xl self-center">—</div>
            <div className="text-center">
              <div className="text-blue-400 font-game font-black text-3xl">{matchState.blueScore}</div>
              <div className="text-blue-400/70 text-xs uppercase">Blue Team</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
