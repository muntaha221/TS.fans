// Polyphonic Web Audio API Studio Backing Engine for StarMaker-style Karaoke
// Generates clean, zero-vocal instrumental chord progressions + subtle beat tailored to each era.

const ERA_PRESETS = {
  debut: { bpm: 96, chords: [[196, 246.94, 293.66], [293.66, 369.99, 440], [164.81, 196, 246.94], [261.63, 329.63, 392]] },
  fearless: { bpm: 118, chords: [[261.63, 329.63, 392], [196, 246.94, 293.66], [220, 261.63, 329.63], [174.61, 220, 261.63]] },
  'speak now': { bpm: 108, chords: [[196, 246.94, 293.66], [293.66, 369.99, 440], [220, 261.63, 329.63], [261.63, 329.63, 392]] },
  red: { bpm: 112, chords: [[220, 261.63, 329.63], [174.61, 220, 261.63], [261.63, 329.63, 392], [196, 246.94, 293.66]] },
  1989: { bpm: 118, chords: [[261.63, 329.63, 392], [196, 246.94, 293.66], [220, 261.63, 329.63], [174.61, 220, 261.63]] },
  reputation: { bpm: 102, chords: [[164.81, 196, 246.94], [261.63, 329.63, 392], [220, 261.63, 329.63], [146.83, 196, 246.94]] },
  lover: { bpm: 114, chords: [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]] },
  folklore: { bpm: 84, chords: [[261.63, 329.63, 392, 493.88], [174.61, 220, 261.63, 329.63], [220, 261.63, 329.63, 392], [196, 246.94, 293.66, 392]] },
  evermore: { bpm: 82, chords: [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [261.63, 329.63, 392, 493.88], [196, 246.94, 293.66]] },
  midnights: { bpm: 98, chords: [[174.61, 220, 261.63, 329.63], [261.63, 329.63, 392, 493.88], [196, 246.94, 293.66, 392], [220, 261.63, 329.63]] },
  tortured: { bpm: 92, chords: [[261.63, 329.63, 392], [196, 246.94, 293.66], [220, 261.63, 329.63], [174.61, 220, 261.63]] },
  showgirl: { bpm: 108, chords: [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [261.63, 329.63, 392, 493.88], [196, 246.94, 293.66, 392]] },
};

function getPresetForAlbum(albumTitle = '') {
  const lower = albumTitle.toLowerCase();
  const key = Object.keys(ERA_PRESETS).find((k) => lower.includes(k));
  return ERA_PRESETS[key] || ERA_PRESETS.showgirl;
}

class KaraokeAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.intervalId = null;
    this.step = 0;
    this.volume = 0.65;
    this.isRunning = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.volume = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.05);
    }
  }

  playTone(freq, startTime, duration, type = 'triangle', peakGain = 0.14) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  playSoftKick(startTime) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);

    gain.gain.setValueAtTime(0.22, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.2);
  }

  playSoftRim(startTime) {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 0.05;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(startTime);
  }

  start(albumTitle = '') {
    this.stop();
    this.ensureContext();
    this.isRunning = true;
    this.step = 0;

    const preset = getPresetForAlbum(albumTitle);
    const beatMs = (60 / preset.bpm) * 1000;

    const scheduleStep = () => {
      if (!this.isRunning || !this.ctx) return;
      const now = this.ctx.currentTime + 0.02;
      const chordIdx = Math.floor(this.step / 4) % preset.chords.length;
      const beatInBar = this.step % 4;
      const chord = preset.chords[chordIdx];
      const beatSec = beatMs / 1000;

      // Downbeat warm electric-piano chord + deep bass root
      if (beatInBar === 0) {
        this.playTone(chord[0] * 0.5, now, beatSec * 3.8, 'sine', 0.2);
        chord.forEach((note) => {
          this.playTone(note, now, beatSec * 3.6, 'triangle', 0.085);
        });
      }

      // Gentle rhythmic arpeggio chime keeping tempo clear for singer
      const arpNote = chord[beatInBar % chord.length] * 2;
      this.playTone(arpNote, now, beatSec * 0.85, 'sine', 0.05);

      // Soft StarMaker-style rhythm pulse
      if (beatInBar === 0 || beatInBar === 2) {
        this.playSoftKick(now);
      } else {
        this.playSoftRim(now);
      }

      this.step += 1;
    };

    scheduleStep();
    this.intervalId = setInterval(scheduleStep, beatMs);
  }

  stop() {
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}

export const karaokeAudioEngine = new KaraokeAudioEngine();
export default karaokeAudioEngine;
