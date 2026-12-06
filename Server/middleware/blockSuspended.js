// middleware/blockSuspended.js - a suspended account (isActive false) can't use the API.
// It checks the token itself, so it runs before the routes' own verifyToken; a bad token is left for them to reject.
const User = require('../models/User');
const { admin } = require('../config/firebase');

const ACTIVE_EVERY_MS = 5 * 60 * 1000;
const MAX_DAYS = 90;

/** Note that the user is using the app: a write at most every few minutes */
const noteActivity = (user) => {
    const now = new Date();
    if (user.lastActiveAt && now - user.lastActiveAt < ACTIVE_EVERY_MS) return;
    const today = now.toISOString().slice(0, 10);
    const update = { $set: { lastActiveAt: now } };
    if (!(user.activeDays || []).includes(today)) update.$push = { activeDays: { $each: [today], $slice: -MAX_DAYS } };
    User.updateOne({ _id: user._id }, update).catch(() => {});
};

const SUSPENDED = {
    error: 'AccountSuspended',
    message: 'Your account has been suspended. Please contact support.',
};

const blockSuspended = async (req, res, next) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return next();
    try {
        const token = header.split('Bearer ')[1];
        // Same check verifyToken makes (and the dev bypass), so the uid can be trusted
        const decoded = process.env.DEV_AUTH_BYPASS === 'true' && process.env.NODE_ENV !== 'production' && token === 'dev-token'
            ? { uid: 'dev-user' }
            : await admin.auth().verifyIdToken(token);
        const user = await User.findOne({ firebaseUid: decoded.uid }).select('isActive lastActiveAt activeDays').lean();
        if (user && user.isActive === false) return res.status(403).json(SUSPENDED);
        if (user) noteActivity(user);
    } catch {
        // Let the route answer a bad or expired token
    }
    return next();
};

module.exports = { blockSuspended, SUSPENDED };
