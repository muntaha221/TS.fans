import axios from 'axios';
import discographyService from './services/discographyService';

const axiosInstance = axios.create({
  baseURL: import.meta.env.PROD ? '/api' : 'http://localhost:5000/api',
  timeout: 2500,
});

const createMockResponse = (data, status = 200) => ({
  data,
  status,
  statusText: 'OK',
  headers: {},
  config: {},
});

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

async function resolveInstrumentalClientSide(data) {
  const cleanTitle = (data?.title || '')
    .replace(/\(Taylor's Version\)/gi, '')
    .replace(/\(From The Vault\)/gi, '')
    .replace(/\[.*?\]/g, '')
    .trim();

  let youtubeVideoId = null;
  let youtubeTitle = null;
  let durationSec = 0;

  if (cleanTitle) {
    const queries = [
      `Taylor Swift ${cleanTitle} official instrumental`,
      `Taylor Swift ${cleanTitle} karaoke instrumental`,
    ];

    for (const q of queries) {
      if (youtubeVideoId) break;
      try {
        const res = await fetch(
          `https://api.piped.private.coffee/search?q=${encodeURIComponent(q)}&filter=videos`
        );
        if (res.ok) {
          const json = await res.json();
          const best = pickBestInstrumental(json?.items || [], cleanTitle);
          if (best) {
            youtubeVideoId = best.videoId;
            youtubeTitle = best.title;
            durationSec = best.durationSec;
          }
        }
      } catch {
        // try next query
      }
    }
  }

  return createMockResponse({
    title: cleanTitle,
    youtubeVideoId,
    youtubeTitle,
    durationSec,
    originalUrl: data?.previewUrl || null,
  });
}

const api = {
  get: async (url, config = {}) => {
    if (import.meta.env.PROD) {
      if (url === '/albums' || url === '/albums/') {
        return createMockResponse(discographyService.getAlbums());
      }
      if (url.startsWith('/albums/')) {
        const id = url.replace('/albums/', '').split('?')[0];
        const data = discographyService.getAlbumById(id);
        if (data) return createMockResponse(data);
        const fallbackAlbum =
          discographyService.getAlbums().find((a) => a._id === id || a._id === `album_${id}`) ||
          discographyService.getAlbums()[0];
        return createMockResponse({ album: fallbackAlbum, songs: fallbackAlbum?.songs || [] });
      }
      if (url.startsWith('/songs/preview/fetch')) {
        const term = config?.params?.term || 'Taylor Swift';
        try {
          const itunesRes = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`
          );
          const itunesData = await itunesRes.json();
          if (itunesData?.results?.[0]?.previewUrl) {
            return createMockResponse({ previewUrl: itunesData.results[0].previewUrl });
          }
        } catch {
          // ignore network error
        }
        return createMockResponse({ previewUrl: null });
      }
      if (url.startsWith('/songs/')) {
        const id = url.replace('/songs/', '').split('?')[0];
        const song = discographyService.getSongById(id);
        if (song) return createMockResponse(song);
      }
      if (url === '/fans' || url === '/fans/') {
        return createMockResponse(discographyService.getFans());
      }
    }

    try {
      const res = await axiosInstance.get(url, config);
      if (url === '/albums' && Array.isArray(res.data) && res.data.length === 0) {
        return createMockResponse(discographyService.getAlbums());
      }
      return res;
    } catch (err) {
      console.warn(`[API Fallback] GET ${url} using local store:`, err.message);

      if (url === '/albums' || url === '/albums/') {
        return createMockResponse(discographyService.getAlbums());
      }
      if (url.startsWith('/albums/')) {
        const id = url.replace('/albums/', '').split('?')[0];
        const data = discographyService.getAlbumById(id);
        if (data) return createMockResponse(data);
        const fallbackAlbum =
          discographyService.getAlbums().find((a) => a._id === id || a._id === `album_${id}`) ||
          discographyService.getAlbums()[0];
        return createMockResponse({ album: fallbackAlbum, songs: fallbackAlbum?.songs || [] });
      }
      if (url.startsWith('/songs/preview/fetch')) {
        const term = config?.params?.term || 'Taylor Swift';
        try {
          const itunesRes = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`
          );
          const itunesData = await itunesRes.json();
          if (itunesData?.results?.[0]?.previewUrl) {
            return createMockResponse({ previewUrl: itunesData.results[0].previewUrl });
          }
        } catch {
          // ignore network error
        }
        return createMockResponse({ previewUrl: null });
      }
      if (url.startsWith('/songs/')) {
        const id = url.replace('/songs/', '').split('?')[0];
        const song = discographyService.getSongById(id);
        if (song) return createMockResponse(song);
      }
      if (url === '/fans' || url === '/fans/') {
        return createMockResponse(discographyService.getFans());
      }

      throw err;
    }
  },

  post: async (url, data, config = {}) => {
    if (url === '/karaoke/instrumental') {
      if (import.meta.env.PROD) {
        return resolveInstrumentalClientSide(data);
      }
      try {
        const res = await axiosInstance.post(url, data, { ...config, timeout: 8000 });
        if (res.data?.youtubeVideoId) return res;
      } catch {
        // fallback to CORS-safe Piped client lookup
      }
      return resolveInstrumentalClientSide(data);
    }

    try {
      const res = await axiosInstance.post(url, data, config);
      return res;
    } catch (err) {
      console.warn(`[API Fallback] POST ${url} using local store:`, err.message);

      if (url === '/albums' || url === '/albums/') {
        return createMockResponse(discographyService.createAlbum(data), 201);
      }
      if (url === '/songs' || url === '/songs/') {
        return createMockResponse(discographyService.createSong(data), 201);
      }
      if (url.includes('/like')) {
        const songId = url.replace('/songs/', '').replace('/like', '');
        return createMockResponse(discographyService.likeSong(songId));
      }
      if (url.includes('/comment')) {
        const songId = url.replace('/songs/', '').replace('/comment', '');
        return createMockResponse(discographyService.addComment(songId, data));
      }
      if (url === '/fans' || url === '/fans/') {
        return createMockResponse(discographyService.addFan(data), 201);
      }

      throw err;
    }
  },

  put: async (url, data, config = {}) => {
    try {
      return await axiosInstance.put(url, data, config);
    } catch {
      return createMockResponse(data);
    }
  },

  delete: async (url, config = {}) => {
    try {
      return await axiosInstance.delete(url, config);
    } catch {
      return createMockResponse({ message: 'Removed' });
    }
  },
};

export default api;
