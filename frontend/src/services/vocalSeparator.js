// Frequency-Domain STFT Stereo Vocal Separator & Offline Auto-Sync Studio Mixer
// Strips center-panned lead vocals cleanly while preserving bass, drums & stereo instruments,
// then auto-syncs, masters, and encodes the user's vocal cover + backing track to WAV.

const FFT_SIZE = 2048;
const HOP_SIZE = 512;

// Precompute bit-reversal, twiddle factors & Hann window once
const REV = new Uint32Array(FFT_SIZE);
const COS_TABLE = new Float32Array(FFT_SIZE / 2);
const SIN_TABLE = new Float32Array(FFT_SIZE / 2);
const HANN = new Float32Array(FFT_SIZE);

(() => {
  const bits = Math.log2(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) {
    let x = i;
    let r = 0;
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    REV[i] = r;
    HANN[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / FFT_SIZE));
  }
  for (let i = 0; i < FFT_SIZE / 2; i++) {
    const angle = (-2 * Math.PI * i) / FFT_SIZE;
    COS_TABLE[i] = Math.cos(angle);
    SIN_TABLE[i] = Math.sin(angle);
  }
})();

function fftInPlace(re, im, inverse = false) {
  const n = FFT_SIZE;
  for (let i = 0; i < n; i++) {
    const j = REV[i];
    if (i < j) {
      let tmp = re[i];
      re[i] = re[j];
      re[j] = tmp;
      tmp = im[i];
      im[i] = im[j];
      im[j] = tmp;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const idx = k * step;
        const cos = COS_TABLE[idx];
        const sin = inverse ? -SIN_TABLE[idx] : SIN_TABLE[idx];
        const evenIdx = i + k;
        const oddIdx = evenIdx + half;

        const tre = re[oddIdx] * cos - im[oddIdx] * sin;
        const tim = re[oddIdx] * sin + im[oddIdx] * cos;

        re[oddIdx] = re[evenIdx] - tre;
        im[oddIdx] = im[evenIdx] - tim;
        re[evenIdx] += tre;
        im[evenIdx] += tim;
      }
    }
  }

  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function bandSuppressionWeight(freq) {
  if (freq < 140) return 0.0; // Preserve punchy sub-bass & kick
  if (freq < 230) return (freq - 140) / 90;
  if (freq <= 4400) return 1.0; // Full human vocal fundamental & harmonics
  if (freq < 6500) return 1.0 - ((freq - 4400) / 2100) * 0.78;
  return 0.12; // Preserve cymbals & upper shimmer
}

/**
 * Separates center lead vocals from a stereo AudioBuffer using STFT Mid/Side spectral masking.
 */
export async function isolateInstrumentalBuffer(ctx, sourceBuffer, onProgress = null) {
  const sampleRate = sourceBuffer.sampleRate;
  const totalLen = sourceBuffer.length;
  const inL = sourceBuffer.getChannelData(0);
  const inR = sourceBuffer.numberOfChannels > 1 ? sourceBuffer.getChannelData(1) : inL;

  const outBuffer = ctx.createBuffer(2, totalLen, sampleRate);
  const outL = outBuffer.getChannelData(0);
  const outR = outBuffer.getChannelData(1);

  const lRe = new Float32Array(FFT_SIZE);
  const lIm = new Float32Array(FFT_SIZE);
  const rRe = new Float32Array(FFT_SIZE);
  const rIm = new Float32Array(FFT_SIZE);

  const binHz = sampleRate / FFT_SIZE;
  const halfN = FFT_SIZE / 2;
  const totalFrames = Math.max(1, Math.floor((totalLen - FFT_SIZE) / HOP_SIZE));
  let frameCount = 0;

  for (let pos = 0; pos + FFT_SIZE <= totalLen; pos += HOP_SIZE) {
    for (let i = 0; i < FFT_SIZE; i++) {
      const w = HANN[i];
      lRe[i] = inL[pos + i] * w;
      lIm[i] = 0;
      rRe[i] = inR[pos + i] * w;
      rIm[i] = 0;
    }

    fftInPlace(lRe, lIm, false);
    fftInPlace(rRe, rIm, false);

    // Spectral Mid/Side Vocal Suppression Masking
    for (let k = 0; k <= halfN; k++) {
      const freq = k * binHz;
      const bw = bandSuppressionWeight(freq);

      const mRe = 0.5 * (lRe[k] + rRe[k]);
      const mIm = 0.5 * (lIm[k] + rIm[k]);
      const sRe = 0.5 * (lRe[k] - rRe[k]);
      const sIm = 0.5 * (lIm[k] - rIm[k]);

      let mask = 1.0;
      if (bw > 0.001) {
        const magM = Math.hypot(mRe, mIm);
        const magS = Math.hypot(sRe, sIm);
        const centerDom = magM / (magM + magS + 1e-7);
        const p = clamp01((centerDom - 0.48) / 0.34);
        const smoothP = p * p * (3 - 2 * p);
        mask = 1.0 - bw * 0.95 * smoothP;
      }

      const sideBoost = 1.0 + bw * 0.14;
      const outMRe = mRe * mask;
      const outMIm = mIm * mask;
      const outSRe = sRe * sideBoost;
      const outSIm = sIm * sideBoost;

      const finalLRe = outMRe + outSRe;
      const finalLIm = outMIm + outSIm;
      const finalRRe = outMRe - outSRe;
      const finalRIm = outMIm - outSIm;

      lRe[k] = finalLRe;
      lIm[k] = finalLIm;
      rRe[k] = finalRRe;
      rIm[k] = finalRIm;

      if (k > 0 && k < halfN) {
        const conjIdx = FFT_SIZE - k;
        lRe[conjIdx] = finalLRe;
        lIm[conjIdx] = -finalLIm;
        rRe[conjIdx] = finalRRe;
        rIm[conjIdx] = -finalRIm;
      }
    }

    fftInPlace(lRe, lIm, true);
    fftInPlace(rRe, rIm, true);

    // 4x Hann overlap-add divides smoothly by 2.0
    for (let i = 0; i < FFT_SIZE; i++) {
      outL[pos + i] += lRe[i] * 0.5;
      outR[pos + i] += rRe[i] * 0.5;
    }

    frameCount += 1;
    if (frameCount % 220 === 0) {
      if (onProgress) onProgress(Math.min(96, Math.round((frameCount / totalFrames) * 100)));
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  if (onProgress) onProgress(100);
  return outBuffer;
}

/**
 * Generates a short natural studio plate reverb impulse buffer.
 */
function createStudioImpulse(ctx, seconds = 1.15, decay = 3.2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return buf;
}

/**
 * Encodes a stereo AudioBuffer into standard 16-bit PCM WAV Blob.
 */
export function encodeAudioBufferToWav(buffer) {
  const numCh = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const len = buffer.length;
  const bytesPerSample = 2;
  const dataBytes = len * numCh * bytesPerSample;
  const wav = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(wav);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numCh * bytesPerSample, true);
  view.setUint16(32, numCh * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = numCh > 1 ? buffer.getChannelData(1) : ch0;
  let offset = 44;

  for (let i = 0; i < len; i++) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    offset += 2;
    if (numCh > 1) {
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(offset, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wav], { type: 'audio/wav' });
}

/**
 * Auto-syncs and mixes recorded microphone audio onto the isolated instrumental AudioBuffer.
 */
export async function mixVocalCover({
  instrumentalBuffer,
  voiceBlob,
  syncOffsetMs = -65,
  instrumentalGain = 0.88,
  voiceGain = 1.25,
  reverbAmount = 0.16,
  loopBacking = true,
}) {
  const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    const voiceArrayBuf = await voiceBlob.arrayBuffer();
    const voiceBuffer = await tempCtx.decodeAudioData(voiceArrayBuf);

    const sampleRate = instrumentalBuffer.sampleRate;
    const offsetSec = syncOffsetMs / 1000;
    const alignedVoiceLen =
      offsetSec >= 0
        ? voiceBuffer.duration + offsetSec
        : Math.max(0.5, voiceBuffer.duration + offsetSec);

    const outDuration = Math.min(120, Math.max(alignedVoiceLen, Math.min(instrumentalBuffer.duration, alignedVoiceLen + 0.5)));
    const totalSamples = Math.max(sampleRate, Math.floor(outDuration * sampleRate));

    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

    // Master bus compressor glues vocals + backing smoothly
    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.18;
    compressor.connect(offline.destination);

    // 1. Backing Instrumental Layer (loops seamlessly if user sings longer than 30s preview)
    const instSrc = offline.createBufferSource();
    instSrc.buffer = instrumentalBuffer;
    instSrc.loop = loopBacking;
    const instGainNode = offline.createGain();
    instGainNode.gain.value = instrumentalGain;
    instSrc.connect(instGainNode);
    instGainNode.connect(compressor);
    instSrc.start(0);

    // 2. Vocal Chain (High-Pass + Studio Presence EQ + Room Reverb + Auto-Sync alignment)
    const voiceSrc = offline.createBufferSource();
    voiceSrc.buffer = voiceBuffer;

    const hpFilter = offline.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.value = 85;

    const presenceEq = offline.createBiquadFilter();
    presenceEq.type = 'peaking';
    presenceEq.frequency.value = 3100;
    presenceEq.Q.value = 1.1;
    presenceEq.gain.value = 2.6;

    const dryVoiceGain = offline.createGain();
    dryVoiceGain.gain.value = voiceGain;

    const wetVoiceGain = offline.createGain();
    wetVoiceGain.gain.value = voiceGain * reverbAmount;

    const convolver = offline.createConvolver();
    convolver.buffer = createStudioImpulse(offline, 1.15, 3.2);

    voiceSrc.connect(hpFilter);
    hpFilter.connect(presenceEq);
    presenceEq.connect(dryVoiceGain);
    presenceEq.connect(convolver);
    convolver.connect(wetVoiceGain);

    dryVoiceGain.connect(compressor);
    wetVoiceGain.connect(compressor);

    if (offsetSec < 0) {
      // Pull voice earlier to compensate for mic hardware/recorder latency
      const trimStart = Math.min(-offsetSec, Math.max(0, voiceBuffer.duration - 0.1));
      voiceSrc.start(0, trimStart);
    } else {
      voiceSrc.start(offsetSec, 0);
    }

    const rendered = await offline.startRendering();
    const wavBlob = encodeAudioBufferToWav(rendered);
    const url = URL.createObjectURL(wavBlob);

    return {
      blob: wavBlob,
      url,
      durationSec: rendered.duration,
    };
  } finally {
    tempCtx.close().catch(() => {});
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
