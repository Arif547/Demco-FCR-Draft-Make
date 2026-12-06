// src/config/firebase.js - Firebase Client SDK Configuration
import { initializeApp } from 'firebase/app';
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged as firebaseOnAuthStateChanged,
    updateProfile,
    sendPasswordResetEmail,
    sendEmailVerification,
    EmailAuthProvider,
    reauthenticateWithCredential,
    updatePassword,
    verifyPasswordResetCode,
    confirmPasswordReset,
    applyActionCode,
    checkActionCode,
} from 'firebase/auth';

// Local development only: VITE_DEV_AUTH_BYPASS=true skips Firebase entirely and signs
// everyone in as a fake "Dev User". The server must have DEV_AUTH_BYPASS=true to accept it.
export const DEV_AUTH_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === 'true';

// Firebase configuration
// Replace with your actual Firebase project config
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demco-fcr-saas',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

// ---------- Dev bypass (no Firebase) ----------
const DEV_TOKEN = 'dev-token';
const devUser = {
    uid: 'dev-user',
    email: 'dev@localhost',
    displayName: 'Dev User',
    photoURL: null,
    emailVerified: true,
    providerData: [{ providerId: 'password' }],
    metadata: { lastSignInTime: null, creationTime: null },
    getIdToken: async () => DEV_TOKEN,
};
const devAuth = { currentUser: devUser };
const devListeners = new Set();
const notifyDev = () => devListeners.forEach((cb) => cb(devAuth.currentUser));
const devSignIn = async () => {
    devAuth.currentUser = devUser;
    notifyDev();
    return { user: devUser };
};

// ---------- Real Firebase ----------
let app = null;
let auth = devAuth;
let googleProvider = null;

if (!DEV_AUTH_BYPASS) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
} else {
    console.warn('[auth] VITE_DEV_AUTH_BYPASS is on: Firebase is skipped, signed in as Dev User.');
}

// Auth helper functions
export const loginWithGoogle = () =>
    DEV_AUTH_BYPASS ? devSignIn() : signInWithPopup(auth, googleProvider);
export const loginWithEmail = (email, password) =>
    DEV_AUTH_BYPASS ? devSignIn() : signInWithEmailAndPassword(auth, email, password);
export const registerWithEmail = (email, password) =>
    DEV_AUTH_BYPASS ? devSignIn() : createUserWithEmailAndPassword(auth, email, password);
export const logOut = async () => {
    if (!DEV_AUTH_BYPASS) return signOut(auth);
    devAuth.currentUser = null;
    notifyDev();
};
export const resetPassword = (email) =>
    DEV_AUTH_BYPASS ? Promise.resolve() : sendPasswordResetEmail(auth, email);

// Links in Firebase emails (reset password, verify email, undo an email change) land on /auth/action
// with ?mode=...&oobCode=... when the action URL is set to this site in the Firebase console.
/** The email a reset link is for. Throws if the link is invalid or already used. */
export const checkResetCode = (code) => verifyPasswordResetCode(auth, code);
export const finishPasswordReset = (code, newPassword) => confirmPasswordReset(auth, code, newPassword);
/** Confirm an email address, or undo an email change */
export const applyEmailAction = (code) => applyActionCode(auth, code);
/** The email an action link belongs to (for 'recoverEmail' links, the old address) */
export const emailOfActionCode = async (code) => (await checkActionCode(auth, code)).data.email;

/** How this account signs in: 'password', 'google.com', … */
export const signInMethods = (user) => (user?.providerData || []).map((p) => p.providerId);

/**
 * Change the password of an email/password account. Firebase asks for the current
 * password again first, so a stolen open session can't change it.
 */
export const changePassword = async (currentPassword, newPassword) => {
    if (DEV_AUTH_BYPASS) return;
    const user = auth.currentUser;
    if (!user?.email) throw Object.assign(new Error('Not signed in'), { code: 'auth/no-current-user' });
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
    await updatePassword(user, newPassword);
};

/** Email a link that confirms the address belongs to this user */
export const sendVerification = () =>
    DEV_AUTH_BYPASS ? Promise.resolve() : sendEmailVerification(auth.currentUser);

export const updateUserProfile = (user, data) =>
    DEV_AUTH_BYPASS ? Promise.resolve() : updateProfile(user, data);

export const onAuthStateChanged = (authInstance, callback) => {
    if (!DEV_AUTH_BYPASS) return firebaseOnAuthStateChanged(authInstance, callback);
    devListeners.add(callback);
    queueMicrotask(() => callback(devAuth.currentUser));
    return () => devListeners.delete(callback);
};

/**
 * Get the current user's Firebase ID token (for API auth headers)
 * @returns {Promise<string|null>} The ID token or null
 */
export const getIdToken = async () => {
    const user = auth.currentUser;
    if (!user) return null;
    try {
        return await user.getIdToken(/* forceRefresh */ false);
    } catch {
        return null;
    }
};

export { auth };
export default app;
