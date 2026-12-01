// Real-Time Web Audio Vocal Remover + Studio Mix Recorder Engine
// Plays the EXACT song audio with Stereo Center-Channel Vocal Cancellation (L - R)
// and mixes the user's microphone voice with the backing music into a downloadable recording.

class KaraokeAudioEngine {
  constructor() {
    this.ctx = null;
    this.audioEl = null;
    this.sourceNode = null;
    this.masterGain = null;
    this.sideGain = null;
    this.bassGain = null;
    this.dryGain = null;

    // Shared mix bus for StarMaker-style recording (User Voice + Exact Backing Music)
    this.mixDest = null;
    this.micSource = null;
    this.micAnalyser = null;
    this.micMonitorGain = null;
    this.micMixGain = null;

    this.volume = 0.75;
    this.vocalCut = true;
    this.isRunning = false;
    this.currentUrl = null;
  }

  ensureGraph() {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.loop = true;
      this.audioEl.preload = 'auto';
    }

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.sourceNode = this.ctx.createMediaElementSource(this.audioEl);
      const splitter = this.ctx.createChannelSplitter(2);

      // 1. Side (Instrumental) Path: L - R cancels dead-center lead vocals
      const invertR = this.ctx.createGain();
      invertR.gain.value = -1;

      const sideSum = this.ctx.createGain();
      sideSum.gain.value = 0.85;

      const sideHighShelf = this.ctx.createBiquadFilter();
      sideHighShelf.type = 'highshelf';
      sideHighShelf.frequency.value = 3200;
      sideHighShelf.gain.value = 2.5;

      const sideMerger = this.ctx.createChannelMerger(2);

      // 2. Low-End Bass & Kick Preservation Path: (L + R) * 0.5 -> Lowpass 175Hz
      const monoSum = this.ctx.createGain();
      monoSum.gain.value = 0.5;

      const bassFilter = this.ctx.createBiquadFilter();
      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = 175;
      bassFilter.Q.value = 0.7;

      // 3. Dry / Original Mix Path
      this.dryGain = this.ctx.createGain();
      this.sideGain = this.ctx.createGain();
      this.bassGain = this.ctx.createGain();
      this.masterGain = this.ctx.createGain();
      this.mixDest = this.ctx.createMediaStreamDestination();

      // Wire Side Path
      this.sourceNode.connect(splitter);
      splitter.connect(sideSum, 0);
      splitter.connect(invertR, 1);
      invertR.connect(sideSum);
      sideSum.connect(sideHighShelf);
      sideHighShelf.connect(sideMerger, 0, 0);
      sideHighShelf.connect(sideMerger, 0, 1);
      sideMerger.connect(this.sideGain);

      // Wire Bass/Kick Path
      splitter.connect(monoSum, 0);
      splitter.connect(monoSum, 1);
      monoSum.connect(bassFilter);
      bassFilter.connect(this.bassGain);

      // Wire Dry Path
      this.sourceNode.connect(this.dryGain);

      // Master Output -> Speakers + Studio Mix Recorder Destination
      this.sideGain.connect(this.masterGain);
      this.bassGain.connect(this.masterGain);
      this.dryGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.mixDest);

      this.applyMixGains();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  attachMicrophone(stream, monitorOn = false) {
    this.ensureGraph();
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore disconnect race
      }
    }

    this.micSource = this.ctx.createMediaStreamSource(stream);
    this.micAnalyser = this.ctx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micAnalyser.smoothingTimeConstant = 0.78;

    this.micMonitorGain = this.ctx.createGain();
    this.micMonitorGain.gain.value = monitorOn ? 0.85 : 0.0;

    this.micMixGain = this.ctx.createGain();
    this.micMixGain.gain.value = 1.4; // Vocal prominence inside recorded Studio Mix

    this.micSource.connect(this.micAnalyser);
    this.micAnalyser.connect(this.micMonitorGain);
    this.micMonitorGain.connect(this.ctx.destination);

    // Route singer's voice into the studio mix stream without feedback to speakers
    this.micSource.connect(this.micMixGain);
    this.micMixGain.connect(this.mixDest);

    return {
      analyser: this.micAnalyser,
      mixStream: this.mixDest.stream,
    };
  }

  setMonitor(enabled) {
    if (this.micMonitorGain && this.ctx) {
      this.micMonitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0.0, this.ctx.currentTime, 0.04);
    }
  }

  getMixStream() {
    this.ensureGraph();
    return this.mixDest?.stream || null;
  }

  applyMixGains() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.volume, now, 0.04);

    if (this.vocalCut) {
      this.sideGain.gain.setTargetAtTime(1.15, now, 0.05);
      this.bassGain.gain.setTargetAtTime(0.95, now, 0.05);
      this.dryGain.gain.setTargetAtTime(0.0, now, 0.05);
    } else {
      this.sideGain.gain.setTargetAtTime(0.0, now, 0.05);
      this.bassGain.gain.setTargetAtTime(0.0, now, 0.05);
      this.dryGain.gain.setTargetAtTime(0.85, now, 0.05);
    }
  }

  setVolume(val) {
    this.volume = val;
    this.applyMixGains();
  }

  setVocalCut(enabled) {
    this.vocalCut = enabled;
    this.applyMixGains();
  }

  async resolvePreviewUrl(song) {
    if (song?.previewUrl) return song.previewUrl;
    const cleanTitle = (song?.title || '')
      .replace(/\(Taylor's Version\)/gi, '')
      .replace(/\(From The Vault\)/gi, '')
      .replace(/\[.*?\]/g, '')
      .trim();
    if (!cleanTitle) return null;

    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(`Taylor Swift ${cleanTitle}`)}&entity=song&limit=1`
      );
      const data = await res.json();
      const url = data?.results?.[0]?.previewUrl || null;
      if (url && song) song.previewUrl = url;
      return url;
    } catch {
      return null;
    }
  }

  async start(song, vocalCut = true) {
    this.stop();
    this.vocalCut = vocalCut;
    const url = await this.resolvePreviewUrl(song);
    if (!url) return false;

    this.ensureGraph();
    this.isRunning = true;

    if (this.currentUrl !== url) {
      this.currentUrl = url;
      this.audioEl.src = url;
    } else {
      this.audioEl.currentTime = 0;
    }

    this.applyMixGains();
    try {
      await this.audioEl.play();
      return true;
    } catch (err) {
      console.warn('Karaoke audio play blocked:', err);
      return false;
    }
  }

  stop() {
    this.isRunning = false;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
  }
}

export const karaokeAudioEngine = new KaraokeAudioEngine();
export default karaokeAudioEngine;
