const BGM_TRACKS = [
  '/assets/aistudio/bm1_ea740a7c.mp3',
  '/assets/aistudio/bm2_5824bf7f.mp3',
  '/assets/aistudio/bm3_6d4746a8.mp3',
  '/assets/aistudio/bm4_e536d08d.mp3',
  '/assets/aistudio/bm5_203a3519.mp3',
  '/assets/aistudio/bm6_460ab381.mp3',
  '/assets/aistudio/bm7_d21e4d6d.mp3',
] as const;

const BGM_VOLUME = 0.4;

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private initialized = false;

  private readonly bgmTracks: readonly string[] = BGM_TRACKS;
  private currentTrackIndex = 0;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmStarted = false;
  private bgmBlockedByAutoplay = false;
  private bgmPausedForEnding = false;

  private lastHeartbeatMs = 0;
  private heartbeatBpm = 60;
  private nextCreakTime = 8;
  private lastFootstepTime = 0;
  private endingTrackGain: GainNode | null = null;
  private endingTrackOscs: OscillatorNode[] = [];

  private readonly handleTrackEnded = (): void => {
    if (this.bgmPausedForEnding) return;
    this.currentTrackIndex = (this.currentTrackIndex + 1) % this.bgmTracks.length;
    this.playNextTrack();
  };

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

      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }

    if (this.bgmBlockedByAutoplay && !this.bgmPausedForEnding) {
      this.startBgmPlaylist();
    }

    if (playIntroWail) {
      this.playScaryCrying();
    }
  }

  private ensureBgmAudio(): HTMLAudioElement {
    if (!this.bgmAudio) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.volume = BGM_VOLUME;
      audio.muted = this.muted;
      audio.addEventListener('ended', this.handleTrackEnded);
      this.bgmAudio = audio;
    }
    return this.bgmAudio;
  }

  public startBgmPlaylist(): void {
    const audio = this.ensureBgmAudio();
    this.bgmPausedForEnding = false;
    audio.volume = BGM_VOLUME;
    audio.muted = this.muted;

    if (this.bgmStarted && !this.bgmBlockedByAutoplay) {
      if (audio.paused && !this.muted) {
        const resumePromise = audio.play();
        if (resumePromise !== undefined) {
          void resumePromise.catch(() => {
            this.bgmBlockedByAutoplay = true;
          });
        }
      }
      return;
    }

    if (!audio.src) {
      this.playNextTrack();
      return;
    }

    const playPromise = audio.play();
    this.bgmStarted = true;
    if (playPromise !== undefined) {
      void playPromise
        .then(() => {
          this.bgmBlockedByAutoplay = false;
        })
        .catch(() => {
          this.bgmBlockedByAutoplay = true;
        });
    } else {
      this.bgmBlockedByAutoplay = false;
    }
  }

  public playNextTrack(): void {
    if (this.bgmTracks.length === 0) return;
    const audio = this.ensureBgmAudio();
    audio.src = this.bgmTracks[this.currentTrackIndex];
    audio.volume = BGM_VOLUME;
    audio.muted = this.muted;
    this.bgmStarted = true;

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      void playPromise
        .then(() => {
          this.bgmBlockedByAutoplay = false;
        })
        .catch(() => {
          this.bgmBlockedByAutoplay = true;
        });
    } else {
      this.bgmBlockedByAutoplay = false;
    }
  }

  public pauseBgm(): void {
    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;

    if (this.bgmAudio) {
      this.bgmAudio.muted = muted;
      if (!muted && this.bgmStarted && this.bgmAudio.paused && !this.bgmPausedForEnding) {
        const playPromise = this.bgmAudio.play();
        if (playPromise !== undefined) {
          void playPromise
            .then(() => {
              this.bgmBlockedByAutoplay = false;
            })
            .catch(() => {
              this.bgmBlockedByAutoplay = true;
            });
        }
      }
    }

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

  // D. Melancholic & Eerie Ending Cutscene Ambient Track (20 seconds)
  public startEndingAmbientTrack(): void {
    this.bgmPausedForEnding = true;
    this.pauseBgm();
    this.init(false);
    this.stopEndingAmbientTrack();
    if (!this.ctx || !this.masterGain || this.muted) return;

    const now = this.ctx.currentTime;
    const trackMaster = this.ctx.createGain();
    trackMaster.gain.setValueAtTime(0.001, now);
    trackMaster.gain.linearRampToValueAtTime(0.24, now + 1.8);
    trackMaster.gain.setValueAtTime(0.24, now + 17.5);
    trackMaster.gain.linearRampToValueAtTime(0.001, now + 20.5);
    trackMaster.connect(this.masterGain);

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 680;
    lowpass.Q.value = 1.2;
    lowpass.connect(trackMaster);

    const oscs: OscillatorNode[] = [];

    // Slow, haunting minor chord progression (Am -> Fmaj7 -> Dm -> Esus4/E)
    const chords: { start: number; dur: number; freqs: number[] }[] = [
      { start: 0, dur: 5.2, freqs: [110.0, 220.0, 261.63, 329.63] },
      { start: 5.0, dur: 5.2, freqs: [87.31, 174.61, 220.0, 329.63] },
      { start: 10.0, dur: 5.2, freqs: [73.42, 174.61, 220.0, 293.66] },
      { start: 15.0, dur: 5.5, freqs: [82.41, 164.81, 246.94, 311.13] },
    ];

    for (const chord of chords) {
      for (const freq of chord.freqs) {
        const osc = this.ctx.createOscillator();
        const voiceGain = this.ctx.createGain();
        osc.type = 'sine';
        // Subtle detuned chill
        osc.frequency.setValueAtTime(freq, now + chord.start);
        osc.frequency.linearRampToValueAtTime(freq * 0.994, now + chord.start + chord.dur);

        voiceGain.gain.setValueAtTime(0.001, now + chord.start);
        voiceGain.gain.linearRampToValueAtTime(0.16, now + chord.start + 1.2);
        voiceGain.gain.linearRampToValueAtTime(0.11, now + chord.start + chord.dur - 0.9);
        voiceGain.gain.exponentialRampToValueAtTime(0.001, now + chord.start + chord.dur);

        osc.connect(voiceGain);
        voiceGain.connect(lowpass);
        osc.start(now + chord.start);
        osc.stop(now + chord.start + chord.dur + 0.08);
        oscs.push(osc);
      }
    }

    // Sparse, melancholic high-register chimes (haunted music-box echo)
    const melodyNotes: { t: number; f: number }[] = [
      { t: 0.6, f: 659.25 },
      { t: 2.1, f: 523.25 },
      { t: 3.6, f: 493.88 },
      { t: 5.6, f: 440.0 },
      { t: 7.4, f: 523.25 },
      { t: 9.0, f: 493.88 },
      { t: 10.6, f: 587.33 },
      { t: 12.2, f: 523.25 },
      { t: 13.8, f: 440.0 },
      { t: 15.6, f: 415.3 },
      { t: 17.5, f: 329.63 },
    ];

    for (const note of melodyNotes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.f, now + note.t);

      g.gain.setValueAtTime(0.001, now + note.t);
      g.gain.linearRampToValueAtTime(0.11, now + note.t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + note.t + 1.85);

      osc.connect(g);
      g.connect(lowpass);
      osc.start(now + note.t);
      osc.stop(now + note.t + 1.9);
      oscs.push(osc);
    }

    this.endingTrackGain = trackMaster;
    this.endingTrackOscs = oscs;
  }

  public stopEndingAmbientTrack(): void {
    if (this.endingTrackGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.endingTrackGain.gain.cancelScheduledValues(now);
      this.endingTrackGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }
    for (const osc of this.endingTrackOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // already stopped
      }
    }
    this.endingTrackOscs = [];
    this.endingTrackGain = null;
  }

  public destroy(): void {
    this.stopEndingAmbientTrack();
    if (this.bgmAudio) {
      this.bgmAudio.removeEventListener('ended', this.handleTrackEnded);
      this.bgmAudio.pause();
      this.bgmAudio.removeAttribute('src');
      this.bgmAudio.load();
      this.bgmAudio = null;
    }
    this.bgmStarted = false;
    this.bgmBlockedByAutoplay = false;
    this.bgmPausedForEnding = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.initialized = false;
    }
  }
}
