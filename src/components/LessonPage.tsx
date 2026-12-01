import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Flag,
  HardDriveDownload,
  Headphones,
  HelpCircle,
  Layers,
  List,
  Loader2,
  Mic,
  Presentation,
  RefreshCw,
  ShieldCheck,
  Upload,
  Volume2,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { getCourseById } from '../data/courses';
import { getT } from '../data/translations';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { api } from '../services/api';
import {
  CourseLevel,
  CourseOutline,
  LessonContent,
  PracticalReviewResult,
  QuizQuestion,
} from '../types/hub';
import { playTextSpeech } from '../utils/audioPlayer';
import {
  getOfflineLesson,
  getQuickLesson,
  offlinePackageKey,
  saveOfflineLesson,
  saveQuickLesson,
} from '../utils/offlineStorage';
import { FlashcardsView } from './lesson/FlashcardsView';
import { ListenView } from './lesson/ListenView';
import { QuizView } from './lesson/QuizView';
import { SlidesView } from './lesson/SlidesView';
import { SpeakingView } from './lesson/SpeakingView';
import { LessonLanguageSwitch } from './LessonLanguageSwitch';

type LessonTab = 'read' | 'slides' | 'listen' | 'quiz' | 'flashcards' | 'speaking' | 'practice';

interface LessonPageProps {
  courseId: string;
  level: CourseLevel;
  moduleIndex: number;
  lessonIndex: number;
  initialOutline?: CourseOutline | null;
  onBackToCourse: () => void;
  onNavigateLesson: (moduleIndex: number, lessonIndex: number) => void;
  onLessonLoaded?: (lesson: LessonContent) => void;
}

export const LessonPage: React.FC<LessonPageProps> = ({
  courseId,
  level,
  moduleIndex,
  lessonIndex,
  initialOutline,
  onBackToCourse,
  onNavigateLesson,
  onLessonLoaded,
}) => {
  const {
    lessonLang,
    enrollCourse,
    setLastOpened,
    toggleLessonComplete,
    isLessonCompleted,
    toggleBookmark,
    isBookmarked,
  } = useHub();
  const t = getT('en');
  const course = getCourseById(courseId);
  const isOnline = useOnlineStatus();

  const [outline, setOutline] = useState<CourseOutline | null>(initialOutline || null);
  const [lesson, setLesson] = useState<LessonContent | null>(null);
  const [offlineQuizPool, setOfflineQuizPool] = useState<QuizQuestion[] | undefined>(undefined);
  const [savedOffline, setSavedOffline] = useState(false);
  const [savingOffline, setSavingOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<LessonTab>('read');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [pdfLoading, setPdfLoading] = useState<'notes' | 'slides' | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportResult, setReportResult] = useState<string | null>(null);
  const [audioMsg, setAudioMsg] = useState<string | null>(null);

  // Practical Task review state
  const [taskFileName, setTaskFileName] = useState('');
  const [taskTextContent, setTaskTextContent] = useState('');
  const [taskImageBase64, setTaskImageBase64] = useState<string | undefined>(undefined);
  const [taskMimeType, setTaskMimeType] = useState<string | undefined>(undefined);
  const [taskReviewing, setTaskReviewing] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskFeedback, setTaskFeedback] = useState<PracticalReviewResult | null>(null);

  const [draftMeta, setDraftMeta] = useState<{ title: string; summary?: string } | null>(null);
  const pkgKey = offlinePackageKey(courseId, level, moduleIndex, lessonIndex, lessonLang);
  const abortRef = React.useRef<AbortController | null>(null);

  const prefetchNextTwo = async () => {
    if (!isOnline) return;
    try {
      const res = await api.prefetchCachedLessons(courseId, level, moduleIndex, lessonIndex, lessonLang);
      await Promise.all((res.lessons || []).map((l) => saveQuickLesson(l)));
    } catch {
      // Quiet lookahead prefetch
    }
  };

  const loadData = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);

    // 1. Instant IndexedDB quick check (<50ms)
    const [offlinePkg, quickLesson] = await Promise.all([
      getOfflineLesson(pkgKey),
      getQuickLesson(pkgKey),
    ]);

    if (offlinePkg) {
      setSavedOffline(true);
      setOfflineQuizPool(offlinePkg.quizPool);
    } else {
      setSavedOffline(false);
      setOfflineQuizPool(undefined);
    }

    const instantLesson = offlinePkg?.lesson || quickLesson;
    if (instantLesson && instantLesson.verified) {
      setLesson(instantLesson);
      setDraftMeta(null);
      onLessonLoaded?.(instantLesson);
      enrollCourse(courseId, level);
      setLastOpened(courseId, level, moduleIndex, lessonIndex, instantLesson.title);
      setLoading(false);

      if (!outline && isOnline) {
        api.getOutline(courseId, level, lessonLang).then((r) => setOutline(r.outline)).catch(() => {});
      }
      void prefetchNextTwo();
      return;
    }

    // 2. If offline and not saved locally, show clear offline error
    if (!isOnline) {
      setLesson(null);
      setLoading(false);
      setError(t.offline.onlineOnlyDesc);
      return;
    }

    // 3. Show outline title immediately if available, and stream live draft -> verified swap
    const knownMeta = outline?.modules
      .find((m) => m.index === moduleIndex)
      ?.lessons.find((l) => l.index === lessonIndex);
    if (knownMeta) {
      setDraftMeta({ title: knownMeta.title, summary: knownMeta.summary });
      setLoading(false);
    } else {
      setDraftMeta(null);
      setLoading(true);
    }
    setLesson(null);

    try {
      await api.streamLesson(
        { courseId, level, moduleIndex, lessonIndex, uiLang: lessonLang },
        {
          onMeta: (meta) => {
            if (controller.signal.aborted) return;
            if (meta.outline) setOutline(meta.outline);
            setDraftMeta({ title: meta.title, summary: meta.summary });
            setLoading(false);
          },
          onDraftUpdate: (partial) => {
            if (controller.signal.aborted) return;
            setLoading(false);
            setLesson({
              courseId,
              level,
              moduleIndex,
              lessonIndex,
              uiLang: lessonLang,
              title: partial.title || knownMeta?.title || course?.title[lessonLang] || course?.title.en || '',
              learningGoals: partial.learningGoals || [],
              sections: partial.sections || [],
              diagramOrTable: partial.diagramOrTable || null,
              languageItems: partial.languageItems || [],
              difficultWords: partial.difficultWords || [],
              keyPoints: partial.keyPoints || [],
              practiceActivity: partial.practiceActivity || '',
              softwareNote: partial.softwareNote || null,
              generatedAt: new Date().toISOString(),
              verified: false,
            });
          },
          onDraftComplete: (draftLesson) => {
            if (controller.signal.aborted) return;
            setLoading(false);
            setLesson({ ...draftLesson, verified: false });
          },
          onVerified: (data) => {
            if (controller.signal.aborted) return;
            if (data.outline) setOutline(data.outline);
            setLesson(data.lesson);
            setDraftMeta(null);
            setLoading(false);
            onLessonLoaded?.(data.lesson);
            enrollCourse(courseId, level);
            setLastOpened(courseId, level, moduleIndex, lessonIndex, data.lesson.title);
            void saveQuickLesson(data.lesson);
            void prefetchNextTwo();
          },
          onVerificationFailed: (message) => {
            if (controller.signal.aborted) return;
            // Delete unverified draft immediately from view
            setLesson(null);
            setDraftMeta(null);
            setLoading(false);
            setError(message || t.lesson.draftRemovedNotice);
          },
        },
        controller.signal
      );
    } catch (err) {
      if (controller.signal.aborted) return;
      setLesson(null);
      setDraftMeta(null);
      setLoading(false);
      setError(err instanceof Error ? err.message : t.lesson.errorLesson);
    }
  };

  useEffect(() => {
    setActiveTab('read');
    setAudioMsg(null);
    setTaskFeedback(null);
    setTaskError(null);
  }, [courseId, level, moduleIndex, lessonIndex]);

  useEffect(() => {
    void loadData();
    return () => {
      abortRef.current?.abort();
    };
  }, [courseId, level, moduleIndex, lessonIndex, lessonLang]);

  const flatLessons = useMemo(() => {
    if (!outline) return [];
    const list: { moduleIndex: number; lessonIndex: number; title: string; moduleTitle: string }[] = [];
    outline.modules.forEach((m) => {
      m.lessons.forEach((l) => {
        list.push({
          moduleIndex: m.index,
          lessonIndex: l.index,
          title: l.title,
          moduleTitle: m.title,
        });
      });
    });
    return list;
  }, [outline]);

  const currentFlatIdx = flatLessons.findIndex(
    (x) => x.moduleIndex === moduleIndex && x.lessonIndex === lessonIndex
  );
  const prevItem = currentFlatIdx > 0 ? flatLessons[currentFlatIdx - 1] : null;
  const nextItem =
    currentFlatIdx >= 0 && currentFlatIdx < flatLessons.length - 1
      ? flatLessons[currentFlatIdx + 1]
      : null;

  const completedCount = flatLessons.filter((item) =>
    isLessonCompleted(courseId, level, item.moduleIndex, item.lessonIndex)
  ).length;
  const progressPct = flatLessons.length > 0 ? Math.round((completedCount / flatLessons.length) * 100) : 0;

  if (!course) return null;

  const completed = isLessonCompleted(courseId, level, moduleIndex, lessonIndex);
  const bookmarked = isBookmarked(courseId, level, moduleIndex, lessonIndex);

  const handleSaveOffline = async () => {
    if (!lesson || savingOffline) return;
    setSavingOffline(true);
    try {
      let quizPool: QuizQuestion[] | undefined = offlineQuizPool;
      if (!quizPool && isOnline) {
        try {
          const qRes = await api.getOfflineQuizPack(courseId, level, moduleIndex, lessonIndex, lessonLang);
          quizPool = qRes.questions;
        } catch {
          quizPool = undefined;
        }
      }

      let audioBlob: Blob | null = null;
      if (isOnline && lesson.sections[0]) {
        const audioSample = `${lesson.title}. ${lesson.sections[0].explanation}`.slice(0, 900);
        audioBlob = await api.fetchTtsAudioBlob(
          audioSample,
          lessonLang === 'ml' ? 'Malayalam' : 'English'
        );
      }

      const jsonBytes = new Blob([JSON.stringify({ lesson, quizPool })]).size;
      const audioBytes = audioBlob ? audioBlob.size : 0;

      await saveOfflineLesson({
        key: pkgKey,
        courseId,
        courseTitle: course.title[lessonLang] || course.title.en,
        level,
        moduleIndex,
        lessonIndex,
        uiLang: lessonLang,
        lesson,
        quizPool,
        audioBlob,
        savedAt: new Date().toISOString(),
        bytesEstimate: jsonBytes + audioBytes,
      });
      setOfflineQuizPool(quizPool);
      setSavedOffline(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save lesson for offline use.');
    } finally {
      setSavingOffline(false);
    }
  };

  const handleDownloadPdf = async (mode: 'notes' | 'slides') => {
    setPdfLoading(mode);
    setPdfError(null);
    try {
      const blob = await api.downloadLessonPdf(courseId, level, moduleIndex, lessonIndex, lessonLang, mode);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${courseId}-m${moduleIndex}-l${lessonIndex}-${lessonLang}-${mode}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setPdfLoading(null);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    setReporting(true);
    setReportResult(null);
    try {
      const res = await api.reportLessonMistake(
        courseId,
        level,
        moduleIndex,
        lessonIndex,
        lessonLang,
        reportReason.trim()
      );
      if (res.updated) {
        setLesson(res.lesson);
        onLessonLoaded?.(res.lesson);
        setReportResult(t.lesson.reportSuccess);
      } else {
        setReportResult(t.lesson.reportNoChange);
      }
      setReportReason('');
    } catch (err) {
      setReportResult(err instanceof Error ? err.message : t.lesson.reportRejected);
    } finally {
      setReporting(false);
    }
  };

  const handlePracticalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setTaskError(null);
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setTaskError('File is larger than 1.5 MB limit.');
      return;
    }
    const allowedExt = /\.(csv|txt|md|json|html|css|js|py|png|jpe?g|webp)$/i;
    if (!allowedExt.test(file.name)) {
      setTaskError('Allowed types: CSV, TXT, MD, JSON, HTML, CSS, JS, PY, PNG, JPG, WEBP.');
      return;
    }
    setTaskFileName(file.name);
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
    const reader = new FileReader();
    if (isImage) {
      reader.onload = () => {
        const res = String(reader.result || '');
        const commaIdx = res.indexOf(',');
        setTaskImageBase64(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
        setTaskMimeType(file.type || 'image/png');
        setTaskTextContent('');
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => {
        setTaskTextContent(String(reader.result || '').slice(0, 8000));
        setTaskImageBase64(undefined);
        setTaskMimeType('text/plain');
      };
      reader.readAsText(file);
    }
  };

  const handlePracticalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTextContent.trim() && !taskImageBase64) return;
    setTaskReviewing(true);
    setTaskError(null);
    try {
      const res = await api.reviewPracticalTask({
        courseId,
        uiLang: lessonLang,
        fileName: taskFileName || undefined,
        textContent: taskTextContent.trim() || undefined,
        base64Image: taskImageBase64,
        mimeType: taskMimeType,
      });
      setTaskFeedback(res);
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'Could not review task.');
    } finally {
      setTaskReviewing(false);
    }
  };

  const showPracticalTab = Boolean(
    course.isPracticalSoftware ||
      ['digital-marketing', 'multimedia', 'creative', 'accounting-office', 'technology', 'business'].includes(
        course.categoryId
      )
  );

  const tabs: { id: LessonTab; label: string; Icon: React.FC<{ className?: string }>; needsNet?: boolean }[] = [
    { id: 'read', label: t.lesson.tabs.read, Icon: BookOpen },
    { id: 'slides', label: t.lesson.tabs.slides, Icon: Presentation },
    { id: 'listen', label: t.lesson.tabs.listen, Icon: Headphones },
    { id: 'quiz', label: t.lesson.tabs.quiz, Icon: HelpCircle, needsNet: !offlineQuizPool?.length },
    { id: 'flashcards', label: t.lesson.tabs.flashcards, Icon: Layers },
    ...(showPracticalTab
      ? [{ id: 'practice' as LessonTab, label: t.practical.tabLabel, Icon: Wrench, needsNet: true }]
      : []),
    ...(course.isLanguageCourse
      ? [{ id: 'speaking' as LessonTab, label: t.lesson.tabs.speaking, Icon: Mic, needsNet: true }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToCourse}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.lesson.backToCourse}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <LessonLanguageSwitch compact />
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer"
          >
            <List className="w-4 h-4" />
            {t.lesson.moduleDrawer}
          </button>

          {lesson && (
            <>
              <button
                type="button"
                onClick={() => void handleSaveOffline()}
                disabled={savingOffline}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  savedOffline
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                {savingOffline ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <HardDriveDownload className="w-3.5 h-3.5" />
                )}
                {savingOffline
                  ? t.offline.saving
                  : savedOffline
                  ? t.offline.savedBtn
                  : t.offline.saveBtn}
              </button>

              <button
                type="button"
                onClick={() =>
                  toggleBookmark({
                    courseId,
                    level,
                    moduleIndex,
                    lessonIndex,
                    title: `${course.title.en}: ${lesson.title}`,
                  })
                }
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  bookmarked
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                {bookmarked ? t.lesson.bookmarked : t.lesson.bookmark}
              </button>

              <button
                type="button"
                onClick={() => toggleLessonComplete(courseId, level, moduleIndex, lessonIndex)}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  completed
                    ? 'bg-teal-600 text-white'
                    : 'bg-blue-900 hover:bg-blue-800 text-white'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {completed ? t.lesson.completedBtn : t.lesson.markComplete}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      {flatLessons.length > 0 && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {course.title.en} · Module {moduleIndex}, Lesson {lessonIndex}
            </span>
            <span className="tabular-nums">{progressPct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-teal-600 transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
          <Loader2 className="w-9 h-9 animate-spin text-blue-900 dark:text-teal-400 mx-auto" />
          <p className="font-medium text-slate-700 dark:text-slate-300">{t.lesson.loadingLesson}</p>
        </div>
      )}

      {error && !loading && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-8 text-center space-y-3">
          <p className="text-sm text-red-800 dark:text-red-300">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            {t.lesson.retry}
          </button>
        </div>
      )}

      {!lesson && !loading && !error && draftMeta && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {draftMeta.title}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {t.lesson.draftStatus}
            </span>
          </div>
          {draftMeta.summary && (
            <p className="text-sm text-slate-600 dark:text-slate-300">{draftMeta.summary}</p>
          )}
          <div className="flex items-center gap-2 text-xs text-slate-500 pt-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-900 dark:text-teal-400" />
            <span>{t.lesson.loadingLesson}</span>
          </div>
        </div>
      )}

      {lesson && !loading && (
        <>
          {/* Lesson Title + PDF & Report Toolbar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                    {lesson.title}
                  </h1>
                  {lesson.verified ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {t.lesson.verifiedStatus}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {t.lesson.draftStatus}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t.lesson.aiNotice}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={pdfLoading !== null || !isOnline || !lesson.verified}
                  onClick={() => void handleDownloadPdf('notes')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  {pdfLoading === 'notes' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  {t.lesson.downloadNotesPdf}
                </button>

                <button
                  type="button"
                  disabled={pdfLoading !== null || !isOnline || !lesson.verified}
                  onClick={() => void handleDownloadPdf('slides')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  {pdfLoading === 'slides' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {t.lesson.downloadSlidesPdf}
                </button>

                {isOnline && lesson.verified && (
                  <button
                    type="button"
                    onClick={() => {
                      setReportResult(null);
                      setReportOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-red-700 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {t.lesson.reportMistake}
                  </button>
                )}
              </div>
            </div>

            {pdfError && <p className="text-xs text-red-600">{pdfError}</p>}

            {/* Mode Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
              {tabs.map(({ id, label, Icon, needsNet }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-900 text-white dark:bg-teal-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                    {!isOnline && needsNet && <WifiOff className="w-3 h-3 text-amber-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Tab Content */}
          {activeTab === 'read' && (
            <div className="space-y-6" style={{ fontSize: 'calc(1rem * var(--reading-scale))' }}>
              {lesson.softwareNote && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 px-4 py-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {lesson.softwareNote}
                </div>
              )}

              {/* Learning Goals */}
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h2 className="font-display font-bold text-lg text-blue-900 dark:text-teal-300">
                  {t.lesson.learningGoals}
                </h2>
                <ul className="space-y-2">
                  {lesson.learningGoals.map((goal, idx) => (
                    <li key={`${idx}-${goal}`} className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-1" />
                      <span>{goal}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Main Lesson Sections */}
              {lesson.sections.map((sec, idx) => (
                <section
                  key={sec.heading + idx}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                    {idx + 1}. {sec.heading}
                  </h2>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {sec.explanation}
                  </p>

                  {sec.example && (
                    <div className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/70 dark:bg-teal-950/30 p-4 space-y-1">
                      <div className="text-xs font-bold text-teal-800 dark:text-teal-300">
                        {t.lesson.exampleLabel}
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {sec.example}
                      </p>
                    </div>
                  )}

                  {sec.steps && sec.steps.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        {t.lesson.stepsLabel}
                      </div>
                      <ol className="space-y-2 list-decimal list-inside text-slate-700 dark:text-slate-300">
                        {sec.steps.map((st, sIdx) => (
                          <li key={sIdx} className="leading-relaxed">
                            {st}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </section>
              ))}

              {/* Language Items */}
              {lesson.languageItems && lesson.languageItems.length > 0 && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-lg text-blue-900 dark:text-teal-300">
                      {t.lesson.languageItemsTitle}
                    </h2>
                  </div>
                  {audioMsg && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">{audioMsg}</p>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {lesson.languageItems.map((item, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div
                            dir={course.isRtlLanguage ? 'rtl' : 'ltr'}
                            className="font-display text-lg font-bold text-slate-900 dark:text-white"
                          >
                            {item.script}
                          </div>
                          <div className="text-xs font-mono text-teal-700 dark:text-teal-300 mt-0.5">
                            {item.pronunciation}
                          </div>
                          <div className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                            {item.meaning}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setAudioMsg(null);
                              void playTextSpeech({
                                text: item.script,
                                langCode: course.targetLanguageCode || 'en',
                                langName: course.targetLanguageName || 'English',
                                rate: 1,
                                onError: () => setAudioMsg(t.lesson.listen.noVoiceWarning),
                              });
                            }}
                            className="inline-flex items-center justify-center gap-1 min-h-[36px] px-3 rounded-lg bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            {t.lesson.listen.playWord}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAudioMsg(null);
                              void playTextSpeech({
                                text: item.script,
                                langCode: course.targetLanguageCode || 'en',
                                langName: course.targetLanguageName || 'English',
                                rate: 0.72,
                                onError: () => setAudioMsg(t.lesson.listen.noVoiceWarning),
                              });
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-semibold cursor-pointer"
                          >
                            {t.lesson.listen.playSlow}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Diagram or Reference Table */}
              {lesson.diagramOrTable && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 overflow-x-auto">
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {lesson.diagramOrTable.caption}
                  </h2>
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-blue-900 text-white">
                        {lesson.diagramOrTable.headers.map((h, i) => (
                          <th key={i} className="text-left px-3.5 py-2.5 font-semibold border border-blue-800">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {lesson.diagramOrTable.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="odd:bg-slate-50 dark:odd:bg-slate-800/40">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="px-3.5 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {/* Difficult Words */}
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {t.lesson.difficultWordsTitle}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {lesson.difficultWords.map((dw, idx) => (
                    <div
                      key={`${idx}-${dw.word}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5"
                    >
                      <div className="font-bold text-sm text-blue-900 dark:text-teal-300">
                        {dw.word}
                      </div>
                      <div className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                        {dw.meaning}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Key Points & Practice Activity */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {t.lesson.keyPointsTitle}
                  </h2>
                  <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    {lesson.keyPoints.map((kp, idx) => (
                      <li key={`${idx}-${kp}`} className="flex items-start gap-2">
                        <span className="text-teal-600 font-bold">•</span>
                        <span>{kp}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-2xl border border-orange-200 dark:border-orange-900/50 bg-orange-50/70 dark:bg-orange-950/20 p-6 space-y-2">
                  <h2 className="font-display font-bold text-lg text-orange-900 dark:text-orange-300">
                    {t.lesson.practiceActivityTitle}
                  </h2>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {lesson.practiceActivity}
                  </p>
                </section>
              </div>
            </div>
          )}

          {activeTab === 'slides' && (
            <SlidesView
              lesson={lesson}
              courseTitle={course.title[lessonLang] || course.title.en}
              isRtlCourse={course.isRtlLanguage}
            />
          )}

          {activeTab === 'listen' && <ListenView course={course} lesson={lesson} />}

          {activeTab === 'quiz' && (
            !lesson.verified ? (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-8 text-center space-y-2">
                <Loader2 className="w-6 h-6 animate-spin text-amber-700 dark:text-amber-300 mx-auto" />
                <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                  {t.lesson.draftQuizBlocked}
                </p>
              </div>
            ) : (
              <QuizView lesson={lesson} offlineQuizPool={offlineQuizPool} />
            )
          )}

          {activeTab === 'flashcards' && <FlashcardsView lesson={lesson} />}

          {activeTab === 'practice' && showPracticalTab && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {t.practical.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {t.practical.subtitle}
                </p>
              </div>

              <div className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/70 dark:bg-teal-950/30 p-3 text-xs text-teal-800 dark:text-teal-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{t.practical.safetyNote}</span>
              </div>

              {!isOnline ? (
                <p className="text-sm text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <WifiOff className="w-4 h-4" />
                  {t.offline.onlineOnlyDesc}
                </p>
              ) : (
                <form onSubmit={handlePracticalSubmit} className="space-y-4">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.practical.chooseFile}
                    </span>
                    <div className="mt-1.5 flex items-center gap-3">
                      <label className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                        <Upload className="w-4 h-4" />
                        <span>{taskFileName || 'Choose File'}</span>
                        <input
                          type="file"
                          accept=".csv,.txt,.md,.json,.html,.css,.js,.py,.png,.jpg,.jpeg,.webp"
                          onChange={handlePracticalFile}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.practical.orPaste}
                    </label>
                    <textarea
                      rows={5}
                      maxLength={8000}
                      value={taskTextContent}
                      onChange={(e) => {
                        setTaskTextContent(e.target.value);
                        if (e.target.value) {
                          setTaskImageBase64(undefined);
                        }
                      }}
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
                    />
                  </div>

                  {taskError && <p className="text-xs text-red-600">{taskError}</p>}

                  <button
                    type="submit"
                    disabled={taskReviewing || (!taskTextContent.trim() && !taskImageBase64)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {taskReviewing && <Loader2 className="w-4 h-4 animate-spin" />}
                    {taskReviewing ? t.practical.reviewing : t.practical.submit}
                  </button>
                </form>
              )}

              {taskFeedback && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-5 space-y-4">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                    {taskFeedback.summary}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-bold text-teal-700 dark:text-teal-300">
                        {t.practical.strengths}
                      </h3>
                      <ul className="list-disc list-inside text-xs sm:text-sm space-y-1 text-slate-700 dark:text-slate-300">
                        {taskFeedback.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-bold text-orange-700 dark:text-orange-300">
                        {t.practical.improvements}
                      </h3>
                      <ul className="list-disc list-inside text-xs sm:text-sm space-y-1 text-slate-700 dark:text-slate-300">
                        {taskFeedback.improvements.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="text-xs sm:text-sm pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span className="font-bold text-blue-900 dark:text-teal-300">
                      {t.practical.nextStep}:{' '}
                    </span>
                    {taskFeedback.nextStep}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'speaking' && course.isLanguageCourse && (
            !isOnline ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
                <WifiOff className="w-8 h-8 text-amber-500 mx-auto" />
                <p className="text-sm text-slate-600 dark:text-slate-300">{t.offline.onlineOnlyDesc}</p>
              </div>
            ) : (
              <SpeakingView course={course} initialLevel={level} />
            )
          )}

          {/* Previous / Next Navigation */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={!prevItem}
              onClick={() => prevItem && onNavigateLesson(prevItem.moduleIndex, prevItem.lessonIndex)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {t.lesson.prevLesson}
            </button>

            <button
              type="button"
              disabled={!nextItem}
              onClick={() => nextItem && onNavigateLesson(nextItem.moduleIndex, nextItem.lessonIndex)}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
            >
              {t.lesson.nextLesson}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </>
      )}

      {/* Module Drawer */}
      {drawerOpen && outline && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 h-full overflow-y-auto p-5 space-y-4 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                {t.courseDetail.moduleOutline}
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4">
              {outline.modules.map((m) => (
                <div key={m.index} className="space-y-1.5">
                  <div className="text-xs font-bold text-teal-700 dark:text-teal-300">
                    Module {m.index}: {m.title}
                  </div>
                  {m.lessons.map((l) => {
                    const isCurr = m.index === moduleIndex && l.index === lessonIndex;
                    const done = isLessonCompleted(courseId, level, m.index, l.index);
                    return (
                      <button
                        key={l.index}
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onNavigateLesson(m.index, l.index);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-xl text-sm flex items-center justify-between gap-2 cursor-pointer ${
                          isCurr
                            ? 'bg-blue-900 text-white font-semibold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span className="truncate">{l.index}. {l.title}</span>
                        {done && <span className="text-xs shrink-0">✓</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Report a Mistake Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                {t.lesson.reportTitle}
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              required
              maxLength={300}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t.lesson.reportPlaceholder}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            {reportResult && (
              <p className="text-xs font-medium text-teal-700 dark:text-teal-300">
                {reportResult}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                {t.footer.close}
              </button>
              <button
                type="submit"
                disabled={reporting || !reportReason.trim()}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-blue-900 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {reporting && <Loader2 className="w-4 h-4 animate-spin" />}
                {reporting ? t.lesson.reportSubmitting : t.lesson.reportSubmit}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
