// Live lyrics fetcher using LRCLIB API with local caching

const LYRICS_CACHE_PREFIX = 'swiftay_lyrics_cache_';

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

export const fetchLiveLyrics = async (title, artist = 'Taylor Swift') => {
  if (!title) return null;

  const cleanTitle = title
    .replace(/\(Taylor's Version\)/gi, '')
    .replace(/\(From The Vault\)/gi, '')
    .replace(/\[.*?\]/g, '')
    .trim();

  const keyLower = cleanTitle.toLowerCase();
  if (VAULT_EXACT_LYRICS[keyLower]) {
    return VAULT_EXACT_LYRICS[keyLower];
  }

  const cacheKey = `${LYRICS_CACHE_PREFIX}${cleanTitle.toLowerCase()}`;

  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) return cached;
  } catch (e) {}

  try {
    const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(cleanTitle)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data && data.plainLyrics && data.plainLyrics.trim().length > 20) {
        const lyrics = data.plainLyrics.trim();
        try {
          localStorage.setItem(cacheKey, lyrics);
        } catch (e) {}
        return lyrics;
      }
    }
  } catch (err) {
    console.warn(`[LyricsService] Failed to fetch live lyrics for ${title}:`, err.message);
  }

  return null;
};

export default { fetchLiveLyrics };
