// routes/errors.js - browsers report crashes here (the app's error boundary and uncaught errors)
const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { handleValidation } = require('../middleware/validate');
const { optionalAuth } = require('../middleware/auth');
const { recordError } = require('../utils/errorLog');

/** POST /api/errors  { message, stack?, page? } -> 204 */
router.post('/',
    optionalAuth,
    [
        body('message').isString().trim().isLength({ min: 1, max: 500 }),
        body('stack').optional({ values: 'falsy' }).isString().isLength({ max: 4000 }),
        body('page').optional({ values: 'falsy' }).isString().isLength({ max: 200 }),
    ],
    handleValidation,
    async (req, res) => {
        await recordError({
            source: 'client',
            message: req.body.message,
            stack: req.body.stack || '',
            where: req.body.page || '',
            userEmail: req.user?.email || '',
            userAgent: req.headers['user-agent'],
        });
        res.status(204).end();
    }
);

module.exports = router;
