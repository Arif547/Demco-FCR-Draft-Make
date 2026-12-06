// routes/site.js - public site switches the pages read before sign-in: the announcement banner, and whether sign-ups are open
const express = require('express');
const router = express.Router();
const { getSiteConfig } = require('../config/site');

/** GET /api/site -> { signupsOpen, announcement: { enabled, text, tone }, porcelainTexts: { normal, recycled, mixed } ('' = built-in) } */
router.get('/', async (req, res) => {
    const c = await getSiteConfig();
    res.json({ signupsOpen: c.signupsOpen, announcement: c.announcement, porcelainTexts: c.porcelainTexts });
});

module.exports = router;
