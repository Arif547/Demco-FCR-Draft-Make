// routes/feedback.js - the Feedback button. Anyone can send it, signed in or not (admins read it in /admin).
const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { handleValidation } = require('../middleware/validate');
const { optionalAuth } = require('../middleware/auth');
const User = require('../models/User');
const Feedback = require('../models/Feedback');
const { KINDS } = Feedback;

/**
 * POST /api/feedback  { kind, message, contact?, page? }
 * Signed-in senders are attached automatically (name, email, plan).
 */
router.post('/',
    optionalAuth,
    [
        body('kind').optional().isIn(KINDS),
        body('message').isString().trim().isLength({ min: 3, max: 2000 }).withMessage('Write a few words (up to 2000 characters)'),
        body('contact').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }),
        body('page').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = req.user ? await User.findOne({ firebaseUid: req.user.uid }).select('name email plan') : null;
            await Feedback.create({
                kind: req.body.kind || 'other',
                message: req.body.message,
                contact: req.body.contact || '',
                page: (req.body.page || '').split('?')[0].slice(0, 200),
                userId: user?._id || null,
                userName: user?.name || '',
                userEmail: user?.email || '',
                userPlan: user?.plan || '',
            });
            res.status(201).json({ message: 'Thank you! Your feedback was sent.' });
        } catch (error) {
            console.error('Feedback error:', error);
            res.status(500).json({ error: 'Failed to send your feedback' });
        }
    }
);

module.exports = router;
