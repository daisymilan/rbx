import React, { useState } from 'react';
import { useSettingsStore } from '../../store/settingsStore';

type Tab = 'gameplay' | 'audio' | 'graphics' | 'bindings';

interface Props {
  onBack(): void;
}

export default function Settings({ onBack }: Props) {
  const [tab, setTab] = useState<Tab>('gameplay');
  const s = useSettingsStore();

  const tabs: Tab[] = ['gameplay', 'audio', 'graphics', 'bindings'];

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-surface/98 z-50 overflow-y-auto py-8">
      <div className="panel p-6 w-full max-w-2xl">
        <div className="flex items-center justify-between mb-6">
          <h2 className="game-title text-accent text-xl tracking-widest">SETTINGS</h2>
          <button onClick={onBack} className="btn-secondary text-sm">← Back</button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-surface-3 rounded p-1">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-1.5 rounded text-xs font-game font-semibold uppercase tracking-wider transition-colors
                ${tab === t ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'}`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === 'gameplay' && (
          <div className="flex flex-col gap-4">
            <SliderRow
              label="Mouse Sensitivity"
              value={s.mouseSensitivity * 1000}
              min={0.5} max={10} step={0.1}
              display={(v) => (v / 1000 * 1000).toFixed(1)}
              onChange={(v) => s.setSensitivity(v / 1000)}
            />
            <SliderRow
              label="Field of View"
              value={s.fov}
              min={60} max={110} step={1}
              display={(v) => `${v}°`}
              onChange={s.setFov}
            />
            <ToggleRow label="Show FPS Counter" value={s.showFps} onChange={s.setShowFps} />
            <ToggleRow label="Show Hit Markers" value={s.showHitMarkers} onChange={s.setShowHitMarkers} />
            <SelectRow
              label="Crosshair Style"
              value={s.crosshairStyle}
              options={['dot', 'cross', 'circle', 'none']}
              onChange={s.setCrosshairStyle as any}
            />
            <SliderRow
              label="Crosshair Size"
              value={s.crosshairSize}
              min={4} max={24} step={1}
              display={(v) => String(v)}
              onChange={s.setCrosshairSize}
            />
            <ColorRow
              label="Crosshair Color"
              value={s.crosshairColor}
              onChange={s.setCrosshairColor}
            />
          </div>
        )}

        {tab === 'audio' && (
          <div className="flex flex-col gap-4">
            <SliderRow
              label="Master Volume"
              value={s.masterVolume * 100}
              min={0} max={100} step={1}
              display={(v) => `${v}%`}
              onChange={(v) => s.setMasterVolume(v / 100)}
            />
            <SliderRow
              label="SFX Volume"
              value={s.sfxVolume * 100}
              min={0} max={100} step={1}
              display={(v) => `${v}%`}
              onChange={(v) => s.setSfxVolume(v / 100)}
            />
            <SliderRow
              label="Music Volume"
              value={s.musicVolume * 100}
              min={0} max={100} step={1}
              display={(v) => `${v}%`}
              onChange={(v) => s.setMusicVolume(v / 100)}
            />
          </div>
        )}

        {tab === 'graphics' && (
          <div className="flex flex-col gap-4">
            <ToggleRow label="Motion Blur" value={s.motionBlur} onChange={s.setMotionBlur} />
            <ToggleRow label="Bloom Effect" value={s.bloom} onChange={s.setBloom} />
            <div className="text-slate-500 text-xs font-mono mt-2">
              Restart required for some graphics changes to take effect.
            </div>
          </div>
        )}

        {tab === 'bindings' && (
          <div className="flex flex-col gap-2">
            {Object.entries(s.bindings).map(([key, value]) => (
              <BindingRow
                key={key}
                action={key}
                binding={value}
                onChange={(v) => s.setBinding(key as any, v)}
              />
            ))}
            <button onClick={s.resetBindings} className="btn-secondary mt-4 text-sm">
              Reset to Defaults
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SliderRow({ label, value, min, max, step, display, onChange }: {
  label: string;
  value: number;
  min: number; max: number; step: number;
  display(v: number): string;
  onChange(v: number): void;
}) {
  return (
    <div className="flex items-center gap-4">
      <label className="text-slate-300 text-sm font-game flex-1">{label}</label>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-40 accent-orange-500"
      />
      <span className="text-accent font-mono text-sm w-12 text-right">{display(value)}</span>
    </div>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange(v: boolean): void; }) {
  return (
    <div className="flex items-center justify-between">
      <label className="text-slate-300 text-sm font-game">{label}</label>
      <button
        onClick={() => onChange(!value)}
        className={`relative w-12 h-6 rounded-full transition-colors ${value ? 'bg-accent' : 'bg-surface-3'}`}
      >
        <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${value ? 'translate-x-7' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

function SelectRow({ label, value, options, onChange }: {
  label: string; value: string; options: string[]; onChange(v: string): void;
}) {
  return (
    <div className="flex items-center justify-between">
      <label className="text-slate-300 text-sm font-game">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-surface-3 border border-white/10 rounded px-3 py-1 text-white text-sm font-mono outline-none"
      >
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange(v: string): void; }) {
  return (
    <div className="flex items-center justify-between">
      <label className="text-slate-300 text-sm font-game">{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color" value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
        />
        <span className="text-accent font-mono text-sm">{value}</span>
      </div>
    </div>
  );
}

function BindingRow({ action, binding, onChange }: { action: string; binding: string; onChange(v: string): void; }) {
  const [listening, setListening] = React.useState(false);

  const startListen = () => {
    setListening(true);
    const handler = (e: KeyboardEvent) => {
      onChange(e.code);
      setListening(false);
      document.removeEventListener('keydown', handler);
    };
    document.addEventListener('keydown', handler);
  };

  const label = action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const display = binding.replace('Key', '').replace('Digit', '').replace('Left', 'L').replace('Right', 'R');

  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-300 text-sm font-game">{label}</span>
      <button
        onClick={startListen}
        className={`px-3 py-1 rounded border text-xs font-mono uppercase min-w-[80px] text-center transition-colors
          ${listening
            ? 'border-accent text-accent bg-accent/20 animate-pulse'
            : 'border-white/20 text-slate-300 hover:border-accent/50'}`}
      >
        {listening ? 'Press key...' : display}
      </button>
    </div>
  );
}
