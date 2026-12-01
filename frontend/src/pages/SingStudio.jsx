import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import toast from 'react-hot-toast';
import discographyService from '../services/discographyService';
import { fetchSyncedLyrics } from '../services/lyricsService';
import karaokeAudioEngine from '../services/karaokeAudioEngine';
import { usePlayer } from '../context/PlayerContext';
import WebGLShaderStage from '../components/WebGLShaderStage';

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

/**
 * Builds timestamped paragraphs across the full song duration.
 * Uses real LRC timestamps when available; falls back to even spacing across track duration.
 */
function buildTimedParagraphs(plainLyrics, syncedLines, totalDurationSec, songTitle) {
  const dur = Math.max(120, Number(totalDurationSec) || 210);

  if (Array.isArray(syncedLines) && syncedLines.length > 0) {
    const paragraphs = [];
    let current = [];

    for (let i = 0; i < syncedLines.length; i++) {
      const line = syncedLines[i];
      const prev = syncedLines[i - 1];
      const gap = prev ? line.timeSec - prev.timeSec : 0;

      // Split paragraph cleanly at instrumental breaks (>4.2s) or every 4-5 lines
      if (current.length > 0 && (gap > 4.2 || current.length >= 4)) {
        const startSec = current[0].timeSec;
        const endSec = line.timeSec;
        paragraphs.push({
          index: paragraphs.length,
          label: `Section ${paragraphs.length + 1}`,
          startSec,
          endSec,
          lines: current.map((l, idx) => ({
            ...l,
            endTimeSec: current[idx + 1] ? current[idx + 1].timeSec : endSec,
          })),
        });
        current = [];
      }
      current.push(line);
    }

    if (current.length > 0) {
      const startSec = current[0].timeSec;
      const endSec = Math.min(dur, current[current.length - 1].timeSec + 4.5);
      paragraphs.push({
        index: paragraphs.length,
        label: `Section ${paragraphs.length + 1}`,
        startSec,
        endSec,
        lines: current.map((l, idx) => ({
          ...l,
          endTimeSec: current[idx + 1] ? current[idx + 1].timeSec : endSec,
        })),
      });
    }

    return paragraphs;
  }

  // Fallback for plain text lyrics without LRC timestamps: distribute across full track duration
  const cleanText = (plainLyrics || '').trim();
  const blocks = cleanText
    ? cleanText.split(/\n\s*\n/).filter((b) => b.trim().length > 0)
    : [`[Verse]\nSing along with ${songTitle}\nFollow the full-length instrumental`];

  const totalLineCount = blocks.reduce((acc, b) => {
    const ls = b
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^\[.*\]$/.test(l));
    return acc + Math.max(1, ls.length);
  }, 0);

  const usableSpan = Math.max(60, dur - 12);
  const secPerLine = usableSpan / Math.max(1, totalLineCount);
  let cursorSec = 8;

  return blocks.map((block, idx) => {
    const rawLines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let label = `Section ${idx + 1}`;
    let textLines = rawLines;
    if (rawLines.length > 0 && /^\[.*\]$/.test(rawLines[0])) {
      label = rawLines[0].replace(/[[\]]/g, '').trim();
      textLines = rawLines.slice(1);
    }
    if (textLines.length === 0) textLines = [label];

    const startSec = cursorSec;
    const timedLines = textLines.map((text) => {
      const lineStart = cursorSec;
      cursorSec += secPerLine;
      return { timeSec: lineStart, endTimeSec: cursorSec, text };
    });

    return {
      index: idx,
      label,
      startSec,
      endSec: cursorSec,
      lines: timedLines,
    };
  });
}

const SingStudio = () => {
  const albums = useMemo(() => discographyService.getAlbums(), []);
  const allSongs = useMemo(() => {
    const list = [];
    albums.forEach((album) => {
      (album.songs || []).forEach((s) => {
        list.push({
          ...s,
          albumTitle: album.title,
          albumCover: album.coverImage,
          albumId: album._id,
        });
      });
    });
    return list;
  }, [albums]);

  const { isPlaying: globalPlaying, togglePlay: toggleGlobalPlay } = usePlayer();

  const [selectedEra, setSelectedEra] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSong, setSelectedSong] = useState(
    () => allSongs.find((s) => s.title.toLowerCase().includes('bad blood')) || allSongs[0] || null
  );

  // Resolved full-length instrumental track metadata
  const [trackMeta, setTrackMeta] = useState(null);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [trackError, setTrackError] = useState('');

  // Timed paragraphs
  const [paragraphs, setParagraphs] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [loadingLyrics, setLoadingLyrics] = useState(false);

  // Singing session state: 'idle' | 'countdown' | 'singing' | 'finished'
  const [sessionState, setSessionState] = useState('idle');
  const [countdown, setCountdown] = useState(null);
  const [backingVolume, setBackingVolume] = useState(0.8);
  const [currentTrackTime, setCurrentTrackTime] = useState(0);
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const [lineProgress, setLineProgress] = useState(0);

  // Ephemeral mic recording (RAM only — never written to localStorage/disk unless downloaded)
  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState('');
  const [monitorMic, setMonitorMic] = useState(false);
  const [voiceRecordingUrl, setVoiceRecordingUrl] = useState(null);
  const [syncScore, setSyncScore] = useState(0);
  const [vocalScore, setVocalScore] = useState(0);
  const [syncOffsetMs, setSyncOffsetMs] = useState(-60);
  const [isPlayingBackMix, setIsPlayingBackMix] = useState(false);

  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const lineRefs = useRef([]);
  const playbackAudioRef = useRef(null);

  const micStreamRef = useRef(null);
  const analyserRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const visualizerRafRef = useRef(null);
  const vocalEnergyAccRef = useRef({ samples: 0, activeSamples: 0 });
  const lineSyncRef = useRef({});
  const activeLineIdxRef = useRef(0);
  const sessionStartSecRef = useRef(0);

  const filteredSongs = useMemo(() => {
    return allSongs.filter((song) => {
      const matchesEra = selectedEra === 'All' || song.albumTitle === selectedEra;
      const matchesSearch =
        !searchQuery.trim() ||
        song.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        song.albumTitle.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesEra && matchesSearch;
    });
  }, [allSongs, selectedEra, searchQuery]);

  // Build selected queue of timed lines + start/end timestamps in the 3-minute instrumental
  const { activeLines, sessionStartSec, sessionEndSec } = useMemo(() => {
    const sorted = [...selectedIndices].sort((a, b) => a - b);
    const flat = [];
    let minStart = null;
    let maxEnd = 0;

    sorted.forEach((pIdx) => {
      const p = paragraphs[pIdx];
      if (!p) return;
      if (minStart === null) minStart = p.startSec;
      maxEnd = Math.max(maxEnd, p.endSec);

      p.lines.forEach((lineObj, lIdx) => {
        flat.push({
          ...lineObj,
          paragraphIndex: pIdx,
          paragraphLabel: p.label,
          isFirstInParagraph: lIdx === 0,
        });
      });
    });

    return {
      activeLines: flat,
      sessionStartSec: minStart !== null ? Math.max(0, minStart - 1.2) : 0,
      sessionEndSec: maxEnd,
    };
  }, [paragraphs, selectedIndices]);

  useEffect(() => {
    activeLineIdxRef.current = activeLineIdx;
  }, [activeLineIdx]);

  const stopPlaybackPreview = useCallback(() => {
    karaokeAudioEngine.pause();
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
    }
    setIsPlayingBackMix(false);
  }, []);

  const stopSingingSession = useCallback(
    (goToFinished = true) => {
      karaokeAudioEngine.stop();
      setIsPlayingBackMix(false);

      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }

      if (goToFinished && sessionState === 'singing') {
        const { samples, activeSamples } = vocalEnergyAccRef.current;
        const ratio = samples > 0 ? activeSamples / samples : 0;
        const lineEntries = Object.values(lineSyncRef.current);
        const syncedLines = lineEntries.filter((e) => e.total > 0 && e.hits / e.total >= 0.18).length;
        const syncRatio = lineEntries.length > 0 ? syncedLines / lineEntries.length : 0;

        if (micReady && samples > 0) {
          setSyncScore(Math.min(99, Math.max(50, Math.round(54 + syncRatio * 45))));
          setVocalScore(Math.min(99, Math.max(52, Math.round(56 + ratio * 43))));
        } else {
          setSyncScore(0);
          setVocalScore(0);
        }
        setSessionState('finished');
      } else if (!goToFinished) {
        setSessionState('idle');
        setCountdown(null);
      }
    },
    [sessionState, micReady]
  );

  // Stop immediately on Escape or unmount
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && (sessionState === 'singing' || sessionState === 'countdown')) {
        stopSingingSession(sessionState === 'singing');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionState, stopSingingSession]);

  useEffect(() => {
    return () => {
      karaokeAudioEngine.destroyPlayer();
      if (visualizerRafRef.current) cancelAnimationFrame(visualizerRafRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Resolve full-length instrumental + synced lyrics whenever selectedSong changes
  useEffect(() => {
    if (!selectedSong) return;
    let cancelled = false;

    stopPlaybackPreview();
    stopSingingSession(false);
    setActiveLineIdx(0);
    setLineProgress(0);
    setTrackError('');
    setVoiceRecordingUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    const loadSongBundle = async () => {
      setLoadingTrack(true);
      setLoadingLyrics(true);

      const [lyricsRes, trackRes] = await Promise.allSettled([
        fetchSyncedLyrics(selectedSong.title),
        karaokeAudioEngine.resolveTrack(selectedSong),
      ]);

      if (cancelled) return;

      let resolvedDuration = 210;
      if (trackRes.status === 'fulfilled' && trackRes.value?.youtubeVideoId) {
        setTrackMeta(trackRes.value);
        resolvedDuration = trackRes.value.durationSec || 210;
        await karaokeAudioEngine.initPlayer('yt-instrumental-slot', trackRes.value.youtubeVideoId);
      } else {
        setTrackMeta(null);
        setTrackError(
          trackRes.status === 'rejected'
            ? trackRes.reason?.message || 'Instrumental lookup unavailable'
            : 'Instrumental lookup unavailable'
        );
      }
      setLoadingTrack(false);

      if (cancelled) return;
      const lyrData =
        lyricsRes.status === 'fulfilled'
          ? lyricsRes.value
          : { plainLyrics: selectedSong.lyrics, syncedLines: [], duration: resolvedDuration };

      const built = buildTimedParagraphs(
        lyrData.plainLyrics || selectedSong.lyrics,
        lyrData.syncedLines,
        resolvedDuration || lyrData.duration,
        selectedSong.title
      );
      setParagraphs(built);
      // Select ALL paragraphs by default (user can click to pick single or specific paragraphs!)
      setSelectedIndices(built.map((p) => p.index));
      setLoadingLyrics(false);
    };

    loadSongBundle();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSong]);

  useGSAP(() => {
    gsap.fromTo(
      '.sing-hero-stagger',
      { y: 18, opacity: 0.45 },
      { y: 0, opacity: 1, duration: 0.7, stagger: 0.08, ease: 'power3.out' }
    );
  }, { scope: pageRef });

  useEffect(() => {
    karaokeAudioEngine.setVolume(backingVolume);
  }, [backingVolume]);

  useEffect(() => {
    karaokeAudioEngine.setMonitor(monitorMic);
  }, [monitorMic]);

  // 60fps Live Vocal Spectrum Analyzer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 44;
      const gap = 4;
      const barWidth = (w - gap * (bars - 1)) / bars;

      let freqData = null;
      if (analyserRef.current) {
        freqData = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(freqData);
      }

      let energySum = 0;

      for (let i = 0; i < bars; i++) {
        let level = 0.08;
        if (freqData) {
          const bin = Math.min(Math.floor((i / bars) * (freqData.length * 0.45)), freqData.length - 1);
          level = Math.max(0.08, freqData[bin] / 255);
          energySum += freqData[bin];
        } else if (sessionState === 'singing') {
          level = 0.14 + Math.abs(Math.sin(performance.now() * 0.004 + i * 0.35)) * 0.24;
        }

        const barH = Math.max(6, level * (h - 10));
        const x = i * (barWidth + gap);
        const y = (h - barH) * 0.5;

        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
        grad.addColorStop(0, '#f1e8d3');
        grad.addColorStop(0.5, '#a78bfa');
        grad.addColorStop(1, '#7dd3fc');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 999);
        ctx.fill();
      }

      if (sessionState === 'singing' && freqData) {
        const avg = energySum / bars;
        vocalEnergyAccRef.current.samples += 1;
        const lineKey = activeLineIdxRef.current;
        if (!lineSyncRef.current[lineKey]) {
          lineSyncRef.current[lineKey] = { total: 0, hits: 0 };
        }
        lineSyncRef.current[lineKey].total += 1;
        if (avg > 14) {
          vocalEnergyAccRef.current.activeSamples += 1;
          lineSyncRef.current[lineKey].hits += 1;
        }
      }

      visualizerRafRef.current = requestAnimationFrame(draw);
    };

    visualizerRafRef.current = requestAnimationFrame(draw);
    return () => {
      if (visualizerRafRef.current) cancelAnimationFrame(visualizerRafRef.current);
    };
  }, [sessionState]);

  const enableMicrophone = async () => {
    if (micReady && micStreamRef.current) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });
      micStreamRef.current = stream;

      const analyser = karaokeAudioEngine.attachMicrophone(stream, monitorMic);
      analyserRef.current = analyser;

      setMicReady(true);
      setMicError('');
      toast.success('Microphone ready — your voice is live');
      return true;
    } catch (err) {
      setMicError(err?.message || 'Microphone access denied — singing in lyrics practice mode.');
      toast('Microphone permission unavailable — playing background music & lyrics');
      return false;
    }
  };

  const beginLiveSinging = () => {
    if (globalPlaying) {
      toggleGlobalPlay();
    }
    stopPlaybackPreview();

    vocalEnergyAccRef.current = { samples: 0, activeSamples: 0 };
    lineSyncRef.current = {};
    activeLineIdxRef.current = 0;
    sessionStartSecRef.current = sessionStartSec;

    setActiveLineIdx(0);
    setLineProgress(0);
    setSyncScore(0);
    setVocalScore(0);
    setVoiceRecordingUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    if (micStreamRef.current && typeof MediaRecorder !== 'undefined') {
      try {
        chunksRef.current = [];
        const rec = new MediaRecorder(micStreamRef.current);
        rec.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
        };
        rec.onstop = () => {
          if (chunksRef.current.length > 0) {
            const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
            setVoiceRecordingUrl(URL.createObjectURL(blob));
          }
        };
        recorderRef.current = rec;
        rec.start(150);
      } catch {
        // unsupported MediaRecorder
      }
    }

    karaokeAudioEngine.setVolume(backingVolume);
    karaokeAudioEngine.playFrom(sessionStartSec);
    setSessionState('singing');
  };

  const handleStartSingingClick = async () => {
    if (activeLines.length === 0) {
      toast.error('Select at least one paragraph to sing.');
      return;
    }
    if (!trackMeta?.youtubeVideoId) {
      toast.error('Instrumental track is still loading.');
      return;
    }

    if (!micReady) {
      await enableMicrophone();
    }

    setSessionState('countdown');
    setCountdown(3);
  };

  useEffect(() => {
    if (sessionState !== 'countdown' || countdown === null) return;

    const el = document.querySelector('.countdown-number');
    if (el) {
      gsap.fromTo(
        el,
        { scale: 1.65, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.55, ease: 'expo.out' }
      );
    }

    const timer = setTimeout(() => {
      if (countdown > 1) {
        setCountdown((c) => c - 1);
      } else {
        setCountdown(null);
        beginLiveSinging();
      }
    }, 800);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionState, countdown]);

  // Real-time player clock poll syncing active lyric line to exact YouTube instrumental time
  useEffect(() => {
    if (sessionState !== 'singing' || activeLines.length === 0) return;

    const interval = setInterval(() => {
      const nowSec = karaokeAudioEngine.getCurrentTime();
      setCurrentTrackTime(nowSec);

      // Find exact line matching instrumental clock
      let matchIdx = activeLineIdxRef.current;
      for (let i = 0; i < activeLines.length; i++) {
        if (nowSec >= activeLines[i].timeSec - 0.15) {
          matchIdx = i;
        } else {
          break;
        }
      }

      if (matchIdx !== activeLineIdxRef.current) {
        setActiveLineIdx(matchIdx);
      }

      const line = activeLines[matchIdx];
      if (line) {
        const span = Math.max(1.2, (line.endTimeSec || line.timeSec + 3.5) - line.timeSec);
        const pct = Math.min(100, Math.max(0, ((nowSec - line.timeSec) / span) * 100));
        setLineProgress(pct);
      }

      // Auto-finish if user finishes all selected paragraphs cleanly
      if (sessionEndSec > 0 && nowSec >= sessionEndSec + 1.5 && nowSec > sessionStartSec + 3) {
        stopSingingSession(true);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [sessionState, activeLines, sessionStartSec, sessionEndSec, stopSingingSession]);

  useEffect(() => {
    if (sessionState !== 'singing') return;
    const target = lineRefs.current[activeLineIdx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIdx, sessionState]);

  // Synced Playback: Play User Voice + Exact Full-Length Instrumental Together
  const toggleSyncedPlayback = () => {
    if (!voiceRecordingUrl) return;

    if (isPlayingBackMix) {
      stopPlaybackPreview();
      return;
    }

    const offsetSec = syncOffsetMs / 1000;
    const targetStart = Math.max(0, sessionStartSecRef.current - offsetSec);

    karaokeAudioEngine.playFrom(targetStart);
    if (playbackAudioRef.current) {
      playbackAudioRef.current.currentTime = 0;
      playbackAudioRef.current.play().catch(() => {});
    }
    setIsPlayingBackMix(true);
  };

  const toggleParagraph = (index) => {
    if (sessionState === 'singing') return;
    setSelectedIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const selectAllParagraphs = () => {
    if (sessionState === 'singing') return;
    setSelectedIndices(paragraphs.map((p) => p.index));
  };

  const selectSingleParagraph = (idx) => {
    if (sessionState === 'singing') return;
    setSelectedIndices([idx]);
  };

  return (
    <div
      ref={pageRef}
      onClick={() => {
        // Click anywhere outside interactive controls while singing to stop immediately
        if (sessionState === 'singing') {
          stopSingingSession(true);
        }
      }}
      className="relative min-h-screen text-slate-100 pb-28 overflow-x-hidden"
    >
      <WebGLShaderStage variant="pearl" />
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[1] pointer-events-none bg-gradient-to-b from-[#040406]/35 via-transparent to-[#040406]/75"
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 container mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12"
      >
        {/* Header */}
        <header className="sing-hero-stagger mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full water-surface-clear mb-4">
              <span className="w-2 h-2 rounded-full bg-[#e6dec8] animate-pulse" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#e6dec8]">
                Full-Length Karaoke Booth
              </span>
            </div>
            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white">
              Sing Her <span className="text-champagne">Songs</span>
            </h1>
            <p className="text-slate-300/90 text-sm sm:text-base mt-2.5 max-w-2xl font-light leading-relaxed">
              Pick any song, select the exact paragraph(s) you want to perform, and sing with full-length original zero-vocal background music. Click Stop or click outside anytime. Zero files saved to your device unless you choose Download.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={enableMicrophone}
              className={`px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-[0.16em] transition-all flex items-center gap-2 ${
                micReady
                  ? 'bg-emerald-400/15 border border-emerald-300/45 text-emerald-200'
                  : 'water-surface-clear text-white hover:border-white/40'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" />
              </svg>
              <span>{micReady ? 'Microphone Live' : 'Enable Microphone'}</span>
            </button>

            {micReady && (
              <button
                type="button"
                onClick={() => setMonitorMic((v) => !v)}
                className={`px-4 py-2.5 rounded-full text-xs font-semibold uppercase tracking-[0.14em] border transition-all ${
                  monitorMic
                    ? 'bg-white text-[#07080f] border-white'
                    : 'water-surface-clear text-slate-200 hover:text-white'
                }`}
              >
                {monitorMic ? 'Headphone Monitor: On' : 'Monitor: Off'}
              </button>
            )}
          </div>
        </header>

        {micError && (
          <div className="mb-6 px-5 py-3 rounded-2xl water-surface-clear text-xs text-amber-200/95">
            {micError}
          </div>
        )}

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT: FULL SONG CATALOG */}
          <aside className="sing-hero-stagger lg:col-span-4 rounded-3xl water-surface p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white tracking-tight">Song List</h2>
              <span className="text-[11px] font-mono text-[#e6dec8]">{filteredSongs.length} Songs</span>
            </div>

            <div className="relative mb-3.5">
              <input
                type="text"
                placeholder="Search any song (e.g., Bad Blood)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-white placeholder-slate-400 focus:outline-none focus:border-[#e6dec8]/60"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 hide-scrollbar">
              {['All', ...albums.map((a) => a.title)].map((era) => (
                <button
                  key={era}
                  type="button"
                  onClick={() => setSelectedEra(era)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all ${
                    selectedEra === era
                      ? 'bg-white text-[#07080f]'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.12]'
                  }`}
                >
                  {era === 'All' ? 'All Eras' : era.replace(" (Taylor's Version)", '')}
                </button>
              ))}
            </div>

            <div className="max-h-[460px] lg:max-h-[650px] overflow-y-auto space-y-2 pr-1">
              {filteredSongs.map((song) => {
                const isSelected = selectedSong?._id === song._id;
                return (
                  <button
                    key={song._id}
                    type="button"
                    onClick={() => setSelectedSong(song)}
                    className={`w-full text-left flex items-center gap-3 p-2.5 rounded-2xl transition-all border ${
                      isSelected
                        ? 'bg-white/[0.14] border-[#e6dec8]/60 shadow-lg'
                        : 'bg-white/[0.025] border-white/[0.06] hover:bg-white/[0.08]'
                    }`}
                  >
                    <img
                      src={song.albumCover || '/hero.jpg'}
                      alt={song.title}
                      loading="lazy"
                      onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                      className="w-11 h-11 rounded-xl object-cover flex-shrink-0"
                    />
                    <div className="min-w-0 flex-grow">
                      <div className="text-sm font-bold text-white truncate">{song.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{song.albumTitle}</div>
                    </div>
                    <span className="text-[10px] font-mono text-[#e6dec8] flex-shrink-0">
                      {song.duration || '3:30'}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* RIGHT: INSTRUMENTAL STAGE + PARAGRAPH PICKER + KARAOKE PROMPT */}
          <section className="sing-hero-stagger lg:col-span-8 space-y-6">
            {selectedSong && (
              <>
                <div className="rounded-3xl water-surface water-caustic p-5 sm:p-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-5 border-b border-white/[0.1]">
                    <div className="flex items-center gap-4">
                      <img
                        src={selectedSong.albumCover || '/hero.jpg'}
                        alt={selectedSong.title}
                        onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-white/20 shadow-xl flex-shrink-0"
                      />
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                          {selectedSong.albumTitle}
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-0.5">
                          {selectedSong.title}
                        </h2>
                        <div className="text-xs text-slate-300 mt-1">
                          {loadingTrack ? (
                            'Loading full-length zero-vocal instrumental...'
                          ) : trackMeta ? (
                            <>
                              Full Instrumental ({formatClock(trackMeta.durationSec)}) &bull; Queued{' '}
                              {formatClock(sessionStartSec)} &ndash; {formatClock(sessionEndSec)}
                            </>
                          ) : (
                            trackError || 'Select track'
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {sessionState === 'singing' ? (
                        <button
                          type="button"
                          onClick={() => stopSingingSession(true)}
                          className="px-7 py-3.5 rounded-full bg-rose-400 text-[#07080f] font-bold text-xs uppercase tracking-[0.18em] hover:bg-rose-300 transition-all shadow-lg flex items-center gap-2"
                        >
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#07080f]" />
                          <span>Stop Singing</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStartSingingClick}
                          disabled={loadingTrack || loadingLyrics || !trackMeta || sessionState === 'countdown'}
                          className="px-7 py-3.5 rounded-full bg-[#f5f2eb] text-[#07080f] font-bold text-xs uppercase tracking-[0.18em] hover:bg-white transition-all shadow-[0_12px_36px_-8px_rgba(255,255,255,0.38)] flex items-center gap-2 disabled:opacity-45"
                        >
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
                            <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                          </svg>
                          <span>{sessionState === 'finished' ? 'Sing Again' : 'Start Singing'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Embedded Full-Length Instrumental Player (Zero Lead Vocals) */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-5 aspect-video rounded-2xl overflow-hidden bg-[#040408] border border-white/[0.12] relative">
                      <div id="yt-instrumental-slot" className="w-full h-full" />
                    </div>

                    <div className="md:col-span-7 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
                            Original Song Background Music (No Lead Vocals)
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5 truncate max-w-md">
                            {trackMeta?.youtubeTitle || `${selectedSong.title} — Official Instrumental`}
                          </div>
                        </div>
                        <span className="text-xs font-mono text-[#e6dec8]">
                          {formatClock(currentTrackTime)}
                        </span>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-300 mb-1.5">
                          <span>Background Music Volume</span>
                          <span className="font-mono text-[#e6dec8]">{Math.round(backingVolume * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={backingVolume}
                          onChange={(e) => setBackingVolume(parseFloat(e.target.value))}
                          className="w-full accent-[#e6dec8] cursor-pointer"
                        />
                      </div>

                      {/* 60fps Live Mic Visualizer */}
                      <div className="rounded-xl bg-[#05060a]/85 border border-white/[0.1] p-2.5">
                        <canvas ref={canvasRef} width={520} height={46} className="w-full h-11 block" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* POST-SING EPHEMERAL PLAYBACK & OPTIONAL DOWNLOAD ONLY */}
                {sessionState === 'finished' && (
                  <div className="rounded-3xl water-surface p-6 border border-[#e6dec8]/35 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                          Session Review (Temporary RAM Only)
                        </span>
                        <h3 className="text-2xl font-black text-white mt-0.5">
                          {micReady ? (
                            <>
                              Rank:{' '}
                              <span className="text-champagne">
                                {syncScore >= 92 ? 'SSS' : syncScore >= 82 ? 'S+' : syncScore >= 70 ? 'S' : 'A'}
                              </span>
                            </>
                          ) : (
                            'Singing Session Stopped'
                          )}
                        </h3>
                      </div>

                      {micReady && (
                        <div className="flex items-center gap-3">
                          <div className="px-4 py-2 rounded-2xl bg-white/[0.05] border border-white/[0.12] text-center">
                            <div className="text-lg font-black font-mono text-[#7dd3fc]">{syncScore}%</div>
                            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                              Lyric Sync
                            </div>
                          </div>
                          <div className="px-4 py-2 rounded-2xl bg-white/[0.05] border border-white/[0.12] text-center">
                            <div className="text-lg font-black font-mono text-[#e6dec8]">{vocalScore}%</div>
                            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                              Vocal Energy
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {voiceRecordingUrl ? (
                      <div className="p-4 rounded-2xl bg-[#05060b]/90 border border-white/[0.12] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={toggleSyncedPlayback}
                            className="px-5 py-2.5 rounded-full bg-[#f5f2eb] text-[#07080f] font-bold text-xs uppercase tracking-[0.16em] hover:bg-white transition-all"
                          >
                            {isPlayingBackMix ? 'Stop Playback' : 'Play My Voice + Synced Music'}
                          </button>

                          <a
                            href={voiceRecordingUrl}
                            download={`${selectedSong.title.replace(/\s+/g, '_')}_my_vocals.webm`}
                            className="px-4 py-2 rounded-full water-surface-clear text-xs font-semibold uppercase tracking-[0.14em] text-[#e6dec8] hover:text-white"
                          >
                            Download My Voice
                          </a>
                        </div>

                        <audio
                          ref={playbackAudioRef}
                          controls
                          src={voiceRecordingUrl}
                          onEnded={() => stopPlaybackPreview()}
                          className="w-full h-10"
                        />

                        <div>
                          <div className="flex justify-between text-[10px] uppercase tracking-[0.18em] text-slate-300 mb-1.5">
                            <span>Playback Sync Fine-Tune</span>
                            <span className="font-mono text-[#7dd3fc]">{syncOffsetMs} ms</span>
                          </div>
                          <input
                            type="range"
                            min="-300"
                            max="300"
                            step="15"
                            value={syncOffsetMs}
                            onChange={(e) => setSyncOffsetMs(parseInt(e.target.value, 10))}
                            className="w-full accent-[#7dd3fc]"
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-300">
                        Enable your microphone before singing to listen back or download your vocal recording. Nothing is stored on your device unless you click Download.
                      </p>
                    )}
                  </div>
                )}

                {/* STEP 1: SELECT PARAGRAPHS TO SING */}
                <div className="rounded-3xl water-surface p-5 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <div>
                      <h3 className="text-lg font-bold text-white tracking-tight">
                        1. Select Paragraph(s) to Sing
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Click a single section to jump straight to that timestamp in the 3-minute instrumental, or queue all.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={selectAllParagraphs}
                        className="px-3.5 py-1.5 rounded-full water-surface-clear text-[11px] font-semibold text-slate-200 hover:text-white"
                      >
                        Full Song
                      </button>
                    </div>
                  </div>

                  {loadingLyrics ? (
                    <div className="py-10 text-center text-sm text-slate-300">
                      Loading synced song paragraphs...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[280px] overflow-y-auto pr-1">
                      {paragraphs.map((p) => {
                        const checked = selectedIndices.includes(p.index);
                        return (
                          <div
                            key={p.index}
                            className={`p-4 rounded-2xl border transition-all ${
                              checked
                                ? 'bg-white/[0.12] border-[#e6dec8]/65 shadow-md'
                                : 'bg-white/[0.025] border-white/[0.07] opacity-65 hover:opacity-100'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <button
                                type="button"
                                onClick={() => toggleParagraph(p.index)}
                                className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#e6dec8] hover:underline"
                              >
                                {p.label} &bull; {formatClock(p.startSec)}
                              </button>
                              <button
                                type="button"
                                onClick={() => selectSingleParagraph(p.index)}
                                className="text-[10px] uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-white/[0.08] text-slate-200 hover:bg-white hover:text-[#07080f]"
                              >
                                Sing Only This
                              </button>
                            </div>
                            <div
                              onClick={() => toggleParagraph(p.index)}
                              className="text-xs text-slate-300 line-clamp-3 leading-relaxed cursor-pointer"
                            >
                              {p.lines.map((l) => l.text).join(' / ')}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* STEP 2: SYNCHRONIZED KARAOKE STAGE */}
                <div
                  onClick={() => {
                    if (sessionState === 'singing') stopSingingSession(true);
                  }}
                  className="relative rounded-3xl water-surface p-6 sm:p-10 min-h-[320px] flex flex-col justify-center overflow-hidden"
                >
                  {sessionState === 'countdown' && countdown !== null && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#040408]/85 backdrop-blur-xl">
                      <span className="text-xs uppercase tracking-[0.34em] text-[#e6dec8] mb-3">
                        Starting at {formatClock(sessionStartSec)}
                      </span>
                      <div className="countdown-number text-7xl sm:text-8xl font-black text-white">
                        {countdown}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-6 pb-3 border-b border-white/[0.08]">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                      2. Synchronized Lyrics
                    </span>
                    <span className="text-xs text-slate-400">
                      {sessionState === 'singing'
                        ? 'Click anywhere on stage or press Esc to Stop'
                        : 'Select paragraphs and press Start Singing'}
                    </span>
                  </div>

                  {activeLines.length === 0 ? (
                    <div className="py-12 text-center text-slate-300 text-sm">
                      Select at least one paragraph above to queue lyrics.
                    </div>
                  ) : (
                    <div className="max-h-[340px] overflow-y-auto space-y-4 pr-2 py-4 text-center">
                      {activeLines.map((lineObj, idx) => {
                        const isActive = sessionState === 'singing' && idx === activeLineIdx;
                        const isPast = sessionState === 'singing' && idx < activeLineIdx;

                        return (
                          <div
                            key={`${lineObj.paragraphIndex}-${idx}`}
                            ref={(el) => {
                              lineRefs.current[idx] = el;
                            }}
                            className={`transition-all duration-300 py-1.5 px-3 rounded-xl ${
                              isActive ? 'bg-white/[0.08] scale-[1.02]' : ''
                            }`}
                          >
                            {lineObj.isFirstInParagraph && (
                              <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#c4b5fd] mb-2 mt-2">
                                {lineObj.paragraphLabel} &bull; {formatClock(lineObj.timeSec)}
                              </div>
                            )}

                            <div className="relative inline-block">
                              <p
                                className={`text-lg sm:text-2xl md:text-3xl font-bold tracking-tight transition-all duration-300 ${
                                  isActive
                                    ? 'text-white drop-shadow-[0_4px_20px_rgba(167,139,250,0.4)]'
                                    : isPast
                                    ? 'text-slate-500/60 text-base sm:text-xl'
                                    : 'text-slate-300/75 text-base sm:text-xl'
                                }`}
                              >
                                {lineObj.text}
                              </p>

                              {isActive && (
                                <div className="mt-2 h-[3px] w-full rounded-full bg-white/15 overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#e6dec8] via-[#a78bfa] to-[#7dd3fc] transition-[width] duration-75"
                                    style={{ width: `${lineProgress}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default SingStudio;
