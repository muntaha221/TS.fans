const mongoose = require('mongoose');

const vocalCoverSchema = new mongoose.Schema(
  {
    songId: { type: String, required: true },
    songTitle: { type: String, required: true },
    albumTitle: { type: String, default: 'Taylor Swift' },
    albumCover: { type: String, default: '/hero.jpg' },
    singerName: { type: String, default: 'Guest Swiftie' },
    syncScore: { type: Number, default: 0 },
    vocalScore: { type: Number, default: 0 },
    syncOffsetMs: { type: Number, default: -65 },
    durationSec: { type: Number, default: 0 },
    audioDataUrl: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('VocalCover', vocalCoverSchema);
