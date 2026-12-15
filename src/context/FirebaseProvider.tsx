import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGooglePopup, signOutFirebase } from '../firebase';
import { ensureUserProfile } from '../services/claimsSync';

interface FirebaseContextValue {
  authReady: boolean;
  profileReady: boolean;
  user: User | null;
  cloudDefaultClaimant: string | null;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const STORAGE_KEY_LAST_CLAIMANT = 'says_news_pulse_last_claimant_v1';

function readLocalDefaultClaimant(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_LAST_CLAIMANT) ?? '';
  } catch {
    return '';
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudDefaultClaimant, setCloudDefaultClaimant] = useState<string | null>(
    null
  );
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfileReady(false);
        setCloudDefaultClaimant(null);
        return;
      }

      if (!nextUser.emailVerified) {
        setProfileReady(false);
        setAuthError(
          'Please sign in with a verified Google account to sync claimed stories.'
        );
        return;
      }

      setProfileReady(false);
      try {
        const storedDefault = await ensureUserProfile(
          nextUser,
          readLocalDefaultClaimant()
        );
        if (!active) return;
        setCloudDefaultClaimant(storedDefault);
        setProfileReady(true);
        setAuthError(null);
      } catch (err) {
        if (!active) return;
        setAuthError(
          err instanceof Error ? err.message : 'Unable to initialize user profile.'
        );
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        // User intentionally dismissed popup
        return;
      }
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in failed. Please try again.'
      );
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOutFirebase();
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        profileReady,
        user,
        cloudDefaultClaimant,
        isSigningIn,
        authError,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
