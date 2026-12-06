// config/firebase.js - Firebase Admin SDK initialization
// firebase-admin v12+ removed the namespaced API (admin.apps, admin.credential, admin.auth()),
// so this uses the modular entry points and exposes a small `admin` shim for existing callers.
const { initializeApp, getApps, cert, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

// Initialize Firebase Admin with service account
// In production, set FIREBASE_SERVICE_ACCOUNT as a JSON string in env vars
// Or use GOOGLE_APPLICATION_CREDENTIALS to point to the key file
const initializeFirebase = () => {
    if (getApps().length > 0) {
        return getApps()[0];
    }

    try {
        let app;
        if (process.env.FIREBASE_SERVICE_ACCOUNT) {
            const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
            app = initializeApp({
                credential: cert(serviceAccount),
            });
        } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
            // Uses the file path from env var automatically
            app = initializeApp({
                credential: applicationDefault(),
            });
        } else {
            // Fallback for development - will use emulator if configured
            app = initializeApp({
                projectId: process.env.FIREBASE_PROJECT_ID || 'demco-fcr-saas',
            });
        }

        console.log('Firebase Admin SDK initialized successfully');
        return app;
    } catch (error) {
        console.error('Failed to initialize Firebase Admin SDK:', error.message);
        throw error;
    }
};

const firebaseAdmin = initializeFirebase();

// Compatibility shim so callers can keep using admin.auth().verifyIdToken(...)
const admin = {
    app: firebaseAdmin,
    auth: () => getAuth(firebaseAdmin),
};

module.exports = { firebaseAdmin, admin };
