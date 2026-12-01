import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Flame,
  GraduationCap,
  Headphones,
  HelpCircle,
  MessageSquarePlus,
  Play,
  Sparkles,
  Star,
  Target,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useHub } from '../context/HubContext';
import { CATEGORIES, COURSES, getCategoryById, getCourseById } from '../data/courses';
import { EXAMS_CATALOG } from '../data/exams';
import { getT } from '../data/translations';
import { api } from '../services/api';
import { CourseLevel, ExamDefinition, TeacherProfileDoc } from '../types/hub';
import { CategoryIcon } from './CategoryIcon';
import { ExamPrepHomeSection } from './exams/ExamPrepHomeSection';
import { FindTeachersWidget } from './teachers/FindTeachersWidget';

interface HomePageProps {
  onStartLearning: () => void;
  onSelectCategory: (categoryId: string) => void;
  onOpenCourse: (courseId: string, level?: CourseLevel) => void;
  onResumeLesson: (courseId: string, level: CourseLevel, moduleIndex: number, lessonIndex: number) => void;
  onOpenVerify: () => void;
  onOpenTeachers: () => void;
  onRequestTeacher: (teacher: TeacherProfileDoc) => void;
  exams?: ExamDefinition[];
  onOpenExam: (examId: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onStartLearning,
  onSelectCategory,
  onOpenCourse,
  onResumeLesson,
  onOpenVerify,
  onOpenTeachers,
  onRequestTeacher,
  exams = EXAMS_CATALOG,
  onOpenExam,
}) => {
  const { state } = useHub();
  const { isSuspended } = useAuth();
  const t = getT('en');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [infoModal, setInfoModal] = useState<'about' | 'contact' | 'privacy' | 'terms' | 'faq' | 'feedback' | null>(null);

  // Feedback form state
  const [fbRating, setFbRating] = useState(5);
  const [fbCategory, setFbCategory] = useState('general');
  const [fbMessage, setFbMessage] = useState('');
  const [fbHoneypot, setFbHoneypot] = useState('');
  const [fbBusy, setFbBusy] = useState(false);
  const [fbStatus, setFbStatus] = useState<string | null>(null);

  const popularCourses = COURSES.filter((c) => c.popular);
  const howIcons = [BookOpen, Headphones, Sparkles, Award];

  // Step 6: Daily study stats
  const streakDays = state.streakDays || 0;
  const dailyGoal = state.dailyMinutesGoal || 10;
  const todayMinutes = state.todayMinutesStudied || 0;
  const goalPct = Math.min(100, Math.round((todayMinutes / dailyGoal) * 100));
  const dueReviseCount = state.wrongQuestions.filter(
    (w) => new Date(w.nextReviewAt).getTime() <= Date.now()
  ).length;
  const firstResume = state.enrolledCourses.find((e) => e.lastOpened);

  // Step 7: Recommended for you based on device activity
  const recommendedCourses = useMemo(() => {
    const enrolledIds = new Set(state.enrolledCourses.map((c) => c.courseId));
    const activeCats = new Set<string>();
    state.enrolledCourses.forEach((e) => {
      const c = getCourseById(e.courseId);
      if (c) activeCats.add(c.categoryId);
    });
    state.bookmarks.forEach((b) => {
      const c = getCourseById(b.courseId);
      if (c) activeCats.add(c.categoryId);
    });

    if (activeCats.size === 0) {
      return COURSES.filter((c) =>
        ['computer-basics', 'spoken-english', 'excel', 'web-design'].includes(c.id)
      ).slice(0, 4);
    }

    const sameCatUnenrolled = COURSES.filter(
      (c) => activeCats.has(c.categoryId) && !enrolledIds.has(c.id)
    );
    const filler = COURSES.filter(
      (c) => !enrolledIds.has(c.id) && !sameCatUnenrolled.some((s) => s.id === c.id)
    );
    return [...sameCatUnenrolled, ...filler].slice(0, 4);
  }, [state.enrolledCourses, state.bookmarks]);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbMessage.trim()) return;
    setFbBusy(true);
    setFbStatus(null);
    try {
      await api.submitFeedback({
        rating: fbRating,
        category: fbCategory,
        message: fbMessage.trim(),
        uiLang: 'en',
        website: fbHoneypot,
      });
      setFbStatus(t.feedback.thanks);
      setFbMessage('');
    } catch (err) {
      setFbStatus(err instanceof Error ? err.message : 'Could not send feedback.');
    } finally {
      setFbBusy(false);
    }
  };

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* 1. Hero Section */}
      <section className="pt-4 sm:pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <p className="text-xs sm:text-sm font-medium text-teal-700 dark:text-teal-300">
              {t.hero.freeBadge}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance] max-w-2xl">
              {t.hero.title}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {t.hero.subtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartLearning}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-base shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.hero.cta}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onStartLearning}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.hero.browseAll}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center justify-center min-h-[220px]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_learning_hub_1795936722467.jpg"
                  alt="Digital Learning Hub workspace illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="p-8 text-center bg-gradient-to-br from-blue-900 to-teal-700 text-white w-full h-full flex flex-col items-center justify-center">
                  <BookOpen className="w-12 h-12 mb-3 text-orange-300" />
                  <p className="font-display font-bold text-lg">{t.appName}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Step 14 & 15: Exam Preparation Directly Below Hero */}
      <ExamPrepHomeSection exams={exams} onOpenExam={onOpenExam} compact />

      {/* Step 6: 10-Minute Daily Study Plan, Streak & Badges */}
      <section aria-labelledby="daily-plan-heading">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 id="daily-plan-heading" className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-5 h-5 text-orange-600" />
                {t.studyPlan.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {dueReviseCount > 0
                  ? `${dueReviseCount} ${t.studyPlan.reviseDue}`
                  : firstResume
                  ? `${t.studyPlan.continueLesson}: ${firstResume.lastOpened?.title || ''}`
                  : t.studyPlan.exploreNew}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-xs font-bold tabular-nums">
                <Flame className="w-4 h-4" />
                {streakDays} {t.studyPlan.streakLabel}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (firstResume?.lastOpened) {
                    onResumeLesson(
                      firstResume.courseId,
                      firstResume.level,
                      firstResume.lastOpened.moduleIndex,
                      firstResume.lastOpened.lessonIndex
                    );
                  } else {
                    onStartLearning();
                  }
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {t.studyPlan.openPlan}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                {t.studyPlan.completedToday}: {todayMinutes} / {dailyGoal} {t.studyPlan.minutesUnit}
              </span>
              <span>{goalPct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-teal-600 transition-all"
                style={{ width: `${goalPct}%` }}
              />
            </div>
          </div>

          {state.earnedBadges && state.earnedBadges.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
                {t.studyPlan.badgesTitle}:
              </span>
              {state.earnedBadges.map((b) => {
                const label =
                  t.studyPlan.badges[b as keyof typeof t.studyPlan.badges] || b;
                return (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 text-xs font-semibold"
                  >
                    <Award className="w-3.5 h-3.5" />
                    {label}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2. Continue Learning (only shown after user has started a course) */}
      {state.enrolledCourses.length > 0 && (
        <section aria-labelledby="continue-heading">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 id="continue-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {t.home.continueLearning}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.enrolledCourses.slice(0, 3).map((enrolled) => {
              const course = getCourseById(enrolled.courseId);
              if (!course) return null;
              const cat = getCategoryById(course.categoryId);
              const completedInCourse = state.completedLessons.filter((k) =>
                k.startsWith(`${enrolled.courseId}:${enrolled.level}:`)
              ).length;

              return (
                <div
                  key={`${enrolled.courseId}-${enrolled.level}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-medium text-teal-700 dark:text-teal-300">
                      {cat?.name.en} · {t.courses.levels[enrolled.level]}
                    </div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-1">
                      {course.title.en}
                    </h3>
                    {enrolled.lastOpened?.title && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 truncate">
                        {enrolled.lastOpened.title}
                      </p>
                    )}
                    <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {completedInCourse} {t.courseDetail.lessonsLabel} {t.courseDetail.completed.toLowerCase()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (enrolled.lastOpened) {
                        onResumeLesson(
                          enrolled.courseId,
                          enrolled.level,
                          enrolled.lastOpened.moduleIndex,
                          enrolled.lastOpened.lessonIndex
                        );
                      } else {
                        onOpenCourse(enrolled.courseId, enrolled.level);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    {t.home.resumeCourse}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Step 7: Recommended For You */}
      <section aria-labelledby="recommended-heading">
        <div className="mb-4">
          <h2 id="recommended-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {t.studyPlan.recommendedTitle}
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {recommendedCourses.map((course) => {
            const cat = getCategoryById(course.categoryId);
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => onOpenCourse(course.id)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-700 dark:hover:border-teal-400 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-medium text-teal-700 dark:text-teal-300">
                    {cat?.name.en}
                  </div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white mt-1">
                    {course.title.en}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                    {course.shortDescription.en}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 dark:text-teal-300">
                  {t.courses.openCourse} <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Category Cards */}
      <section aria-labelledby="categories-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <h2 id="categories-heading" className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {t.home.categoriesTitle}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
              {t.home.categoriesSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onStartLearning}
            className="text-sm font-semibold text-blue-900 dark:text-teal-300 hover:underline self-start sm:self-auto whitespace-nowrap cursor-pointer"
          >
            {t.home.viewAll} →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {CATEGORIES.map((cat) => {
            const count = COURSES.filter((c) => c.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-700 dark:hover:border-teal-500 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-teal-300 flex items-center justify-center">
                    <CategoryIcon name={cat.iconName} className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {count} {t.home.coursesCount}
                  </span>
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {cat.name.en}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                    {cat.description.en}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Popular Courses */}
      <section aria-labelledby="popular-heading">
        <div className="mb-6">
          <h2 id="popular-heading" className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t.home.popularTitle}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
            {t.home.popularSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {popularCourses.map((course) => {
            const cat = getCategoryById(course.categoryId);
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => onOpenCourse(course.id)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-teal-600 dark:hover:border-teal-400 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-medium text-teal-700 dark:text-teal-300">
                    {cat?.name.en} · {course.estimatedHours} {t.courses.hours}
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-1.5">
                    {course.title.en}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">
                    {course.shortDescription.en}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-900 dark:text-teal-300">
                  {t.courses.openCourse}
                  <ArrowRight className="w-4 h-4" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Find a Teacher (Step 13: Public Browse, Filter & Request) */}
      <section aria-labelledby="teachers-spotlight-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-300">
              <GraduationCap className="w-4 h-4" />
              <span>18+ · Online Classes Only</span>
            </div>
            <h2 id="teachers-spotlight-heading" className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Find a Teacher
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              {t.teachers.sectionSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTeachers}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <GraduationCap className="w-4 h-4" />
            Teacher Connect &amp; My Classes
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <FindTeachersWidget
          compactHome
          canRequest={!isSuspended}
          onRequestTeacher={onRequestTeacher}
          onExploreAll={onOpenTeachers}
        />
      </section>

      {/* 5. How It Works */}
      <section
        aria-labelledby="how-heading"
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10"
      >
        <div className="max-w-2xl mb-8">
          <h2 id="how-heading" className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t.home.howItWorksTitle}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
            {t.home.howItWorksSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {t.home.steps.map((step, idx) => {
            const Icon = howIcons[idx] || CheckCircle2;
            return (
              <div key={step.title} className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                    0{idx + 1}
                  </span>
                </div>
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 pt-8 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-slate-600 dark:text-slate-400">
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-200">{t.appName}</p>
          <p className="text-xs mt-0.5">{t.founderCredit}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <button
            type="button"
            onClick={() => setInfoModal('about')}
            className="hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
          >
            {t.footer.about}
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('contact')}
            className="hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
          >
            {t.footer.contact}
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('privacy')}
            className="hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
          >
            {t.footer.privacy}
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('terms')}
            className="hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
          >
            {t.footer.terms}
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('faq')}
            className="inline-flex items-center gap-1 hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {t.footer.faq}
          </button>
          <button
            type="button"
            onClick={() => {
              setFbStatus(null);
              setInfoModal('feedback');
            }}
            className="inline-flex items-center gap-1 hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            {t.footer.feedback}
          </button>
          <button
            type="button"
            onClick={onOpenVerify}
            className="font-medium text-blue-900 dark:text-teal-300 hover:underline cursor-pointer"
          >
            {t.footer.verify}
          </button>
        </div>
      </footer>

      {/* Info, FAQ, Terms & Feedback Modals */}
      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {infoModal === 'faq'
                  ? t.faq.title
                  : infoModal === 'feedback'
                  ? t.feedback.title
                  : t.footer[infoModal]}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label={t.footer.close}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(infoModal === 'about' || infoModal === 'contact' || infoModal === 'privacy' || infoModal === 'terms') && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {infoModal === 'about'
                  ? t.footer.aboutBody
                  : infoModal === 'contact'
                  ? t.footer.contactBody
                  : infoModal === 'privacy'
                  ? t.footer.privacyBody
                  : t.footer.termsBody}
              </p>
            )}

            {infoModal === 'faq' && (
              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                {t.faq.items.map((item) => (
                  <div
                    key={item.q}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1"
                  >
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {item.q}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.a}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {infoModal === 'feedback' && (
              <form onSubmit={handleSubmitFeedback} className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">{t.feedback.subtitle}</p>
                {/* Hidden spam honeypot */}
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={fbHoneypot}
                  onChange={(e) => setFbHoneypot(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <div>
                  <label className="block text-xs font-semibold mb-1.5">{t.feedback.rating}</label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFbRating(star)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= fbRating
                              ? 'text-amber-500 fill-amber-500'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">{t.feedback.category}</label>
                  <select
                    value={fbCategory}
                    onChange={(e) => setFbCategory(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="general">General / App Experience</option>
                    <option value="courses">Courses & Lessons</option>
                    <option value="audio">Audio & Speaking</option>
                    <option value="jobs">Jobs & Network</option>
                    <option value="bug">Report a Bug</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">{t.feedback.message}</label>
                  <textarea
                    required
                    minLength={4}
                    maxLength={800}
                    rows={3}
                    value={fbMessage}
                    onChange={(e) => setFbMessage(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>

                {fbStatus && (
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">{fbStatus}</p>
                )}

                <button
                  type="submit"
                  disabled={fbBusy || fbMessage.trim().length < 4}
                  className="w-full min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {fbBusy ? t.common.loading : t.feedback.submit}
                </button>
              </form>
            )}

            {infoModal !== 'feedback' && (
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="w-full min-h-[44px] rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
              >
                {t.footer.close}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
