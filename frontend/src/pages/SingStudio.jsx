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

function buildTimedParagraphs(plainLyrics, syncedLines, totalDurationSec, songTitle) {
  const dur = Math.max(120, Number(totalDurationSec) || 210);

  if (Array.isArray(syncedLines) && syncedLines.length > 0) {
    const paragraphs = [];
    let current = [];

    for (let i = 0; i < syncedLines.length; i++) {
      const line = syncedLines[i];
      const prev = syncedLines[i - 1];
      const gap = prev ? line.timeSec - prev.timeSec : 0;

      if (current.length > 0 && (gap > 4.2 || current.length >= 4)) {
        const startSec = current[0].timeSec;
        const endSec = line.timeSec;
        paragraphs.push({
          index: paragraphs.length,
          label: `Paragraph ${paragraphs.length + 1}`,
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
        label: `Paragraph ${paragraphs.length + 1}`,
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

    let label = `Paragraph ${idx + 1}`;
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

  const [trackMeta, setTrackMeta] = useState(null);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [trackError, setTrackError] = useState('');

  const [paragraphs, setParagraphs] = useState([]);
  const [loadingLyrics, setLoadingLyrics] = useState(false);

  // 'idle' | 'countdown' | 'singing' | 'paused' | 'finished'
  const [sessionState, setSessionState] = useState('idle');
  const [countdown, setCountdown] = useState(null);
  const [backingVolume, setBackingVolume] = useState(0.8);
  const [currentTrackTime, setCurrentTrackTime] = useState(0);
  const [activeLineKey, setActiveLineKey] = useState(null);
  const [lineProgress, setLineProgress] = useState(0);

  // Ephemeral mic recording (RAM only — never written to disk unless user clicks Download)
  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState('');
  const [voiceRecordingUrl, setVoiceRecordingUrl] = useState(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [playbackTimeSec, setPlaybackTimeSec] = useState(0);
  const [isPlayingRecording, setIsPlayingRecording] = useState(false);

  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const lineRefs = useRef({});
  const playbackAudioRef = useRef(null);

  const micStreamRef = useRef(null);
  const analyserRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const visualizerRafRef = useRef(null);
  const pendingStartSecRef = useRef(0);
  const sessionStartSecRef = useRef(0);
  const activeLineKeyRef = useRef(null);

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

  // Flat list of timed lines for exact clock sync across the whole song
  const flatTimedLines = useMemo(() => {
    const flat = [];
    paragraphs.forEach((p) => {
      p.lines.forEach((lineObj, lIdx) => {
        flat.push({
          ...lineObj,
          key: `${p.index}-${lIdx}`,
          paragraphIndex: p.index,
        });
      });
    });
    return flat;
  }, [paragraphs]);

  useEffect(() => {
    activeLineKeyRef.current = activeLineKey;
  }, [activeLineKey]);

  const stopRecordingPlayback = useCallback(() => {
    karaokeAudioEngine.stop();
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
    }
    setPlaybackTimeSec(0);
    setIsPlayingRecording(false);
  }, []);

  const handleTotalStop = useCallback(
    (showReview = true) => {
      karaokeAudioEngine.stop();
      setIsPlayingRecording(false);
      setCountdown(null);

      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }

      if (showReview && (sessionState === 'singing' || sessionState === 'paused')) {
        setSessionState('finished');
      } else {
        setSessionState('idle');
      }
    },
    [sessionState]
  );

  const handlePauseResume = useCallback(() => {
    if (sessionState === 'singing') {
      karaokeAudioEngine.pause();
      const rec = recorderRef.current;
      if (rec && rec.state === 'recording') {
        try {
          rec.pause();
        } catch {
          // ignore
        }
      }
      setSessionState('paused');
    } else if (sessionState === 'paused') {
      karaokeAudioEngine.resume();
      const rec = recorderRef.current;
      if (rec && rec.state === 'paused') {
        try {
          rec.resume();
        } catch {
          // ignore
        }
      }
      setSessionState('singing');
    }
  }, [sessionState]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === 'Escape' &&
        (sessionState === 'singing' || sessionState === 'paused' || sessionState === 'countdown')
      ) {
        handleTotalStop(sessionState === 'singing' || sessionState === 'paused');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionState, handleTotalStop]);

  useEffect(() => {
    return () => {
      karaokeAudioEngine.destroyPlayer();
      if (visualizerRafRef.current) cancelAnimationFrame(visualizerRafRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedSong) return;
    let cancelled = false;

    stopRecordingPlayback();
    handleTotalStop(false);
    setActiveLineKey(null);
    setLineProgress(0);
    setCurrentTrackTime(0);
    setRecordedDurationSec(0);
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
            ? trackRes.reason?.message || 'Instrumental unavailable'
            : 'Instrumental unavailable'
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
      { y: 16, opacity: 0.5 },
      { y: 0, opacity: 1, duration: 0.65, stagger: 0.08, ease: 'power3.out' }
    );
  }, { scope: pageRef });

  useEffect(() => {
    karaokeAudioEngine.setVolume(backingVolume);
  }, [backingVolume]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 40;
      const gap = 4;
      const barWidth = (w - gap * (bars - 1)) / bars;

      let freqData = null;
      if (analyserRef.current) {
        freqData = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(freqData);
      }

      for (let i = 0; i < bars; i++) {
        let level = 0.08;
        if (freqData) {
          const bin = Math.min(Math.floor((i / bars) * (freqData.length * 0.45)), freqData.length - 1);
          level = Math.max(0.08, freqData[bin] / 255);
        } else if (sessionState === 'singing') {
          level = 0.14 + Math.abs(Math.sin(performance.now() * 0.004 + i * 0.35)) * 0.22;
        }

        const barH = Math.max(5, level * (h - 8));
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
      analyserRef.current = karaokeAudioEngine.attachMicrophone(stream, false);
      setMicReady(true);
      setMicError('');
      return true;
    } catch (err) {
      setMicError(err?.message || 'Microphone access denied — playing background music & lyrics.');
      return false;
    }
  };

  const beginLiveSingingFrom = (startSec) => {
    if (globalPlaying) {
      toggleGlobalPlay();
    }
    stopRecordingPlayback();

    const safeStart = Math.max(0, startSec - 0.8);
    sessionStartSecRef.current = safeStart;
    activeLineKeyRef.current = null;

    setActiveLineKey(null);
    setLineProgress(0);
    setRecordedDurationSec(0);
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
    karaokeAudioEngine.playFrom(safeStart);
    setSessionState('singing');
  };

  // Triggered either by main Start Singing button (from 0:00) OR any Paragraph Play icon
  const startFromTimestamp = async (startSec = 0) => {
    if (!trackMeta?.youtubeVideoId) {
      toast.error('Background music is still loading.');
      return;
    }

    // If currently singing or paused and user clicks another paragraph's play icon, switch cleanly
    if (sessionState === 'singing' || sessionState === 'paused') {
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      karaokeAudioEngine.stop();
    }

    if (!micReady) {
      await enableMicrophone();
    }

    pendingStartSecRef.current = startSec;
    setSessionState('countdown');
    setCountdown(3);
  };

  useEffect(() => {
    if (sessionState !== 'countdown' || countdown === null) return;

    const el = document.querySelector('.countdown-number');
    if (el) {
      gsap.fromTo(
        el,
        { scale: 1.6, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.5, ease: 'expo.out' }
      );
    }

    const timer = setTimeout(() => {
      if (countdown > 1) {
        setCountdown((c) => c - 1);
      } else {
        setCountdown(null);
        beginLiveSingingFrom(pendingStartSecRef.current);
      }
    }, 750);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionState, countdown]);

  // Real-time player clock poll syncing active lyric line to instrumental timestamp
  useEffect(() => {
    if (sessionState !== 'singing' || flatTimedLines.length === 0) return;

    const interval = setInterval(() => {
      const nowSec = karaokeAudioEngine.getCurrentTime();
      setCurrentTrackTime(nowSec);

      let matched = null;
      for (let i = 0; i < flatTimedLines.length; i++) {
        if (nowSec >= flatTimedLines[i].timeSec - 0.15) {
          matched = flatTimedLines[i];
        } else {
          break;
        }
      }

      if (matched && matched.key !== activeLineKeyRef.current) {
        setActiveLineKey(matched.key);
      }

      if (matched) {
        const span = Math.max(1.2, (matched.endTimeSec || matched.timeSec + 3.5) - matched.timeSec);
        const pct = Math.min(100, Math.max(0, ((nowSec - matched.timeSec) / span) * 100));
        setLineProgress(pct);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [sessionState, flatTimedLines]);

  useEffect(() => {
    if (sessionState !== 'singing' || !activeLineKey) return;
    const target = lineRefs.current[activeLineKey];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineKey, sessionState]);

  const toggleRecordingPlayback = () => {
    if (!voiceRecordingUrl || !playbackAudioRef.current) return;

    if (isPlayingRecording) {
      karaokeAudioEngine.pause();
      playbackAudioRef.current.pause();
      setIsPlayingRecording(false);
    } else {
      const resumeAt = playbackAudioRef.current.currentTime || 0;
      karaokeAudioEngine.setVolume(backingVolume);
      karaokeAudioEngine.playFrom(sessionStartSecRef.current + resumeAt);
      playbackAudioRef.current.play().catch(() => {});
      setIsPlayingRecording(true);
    }
  };

  return (
    <div ref={pageRef} className="relative min-h-screen text-slate-100 pb-28 overflow-x-hidden">
      <WebGLShaderStage variant="pearl" />
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[1] pointer-events-none bg-gradient-to-b from-[#040406]/35 via-transparent to-[#040406]/75"
      />

      {voiceRecordingUrl && (
        <audio
          ref={playbackAudioRef}
          src={voiceRecordingUrl}
          onLoadedMetadata={(e) => setRecordedDurationSec(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setPlaybackTimeSec(e.currentTarget.currentTime || 0)}
          onEnded={() => stopRecordingPlayback()}
        />
      )}

      <div className="relative z-10 container mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12">
        {/* Header */}
        <header className="sing-hero-stagger mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full water-surface-clear mb-4">
              <span className="w-2 h-2 rounded-full bg-[#e6dec8] animate-pulse" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#e6dec8]">
                Sing Studio
              </span>
            </div>
            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white">
              Sing Her <span className="text-champagne">Songs</span>
            </h1>
            <p className="text-slate-300/90 text-sm sm:text-base mt-2 max-w-2xl font-light leading-relaxed">
              Pick a song and tap the Play icon on any paragraph to sing from there over full-length background music. Pause or Stop right beside the lyrics anytime.
            </p>
          </div>

          <button
            type="button"
            onClick={enableMicrophone}
            className={`px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-[0.16em] transition-all flex items-center gap-2 w-fit ${
              micReady
                ? 'bg-emerald-400/15 border border-emerald-300/45 text-emerald-200'
                : 'water-surface-clear text-white hover:border-white/40'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" />
            </svg>
            <span>{micReady ? 'Microphone Ready' : 'Enable Microphone'}</span>
          </button>
        </header>

        {micError && (
          <div className="mb-6 px-5 py-3 rounded-2xl water-surface-clear text-xs text-amber-200/95">
            {micError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT: SONG LIST */}
          <aside className="sing-hero-stagger lg:col-span-4 rounded-3xl water-surface p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white tracking-tight">Song List</h2>
              <span className="text-[11px] font-mono text-[#e6dec8]">{filteredSongs.length} Songs</span>
            </div>

            <div className="relative mb-3.5">
              <input
                type="text"
                placeholder="Search song..."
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

            <div className="max-h-[460px] lg:max-h-[640px] overflow-y-auto space-y-2 pr-1">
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

          {/* RIGHT: SONG BAR + RECORDING RESULT + INLINE LYRICS WITH PLAY/PAUSE/STOP */}
          <section className="sing-hero-stagger lg:col-span-8 space-y-6">
            {selectedSong && (
              <>
                {/* Compact Song Header */}
                <div className="rounded-3xl water-surface water-caustic p-5 sm:p-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.1]">
                    <div className="flex items-center gap-4">
                      <img
                        src={selectedSong.albumCover || '/hero.jpg'}
                        alt={selectedSong.title}
                        onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                        className="w-16 h-16 rounded-2xl object-cover border border-white/20 flex-shrink-0"
                      />
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                          {selectedSong.albumTitle}
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-0.5">
                          {selectedSong.title}
                        </h2>
                        <div className="text-xs text-slate-300 mt-1">
                          {loadingTrack
                            ? 'Loading full-length instrumental...'
                            : trackMeta
                            ? `Full Instrumental (${formatClock(trackMeta.durationSec)})`
                            : trackError || 'Select song'}
                        </div>
                      </div>
                    </div>

                    {sessionState !== 'singing' && sessionState !== 'paused' && (
                      <button
                        type="button"
                        onClick={() => startFromTimestamp(0)}
                        disabled={loadingTrack || loadingLyrics || !trackMeta || sessionState === 'countdown'}
                        className="px-7 py-3.5 rounded-full bg-[#f5f2eb] text-[#07080f] font-bold text-xs uppercase tracking-[0.18em] hover:bg-white transition-all shadow-[0_12px_36px_-8px_rgba(255,255,255,0.38)] flex items-center gap-2 disabled:opacity-45 w-fit"
                      >
                        <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
                          <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                        </svg>
                        <span>{sessionState === 'finished' ? 'Sing Again' : 'Start Song'}</span>
                      </button>
                    )}
                  </div>

                  {/* Hidden IFrame Audio Engine */}
                  <div
                    aria-hidden="true"
                    className="fixed bottom-0 right-0 w-[2px] h-[2px] opacity-0 pointer-events-none overflow-hidden"
                  >
                    <div id="yt-instrumental-slot" className="w-full h-full" />
                  </div>

                  {/* Clean Volume & Mic Meter */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-emerald-300 font-semibold uppercase tracking-[0.18em] text-[10px]">
                          Music Volume
                        </span>
                        <span className="font-mono text-[#e6dec8]">
                          {Math.round(backingVolume * 100)}% &bull; {formatClock(currentTrackTime)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        aria-label="Music Volume"
                        value={backingVolume}
                        onChange={(e) => setBackingVolume(parseFloat(e.target.value))}
                        className="w-full accent-[#e6dec8] cursor-pointer"
                      />
                    </div>

                    <div className="md:col-span-7 rounded-xl bg-[#05060a]/85 border border-white/[0.1] p-2.5">
                      <canvas ref={canvasRef} width={520} height={38} className="w-full h-9 block" />
                    </div>
                  </div>
                </div>

                {/* RECORDED PLAYBACK BAR (VOICE + MUSIC TOGETHER) */}
                {sessionState === 'finished' && (
                  <div className="rounded-3xl water-surface p-6 border border-[#e6dec8]/35 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                          Your Recording (Your Voice + Background Music)
                        </span>
                        <h3 className="text-xl font-bold text-white mt-0.5">{selectedSong.title}</h3>
                      </div>

                      {voiceRecordingUrl && (
                        <a
                          href={voiceRecordingUrl}
                          download={`${selectedSong.title.replace(/\s+/g, '_')}_my_vocals.webm`}
                          className="px-4 py-2 rounded-full water-surface-clear text-xs font-semibold uppercase tracking-[0.14em] text-[#e6dec8] hover:text-white"
                        >
                          Download Voice
                        </a>
                      )}
                    </div>

                    {voiceRecordingUrl ? (
                      <div className="p-4 rounded-2xl bg-[#05060b]/90 border border-white/[0.12] flex flex-col sm:flex-row items-center gap-4">
                        <button
                          type="button"
                          onClick={toggleRecordingPlayback}
                          className="px-6 py-2.5 rounded-full bg-[#f5f2eb] text-[#07080f] font-bold text-xs uppercase tracking-[0.16em] hover:bg-white transition-all flex-shrink-0 w-full sm:w-auto"
                        >
                          {isPlayingRecording ? 'Pause' : 'Play (Voice + Music)'}
                        </button>

                        <div className="w-full flex items-center gap-3">
                          <span className="text-xs font-mono text-slate-300 w-10">
                            {formatClock(playbackTimeSec)}
                          </span>
                          <div className="flex-grow h-1.5 rounded-full bg-white/15 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#e6dec8] to-[#7dd3fc] transition-all duration-100"
                              style={{
                                width: `${
                                  recordedDurationSec > 0
                                    ? Math.min(100, (playbackTimeSec / recordedDurationSec) * 100)
                                    : 0
                                }%`,
                              }}
                            />
                          </div>
                          <span className="text-xs font-mono text-slate-400 w-10 text-right">
                            {formatClock(recordedDurationSec)}
                          </span>
                        </div>

                        {isPlayingRecording && (
                          <button
                            type="button"
                            onClick={stopRecordingPlayback}
                            className="px-4 py-2 rounded-full water-surface-clear text-xs font-semibold text-rose-300 hover:text-white flex-shrink-0"
                          >
                            Stop
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-300">
                        Enable your microphone before singing to listen back or download your recording.
                      </p>
                    )}
                  </div>
                )}

                {/* UNIFIED LYRICS STAGE WITH PARAGRAPH PLAY ICONS & STICKY PAUSE + STOP RIGHT NEXT TO LYRICS */}
                <div className="relative rounded-3xl water-surface p-5 sm:p-8 min-h-[380px] flex flex-col overflow-hidden">
                  {sessionState === 'countdown' && countdown !== null && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#040408]/85 backdrop-blur-xl">
                      <span className="text-xs uppercase tracking-[0.34em] text-[#e6dec8] mb-3">
                        Starting at {formatClock(pendingStartSecRef.current)}
                      </span>
                      <div className="countdown-number text-7xl sm:text-8xl font-black text-white">
                        {countdown}
                      </div>
                    </div>
                  )}

                  {/* Sticky Controls Right Next to Lyrics Header */}
                  <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-white/[0.1] bg-[#090a12]/80 backdrop-blur-md -mx-5 -mt-5 px-5 pt-5 sm:-mx-8 sm:-mt-8 sm:px-8 sm:pt-6 rounded-t-3xl">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                        Lyrics
                      </span>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {sessionState === 'singing'
                          ? `Singing live • ${formatClock(currentTrackTime)}`
                          : sessionState === 'paused'
                          ? `Paused at ${formatClock(currentTrackTime)}`
                          : 'Tap the play icon above any paragraph to sing from there'}
                      </p>
                    </div>

                    {/* Two Clear Buttons Right Next to Lyrics: Pause/Resume & Stop */}
                    <div className="flex items-center gap-2.5">
                      {(sessionState === 'singing' || sessionState === 'paused') && (
                        <>
                          <button
                            type="button"
                            onClick={handlePauseResume}
                            className="px-5 py-2.5 rounded-full water-surface-clear text-white font-bold text-xs uppercase tracking-[0.16em] hover:border-white/40 transition-all flex items-center gap-1.5"
                          >
                            {sessionState === 'paused' ? (
                              <>
                                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                                  <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                                </svg>
                                <span>Resume</span>
                              </>
                            ) : (
                              <>
                                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                                  <path d="M5 4h3v12H5V4zm7 0h3v12h-3V4z" />
                                </svg>
                                <span>Pause</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTotalStop(true)}
                            className="px-5 py-2.5 rounded-full bg-rose-400 text-[#07080f] font-bold text-xs uppercase tracking-[0.16em] hover:bg-rose-300 transition-all shadow-lg flex items-center gap-1.5"
                          >
                            <span className="w-2.5 h-2.5 rounded-sm bg-[#07080f]" />
                            <span>Stop</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {loadingLyrics ? (
                    <div className="py-12 text-center text-sm text-slate-300">
                      Loading synced lyrics...
                    </div>
                  ) : (
                    <div className="space-y-8 py-2">
                      {paragraphs.map((p) => (
                        <div
                          key={p.index}
                          className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-5 sm:p-6 transition-colors hover:border-white/[0.14]"
                        >
                          {/* Small Play Icon Right On Top of Every Paragraph */}
                          <div className="flex items-center justify-between mb-4 pb-2.5 border-b border-white/[0.06]">
                            <button
                              type="button"
                              onClick={() => startFromTimestamp(p.startSec)}
                              title={`Play & sing from ${p.label} (${formatClock(p.startSec)})`}
                              className="inline-flex items-center gap-2.5 group text-left"
                            >
                              <span className="w-7 h-7 rounded-full bg-[#f5f2eb] text-[#07080f] flex items-center justify-center group-hover:scale-110 transition-transform shadow-md">
                                <svg className="w-3 h-3 fill-current ml-0.5" viewBox="0 0 20 20">
                                  <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                                </svg>
                              </span>
                              <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#e6dec8] group-hover:text-white transition-colors">
                                {p.label} &bull; {formatClock(p.startSec)}
                              </span>
                            </button>
                          </div>

                          {/* Lines Inside This Paragraph */}
                          <div className="space-y-3 text-center">
                            {p.lines.map((lineObj, lIdx) => {
                              const key = `${p.index}-${lIdx}`;
                              const isActive =
                                (sessionState === 'singing' || sessionState === 'paused') &&
                                activeLineKey === key;

                              return (
                                <div
                                  key={key}
                                  ref={(el) => {
                                    lineRefs.current[key] = el;
                                  }}
                                  className={`py-1 px-3 rounded-xl transition-all duration-300 ${
                                    isActive ? 'bg-white/[0.09] scale-[1.02]' : ''
                                  }`}
                                >
                                  <div className="relative inline-block">
                                    <p
                                      className={`text-base sm:text-xl md:text-2xl font-bold tracking-tight transition-all duration-300 ${
                                        isActive
                                          ? 'text-white drop-shadow-[0_4px_20px_rgba(167,139,250,0.4)]'
                                          : 'text-slate-300/85'
                                      }`}
                                    >
                                      {lineObj.text}
                                    </p>

                                    {isActive && (
                                      <div className="mt-1.5 h-[3px] w-full rounded-full bg-white/15 overflow-hidden">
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
                        </div>
                      ))}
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
