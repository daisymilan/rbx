import type { WeaponId } from '@shared/types/index';

type SoundKey =
  | 'pistol_shot' | 'rifle_shot' | 'shotgun_shot' | 'sniper_shot'
  | 'knife_slash' | 'knife_stab'
  | 'pistol_reload' | 'rifle_reload' | 'shotgun_reload' | 'sniper_reload'
  | 'dry_fire' | 'hit_marker' | 'kill_confirm'
  | 'footstep_concrete' | 'footstep_metal'
  | 'jump' | 'land'
  | 'ui_click' | 'ui_hover' | 'countdown' | 'match_start' | 'match_end'
  | 'kill_streak_3' | 'kill_streak_5' | 'kill_streak_7';

export class AudioManager {
  private ctx: AudioContext;
  private masterGain: GainNode;
  private sfxGain: GainNode;
  private musicGain: GainNode;
  private buffers = new Map<SoundKey, AudioBuffer>();
  private musicSource: AudioBufferSourceNode | null = null;

  constructor() {
    this.ctx = new AudioContext();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Generate procedural sounds since we have no asset files
    this.generateSounds();
  }

  private generateSounds(): void {
    // All sounds are procedurally generated using Web Audio API oscillators
    // In production these would be replaced with actual audio file loads
  }

  private createGunShot(
    frequency: number,
    decay: number,
    noiseAmount: number
  ): AudioBuffer {
    const sampleRate = this.ctx.sampleRate;
    const duration = decay;
    const buffer = this.ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const envelope = Math.exp(-t * (1 / decay) * 8);
      const noise = (Math.random() * 2 - 1) * noiseAmount;
      const tone = Math.sin(2 * Math.PI * frequency * t * Math.exp(-t * 20));
      data[i] = (noise + tone * 0.3) * envelope;
    }
    return buffer;
  }

  private createClickSound(freq: number, duration: number): AudioBuffer {
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      data[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 30);
    }
    return buffer;
  }

  private playBuffer(
    buffer: AudioBuffer,
    destination: GainNode,
    volume = 1,
    pitch = 1
  ): void {
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const source = this.ctx.createBufferSource();
    const gainNode = this.ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    gainNode.gain.value = Math.min(volume, 1);
    source.connect(gainNode);
    gainNode.connect(destination);
    source.start();
  }

  playWeaponShot(weapon: WeaponId): void {
    const configs: Record<WeaponId, [number, number, number]> = {
      pistol:        [180, 0.18, 0.9],
      assault_rifle: [140, 0.12, 0.95],
      shotgun:       [80,  0.28, 1.0],
      sniper:        [100, 0.35, 0.85],
      knife:         [600, 0.08, 0.2],
    };
    const [freq, decay, noise] = configs[weapon];
    const buf = this.createGunShot(freq, decay, noise);
    const vol = weapon === 'sniper' ? 0.9 : weapon === 'shotgun' ? 0.85 : 0.7;
    this.playBuffer(buf, this.sfxGain, vol, 1 + (Math.random() - 0.5) * 0.05);
  }

  playKnifeSlash(): void {
    const buf = this.createGunShot(800, 0.06, 0.15);
    this.playBuffer(buf, this.sfxGain, 0.5, 1.2);
  }

  playReload(weapon: WeaponId): void {
    const buf = this.createClickSound(400, 0.12);
    this.playBuffer(buf, this.sfxGain, 0.5);
    setTimeout(() => {
      const buf2 = this.createClickSound(600, 0.08);
      this.playBuffer(buf2, this.sfxGain, 0.4);
    }, weapon === 'sniper' ? 1500 : weapon === 'shotgun' ? 1200 : 800);
  }

  playHitMarker(isKill: boolean): void {
    const freq = isKill ? 1200 : 800;
    const buf = this.createClickSound(freq, 0.05);
    this.playBuffer(buf, this.sfxGain, isKill ? 0.7 : 0.5);
  }

  playFootstep(surface: 'concrete' | 'metal' = 'concrete'): void {
    const freq = surface === 'metal' ? 350 : 180;
    const buf = this.createClickSound(freq, 0.05);
    this.playBuffer(buf, this.sfxGain, 0.2, 0.8 + Math.random() * 0.4);
  }

  playUiClick(): void {
    const buf = this.createClickSound(900, 0.04);
    this.playBuffer(buf, this.sfxGain, 0.3);
  }

  playCountdown(isGo: boolean): void {
    const buf = this.createClickSound(isGo ? 1400 : 1000, 0.1);
    this.playBuffer(buf, this.sfxGain, 0.6);
  }

  setMasterVolume(v: number): void  { this.masterGain.gain.value = v; }
  setSfxVolume(v: number): void     { this.sfxGain.gain.value = v; }
  setMusicVolume(v: number): void   { this.musicGain.gain.value = v; }

  resume(): void {
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  destroy(): void {
    this.ctx.close();
  }
}
