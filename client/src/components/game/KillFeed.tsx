import React from 'react';
import { useGameStore } from '../../store/gameStore';

const WEAPON_ICON: Record<string, string> = {
  knife:         '🔪',
  pistol:        '🔫',
  assault_rifle: '⚙️',
  shotgun:       '💥',
  sniper:        '🎯',
};

export default function KillFeed() {
  const { killFeed } = useGameStore();

  return (
    <div className="fixed top-16 right-3 flex flex-col gap-1 z-20 pointer-events-none min-w-[220px]">
      {killFeed.map((e, i) => (
        <div
          key={`${e.killerId}-${e.timestamp}`}
          className="flex items-center gap-2 bg-black/60 px-3 py-1 rounded text-sm font-game
                     border border-white/5 animate-slide-up"
          style={{ opacity: 1 - i * 0.15 }}
        >
          <span className="text-accent font-semibold truncate max-w-[80px]">{e.killerName}</span>
          <span className="text-base">{WEAPON_ICON[e.weapon] ?? '🔫'}</span>
          {e.isHeadshot && <span className="text-yellow-400 text-xs">HS</span>}
          <span className="text-slate-300 font-semibold truncate max-w-[80px]">{e.victimName}</span>
        </div>
      ))}
    </div>
  );
}
