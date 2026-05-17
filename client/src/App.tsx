import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useAuthStore } from './store/authStore';
import { useGameStore } from './store/gameStore';
import { GameEngine } from './game/GameEngine';
import MainMenu from './components/menu/MainMenu';
import Lobby from './components/menu/Lobby';
import HUD from './components/game/HUD';
import Scoreboard from './components/game/Scoreboard';
import LoadingScreen from './components/ui/LoadingScreen';
import ResultsScreen from './components/ui/ResultsScreen';

export default function App() {
  const { token, player } = useAuthStore();
  const { screen, setScreen, resetMatch } = useGameStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [loadingMsg, setLoadingMsg] = useState('Connecting...');
  const [chatInput, setChatInput] = useState('');
  const [showChat, setShowChat] = useState(false);
  const [chatLog, setChatLog] = useState<{ from: string; msg: string }[]>([]);
  const [isPointerLocked, setIsPointerLocked] = useState(false);

  // Initialize game engine when canvas is ready
  const initEngine = useCallback(async (mode: string, map: string) => {
    if (!canvasRef.current || !token || !player) return;
    setScreen('loading');
    setLoadingMsg('Connecting to server...');

    try {
      const engine = new GameEngine({
        canvas: canvasRef.current,
        token,
        serverUrl: import.meta.env.VITE_SERVER_URL || window.location.origin,
        myDbId: player.id,
        username: player.username,
      });

      engineRef.current = engine;
      await engine.init();
      setLoadingMsg('Loading map...');

      const net = engine.getNetwork();

      net.onLobbyState = (state) => {
        useGameStore.getState().setLobbyState(state);
        if (screen !== 'lobby') setScreen('lobby');
      };

      net.onMatchStart = (data) => {
        engine.loadMap(data.config?.map ?? map);
        engine.startLoop();
        setScreen('game');
      };

      net.onMatchEnd = () => {
        setScreen('results');
      };

      // Chat
      (engine.getNetwork() as any).socket?.on?.('chat:message', (data: any) => {
        setChatLog((prev) => [...prev.slice(-49), { from: data.from, msg: data.message }]);
      });

      // Quick join
      net.quickJoin(mode, map);
      setScreen('lobby');

    } catch (err) {
      console.error('[App] Engine init failed:', err);
      setScreen('menu');
    }
  }, [token, player]);

  // Handle pointer lock change
  useEffect(() => {
    const handler = () => {
      setIsPointerLocked(document.pointerLockElement !== null);
    };
    document.addEventListener('pointerlockchange', handler);
    return () => document.removeEventListener('pointerlockchange', handler);
  }, []);

  // Click to lock pointer during game
  const handleCanvasClick = useCallback(() => {
    if (screen === 'game' && !isPointerLocked && engineRef.current) {
      engineRef.current.lockPointer();
    }
  }, [screen, isPointerLocked]);

  // Escape to unlock
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && screen === 'game') {
        engineRef.current?.unlockPointer();
      }
      if (e.code === 'Enter') {
        if (screen === 'game' && !showChat) {
          setShowChat(true);
          engineRef.current?.unlockPointer();
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [screen, showChat]);

  const handleReturn = useCallback(() => {
    engineRef.current?.dispose();
    engineRef.current = null;
    resetMatch();
    setScreen('menu');
  }, []);

  const sendChat = useCallback(() => {
    if (!chatInput.trim()) return;
    engineRef.current?.getNetwork().sendChat(chatInput.trim());
    setChatLog((prev) => [...prev.slice(-49), { from: 'You', msg: chatInput.trim() }]);
    setChatInput('');
    setShowChat(false);
    engineRef.current?.lockPointer();
  }, [chatInput]);

  return (
    <div className="w-full h-full relative overflow-hidden">
      {/* Three.js canvas — always in DOM so engine can attach */}
      <canvas
        ref={canvasRef}
        className="w-full h-full absolute inset-0"
        style={{ display: screen === 'game' ? 'block' : 'none' }}
        onClick={handleCanvasClick}
      />

      {/* Pointer lock overlay */}
      {screen === 'game' && !isPointerLocked && (
        <div
          className="absolute inset-0 flex items-center justify-center bg-black/60 z-30 cursor-pointer"
          onClick={handleCanvasClick}
        >
          <div className="text-center">
            <div className="text-white font-game font-bold text-2xl mb-2">Click to Play</div>
            <div className="text-slate-400 text-sm font-mono">Press ESC to release mouse</div>
          </div>
        </div>
      )}

      {/* In-game HUD */}
      {screen === 'game' && isPointerLocked && <HUD />}
      {screen === 'game' && <Scoreboard />}

      {/* Chat box */}
      {screen === 'game' && (
        <div className="absolute bottom-28 left-4 z-40 w-72">
          {/* Chat log */}
          <div className="flex flex-col gap-0.5 mb-1 max-h-32 overflow-hidden">
            {chatLog.slice(-6).map((m, i) => (
              <div key={i} className="bg-black/50 px-2 py-0.5 rounded text-xs font-mono">
                <span className="text-accent">{m.from}:</span>{' '}
                <span className="text-white">{m.msg}</span>
              </div>
            ))}
          </div>
          {showChat && (
            <div className="flex gap-2">
              <input
                autoFocus
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') sendChat(); if (e.key === 'Escape') setShowChat(false); }}
                className="flex-1 bg-black/70 border border-white/20 rounded px-3 py-1 text-white text-xs font-mono outline-none"
                placeholder="Type message..."
                maxLength={200}
              />
              <button onClick={sendChat} className="btn-primary text-xs px-3">Send</button>
            </div>
          )}
        </div>
      )}

      {/* Screens */}
      {screen === 'menu'    && <MainMenu onPlay={initEngine} />}
      {screen === 'loading' && <LoadingScreen message={loadingMsg} />}
      {screen === 'lobby'   && (
        <Lobby
          onReady={() => engineRef.current?.getNetwork().readyUp()}
          onLeave={handleReturn}
        />
      )}
      {screen === 'results' && <ResultsScreen onReturn={handleReturn} />}
    </div>
  );
}
