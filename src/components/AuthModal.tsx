import React, { useEffect, useState } from 'react';
import { CheckCircle2, CloudUpload, Loader2, Phone, ShieldCheck, X } from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import { calculateAgeYears, useAuth } from '../context/AuthContext';
import { getT } from '../data/translations';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  titleOverride?: string;
}

function formatFriendlyAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('auth/operation-not-allowed')) {
    return 'This sign-in method is not enabled yet in Firebase Console Authentication settings.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before finishing.';
  }
  if (raw.includes('auth/invalid-verification-code')) {
    return 'Invalid OTP code. Please check and try again.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a bit before trying again.';
  }
  if (raw.includes('auth/invalid-phone-number')) {
    return 'Enter a valid mobile number with country code (e.g. +919876543210).';
  }
  return raw || 'Sign-in failed. Please try again.';
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, titleOverride }) => {
  const t = getT('en');
  const {
    user,
    account,
    needsOnboarding,
    signInWithGoogle,
    sendPhoneOtp,
    verifyPhoneOtp,
    completeOnboarding,
    syncLearningToCloud,
    pullLearningFromCloud,
  } = useAuth();

  const [phoneInput, setPhoneInput] = useState('+91');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [busy, setBusy] = useState<'google' | 'otp-send' | 'otp-verify' | 'onboarding' | 'sync' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Onboarding state
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [termsAgree, setTermsAgree] = useState(false);
  const [syncOffered, setSyncOffered] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const id = setInterval(() => setResendSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [resendSeconds]);

  useEffect(() => {
    if (user?.displayName && !fullName) {
      setFullName(user.displayName);
    }
  }, [user]);

  if (!open) return null;

  const normalizePhone = (raw: string) => {
    const cleaned = raw.replace(/[\s()-]/g, '');
    if (cleaned.startsWith('+')) return cleaned;
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    return `+${cleaned}`;
  };

  const handleGoogle = async () => {
    setBusy('google');
    setError(null);
    try {
      await signInWithGoogle();
      setSyncOffered(true);
    } catch (err) {
      setError(formatFriendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('otp-send');
    setError(null);
    try {
      const normalized = normalizePhone(phoneInput);
      const res = await sendPhoneOtp(normalized, 'dlh-recaptcha-container');
      setConfirmation(res);
      setResendSeconds(45);
    } catch (err) {
      setError(formatFriendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation || !otpCode.trim()) return;
    setBusy('otp-verify');
    setError(null);
    try {
      await verifyPhoneOtp(confirmation, otpCode.trim());
      setSyncOffered(true);
    } catch (err) {
      setError(formatFriendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !dob || !termsAgree) return;
    setBusy('onboarding');
    setError(null);
    try {
      await completeOnboarding(fullName.trim(), dob);
      setSyncOffered(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save basic details.');
    } finally {
      setBusy(null);
    }
  };

  const handleSyncCloud = async (mode: 'push' | 'pull') => {
    setBusy('sync');
    setSyncStatus(null);
    try {
      if (mode === 'push') {
        await syncLearningToCloud();
        setSyncStatus('Device progress synced to cloud!');
      } else {
        const res = await pullLearningFromCloud();
        setSyncStatus(
          res.restored
            ? 'Cloud progress merged onto this device!'
            : 'No previous cloud learning backup found.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusy(null);
    }
  };

  const agePreview = dob ? calculateAgeYears(dob) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5 my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {needsOnboarding
                ? t.auth.onboardingTitle
                : titleOverride || t.auth.signInTitle}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {needsOnboarding ? t.auth.onboardingDesc : t.auth.signInSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.footer.close}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="dlh-recaptcha-container" />

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Case 1: Not signed in */}
        {!user && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleGoogle()}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              {busy === 'google' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span className="w-5 h-5 rounded-full bg-blue-900 text-white text-xs font-bold flex items-center justify-center">
                  G
                </span>
              )}
              {t.auth.googleBtn}
            </button>

            <div className="flex items-center gap-3 text-xs text-slate-400">
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              <span>OR</span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            </div>

            {!confirmation ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.auth.phoneLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+919876543210"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null || phoneInput.trim().length < 10}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'otp-send' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Phone className="w-3.5 h-3.5" />
                    )}
                    {t.auth.sendOtp}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.auth.otpPlaceholder}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tracking-widest"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={resendSeconds > 0 || busy !== null}
                    onClick={() => void handleSendOtp({ preventDefault: () => {} } as React.FormEvent)}
                    className="text-xs font-semibold text-blue-900 dark:text-teal-300 disabled:text-slate-400 cursor-pointer"
                  >
                    {resendSeconds > 0
                      ? `${t.auth.resendIn} ${resendSeconds}s`
                      : t.auth.sendOtp}
                  </button>
                  <button
                    type="submit"
                    disabled={busy !== null || otpCode.length < 6}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'otp-verify' && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t.auth.verifyOtp}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Case 2: Signed in, needs basic onboarding */}
        {user && needsOnboarding && (
          <form onSubmit={handleSaveOnboarding} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.auth.fullName}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.auth.dob}
              </label>
              <input
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              {agePreview !== null && agePreview < 18 && (
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                  {t.auth.under18Notice}
                </p>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAgree}
                onChange={(e) => setTermsAgree(e.target.checked)}
                className="mt-0.5 rounded"
              />
              <span>{t.auth.termsAgree}</span>
            </label>

            <button
              type="submit"
              disabled={busy !== null || !fullName.trim() || !dob || !termsAgree}
              className="w-full min-h-[44px] rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {busy === 'onboarding' && <Loader2 className="w-4 h-4 animate-spin" />}
              {t.auth.saveOnboarding}
            </button>
          </form>
        )}

        {/* Case 3: Signed in & onboarded — Offer optional 1-tap cloud sync */}
        {user && account && (
          <div className="space-y-4">
            <div className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/70 dark:bg-teal-950/30 p-3.5 flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-300 shrink-0" />
              <div className="text-xs">
                <div className="font-bold text-slate-900 dark:text-white">{account.fullName}</div>
                <div className="text-slate-600 dark:text-slate-300">
                  {account.is18Plus ? '18+ Verified Account' : t.auth.under18Notice}
                </div>
              </div>
            </div>

            {syncOffered && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleSyncCloud('push')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <CloudUpload className="w-4 h-4" />
                    {t.auth.syncToCloud}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleSyncCloud('pull')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {t.auth.pullFromCloud}
                  </button>
                </div>
                {syncStatus && (
                  <p className="text-xs text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {syncStatus}
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              {t.firstVisit.continue}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
