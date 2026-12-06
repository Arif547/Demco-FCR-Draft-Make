// utils/errorLog.js - write an error to the ErrorLog collection. Never throws: logging must not cause a second failure.
const crypto = require('crypto');
const mongoose = require('mongoose');
const ErrorLog = require('../models/ErrorLog');

/** /api/projects/6b13c3d519145cd521d54029 -> /api/projects/:id, so one bug is one row */
const generalize = (path) => String(path || '')
    .split('?')[0]
    .replace(/[0-9a-f]{24}/gi, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:n');

const clip = (s, n) => String(s ?? '').slice(0, n);

/**
 * @param {{ source: 'server'|'client', message: string, stack?: string, where?: string, status?: number|null,
 *           userEmail?: string, userAgent?: string }} e
 */
const recordError = async (e) => {
    try {
        if (mongoose.connection.readyState !== 1) return; // the database is the likely problem: nothing to write to
        const message = clip(e.message, 500) || 'Unknown error';
        const where = clip(generalize(e.where), 200);
        // The first stack line says where in the code it happened
        const topLine = clip(e.stack, 4000).split('\n').find((l) => l.trim().startsWith('at ')) || '';
        const fingerprint = crypto.createHash('sha1').update([e.source, e.status ?? '', where, message, topLine.trim()].join('|')).digest('hex');
        const now = new Date();
        await ErrorLog.updateOne(
            { fingerprint },
            {
                $inc: { count: 1 },
                $set: { lastAt: now, userEmail: clip(e.userEmail, 160), userAgent: clip(e.userAgent, 200) },
                $setOnInsert: { source: e.source, message, stack: clip(e.stack, 4000), where, status: e.status ?? null, firstAt: now },
            },
            { upsert: true }
        );
    } catch {
        /* a failed log write is not worth a second error */
    }
};

/**
 * Express middleware: remember every 5xx answer (what failed and where). Unhandled errors also arrive here
 * through the error handler with a stack. 503 (database down) is skipped: it can't be written anyway.
 */
const captureServerErrors = (req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
        if (res.statusCode >= 500 && res.statusCode !== 503 && !res.locals.errorLogged) {
            recordError({
                source: 'server',
                message: body?.message || body?.error || `HTTP ${res.statusCode}`,
                where: `${req.method} ${req.originalUrl}`,
                status: res.statusCode,
                userEmail: req.user?.email || '',
                userAgent: req.headers['user-agent'],
            });
        }
        return json(body);
    };
    next();
};

module.exports = { recordError, captureServerErrors, generalize };
