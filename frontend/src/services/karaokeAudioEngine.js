import api from '../api';
import {
  isolateInstrumentalBuffer,
  encodeAudioBufferToWav,
} from './vocalSeparator';

class KaraokeAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.activeSource = null;

    this.micSource = null;
    this.micAnalyser = null;
    this.micMonitorGain = null;

    this.bufferCache = new Map();
    this.currentSongKey = null;
    this.volume = 0.8;
    this.vocalCut = true;
    this.isRunning = false;
    this.playbackStartPerf = 0;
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
    return this.ctx;
  }

  getAutoLatencyOffsetMs() {
    if (!this.ctx) return -65;
    const base = this.ctx.baseLatency || 0.015;
    const out = this.ctx.outputLatency || 0.05;
    // Negative offset pulls recorded voice slightly earlier to align cleanly with backing beat
    return -Math.min(220, Math.max(35, Math.round((base + out) * 1000)));
  }

  async fetchAudioArrayBuffer(url) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.arrayBuffer();
    } catch {
      // Fallback to backend proxy when third-party CDN lacks CORS
    }
    const base = import.meta.env.PROD ? '/api' : 'http://localhost:5000/api';
    const proxied = await fetch(`${base}/karaoke/proxy-audio?url=${encodeURIComponent(url)}`);
    if (!proxied.ok) throw new Error('Audio stream unavailable');
    return await proxied.arrayBuffer();
  }

  /**
   * Resolves exact track audio, decodes it, and strips lead vocals via STFT spectral separation.
   */
  async prepareSong(song, onProgress = null) {
    if (!song) throw new Error('No song selected');
    const key = song._id || song.title;
    this.currentSongKey = key;

    if (this.bufferCache.has(key)) {
      if (onProgress) onProgress(100);
      return this.bufferCache.get(key);
    }

    const ctx = this.ensureContext();
    if (onProgress) onProgress(8);

    const res = await api.post('/karaoke/instrumental', {
      title: song.title,
      artist: 'Taylor Swift',
      previewUrl: song.previewUrl,
    });

    const { originalUrl, instrumentalUrl, separationMode } = res.data || {};
    const targetUrl = instrumentalUrl || originalUrl;
    if (!targetUrl) {
      throw new Error(`No audio preview source found for "${song.title}".`);
    }

    if (onProgress) onProgress(22);
    const rawArrayBuf = await this.fetchAudioArrayBuffer(targetUrl);
    const decodedPrimary = await ctx.decodeAudioData(rawArrayBuf);

    let originalBuffer = decodedPrimary;
    let instrumentalBuffer = decodedPrimary;
    let modeLabel = separationMode || 'stft_vocal_isolation';

    if (instrumentalUrl && originalUrl && instrumentalUrl !== originalUrl) {
      try {
        const origArr = await this.fetchAudioArrayBuffer(originalUrl);
        originalBuffer = await ctx.decodeAudioData(origArr);
      } catch {
        originalBuffer = decodedPrimary;
      }
      if (onProgress) onProgress(100);
    } else {
      modeLabel = 'stft_vocal_isolation';
      instrumentalBuffer = await isolateInstrumentalBuffer(ctx, originalBuffer, (pct) => {
        if (onProgress) onProgress(22 + Math.round(pct * 0.78));
      });
    }

    const instWavBlob = encodeAudioBufferToWav(instrumentalBuffer);
    const instrumentalPreviewUrl = URL.createObjectURL(instWavBlob);

    const entry = {
      key,
      originalUrl,
      originalBuffer,
      instrumentalBuffer,
      instrumentalPreviewUrl,
      modeLabel,
    };

    this.bufferCache.set(key, entry);
    return entry;
  }

  getPreparedEntry(song = null) {
    const key = song ? song._id || song.title : this.currentSongKey;
    return key ? this.bufferCache.get(key) || null : null;
  }

  attachMicrophone(stream, monitorOn = false) {
    const ctx = this.ensureContext();
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore disconnect race
      }
    }

    this.micSource = ctx.createMediaStreamSource(stream);
    this.micAnalyser = ctx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micAnalyser.smoothingTimeConstant = 0.78;

    this.micMonitorGain = ctx.createGain();
    this.micMonitorGain.gain.value = monitorOn ? 0.85 : 0.0;

    this.micSource.connect(this.micAnalyser);
    this.micAnalyser.connect(this.micMonitorGain);
    this.micMonitorGain.connect(ctx.destination);

    return this.micAnalyser;
  }

  setMonitor(enabled) {
    if (this.micMonitorGain && this.ctx) {
      this.micMonitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0.0, this.ctx.currentTime, 0.04);
    }
  }

  setVolume(val) {
    this.volume = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.04);
    }
  }

  setVocalCut(enabled) {
    const changed = this.vocalCut !== enabled;
    this.vocalCut = enabled;
    if (changed && this.isRunning && this.currentSongKey) {
      const offsetSec = (performance.now() - this.playbackStartPerf) / 1000;
      this.startBufferPlayback(enabled, offsetSec);
    }
  }

  startBufferPlayback(vocalCut = this.vocalCut, resumeOffsetSec = 0) {
    const entry = this.getPreparedEntry();
    if (!entry) return false;

    const ctx = this.ensureContext();
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // already stopped
      }
    }

    const buffer = vocalCut ? entry.instrumentalBuffer : entry.originalBuffer;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.masterGain);

    const safeOffset = buffer.duration > 0 ? resumeOffsetSec % buffer.duration : 0;
    src.start(0, safeOffset);

    this.activeSource = src;
    this.isRunning = true;
    this.playbackStartPerf = performance.now() - safeOffset * 1000;
    return true;
  }

  async start(song, vocalCut = true, onProgress = null) {
    this.stop();
    this.vocalCut = vocalCut;
    await this.prepareSong(song, onProgress);
    return this.startBufferPlayback(vocalCut, 0);
  }

  stop() {
    this.isRunning = false;
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore stop race
      }
      this.activeSource = null;
    }
  }
}

export const karaokeAudioEngine = new KaraokeAudioEngine();
export default karaokeAudioEngine;
