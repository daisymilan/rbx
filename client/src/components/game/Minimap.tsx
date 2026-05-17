import React from 'react';
import { useGameStore } from '../../store/gameStore';

const MAP_SIZE = 100;
const SCALE = 2.5; // world units to minimap px

export default function Minimap() {
  const { matchState, myPlayerId } = useGameStore();
  if (!matchState) return null;

  const mySnap = myPlayerId ? matchState.players[myPlayerId] : null;

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
      <div
        className="relative border border-white/10 bg-black/50 rounded overflow-hidden"
        style={{ width: MAP_SIZE, height: MAP_SIZE }}
      >
        {Object.values(matchState.players).map((p) => {
          const isMe = p.id === myPlayerId;
          const x = MAP_SIZE / 2 + p.position.x / SCALE;
          const z = MAP_SIZE / 2 + p.position.z / SCALE;
          const team = matchState.playerTeams[p.id];
          const color = isMe ? '#00ff88' : team === 'red' ? '#ef4444' : '#3b82f6';

          if (p.state !== 'alive') return null;

          return (
            <div
              key={p.id}
              className="absolute rounded-full"
              style={{
                width: isMe ? 8 : 6,
                height: isMe ? 8 : 6,
                background: color,
                left: Math.max(0, Math.min(MAP_SIZE - 8, x - (isMe ? 4 : 3))),
                top:  Math.max(0, Math.min(MAP_SIZE - 8, z - (isMe ? 4 : 3))),
                boxShadow: isMe ? `0 0 6px ${color}` : 'none',
                transform: isMe ? `rotate(${mySnap?.yaw ?? 0}rad)` : 'none',
              }}
            />
          );
        })}
        {/* Compass rose */}
        <div className="absolute top-0.5 left-1/2 -translate-x-1/2 text-white/30 text-[8px] font-mono">N</div>
        <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-white/30 text-[8px] font-mono">S</div>
      </div>
    </div>
  );
}
