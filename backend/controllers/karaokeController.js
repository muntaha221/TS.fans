const VocalCover = require('../models/VocalCover');

// @desc    Resolve exact song audio + optional isolated instrumental stem
// @route   POST /api/karaoke/instrumental
const resolveInstrumental = async (req, res) => {
  try {
    const { title, artist = 'Taylor Swift', previewUrl } = req.body || {};
    if (!title) {
      return res.status(400).json({ message: 'Song title is required' });
    }

    const cleanTitle = String(title)
      .replace(/\(Taylor's Version\)/gi, '')
      .replace(/\(From The Vault\)/gi, '')
      .replace(/\[.*?\]/g, '')
      .trim();

    let originalUrl = previewUrl || null;
    let instrumentalUrl = null;
    let separationMode = 'stft_vocal_isolation';

    // 1. Resolve exact original song audio if not already present
    if (!originalUrl) {
      try {
        const searchRes = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(`${artist} ${cleanTitle}`)}&entity=song&limit=3`
        );
        const searchData = await searchRes.json();
        const match = (searchData?.results || []).find((r) =>
          (r.artistName || '').toLowerCase().includes('taylor swift')
        ) || searchData?.results?.[0];
        if (match?.previewUrl) {
          originalUrl = match.previewUrl;
        }
      } catch (err) {
        console.warn('[Karaoke] Original audio lookup failed:', err.message);
      }
    }

    // 2. Check if an official matching instrumental track exists on iTunes
    try {
      const instRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(`${cleanTitle} ${artist} instrumental`)}&entity=song&limit=5`
      );
      const instData = await instRes.json();
      const titleLower = cleanTitle.toLowerCase();
      const exactInst = (instData?.results || []).find((r) => {
        const t = (r.trackName || '').toLowerCase();
        return t.includes(titleLower) && (t.includes('instrumental') || t.includes('karaoke'));
      });
      if (exactInst?.previewUrl) {
        instrumentalUrl = exactInst.previewUrl;
        separationMode = 'official_instrumental';
      }
    } catch {
      // Fall back smoothly to exact original audio + STFT spectral vocal separation
    }

    return res.json({
      title: cleanTitle,
      originalUrl,
      instrumentalUrl,
      separationMode,
    });
  } catch (error) {
    console.error('[Karaoke] resolveInstrumental error:', error);
    return res.status(500).json({ message: 'Failed to resolve karaoke instrumental' });
  }
};

// @desc    CORS-safe audio fetch proxy restricted strictly to Apple/iTunes audio CDN
// @route   GET /api/karaoke/proxy-audio
const proxyAudio = async (req, res) => {
  try {
    const rawUrl = req.query.url;
    if (!rawUrl || typeof rawUrl !== 'string') {
      return res.status(400).json({ message: 'Missing audio URL' });
    }

    const parsed = new URL(rawUrl);
    const allowedHosts = ['audio-ssl.itunes.apple.com', 'is1-ssl.mzstatic.com'];
    if (!allowedHosts.includes(parsed.hostname)) {
      return res.status(403).json({ message: 'Host not permitted for audio proxy' });
    }

    const upstream = await fetch(parsed.toString());
    if (!upstream.ok) {
      return res.status(upstream.status).json({ message: 'Upstream audio fetch failed' });
    }

    const arrayBuf = await upstream.arrayBuffer();
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.send(Buffer.from(arrayBuf));
  } catch (error) {
    console.error('[Karaoke] proxyAudio error:', error);
    return res.status(500).json({ message: 'Failed to stream audio' });
  }
};

// @desc    Get saved vocal covers
// @route   GET /api/karaoke/covers
const getCovers = async (req, res) => {
  try {
    const covers = await VocalCover.find().sort({ createdAt: -1 }).limit(30);
    return res.json(covers);
  } catch (error) {
    console.error('[Karaoke] getCovers error:', error);
    return res.status(500).json({ message: 'Failed to load saved covers' });
  }
};

// @desc    Save mixed vocal cover
// @route   POST /api/karaoke/covers
const saveCover = async (req, res) => {
  try {
    const {
      songId,
      songTitle,
      albumTitle,
      albumCover,
      singerName,
      syncScore,
      vocalScore,
      syncOffsetMs,
      durationSec,
      audioDataUrl,
    } = req.body || {};

    if (!songTitle || !audioDataUrl) {
      return res.status(400).json({ message: 'songTitle and audioDataUrl are required' });
    }

    const cover = await VocalCover.create({
      songId: songId || 'custom',
      songTitle,
      albumTitle: albumTitle || 'Taylor Swift',
      albumCover: albumCover || '/hero.jpg',
      singerName: (singerName || 'Guest Swiftie').slice(0, 40),
      syncScore: Number(syncScore) || 0,
      vocalScore: Number(vocalScore) || 0,
      syncOffsetMs: Number(syncOffsetMs) || 0,
      durationSec: Number(durationSec) || 0,
      audioDataUrl,
    });

    return res.status(201).json(cover);
  } catch (error) {
    console.error('[Karaoke] saveCover error:', error);
    return res.status(400).json({ message: 'Failed to save cover' });
  }
};

// @desc    Delete saved vocal cover
// @route   DELETE /api/karaoke/covers/:id
const deleteCover = async (req, res) => {
  try {
    await VocalCover.findByIdAndDelete(req.params.id);
    return res.json({ message: 'Cover removed' });
  } catch {
    return res.status(500).json({ message: 'Failed to remove cover' });
  }
};

module.exports = {
  resolveInstrumental,
  proxyAudio,
  getCovers,
  saveCover,
  deleteCover,
};
