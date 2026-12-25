import * as THREE from 'three';

const VOICE_FILES = [
  { url: 'audio/haydin_1.mp3', text: 'Haydin yöğmiyiciler!' },
  { url: 'audio/haydin_2.mp3', text: 'Haydin yöğmiyiciler! Fındık dağı eriyecek bugün!' },
  { url: 'audio/haydin_3.mp3', text: 'Ha gayret uşaklar, haydin yöğmiyiciler!' },
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxVolume = 0.75;
  private voiceEnabled = true;
  private voiceBuffers: (AudioBuffer | null)[] = [null, null, null];
  private loadingVoices = false;
  private lastCrackTime = 0;
  private lastPourTime = 0;
  private activeVoiceIdx = 0;
  private foremanPanner: PannerNode | null = null;
  private foremanPos = new THREE.Vector3(0, 1.7, 9.5);
  private ambientStarted = false;

  public setSettings(sfxVolume: number, voiceEnabled: boolean): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.voiceEnabled = voiceEnabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.sfxVolume;
      this.masterGain.connect(this.ctx.destination);

      this.foremanPanner = this.ctx.createPanner();
      this.foremanPanner.panningModel = 'HRTF';
      this.foremanPanner.distanceModel = 'inverse';
      this.foremanPanner.refDistance = 5.5;
      this.foremanPanner.maxDistance = 55;
      this.foremanPanner.rolloffFactor = 1.05;
      this.foremanPanner.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingVoices) {
      this.loadingVoices = true;
      this.preloadVoices();
    }
    if (!this.ambientStarted) {
      this.ambientStarted = true;
      this.startAmbientBreeze();
    }
  }

  private async preloadVoices(): Promise<void> {
    if (!this.ctx) return;
    await Promise.all(
      VOICE_FILES.map(async (item, idx) => {
        try {
          const res = await fetch(item.url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          this.voiceBuffers[idx] = await this.ctx!.decodeAudioData(arr);
        } catch {
          this.voiceBuffers[idx] = null;
        }
      })
    );
  }

  public updateListener(cam: THREE.Camera, foremanWorldPos: THREE.Vector3): void {
    this.foremanPos.copy(foremanWorldPos);
    if (!this.ctx || this.ctx.state !== 'running') return;
    const l = this.ctx.listener;
    const p = cam.position;
    if (l.positionX) {
      l.positionX.value = p.x;
      l.positionY.value = p.y;
      l.positionZ.value = p.z;
    } else {
      l.setPosition(p.x, p.y, p.z);
    }
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    if (l.forwardX) {
      l.forwardX.value = fwd.x;
      l.forwardY.value = fwd.y;
      l.forwardZ.value = fwd.z;
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    } else {
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
    if (this.foremanPanner) {
      if (this.foremanPanner.positionX) {
        this.foremanPanner.positionX.value = this.foremanPos.x;
        this.foremanPanner.positionY.value = this.foremanPos.y;
        this.foremanPanner.positionZ.value = this.foremanPos.z;
      } else {
        this.foremanPanner.setPosition(this.foremanPos.x, this.foremanPos.y, this.foremanPos.z);
      }
    }
  }

  /** Play directional "Haydin yöğmiyiciler!" shout from Çavuş Dayı's 3D position. Returns spoken text. */
  public playForemanShout(force = false): string {
    const idx = this.activeVoiceIdx % VOICE_FILES.length;
    this.activeVoiceIdx++;
    const clip = VOICE_FILES[idx];

    if (!this.voiceEnabled && !force) return clip.text;
    this.unlock();

    const buf = this.voiceBuffers[idx] ?? this.voiceBuffers[0];
    if (this.ctx && buf && this.foremanPanner) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0.45, Math.min(1.0, this.sfxVolume + 0.2));
      src.connect(gain);
      gain.connect(this.foremanPanner);
      src.start();
      return clip.text;
    }

    // Fallback to browser Turkish TTS if audio buffer wasn't loaded
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clip.text);
        u.lang = 'tr-TR';
        u.rate = 1.05;
        u.pitch = 0.88;
        u.volume = Math.max(0.4, this.sfxVolume);
        window.speechSynthesis.speak(u);
      } catch {
        // silent fail
      }
    }
    return clip.text;
  }

  private startAmbientBreeze(): void {
    if (!this.ctx || !this.masterGain) return;
    const len = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.0;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
  }

  /** Crisp woody hazelnut shell crack */
  public playCrack(heavy = false): void {
    if (!this.ctx || !this.masterGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCrackTime < 0.045) return;
    this.lastCrackTime = now;

    // 1. Woody impact thud
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = heavy ? 115 + Math.random() * 25 : 195 + Math.random() * 55;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (heavy ? 0.14 : 0.08));
    oGain.gain.setValueAtTime(heavy ? 0.38 : 0.22, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.15 : 0.09));
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    // 2. Shell snap transient noise burst
    const nLen = Math.floor(this.ctx.sampleRate * 0.055);
    const nBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      const env = Math.pow(1 - i / nLen, 2.8);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = nBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = heavy ? 1200 + Math.random() * 500 : 1900 + Math.random() * 700;
    bp.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.value = heavy ? 0.42 : 0.34;
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now + 0.006);
  }

  /** Dry cascading hazelnut scoop / pour rustle */
  public playScoop(): void {
    if (!this.ctx || !this.masterGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPourTime < 0.09) return;
    this.lastPourTime = now;

    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.022;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 + Math.random() * 440, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.035);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.042);
    }
  }

  /** Cash register / coin chime on sale */
  public playSell(): void {
    if (!this.ctx || !this.masterGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 880, 1174.66];
    notes.forEach((freq, i) => {
      const t = now + i * 0.06;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Solid placement thud */
  public playPlace(): void {
    if (!this.ctx || !this.masterGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** Power tool rumble burst */
  public playPowerTick(pitch = 1.0): void {
    if (!this.ctx || !this.masterGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCrackTime < 0.055) return;
    this.lastCrackTime = now;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92 * pitch + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(46 * pitch, now + 0.055);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600 * pitch;
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playAchievement(): void {
    if (!this.ctx || !this.masterGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const t = now + i * 0.085;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
}
