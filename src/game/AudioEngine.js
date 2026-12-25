import {
  saveCustomShoutBlob,
  loadCustomShoutBlob,
  clearCustomShoutBlob
} from './SaveSystem.js';

const SHOUT_LINES = [
  'Haydin yöğmiyiciler!',
  'Haydin yöğmiyiciler!',
  'Haydin yöğmiyiciler!',
  'Haydin yöğmiyiciler, doldurun çuvalları!',
  'Haydin yöğmiyiciler, bereketli olsun!'
];

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.voiceGain = null;
    this.ambienceGain = null;
    this.humGain = null;
    this.humOsc = null;
    this.noiseBuffer = null;

    this.customShoutBuffer = null;
    this.hasCustomShout = false;
    this.onShout = null;
    this.shoutTimer = 4.0;
    this.shoutActive = false;
    this.lastStepAt = 0;
    this.lastBirdAt = 6;

    this.mediaRecorder = null;
    this.recordingChunks = [];
    this.recordingStream = null;
    this.unlocked = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.humGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.voiceGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.humGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this._createNoiseBuffer();
      this._startAmbience();
      this.applyVolumes();
      this._loadSavedCustomShout();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const m = Math.max(0, Math.min(1, this.settings.masterVol ?? 0.85));
    const s = Math.max(0, Math.min(1, this.settings.sfxVol ?? 0.85));
    const v = Math.max(0, Math.min(1, this.settings.voiceVol ?? 0.9));
    this.masterGain.gain.setTargetAtTime(m, this.ctx.currentTime, 0.04);
    this.sfxGain.gain.setTargetAtTime(s, this.ctx.currentTime, 0.04);
    this.voiceGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.04);
    this.ambienceGain.gain.setTargetAtTime(s * 0.14, this.ctx.currentTime, 0.08);
  }

  _createNoiseBuffer() {
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _startAmbience() {
    // gentle countryside breeze
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.value = 0.25;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ambienceGain);
    src.start();

    // subtle distance-modulated industrial machine hum
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 62;
    const hf = this.ctx.createBiquadFilter();
    hf.type = 'lowpass';
    hf.frequency.value = 140;
    this.humGain.gain.value = 0;
    osc.connect(hf);
    hf.connect(this.humGain);
    osc.start();
    this.humOsc = osc;
  }

  update(dt, playing, runningMachineIntensity = 0) {
    if (!this.ctx || !playing) {
      if (this.humGain && this.ctx) {
        this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
      return;
    }

    // Machine hum scaled by nearby running machines
    const targetHum = Math.min(0.11, runningMachineIntensity * 0.075) * (this.settings.sfxVol ?? 0.85);
    this.humGain.gain.setTargetAtTime(targetHum, this.ctx.currentTime, 0.15);

    // Occasional gentle birdsong
    this.lastBirdAt -= dt;
    if (this.lastBirdAt <= 0) {
      this.lastBirdAt = 7 + Math.random() * 14;
      this._playBirdChirp();
    }

    // "Haydin yöğmiyiciler!" periodic shout
    if (this.settings.shoutEnabled !== false) {
      this.shoutTimer -= dt;
      if (this.shoutTimer <= 0) {
        this.shoutTimer = 22 + Math.random() * 23;
        this.triggerShout();
      }
    }
  }

  _playBirdChirp() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const start = t + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const base = 2400 + Math.random() * 800;
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * 1.28, start + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, start + 0.11);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.04, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(start);
      osc.stop(start + 0.13);
    }
  }

  playCrack(toolId = 'wood_hammer') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const jitter = 0.88 + Math.random() * 0.24;

    if (toolId === 'pneumatic') {
      // sharp compressed air pop + crack
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1400 * jitter, t);
      f.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      n.connect(f); f.connect(g); g.connect(this.sfxGain);
      n.start(t); n.stop(t + 0.08);
      return;
    }

    if (toolId === 'electric_breaker' || toolId === 'ultrasonic') {
      const osc = this.ctx.createOscillator();
      osc.type = toolId === 'ultrasonic' ? 'sine' : 'square';
      const base = toolId === 'ultrasonic' ? 680 : 185;
      osc.frequency.setValueAtTime(base * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.42, t + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + 0.08);
    }

    // Wooden stump knock
    const thud = this.ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(155 * jitter, t);
    thud.frequency.exponentialRampToValueAtTime(52, t + 0.09);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.35, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    thud.connect(tg); tg.connect(this.sfxGain);
    thud.start(t); thud.stop(t + 0.11);

    // Brittle hazelnut shell snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.setValueAtTime(2400 * jitter, t);
    sf.Q.value = 3.2;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.42, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    snap.connect(sf); sf.connect(sg); sg.connect(this.sfxGain);
    snap.start(t); snap.stop(t + 0.06);

    // Tiny shell scatter clinks
    for (let i = 0; i < 2; i++) {
      const dt = 0.04 + Math.random() * 0.07;
      const cl = this.ctx.createOscillator();
      cl.type = 'sine';
      cl.frequency.value = (2100 + Math.random() * 1400) * jitter;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.05, t + dt);
      cg.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.03);
      cl.connect(cg); cg.connect(this.sfxGain);
      cl.start(t + dt); cl.stop(t + dt + 0.035);
    }
  }

  playScoop() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const st = t + i * 0.038;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480 + Math.random() * 340, st);
      osc.frequency.exponentialRampToValueAtTime(210, st + 0.035);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.04);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(st); osc.stop(st + 0.045);
    }
  }

  playDump() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const st = t + i * 0.032 + Math.random() * 0.015;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 340 + Math.random() * 480;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 950 + Math.random() * 500;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.12, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.045);
      osc.connect(f); f.connect(g); g.connect(this.sfxGain);
      osc.start(st); osc.stop(st + 0.05);
    }
  }

  playSell() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = [880, 1174, 1568];
    freqs.forEach((freq, i) => {
      const st = t + i * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, st);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.28);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(st); osc.stop(st + 0.3);
    });
  }

  playPlace() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t); osc.stop(t + 0.2);
  }

  playHire() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const st = t + i * 0.07;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(st); osc.stop(st + 0.24);
    });
  }

  playStep() {
    if (!this.ctx) return;
    const now = performance.now();
    if (now - this.lastStepAt < 340) return;
    this.lastStepAt = now;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 380 + Math.random() * 140;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    n.connect(f); f.connect(g); g.connect(this.sfxGain);
    n.start(t); n.stop(t + 0.065);
  }

  playVictory() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      const st = t + idx * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.26, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.55);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(st); osc.stop(st + 0.58);
    });
  }

  // ===== "Haydin yöğmiyiciler!" Shout System =====
  triggerShout(forceTest = false) {
    if (!forceTest && this.settings.shoutEnabled === false) return;
    const line = SHOUT_LINES[Math.floor(Math.random() * SHOUT_LINES.length)];
    if (this.onShout) {
      this.onShout(line, this.hasCustomShout);
    }

    if (this.hasCustomShout && this.customShoutBuffer && this.ctx) {
      this._playCustomShoutSpatial();
    } else {
      this._playTtsShout(line);
    }
  }

  _playCustomShoutSpatial() {
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.customShoutBuffer;

      const dryGain = this.ctx.createGain();
      dryGain.gain.value = 0.95;

      // Outdoor slapback echo from behind the hazelnut orchard
      const delay = this.ctx.createDelay(0.5);
      delay.delayTime.value = 0.145;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1600;
      const echoGain = this.ctx.createGain();
      echoGain.gain.value = 0.28;

      if (this.ctx.createPanner) {
        const panner = this.ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 10;
        panner.maxDistance = 80;
        const side = Math.random() > 0.5 ? 20 : -20;
        panner.positionX ? (panner.positionX.value = side) : null;
        panner.positionY ? (panner.positionY.value = 4.5) : null;
        panner.positionZ ? (panner.positionZ.value = -24) : null;
        src.connect(panner);
        panner.connect(dryGain);
        panner.connect(delay);
      } else {
        src.connect(dryGain);
        src.connect(delay);
      }

      delay.connect(lp);
      lp.connect(echoGain);
      dryGain.connect(this.voiceGain);
      echoGain.connect(this.voiceGain);
      src.start(t);
    } catch {
      // fallback silently
    }
  }

  _playTtsShout(line) {
    // subtle whistle attention cue from afar
    if (this.ctx && this.ctx.state === 'running') {
      const t = this.ctx.currentTime;
      const w = this.ctx.createOscillator();
      w.type = 'sine';
      w.frequency.setValueAtTime(1180, t);
      w.frequency.exponentialRampToValueAtTime(1650, t + 0.11);
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.001, t);
      wg.gain.linearRampToValueAtTime(0.06, t + 0.03);
      wg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      w.connect(wg); wg.connect(this.voiceGain);
      w.start(t); w.stop(t + 0.16);
    }

    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(line);
        u.lang = 'tr-TR';
        u.rate = 0.92;
        u.pitch = 0.88;
        u.volume = Math.max(0, Math.min(1, (this.settings.masterVol ?? 0.85) * (this.settings.voiceVol ?? 0.9)));
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const trVoice = voices.find(v => (v.lang || '').toLowerCase().startsWith('tr'));
        if (trVoice) u.voice = trVoice;
        window.speechSynthesis.speak(u);
      }
    } catch {
      // ignore if speech synthesis blocked
    }
  }

  async _loadSavedCustomShout() {
    try {
      const blob = await loadCustomShoutBlob();
      if (!blob || !this.ctx) return;
      const buf = await blob.arrayBuffer();
      this.customShoutBuffer = await this.ctx.decodeAudioData(buf);
      this.hasCustomShout = true;
    } catch {
      this.hasCustomShout = false;
    }
  }

  async setCustomAudioFile(file) {
    this.unlock();
    if (!file || !this.ctx) return false;
    try {
      const arr = await file.arrayBuffer();
      this.customShoutBuffer = await this.ctx.decodeAudioData(arr.slice(0));
      this.hasCustomShout = true;
      await saveCustomShoutBlob(file);
      return true;
    } catch {
      return false;
    }
  }

  async startMicRecording() {
    this.unlock();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Mikrofon bu tarayıcıda desteklenmiyor.');
    }
    this.recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.recordingChunks = [];
    this.mediaRecorder = new MediaRecorder(this.recordingStream);
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.recordingChunks.push(e.data);
    };
    this.mediaRecorder.start();
    return true;
  }

  async stopMicRecording() {
    if (!this.mediaRecorder) return false;
    return new Promise((resolve) => {
      this.mediaRecorder.onstop = async () => {
        try {
          const blob = new Blob(this.recordingChunks, { type: this.mediaRecorder.mimeType || 'audio/webm' });
          const arr = await blob.arrayBuffer();
          this.customShoutBuffer = await this.ctx.decodeAudioData(arr.slice(0));
          this.hasCustomShout = true;
          await saveCustomShoutBlob(blob);
          resolve(true);
        } catch {
          resolve(false);
        } finally {
          if (this.recordingStream) {
            this.recordingStream.getTracks().forEach(t => t.stop());
            this.recordingStream = null;
          }
          this.mediaRecorder = null;
        }
      };
      this.mediaRecorder.stop();
    });
  }

  async clearCustomAudio() {
    this.customShoutBuffer = null;
    this.hasCustomShout = false;
    await clearCustomShoutBlob();
  }
}
