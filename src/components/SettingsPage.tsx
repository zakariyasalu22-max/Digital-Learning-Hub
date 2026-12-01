import React, { useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Check,
  CloudDownload,
  CloudUpload,
  Copy,
  Globe2,
  KeyRound,
  LogOut,
  Moon,
  Phone,
  Shield,
  Sun,
  Trash2,
  Type as TypeIcon,
  UserCheck,
} from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import { useAuth } from '../context/AuthContext';
import { useHub } from '../context/HubContext';
import { getT } from '../data/translations';
import { api } from '../services/api';
import { TextSize } from '../types/hub';
import {
  downloadStudyReminderIcs,
  requestStudyNotificationPermission,
  showStudyNotification,
} from '../utils/calendarReminder';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsPageProps {
  onOpenAuthModal: () => void;
  onOpenAdmin?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  onOpenAuthModal,
  onOpenAdmin,
}) => {
  const {
    lessonLang,
    setLessonLang,
    state,
    setTheme,
    setTextSize,
    setReminderTime,
    setLastBackupCode,
    restoreFromBackupPayload,
    resetAllData,
  } = useHub();
  const {
    user,
    account,
    isOwnerAdmin,
    linkGoogleAccount,
    sendLinkPhoneOtp,
    completeLinkPhoneOtp,
    syncLearningToCloud,
    pullLearningFromCloud,
    logout,
    deleteAccount,
  } = useAuth();
  const t = getT('en');

  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  // Reminder state
  const [notifStatus, setNotifStatus] = useState<string | null>(null);

  // Backup state
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [restoreInput, setRestoreInput] = useState('');
  const [copiedBackup, setCopiedBackup] = useState(false);

  // Cloud / Linking state
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);
  const [linkPhoneOpen, setLinkPhoneOpen] = useState(false);
  const [linkPhoneInput, setLinkPhoneInput] = useState('+91');
  const [linkOtpInput, setLinkOtpInput] = useState('');
  const [linkConfirm, setLinkConfirm] = useState<ConfirmationResult | null>(null);

  const textSizes: TextSize[] = ['small', 'medium', 'large'];

  const handleEnableNotif = async () => {
    const perm = await requestStudyNotificationPermission();
    if (perm === 'granted') {
      setNotifStatus(t.reminders.statusEnabled);
      showStudyNotification(t.appName, t.reminders.desc);
    } else {
      setNotifStatus(t.reminders.statusFallback);
    }
  };

  const handleCreateBackup = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const res = await api.createBackup({
        enrolledCourses: state.enrolledCourses,
        completedLessons: state.completedLessons,
        bookmarks: state.bookmarks,
        quizScores: state.quizScores,
        certificateIds: state.certificates.map((c) => c.certId),
        streakDays: state.streakDays || 0,
        lastStudyDate: state.lastStudyDate,
        earnedBadges: state.earnedBadges || [],
      });
      setLastBackupCode(res.code);
      setBackupMsg(`${t.backup.yourCode}: ${res.code}`);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreInput.trim()) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const res = await api.restoreBackup(restoreInput.trim());
      restoreFromBackupPayload({
        enrolledCourses: res.backup.enrolledCourses,
        completedLessons: res.backup.completedLessons,
        bookmarks: res.backup.bookmarks,
        quizScores: res.backup.quizScores,
        certificates: res.certificates,
        streakDays: res.backup.streakDays,
        lastStudyDate: res.backup.lastStudyDate,
        earnedBadges: res.backup.earnedBadges,
      });
      setBackupMsg(t.backup.restoredOk);
      setRestoreInput('');
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Could not restore code.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDeleteBackup = async () => {
    if (!state.lastBackupCode) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      await api.deleteBackup(state.lastBackupCode);
      setLastBackupCode(undefined);
      setBackupMsg(t.backup.deletedOk);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Could not delete backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const hasGoogle = user?.providerData.some((p) => p.providerId === 'google.com');
  const hasPhone = user?.providerData.some((p) => p.providerId === 'phone');

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          {t.settings.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
          {t.settings.subtitle}
        </p>
      </div>

      {/* Language & Appearance */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {/* Default Lesson Language */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Globe2 className="w-5 h-5 text-blue-900 dark:text-teal-300" />
            <div>
              <span className="font-semibold text-slate-900 dark:text-white block">
                {t.settings.languageLabel}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                App menus stay in English; lessons, slides, audio, quizzes, and tutor use this choice.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setLessonLang('en')}
              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
                lessonLang === 'en'
                  ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLessonLang('ml')}
              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
                lessonLang === 'ml'
                  ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Malayalam
            </button>
          </div>
        </div>

        {/* Theme */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {state.theme === 'dark' ? (
              <Moon className="w-5 h-5 text-teal-300" />
            ) : (
              <Sun className="w-5 h-5 text-orange-600" />
            )}
            <span className="font-semibold text-slate-900 dark:text-white">
              {t.settings.themeLabel}
            </span>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
                state.theme === 'light'
                  ? 'bg-white dark:bg-slate-900 text-blue-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.settings.light}
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
                state.theme === 'dark'
                  ? 'bg-white dark:bg-slate-900 text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.settings.dark}
            </button>
          </div>
        </div>

        {/* Text Size */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <TypeIcon className="w-5 h-5 text-blue-900 dark:text-teal-300" />
            <span className="font-semibold text-slate-900 dark:text-white">
              {t.settings.textSizeLabel}
            </span>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
            {textSizes.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setTextSize(sz)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
                  state.textSize === sz
                    ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.settings.textSizes[sz]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Step 6: Daily Study Reminders */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-orange-600" />
            {t.reminders.title}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{t.reminders.desc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.reminders.timeLabel}
            <input
              type="time"
              value={state.reminderTime || '19:00'}
              onChange={(e) => setReminderTime(e.target.value)}
              className="ml-2 min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </label>

          <button
            type="button"
            onClick={() => void handleEnableNotif()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            {t.reminders.enableBrowser}
          </button>

          <button
            type="button"
            onClick={() =>
              downloadStudyReminderIcs(
                state.reminderTime || '19:00',
                `${t.appName}: 10-Min Study`,
                t.reminders.desc
              )
            }
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            {t.reminders.downloadIcs}
          </button>
        </div>

        {notifStatus && <p className="text-xs text-teal-700 dark:text-teal-300">{notifStatus}</p>}
      </div>

      {/* Step 6: Backup & Restore Without Login */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-teal-600" />
            {t.backup.title}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{t.backup.desc}</p>
          <p className="text-xs text-amber-700 dark:text-amber-300 mt-1 font-medium">
            {t.backup.privacyWarning}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => void handleCreateBackup()}
            className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {t.backup.createBtn}
          </button>

          {state.lastBackupCode && (
            <>
              <span className="font-mono text-xs px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 select-all">
                {state.lastBackupCode}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(state.lastBackupCode || '').catch(() => {});
                  setCopiedBackup(true);
                  setTimeout(() => setCopiedBackup(false), 1800);
                }}
                className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {copiedBackup ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                {t.backup.copyCode}
              </button>
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleDeleteBackup()}
                className="min-h-[38px] px-3 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
              >
                {t.backup.deleteCode}
              </button>
            </>
          )}
        </div>

        <form onSubmit={handleRestoreBackup} className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={restoreInput}
            onChange={(e) => setRestoreInput(e.target.value)}
            placeholder={t.backup.restorePlaceholder}
            className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={backupBusy || !restoreInput.trim()}
            className="min-h-[42px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {t.backup.restoreBtn}
          </button>
        </form>

        {backupMsg && <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">{backupMsg}</p>}
      </div>

      {/* Step 8: Optional Account & Cloud Sync */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-900 dark:text-teal-300" />
              {t.auth.accountSectionTitle}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{t.auth.signInSubtitle}</p>
          </div>
          {isOwnerAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-blue-300 dark:border-teal-700 text-xs font-semibold text-blue-900 dark:text-teal-300 cursor-pointer shrink-0"
            >
              <Shield className="w-3.5 h-3.5" />
              Admin
            </button>
          )}
        </div>

        <div id="dlh-settings-recaptcha" />

        {!user ? (
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {t.jobsNetwork.signInBtn}
          </button>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5 text-xs space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">
                {account?.fullName || user.displayName || 'Signed In User'}
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                {user.email || user.phoneNumber}
                {account ? (account.is18Plus ? ' · 18+' : ' · Under 18') : ''}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {!hasGoogle && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await linkGoogleAccount();
                      setCloudMsg('Google account linked.');
                    } catch (err) {
                      setCloudMsg(err instanceof Error ? err.message : 'Linking failed.');
                    }
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {t.auth.linkGoogle}
                </button>
              )}

              {!hasPhone && (
                <button
                  type="button"
                  onClick={() => setLinkPhoneOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {t.auth.linkPhone}
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  try {
                    await syncLearningToCloud();
                    setCloudMsg('Synced learning progress to cloud.');
                  } catch (err) {
                    setCloudMsg(err instanceof Error ? err.message : 'Cloud sync failed. Please try again.');
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {t.auth.syncToCloud}
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await pullLearningFromCloud();
                    setCloudMsg(res.restored ? 'Restored progress from cloud.' : 'No cloud backup found.');
                  } catch (err) {
                    setCloudMsg(err instanceof Error ? err.message : 'Could not restore from cloud.');
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                {t.auth.pullFromCloud}
              </button>

              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t.auth.logout}
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.auth.deleteAccount}
              </button>
            </div>

            {linkPhoneOpen && !hasPhone && (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                {!linkConfirm ? (
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={linkPhoneInput}
                      onChange={(e) => setLinkPhoneInput(e.target.value)}
                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const conf = await sendLinkPhoneOtp(linkPhoneInput.trim(), 'dlh-settings-recaptcha');
                          setLinkConfirm(conf);
                        } catch (err) {
                          setCloudMsg(err instanceof Error ? err.message : 'OTP failed.');
                        }
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.auth.sendOtp}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={linkOtpInput}
                      onChange={(e) => setLinkOtpInput(e.target.value)}
                      placeholder={t.auth.otpPlaceholder}
                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await completeLinkPhoneOtp(linkConfirm, linkOtpInput.trim());
                          setLinkPhoneOpen(false);
                          setCloudMsg('Phone linked.');
                        } catch (err) {
                          setCloudMsg(err instanceof Error ? err.message : 'Verify failed.');
                        }
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.auth.verifyOtp}
                    </button>
                  </div>
                )}
              </div>
            )}

            {cloudMsg && <p className="text-xs text-teal-700 dark:text-teal-300">{cloudMsg}</p>}
          </div>
        )}
      </div>

      {/* PWA Install */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
          {t.settings.installTitle}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t.settings.installDesc}</p>
        <PWAInstallButton />
      </div>

      {/* Reset Local Data */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
          {t.settings.resetTitle}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t.settings.resetDesc}</p>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-sm font-semibold cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          {t.settings.resetBtn}
        </button>
      </div>

      {/* About & Founder */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
        <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
          {t.settings.aboutTitle}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.settings.aboutDesc}
        </p>
        <p className="text-sm font-semibold text-blue-900 dark:text-teal-300 pt-1">
          {t.founderCredit}
        </p>
      </div>

      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {t.settings.resetConfirmTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t.settings.resetConfirmDesc}
            </p>
            <div className="flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetAllData();
                  setConfirmReset(false);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.settings.confirmReset}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {t.auth.deleteAccount}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.auth.deleteConfirm}</p>
            <div className="flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteAccount().catch(() => {});
                  setConfirmDeleteAccount(false);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.auth.deleteAccount}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
