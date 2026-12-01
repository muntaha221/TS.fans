function extractVideoId(url = '') {
  const match = url.match(/(?:v=|\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function pickBestInstrumental(items = [], cleanTitle = '') {
  const titleLower = cleanTitle.toLowerCase();
  const candidates = items
    .map((item) => {
      const videoId = extractVideoId(item.url || '');
      const t = (item.title || '').toLowerCase();
      const dur = Number(item.duration) || 0;
      if (!videoId || dur < 95 || dur > 720) return null;

      let score = 0;
      if (t.includes('official instrumental')) score += 7;
      else if (t.includes('instrumental')) score += 5;
      if (t.includes('without backing vocals') || t.includes('without vocals') || t.includes('no vocals') || t.includes('no guide')) score += 5;
      if (t.includes('karaoke')) score += 3;
      if (t.includes('taylor swift')) score += 3;
      if (t.includes(titleLower)) score += 4;
      if (t.includes('guide melody') || t.includes('with melody') || t.includes('piano') || t.includes('acoustic cover') || t.includes('live') || t.includes('8d') || t.includes('slowed')) score -= 6;

      return { videoId, title: item.title, durationSec: dur, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  return candidates[0] || null;
}

// @desc    Resolve full-length official instrumental YouTube track + fallback metadata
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

    let youtubeVideoId = null;
    let youtubeTitle = null;
    let durationSec = 0;

    // 1. Search Piped API for full-length official instrumental
    const queries = [
      `${artist} ${cleanTitle} official instrumental`,
      `${artist} ${cleanTitle} karaoke instrumental`,
    ];

    for (const q of queries) {
      if (youtubeVideoId) break;
      try {
        const searchRes = await fetch(
          `https://api.piped.private.coffee/search?q=${encodeURIComponent(q)}&filter=videos`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (searchRes.ok) {
          const data = await searchRes.json();
          const best = pickBestInstrumental(data?.items || [], cleanTitle);
          if (best) {
            youtubeVideoId = best.videoId;
            youtubeTitle = best.title;
            durationSec = best.durationSec;
          }
        }
      } catch {
        // try next query or YouTube HTML search
      }
    }

    // 2. Fallback: parse YouTube search results page if Piped fails
    if (!youtubeVideoId) {
      try {
        const ytRes = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(`${artist} ${cleanTitle} official instrumental`)}`,
          {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(6000),
          }
        );
        if (ytRes.ok) {
          const html = await ytRes.text();
          const idMatch = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
          if (idMatch) {
            youtubeVideoId = idMatch[1];
            youtubeTitle = `${cleanTitle} (Instrumental)`;
            durationSec = 210;
          }
        }
      } catch {
        // leave null
      }
    }

    return res.json({
      title: cleanTitle,
      youtubeVideoId,
      youtubeTitle,
      durationSec,
      originalUrl: previewUrl || null,
    });
  } catch (error) {
    console.error('[Karaoke] resolveInstrumental error:', error);
    return res.status(500).json({ message: 'Failed to resolve full-length instrumental' });
  }
};

module.exports = {
  resolveInstrumental,
};
