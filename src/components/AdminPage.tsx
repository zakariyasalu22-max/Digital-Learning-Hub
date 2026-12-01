import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Building2,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FileCheck,
  FileText,
  Gauge,
  GraduationCap,
  Loader2,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, orderBy, query, setDoc, updateDoc } from 'firebase/firestore';
import { OWNER_ADMIN_EMAIL, useAuth } from '../context/AuthContext';
import { getCourseById } from '../data/courses';
import { EXAMS_CATALOG } from '../data/exams';
import { db } from '../firebase';
import { api } from '../services/api';
import {
  AdminOverviewData,
  EmployerDoc,
  ExamDefinition,
  NotificationDoc,
  PregenStatusData,
  SafetyReportDoc,
  SuspendedUserDoc,
  TeacherProfileDoc,
  TeacherVerificationDoc,
} from '../types/hub';

interface AdminPageProps {
  onBackHome: () => void;
  onAnnouncementChanged?: () => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  onBackHome,
  onAnnouncementChanged,
}) => {
  const { user, isOwnerAdmin, signInWithGoogle, getIdToken, loading: authLoading } = useAuth();

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [pregen, setPregen] = useState<PregenStatusData | null>(null);
  const [costLimitInput, setCostLimitInput] = useState('5');
  const [ttsLimitInput, setTtsLimitInput] = useState('400');
  const [ttsLimitMsg, setTtsLimitMsg] = useState<string | null>(null);
  const [adminExams, setAdminExams] = useState<ExamDefinition[]>(EXAMS_CATALOG);
  const [pdfExamId, setPdfExamId] = useState(EXAMS_CATALOG[0]?.id || 'kpsc-ldc');
  const [examAdminStatus, setExamAdminStatus] = useState<string | null>(null);
  const [newExamName, setNewExamName] = useState('');
  const [newExamShort, setNewExamShort] = useState('');
  const [newExamKind, setNewExamKind] = useState<'government' | 'entrance'>('government');
  const [newExamBody, setNewExamBody] = useState('');
  const [newExamUrl, setNewExamUrl] = useState('');
  const [employers, setEmployers] = useState<EmployerDoc[]>([]);
  const [teachers, setTeachers] = useState<TeacherProfileDoc[]>([]);
  const [verDocsByUid, setVerDocsByUid] = useState<Record<string, TeacherVerificationDoc>>({});
  const [previewDoc, setPreviewDoc] = useState<TeacherVerificationDoc | null>(null);
  const [suspendedUsers, setSuspendedUsers] = useState<SuspendedUserDoc[]>([]);
  const [suspendUidInput, setSuspendUidInput] = useState('');
  const [suspendReasonInput, setSuspendReasonInput] = useState('');
  const [reports, setReports] = useState<SafetyReportDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [annActive, setAnnActive] = useState(false);
  const [annEn, setAnnEn] = useState('');
  const [annMl, setAnnMl] = useState('');
  const [annSaved, setAnnSaved] = useState(false);

  const loadAll = async () => {
    if (!isOwnerAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Missing ID token.');
      const [data, pregenRes, examsRes] = await Promise.all([
        api.getAdminOverview(token),
        api.getAdminPregenStatus(token).catch(() => null),
        api.getExamsCatalog().catch(() => null),
      ]);
      setOverview(data);
      setTtsLimitInput(String(data.limits.ttsCalls));
      if (pregenRes) {
        setPregen(pregenRes);
        setCostLimitInput(String(pregenRes.dailyCostLimitUsd));
      }
      if (examsRes?.exams?.length) {
        setAdminExams(examsRes.exams);
      }
      setAnnActive(data.announcement.active);
      setAnnEn(data.announcement.en);
      setAnnMl(data.announcement.ml);

      const [empSnap, repSnap, tcSnap, verSnap, suspSnap] = await Promise.allSettled([
        getDocs(query(collection(db, 'employers'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(db, 'safetyReports'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(db, 'teacherProfiles'), orderBy('createdAt', 'desc'))),
        getDocs(collection(db, 'teacherVerifications')),
        getDocs(collection(db, 'suspendedUsers')),
      ]);
      if (empSnap.status === 'fulfilled') {
        setEmployers(empSnap.value.docs.map((d) => d.data() as EmployerDoc));
      }
      if (repSnap.status === 'fulfilled') {
        setReports(repSnap.value.docs.map((d) => d.data() as SafetyReportDoc));
      }
      if (tcSnap.status === 'fulfilled') {
        setTeachers(tcSnap.value.docs.map((d) => d.data() as TeacherProfileDoc));
      }
      if (verSnap.status === 'fulfilled') {
        const map: Record<string, TeacherVerificationDoc> = {};
        verSnap.value.docs.forEach((d) => {
          const v = d.data() as TeacherVerificationDoc;
          map[v.uid] = v;
        });
        setVerDocsByUid(map);
      }
      if (suspSnap.status === 'fulfilled') {
        setSuspendedUsers(suspSnap.value.docs.map((d) => d.data() as SuspendedUserDoc));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOwnerAdmin) {
      void loadAll();
    }
  }, [isOwnerAdmin]);

  if (authLoading) {
    return (
      <div className="py-16 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-900 dark:text-teal-300 mx-auto" />
      </div>
    );
  }

  if (!user || !isOwnerAdmin) {
    return (
      <div className="max-w-md mx-auto my-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-teal-300 flex items-center justify-center mx-auto">
          <Shield className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Owner Dashboard
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          Private administration area reserved strictly for the verified owner account ({OWNER_ADMIN_EMAIL}).
        </p>
        {user && !isOwnerAdmin && (
          <p className="text-xs text-red-600 font-semibold">
            Signed in as {user.email || user.phoneNumber}, which does not match owner access.
          </p>
        )}
        <div className="flex flex-col gap-2 pt-2">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
          >
            Sign in with Owner Google Account
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const handleToggleAi = async () => {
    if (!overview) return;
    setBusyAction('toggle-ai');
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await api.adminToggleAi(token, !overview.aiPaused);
      setOverview({ ...overview, aiPaused: res.aiPaused });
      onAnnouncementChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not toggle AI state.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('ann');
    setAnnSaved(false);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      await api.adminSetAnnouncement(token, { active: annActive, en: annEn, ml: annMl });
      setAnnSaved(true);
      onAnnouncementChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save announcement.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleHideToggle = async (key: string, hide: boolean) => {
    if (!overview) return;
    setBusyAction(`hide:${key}`);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await api.adminHideLesson(token, key, hide);
      setOverview({ ...overview, hiddenLessons: res.hiddenLessons });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update lesson visibility.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateLesson = async (rep: AdminOverviewData['mistakeReports'][number]) => {
    setBusyAction(`regen:${rep.id}`);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      await api.adminRegenerateLesson(token, {
        courseId: rep.courseId,
        level: rep.level,
        moduleIndex: rep.moduleIndex,
        lessonIndex: rep.lessonIndex,
        uiLang: rep.uiLang,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not regenerate lesson.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmployerDecision = async (emp: EmployerDoc, status: 'approved' | 'rejected') => {
    setBusyAction(`emp:${emp.uid}`);
    setError(null);
    try {
      await updateDoc(doc(db, 'employers', emp.uid), {
        verificationStatus: status,
        updatedAt: new Date().toISOString(),
      });
      setEmployers((prev) =>
        prev.map((x) => (x.uid === emp.uid ? { ...x, verificationStatus: status } : x))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update employer verification.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReportDecision = async (rep: SafetyReportDoc, status: 'resolved' | 'dismissed', removeTarget?: boolean) => {
    setBusyAction(`rep:${rep.reportId}`);
    try {
      const now = new Date().toISOString();
      if (removeTarget) {
        if (rep.targetType === 'job') {
          await updateDoc(doc(db, 'jobs', rep.targetId), { status: 'removed', updatedAt: now }).catch(() => {});
        } else if (rep.targetType === 'post') {
          await deleteDoc(doc(db, 'posts', rep.targetId)).catch(() => {});
        } else if (rep.targetType === 'teacher') {
          await updateDoc(doc(db, 'teacherProfiles', rep.targetId), {
            approvalStatus: 'suspended',
            updatedAt: now,
          }).catch(() => {});
        } else if (rep.targetType === 'teacher_review') {
          await deleteDoc(doc(db, 'teacherReviews', rep.targetId)).catch(() => {});
        } else if (rep.targetType === 'class_note' && rep.targetId.includes('/')) {
          const [clsId, noteId] = rep.targetId.split('/');
          if (clsId && noteId) {
            await deleteDoc(doc(db, 'onlineClasses', clsId, 'notes', noteId)).catch(() => {});
          }
        }
      }
      await updateDoc(doc(db, 'safetyReports', rep.reportId), { status });
      setReports((prev) =>
        prev.map((x) => (x.reportId === rep.reportId ? { ...x, status } : x))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update report status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePregenAction = async (
    action: 'start' | 'pause' | 'resume' | 'retry_failed' | 'set_cost_limit'
  ) => {
    setBusyAction(`pregen:${action}`);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const limitNum = Number(costLimitInput);
      const updated = await api.controlAdminPregen(
        token,
        action,
        action === 'set_cost_limit' && Number.isFinite(limitNum) ? limitNum : undefined
      );
      setPregen(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not control background generator.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTeacherDecision = async (
    tc: TeacherProfileDoc,
    decision: 'approved_verified' | 'approved_unverified' | 'rejected' | 'suspended'
  ) => {
    setBusyAction(`tc:${tc.uid}`);
    try {
      const now = new Date().toISOString();
      const approvalStatus: TeacherProfileDoc['approvalStatus'] =
        decision === 'approved_verified' || decision === 'approved_unverified'
          ? 'approved'
          : decision === 'suspended'
          ? 'suspended'
          : 'rejected';
      const verifiedBadge = decision === 'approved_verified';
      const qualificationsVerificationStatus: TeacherProfileDoc['qualificationsVerificationStatus'] =
        verifiedBadge ? 'verified' : 'self_declared';

      await updateDoc(doc(db, 'teacherProfiles', tc.uid), {
        approvalStatus,
        verifiedBadge,
        qualificationsVerificationStatus,
        updatedAt: now,
      });

      // Immediately delete private verification doc after review
      if (verDocsByUid[tc.uid]) {
        await deleteDoc(doc(db, 'teacherVerifications', tc.uid)).catch(() => {});
        setVerDocsByUid((prev) => {
          const next = { ...prev };
          delete next[tc.uid];
          return next;
        });
      }

      if (decision === 'suspended' && user) {
        const susp: SuspendedUserDoc = {
          uid: tc.uid,
          reason: 'Suspended by administrator during teacher moderation.',
          suspendedBy: user.uid,
          createdAt: now,
        };
        await setDoc(doc(db, 'suspendedUsers', tc.uid), susp).catch(() => {});
        setSuspendedUsers((prev) => [susp, ...prev.filter((x) => x.uid !== tc.uid)]);
      }

      if (user) {
        const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await setDoc(doc(db, 'notifications', notifId), {
          notifId,
          recipientUid: tc.uid,
          actorUid: user.uid,
          type: 'teacher_status',
          title: `Teacher profile status: ${approvalStatus}`,
          body: verifiedBadge
            ? 'Your teacher profile is approved and marked Verified. Your verification document was removed after review.'
            : `Your teacher profile status was updated to ${approvalStatus}.`,
          read: false,
          createdAt: now,
        } satisfies NotificationDoc).catch(() => {});
      }

      setTeachers((prev) =>
        prev.map((x) =>
          x.uid === tc.uid
            ? {
                ...x,
                approvalStatus,
                verifiedBadge,
                qualificationsVerificationStatus,
                updatedAt: now,
              }
            : x
        )
      );
      if (previewDoc?.uid === tc.uid) setPreviewDoc(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update teacher application.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSuspendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !suspendUidInput.trim() || suspendReasonInput.trim().length < 3) return;
    setBusyAction('suspend-user');
    setError(null);
    try {
      const uid = suspendUidInput.trim();
      const docData: SuspendedUserDoc = {
        uid,
        reason: suspendReasonInput.trim().slice(0, 300),
        suspendedBy: user.uid,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'suspendedUsers', uid), docData);
      setSuspendedUsers((prev) => [docData, ...prev.filter((x) => x.uid !== uid)]);
      setSuspendUidInput('');
      setSuspendReasonInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not suspend user.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnsuspend = async (uid: string) => {
    setBusyAction(`unsusp:${uid}`);
    setError(null);
    try {
      await deleteDoc(doc(db, 'suspendedUsers', uid));
      setSuspendedUsers((prev) => prev.filter((x) => x.uid !== uid));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unsuspend user.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTtsLimit = async () => {
    const val = Math.max(10, Math.round(Number(ttsLimitInput) || 0));
    setBusyAction('tts-limit');
    setTtsLimitMsg(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await api.adminSetTtsLimit(token, val);
      setOverview((prev) =>
        prev ? { ...prev, limits: { ...prev.limits, ttsCalls: res.ttsDailyLimit } } : prev
      );
      setTtsLimitMsg(`Daily TTS limit updated to ${res.ttsDailyLimit} calls.`);
    } catch (err) {
      setTtsLimitMsg(err instanceof Error ? err.message : 'Failed to save TTS limit.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyllabusPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setExamAdminStatus('Please choose a valid PDF file.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setExamAdminStatus('Syllabus PDF must be under 6 MB.');
      return;
    }
    setBusyAction('exam-pdf');
    setExamAdminStatus(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const base64Pdf = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const idx = dataUrl.indexOf(',');
          resolve(idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl);
        };
        reader.onerror = () => reject(new Error('Could not read PDF file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadSyllabusPdf(token, pdfExamId, base64Pdf);
      setAdminExams(res.exams);
      setExamAdminStatus(
        `Parsed "${res.exam.shortName}" syllabus from PDF and updated ${res.exam.subjects.length} subjects. Uploaded PDF discarded after extraction.`
      );
    } catch (err) {
      setExamAdminStatus(err instanceof Error ? err.message : 'Could not parse syllabus PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExamName.trim() || !newExamShort.trim()) return;
    setBusyAction('exam-create');
    setExamAdminStatus(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const id = newExamShort
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const res = await api.adminUpsertExam(token, {
        id,
        kind: newExamKind,
        categoryId: newExamKind === 'entrance' ? 'college_entrance' : 'kerala_psc',
        name: newExamName.trim(),
        shortName: newExamShort.trim(),
        conductingBody: newExamBody.trim() || 'Official Conducting Body',
        officialUrl: newExamUrl.trim() || 'https://www.india.gov.in/',
        officialPapersUrl: newExamUrl.trim() || 'https://www.india.gov.in/',
        overview: `${newExamName.trim()} preparation track.`,
        syllabusStatus: 'not_yet_available',
        lastCheckedDate: new Date().toISOString().slice(0, 10),
      });
      setAdminExams(res.exams);
      setPdfExamId(res.exam.id);
      setNewExamName('');
      setNewExamShort('');
      setNewExamBody('');
      setNewExamUrl('');
      setExamAdminStatus(`Saved exam "${res.exam.shortName}". You can now upload its official syllabus PDF.`);
    } catch (err) {
      setExamAdminStatus(err instanceof Error ? err.message : 'Failed to save exam.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResolveExamReport = async (reportId: string) => {
    setBusyAction(`exrep:${reportId}`);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      await api.adminResolveExamReport(token, reportId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve exam report.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Hub
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-blue-900 dark:text-teal-300" />
            Owner Admin Dashboard
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {overview && (
            <button
              type="button"
              disabled={busyAction === 'toggle-ai'}
              onClick={() => void handleToggleAi()}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer ${
                overview.aiPaused
                  ? 'bg-teal-600 hover:bg-teal-700'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {overview.aiPaused ? (
                <PlayCircle className="w-4 h-4" />
              ) : (
                <PauseCircle className="w-4 h-4" />
              )}
              {overview.aiPaused ? 'Resume AI Generation' : 'Pause AI Generation'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {overview && (
        <>
          {/* Daily Usage & Cost Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">Est. Today AI Cost</div>
              <div className="font-display text-2xl font-extrabold text-blue-900 dark:text-teal-300 mt-1 tabular-nums">
                ${overview.estimatedCostUsd.toFixed(4)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{overview.dailyUsage.date}</div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">Lesson / Quiz Gen</div>
              <div className="font-display text-2xl font-extrabold mt-1 tabular-nums">
                {overview.dailyUsage.aiGenerations} / {overview.limits.aiGenerations}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">AI Tutor Calls</div>
              <div className="font-display text-2xl font-extrabold mt-1 tabular-nums">
                {overview.dailyUsage.tutorCalls} / {overview.limits.tutorCalls}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">Speaking / Interview</div>
              <div className="font-display text-2xl font-extrabold mt-1 tabular-nums">
                {overview.dailyUsage.speakingCalls} / {overview.limits.speakingCalls}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">Cloud TTS Calls</div>
              <div className="font-display text-2xl font-extrabold mt-1 tabular-nums">
                {overview.dailyUsage.ttsCalls} / {overview.limits.ttsCalls}
              </div>
            </div>
          </div>

          {/* Step 12: Daily Cloud TTS Limit Control */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-teal-600" />
                Daily Voice-Over (TTS) Call Cap
              </h2>
              <p className="text-xs text-slate-500">
                Server-side English &amp; Malayalam audio is cached on the server and device after first generation.
              </p>
              {ttsLimitMsg && (
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">{ttsLimitMsg}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={10}
                max={10000}
                value={ttsLimitInput}
                onChange={(e) => setTtsLimitInput(e.target.value)}
                aria-label="Daily TTS call limit"
                className="w-28 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold tabular-nums"
              />
              <button
                type="button"
                disabled={busyAction === 'tts-limit'}
                onClick={() => void handleSaveTtsLimit()}
                className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Save TTS Limit
              </button>
            </div>
          </section>

          {/* Global Announcement Editor */}
          <form
            onSubmit={handleSaveAnnouncement}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-orange-600" />
                Site-Wide Announcement Banner
              </h2>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={annActive}
                  onChange={(e) => setAnnActive(e.target.checked)}
                />
                Show Banner
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="English announcement message"
                value={annEn}
                onChange={(e) => setAnnEn(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
              />
              <input
                type="text"
                placeholder="Malayalam announcement message"
                value={annMl}
                onChange={(e) => setAnnMl(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={busyAction === 'ann'}
                className="min-h-[40px] px-4 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
              >
                Save Announcement
              </button>
              {annSaved && <span className="text-xs text-teal-700 font-semibold">Saved!</span>}
            </div>
          </form>

          {/* Step 11: Background Pre-Generator & Lesson Latency */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-blue-900 dark:text-teal-300" />
                  Background Lesson Pre-Generator
                </h2>
                <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-300">
                  {pregen?.running ? 'RUNNING' : pregen?.paused ? 'PAUSED' : 'IDLE'}
                </span>
              </div>

              {pregen && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                      <div className="text-slate-500">Outlines</div>
                      <div className="font-bold text-base tabular-nums">
                        {pregen.cachedOutlines} / {pregen.targetPriorityOutlines}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                      <div className="text-slate-500">Saved Lessons</div>
                      <div className="font-bold text-base tabular-nums">{pregen.cachedLessons}</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                      <div className="text-slate-500">Saved Quizzes</div>
                      <div className="font-bold text-base tabular-nums">{pregen.cachedQuizzes}</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                      <div className="text-slate-500">Failed</div>
                      <div className="font-bold text-base tabular-nums text-red-600">{pregen.failedCount}</div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 space-y-1">
                    {pregen.activeTaskKey && (
                      <div>
                        Active task: <span className="font-mono">{pregen.activeTaskKey}</span>
                      </div>
                    )}
                    {pregen.stopReason && (
                      <div className="text-amber-700 dark:text-amber-300">
                        Stop reason: {pregen.stopReason}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction?.startsWith('pregen:')}
                      onClick={() => void handlePregenAction('start')}
                      className="min-h-[36px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Start
                    </button>
                    <button
                      type="button"
                      disabled={busyAction?.startsWith('pregen:')}
                      onClick={() => void handlePregenAction(pregen.paused ? 'resume' : 'pause')}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {pregen.paused ? 'Resume' : 'Pause'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction?.startsWith('pregen:') || pregen.failedCount === 0}
                      onClick={() => void handlePregenAction('retry_failed')}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Retry Failed ({pregen.failedCount})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                    <label className="font-semibold">Daily Cost Limit (USD):</label>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={costLimitInput}
                      onChange={(e) => setCostLimitInput(e.target.value)}
                      className="w-24 min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePregenAction('set_cost_limit')}
                      className="min-h-[34px] px-3 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                    >
                      Save Limit
                    </button>
                  </div>

                  {pregen.failedItems.length > 0 && (
                    <div className="max-h-36 overflow-y-auto space-y-1.5 text-[11px] pt-2">
                      {pregen.failedItems.slice(0, 15).map((fi) => (
                        <div key={fi.key} className="rounded-lg bg-red-50 dark:bg-red-950/30 p-2 text-red-700 dark:text-red-300">
                          <span className="font-mono font-bold">{fi.key}</span>: {fi.error}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Gauge className="w-4 h-4 text-teal-600" />
                Lesson Speed Breakdown (Recent)
              </h2>
              {!overview.timingMetrics || overview.timingMetrics.length === 0 ? (
                <p className="text-xs text-slate-500">No lesson/outline timings recorded yet.</p>
              ) : (
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-1.5 pr-2">Route</th>
                        <th className="py-1.5 pr-2">Mode</th>
                        <th className="py-1.5 pr-2">DB</th>
                        <th className="py-1.5 pr-2">AI Write</th>
                        <th className="py-1.5 pr-2">Verify</th>
                        <th className="py-1.5">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.timingMetrics.slice(0, 20).map((tm) => (
                        <tr key={tm.id}>
                          <td className="py-1.5 pr-2 font-mono text-[11px]">
                            {tm.route.replace('/api/', '')} ({tm.courseId})
                          </td>
                          <td className="py-1.5 pr-2">{tm.cached ? 'Cached' : 'Cold AI'}</td>
                          <td className="py-1.5 pr-2">{tm.dbReadMs}ms</td>
                          <td className="py-1.5 pr-2">{tm.aiWriteMs}ms</td>
                          <td className="py-1.5 pr-2">{tm.aiVerifyMs}ms</td>
                          <td className="py-1.5 font-bold">{(tm.totalMs / 1000).toFixed(2)}s</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Step 10: Teacher Connect Approval & Verification Queue */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-blue-900 dark:text-teal-300" />
              Teacher Approval & Verification Queue ({teachers.length})
            </h2>
            <p className="text-xs text-slate-500">
              Review uploaded verification documents privately; documents are deleted immediately once you approve or reject.
            </p>
            {teachers.length === 0 ? (
              <p className="text-xs text-slate-500">No teacher applications yet.</p>
            ) : (
              <div className="space-y-3">
                {teachers.map((tc) => {
                  const verDoc = verDocsByUid[tc.uid];
                  return (
                    <div
                      key={tc.uid}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="font-bold text-sm text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                          <span>{tc.fullName}</span>
                          <span className="text-xs font-mono text-teal-700 dark:text-teal-300">
                            [{tc.approvalStatus}{tc.verifiedBadge ? ' · Verified' : ' · Unverified'}]
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {tc.subjects.join(', ')} · {tc.languagesTaught.join(', ')} · {tc.feeDisplay} · UID: {tc.uid}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {tc.headline} — Qualifications: {tc.qualifications.join(', ') || 'None'} ({tc.qualificationsVerificationStatus})
                        </p>
                        {verDoc && (
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(verDoc)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-teal-300 underline cursor-pointer pt-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect Private Verification Doc ({verDoc.docType}: {verDoc.fileName})
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyAction === `tc:${tc.uid}`}
                          onClick={() => void handleTeacherDecision(tc, 'approved_verified')}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <FileCheck className="w-3.5 h-3.5" />
                          Approve + Verified
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `tc:${tc.uid}`}
                          onClick={() => void handleTeacherDecision(tc, 'approved_unverified')}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve (Self-declared)
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `tc:${tc.uid}`}
                          onClick={() => void handleTeacherDecision(tc, 'rejected')}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `tc:${tc.uid}`}
                          onClick={() => void handleTeacherDecision(tc, 'suspended')}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Suspend
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Employer Approval Queue (Step 9) */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-900 dark:text-teal-300" />
              Employer Approval Queue ({employers.length})
            </h2>
            {employers.length === 0 ? (
              <p className="text-xs text-slate-500">No employer requests yet.</p>
            ) : (
              <div className="space-y-3">
                {employers.map((emp) => (
                  <div
                    key={emp.uid}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {emp.companyName}{' '}
                        <span className="text-xs font-mono text-teal-700 dark:text-teal-300">
                          [{emp.verificationStatus}]
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {emp.industry} · {emp.location} · {emp.contactEmail || ''}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {emp.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction === `emp:${emp.uid}`}
                        onClick={() => void handleEmployerDecision(emp, 'approved')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === `emp:${emp.uid}`}
                        onClick={() => void handleEmployerDecision(emp, 'rejected')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Quick Account Suspension Manager */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Ban className="w-4 h-4 text-red-600" />
              Account Suspensions ({suspendedUsers.length})
            </h2>
            <form onSubmit={handleSuspendSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <input
                required
                placeholder="User UID to suspend"
                value={suspendUidInput}
                onChange={(e) => setSuspendUidInput(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                required
                minLength={3}
                placeholder="Suspension reason"
                value={suspendReasonInput}
                onChange={(e) => setSuspendReasonInput(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <button
                type="submit"
                disabled={busyAction === 'suspend-user'}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white font-semibold cursor-pointer"
              >
                Suspend Account
              </button>
            </form>
            {suspendedUsers.length > 0 && (
              <div className="space-y-2 text-xs">
                {suspendedUsers.map((su) => (
                  <div
                    key={su.uid}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-mono font-bold">{su.uid}</span> · {su.reason}
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === `unsusp:${su.uid}`}
                      onClick={() => void handleUnsuspend(su.uid)}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Lift Suspension
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Safety Reports Moderation Queue */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              Safety Reports ({reports.length})
            </h2>
            {reports.length === 0 ? (
              <p className="text-xs text-slate-500">No safety reports.</p>
            ) : (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep.reportId}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold">
                        {rep.targetType.toUpperCase()} ({rep.targetId}) ·{' '}
                        <span className="font-mono text-orange-600">[{rep.status}]</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300">{rep.reason}</p>
                      {rep.aiFlagReason && (
                        <p className="text-[11px] text-red-600">AI Flag: {rep.aiFlagReason}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {(rep.targetType === 'job' ||
                        rep.targetType === 'post' ||
                        rep.targetType === 'teacher' ||
                        rep.targetType === 'teacher_review' ||
                        rep.targetType === 'class_note') && (
                        <button
                          type="button"
                          onClick={() => void handleReportDecision(rep, 'resolved', true)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove / Suspend & Resolve
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleReportDecision(rep, 'resolved', false)}
                        className="min-h-[36px] px-3 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReportDecision(rep, 'dismissed')}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 text-xs font-semibold cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Verification Document Private Preview Modal */}
          {previewDoc && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base">
                    Private Verification Document: {previewDoc.fileName} ({previewDoc.docType})
                  </h3>
                  <button type="button" onClick={() => setPreviewDoc(null)} className="cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                {previewDoc.mimeType === 'application/pdf' ? (
                  <iframe
                    src={previewDoc.dataUrl}
                    title={previewDoc.fileName}
                    className="w-full h-96 rounded-xl border border-slate-200 dark:border-slate-800"
                  />
                ) : (
                  <img
                    src={previewDoc.dataUrl}
                    alt={previewDoc.fileName}
                    className="max-h-96 mx-auto rounded-xl object-contain"
                  />
                )}
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Clicking Approve + Verified, Approve (Self-declared), or Reject will automatically delete this document from Firestore.
                </p>
              </div>
            </div>
          )}

          {/* Step 14 & 15: Exam Prep, Official Syllabus PDF Upload & Exam Mistake Reports */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-900 dark:text-teal-300" />
                Exam Prep &amp; Official Syllabus PDF Manager ({adminExams.length})
              </h2>
              <div className="space-y-2.5 text-xs">
                <label className="block font-semibold">Upload Official Syllabus PDF to Extract Topics</label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={pdfExamId}
                    onChange={(e) => setPdfExamId(e.target.value)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {adminExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.shortName} ({ex.kind === 'entrance' ? 'Entrance' : 'Gov'}) · {ex.syllabusStatus}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {busyAction === 'exam-pdf' ? 'Parsing PDF...' : 'Upload Syllabus PDF'}
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handleSyllabusPdfUpload}
                      className="hidden"
                      disabled={busyAction === 'exam-pdf'}
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  Uploaded PDFs are parsed on the server to populate verified topics and immediately discarded.
                </p>
              </div>

              <form onSubmit={handleQuickCreateExam} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-semibold">Add / Update Exam Entry</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Exam Full Name"
                    value={newExamName}
                    onChange={(e) => setNewExamName(e.target.value)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <input
                    required
                    placeholder="Short Name (e.g. KEAM)"
                    value={newExamShort}
                    onChange={(e) => setNewExamShort(e.target.value)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <select
                    value={newExamKind}
                    onChange={(e) => setNewExamKind(e.target.value as 'government' | 'entrance')}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="government">Government Job</option>
                    <option value="entrance">College Entrance</option>
                  </select>
                  <input
                    placeholder="Conducting Body"
                    value={newExamBody}
                    onChange={(e) => setNewExamBody(e.target.value)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    placeholder="Official website URL (optional)"
                    value={newExamUrl}
                    onChange={(e) => setNewExamUrl(e.target.value)}
                    className="flex-1 min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === 'exam-create'}
                    className="min-h-[36px] px-3.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                  >
                    Save Exam
                  </button>
                </div>
                {examAdminStatus && (
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">{examAdminStatus}</p>
                )}
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base">
                Exam Mistake Reports ({(overview.examMistakeReports || []).length})
              </h2>
              {(overview.examMistakeReports || []).length === 0 ? (
                <p className="text-xs text-slate-500">No exam mistake reports submitted yet.</p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto text-xs">
                  {(overview.examMistakeReports || []).slice(0, 20).map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {rep.examId} · {rep.topicId} [{rep.uiLang}] ({rep.itemType})
                        </span>
                        <span className={`font-mono text-[11px] ${rep.fixed ? 'text-teal-600' : 'text-amber-600'}`}>
                          {rep.fixed ? 'Fixed' : 'Pending'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{rep.reason}</p>
                      {!rep.fixed && (
                        <button
                          type="button"
                          disabled={busyAction === `exrep:${rep.id}`}
                          onClick={() => void handleResolveExamReport(rep.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          {busyAction === `exrep:${rep.id}` ? 'Fixing...' : 'Auto-Fix & Resolve'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Popular Courses & Mistake Reports */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base">Most Popular Courses</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                {overview.popularCourses.slice(0, 10).map((pc) => {
                  const c = getCourseById(pc.courseId);
                  return (
                    <div key={pc.courseId} className="py-2 flex justify-between">
                      <span>{c?.title.en || pc.courseId}</span>
                      <span className="font-mono font-bold tabular-nums">{pc.hits} hits</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base">
                Lesson Mistake Reports ({overview.mistakeReports.length})
              </h2>
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {overview.mistakeReports.slice(0, 20).map((rep) => {
                  const lKey = `${rep.courseId}:${rep.level}:${rep.moduleIndex}:${rep.lessonIndex}:${rep.uiLang}`;
                  const isHidden = overview.hiddenLessons.includes(lKey);
                  return (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs"
                    >
                      <div className="font-bold">
                        {rep.courseId} ({rep.level}) M{rep.moduleIndex}L{rep.lessonIndex} [{rep.uiLang}]
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{rep.reason}</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleHideToggle(lKey, !isHidden)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                        >
                          <EyeOff className="w-3 h-3" />
                          {isHidden ? 'Unhide Lesson' : 'Hide Lesson'}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `regen:${rep.id}`}
                          onClick={() => void handleRegenerateLesson(rep)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Regenerate
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Feedback & Error Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base">
                Recent User Feedback ({overview.feedbackList.length})
              </h2>
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {overview.feedbackList.map((fb) => (
                  <div key={fb.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-1">
                    <div className="font-bold">
                      ★ {fb.rating}/5 · {fb.category} · {new Date(fb.createdAt).toLocaleDateString()}
                    </div>
                    <p>{fb.message}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Anonymous Error Logs ({overview.errorLogs.length})
              </h2>
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs font-mono">
                {overview.errorLogs.slice(0, 30).map((log) => (
                  <div key={log.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                    <span className="text-amber-600">[{log.source}]</span> {log.message}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
