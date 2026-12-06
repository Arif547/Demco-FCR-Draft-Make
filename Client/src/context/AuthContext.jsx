// src/context/AuthContext.jsx - Authentication state management
import React, { createContext, useContext, useState, useEffect } from 'react';
import {
    auth,
    onAuthStateChanged,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    logOut,
    resetPassword,
    updateUserProfile,
    DEV_AUTH_BYPASS,
} from '../config/firebase';
import { authApi } from '../utils/api';

const AuthContext = createContext(null);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [firebaseUser, setFirebaseUser] = useState(null);
    const [dbUser, setDbUser] = useState(null);
    const [organization, setOrganization] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Listen for Firebase auth state changes
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            setFirebaseUser(user);

            if (user) {
                try {
                    // Sync with our backend
                    const data = await authApi.getProfile();
                    setDbUser(data.user);
                    setOrganization(data.organization);
                    setError(null);
                } catch (err) {
                    // If user doesn't exist in DB yet, that's OK — they'll register
                    if (err.status === 404 && DEV_AUTH_BYPASS) {
                        // Dev bypass: create the Dev User in MongoDB on first load
                        // (StrictMode runs this twice; the loser gets 409, so re-read the profile)
                        const data = await authApi
                            .register({ name: user.displayName })
                            .catch(() => authApi.getProfile());
                        setDbUser(data.user);
                        setOrganization(data.organization);
                    } else if (err.status === 404) {
                        setDbUser(null);
                        setOrganization(null);
                    } else {
                        console.error('Failed to sync user profile:', err);
                        setError(err.message);
                    }
                }
            } else {
                setDbUser(null);
                setOrganization(null);
            }

            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    /**
     * Register with email & password, then sync to backend
     */
    const signUpWithEmail = async (email, password, name) => {
        try {
            setError(null);
            const result = await registerWithEmail(email, password);

            // Update Firebase profile with display name
            await updateUserProfile(result.user, { displayName: name });

            // Register in our backend
            const data = await authApi.register({ name });
            setDbUser(data.user);
            setOrganization(data.organization);

            return data;
        } catch (err) {
            // The server refused (sign-ups closed, account suspended): don't stay half signed in
            if (err.status === 403) await logOut().catch(() => {});
            const message = getFirebaseErrorMessage(err);
            setError(message);
            throw new Error(message);
        }
    };

    /**
     * Sign in with email & password
     */
    const signInWithEmail = async (email, password) => {
        try {
            setError(null);
            await loginWithEmail(email, password);

            // Backend profile will be synced by onAuthStateChanged
            // But let's also ensure registration for first-time users
            try {
                await authApi.register();
            } catch {
                // Ignore — user might already be registered
            }
        } catch (err) {
            const message = getFirebaseErrorMessage(err);
            setError(message);
            throw new Error(message);
        }
    };

    /**
     * Sign in with Google
     */
    const signInWithGoogle = async () => {
        try {
            setError(null);
            const result = await loginWithGoogle();

            // Register/sync with backend
            const data = await authApi.register({
                name: result.user.displayName || result.user.email.split('@')[0],
            });
            setDbUser(data.user);
            setOrganization(data.organization);

            return data;
        } catch (err) {
            // The server refused (sign-ups closed, account suspended): don't stay half signed in
            if (err.status === 403) await logOut().catch(() => {});
            const message = getFirebaseErrorMessage(err);
            setError(message);
            throw new Error(message);
        }
    };

    /**
     * Sign out
     */
    const signOutUser = async () => {
        try {
            await logOut();
            setDbUser(null);
            setOrganization(null);
            setError(null);
        } catch (err) {
            console.error('Sign out error:', err);
        }
    };

    /**
     * Send password reset email
     */
    const sendResetEmail = async (email) => {
        try {
            setError(null);
            await resetPassword(email);
        } catch (err) {
            const message = getFirebaseErrorMessage(err);
            setError(message);
            throw new Error(message);
        }
    };

    /**
     * Refresh user profile from backend
     */
    const refreshProfile = async () => {
        try {
            const data = await authApi.getProfile();
            setDbUser(data.user);
            setOrganization(data.organization);
        } catch (err) {
            console.error('Failed to refresh profile:', err);
        }
    };

    const value = {
        // State
        user: dbUser,
        firebaseUser,
        organization,
        loading,
        error,
        isAuthenticated: !!firebaseUser && !!dbUser,

        // Computed
        canCreateProject: dbUser?.canCreateProject ?? false,
        currentPlan: dbUser?.plan || 'free',

        // Actions
        signUpWithEmail,
        signInWithEmail,
        signInWithGoogle,
        signOut: signOutUser,
        sendResetEmail,
        refreshProfile,
        clearError: () => setError(null),
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

/**
 * Map Firebase error codes to user-friendly messages
 */
function getFirebaseErrorMessage(error) {
    const code = error?.code || '';
    switch (code) {
        case 'auth/email-already-in-use':
            return 'An account with this email already exists.';
        case 'auth/invalid-email':
            return 'Please enter a valid email address.';
        case 'auth/operation-not-allowed':
            return 'This sign-in method is not enabled.';
        case 'auth/weak-password':
            return 'Password must be at least 6 characters.';
        case 'auth/user-disabled':
            return 'This account has been disabled.';
        case 'auth/user-not-found':
            return 'No account found with this email.';
        case 'auth/wrong-password':
            return 'Incorrect password.';
        case 'auth/invalid-credential':
            return 'Invalid email or password.';
        case 'auth/too-many-requests':
            return 'Too many attempts. Please try again later.';
        case 'auth/popup-closed-by-user':
            return 'Sign-in was cancelled.';
        case 'auth/network-request-failed':
            return 'Network error. Please check your connection.';
        // Setup problems in the Firebase project, not the user's fault
        case 'auth/configuration-not-found':
            return 'Sign-in isn’t set up yet. (Admin: open Firebase Console → Authentication → Get started.)';
        case 'auth/unauthorized-domain':
            return 'Sign-in isn’t allowed on this website yet. (Admin: add this domain in Firebase Console → Authentication → Settings → Authorized domains.)';
        case 'auth/invalid-api-key':
        case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
            return 'Sign-in is set up with a wrong key. (Admin: check the VITE_FIREBASE_* values in Client/.env.)';
        default:
            return error?.message || 'An unexpected error occurred.';
    }
}

export default AuthContext;
