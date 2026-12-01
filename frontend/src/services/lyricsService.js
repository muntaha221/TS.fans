// Live lyrics + LRC timestamped lyrics fetcher using LRCLIB API

const VAULT_EXACT_LYRICS = {
  'patient zero': `[Chorus]
If you wanna party with somebody who might know
About the devil on his shoulder under his halo
When the toxins take their hold, you'd rather die than let it go
But if you’re sick of him, I got you, I was patient zero

[Verse 1]
I've gotta be honest, I've been expecting your call
No, it’s not a bad time at all
I heard somebody saying there's trouble in paradise
And my lips are sealed tight now

[Pre-Chorus]
It's not for me to tell
Someone else what to do

[Chorus]
But if you wanna party with somebody who might know
About the devil on his shoulder under his halo
When the toxins take their hold, you'd rather die than let it go
But if you're sick of him, I got you, I was patient zero

[Verse 2]
I bet he burst into your life like fireworks
I bet he even said "I love you" first
And when you saw another woman coming out of his place
I bet he kissed the rain off your face

[Pre-Chorus]
Now he seems bored by you
And you don't know what to do

[Chorus]
But if you wanna party with somebody who might know
About the devil on his shoulder under his halo
When the toxins take their hold, you'd rather die than let it go
But if you're sick of him, I got you, I was patient zero (I was patient)
I was patient zero

[Bridge]
So let’s get into it
I know he charmed your family and friends
And you thought it’s 'cause he loves you
But it’s 'cause he loves how everybody else loves him (Uh-huh)
I know it seems like he shines so bright
But he's bathing in your reflected light
On a free solo social climb (Uh-huh)
Take it from somebody who lost his games but won the race
Take it from someone who said all of this to his face
Someone who knows she's more than just the chase
Someone who had him and walked away
And so

[Chorus]
If you wanna party with somebody who might know
About the devil on his shoulder under his halo
And when the toxins take their hold, you’d rather die than let it go
But if you're sick of him, I got you, I was patient zero`
};

export function parseLrc(syncedLyrics) {
  if (!syncedLyrics || typeof syncedLyrics !== 'string') return [];
  const lines = [];
  const regex = /^\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\]\s*(.*)$/;
  for (const raw of syncedLyrics.split('\n')) {
    const match = raw.trim().match(regex);
    if (!match) continue;
    const min = parseInt(match[1], 10);
    const sec = parseFloat(match[2]);
    const text = match[3].trim();
    if (!text) continue;
    lines.push({
      timeSec: min * 60 + sec,
      text,
    });
  }
  return lines;
}

export const fetchSyncedLyrics = async (title, artist = 'Taylor Swift') => {
  if (!title) return { plainLyrics: null, syncedLines: [], duration: 210 };

  const cleanTitle = title
    .replace(/\(Taylor's Version\)/gi, '')
    .replace(/\(From The Vault\)/gi, '')
    .replace(/\[.*?\]/g, '')
    .trim();

  const keyLower = cleanTitle.toLowerCase();
  if (VAULT_EXACT_LYRICS[keyLower]) {
    return { plainLyrics: VAULT_EXACT_LYRICS[keyLower], syncedLines: [], duration: 215 };
  }

  try {
    const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(cleanTitle)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const plainLyrics = data?.plainLyrics?.trim() || null;
      const syncedLines = parseLrc(data?.syncedLyrics);
      const duration = Number(data?.duration) || 210;
      if (plainLyrics || syncedLines.length > 0) {
        return { plainLyrics, syncedLines, duration };
      }
    }
  } catch (err) {
    console.warn(`[LyricsService] Failed to fetch synced lyrics for ${title}:`, err.message);
  }

  return { plainLyrics: null, syncedLines: [], duration: 210 };
};

export const fetchLiveLyrics = async (title, artist = 'Taylor Swift') => {
  const { plainLyrics } = await fetchSyncedLyrics(title, artist);
  return plainLyrics;
};

export default { fetchLiveLyrics, fetchSyncedLyrics, parseLrc };
