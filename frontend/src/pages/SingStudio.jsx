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

  const [trackMeta, setTrackMeta] = useState(null);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [trackError, setTrackError] = useState('');

  const [paragraphs, setParagraphs] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [loadingLyrics, setLoadingLyrics] = useState(false);

  // 'idle' | 'countdown' | 'singing' | 'paused' | 'finished'
  const [sessionState, setSessionState] = useState('idle');
  const [countdown, setCountdown] = useState(null);
  const [backingVolume, setBackingVolume] = useState(0.8);
  const [currentTrackTime, setCurrentTrackTime] = useState(0);
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const [lineProgress, setLineProgress] = useState(0);

  // Ephemeral mic recording (RAM only — never stored on device unless user clicks Download)
  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState('');
  const [voiceRecordingUrl, setVoiceRecordingUrl] = useState(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [playbackTimeSec, setPlaybackTimeSec] = useState(0);
  const [isPlayingRecording, setIsPlayingRecording] = useState(false);

  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const lineRefs = useRef([]);
  const playbackAudioRef = useRef(null);

  const micStreamRef = useRef(null);
  const analyserRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const visualizerRafRef = useRef(null);
  const sessionStartSecRef = useRef(0);
  const activeLineIdxRef = useRef(0);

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
      sessionStartSec: minStart !== null ? Math.max(0, minStart - 1.0) : 0,
      sessionEndSec: maxEnd,
    };
  }, [paragraphs, selectedIndices]);

  useEffect(() => {
    activeLineIdxRef.current = activeLineIdx;
  }, [activeLineIdx]);

  // Stop recording playback cleanly (stops both voice + background music)
  const stopRecordingPlayback = useCallback(() => {
    karaokeAudioEngine.stop();
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
    }
    setPlaybackTimeSec(0);
    setIsPlayingRecording(false);
  }, []);

  // Total Stop during singing: stops music completely + finalizes recording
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

  // Pause or Resume cleanly mid-singing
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
      if (e.key === 'Escape' && (sessionState === 'singing' || sessionState === 'paused' || sessionState === 'countdown')) {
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

  // Load full-length instrumental + synced lyrics whenever song changes
  useEffect(() => {
    if (!selectedSong) return;
    let cancelled = false;

    stopRecordingPlayback();
    handleTotalStop(false);
    setActiveLineIdx(0);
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
      { y: 16, opacity: 0.5 },
      { y: 0, opacity: 1, duration: 0.65, stagger: 0.08, ease: 'power3.out' }
    );
  }, { scope: pageRef });

  useEffect(() => {
    karaokeAudioEngine.setVolume(backingVolume);
  }, [backingVolume]);

  // 60fps Microphone Visualizer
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

  const beginLiveSinging = () => {
    if (globalPlaying) {
      toggleGlobalPlay();
    }
    stopRecordingPlayback();

    activeLineIdxRef.current = 0;
    sessionStartSecRef.current = sessionStartSec;

    setActiveLineIdx(0);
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
    karaokeAudioEngine.playFrom(sessionStartSec);
    setSessionState('singing');
  };

  const handleStartSingingClick = async () => {
    if (activeLines.length === 0) {
      toast.error('Select at least one paragraph to sing.');
      return;
    }
    if (!trackMeta?.youtubeVideoId) {
      toast.error('Background music is still loading.');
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
        { scale: 1.6, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.5, ease: 'expo.out' }
      );
    }

    const timer = setTimeout(() => {
      if (countdown > 1) {
        setCountdown((c) => c - 1);
      } else {
        setCountdown(null);
        beginLiveSinging();
      }
    }, 750);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionState, countdown]);

  // Sync active lyric line smoothly with instrumental clock while singing
  useEffect(() => {
    if (sessionState !== 'singing' || activeLines.length === 0) return;

    const interval = setInterval(() => {
      const nowSec = karaokeAudioEngine.getCurrentTime();
      setCurrentTrackTime(nowSec);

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

      if (sessionEndSec > 0 && nowSec >= sessionEndSec + 1.5 && nowSec > sessionStartSec + 3) {
        handleTotalStop(true);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [sessionState, activeLines, sessionStartSec, sessionEndSec, handleTotalStop]);

  useEffect(() => {
    if (sessionState !== 'singing') return;
    const target = lineRefs.current[activeLineIdx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIdx, sessionState]);

  // Unified Recording Player: plays BOTH recorded voice AND exact background music together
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

  const toggleParagraph = (index) => {
    if (sessionState === 'singing' || sessionState === 'paused') return;
    setSelectedIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const selectAllParagraphs = () => {
    if (sessionState === 'singing' || sessionState === 'paused') return;
    setSelectedIndices(paragraphs.map((p) => p.index));
  };

  const selectSingleParagraph = (idx) => {
    if (sessionState === 'singing' || sessionState === 'paused') return;
    setSelectedIndices([idx]);
  };

  return (
    <div ref={pageRef} className="relative min-h-screen text-slate-100 pb-28 overflow-x-hidden">
      <WebGLShaderStage variant="pearl" />
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[1] pointer-events-none bg-gradient-to-b from-[#040406]/35 via-transparent to-[#040406]/75"
      />

      {/* Hidden ephemeral audio element synced locked with instrumental when listening back */}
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
        {/* Clean Header */}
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
              Pick a song, choose the paragraph(s) you want to sing, and perform over the full-length background music. Pause anytime or Stop completely. Nothing touches your device storage unless you download.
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

          {/* RIGHT: CLEAN VOCAL STAGE */}
          <section className="sing-hero-stagger lg:col-span-8 space-y-6">
            {selectedSong && (
              <>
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
                            ? `Instrumental (${formatClock(trackMeta.durationSec)}) • Singing ${formatClock(sessionStartSec)} – ${formatClock(sessionEndSec)}`
                            : trackError || 'Select song'}
                        </div>
                      </div>
                    </div>

                    {/* Simple Start / Pause / Resume / Total Stop Controls */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      {sessionState === 'singing' || sessionState === 'paused' ? (
                        <>
                          <button
                            type="button"
                            onClick={handlePauseResume}
                            className="px-6 py-3 rounded-full water-surface-clear text-white font-bold text-xs uppercase tracking-[0.16em] hover:border-white/40 transition-all"
                          >
                            {sessionState === 'paused' ? 'Resume' : 'Pause'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTotalStop(true)}
                            className="px-6 py-3 rounded-full bg-rose-400 text-[#07080f] font-bold text-xs uppercase tracking-[0.16em] hover:bg-rose-300 transition-all shadow-lg"
                          >
                            Stop
                          </button>
                        </>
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

                  {/* Invisible Full-Length Audio Engine + Clean Volume & Mic Meter */}
                  <div
                    aria-hidden="true"
                    className="fixed bottom-0 right-0 w-[2px] h-[2px] opacity-0 pointer-events-none overflow-hidden"
                  >
                    <div id="yt-instrumental-slot" className="w-full h-full" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-emerald-300 font-semibold uppercase tracking-[0.18em] text-[10px]">
                          Background Music Ready
                        </span>
                        <span className="font-mono text-[#e6dec8]">{formatClock(currentTrackTime)}</span>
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

                {/* SINGLE SIMPLE RECORDING PLAYBACK CARD (VOICE + BACKGROUND MUSIC TOGETHER) */}
                {sessionState === 'finished' && (
                  <div className="rounded-3xl water-surface p-6 border border-[#e6dec8]/35 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                          Your Recording (Your Voice + Background Music)
                        </span>
                        <h3 className="text-xl font-bold text-white mt-0.5">
                          {selectedSong.title}
                        </h3>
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
                          {isPlayingRecording ? 'Pause Recording' : 'Play (Voice + Music)'}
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
                        Enable your microphone before singing to listen back or download your vocal recording.
                      </p>
                    )}
                  </div>
                )}

                {/* 1. PARAGRAPH PICKER */}
                <div className="rounded-3xl water-surface p-5 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="text-lg font-bold text-white tracking-tight">
                        1. Select Paragraph(s) to Sing
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Pick any paragraph(s) or click &ldquo;Sing Only This&rdquo; to jump directly there in the song.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={selectAllParagraphs}
                      className="px-3.5 py-1.5 rounded-full water-surface-clear text-[11px] font-semibold text-slate-200 hover:text-white"
                    >
                      Full Song
                    </button>
                  </div>

                  {loadingLyrics ? (
                    <div className="py-8 text-center text-sm text-slate-300">
                      Loading synced lyrics...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[270px] overflow-y-auto pr-1">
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

                {/* 2. SYNCHRONIZED LYRIC TELEPROMPTER */}
                <div className="relative rounded-3xl water-surface p-6 sm:p-10 min-h-[300px] flex flex-col justify-center overflow-hidden">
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

                  {sessionState === 'paused' && (
                    <div className="mb-4 px-4 py-2 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-200 text-xs font-semibold uppercase tracking-[0.2em] text-center mx-auto">
                      Paused at {formatClock(currentTrackTime)} &mdash; Click Resume or Stop
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-6 pb-3 border-b border-white/[0.08]">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                      2. Lyrics
                    </span>
                    <span className="text-xs text-slate-400">
                      {sessionState === 'singing'
                        ? 'Singing live • Press Pause or Stop anytime'
                        : sessionState === 'paused'
                        ? 'Paused'
                        : 'Select paragraphs and click Start Singing'}
                    </span>
                  </div>

                  {activeLines.length === 0 ? (
                    <div className="py-10 text-center text-slate-300 text-sm">
                      Select at least one paragraph above.
                    </div>
                  ) : (
                    <div className="max-h-[320px] overflow-y-auto space-y-4 pr-2 py-4 text-center">
                      {activeLines.map((lineObj, idx) => {
                        const isActive =
                          (sessionState === 'singing' || sessionState === 'paused') &&
                          idx === activeLineIdx;
                        const isPast =
                          (sessionState === 'singing' || sessionState === 'paused') &&
                          idx < activeLineIdx;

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
