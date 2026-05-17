import React from 'react';
import { useGameStore } from '../../store/gameStore';
import type { LobbyPlayer } from '@shared/types/index';

interface Props {
  onReady(): void;
  onLeave(): void;
}

export default function Lobby({ onReady, onLeave }: Props) {
  const { lobbyState } = useGameStore();
  if (!lobbyState) return null;

  const me = lobbyState.players.find((p) => p.isHost);  // simplification
  const allReady = lobbyState.players.length >= 2 && lobbyState.players.every((p) => p.isReady);

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-surface/95 z-50">
      <div className="panel p-6 w-full max-w-lg">
        <div className="flex items-center justify-between mb-6">
          <h2 className="game-title text-accent text-xl tracking-widest">LOBBY</h2>
          <div className="text-slate-400 text-xs font-mono">
            {lobbyState.config.mode.toUpperCase()} · {lobbyState.config.map.toUpperCase()}
          </div>
        </div>

        {/* Countdown */}
        {lobbyState.phase === 'countdown' && (
          <div className="text-center mb-4">
            <div className="text-accent font-game font-black text-5xl animate-pulse">
              {lobbyState.countdown}
            </div>
            <div className="text-slate-400 text-xs font-mono uppercase tracking-widest">Starting in...</div>
          </div>
        )}

        {/* Player list */}
        <div className="flex flex-col gap-2 mb-6">
          {lobbyState.players.map((p) => (
            <PlayerRow key={p.id} player={p} />
          ))}
          {/* Empty slots */}
          {Array.from({ length: Math.max(0, lobbyState.config.maxPlayers - lobbyState.players.length) })
            .slice(0, 4)
            .map((_, i) => (
              <div key={i} className="bg-white/3 border border-white/5 rounded px-4 py-2.5 text-slate-600 text-sm font-mono italic">
                Waiting for player...
              </div>
            ))}
        </div>

        {/* Config */}
        <div className="grid grid-cols-3 gap-3 mb-6 text-center text-xs font-mono">
          <div className="bg-white/5 rounded p-2">
            <div className="text-slate-400 uppercase mb-1">Score Limit</div>
            <div className="text-white font-bold">{lobbyState.config.scoreLimit}</div>
          </div>
          <div className="bg-white/5 rounded p-2">
            <div className="text-slate-400 uppercase mb-1">Time Limit</div>
            <div className="text-white font-bold">{Math.floor(lobbyState.config.timeLimit / 60)}m</div>
          </div>
          <div className="bg-white/5 rounded p-2">
            <div className="text-slate-400 uppercase mb-1">Max Players</div>
            <div className="text-white font-bold">{lobbyState.config.maxPlayers}</div>
          </div>
        </div>

        <div className="flex gap-3">
          <button onClick={onLeave} className="btn-secondary flex-1">Leave</button>
          <button onClick={onReady} className="btn-primary flex-1">
            {allReady ? '⚡ All Ready!' : 'Ready Up'}
          </button>
        </div>

        <p className="text-slate-600 text-xs font-mono text-center mt-3">
          {lobbyState.players.filter((p) => p.isReady).length}/{lobbyState.players.length} ready
        </p>
      </div>
    </div>
  );
}

function PlayerRow({ player }: { player: LobbyPlayer }) {
  const teamColor = player.team === 'red' ? 'text-red-400' : player.team === 'blue' ? 'text-blue-400' : 'text-slate-300';
  return (
    <div
      className={`flex items-center gap-3 rounded px-4 py-2.5 border transition-colors
        ${player.isReady ? 'bg-green-500/10 border-green-500/30' : 'bg-white/5 border-white/5'}`}
    >
      <div className={`w-2 h-2 rounded-full ${player.isReady ? 'bg-green-400' : 'bg-slate-600'}`} />
      <span className={`flex-1 font-game font-semibold ${teamColor}`}>{player.username}</span>
      <span className="text-slate-500 text-xs font-mono">Lv.{player.level}</span>
      {player.isHost && <span className="text-accent text-xs font-mono uppercase">HOST</span>}
      <span className="text-slate-600 text-xs font-mono">{player.ping}ms</span>
      <span className={`text-xs font-mono uppercase ${player.isReady ? 'text-green-400' : 'text-slate-600'}`}>
        {player.isReady ? 'READY' : 'NOT READY'}
      </span>
    </div>
  );
}
