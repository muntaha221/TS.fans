import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import toast from 'react-hot-toast';
import discographyService from '../services/discographyService';
import { fetchLiveLyrics } from '../services/lyricsService';
import karaokeAudioEngine from '../services/karaokeAudioEngine';
import { usePlayer } from '../context/PlayerContext';
import WebGLShaderStage from '../components/WebGLShaderStage';

function parseLyricsIntoParagraphs(rawLyrics, songTitle) {
  const cleanText = (rawLyrics || '').trim();
  if (!cleanText || cleanText.length < 15) {
    return [
      {
        index: 0,
        label: 'Verse 1 (Freestyle)',
        lines: [
          `Sing your heart out to "${songTitle}"`,
          'Follow the studio tempo and let your voice lead',
          'Every lyric becomes yours under the stage lights',
        ],
      },
    ];
  }

  const blocks = cleanText.split(/\n\s*\n/).filter((b) => b.trim().length > 0);
  return blocks.map((block, idx) => {
    const rawLines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let label = `Paragraph ${idx + 1}`;
    let lines = rawLines;

    if (rawLines.length > 0 && /^\[.*\]$/.test(rawLines[0])) {
      label = rawLines[0].replace(/[[\]]/g, '').trim();
      lines = rawLines.slice(1);
    }

    if (lines.length === 0) {
      lines = [label];
    }

    return {
      index: idx,
      label,
      lines,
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
  const [selectedSong, setSelectedSong] = useState(() => allSongs[0] || null);
  const [paragraphs, setParagraphs] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [loadingLyrics, setLoadingLyrics] = useState(false);

  // Singing session state
  const [backingMode, setBackingMode] = useState('instrumental'); // 'instrumental' | 'guide'
  const [backingVolume, setBackingVolume] = useState(0.65);
  const [paceMultiplier, setPaceMultiplier] = useState(1.0);
  const [countdown, setCountdown] = useState(null); // null | 3 | 2 | 1
  const [sessionState, setSessionState] = useState('idle'); // 'idle' | 'countdown' | 'singing' | 'finished'

  // Synced karaoke line tracking
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const [lineProgress, setLineProgress] = useState(0); // 0..100
  const [vocalScore, setVocalScore] = useState(0);
  const [syncScore, setSyncScore] = useState(0);

  // Mic & recording state
  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState('');
  const [monitorMic, setMonitorMic] = useState(false);
  const [recordedVoiceUrl, setRecordedVoiceUrl] = useState(null);
  const [recordedMixUrl, setRecordedMixUrl] = useState(null);

  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const teleprompterRef = useRef(null);
  const lineRefs = useRef([]);

  // Audio / Mic refs
  const micStreamRef = useRef(null);
  const analyserRef = useRef(null);
  const voiceRecorderRef = useRef(null);
  const mixRecorderRef = useRef(null);
  const voiceChunksRef = useRef([]);
  const mixChunksRef = useRef([]);
  const visualizerRafRef = useRef(null);
  const vocalEnergyAccRef = useRef({ samples: 0, activeSamples: 0 });
  const lineSyncRef = useRef({});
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

  // Build flat karaoke lines from user-selected paragraphs
  const activeLines = useMemo(() => {
    const sorted = [...selectedIndices].sort((a, b) => a - b);
    const flat = [];
    sorted.forEach((pIdx) => {
      const p = paragraphs[pIdx];
      if (!p) return;
      p.lines.forEach((text, lIdx) => {
        flat.push({
          paragraphIndex: pIdx,
          paragraphLabel: p.label,
          isFirstInParagraph: lIdx === 0,
          text,
        });
      });
    });
    return flat;
  }, [paragraphs, selectedIndices]);

  // Keep activeLineIdxRef in sync for 60fps analyzer loop
  useEffect(() => {
    activeLineIdxRef.current = activeLineIdx;
  }, [activeLineIdx]);

  // Cleanup everything on unmount
  const stopAudioEngines = useCallback(() => {
    karaokeAudioEngine.stop();
    [voiceRecorderRef.current, mixRecorderRef.current].forEach((rec) => {
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore stop race
        }
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      stopAudioEngines();
      if (visualizerRafRef.current) cancelAnimationFrame(visualizerRafRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [stopAudioEngines]);

  // Load lyrics & parse paragraphs whenever selectedSong changes
  useEffect(() => {
    if (!selectedSong) return;
    let cancelled = false;

    stopAudioEngines();
    setSessionState('idle');
    setCountdown(null);
    setActiveLineIdx(0);
    setLineProgress(0);
    setRecordedVoiceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setRecordedMixUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    const loadLyrics = async () => {
      setLoadingLyrics(true);
      let raw = selectedSong.lyrics;
      if (!raw || raw.length < 30) {
        const fetched = await fetchLiveLyrics(selectedSong.title);
        if (fetched) raw = fetched;
      }
      if (cancelled) return;
      const parsed = parseLyricsIntoParagraphs(raw, selectedSong.title);
      setParagraphs(parsed);
      // Select first 2 paragraphs by default so user can jump right in or pick specific ones
      setSelectedIndices(parsed.slice(0, Math.min(2, parsed.length)).map((p) => p.index));
      setLoadingLyrics(false);
    };

    loadLyrics();
    return () => {
      cancelled = true;
    };
  }, [selectedSong, stopAudioEngines]);

  // GSAP entrance animations
  useGSAP(() => {
    gsap.fromTo(
      '.sing-hero-stagger',
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.9, stagger: 0.1, ease: 'power3.out' }
    );
  }, { scope: pageRef });

  // Sync backing volume & vocal-cut mode dynamically
  useEffect(() => {
    karaokeAudioEngine.setVolume(backingVolume);
  }, [backingVolume]);

  useEffect(() => {
    karaokeAudioEngine.setVocalCut(backingMode === 'instrumental');
  }, [backingMode]);

  // Sync mic speaker monitoring gain
  useEffect(() => {
    karaokeAudioEngine.setMonitor(monitorMic);
  }, [monitorMic]);

  // Live 60fps Vocal Visualizer Loop
  const startVisualizer = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 42;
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
          // Gentle visual idle pulse when mic isn't connected
          level = 0.14 + Math.abs(Math.sin(performance.now() * 0.004 + i * 0.35)) * 0.28;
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

    if (visualizerRafRef.current) cancelAnimationFrame(visualizerRafRef.current);
    visualizerRafRef.current = requestAnimationFrame(draw);
  }, [sessionState]);

  useEffect(() => {
    startVisualizer();
    return () => {
      if (visualizerRafRef.current) cancelAnimationFrame(visualizerRafRef.current);
    };
  }, [startVisualizer]);

  const enableMicrophone = async () => {
    if (micReady && micStreamRef.current) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const { analyser } = karaokeAudioEngine.attachMicrophone(stream, monitorMic);
      analyserRef.current = analyser;

      setMicReady(true);
      setMicError('');
      toast.success('Studio microphone live');
      return true;
    } catch (err) {
      setMicError(err?.message || 'Microphone access denied — running in Lyrics Practice Mode.');
      toast('Microphone unavailable — practice with backing track & lyrics!', { icon: '🎙️' });
      return false;
    }
  };

  const beginLiveSinging = async () => {
    if (globalPlaying) {
      toggleGlobalPlay();
    }

    vocalEnergyAccRef.current = { samples: 0, activeSamples: 0 };
    lineSyncRef.current = {};
    activeLineIdxRef.current = 0;
    setActiveLineIdx(0);
    setLineProgress(0);
    setVocalScore(0);
    setSyncScore(0);
    setRecordedVoiceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setRecordedMixUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    // Request mic if not ready yet
    if (!micReady) {
      await enableMicrophone();
    }

    // Record Voice-Only Take + Full Studio Mix (Voice + Exact Backing Music)
    if (typeof MediaRecorder !== 'undefined') {
      if (micStreamRef.current) {
        try {
          voiceChunksRef.current = [];
          const voiceRec = new MediaRecorder(micStreamRef.current);
          voiceRec.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) voiceChunksRef.current.push(e.data);
          };
          voiceRec.onstop = () => {
            if (voiceChunksRef.current.length > 0) {
              const blob = new Blob(voiceChunksRef.current, { type: voiceRec.mimeType || 'audio/webm' });
              setRecordedVoiceUrl(URL.createObjectURL(blob));
            }
          };
          voiceRecorderRef.current = voiceRec;
          voiceRec.start(250);
        } catch {
          // voice recorder unsupported
        }
      }

      const mixStream = karaokeAudioEngine.getMixStream();
      if (mixStream) {
        try {
          mixChunksRef.current = [];
          const mixRec = new MediaRecorder(mixStream);
          mixRec.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) mixChunksRef.current.push(e.data);
          };
          mixRec.onstop = () => {
            if (mixChunksRef.current.length > 0) {
              const blob = new Blob(mixChunksRef.current, { type: mixRec.mimeType || 'audio/webm' });
              setRecordedMixUrl(URL.createObjectURL(blob));
            }
          };
          mixRecorderRef.current = mixRec;
          mixRec.start(250);
        } catch {
          // mix recorder unsupported
        }
      }
    }

    // Launch exact song audio with real-time Web Audio stereo vocal cancellation
    karaokeAudioEngine.setVolume(backingVolume);
    const started = await karaokeAudioEngine.start(selectedSong, backingMode === 'instrumental');
    if (!started) {
      toast('Audio preview unavailable for this track — singing with lyric teleprompter');
    }

    setSessionState('singing');
  };

  const handleStartSingingClick = () => {
    if (activeLines.length === 0) {
      toast.error('Select at least one paragraph to sing.');
      return;
    }
    if (sessionState === 'countdown' || sessionState === 'singing') return;

    setSessionState('countdown');
    setCountdown(3);
  };

  // GSAP 3-2-1 Countdown Effect
  useEffect(() => {
    if (sessionState !== 'countdown' || countdown === null) return;

    const el = document.querySelector('.countdown-number');
    if (el) {
      gsap.fromTo(
        el,
        { scale: 1.7, opacity: 0 },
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
    }, 850);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionState, countdown]);

  const finishSingingSession = useCallback(() => {
    stopAudioEngines();
    const { samples, activeSamples } = vocalEnergyAccRef.current;
    const ratio = samples > 0 ? activeSamples / samples : 0;
    const lineEntries = Object.values(lineSyncRef.current);
    const syncedLines = lineEntries.filter((e) => e.total > 0 && e.hits / e.total >= 0.2).length;
    const syncRatio = lineEntries.length > 0 ? syncedLines / lineEntries.length : 0;

    if (micReady && samples > 0) {
      setSyncScore(Math.min(99, Math.max(45, Math.round(52 + syncRatio * 47))));
      setVocalScore(Math.min(99, Math.max(50, Math.round(55 + ratio * 44))));
    } else {
      setSyncScore(0);
      setVocalScore(0);
    }
    setSessionState('finished');
  }, [stopAudioEngines, micReady]);

  // Synchronized Karaoke Line & Sweep Timer while singing
  useEffect(() => {
    if (sessionState !== 'singing' || activeLines.length === 0) return;

    const currentLineObj = activeLines[activeLineIdx];
    const charCount = currentLineObj?.text?.length || 30;
    const baseMs = Math.max(2400, Math.min(5400, 1700 + charCount * 52));
    const lineDurationMs = baseMs / paceMultiplier;

    const startTime = performance.now();
    let rafId = null;

    const tick = (now) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, (elapsed / lineDurationMs) * 100);
      setLineProgress(pct);

      if (elapsed >= lineDurationMs) {
        if (activeLineIdx + 1 < activeLines.length) {
          setActiveLineIdx((idx) => idx + 1);
        } else {
          finishSingingSession();
          return;
        }
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [sessionState, activeLineIdx, activeLines, paceMultiplier, finishSingingSession]);

  // Keep active karaoke lyric centered smoothly
  useEffect(() => {
    if (sessionState !== 'singing') return;
    const target = lineRefs.current[activeLineIdx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIdx, sessionState]);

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

  const selectChorusOnly = () => {
    if (sessionState === 'singing') return;
    const chorusIndices = paragraphs
      .filter((p) => p.label.toLowerCase().includes('chorus'))
      .map((p) => p.index);
    setSelectedIndices(chorusIndices.length > 0 ? chorusIndices : [0]);
  };

  const jumpToLine = (idx) => {
    if (sessionState === 'singing') {
      setActiveLineIdx(idx);
      setLineProgress(0);
    }
  };

  return (
    <div ref={pageRef} className="relative min-h-screen text-slate-100 pb-28 overflow-x-hidden">
      <WebGLShaderStage variant="pearl" />
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[1] pointer-events-none bg-gradient-to-b from-[#040406]/35 via-transparent to-[#040406]/75"
      />

      <div className="relative z-10 container mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12">
        {/* Header */}
        <header className="sing-hero-stagger mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full water-surface-clear mb-4">
              <span className="w-2 h-2 rounded-full bg-[#f1e8d3] animate-pulse" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#f1e8d3]">
                StarMaker Vocal Booth
              </span>
            </div>
            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white">
              Sing Her <span className="text-champagne">Songs</span>
            </h1>
            <p className="text-slate-200/85 text-sm sm:text-base mt-2.5 max-w-2xl font-light leading-relaxed">
              Choose any Taylor Swift song, select the exact paragraphs you want to perform, sing with pure instrumental background music on your mic, and replay your take.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={enableMicrophone}
              className={`px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-[0.16em] transition-all flex items-center gap-2 ${
                micReady
                  ? 'bg-emerald-400/20 border border-emerald-300/50 text-emerald-200'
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
                    ? 'bg-white text-[#101426] border-white'
                    : 'water-surface-clear text-slate-200 hover:text-white'
                }`}
                title="Use headphones before enabling live speaker monitor to avoid echo"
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

        {/* Main Studio Grid: Song Catalog (Left) + Vocal Booth (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT: ALL SONGS SELECTOR */}
          <aside className="sing-hero-stagger lg:col-span-4 rounded-3xl water-surface p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white tracking-tight">Song Catalog</h2>
              <span className="text-[11px] font-mono text-[#f1e8d3]">{filteredSongs.length} Tracks</span>
            </div>

            {/* Search */}
            <div className="relative mb-3.5">
              <input
                type="text"
                placeholder="Search any song or era..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white/[0.07] border border-white/[0.15] text-sm text-white placeholder-slate-400 focus:outline-none focus:border-[#f1e8d3]/60"
              />
            </div>

            {/* Era Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 hide-scrollbar">
              {['All', ...albums.map((a) => a.title)].map((era) => (
                <button
                  key={era}
                  type="button"
                  onClick={() => setSelectedEra(era)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all ${
                    selectedEra === era
                      ? 'bg-white text-[#101426]'
                      : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.14]'
                  }`}
                >
                  {era === 'All' ? 'All Eras' : era.replace(" (Taylor's Version)", '')}
                </button>
              ))}
            </div>

            {/* Scrollable Song List */}
            <div className="max-h-[480px] lg:max-h-[600px] overflow-y-auto space-y-2 pr-1">
              {filteredSongs.map((song) => {
                const isSelected = selectedSong?._id === song._id;
                return (
                  <button
                    key={song._id}
                    type="button"
                    onClick={() => setSelectedSong(song)}
                    className={`w-full text-left flex items-center gap-3 p-2.5 rounded-2xl transition-all border ${
                      isSelected
                        ? 'bg-white/[0.16] border-[#f1e8d3]/60 shadow-lg'
                        : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.09]'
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
                      <div className="text-[11px] text-slate-300/80 truncate">{song.albumTitle}</div>
                    </div>
                    <span className="text-[10px] font-mono text-[#f1e8d3] flex-shrink-0">
                      {song.duration || '3:30'}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* RIGHT: VOCAL BOOTH & PARAGRAPH KARAOKE STAGE */}
          <section className="sing-hero-stagger lg:col-span-8 space-y-6">
            {selectedSong && (
              <>
                {/* Selected Track Stage Header & Controls */}
                <div className="rounded-3xl water-surface water-caustic p-5 sm:p-7">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-white/[0.12]">
                    <div className="flex items-center gap-4">
                      <img
                        src={selectedSong.albumCover || '/hero.jpg'}
                        alt={selectedSong.title}
                        onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-white/20 shadow-xl"
                      />
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#f1e8d3]">
                          {selectedSong.albumTitle}
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-0.5">
                          {selectedSong.title}
                        </h2>
                        <div className="text-xs text-slate-300 mt-1">
                          {selectedIndices.length} of {paragraphs.length} paragraphs selected
                        </div>
                      </div>
                    </div>

                    {/* Start / Stop Singing Button */}
                    <div className="flex items-center gap-3">
                      {sessionState === 'singing' ? (
                        <button
                          type="button"
                          onClick={finishSingingSession}
                          className="px-6 py-3.5 rounded-full bg-rose-400 text-[#0c0e1c] font-bold text-xs uppercase tracking-[0.18em] hover:bg-rose-300 transition-all shadow-lg flex items-center gap-2"
                        >
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#0c0e1c]" />
                          <span>Finish &amp; Review</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStartSingingClick}
                          disabled={loadingLyrics || sessionState === 'countdown'}
                          className="px-7 py-3.5 rounded-full bg-[#f5f2eb] text-[#0c0e1c] font-bold text-xs uppercase tracking-[0.18em] hover:bg-white transition-all shadow-[0_12px_36px_-8px_rgba(255,255,255,0.45)] flex items-center gap-2 disabled:opacity-50"
                        >
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
                            <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                          </svg>
                          <span>{sessionState === 'finished' ? 'Sing Again' : 'Start Singing'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Studio Mix & Pace Controls */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-5 items-center">
                    {/* Backing Track Mode */}
                    <div className="md:col-span-6">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-300 mb-2">
                        Background Music Mode
                      </span>
                      <div className="inline-flex flex-wrap p-1 rounded-full bg-white/[0.06] border border-white/[0.12]">
                        <button
                          type="button"
                          onClick={() => setBackingMode('instrumental')}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all ${
                            backingMode === 'instrumental'
                              ? 'bg-white text-[#07080f]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Vocals Removed
                        </button>
                        <button
                          type="button"
                          onClick={() => setBackingMode('guide')}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all ${
                            backingMode === 'guide'
                              ? 'bg-white text-[#07080f]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          + Original Guide
                        </button>
                      </div>
                    </div>

                    {/* Backing Music Volume */}
                    <div className="md:col-span-3">
                      <div className="flex justify-between text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-300 mb-2">
                        <span>Music Vol</span>
                        <span className="font-mono text-[#f1e8d3]">{Math.round(backingVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={backingVolume}
                        onChange={(e) => setBackingVolume(parseFloat(e.target.value))}
                        className="w-full accent-[#f1e8d3] cursor-pointer"
                      />
                    </div>

                    {/* Lyric Tempo Pace */}
                    <div className="md:col-span-3">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-300 mb-2">
                        Lyric Scroll Pace
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[0.8, 1.0, 1.25].map((pace) => (
                          <button
                            key={pace}
                            type="button"
                            onClick={() => setPaceMultiplier(pace)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-mono font-semibold border transition-all ${
                              paceMultiplier === pace
                                ? 'bg-white text-[#101426] border-white'
                                : 'bg-white/[0.05] text-slate-300 border-white/[0.12] hover:text-white'
                            }`}
                          >
                            {pace}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Real-time 60fps Vocal Visualizer Canvas */}
                  <div className="mt-5 rounded-2xl bg-[#0e1326]/65 border border-white/[0.12] p-3">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-slate-300/80 mb-2 px-1">
                      <span>{micReady ? 'Live Vocal Spectrum' : 'Studio Rhythm Monitor'}</span>
                      <span>
                        {sessionState === 'singing'
                          ? `Line ${activeLineIdx + 1} / ${activeLines.length}`
                          : 'Ready'}
                      </span>
                    </div>
                    <canvas ref={canvasRef} width={720} height={64} className="w-full h-14 block" />
                  </div>
                </div>

                {/* POST-SING RECORDING & STARMAKER SYNC SCORE CARD */}
                {sessionState === 'finished' && (
                  <div className="rounded-3xl water-surface p-6 border border-[#f1e8d3]/35 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#f1e8d3]">
                          StarMaker Stage Review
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
                            'Practice Session Complete'
                          )}
                        </h3>
                      </div>

                      {micReady && (
                        <div className="flex items-center gap-3">
                          <div className="px-4 py-2 rounded-2xl bg-white/[0.06] border border-white/[0.12] text-center">
                            <div className="text-lg font-black font-mono text-[#7dd3fc]">{syncScore}%</div>
                            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-300">
                              Lyric Sync
                            </div>
                          </div>
                          <div className="px-4 py-2 rounded-2xl bg-white/[0.06] border border-white/[0.12] text-center">
                            <div className="text-lg font-black font-mono text-[#f1e8d3]">{vocalScore}%</div>
                            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-300">
                              Vocal Energy
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {recordedMixUrl || recordedVoiceUrl ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {recordedMixUrl && (
                          <div className="p-4 rounded-2xl bg-[#07080f]/80 border border-white/[0.12] space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-white">
                                Full Studio Mix (Voice + Music)
                              </span>
                              <a
                                href={recordedMixUrl}
                                download={`${selectedSong.title.replace(/\s+/g, '_')}_studio_mix.webm`}
                                className="text-[11px] font-semibold text-[#f1e8d3] hover:text-white underline"
                              >
                                Download
                              </a>
                            </div>
                            <audio controls src={recordedMixUrl} className="w-full h-10" />
                          </div>
                        )}

                        {recordedVoiceUrl && (
                          <div className="p-4 rounded-2xl bg-[#07080f]/80 border border-white/[0.12] space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-200">
                                Your Voice Only
                              </span>
                              <a
                                href={recordedVoiceUrl}
                                download={`${selectedSong.title.replace(/\s+/g, '_')}_voice.webm`}
                                className="text-[11px] font-semibold text-[#c4b5fd] hover:text-white underline"
                              >
                                Download
                              </a>
                            </div>
                            <audio controls src={recordedVoiceUrl} className="w-full h-10" />
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-300">
                        Tip: Enable your microphone before singing to score real-time lyric synchronization, listen to your voice + music mix, and download your recording.
                      </p>
                    )}
                  </div>
                )}

                {/* STEP A: PARAGRAPH / STANZA PICKER */}
                <div className="rounded-3xl water-surface p-5 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <div>
                      <h3 className="text-lg font-bold text-white tracking-tight">
                        1. Select Paragraphs to Sing
                      </h3>
                      <p className="text-xs text-slate-300/80 mt-0.5">
                        Tap any stanza below to include or focus on just that part of the song.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={selectAllParagraphs}
                        className="px-3.5 py-1.5 rounded-full water-surface-clear text-[11px] font-semibold text-slate-200 hover:text-white"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={selectChorusOnly}
                        className="px-3.5 py-1.5 rounded-full water-surface-clear text-[11px] font-semibold text-[#f1e8d3] hover:text-white"
                      >
                        Chorus Focus
                      </button>
                    </div>
                  </div>

                  {loadingLyrics ? (
                    <div className="py-10 text-center text-sm text-slate-300">
                      Loading song paragraphs from archive...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[300px] overflow-y-auto pr-1">
                      {paragraphs.map((p) => {
                        const checked = selectedIndices.includes(p.index);
                        return (
                          <button
                            key={p.index}
                            type="button"
                            onClick={() => toggleParagraph(p.index)}
                            className={`text-left p-4 rounded-2xl border transition-all ${
                              checked
                                ? 'bg-white/[0.14] border-[#f1e8d3]/70 shadow-md'
                                : 'bg-white/[0.03] border-white/[0.08] opacity-65 hover:opacity-100'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#f1e8d3]">
                                {p.label}
                              </span>
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] ${
                                  checked
                                    ? 'bg-[#f1e8d3] text-[#101426] border-[#f1e8d3]'
                                    : 'border-white/30 text-transparent'
                                }`}
                              >
                                &#10003;
                              </span>
                            </div>
                            <p className="text-xs text-slate-200 line-clamp-3 leading-relaxed">
                              {p.lines.join(' / ')}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* STEP B: SYNCHRONIZED STARMAKER KARAOKE TELEPROMPTER */}
                <div className="relative rounded-3xl water-surface p-6 sm:p-10 min-h-[340px] flex flex-col justify-center overflow-hidden">
                  {/* GSAP Stage Countdown Overlay */}
                  {sessionState === 'countdown' && countdown !== null && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#101426]/80 backdrop-blur-xl">
                      <span className="text-xs uppercase tracking-[0.34em] text-[#f1e8d3] mb-3">
                        Get Ready to Sing
                      </span>
                      <div className="countdown-number text-7xl sm:text-8xl font-black text-white">
                        {countdown}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-6 pb-3 border-b border-white/[0.1]">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#f1e8d3]">
                      2. Synchronized Lyric Stage
                    </span>
                    <span className="text-xs text-slate-300">
                      {sessionState === 'singing'
                        ? 'Sing along with the highlighted line'
                        : 'Click Start Singing above when ready'}
                    </span>
                  </div>

                  {activeLines.length === 0 ? (
                    <div className="py-12 text-center text-slate-300 text-sm">
                      Select at least one paragraph above to queue lyrics on stage.
                    </div>
                  ) : (
                    <div
                      ref={teleprompterRef}
                      className="max-h-[360px] overflow-y-auto space-y-4 pr-2 py-4 text-center"
                    >
                      {activeLines.map((lineObj, idx) => {
                        const isActive = sessionState === 'singing' && idx === activeLineIdx;
                        const isPast = sessionState === 'singing' && idx < activeLineIdx;

                        return (
                          <div
                            key={`${lineObj.paragraphIndex}-${idx}`}
                            ref={(el) => {
                              lineRefs.current[idx] = el;
                            }}
                            onClick={() => jumpToLine(idx)}
                            className={`transition-all duration-300 cursor-pointer py-1.5 px-3 rounded-xl ${
                              isActive ? 'bg-white/[0.08] scale-[1.02]' : ''
                            }`}
                          >
                            {lineObj.isFirstInParagraph && (
                              <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#c4b5fd] mb-2 mt-2">
                                {lineObj.paragraphLabel}
                              </div>
                            )}

                            <div className="relative inline-block">
                              <p
                                className={`text-lg sm:text-2xl md:text-3xl font-bold tracking-tight transition-all duration-300 ${
                                  isActive
                                    ? 'text-white drop-shadow-[0_4px_24px_rgba(167,139,250,0.45)]'
                                    : isPast
                                    ? 'text-slate-400/55 text-base sm:text-xl'
                                    : 'text-slate-300/75 text-base sm:text-xl'
                                }`}
                              >
                                {lineObj.text}
                              </p>

                              {isActive && (
                                <div className="mt-2 h-[3px] w-full rounded-full bg-white/15 overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#f1e8d3] via-[#a78bfa] to-[#7dd3fc] transition-[width] duration-75"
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
