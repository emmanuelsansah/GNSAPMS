import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, testConnection } from '../lib/firebase';
import { UserProfile, UserRole } from '../types/gnsapms';
import { logAudit } from '../lib/firestoreService';

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'emmanuelsansah020@gmail.com';

interface PreviewScope {
  role: UserRole;
  regionId?: string;
  districtId?: string;
  schoolId?: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  effectiveRole: UserRole;
  previewScope: PreviewScope | null;
  isSuperAdmin: boolean;
  authError: string | null;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setPreviewScope: (scope: PreviewScope | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [previewScope, setPreviewScope] = useState<PreviewScope | null>(null);

  const ensureUserProfile = useCallback(async (user: User): Promise<UserProfile> => {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const isBootstrap =
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();
    const ts = new Date().toISOString();
    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      fullName: user.displayName || (user.email ? user.email.split('@')[0] : 'GNSAPMS User'),
      role: isBootstrap ? 'super_admin' : 'pending_user',
      status: isBootstrap ? 'active' : 'pending',
      regionId: '',
      districtId: '',
      schoolId: '',
      phone: '',
      createdAt: ts,
      updatedAt: ts,
    };
    await setDoc(ref, newProfile);
    return newProfile;
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (user) {
        try {
          const p = await ensureUserProfile(user);
          setProfile(p);
        } catch (err) {
          console.error('Failed to load user profile:', err);
          setAuthError('Unable to load your user profile. Please confirm your Google account email is verified.');
          setProfile(null);
        }
      } else {
        setProfile(null);
        setPreviewScope(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureUserProfile]);

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        const p = await ensureUserProfile(cred.user);
        setProfile(p);
        try {
          await logAudit({
            actorRole: p.role,
            action: 'USER_LOGIN',
            entityType: 'user',
            entityId: p.uid,
            schoolId: p.schoolId || undefined,
            regionId: p.regionId || undefined,
            districtId: p.districtId || undefined,
            summary: `${p.fullName} signed in via Google Authentication.`,
          });
        } catch {
          // Non-blocking audit log on login
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(msg.includes('popup-closed') ? 'Sign-in window was closed.' : msg);
    }
  };

  const logout = async () => {
    setPreviewScope(null);
    await signOut(auth);
  };

  const refreshProfile = async () => {
    if (!firebaseUser) return;
    const p = await ensureUserProfile(firebaseUser);
    setProfile(p);
  };

  const isSuperAdmin = profile?.role === 'super_admin';
  const effectiveRole: UserRole =
    isSuperAdmin && previewScope ? previewScope.role : profile?.role || 'pending_user';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        effectiveRole,
        previewScope,
        isSuperAdmin,
        authError,
        loginWithGoogle,
        logout,
        refreshProfile,
        setPreviewScope,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
