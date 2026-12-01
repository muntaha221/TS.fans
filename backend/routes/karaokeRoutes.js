const express = require('express');
const router = express.Router();
const {
  resolveInstrumental,
  proxyAudio,
  getCovers,
  saveCover,
  deleteCover,
} = require('../controllers/karaokeController');

router.post('/instrumental', resolveInstrumental);
router.get('/proxy-audio', proxyAudio);
router.get('/covers', getCovers);
router.post('/covers', saveCover);
router.delete('/covers/:id', deleteCover);

module.exports = router;
