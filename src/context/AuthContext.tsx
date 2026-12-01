import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  ConfirmationResult,
  User,
  auth,
  db,
  deleteUser,
  googleProvider,
  linkWithPhoneNumber,
  linkWithPopup,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import {
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { CertificateRecord, SuspendedUserDoc, UserAccountDoc, UserLocalState } from '../types/hub';
import { useHub } from './HubContext';

export const OWNER_ADMIN_EMAIL = 'zakariyamuhammed654@gmail.com';

export function calculateAgeYears(dobIso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobIso);
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  return age;
}

interface AuthContextValue {
  user: User | null;
  account: UserAccountDoc | null;
  loading: boolean;
  isOwnerAdmin: boolean;
  needsOnboarding: boolean;
  isSuspended: boolean;
  suspensionReason: string;
  getIdToken: () => Promise<string | null>;
  signInWithGoogle: () => Promise<User>;
  sendPhoneOtp: (phoneE164: string, recaptchaContainerId: string) => Promise<ConfirmationResult>;
  verifyPhoneOtp: (confirmation: ConfirmationResult, code: string) => Promise<User>;
  linkGoogleAccount: () => Promise<void>;
  sendLinkPhoneOtp: (phoneE164: string, recaptchaContainerId: string) => Promise<ConfirmationResult>;
  completeLinkPhoneOtp: (confirmation: ConfirmationResult, code: string) => Promise<void>;
  completeOnboarding: (fullName: string, dob: string) => Promise<void>;
  syncLearningToCloud: () => Promise<{ synced: boolean }>;
  pullLearningFromCloud: () => Promise<{ restored: boolean }>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, restoreFromBackupPayload } = useHub();
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccountDoc | null>(null);
  const [suspended, setSuspended] = useState<SuspendedUserDoc | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAccount = async (u: User | null) => {
    if (!u) {
      setAccount(null);
      setSuspended(null);
      return;
    }
    const path = `userAccounts/${u.uid}`;
    try {
      const [snap, suspSnap] = await Promise.all([
        getDoc(doc(db, 'userAccounts', u.uid)),
        getDoc(doc(db, 'suspendedUsers', u.uid)).catch(() => null),
      ]);
      if (snap.exists()) {
        setAccount(snap.data() as UserAccountDoc);
      } else {
        setAccount(null);
      }
      if (suspSnap && suspSnap.exists()) {
        setSuspended(suspSnap.data() as SuspendedUserDoc);
      } else {
        setSuspended(null);
      }
    } catch (err) {
      // Do not crash learning UI if Firestore is temporarily unreachable
      console.warn(`Could not read ${path}:`, err);
      setAccount(null);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      await fetchAccount(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const isOwnerAdmin = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase()
  );

  const needsOnboarding = Boolean(user && !loading && !account);

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await fetchAccount(cred.user);
    return cred.user;
  };

  const createRecaptcha = (containerId: string) => {
    const el = document.getElementById(containerId);
    if (!el) throw new Error('Verification widget unavailable.');
    el.innerHTML = '';
    return new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  };

  const sendPhoneOtp = async (phoneE164: string, recaptchaContainerId: string) => {
    const verifier = createRecaptcha(recaptchaContainerId);
    return signInWithPhoneNumber(auth, phoneE164, verifier);
  };

  const verifyPhoneOtp = async (confirmation: ConfirmationResult, code: string) => {
    const cred = await confirmation.confirm(code);
    await fetchAccount(cred.user);
    return cred.user;
  };

  const linkGoogleAccount = async () => {
    if (!auth.currentUser) throw new Error('Sign in first.');
    await linkWithPopup(auth.currentUser, googleProvider);
    if (account && auth.currentUser.email) {
      await updateDoc(doc(db, 'userAccounts', auth.currentUser.uid), {
        email: auth.currentUser.email,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    await fetchAccount(auth.currentUser);
  };

  const sendLinkPhoneOtp = async (phoneE164: string, recaptchaContainerId: string) => {
    if (!auth.currentUser) throw new Error('Sign in first.');
    const verifier = createRecaptcha(recaptchaContainerId);
    return linkWithPhoneNumber(auth.currentUser, phoneE164, verifier);
  };

  const completeLinkPhoneOtp = async (confirmation: ConfirmationResult, code: string) => {
    if (!auth.currentUser) throw new Error('Sign in first.');
    await confirmation.confirm(code);
    if (account && auth.currentUser.phoneNumber) {
      await updateDoc(doc(db, 'userAccounts', auth.currentUser.uid), {
        phone: auth.currentUser.phoneNumber,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    await fetchAccount(auth.currentUser);
  };

  const completeOnboarding = async (fullName: string, dob: string) => {
    if (!auth.currentUser) throw new Error('Sign in required.');
    const age = calculateAgeYears(dob);
    const now = new Date().toISOString();
    const docData: UserAccountDoc = {
      uid: auth.currentUser.uid,
      fullName: fullName.trim().slice(0, 80),
      dob,
      is18Plus: age >= 18,
      termsAcceptedAt: now,
      ...(auth.currentUser.email ? { email: auth.currentUser.email } : {}),
      ...(auth.currentUser.phoneNumber ? { phone: auth.currentUser.phoneNumber } : {}),
      createdAt: account?.createdAt || now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'userAccounts', auth.currentUser.uid), docData);
      setAccount(docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `userAccounts/${auth.currentUser.uid}`);
    }
  };

  const syncLearningToCloud = async () => {
    if (!auth.currentUser) throw new Error('Sign in first.');
    const uid = auth.currentUser.uid;
    const now = new Date().toISOString();
    const snapshot = {
      enrolledCourses: state.enrolledCourses,
      completedLessons: state.completedLessons,
      bookmarks: state.bookmarks,
      quizScores: state.quizScores,
      certificates: state.certificates,
      streakDays: state.streakDays || 0,
      lastStudyDate: state.lastStudyDate,
      earnedBadges: state.earnedBadges || [],
    };
    try {
      await setDoc(doc(db, 'userLearningSync', uid), {
        uid,
        enrolledCount: state.enrolledCourses.length,
        completedCount: state.completedLessons.length,
        streakDays: state.streakDays || 0,
        badges: (state.earnedBadges || []).slice(0, 40),
        certificateIds: state.certificates.map((c) => c.certId).slice(0, 200),
        snapshotJson: JSON.stringify(snapshot).slice(0, 118000),
        updatedAt: now,
      });
      return { synced: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `userLearningSync/${uid}`);
    }
  };

  const pullLearningFromCloud = async () => {
    if (!auth.currentUser) throw new Error('Sign in first.');
    const uid = auth.currentUser.uid;
    try {
      const snap = await getDoc(doc(db, 'userLearningSync', uid));
      if (!snap.exists()) return { restored: false };
      const data = snap.data() as { snapshotJson?: string };
      if (!data.snapshotJson) return { restored: false };
      const parsed = JSON.parse(data.snapshotJson) as {
        enrolledCourses?: UserLocalState['enrolledCourses'];
        completedLessons?: string[];
        bookmarks?: UserLocalState['bookmarks'];
        quizScores?: UserLocalState['quizScores'];
        certificates?: CertificateRecord[];
        streakDays?: number;
        lastStudyDate?: string;
        earnedBadges?: string[];
      };
      restoreFromBackupPayload({
        enrolledCourses: parsed.enrolledCourses || [],
        completedLessons: parsed.completedLessons || [],
        bookmarks: parsed.bookmarks || [],
        quizScores: parsed.quizScores || {},
        certificates: parsed.certificates || [],
        streakDays: parsed.streakDays || 0,
        lastStudyDate: parsed.lastStudyDate,
        earnedBadges: parsed.earnedBadges || [],
      });
      return { restored: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `userLearningSync/${uid}`);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setAccount(null);
  };

  const deleteAccount = async () => {
    const current = auth.currentUser;
    if (!current) return;
    const uid = current.uid;
    // Remove owner-scoped Firestore documents first while auth token is active
    await Promise.allSettled([
      deleteDoc(doc(db, 'userLearningSync', uid)),
      deleteDoc(doc(db, 'profileResumes', uid)),
      deleteDoc(doc(db, 'profiles', uid)),
      deleteDoc(doc(db, 'employers', uid)),
      deleteDoc(doc(db, 'userAccounts', uid)),
    ]);
    await deleteUser(current);
    setAccount(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        account,
        loading,
        isOwnerAdmin,
        needsOnboarding,
        isSuspended: Boolean(suspended),
        suspensionReason: suspended?.reason || '',
        getIdToken,
        signInWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        linkGoogleAccount,
        sendLinkPhoneOtp,
        completeLinkPhoneOtp,
        completeOnboarding,
        syncLearningToCloud,
        pullLearningFromCloud,
        logout,
        deleteAccount,
        refreshAccount: () => fetchAccount(auth.currentUser),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
