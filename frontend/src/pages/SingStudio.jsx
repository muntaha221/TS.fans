import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import toast from 'react-hot-toast';
import api from '../api';
import discographyService from '../services/discographyService';
import { fetchLiveLyrics } from '../services/lyricsService';
import karaokeAudioEngine from '../services/karaokeAudioEngine';
import { mixVocalCover, blobToDataUrl } from '../services/vocalSeparator';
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

  // Default to a famous track ("Bad Blood" if available, otherwise first track)
  const [selectedEra, setSelectedEra] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSong, setSelectedSong] = useState(
    () => allSongs.find((s) => s.title.toLowerCase().includes('bad blood')) || allSongs[0] || null
  );
  const [paragraphs, setParagraphs] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [loadingLyrics, setLoadingLyrics] = useState(false);

  // Instrumental isolation status
  const [prepProgress, setPrepProgress] = useState(0);
  const [isPreparing, setIsPreparing] = useState(false);
  const [instrumentalPreviewUrl, setInstrumentalPreviewUrl] = useState(null);
  const [separationLabel, setSeparationLabel] = useState('');
  const [prepError, setPrepError] = useState('');

  // Singing session state
  const [backingMode, setBackingMode] = useState('instrumental'); // 'instrumental' | 'guide'
  const [backingVolume, setBackingVolume] = useState(0.75);
  const [paceMultiplier, setPaceMultiplier] = useState(1.0);
  const [countdown, setCountdown] = useState(null);
  const [sessionState, setSessionState] = useState('idle'); // 'idle' | 'preparing' | 'countdown' | 'singing' | 'mixing' | 'finished'

  // Synced karaoke line tracking
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const [lineProgress, setLineProgress] = useState(0);
  const [vocalScore, setVocalScore] = useState(0);
  const [syncScore, setSyncScore] = useState(0);

  // Mic & recording state
  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState('');
  const [monitorMic, setMonitorMic] = useState(false);
  const [recordedVoiceUrl, setRecordedVoiceUrl] = useState(null);
  const [mixedCoverUrl, setMixedCoverUrl] = useState(null);
  const [mixedDuration, setMixedDuration] = useState(0);

  // Auto-Sync & Mix calibration controls
  const [syncOffsetMs, setSyncOffsetMs] = useState(-65);
  const [mixVoiceGain, setMixVoiceGain] = useState(1.25);
  const [mixMusicGain, setMixMusicGain] = useState(0.85);
  const [isRemixing, setIsRemixing] = useState(false);

  // Saved Covers Archive
  const [singerName, setSingerName] = useState('');
  const [savingCover, setSavingCover] = useState(false);
  const [savedCovers, setSavedCovers] = useState([]);

  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const lineRefs = useRef([]);

  const micStreamRef = useRef(null);
  const analyserRef = useRef(null);
  const voiceRecorderRef = useRef(null);
  const voiceChunksRef = useRef([]);
  const rawVoiceBlobRef = useRef(null);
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

  // Load saved vocal covers from backend/local vault on mount
  useEffect(() => {
    api
      .get('/karaoke/covers')
      .then((res) => {
        if (Array.isArray(res.data)) setSavedCovers(res.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    activeLineIdxRef.current = activeLineIdx;
  }, [activeLineIdx]);

  const stopRecordingOnly = useCallback(() => {
    return new Promise((resolve) => {
      const rec = voiceRecorderRef.current;
      if (!rec || rec.state === 'inactive') {
        resolve(rawVoiceBlobRef.current);
        return;
      }
      rec.onstop = () => {
        if (voiceChunksRef.current.length > 0) {
          const blob = new Blob(voiceChunksRef.current, { type: rec.mimeType || 'audio/webm' });
          rawVoiceBlobRef.current = blob;
          setRecordedVoiceUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
          resolve(blob);
        } else {
          resolve(null);
        }
      };
      try {
        rec.stop();
      } catch {
        resolve(rawVoiceBlobRef.current);
      }
    });
  }, []);

  const stopAudioEngines = useCallback(() => {
    karaokeAudioEngine.stop();
    const rec = voiceRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop race
      }
    }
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

  // Load lyrics & check cached instrumental whenever selectedSong changes
  useEffect(() => {
    if (!selectedSong) return;
    let cancelled = false;

    stopAudioEngines();
    setSessionState('idle');
    setCountdown(null);
    setActiveLineIdx(0);
    setLineProgress(0);
    setPrepProgress(0);
    setPrepError('');
    rawVoiceBlobRef.current = null;
    setRecordedVoiceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMixedCoverUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    const cached = karaokeAudioEngine.getPreparedEntry(selectedSong);
    if (cached) {
      setInstrumentalPreviewUrl(cached.instrumentalPreviewUrl);
      setSeparationLabel(cached.modeLabel === 'official_instrumental' ? 'Official Isolated Stem' : 'STFT Spectral Vocal-Removed');
      setPrepProgress(100);
    } else {
      setInstrumentalPreviewUrl(null);
      setSeparationLabel('');
    }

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
      setSelectedIndices(parsed.slice(0, Math.min(2, parsed.length)).map((p) => p.index));
      setLoadingLyrics(false);
    };

    loadLyrics();
    return () => {
      cancelled = true;
    };
  }, [selectedSong, stopAudioEngines]);

  useGSAP(() => {
    gsap.fromTo(
      '.sing-hero-stagger',
      { y: 20, opacity: 0.4 },
      { y: 0, opacity: 1, duration: 0.75, stagger: 0.08, ease: 'power3.out' }
    );
  }, { scope: pageRef });

  useEffect(() => {
    karaokeAudioEngine.setVolume(backingVolume);
  }, [backingVolume]);

  useEffect(() => {
    karaokeAudioEngine.setVocalCut(backingMode === 'instrumental');
  }, [backingMode]);

  useEffect(() => {
    karaokeAudioEngine.setMonitor(monitorMic);
  }, [monitorMic]);

  // 60fps Live Vocal Spectrum & Per-Line Sync Energy Monitor
  const startVisualizer = useCallback(() => {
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
          level = 0.14 + Math.abs(Math.sin(performance.now() * 0.004 + i * 0.35)) * 0.25;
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
          autoGainControl: false,
        },
      });
      micStreamRef.current = stream;

      const analyser = karaokeAudioEngine.attachMicrophone(stream, monitorMic);
      analyserRef.current = analyser;

      setMicReady(true);
      setMicError('');
      toast.success('Studio microphone calibrated');
      return true;
    } catch (err) {
      setMicError(err?.message || 'Microphone access denied — running in Lyric Practice Mode.');
      toast('Microphone permission unavailable — playing isolated music & lyrics');
      return false;
    }
  };

  const prepareInstrumentalTrack = async () => {
    if (!selectedSong) return null;
    const existing = karaokeAudioEngine.getPreparedEntry(selectedSong);
    if (existing) return existing;

    setIsPreparing(true);
    setPrepError('');
    setPrepProgress(5);
    try {
      const entry = await karaokeAudioEngine.prepareSong(selectedSong, (pct) => {
        setPrepProgress(pct);
      });
      setInstrumentalPreviewUrl(entry.instrumentalPreviewUrl);
      setSeparationLabel(
        entry.modeLabel === 'official_instrumental'
          ? 'Official Isolated Stem'
          : 'STFT Spectral Vocal-Removed'
      );
      return entry;
    } catch (err) {
      setPrepError(err?.message || 'Could not isolate instrumental for this track.');
      toast.error(err?.message || 'Could not isolate track audio');
      return null;
    } finally {
      setIsPreparing(false);
    }
  };

  const beginLiveSinging = async () => {
    if (globalPlaying) {
      toggleGlobalPlay();
    }

    vocalEnergyAccRef.current = { samples: 0, activeSamples: 0 };
    lineSyncRef.current = {};
    activeLineIdxRef.current = 0;
    rawVoiceBlobRef.current = null;
    setActiveLineIdx(0);
    setLineProgress(0);
    setVocalScore(0);
    setSyncScore(0);
    setRecordedVoiceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMixedCoverUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    const autoOffset = karaokeAudioEngine.getAutoLatencyOffsetMs();
    setSyncOffsetMs(autoOffset);

    if (micStreamRef.current && typeof MediaRecorder !== 'undefined') {
      try {
        voiceChunksRef.current = [];
        const voiceRec = new MediaRecorder(micStreamRef.current);
        voiceRec.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) voiceChunksRef.current.push(e.data);
        };
        voiceRecorderRef.current = voiceRec;
        voiceRec.start(150);
      } catch {
        // unsupported MediaRecorder
      }
    }

    karaokeAudioEngine.setVolume(backingVolume);
    karaokeAudioEngine.startBufferPlayback(backingMode === 'instrumental', 0);
    setSessionState('singing');
  };

  const handleStartSingingClick = async () => {
    if (activeLines.length === 0) {
      toast.error('Select at least one paragraph to sing.');
      return;
    }
    if (sessionState !== 'idle' && sessionState !== 'finished') return;

    // 1. Prepare exact isolated instrumental BEFORE countdown
    setSessionState('preparing');
    const entry = await prepareInstrumentalTrack();
    if (!entry) {
      setSessionState('idle');
      return;
    }

    // 2. Ensure microphone permission cleanly before starting countdown
    if (!micReady) {
      await enableMicrophone();
    }

    setSessionState('countdown');
    setCountdown(3);
  };

  // GSAP 3-2-1 Countdown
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
    }, 850);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionState, countdown]);

  const runMasterMix = useCallback(
    async (offsetMs = syncOffsetMs, vGain = mixVoiceGain, mGain = mixMusicGain) => {
      const entry = karaokeAudioEngine.getPreparedEntry(selectedSong);
      const voiceBlob = rawVoiceBlobRef.current;
      if (!entry || !voiceBlob) return null;

      setIsRemixing(true);
      try {
        const result = await mixVocalCover({
          instrumentalBuffer: entry.instrumentalBuffer,
          voiceBlob,
          syncOffsetMs: offsetMs,
          instrumentalGain: mGain,
          voiceGain: vGain,
          reverbAmount: 0.16,
          loopBacking: true,
        });

        setMixedCoverUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return result.url;
        });
        setMixedDuration(result.durationSec);
        return result;
      } catch (err) {
        console.error('Failed to mix vocal cover:', err);
        toast.error('Could not render mixed track');
        return null;
      } finally {
        setIsRemixing(false);
      }
    },
    [selectedSong, syncOffsetMs, mixVoiceGain, mixMusicGain]
  );

  const finishSingingSession = useCallback(async () => {
    karaokeAudioEngine.stop();
    setSessionState('mixing');

    const { samples, activeSamples } = vocalEnergyAccRef.current;
    const ratio = samples > 0 ? activeSamples / samples : 0;
    const lineEntries = Object.values(lineSyncRef.current);
    const syncedLines = lineEntries.filter((e) => e.total > 0 && e.hits / e.total >= 0.2).length;
    const syncRatio = lineEntries.length > 0 ? syncedLines / lineEntries.length : 0;

    if (micReady && samples > 0) {
      setSyncScore(Math.min(99, Math.max(48, Math.round(52 + syncRatio * 47))));
      setVocalScore(Math.min(99, Math.max(52, Math.round(55 + ratio * 44))));
    } else {
      setSyncScore(0);
      setVocalScore(0);
    }

    const voiceBlob = await stopRecordingOnly();
    if (voiceBlob) {
      await runMasterMix(syncOffsetMs, mixVoiceGain, mixMusicGain);
      toast.success('Voice auto-synced and mixed with exact instrumental');
    }

    setSessionState('finished');
  }, [micReady, stopRecordingOnly, runMasterMix, syncOffsetMs, mixVoiceGain, mixMusicGain]);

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

  useEffect(() => {
    if (sessionState !== 'singing') return;
    const target = lineRefs.current[activeLineIdx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIdx, sessionState]);

  const handleSaveCover = async () => {
    if (!mixedCoverUrl || !selectedSong) return;
    setSavingCover(true);
    try {
      const resp = await fetch(mixedCoverUrl);
      const wavBlob = await resp.blob();
      const dataUrl = await blobToDataUrl(wavBlob);

      const res = await api.post('/karaoke/covers', {
        songId: selectedSong._id,
        songTitle: selectedSong.title,
        albumTitle: selectedSong.albumTitle,
        albumCover: selectedSong.albumCover,
        singerName: singerName.trim() || 'Guest Swiftie',
        syncScore,
        vocalScore,
        syncOffsetMs,
        durationSec: Math.round(mixedDuration),
        audioDataUrl: dataUrl,
      });

      setSavedCovers((prev) => [res.data, ...prev]);
      toast.success('Vocal cover saved cleanly');
    } catch {
      toast.error('Could not save cover');
    } finally {
      setSavingCover(false);
    }
  };

  const toggleParagraph = (index) => {
    if (sessionState === 'singing' || sessionState === 'mixing') return;
    setSelectedIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const selectAllParagraphs = () => {
    if (sessionState === 'singing' || sessionState === 'mixing') return;
    setSelectedIndices(paragraphs.map((p) => p.index));
  };

  const selectChorusOnly = () => {
    if (sessionState === 'singing' || sessionState === 'mixing') return;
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
              <span className="w-2 h-2 rounded-full bg-[#e6dec8] animate-pulse" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#e6dec8]">
                Karaoke &amp; Vocal Cover Studio
              </span>
            </div>
            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white">
              Sing Her <span className="text-champagne">Songs</span>
            </h1>
            <p className="text-slate-300/90 text-sm sm:text-base mt-2.5 max-w-2xl font-light leading-relaxed">
              Select any Taylor Swift song. Our STFT vocal isolator strips out lead vocals from the exact original track so only your voice leads—then auto-syncs and masters your final vocal cover.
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
                title="Recommended with headphones only to avoid feedback"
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
          {/* LEFT: SONG LIST */}
          <aside className="sing-hero-stagger lg:col-span-4 rounded-3xl water-surface p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white tracking-tight">Song Catalog</h2>
              <span className="text-[11px] font-mono text-[#e6dec8]">{filteredSongs.length} Tracks</span>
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

            <div className="max-h-[480px] lg:max-h-[640px] overflow-y-auto space-y-2 pr-1">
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

          {/* RIGHT: VOCAL ISOLATION, KARAOKE BOOTH & MIXER */}
          <section className="sing-hero-stagger lg:col-span-8 space-y-6">
            {selectedSong && (
              <>
                <div className="rounded-3xl water-surface water-caustic p-5 sm:p-7">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-white/[0.1]">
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
                          {selectedIndices.length} of {paragraphs.length} paragraphs queued
                          {separationLabel ? ` • ${separationLabel}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {!instrumentalPreviewUrl && (
                        <button
                          type="button"
                          onClick={prepareInstrumentalTrack}
                          disabled={isPreparing || sessionState === 'singing'}
                          className="px-4 py-3 rounded-full water-surface-clear text-xs font-semibold uppercase tracking-[0.14em] text-[#e6dec8] hover:text-white disabled:opacity-50"
                        >
                          {isPreparing ? `Isolating ${prepProgress}%` : 'Strip Lead Vocals'}
                        </button>
                      )}

                      {sessionState === 'singing' ? (
                        <button
                          type="button"
                          onClick={finishSingingSession}
                          className="px-6 py-3.5 rounded-full bg-rose-400 text-[#07080f] font-bold text-xs uppercase tracking-[0.18em] hover:bg-rose-300 transition-all shadow-lg flex items-center gap-2"
                        >
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#07080f]" />
                          <span>Finish &amp; Auto-Mix</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStartSingingClick}
                          disabled={loadingLyrics || sessionState === 'preparing' || sessionState === 'countdown' || sessionState === 'mixing'}
                          className="px-7 py-3.5 rounded-full bg-[#f5f2eb] text-[#07080f] font-bold text-xs uppercase tracking-[0.18em] hover:bg-white transition-all shadow-[0_12px_36px_-8px_rgba(255,255,255,0.38)] flex items-center gap-2 disabled:opacity-50"
                        >
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
                            <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                          </svg>
                          <span>
                            {sessionState === 'preparing'
                              ? `Preparing ${prepProgress}%`
                              : sessionState === 'mixing'
                              ? 'Mixing Cover...'
                              : sessionState === 'finished'
                              ? 'Sing Again'
                              : 'Start Singing'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Separation Progress Bar or Isolated Backing Preview */}
                  {isPreparing && (
                    <div className="mt-4 space-y-1.5">
                      <div className="flex justify-between text-[11px] text-[#e6dec8]">
                        <span>Separating lead vocals from exact song audio (STFT Spectral Engine)...</span>
                        <span className="font-mono">{prepProgress}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#e6dec8] via-[#a78bfa] to-[#7dd3fc] transition-all duration-150"
                          style={{ width: `${prepProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {prepError && (
                    <div className="mt-4 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
                      {prepError}
                    </div>
                  )}

                  {instrumentalPreviewUrl && !isPreparing && (
                    <div className="mt-4 p-3.5 rounded-2xl bg-[#06070c]/80 border border-white/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
                          Isolated Instrumental Ready
                        </div>
                        <div className="text-xs text-slate-300">
                          Preview exact song backing track with lead vocals stripped
                        </div>
                      </div>
                      <audio controls src={instrumentalPreviewUrl} className="h-9 w-full sm:w-64" />
                    </div>
                  )}

                  {/* Studio Mix & Pace Controls */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-5 items-center">
                    <div className="md:col-span-6">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-300 mb-2">
                        Background Music Mode
                      </span>
                      <div className="inline-flex flex-wrap p-1 rounded-full bg-white/[0.05] border border-white/[0.12]">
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

                    <div className="md:col-span-3">
                      <div className="flex justify-between text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-300 mb-2">
                        <span>Music Vol</span>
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
                                ? 'bg-white text-[#07080f] border-white'
                                : 'bg-white/[0.05] text-slate-300 border-white/[0.12] hover:text-white'
                            }`}
                          >
                            {pace}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 60fps Live Vocal Visualizer */}
                  <div className="mt-5 rounded-2xl bg-[#05060a]/85 border border-white/[0.1] p-3">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-slate-400 mb-2 px-1">
                      <span>{micReady ? 'Live Vocal Spectrum' : 'Studio Rhythm Monitor'}</span>
                      <span>
                        {sessionState === 'singing'
                          ? `Line ${activeLineIdx + 1} / ${activeLines.length}`
                          : 'Ready'}
                      </span>
                    </div>
                    <canvas ref={canvasRef} width={720} height={60} className="w-full h-14 block" />
                  </div>
                </div>

                {/* POST-SING AUTO-SYNCED & MIXED COVER REVIEW CARD */}
                {sessionState === 'finished' && (
                  <div className="rounded-3xl water-surface p-6 border border-[#e6dec8]/35 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                          Auto-Synced Final Vocal Cover
                        </span>
                        <h3 className="text-2xl font-black text-white mt-0.5">
                          {micReady ? (
                            <>
                              StarMaker Rank:{' '}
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

                    {mixedCoverUrl || recordedVoiceUrl ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {mixedCoverUrl && (
                            <div className="p-4 rounded-2xl bg-[#05060b]/90 border border-[#e6dec8]/25 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-white">
                                  Final Mixed Cover (Voice + Exact Music)
                                </span>
                                <a
                                  href={mixedCoverUrl}
                                  download={`${selectedSong.title.replace(/\s+/g, '_')}_Vocal_Cover.wav`}
                                  className="text-[11px] font-semibold text-[#e6dec8] hover:text-white underline"
                                >
                                  Download WAV
                                </a>
                              </div>
                              <audio controls src={mixedCoverUrl} className="w-full h-10" />
                            </div>
                          )}

                          {recordedVoiceUrl && (
                            <div className="p-4 rounded-2xl bg-[#05060b]/90 border border-white/[0.12] space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-200">
                                  Raw Mic Voice Only
                                </span>
                                <a
                                  href={recordedVoiceUrl}
                                  download={`${selectedSong.title.replace(/\s+/g, '_')}_voice.webm`}
                                  className="text-[11px] font-semibold text-[#c4b5fd] hover:text-white underline"
                                >
                                  Download Voice
                                </a>
                              </div>
                              <audio controls src={recordedVoiceUrl} className="w-full h-10" />
                            </div>
                          )}
                        </div>

                        {/* Latency Alignment & Mix Balance Controls */}
                        {mixedCoverUrl && (
                          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                              <div>
                                <div className="flex justify-between text-[10px] uppercase tracking-[0.18em] text-slate-300 mb-1.5">
                                  <span>Auto-Sync Offset</span>
                                  <span className="font-mono text-[#7dd3fc]">{syncOffsetMs} ms</span>
                                </div>
                                <input
                                  type="range"
                                  min="-350"
                                  max="350"
                                  step="15"
                                  value={syncOffsetMs}
                                  onChange={(e) => setSyncOffsetMs(parseInt(e.target.value, 10))}
                                  className="w-full accent-[#7dd3fc]"
                                />
                              </div>

                              <div>
                                <div className="flex justify-between text-[10px] uppercase tracking-[0.18em] text-slate-300 mb-1.5">
                                  <span>Voice Level</span>
                                  <span className="font-mono text-[#e6dec8]">{Math.round(mixVoiceGain * 100)}%</span>
                                </div>
                                <input
                                  type="range"
                                  min="0.5"
                                  max="2.0"
                                  step="0.05"
                                  value={mixVoiceGain}
                                  onChange={(e) => setMixVoiceGain(parseFloat(e.target.value))}
                                  className="w-full accent-[#e6dec8]"
                                />
                              </div>

                              <div>
                                <div className="flex justify-between text-[10px] uppercase tracking-[0.18em] text-slate-300 mb-1.5">
                                  <span>Music Level</span>
                                  <span className="font-mono text-[#c4b5fd]">{Math.round(mixMusicGain * 100)}%</span>
                                </div>
                                <input
                                  type="range"
                                  min="0.2"
                                  max="1.5"
                                  step="0.05"
                                  value={mixMusicGain}
                                  onChange={(e) => setMixMusicGain(parseFloat(e.target.value))}
                                  className="w-full accent-[#c4b5fd]"
                                />
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => runMasterMix(syncOffsetMs, mixVoiceGain, mixMusicGain)}
                                  disabled={isRemixing}
                                  className="w-full py-2.5 px-4 rounded-xl water-surface-clear text-xs font-bold uppercase tracking-[0.14em] text-white hover:border-white/40 disabled:opacity-50"
                                >
                                  {isRemixing ? 'Re-Mixing...' : 'Re-Sync & Mix'}
                                </button>
                              </div>
                            </div>

                            {/* Save Cover to Archive */}
                            <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row gap-3">
                              <input
                                type="text"
                                placeholder="Your artist / fan name"
                                value={singerName}
                                onChange={(e) => setSingerName(e.target.value)}
                                className="flex-grow px-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-sm text-white placeholder-slate-400 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={handleSaveCover}
                                disabled={savingCover}
                                className="px-6 py-2.5 rounded-xl bg-[#f5f2eb] text-[#07080f] font-bold text-xs uppercase tracking-[0.16em] hover:bg-white transition-all disabled:opacity-50"
                              >
                                {savingCover ? 'Saving...' : 'Save Vocal Cover'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-300">
                        Enable your microphone before singing to record your voice, auto-sync it with the isolated backing track, and download your cover.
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
                      <p className="text-xs text-slate-400 mt-0.5">
                        Tap any stanza below to sing a single section or the whole song.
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
                        className="px-3.5 py-1.5 rounded-full water-surface-clear text-[11px] font-semibold text-[#e6dec8] hover:text-white"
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
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[290px] overflow-y-auto pr-1">
                      {paragraphs.map((p) => {
                        const checked = selectedIndices.includes(p.index);
                        return (
                          <button
                            key={p.index}
                            type="button"
                            onClick={() => toggleParagraph(p.index)}
                            className={`text-left p-4 rounded-2xl border transition-all ${
                              checked
                                ? 'bg-white/[0.12] border-[#e6dec8]/65 shadow-md'
                                : 'bg-white/[0.025] border-white/[0.07] opacity-65 hover:opacity-100'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#e6dec8]">
                                {p.label}
                              </span>
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] ${
                                  checked
                                    ? 'bg-[#e6dec8] text-[#07080f] border-[#e6dec8]'
                                    : 'border-white/30 text-transparent'
                                }`}
                              >
                                &#10003;
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed">
                              {p.lines.join(' / ')}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* STEP B: SYNCHRONIZED KARAOKE TELEPROMPTER */}
                <div className="relative rounded-3xl water-surface p-6 sm:p-10 min-h-[320px] flex flex-col justify-center overflow-hidden">
                  {sessionState === 'countdown' && countdown !== null && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#040408]/85 backdrop-blur-xl">
                      <span className="text-xs uppercase tracking-[0.34em] text-[#e6dec8] mb-3">
                        Get Ready to Sing
                      </span>
                      <div className="countdown-number text-7xl sm:text-8xl font-black text-white">
                        {countdown}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-6 pb-3 border-b border-white/[0.08]">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
                      2. Synchronized Lyric Stage
                    </span>
                    <span className="text-xs text-slate-400">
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
                            onClick={() => jumpToLine(idx)}
                            className={`transition-all duration-300 cursor-pointer py-1.5 px-3 rounded-xl ${
                              isActive ? 'bg-white/[0.07] scale-[1.02]' : ''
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

                {/* SAVED VOCAL COVERS ARCHIVE */}
                {savedCovers.length > 0 && (
                  <div className="rounded-3xl water-surface p-5 sm:p-7 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white tracking-tight">
                        Saved Vocal Covers
                      </h3>
                      <span className="text-[11px] font-mono text-[#e6dec8]">
                        {savedCovers.length} Covers
                      </span>
                    </div>

                    <div className="space-y-3">
                      {savedCovers.map((cover) => (
                        <div
                          key={cover._id}
                          className="p-4 rounded-2xl bg-[#06070c]/85 border border-white/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={cover.albumCover || '/hero.jpg'}
                              alt={cover.songTitle}
                              onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                              className="w-11 h-11 rounded-xl object-cover flex-shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">
                                {cover.songTitle} &mdash; {cover.singerName}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Sync {cover.syncScore}% &bull; Vocal {cover.vocalScore}% &bull; Offset {cover.syncOffsetMs}ms
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <audio controls src={cover.audioDataUrl} className="h-9 w-full sm:w-56" />
                            <a
                              href={cover.audioDataUrl}
                              download={`${cover.songTitle.replace(/\s+/g, '_')}_${cover.singerName}.wav`}
                              className="text-xs font-semibold text-[#e6dec8] hover:text-white whitespace-nowrap"
                            >
                              Save
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default SingStudio;
