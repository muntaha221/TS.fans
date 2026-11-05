const https = require('https');
const fs = require('fs');
const path = require('path');
const { initialAlbumsData } = require('../data/discographyData.js');

const patientZeroLyrics = `[Chorus]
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
But if you're sick of him, I got you, I was patient zero`;

const perfectlyGoodHeartLyrics = `[Chorus]
Why would you wanna break a perfectly good heart?
Why would you wanna take our love and tear it all apart, now?
Why would you wanna make the very first scar?
Why would you wanna break a perfectly good heart?

[Verse 1]
Maybe I should've seen the signs, should've read the writing on the wall
And realized by the distance in your eyes that I would be the one to fall
No matter what you say, I still can't believe
That you would walk away
It don't make sense to me, but

[Chorus]
Why would you wanna break a perfectly good heart?
Why would you wanna take our love and tear it all apart, now?
Why would you wanna make the very first scar?
Why would you wanna break a perfectly good heart?

[Bridge]
It's not unbroken anymore
How do I get it back the way it was before?

[Chorus]
Why would you wanna break a perfectly good heart?
Why would you wanna take our love and tear it all apart, now?
Why would you wanna make the very first scar?
Why would you wanna break a perfectly good heart?
Why would you wanna break a perfectly good heart?
Why would you wanna take our love and tear it all apart, now?
Why would you wanna make the very first scar?
Why would you wanna break a perfectly good heart?`;

function fetchDeezerPreview(trackTitle) {
  return new Promise(resolve => {
    let clean = trackTitle
      .replace(/\(Taylor's Version\)/gi, '')
      .replace(/\(From The Vault\)/gi, '')
      .replace(/\(feat.*?\)/gi, '')
      .replace(/\[.*?\]/g, '')
      .replace(/[’']/g, ' ')
      .trim();
    const url = 'https://api.deezer.com/search?q=' + encodeURIComponent('Taylor Swift ' + clean);
    https.get(url, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          if (j.data && j.data.length > 0) {
            const cleanLower = clean.toLowerCase();
            const match = j.data.find(t => {
              const isTS = t.artist.name.toLowerCase().includes('taylor swift');
              const tTitle = t.title.toLowerCase().replace(/[’']/g, ' ');
              return isTS && (tTitle.includes(cleanLower) || cleanLower.includes(tTitle));
            });
            if (match && match.preview) {
              return resolve(match.preview);
            }
          }
        } catch {}
        resolve(null);
      });
    }).on('error', () => resolve(null));
  });
}

async function update() {
  console.log('Starting full authentic sync for discographyData.js...');
  for (const album of initialAlbumsData) {
    for (const song of album.songs) {
      if (song.title === 'Patient Zero') {
        song.lyrics = patientZeroLyrics;
        song.previewUrl = '/patient_zero_preview.mp3';
        console.log('Fixed Patient Zero: authentic lyrics & local preview');
      } else if (song.title === 'The Fate of Ophelia') {
        song.previewUrl = '/fate_of_ophelia_preview.mp3';
        console.log('Fixed The Fate of Ophelia preview');
      } else if (song.title === 'Elizabeth Taylor') {
        song.previewUrl = '/elizabeth_taylor_preview.mp3';
        console.log('Fixed Elizabeth Taylor preview');
      } else if (song.title === 'A Perfectly Good Heart') {
        song.lyrics = perfectlyGoodHeartLyrics;
        console.log('Fixed A Perfectly Good Heart lyrics');
      }

      if (!song.previewUrl) {
        const preview = await fetchDeezerPreview(song.title);
        if (preview) {
          song.previewUrl = preview;
          console.log(`Attached preview for [${album.title}] ${song.title}`);
        }
        await new Promise(r => setTimeout(r, 60));
      }
    }
  }

  const outPath = path.join(__dirname, '../data/discographyData.js');
  const code = '// Authentic Taylor Swift discography with real lyrics and official audio previews\nexport const initialAlbumsData = ' + JSON.stringify(initialAlbumsData, null, 2) + ';\n';
  fs.writeFileSync(outPath, code, 'utf8');
  console.log('Successfully updated discographyData.js at ' + outPath);
}

update();

