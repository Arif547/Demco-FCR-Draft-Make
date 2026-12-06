// middleware/auth.js - Firebase Authentication Middleware
const { admin } = require('../config/firebase');

// Local development only: lets the app run without a Firebase project.
// The client sends "dev-token" when VITE_DEV_AUTH_BYPASS=true; it is accepted only
// when DEV_AUTH_BYPASS=true and NODE_ENV is not production.
const DEV_TOKEN = 'dev-token';
const DEV_BYPASS_ENABLED =
    process.env.DEV_AUTH_BYPASS === 'true' && process.env.NODE_ENV !== 'production';
const DEV_USER = {
    uid: 'dev-user',
    email: 'dev@localhost',
    name: 'Dev User',
    emailVerified: true,
    picture: null,
};

if (DEV_BYPASS_ENABLED) {
    console.warn('⚠️  DEV_AUTH_BYPASS is ON: requests with "dev-token" are signed in as Dev User.');
}

const verifyIdToken = async (idToken) => {
    if (DEV_BYPASS_ENABLED && idToken === DEV_TOKEN) {
        return { ...DEV_USER, email_verified: true };
    }
    return admin.auth().verifyIdToken(idToken);
};

/**
 * Verify Firebase ID token from Authorization header.
 * Attaches decoded user info to req.user.
 * 
 * Usage: app.use('/api/projects', verifyToken, projectRoutes);
 */
const verifyToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Missing or invalid Authorization header. Expected: Bearer <token>'
        });
    }

    const idToken = authHeader.split('Bearer ')[1];

    if (!idToken || idToken.trim() === '') {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Token is empty'
        });
    }

    try {
        const decodedToken = await verifyIdToken(idToken);

        // Attach user info to request
        req.user = {
            uid: decodedToken.uid,
            email: decodedToken.email,
            name: decodedToken.name || decodedToken.email?.split('@')[0] || 'User',
            emailVerified: decodedToken.email_verified || false,
            picture: decodedToken.picture || null,
            // When they last typed their password / used Google (ms), and whether a second step (MFA) was used
            authTime: decodedToken.auth_time ? decodedToken.auth_time * 1000 : null,
            secondFactor: Boolean(decodedToken.firebase?.sign_in_second_factor),
        };

        next();
    } catch (error) {
        console.error('Token verification failed:', error.code, error.message);

        if (error.code === 'auth/id-token-expired') {
            return res.status(401).json({
                error: 'TokenExpired',
                message: 'Your session has expired. Please sign in again.'
            });
        }

        if (error.code === 'auth/id-token-revoked') {
            return res.status(401).json({
                error: 'TokenRevoked',
                message: 'Your session has been revoked. Please sign in again.'
            });
        }

        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Invalid authentication token'
        });
    }
};

/**
 * Optional auth middleware - attaches user if token present, but doesn't block.
 * Useful for routes that work both authenticated and unauthenticated.
 */
const optionalAuth = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        req.user = null;
        return next();
    }

    try {
        const idToken = authHeader.split('Bearer ')[1];
        const decodedToken = await verifyIdToken(idToken);
        req.user = {
            uid: decodedToken.uid,
            email: decodedToken.email,
            name: decodedToken.name || decodedToken.email?.split('@')[0] || 'User',
            emailVerified: decodedToken.email_verified || false,
        };
    } catch {
        req.user = null;
    }

    next();
};

module.exports = { verifyToken, optionalAuth };
