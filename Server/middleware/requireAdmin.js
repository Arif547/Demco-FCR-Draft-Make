// middleware/requireAdmin.js - only site admins (use after verifyToken)
//
// Being on the admin list is not enough: an admin can change plans and see everyone's data, so the sign-in is checked too.
//   - the email address must be verified (otherwise anyone could sign up with an admin's address)
//   - the sign-in must be recent (ADMIN_MAX_SESSION_HOURS, default 24; 0 turns this off), so a forgotten
//     open laptop doesn't stay an admin for ever
//   - optional: ADMIN_REQUIRE_MFA=true asks for Firebase's second step (needs MFA switched on in Firebase)
const User = require('../models/User');
const { isAdminUser } = require('../config/billing');

const maxSessionHours = () => {
    const n = Number(process.env.ADMIN_MAX_SESSION_HOURS);
    return Number.isFinite(n) && process.env.ADMIN_MAX_SESSION_HOURS !== undefined && process.env.ADMIN_MAX_SESSION_HOURS !== '' ? n : 24;
};

/** @returns {{ status: number, body: object }|null} why this sign-in may not use admin tools, or null if fine */
const adminSignInProblem = (reqUser) => {
    if (!reqUser.emailVerified) {
        return { status: 403, body: { error: 'EmailNotVerified', message: 'Verify your email address (Settings → Security) to use the admin dashboard.' } };
    }
    const hours = maxSessionHours();
    if (hours > 0 && reqUser.authTime && Date.now() - reqUser.authTime > hours * 60 * 60 * 1000) {
        return { status: 401, body: { error: 'ReauthRequired', message: 'For safety, sign in again to use the admin dashboard.' } };
    }
    if (process.env.ADMIN_REQUIRE_MFA === 'true' && !reqUser.secondFactor) {
        return { status: 403, body: { error: 'MfaRequired', message: 'Admins must sign in with a second step (2-step verification).' } };
    }
    return null;
};

const requireAdmin = async (req, res, next) => {
    try {
        const user = await User.findOne({ firebaseUid: req.user.uid });
        if (!isAdminUser(user)) {
            return res.status(403).json({ error: 'Admins only' });
        }
        const problem = adminSignInProblem(req.user);
        if (problem) return res.status(problem.status).json(problem.body);
        req.dbUser = user;
        next();
    } catch (error) {
        console.error('Admin check failed:', error);
        res.status(500).json({ error: 'Admin check failed' });
    }
};

module.exports = { requireAdmin, adminSignInProblem };
