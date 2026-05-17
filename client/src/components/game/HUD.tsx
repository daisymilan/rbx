import React, { useEffect, useRef } from 'react';
import { useGameStore } from '../../store/gameStore';
import { useSettingsStore } from '../../store/settingsStore';
import KillFeed from './KillFeed';
import Crosshair from './Crosshair';
import Minimap from './Minimap';

const WEAPON_NAMES: Record<string, string> = {
  knife: 'KNIFE',
  pistol: 'PISTOL',
  assault_rifle: 'M4A1',
  shotgun: 'SHOTGUN',
  sniper: 'SNIPER',
};

const WEAPON_ICONS: Record<string, string> = {
  knife:         '🔪',
  pistol:        '🔫',
  assault_rifle: '🔫',
  shotgun:       '🔫',
  sniper:        '🎯',
};

export default function HUD() {
  const {
    health, armor, ammo, reserveAmmo, weapon,
    isReloading, isSprinting, killStreak,
    ping, timeRemaining, hitMarkers, showHitOverlay,
    matchState, myPlayerId,
  } = useGameStore();
  const { showFps, crosshairStyle, crosshairColor, crosshairSize, showHitMarkers } = useSettingsStore();

  const gameStore = useGameStore();

  const minutes = Math.floor(timeRemaining / 60).toString().padStart(2, '0');
  const seconds = (timeRemaining % 60).toString().padStart(2, '0');

  const myStats = matchState && myPlayerId ? matchState.playerStats[myPlayerId] : null;

  return (
    <>
      {/* Hit overlay — red vignette when taking damage */}
      {showHitOverlay && <div className="hit-overlay" />}

      {/* Hit markers */}
      {showHitMarkers && hitMarkers.map((m) => (
        <HitMarkerDisplay key={m.id} isHeadshot={m.isHeadshot} isKill={m.isKill} />
      ))}

      {/* Top bar — match info */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 flex items-center gap-6 mt-3 z-20">
        <div className="panel px-4 py-1.5 flex items-center gap-4">
          <span className="text-white font-mono text-lg font-bold tracking-widest">
            {minutes}:{seconds}
          </span>
        </div>
        {matchState?.config.mode === 'tdm' && (
          <div className="panel px-4 py-1.5 flex items-center gap-3">
            <span className="text-red-400 font-bold text-lg">{matchState.redScore}</span>
            <span className="text-slate-400">—</span>
            <span className="text-blue-400 font-bold text-lg">{matchState.blueScore}</span>
          </div>
        )}
        {matchState?.config.mode === 'ffa' && myStats && (
          <div className="panel px-4 py-1.5 flex items-center gap-3">
            <span className="text-accent font-bold">{myStats.kills} / {myStats.deaths}</span>
            <span className="text-slate-400 text-xs">K/D</span>
          </div>
        )}
      </div>

      {/* Crosshair */}
      <Crosshair style={crosshairStyle} color={crosshairColor} size={crosshairSize} />

      {/* Kill feed */}
      <KillFeed />

      {/* Kill streak */}
      {killStreak >= 3 && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 streak-badge">
          <div className="text-accent font-game font-black text-2xl tracking-widest uppercase drop-shadow-lg">
            {getStreakName(killStreak)}
          </div>
        </div>
      )}

      {/* Bottom HUD */}
      <div className="fixed bottom-0 left-0 right-0 flex items-end justify-between px-6 pb-5 z-20 pointer-events-none">
        {/* Health & Armor */}
        <div className="flex flex-col gap-2 min-w-[200px]">
          {/* Health bar */}
          <div className="flex items-center gap-2">
            <div className="text-white font-game font-bold text-3xl w-12 text-right">{health}</div>
            <div className="flex-1 h-3 bg-surface-3 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-100"
                style={{
                  width: `${health}%`,
                  background: health > 50 ? '#22c55e' : health > 25 ? '#f97316' : '#ef4444',
                }}
              />
            </div>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="text-red-400">
              <path d="M12 21.593c-5.63-5.539-11-10.297-11-14.402 0-3.791 3.068-5.191 5.281-5.191 1.312 0 4.151.501 5.719 4.457 1.59-3.968 4.464-4.447 5.726-4.447 2.54 0 5.274 1.621 5.274 5.181 0 4.069-5.136 8.625-11 14.402z" fill="currentColor"/>
            </svg>
          </div>
          {/* Armor bar */}
          <div className="flex items-center gap-2">
            <div className="text-slate-400 font-mono text-sm w-12 text-right">{armor}</div>
            <div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-400 rounded-full transition-all duration-100"
                style={{ width: `${armor}%` }}
              />
            </div>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-blue-400">
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
            </svg>
          </div>
        </div>

        {/* Center — sprint / crouch indicator */}
        <div className="flex flex-col items-center gap-1">
          {isSprinting && (
            <span className="text-accent text-xs font-mono uppercase tracking-widest opacity-70">
              SPRINT
            </span>
          )}
          {isReloading && (
            <div className="flex items-center gap-2">
              <div className="w-24 h-1.5 bg-surface-3 rounded-full overflow-hidden">
                <div className="h-full bg-accent rounded-full animate-pulse" style={{ width: '60%' }} />
              </div>
              <span className="text-accent text-xs font-mono uppercase">RELOADING</span>
            </div>
          )}
        </div>

        {/* Ammo */}
        <div className="flex flex-col items-end gap-1 min-w-[180px]">
          <div className="flex items-end gap-2">
            <span className="text-white font-game font-black text-5xl leading-none">
              {weapon === 'knife' ? '∞' : ammo}
            </span>
            <span className="text-slate-400 font-mono text-lg mb-1">
              / {weapon === 'knife' ? '∞' : reserveAmmo}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-300 text-sm font-game font-semibold tracking-widest">
            <span>{WEAPON_ICONS[weapon] ?? '🔫'}</span>
            <span>{WEAPON_NAMES[weapon] ?? weapon.toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* Minimap */}
      <Minimap />

      {/* Stats (top-left) */}
      <div className="fixed top-3 left-3 flex flex-col gap-1 z-20 pointer-events-none">
        {showFps && (
          <div className="text-slate-500 font-mono text-xs">
            FPS: <span className="text-green-400">{gameStore.ping}</span>
          </div>
        )}
        <div className="text-slate-500 font-mono text-xs">
          PING: <span className={ping < 80 ? 'text-green-400' : ping < 150 ? 'text-yellow-400' : 'text-red-400'}>
            {ping}ms
          </span>
        </div>
      </div>
    </>
  );
}

function HitMarkerDisplay({ isHeadshot, isKill }: { isHeadshot: boolean; isKill: boolean }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-30">
      <svg
        width="32" height="32"
        viewBox="0 0 32 32"
        className="animate-hit-flash"
        style={{ color: isKill ? '#f97316' : isHeadshot ? '#facc15' : '#ffffff' }}
      >
        {isHeadshot || isKill ? (
          <>
            <line x1="16" y1="2"  x2="16" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
            <line x1="16" y1="20" x2="16" y2="30" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
            <line x1="2"  y1="16" x2="12" y2="16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
            <line x1="20" y1="16" x2="30" y2="16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
            <circle cx="16" cy="16" r="3" fill="currentColor"/>
          </>
        ) : (
          <>
            <line x1="16" y1="4"  x2="16" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <line x1="16" y1="20" x2="16" y2="28" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <line x1="4"  y1="16" x2="12" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <line x1="20" y1="16" x2="28" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </>
        )}
      </svg>
    </div>
  );
}

function getStreakName(streak: number): string {
  if (streak >= 15) return '⚡ UNSTOPPABLE';
  if (streak >= 10) return '💀 GODLIKE';
  if (streak >= 7)  return '🔥 DOMINATING';
  if (streak >= 5)  return '💥 RAMPAGE';
  return '🎯 KILLING SPREE';
}
