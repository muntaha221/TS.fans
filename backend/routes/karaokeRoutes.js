const express = require('express');
const router = express.Router();
const { resolveInstrumental } = require('../controllers/karaokeController');

router.post('/instrumental', resolveInstrumental);

module.exports = router;
