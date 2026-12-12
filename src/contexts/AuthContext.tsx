import {
  EmailAuthProvider,
  GithubAuthProvider,
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { UserProfile } from '../types/briefready';
import { mapFirebaseAuthError } from '../utils/authValidation';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  hasPasswordProvider: boolean;
  hasGoogleProvider: boolean;
  hasGithubProvider: boolean;
  signUp: (params: { fullName: string; email: string; password: string }) => Promise<void>;
  login: (params: { email: string; password: string; rememberMe: boolean }) => Promise<void>;
  signInWithGoogle: (rememberMe?: boolean) => Promise<void>;
  signInWithGithub: (rememberMe?: boolean) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateFullName: (fullName: string) => Promise<void>;
  requestEmailUpdate: (params: { newEmail: string; currentPassword: string }) => Promise<void>;
  changePassword: (params: { currentPassword: string; newPassword: string }) => Promise<void>;
  linkAccountPassword: (newPassword: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  deleteAccount: (currentPassword?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getLocalOnboardingFlag(uid: string): boolean {
  try {
    return localStorage.getItem(`briefready_onboarding_${uid}`) === 'true';
  } catch {
    return false;
  }
}

function setLocalOnboardingFlag(uid: string, completed: boolean): void {
  try {
    localStorage.setItem(`briefready_onboarding_${uid}`, completed ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}

function formatTimestamp(ts: unknown): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Prevents race between signUp/login and onAuthStateChanged creating /users/{uid} twice
  const pendingSignUpNameRef = useRef<string | null>(null);
  const profileInFlightRef = useRef<Map<string, Promise<UserProfile>>>(new Map());

  const ensureAndLoadUserProfile = useCallback(
    async (firebaseUser: User, preferredFullName?: string): Promise<UserProfile> => {
      const uid = firebaseUser.uid;
      const existingPromise = profileInFlightRef.current.get(uid);
      if (existingPromise) {
        return existingPromise;
      }

      const task = (async (): Promise<UserProfile> => {
        const userPath = `users/${uid}`;
        const userRef = doc(db, 'users', uid);
        const resolvedPreferred = (preferredFullName || pendingSignUpNameRef.current || '').trim();
        const fallbackName = (
          resolvedPreferred ||
          firebaseUser.displayName ||
          firebaseUser.email?.split('@')[0] ||
          'BriefReady User'
        )
          .trim()
          .slice(0, 100);
        const rawEmail = (
          firebaseUser.email ||
          firebaseUser.providerData?.find((p) => p.email)?.email ||
          ''
        )
          .trim()
          .slice(0, 254);
        const email =
          rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
            ? rawEmail
            : `${uid}@github.noreply.local`;

        try {
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            const data = snap.data();
            const loaded: UserProfile = {
              uid,
              fullName: String(data.fullName || fallbackName),
              email: String(data.email || email),
              onboardingCompleted:
                typeof data.onboardingCompleted === 'boolean'
                  ? data.onboardingCompleted
                  : getLocalOnboardingFlag(uid),
              createdAt: formatTimestamp(data.createdAt),
              updatedAt: formatTimestamp(data.updatedAt),
            };
            const updates: Record<string, unknown> = {};
            if (resolvedPreferred && loaded.fullName !== resolvedPreferred) {
              updates.fullName = resolvedPreferred.slice(0, 100);
              loaded.fullName = resolvedPreferred.slice(0, 100);
            }
            if (email && loaded.email !== email) {
              updates.email = email;
              loaded.email = email;
            }
            if (Object.keys(updates).length > 0) {
              try {
                await updateDoc(userRef, {
                  ...updates,
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // Non-blocking profile sync
              }
            }
            return loaded;
          }

          await setDoc(userRef, {
            uid,
            fullName: fallbackName,
            email,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          return {
            uid,
            fullName: fallbackName,
            email,
            onboardingCompleted: getLocalOnboardingFlag(uid),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, userPath);
        } finally {
          profileInFlightRef.current.delete(uid);
        }
      })();

      profileInFlightRef.current.set(uid, task);
      return task;
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const loadedProfile = await ensureAndLoadUserProfile(firebaseUser);
        setProfile(loadedProfile);
      } catch (err) {
        console.error('Failed loading user profile:', err);
        setProfile({
          uid: firebaseUser.uid,
          fullName:
            pendingSignUpNameRef.current ||
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'User',
          email: firebaseUser.email || '',
          onboardingCompleted: getLocalOnboardingFlag(firebaseUser.uid),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [ensureAndLoadUserProfile]);

  const refreshProfile = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    await current.reload();
    setUser(auth.currentUser);
    if (auth.currentUser) {
      const loaded = await ensureAndLoadUserProfile(auth.currentUser);
      setProfile(loaded);
    }
  }, [ensureAndLoadUserProfile]);

  const signUp = async (params: { fullName: string; email: string; password: string }) => {
    const cleanName = params.fullName.trim().slice(0, 100);
    const cleanEmail = params.email.trim().toLowerCase().slice(0, 254);

    pendingSignUpNameRef.current = cleanName;
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
      await updateProfile(cred.user, { displayName: cleanName });

      const loaded = await ensureAndLoadUserProfile(cred.user, cleanName);
      setProfile(loaded);

      sendEmailVerification(cred.user).catch(() => {});
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    } finally {
      pendingSignUpNameRef.current = null;
    }
  };

  const login = async (params: { email: string; password: string; rememberMe: boolean }) => {
    const cleanEmail = params.email.trim();
    try {
      await setPersistence(
        auth,
        params.rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, params.password);
      const loaded = await ensureAndLoadUserProfile(cred.user);
      setProfile(loaded);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const signInWithGoogle = async (rememberMe = true) => {
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      const loaded = await ensureAndLoadUserProfile(cred.user);
      setProfile(loaded);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const signInWithGithub = async (rememberMe = true) => {
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      const provider = new GithubAuthProvider();
      provider.addScope('read:user');
      provider.addScope('user:email');
      const cred = await signInWithPopup(auth, provider);
      const loaded = await ensureAndLoadUserProfile(cred.user);
      setProfile(loaded);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const requestPasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
  };

  const updateFullName = async (fullName: string) => {
    const current = auth.currentUser;
    if (!current) throw new Error('You must be signed in.');
    const cleanName = fullName.trim().slice(0, 100);
    try {
      await updateProfile(current, { displayName: cleanName });
      const userRef = doc(db, 'users', current.uid);
      await updateDoc(userRef, {
        fullName: cleanName,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) =>
        prev
          ? { ...prev, fullName: cleanName, updatedAt: new Date().toISOString() }
          : {
              uid: current.uid,
              fullName: cleanName,
              email: current.email || '',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }
      );
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const reauthenticateCurrent = async (currentPassword?: string): Promise<User> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('No authenticated user session found.');
    }
    const usesPassword = current.providerData.some((p) => p.providerId === 'password');
    if (usesPassword) {
      if (!current.email) {
        throw new Error('No authenticated email account found.');
      }
      if (!currentPassword) {
        throw new Error('Please enter your current password.');
      }
      const credential = EmailAuthProvider.credential(current.email, currentPassword);
      await reauthenticateWithCredential(current, credential);
      return current;
    }
    const usesGithub = current.providerData.some((p) => p.providerId === 'github.com');
    const usesGoogle = current.providerData.some((p) => p.providerId === 'google.com');
    if (usesGithub && !usesGoogle) {
      const githubProvider = new GithubAuthProvider();
      githubProvider.addScope('read:user');
      githubProvider.addScope('user:email');
      await reauthenticateWithPopup(current, githubProvider);
      return current;
    }
    const googleProvider = new GoogleAuthProvider();
    await reauthenticateWithPopup(current, googleProvider);
    return current;
  };

  const requestEmailUpdate = async (params: { newEmail: string; currentPassword: string }) => {
    try {
      const current = await reauthenticateCurrent(params.currentPassword);
      await verifyBeforeUpdateEmail(current, params.newEmail.trim());
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const changePassword = async (params: { currentPassword: string; newPassword: string }) => {
    try {
      const current = await reauthenticateCurrent(params.currentPassword);
      await updatePassword(current, params.newPassword);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const linkAccountPassword = async (newPassword: string) => {
    const current = auth.currentUser;
    if (!current || !current.email) throw new Error('No authenticated email account found.');
    try {
      const credential = EmailAuthProvider.credential(current.email, newPassword);
      await linkWithCredential(current, credential);
      await current.reload();
      setUser(auth.currentUser);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const sendVerificationEmail = async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('You must be signed in.');
    try {
      await sendEmailVerification(current);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const deleteAccount = async (currentPassword?: string) => {
    try {
      const current = await reauthenticateCurrent(currentPassword);
      const uid = current.uid;

      try {
        const q = query(collection(db, 'projects'), where('userId', '==', uid), limit(200));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
        await deleteDoc(doc(db, 'users', uid));
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.DELETE, `users/${uid}`);
      }

      await deleteUser(current);
      setProfile(null);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  };

  const updateOnboardingStatus = async (completed: boolean) => {
    const current = auth.currentUser;
    if (!current) return;
    setLocalOnboardingFlag(current.uid, completed);
    setProfile((prev) =>
      prev
        ? { ...prev, onboardingCompleted: completed, updatedAt: new Date().toISOString() }
        : {
            uid: current.uid,
            fullName: current.displayName || current.email?.split('@')[0] || 'User',
            email: current.email || '',
            onboardingCompleted: completed,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
    );
    try {
      await updateDoc(doc(db, 'users', current.uid), {
        onboardingCompleted: completed,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Per-uid localStorage fallback already updated
    }
  };

  const completeOnboarding = () => updateOnboardingStatus(true);
  const resetOnboarding = () => updateOnboardingStatus(false);

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );
  const hasGoogleProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com')
  );
  const hasGithubProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'github.com')
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        hasPasswordProvider,
        hasGoogleProvider,
        hasGithubProvider,
        signUp,
        login,
        signInWithGoogle,
        signInWithGithub,
        requestPasswordReset,
        logout,
        updateFullName,
        requestEmailUpdate,
        changePassword,
        linkAccountPassword,
        sendVerificationEmail,
        deleteAccount,
        refreshProfile,
        completeOnboarding,
        resetOnboarding,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
