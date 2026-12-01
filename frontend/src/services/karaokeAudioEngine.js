import api from '../api';

let ytApiPromise = null;

function loadYouTubeIframeApi() {
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      resolve(window.YT);
    };

    const existingScript = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

class KaraokeAudioEngine {
  constructor() {
    this.player = null;
    this.playerReady = false;
    this.mountId = null;
    this.volume = 80; // 0..100
    this.trackCache = new Map();

    // Ephemeral mic analyzer only (zero disk writes)
    this.micCtx = null;
    this.micSource = null;
    this.micAnalyser = null;
    this.micMonitorGain = null;
  }

  async resolveTrack(song) {
    if (!song) throw new Error('No song selected');
    const key = song._id || song.title;
    if (this.trackCache.has(key)) {
      return this.trackCache.get(key);
    }

    const res = await api.post('/karaoke/instrumental', {
      title: song.title,
      artist: 'Taylor Swift',
      previewUrl: song.previewUrl,
    });

    const trackInfo = res.data || {};
    if (!trackInfo.youtubeVideoId) {
      throw new Error(`Could not find a full-length instrumental for "${song.title}".`);
    }

    this.trackCache.set(key, trackInfo);
    return trackInfo;
  }

  async initPlayer(elementId, videoId) {
    const YT = await loadYouTubeIframeApi();

    if (this.player && this.mountId === elementId && this.playerReady) {
      this.player.cueVideoById({ videoId, startSeconds: 0 });
      this.player.setVolume(this.volume);
      return this.player;
    }

    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // ignore destroy race
      }
      this.player = null;
      this.playerReady = false;
    }

    this.mountId = elementId;

    return new Promise((resolve) => {
      this.player = new YT.Player(elementId, {
        height: '100%',
        width: '100%',
        videoId,
        playerVars: {
          autoplay: 0,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
        },
        events: {
          onReady: (event) => {
            this.playerReady = true;
            event.target.setVolume(this.volume);
            resolve(event.target);
          },
        },
      });
    });
  }

  playFrom(startSec = 0) {
    if (!this.player || !this.playerReady) return;
    try {
      this.player.setVolume(this.volume);
      this.player.seekTo(Math.max(0, startSec), true);
      this.player.playVideo();
    } catch {
      // ignore player readiness race
    }
  }

  pause() {
    if (!this.player || !this.playerReady) return;
    try {
      this.player.pauseVideo();
    } catch {
      // ignore
    }
  }

  resume() {
    if (!this.player || !this.playerReady) return;
    try {
      this.player.setVolume(this.volume);
      this.player.playVideo();
    } catch {
      // ignore
    }
  }

  stop() {
    if (!this.player || !this.playerReady) return;
    try {
      this.player.stopVideo();
    } catch {
      // ignore
    }
  }

  setVolume(val01) {
    this.volume = Math.round(Math.max(0, Math.min(1, val01)) * 100);
    if (this.player && this.playerReady) {
      try {
        this.player.setVolume(this.volume);
      } catch {
        // ignore
      }
    }
  }

  getCurrentTime() {
    if (!this.player || !this.playerReady || typeof this.player.getCurrentTime !== 'function') {
      return 0;
    }
    return this.player.getCurrentTime() || 0;
  }

  getDuration() {
    if (!this.player || !this.playerReady || typeof this.player.getDuration !== 'function') {
      return 0;
    }
    return this.player.getDuration() || 0;
  }

  destroyPlayer() {
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // ignore
      }
      this.player = null;
      this.playerReady = false;
      this.mountId = null;
    }
  }

  attachMicrophone(stream, monitorOn = false) {
    if (!this.micCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.micCtx = new AudioCtx();
    }
    if (this.micCtx.state === 'suspended') {
      this.micCtx.resume();
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
    }

    this.micSource = this.micCtx.createMediaStreamSource(stream);
    this.micAnalyser = this.micCtx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micAnalyser.smoothingTimeConstant = 0.78;

    this.micMonitorGain = this.micCtx.createGain();
    this.micMonitorGain.gain.value = monitorOn ? 0.85 : 0.0;

    this.micSource.connect(this.micAnalyser);
    this.micAnalyser.connect(this.micMonitorGain);
    this.micMonitorGain.connect(this.micCtx.destination);

    return this.micAnalyser;
  }

  setMonitor(enabled) {
    if (this.micMonitorGain && this.micCtx) {
      this.micMonitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0.0, this.micCtx.currentTime, 0.04);
    }
  }
}

export const karaokeAudioEngine = new KaraokeAudioEngine();
export default karaokeAudioEngine;
