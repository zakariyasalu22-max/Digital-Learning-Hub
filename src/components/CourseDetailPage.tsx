import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { getCategoryById, getCourseById } from '../data/courses';
import { getT } from '../data/translations';
import { api } from '../services/api';
import { CourseLevel, CourseOutline, LevelTestQuestion } from '../types/hub';
import { saveQuickLesson } from '../utils/offlineStorage';
import { LessonLanguageSwitch } from './LessonLanguageSwitch';

interface CourseDetailPageProps {
  courseId: string;
  level: CourseLevel;
  onLevelChange: (level: CourseLevel) => void;
  onBack: () => void;
  onOpenLesson: (courseId: string, level: CourseLevel, moduleIndex: number, lessonIndex: number, outline: CourseOutline) => void;
  onStartExam: (courseId: string, level: CourseLevel, completedCount: number, totalCount: number, devBypass?: boolean) => void;
  devTestMode: boolean;
}

export const CourseDetailPage: React.FC<CourseDetailPageProps> = ({
  courseId,
  level,
  onLevelChange,
  onBack,
  onOpenLesson,
  onStartExam,
  devTestMode,
}) => {
  const {
    lessonLang,
    state,
    enrollCourse,
    isLessonCompleted,
    toggleBookmark,
    isBookmarked,
    saveLevelTestResult,
  } = useHub();
  const t = getT('en');
  const course = getCourseById(courseId);
  const category = course ? getCategoryById(course.categoryId) : undefined;

  const [outline, setOutline] = useState<CourseOutline | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  // Step 6: Optional 10-question placement level test
  const [levelTestOpen, setLevelTestOpen] = useState(false);
  const [levelQuestions, setLevelQuestions] = useState<LevelTestQuestion[]>([]);
  const [levelLoading, setLevelLoading] = useState(false);
  const [levelAnswers, setLevelAnswers] = useState<Record<string, string>>({});
  const [levelSubmitting, setLevelSubmitting] = useState(false);
  const [levelError, setLevelError] = useState<string | null>(null);
  const [levelResult, setLevelResult] = useState<{
    score: number;
    correctCount: number;
    total: number;
    recommendedLevel: CourseLevel;
  } | null>(null);

  const loadOutline = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getOutline(courseId, level, lessonLang);
      setOutline(res.outline);
      api
        .prefetchCachedLessons(courseId, level, 0, 0, lessonLang)
        .then((pref) => Promise.all((pref.lessons || []).map((l) => saveQuickLesson(l))))
        .catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : t.courseDetail.retryOutline);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOutline();
  }, [courseId, level, lessonLang]);

  if (!course) {
    return null;
  }

  const isStarted = state.enrolledCourses.some(
    (c) => c.courseId === course.id && c.level === level
  );
  const bookmarked = isBookmarked(course.id, level);
  const savedLevelRec = state.levelTestResults?.[course.id];

  const totalLessons = outline
    ? outline.modules.reduce((acc, m) => acc + m.lessons.length, 0)
    : 0;
  const completedLessonsCount = outline
    ? outline.modules.reduce(
        (acc, m) =>
          acc +
          m.lessons.filter((l) => isLessonCompleted(course.id, level, m.index, l.index)).length,
        0
      )
    : 0;
  const allCompleted = totalLessons > 0 && completedLessonsCount >= totalLessons;
  const progressPercent = totalLessons > 0 ? Math.round((completedLessonsCount / totalLessons) * 100) : 0;

  const handleStartCourse = () => {
    enrollCourse(course.id, level);
    if (outline && outline.modules[0]?.lessons[0]) {
      const enrolled = state.enrolledCourses.find((c) => c.courseId === course.id && c.level === level);
      const targetMod = enrolled?.lastOpened?.moduleIndex || outline.modules[0].index;
      const targetLes = enrolled?.lastOpened?.lessonIndex || outline.modules[0].lessons[0].index;
      onOpenLesson(course.id, level, targetMod, targetLes, outline);
    } else if (!loading && error) {
      void loadOutline();
    }
  };

  const handleShareCourse = async () => {
    const shareUrl = `${window.location.origin}/?course=${encodeURIComponent(course.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${course.title.en} | ${t.appName}`,
          text: course.shortDescription.en,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2200);
  };

  const openLevelTest = async () => {
    setLevelTestOpen(true);
    setLevelError(null);
    setLevelResult(null);
    setLevelAnswers({});
    setLevelLoading(true);
    try {
      const res = await api.startLevelTest(course.id, lessonLang);
      setLevelQuestions(res.questions);
    } catch (err) {
      setLevelError(err instanceof Error ? err.message : 'Could not load level test.');
    } finally {
      setLevelLoading(false);
    }
  };

  const submitLevelTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLevelSubmitting(true);
    setLevelError(null);
    try {
      const res = await api.submitLevelTest(course.id, lessonLang, levelAnswers);
      setLevelResult(res);
      saveLevelTestResult(course.id, res.recommendedLevel, res.score);
    } catch (err) {
      setLevelError(err instanceof Error ? err.message : 'Could not evaluate level test.');
    } finally {
      setLevelSubmitting(false);
    }
  };

  const levels: CourseLevel[] = ['beginner', 'intermediate', 'advanced'];

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.courseDetail.backToCourses}
      </button>

      {/* Course Overview Card */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="text-xs sm:text-sm font-medium text-teal-700 dark:text-teal-300">
              {category?.name.en} · {course.estimatedHours} {t.courseDetail.hoursUnit}
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              {course.title.en}
            </h1>
            {lessonLang === 'ml' && (
              <p className="text-sm font-semibold text-blue-900 dark:text-teal-300">
                {course.title.ml}
              </p>
            )}
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {lessonLang === 'ml' ? course.shortDescription.ml : course.shortDescription.en}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleShareCourse()}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copiedShare ? <Check className="w-4 h-4 text-teal-600" /> : <Share2 className="w-4 h-4" />}
              {copiedShare ? t.jobsNetwork.linkCopied : t.jobsNetwork.shareCourse}
            </button>

            <button
              type="button"
              onClick={() =>
                toggleBookmark({
                  courseId: course.id,
                  level,
                  title: `${course.title.en} (${t.courses.levels[level]})`,
                })
              }
              className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                bookmarked
                  ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              {bookmarked ? t.courseDetail.bookmarked : t.courseDetail.bookmarkCourse}
            </button>

            <button
              type="button"
              onClick={handleStartCourse}
              disabled={loading}
              className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {isStarted ? t.courseDetail.continueCourse : t.courseDetail.startCourse}
            </button>
          </div>
        </div>

        {/* Level Selector + Optional Placement Level Test */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.courseDetail.selectLevel}:
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {levels.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onLevelChange(lvl)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    level === lvl
                      ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.courses.levels[lvl]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void openLevelTest()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-blue-200 dark:border-teal-800 bg-blue-50/70 dark:bg-teal-950/30 text-blue-900 dark:text-teal-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-teal-900/40 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {t.levelTest.button}
              {savedLevelRec && ` (${t.courses.levels[savedLevelRec.recommendedLevel]})`}
            </button>

            <LessonLanguageSwitch compact />
          </div>

          {totalLessons > 0 && (
            <div className="flex items-center gap-3">
              <div className="w-32 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                {completedLessonsCount}/{totalLessons} ({progressPercent}%)
              </span>
            </div>
          )}
        </div>

        {/* What You Will Learn */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white mb-3">
            {t.courseDetail.whatYouWillLearn}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {course.whatYouWillLearn[lessonLang].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Module Outline */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {t.courseDetail.moduleOutline}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {t.courseDetail.minEach}
          </span>
        </div>

        {loading && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-blue-800 dark:text-teal-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {t.courseDetail.loadingOutline}
            </p>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-6 text-center space-y-3">
            <p className="text-sm text-red-800 dark:text-red-300">{error}</p>
            <button
              type="button"
              onClick={loadOutline}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              {t.courseDetail.retryOutline}
            </button>
          </div>
        )}

        {outline && !loading && (
          <div className="space-y-4">
            {outline.modules.map((mod) => (
              <div
                key={mod.index}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
              >
                <div className="p-5 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                    Module {mod.index} · {mod.lessons.length} {t.courseDetail.lessonsLabel}
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-0.5">
                    {mod.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    {mod.description}
                  </p>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {mod.lessons.map((les) => {
                    const done = isLessonCompleted(course.id, level, mod.index, les.index);
                    return (
                      <button
                        key={les.index}
                        type="button"
                        onClick={() => {
                          enrollCourse(course.id, level);
                          onOpenLesson(course.id, level, mod.index, les.index, outline);
                        }}
                        className="w-full text-left px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-4 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 tabular-nums ${
                              done
                                ? 'bg-teal-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {done ? '✓' : les.index}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                              {les.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                              {les.summary}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <Clock className="w-3.5 h-3.5" />
                            {les.estimatedMinutes}m
                          </span>
                          <span className="text-xs font-semibold text-blue-900 dark:text-teal-300">
                            {done ? t.courseDetail.completed : t.courseDetail.openLesson} →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Final Level Exam & Certificate Card */}
      {outline && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-blue-900 dark:text-teal-300">
              <Award className="w-5 h-5" />
              {t.courseDetail.finalExamCardTitle}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {allCompleted ? t.courseDetail.finalExamReady : t.courseDetail.finalExamUnlockHint}
            </p>
            {devTestMode && !allCompleted && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {t.courseDetail.devTestModeBanner}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {allCompleted ? (
              <button
                type="button"
                onClick={() => onStartExam(course.id, level, completedLessonsCount, totalLessons)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
              >
                {state.activeExamSessionId ? t.courseDetail.resumeFinalExam : t.courseDetail.startFinalExam}
              </button>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold tabular-nums">
                  <Lock className="w-3.5 h-3.5" />
                  {completedLessonsCount}/{totalLessons}
                </span>
                {devTestMode && (
                  <button
                    type="button"
                    onClick={() =>
                      onStartExam(course.id, level, completedLessonsCount, totalLessons, true)
                    }
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-amber-400 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                  >
                    {t.courseDetail.devUnlockExamBtn}
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Optional 10-Question Placement Level Test Modal */}
      {levelTestOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5 my-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t.levelTest.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {t.levelTest.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLevelTestOpen(false)}
                aria-label={t.footer.close}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {levelLoading && (
              <div className="py-10 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin text-blue-900 dark:text-teal-300 mx-auto" />
                <p className="text-xs text-slate-500">{t.common.loading}</p>
              </div>
            )}

            {levelError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                {levelError}
              </div>
            )}

            {!levelLoading && !levelResult && levelQuestions.length > 0 && (
              <form onSubmit={submitLevelTest} className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                {levelQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {idx + 1}. {q.prompt}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => (
                        <label
                          key={opt}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                            levelAnswers[q.id] === opt
                              ? 'border-blue-800 bg-blue-50 dark:border-teal-400 dark:bg-teal-950/40 font-semibold'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`lt-${q.id}`}
                            value={opt}
                            checked={levelAnswers[q.id] === opt}
                            onChange={() =>
                              setLevelAnswers((prev) => ({ ...prev, [q.id]: opt }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={levelSubmitting || Object.keys(levelAnswers).length < levelQuestions.length}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    {levelSubmitting ? t.common.loading : t.levelTest.submit}
                  </button>
                </div>
              </form>
            )}

            {levelResult && (
              <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-6 text-center space-y-3">
                <div className="text-xs font-semibold text-teal-800 dark:text-teal-300 uppercase">
                  {t.levelTest.resultTitle}
                </div>
                <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  {t.courses.levels[levelResult.recommendedLevel]}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                  {levelResult.correctCount} / {levelResult.total} ({levelResult.score}%)
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onLevelChange(levelResult.recommendedLevel);
                      setLevelTestOpen(false);
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.levelTest.applyLevel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void openLevelTest()}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
                  >
                    {t.levelTest.retake}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
