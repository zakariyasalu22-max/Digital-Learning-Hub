import React, { useEffect, useState } from 'react';
import {
  Award,
  Bookmark,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Flame,
  GraduationCap,
  HardDrive,
  Mic,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Square,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { getCourseById } from '../data/courses';
import { getT } from '../data/translations';
import { api } from '../services/api';
import {
  CourseLevel,
  MockInterviewFeedback,
  OfflineLessonPackage,
  ResumeDraft,
} from '../types/hub';
import {
  clearAllOfflineLessons,
  deleteOfflineLesson,
  formatBytes,
  listOfflineLessons,
} from '../utils/offlineStorage';

interface MyLearningPageProps {
  onBrowseCourses: () => void;
  onOpenCourse: (courseId: string, level: CourseLevel) => void;
  onOpenLesson: (courseId: string, level: CourseLevel, moduleIndex: number, lessonIndex: number) => void;
  onOpenVerifyCert: (certId: string) => void;
}

type MyTab =
  | 'courses'
  | 'offline'
  | 'bookmarks'
  | 'revise'
  | 'practice'
  | 'career'
  | 'certificates';

export const MyLearningPage: React.FC<MyLearningPageProps> = ({
  onBrowseCourses,
  onOpenCourse,
  onOpenLesson,
  onOpenVerifyCert,
}) => {
  const { lessonLang, state, advanceWrongQuestion, saveResumeDraft } = useHub();
  const t = getT('en');
  const [tab, setTab] = useState<MyTab>('courses');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Offline saved state
  const [offlineItems, setOfflineItems] = useState<OfflineLessonPackage[]>([]);
  const [offlineErr, setOfflineErr] = useState<string | null>(null);

  // Career tools sub-tab
  const [careerMode, setCareerMode] = useState<'resume' | 'interview'>('resume');
  const [resume, setResume] = useState<ResumeDraft>(
    state.resumeDraft || {
      template: 'modern',
      fullName: '',
      email: '',
      phone: '',
      location: '',
      summary: '',
      skills: '',
      languages: '',
      education: [{ school: '', degree: '', year: '' }],
      experience: [{ role: '', company: '', duration: '', details: '' }],
    }
  );
  const [resumePdfBusy, setResumePdfBusy] = useState(false);
  const [resumePdfErr, setResumePdfErr] = useState<string | null>(null);

  // Mock Interview state
  const [targetRole, setTargetRole] = useState('Customer Support / Digital Assistant');
  const [interviewQuestion, setInterviewQuestion] = useState('');
  const [interviewTip, setInterviewTip] = useState('');
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [interviewAnswer, setInterviewAnswer] = useState('');
  const [interviewFeedback, setInterviewFeedback] = useState<MockInterviewFeedback | null>(null);
  const [interviewErr, setInterviewErr] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recorderRef, setRecorderRef] = useState<MediaRecorder | null>(null);

  const refreshOffline = async () => {
    try {
      const items = await listOfflineLessons();
      setOfflineItems(items);
    } catch {
      setOfflineErr('Could not read offline storage on this browser.');
    }
  };

  useEffect(() => {
    void refreshOffline();
  }, [tab]);

  useEffect(() => {
    if (!state.resumeDraft) return;
    setResume((prev) =>
      JSON.stringify(prev) === JSON.stringify(state.resumeDraft) ? prev : state.resumeDraft!
    );
  }, [state.resumeDraft]);

  useEffect(() => {
    saveResumeDraft(resume);
  }, [resume]);

  const quizList = Object.values(state.quizScores);
  const now = Date.now();
  const dueWrong = state.wrongQuestions.filter((w) => new Date(w.nextReviewAt).getTime() <= now);
  const upcomingWrong = state.wrongQuestions.filter((w) => new Date(w.nextReviewAt).getTime() > now);

  const totalOfflineBytes = offlineItems.reduce((sum, item) => sum + (item.bytesEstimate || 0), 0);

  const tabs: { id: MyTab; label: string; count?: number }[] = [
    { id: 'courses', label: t.myLearning.tabs.courses, count: state.enrolledCourses.length },
    { id: 'offline', label: t.offline.tabTitle, count: offlineItems.length },
    { id: 'bookmarks', label: t.myLearning.tabs.bookmarks, count: state.bookmarks.length },
    { id: 'revise', label: t.myLearning.tabs.revise, count: dueWrong.length },
    {
      id: 'practice',
      label: t.myLearning.tabs.practice,
      count: quizList.length + state.speakingSessions.length,
    },
    { id: 'career', label: t.career.tabTitle },
    { id: 'certificates', label: t.myLearning.tabs.certificates, count: state.certificates.length },
  ];

  const getVerifyUrl = (certId: string) =>
    `${window.location.origin}/?verify=${encodeURIComponent(certId)}`;

  const handleCopyLink = async (certId: string) => {
    const url = getVerifyUrl(certId);
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(certId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownloadResume = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resume.fullName.trim()) return;
    setResumePdfBusy(true);
    setResumePdfErr(null);
    try {
      const blob = await api.downloadResumePdf(resume);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${resume.fullName.trim().toLowerCase().replace(/\s+/g, '-')}-resume.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setResumePdfErr(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setResumePdfBusy(false);
    }
  };

  const handleGetInterviewQuestion = async () => {
    setInterviewBusy(true);
    setInterviewErr(null);
    setInterviewFeedback(null);
    try {
      const res = await api.getMockInterviewPrompt(targetRole.trim() || 'Digital Role', lessonLang);
      setInterviewQuestion(res.question);
      setInterviewTip(res.tip);
    } catch (err) {
      setInterviewErr(err instanceof Error ? err.message : 'Could not fetch question.');
    } finally {
      setInterviewBusy(false);
    }
  };

  const handleEvaluateTextInterview = async () => {
    if (!interviewQuestion || !interviewAnswer.trim()) return;
    setInterviewBusy(true);
    setInterviewErr(null);
    try {
      const res = await api.evaluateMockInterview({
        targetRole,
        question: interviewQuestion,
        uiLang: lessonLang,
        typedText: interviewAnswer.trim(),
      });
      setInterviewFeedback(res);
    } catch (err) {
      setInterviewErr(err instanceof Error ? err.message : 'Could not evaluate answer.');
    } finally {
      setInterviewBusy(false);
    }
  };

  const handleToggleVoiceInterview = async () => {
    if (recording && recorderRef) {
      recorderRef.stop();
      setRecording(false);
      return;
    }
    if (!interviewQuestion) {
      setInterviewErr('Get an interview question first.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || '');
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          setInterviewBusy(true);
          setInterviewErr(null);
          try {
            const res = await api.evaluateMockInterview({
              targetRole,
              question: interviewQuestion,
              uiLang: lessonLang,
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
            });
            setInterviewFeedback(res);
          } catch (err) {
            setInterviewErr(err instanceof Error ? err.message : 'Voice evaluation failed.');
          } finally {
            setInterviewBusy(false);
          }
        };
        reader.readAsDataURL(blob);
      };
      setRecorderRef(mr);
      setRecording(true);
      mr.start();
      setTimeout(() => {
        if (mr.state === 'recording') {
          mr.stop();
          setRecording(false);
        }
      }, 30000);
    } catch {
      setInterviewErr('Microphone access denied or unavailable. Use text answer below.');
    }
  };

  const streakDays = state.streakDays || 0;
  const dailyGoal = state.dailyMinutesGoal || 10;
  const todayMinutes = state.todayMinutesStudied || 0;
  const goalPct = Math.min(100, Math.round((todayMinutes / dailyGoal) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t.myLearning.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
            {t.myLearning.subtitle}
          </p>
        </div>

        {/* Streak & Daily Goal Summary */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-center gap-4">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 dark:text-orange-400 tabular-nums">
            <Flame className="w-4 h-4" />
            {streakDays} {t.studyPlan.streakLabel}
          </div>
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            {todayMinutes}/{dailyGoal} {t.studyPlan.minutesUnit} ({goalPct}%)
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setTab(tb.id)}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === tb.id
                ? 'bg-blue-900 text-white dark:bg-teal-600'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {tb.label}
            {typeof tb.count === 'number' ? ` (${tb.count})` : ''}
          </button>
        ))}
      </div>

      {/* 1. Enrolled Courses */}
      {tab === 'courses' && (
        state.enrolledCourses.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
            <GraduationCap className="w-10 h-10 text-slate-400 mx-auto" />
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {t.myLearning.emptyCoursesTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {t.myLearning.emptyCoursesDesc}
            </p>
            <button
              type="button"
              onClick={onBrowseCourses}
              className="mt-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              {t.myLearning.browseCoursesBtn}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.enrolledCourses.map((en) => {
              const course = getCourseById(en.courseId);
              if (!course) return null;
              const completed = state.completedLessons.filter((k) =>
                k.startsWith(`${en.courseId}:${en.level}:`)
              ).length;

              return (
                <div
                  key={`${en.courseId}-${en.level}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                      {t.courses.levels[en.level]} · {completed} {t.courseDetail.lessonsLabel}{' '}
                      {t.courseDetail.completed.toLowerCase()}
                    </div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-1">
                      {course.title.en}
                    </h3>
                    {en.lastOpened?.title && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                        {en.lastOpened.title}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenCourse(en.courseId, en.level)}
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {t.lesson.backToCourse}
                    </button>
                    {en.lastOpened && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenLesson(
                            en.courseId,
                            en.level,
                            en.lastOpened!.moduleIndex,
                            en.lastOpened!.lessonIndex
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 min-h-[42px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {t.home.resumeCourse}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* 2. Offline Saved */}
      {tab === 'offline' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <HardDrive className="w-4 h-4 text-teal-600" />
                {t.offline.storageUsed}: {formatBytes(totalOfflineBytes)}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <WifiOff className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                {t.offline.onlineOnlyDesc}
              </p>
            </div>
            {offlineItems.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  setOfflineErr(null);
                  try {
                    await clearAllOfflineLessons();
                    await refreshOffline();
                  } catch {
                    setOfflineErr('Could not clear offline lessons. Please try again.');
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.offline.clearAll}
              </button>
            )}
          </div>

          {offlineErr && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs font-semibold text-red-700 dark:text-red-300">
              {offlineErr}
            </div>
          )}

          {offlineItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <HardDrive className="w-9 h-9 text-slate-400 mx-auto" />
              <h2 className="font-display font-bold text-lg">{t.offline.emptyTitle}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {t.offline.emptyDesc}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {offlineItems.map((pkg) => (
                <div
                  key={pkg.key}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                      {pkg.courseTitle} · {t.courses.levels[pkg.level]} · {formatBytes(pkg.bytesEstimate)}
                    </div>
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white mt-1">
                      {pkg.lesson.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {pkg.quizPool?.length ? 'Notes + Slides + Quiz' : 'Notes + Slides'}
                      {pkg.audioBlob ? ' + Audio' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenLesson(pkg.courseId, pkg.level, pkg.moduleIndex, pkg.lessonIndex)
                      }
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.courseDetail.openLesson}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setOfflineErr(null);
                        try {
                          await deleteOfflineLesson(pkg.key);
                          await refreshOffline();
                        } catch {
                          setOfflineErr('Could not delete offline lesson. Please try again.');
                        }
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-red-600 cursor-pointer"
                    >
                      {t.offline.deleteItem}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Bookmarks */}
      {tab === 'bookmarks' && (
        state.bookmarks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <Bookmark className="w-9 h-9 text-slate-400 mx-auto" />
            <h2 className="font-display font-bold text-lg">{t.myLearning.emptyBookmarksTitle}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.myLearning.emptyBookmarksDesc}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.bookmarks.map((bm, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (bm.moduleIndex !== undefined && bm.lessonIndex !== undefined) {
                    onOpenLesson(bm.courseId, bm.level, bm.moduleIndex, bm.lessonIndex);
                  } else {
                    onOpenCourse(bm.courseId, bm.level);
                  }
                }}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-700 transition-colors cursor-pointer"
              >
                <div className="text-xs text-teal-700 dark:text-teal-300 font-semibold">
                  {t.courses.levels[bm.level]}
                </div>
                <div className="font-display font-bold text-base text-slate-900 dark:text-white mt-1">
                  {bm.title}
                </div>
              </button>
            ))}
          </div>
        )
      )}

      {/* 4. Revise */}
      {tab === 'revise' && (
        state.wrongQuestions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <RefreshCw className="w-9 h-9 text-teal-600 mx-auto" />
            <h2 className="font-display font-bold text-lg">{t.myLearning.emptyReviseTitle}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {t.myLearning.emptyReviseDesc}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {[...dueWrong, ...upcomingWrong].map((wq) => {
              const isDue = new Date(wq.nextReviewAt).getTime() <= now;
              const stageDays = [1, 3, 7][wq.reviewStage] || 7;
              return (
                <div
                  key={wq.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-teal-700 dark:text-teal-300">
                      {wq.lessonTitle} · {stageDays}d cycle
                    </span>
                    <span className={isDue ? 'font-bold text-orange-600' : 'text-slate-500'}>
                      {isDue
                        ? t.myLearning.dueNow
                        : `${t.myLearning.scheduledLater}: ${new Date(wq.nextReviewAt).toLocaleDateString()}`}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {wq.question.prompt}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {wq.question.explanation}
                  </p>
                  <button
                    type="button"
                    onClick={() => advanceWrongQuestion(wq.id)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t.myLearning.markRevised}
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* 5. Practice History */}
      {tab === 'practice' && (
        quizList.length === 0 && state.speakingSessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <Mic className="w-9 h-9 text-slate-400 mx-auto" />
            <h2 className="font-display font-bold text-lg">{t.myLearning.emptyPracticeTitle}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.myLearning.emptyPracticeDesc}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base">{t.myLearning.quizHistory}</h2>
              {quizList.length === 0 ? (
                <p className="text-sm text-slate-500">—</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {quizList.map((q) => {
                    const c = getCourseById(q.courseId);
                    return (
                      <div key={q.key} className="py-2.5 flex items-center justify-between text-sm">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {c?.title.en || q.courseId}
                          </div>
                          <div className="text-xs text-slate-500">{t.courses.levels[q.level]}</div>
                        </div>
                        <span className="font-mono font-bold text-blue-900 dark:text-teal-300 tabular-nums">
                          {q.score}/{q.total}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display font-bold text-base">{t.myLearning.speakingHistory}</h2>
              {state.speakingSessions.length === 0 ? (
                <p className="text-sm text-slate-500">—</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.speakingSessions.slice(0, 12).map((sp) => (
                    <div key={sp.id} className="py-2.5 space-y-0.5 text-sm">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {sp.courseTitle} · {t.lesson.speaking.modes[sp.mode]}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        {sp.correctedSentence}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      )}

      {/* 6. Career Tools (Device-only Resume Builder + AI Mock Interview) */}
      {tab === 'career' && (
        <div className="space-y-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCareerMode('resume')}
              className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                careerMode === 'resume'
                  ? 'bg-blue-900 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <Briefcase className="w-4 h-4 inline mr-1.5" />
              {t.career.resumeTitle}
            </button>
            <button
              type="button"
              onClick={() => setCareerMode('interview')}
              className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                careerMode === 'interview'
                  ? 'bg-blue-900 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <Mic className="w-4 h-4 inline mr-1.5" />
              {t.career.interviewTitle}
            </button>
          </div>

          {careerMode === 'resume' ? (
            <form
              onSubmit={handleDownloadResume}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {t.career.resumeTitle}
                  </h2>
                  <p className="text-xs text-teal-700 dark:text-teal-300 mt-0.5">
                    {t.career.resumePrivacy}
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
                  {(['modern', 'classic'] as const).map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setResume({ ...resume, template: tpl })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        resume.template === tpl
                          ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t.career[tpl]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.career.fullName} *</label>
                  <input
                    required
                    type="text"
                    value={resume.fullName}
                    onChange={(e) => setResume({ ...resume, fullName: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.career.email}</label>
                  <input
                    type="email"
                    value={resume.email}
                    onChange={(e) => setResume({ ...resume, email: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.career.phone}</label>
                  <input
                    type="tel"
                    value={resume.phone}
                    onChange={(e) => setResume({ ...resume, phone: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.career.location}</label>
                  <input
                    type="text"
                    value={resume.location}
                    onChange={(e) => setResume({ ...resume, location: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t.career.summary}</label>
                <textarea
                  rows={2}
                  value={resume.summary}
                  onChange={(e) => setResume({ ...resume, summary: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.career.skills}</label>
                  <input
                    type="text"
                    value={resume.skills}
                    onChange={(e) => setResume({ ...resume, skills: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.career.languages}</label>
                  <input
                    type="text"
                    value={resume.languages}
                    onChange={(e) => setResume({ ...resume, languages: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              {/* Education rows */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{t.career.education}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setResume({
                        ...resume,
                        education: [...resume.education, { school: '', degree: '', year: '' }],
                      })
                    }
                    className="text-xs font-semibold text-blue-900 dark:text-teal-300 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 inline" /> {t.career.addRow}
                  </button>
                </div>
                {resume.education.map((edu, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="School / College"
                      value={edu.school}
                      onChange={(e) => {
                        const next = [...resume.education];
                        next[idx] = { ...edu, school: e.target.value };
                        setResume({ ...resume, education: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Degree / Course"
                      value={edu.degree}
                      onChange={(e) => {
                        const next = [...resume.education];
                        next[idx] = { ...edu, degree: e.target.value };
                        setResume({ ...resume, education: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Year"
                      value={edu.year}
                      onChange={(e) => {
                        const next = [...resume.education];
                        next[idx] = { ...edu, year: e.target.value };
                        setResume({ ...resume, education: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                ))}
              </div>

              {/* Experience rows */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{t.career.experience}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setResume({
                        ...resume,
                        experience: [
                          ...resume.experience,
                          { role: '', company: '', duration: '', details: '' },
                        ],
                      })
                    }
                    className="text-xs font-semibold text-blue-900 dark:text-teal-300 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 inline" /> {t.career.addRow}
                  </button>
                </div>
                {resume.experience.map((exp, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                    <input
                      type="text"
                      placeholder="Role / Title"
                      value={exp.role}
                      onChange={(e) => {
                        const next = [...resume.experience];
                        next[idx] = { ...exp, role: e.target.value };
                        setResume({ ...resume, experience: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Company"
                      value={exp.company}
                      onChange={(e) => {
                        const next = [...resume.experience];
                        next[idx] = { ...exp, company: e.target.value };
                        setResume({ ...resume, experience: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Duration (e.g. 2024–Present)"
                      value={exp.duration}
                      onChange={(e) => {
                        const next = [...resume.experience];
                        next[idx] = { ...exp, duration: e.target.value };
                        setResume({ ...resume, experience: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Key Work Summary"
                      value={exp.details}
                      onChange={(e) => {
                        const next = [...resume.experience];
                        next[idx] = { ...exp, details: e.target.value };
                        setResume({ ...resume, experience: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                ))}
              </div>

              {resumePdfErr && <p className="text-xs text-red-600">{resumePdfErr}</p>}

              <button
                type="submit"
                disabled={resumePdfBusy || !resume.fullName.trim()}
                className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                {resumePdfBusy ? t.common.loading : t.career.downloadPdf}
              </button>
            </form>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {t.career.interviewTitle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {t.career.interviewSubtitle}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder={t.career.targetRole}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <button
                  type="button"
                  disabled={interviewBusy}
                  onClick={() => void handleGetInterviewQuestion()}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {t.career.newQuestion}
                </button>
              </div>

              {interviewQuestion && (
                <div className="rounded-xl border border-blue-200 dark:border-teal-800 bg-blue-50/70 dark:bg-teal-950/30 p-4 space-y-1.5">
                  <div className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                    {interviewQuestion}
                  </div>
                  {interviewTip && (
                    <p className="text-xs text-teal-800 dark:text-teal-300">{interviewTip}</p>
                  )}
                </div>
              )}

              {interviewQuestion && (
                <div className="space-y-3">
                  <textarea
                    rows={3}
                    value={interviewAnswer}
                    onChange={(e) => setInterviewAnswer(e.target.value)}
                    placeholder={t.career.typeAnswer}
                    className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={interviewBusy || !interviewAnswer.trim()}
                      onClick={() => void handleEvaluateTextInterview()}
                      className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {t.career.checkAnswer}
                    </button>
                    <button
                      type="button"
                      disabled={interviewBusy}
                      onClick={() => void handleToggleVoiceInterview()}
                      className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                        recording
                          ? 'bg-red-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4" />}
                      {recording ? t.career.stopRecord : t.career.recordAnswer}
                    </button>
                  </div>
                </div>
              )}

              {interviewErr && <p className="text-xs text-red-600">{interviewErr}</p>}

              {interviewFeedback && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-5 space-y-3 text-sm">
                  {interviewFeedback.heardText && (
                    <p className="text-xs text-slate-500">
                      {t.lesson.speaking.heardLabel}: {interviewFeedback.heardText}
                    </p>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-bold text-teal-700 dark:text-teal-300 mb-1">
                        {t.practical.strengths}
                      </div>
                      <ul className="list-disc list-inside text-xs space-y-1">
                        {interviewFeedback.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-orange-700 dark:text-orange-300 mb-1">
                        {t.practical.improvements}
                      </div>
                      <ul className="list-disc list-inside text-xs space-y-1">
                        {interviewFeedback.improvements.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1 text-xs sm:text-sm">
                    <div>
                      <span className="font-bold text-blue-900 dark:text-teal-300">
                        {t.career.strongerExample}:{' '}
                      </span>
                      {interviewFeedback.sampleStrongerAnswer}
                    </div>
                    <div>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {t.career.followUp}:{' '}
                      </span>
                      {interviewFeedback.followUpQuestion}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 7. My Certificates */}
      {tab === 'certificates' && (
        state.certificates.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <Award className="w-10 h-10 text-slate-400 mx-auto" />
            <h2 className="font-display font-bold text-lg">{t.myLearning.emptyCertsTitle}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {t.myLearning.emptyCertsDesc}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.certificates.map((cert) => {
              const verifyUrl = getVerifyUrl(cert.certId);
              const waText = encodeURIComponent(
                `I completed the ${cert.courseTitle} (${cert.level}) course on Digital Learning Hub! Verify: ${verifyUrl}`
              );
              return (
                <div
                  key={cert.certId}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                >
                  <div>
                    <div className="font-mono text-xs text-teal-700 dark:text-teal-300">
                      {cert.certId}
                    </div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-0.5">
                      {cert.courseTitle} ({cert.level})
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                      {cert.fullName} · {cert.score}% · {new Date(cert.issueDate).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/api/certificates/${encodeURIComponent(cert.certId)}/pdf`}
                      download={`${cert.certId}.pdf`}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {t.myLearning.downloadPdf}
                    </a>

                    <a
                      href={`https://wa.me/?text=${waText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {t.myLearning.shareWhatsapp}
                    </a>

                    <button
                      type="button"
                      onClick={() => void handleCopyLink(cert.certId)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {copiedId === cert.certId ? (
                        <Check className="w-3.5 h-3.5 text-teal-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === cert.certId ? t.myLearning.copied : t.myLearning.copyVerifyLink}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenVerifyCert(cert.certId)}
                      className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-900 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {t.footer.verify}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
