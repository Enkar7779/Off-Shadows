export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneSubOsc: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private initialized = false;

  private lastHeartbeatMs = 0;
  private heartbeatBpm = 60;
  private nextCreakTime = 8;
  private lastFootstepTime = 0;

  public init(playIntroWail = false): void {
    if (!this.initialized) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.75;
      this.masterGain.connect(this.ctx.destination);

      this.startAmbientHorrorDrone();
      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }

    if (playIntroWail) {
      this.playScaryCrying();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.75, now, 0.04);
    if (muted && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!muted && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  // C. Ambient Horror Music: Continuous 50Hz low-frequency drone with slow LFO
  private startAmbientHorrorDrone(): void {
    if (!this.ctx || !this.masterGain) return;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.16;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 135;
    filter.Q.value = 3.2;

    // Slow LFO modulating filter cutoff and drone eerie swell
    const lfo = this.ctx.createOscillator();
    const lfoFilterGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.15;
    lfoFilterGain.gain.value = 60;
    lfo.connect(lfoFilterGain);
    lfoFilterGain.connect(filter.frequency);
    lfo.start();

    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 50;

    this.droneSubOsc = this.ctx.createOscillator();
    this.droneSubOsc.type = 'sine';
    this.droneSubOsc.frequency.value = 51.4;

    this.droneOsc.connect(filter);
    this.droneSubOsc.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOsc.start();
    this.droneSubOsc.start();

    // Soft cold air / mansion wind layer
    const bufferSize = this.ctx.sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    this.noiseSource = this.ctx.createBufferSource();
    this.noiseSource.buffer = noiseBuffer;
    this.noiseSource.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 240;
    windFilter.Q.value = 1.5;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.065;

    this.noiseSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.masterGain);
    this.noiseSource.start();
  }

  // A. Scary Crying Sound (On Start): 30-second modulated ghostly sine wail
  public playScaryCrying(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const duration = 30.0;

    const wailOsc = this.ctx.createOscillator();
    const wailHarmony = this.ctx.createOscillator();
    const vibrato = this.ctx.createOscillator();
    const vibratoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    wailOsc.type = 'sine';
    wailHarmony.type = 'sine';

    // 30-second slowly dropping and rising ghostly wail phrases
    wailOsc.frequency.setValueAtTime(470, now);
    wailOsc.frequency.linearRampToValueAtTime(340, now + 3.2);
    wailOsc.frequency.linearRampToValueAtTime(435, now + 6.5);
    wailOsc.frequency.linearRampToValueAtTime(290, now + 10.5);
    wailOsc.frequency.linearRampToValueAtTime(410, now + 14.5);
    wailOsc.frequency.linearRampToValueAtTime(265, now + 19.5);
    wailOsc.frequency.linearRampToValueAtTime(380, now + 24.0);
    wailOsc.frequency.exponentialRampToValueAtTime(215, now + duration);

    wailHarmony.frequency.setValueAtTime(476, now);
    wailHarmony.frequency.linearRampToValueAtTime(345, now + 3.2);
    wailHarmony.frequency.linearRampToValueAtTime(441, now + 6.5);
    wailHarmony.frequency.linearRampToValueAtTime(295, now + 10.5);
    wailHarmony.frequency.linearRampToValueAtTime(416, now + 14.5);
    wailHarmony.frequency.linearRampToValueAtTime(270, now + 19.5);
    wailHarmony.frequency.linearRampToValueAtTime(385, now + 24.0);
    wailHarmony.frequency.exponentialRampToValueAtTime(220, now + duration);

    vibrato.type = 'sine';
    vibrato.frequency.value = 4.6;
    vibratoGain.gain.value = 14;
    vibrato.connect(vibratoGain);
    vibratoGain.connect(wailOsc.frequency);
    vibratoGain.connect(wailHarmony.frequency);

    filter.type = 'bandpass';
    filter.frequency.value = 490;
    filter.Q.value = 1.5;

    // Gentle ghostly swells over 30 seconds
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 1.5);
    gain.gain.linearRampToValueAtTime(0.05, now + 8.0);
    gain.gain.linearRampToValueAtTime(0.13, now + 14.5);
    gain.gain.linearRampToValueAtTime(0.04, now + 21.0);
    gain.gain.linearRampToValueAtTime(0.11, now + 25.0);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    wailOsc.connect(filter);
    wailHarmony.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    wailOsc.start(now);
    wailHarmony.start(now);
    vibrato.start(now);

    wailOsc.stop(now + duration + 0.1);
    wailHarmony.stop(now + duration + 0.1);
    vibrato.stop(now + duration + 0.1);
  }

  // B. Heartbeat Sound (When Enemy is Near: distance < 250px, interval 1000ms -> 300ms)
  public update(elapsedSec: number, nearestEnemyDistance: number, isActivePlay: boolean): number {
    if (!this.ctx || !this.masterGain) return 60;
    if (this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }

    if (isActivePlay && nearestEnemyDistance < 250) {
      const proximity = Math.max(0, Math.min(1, (250 - nearestEnemyDistance) / (250 - 40)));
      const intervalMs = 1000 - proximity * 700; // 1000ms at 250px down to 300ms at <=40px
      const nowMs = performance.now();

      if (nowMs - this.lastHeartbeatMs >= intervalMs) {
        this.lastHeartbeatMs = nowMs;
        const volume = 0.22 + proximity * 0.28;
        this.playHeartbeatPulse(volume);
      }

      const targetBpm = Math.round(60000 / intervalMs);
      this.heartbeatBpm += (targetBpm - this.heartbeatBpm) * 0.25;
    } else {
      this.heartbeatBpm += (60 - this.heartbeatBpm) * 0.1;
    }

    if (isActivePlay && elapsedSec >= this.nextCreakTime) {
      this.nextCreakTime = elapsedSec + 10 + Math.random() * 10;
      this.playAmbientCreak();
    }

    return Math.round(this.heartbeatBpm);
  }

  private playHeartbeatPulse(volume: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const triggerThump = (offset: number, startFreq: number, endFreq: number, gainPeak: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + offset + 0.12);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(gainPeak, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.17);
    };

    // Two quick low-frequency thumps (lub-dub)
    triggerThump(0, 62, 28, volume);
    triggerThump(0.15, 52, 24, volume * 0.74);
  }

  private playAmbientCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const baseFreq = 120 + Math.random() * 90;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 0.78, now + 0.35);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.05, now + 0.68);

    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 6;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playDoorCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.55);
    osc.frequency.exponentialRampToValueAtTime(138, now + 0.95);

    mod.type = 'sine';
    mod.frequency.value = 26;
    modGain.gain.value = 18;
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(280, now + 1.0);
    filter.Q.value = 5.5;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.08);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    mod.start(now);
    osc.stop(now + 1.1);
    mod.stop(now + 1.1);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);

      gain.gain.setValueAtTime(0.001, now + idx * 0.07);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.07 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.38);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.42);
    });
  }

  public playFootstep(elapsed: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (elapsed - this.lastFootstepTime < 0.28) return;
    this.lastFootstepTime = elapsed;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.07);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playJump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.11);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playMonsterGrowl(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(76, now);
    osc.frequency.linearRampToValueAtTime(48, now + 0.55);

    mod.type = 'square';
    mod.frequency.value = 34;
    modGain.gain.value = 28;
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.value = 340;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    mod.start(now);
    osc.stop(now + 0.7);
    mod.stop(now + 0.7);
  }

  public playSecretSlide(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(88, now);
    osc.frequency.linearRampToValueAtTime(52, now + 1.1);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.2);
  }

  public playWrongPuzzle(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.linearRampToValueAtTime(85, now + 0.28);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playCatchScream(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(220, now);
    osc1.frequency.exponentialRampToValueAtTime(62, now + 0.6);

    osc2.type = 'square';
    osc2.frequency.setValueAtTime(233, now);
    osc2.frequency.exponentialRampToValueAtTime(58, now + 0.6);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.68);
    osc2.stop(now + 0.68);
  }

  public destroy(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.initialized = false;
    }
  }
}
