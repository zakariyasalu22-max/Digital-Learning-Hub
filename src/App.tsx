import React, { Suspense, useEffect, useState } from 'react';
import { Loader2, Megaphone, WifiOff } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { HubProvider, useHub } from './context/HubContext';
import { getCourseById } from './data/courses';
import { EXAMS_CATALOG } from './data/exams';
import { getT } from './data/translations';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { api } from './services/api';
import {
  CourseLevel,
  CourseOutline,
  ExamDefinition,
  LessonContent,
  PublicHubConfig,
  TeacherProfileDoc,
} from './types/hub';
import { AuthModal } from './components/AuthModal';
import { CourseDetailPage } from './components/CourseDetailPage';
import { CoursesPage } from './components/CoursesPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamDisclaimerModal } from './components/exams/ExamDisclaimerModal';
import { HeaderNav, NavTab } from './components/HeaderNav';
import { HomePage } from './components/HomePage';
import { HubTutor } from './components/HubTutor';
import type { JobsHubTab } from './components/jobs/JobsNetworkPage';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MyLearningPage } from './components/MyLearningPage';
import { SettingsPage } from './components/SettingsPage';
import { WelcomeSplashModal } from './components/WelcomeSplashModal';

const LessonPage = React.lazy(() =>
  import('./components/LessonPage').then((m) => ({ default: m.LessonPage }))
);
const ExamView = React.lazy(() =>
  import('./components/ExamView').then((m) => ({ default: m.ExamView }))
);
const ExamDetailView = React.lazy(() =>
  import('./components/exams/ExamDetailView').then((m) => ({ default: m.ExamDetailView }))
);
const JobsNetworkPage = React.lazy(() =>
  import('./components/jobs/JobsNetworkPage').then((m) => ({ default: m.JobsNetworkPage }))
);
const AdminPage = React.lazy(() =>
  import('./components/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const VerifyPage = React.lazy(() =>
  import('./components/VerifyPage').then((m) => ({ default: m.VerifyPage }))
);

type ViewState =
  | { type: 'home' }
  | { type: 'courses' }
  | { type: 'jobs' }
  | { type: 'my-learning' }
  | { type: 'settings' }
  | { type: 'admin' }
  | { type: 'verify'; certId?: string }
  | { type: 'exam-detail'; examId: string }
  | { type: 'course-detail'; courseId: string; level: CourseLevel }
  | {
      type: 'lesson';
      courseId: string;
      level: CourseLevel;
      moduleIndex: number;
      lessonIndex: number;
      outline?: CourseOutline | null;
    }
  | {
      type: 'exam';
      courseId: string;
      level: CourseLevel;
      completedCount: number;
      totalCount: number;
      devBypass?: boolean;
    };

const HubShell: React.FC = () => {
  const { state, acceptExamDisclaimer } = useHub();
  const { user, account, needsOnboarding } = useAuth();
  const t = getT('en');
  const isOnline = useOnlineStatus();

  const [examsCatalog, setExamsCatalog] = useState<ExamDefinition[]>(EXAMS_CATALOG);
  const [disclaimerState, setDisclaimerState] = useState<{
    open: boolean;
    viewOnly: boolean;
    pendingExamId?: string;
  }>({ open: false, viewOnly: false });
  const [preselectedTeacher, setPreselectedTeacher] = useState<TeacherProfileDoc | null>(null);

  const [view, setView] = useState<ViewState>(() => {
    if (window.location.pathname === '/admin') {
      return { type: 'admin' };
    }
    const params = new URLSearchParams(window.location.search);
    const verifyParam = params.get('verify');
    if (verifyParam) {
      return { type: 'verify', certId: verifyParam };
    }
    const courseParam = params.get('course');
    if (courseParam && getCourseById(courseParam)) {
      return { type: 'course-detail', courseId: courseParam, level: 'beginner' };
    }
    return { type: 'home' };
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedLevel, setSelectedLevel] = useState<CourseLevel | 'all'>('all');
  const [activeLessonTitle, setActiveLessonTitle] = useState<string | undefined>(undefined);
  const [devTestMode, setDevTestMode] = useState(false);
  const [publicConfig, setPublicConfig] = useState<PublicHubConfig | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [jobsInitialTab, setJobsInitialTab] = useState<JobsHubTab>('jobs');

  const refreshPublicConfig = () => {
    api
      .getPublicConfig()
      .then((cfg) => setPublicConfig(cfg))
      .catch(() => {});
  };

  useEffect(() => {
    api
      .getHealth()
      .then((res) => setDevTestMode(Boolean(res.devTestMode)))
      .catch(() => {});
    api
      .getExamsCatalog()
      .then((res) => {
        if (res.exams?.length) setExamsCatalog(res.exams);
      })
      .catch(() => {});
    refreshPublicConfig();
  }, []);

  // Automatically open onboarding if signed in without basic account doc
  useEffect(() => {
    if (user && needsOnboarding && view.type !== 'admin') {
      setAuthModalOpen(true);
    }
  }, [user, needsOnboarding, view.type]);

  // Dynamic page <title> & <meta name="description"> for share links & SEO
  useEffect(() => {
    const metaDesc = document.querySelector('meta[name="description"]');
    if (view.type === 'course-detail' || view.type === 'lesson') {
      const c = getCourseById(view.courseId);
      if (c) {
        document.title = `${c.title.en} | ${t.appName}`;
        if (metaDesc) metaDesc.setAttribute('content', c.shortDescription.en);
        return;
      }
    }
    if (view.type === 'exam-detail') {
      const ex = examsCatalog.find((e) => e.id === view.examId);
      if (ex) {
        document.title = `${ex.shortName} Prep | ${t.appName}`;
        if (metaDesc) metaDesc.setAttribute('content', ex.overview);
        return;
      }
    }
    document.title = `${t.appName} — ${t.tagline}`;
    if (metaDesc) {
      metaDesc.setAttribute('content', t.hero.subtitle);
    }
  }, [view, t, examsCatalog]);

  const activeNavTab: NavTab =
    view.type === 'courses' ||
    view.type === 'course-detail' ||
    view.type === 'lesson' ||
    view.type === 'exam' ||
    view.type === 'exam-detail'
      ? 'courses'
      : view.type === 'jobs'
      ? 'jobs'
      : view.type === 'my-learning'
      ? 'my-learning'
      : view.type === 'settings'
      ? 'settings'
      : 'home';

  const navigateTopTab = (tab: NavTab) => {
    setActiveLessonTitle(undefined);
    if (window.location.pathname === '/admin') {
      window.history.pushState({}, '', '/');
    }
    if (tab === 'home') setView({ type: 'home' });
    if (tab === 'courses') setView({ type: 'courses' });
    if (tab === 'jobs') {
      setJobsInitialTab('jobs');
      setView({ type: 'jobs' });
    }
    if (tab === 'my-learning') setView({ type: 'my-learning' });
    if (tab === 'settings') setView({ type: 'settings' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTeachers = () => {
    setActiveLessonTitle(undefined);
    setJobsInitialTab('teachers');
    setView({ type: 'jobs' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestTeacherFromHome = (teacher: TeacherProfileDoc) => {
    if (!user || !account) {
      setPreselectedTeacher(teacher);
      setAuthModalOpen(true);
      return;
    }
    setPreselectedTeacher(teacher);
    setJobsInitialTab('teachers');
    setView({ type: 'jobs' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openExam = (examId: string) => {
    setActiveLessonTitle(undefined);
    if (state.examDisclaimerAcceptedAt) {
      setView({ type: 'exam-detail', examId });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setDisclaimerState({ open: true, viewOnly: false, pendingExamId: examId });
    }
  };

  const openCourse = (courseId: string, level: CourseLevel = 'beginner') => {
    setActiveLessonTitle(undefined);
    setView({ type: 'course-detail', courseId, level });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLesson = (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    outline?: CourseOutline | null
  ) => {
    setView({ type: 'lesson', courseId, level, moduleIndex, lessonIndex, outline });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tutorCourseId =
    view.type === 'course-detail' || view.type === 'lesson' || view.type === 'exam'
      ? view.courseId
      : undefined;
  const tutorLevel =
    view.type === 'course-detail' || view.type === 'lesson' || view.type === 'exam'
      ? view.level
      : undefined;

  const annText = publicConfig?.announcement.active ? publicConfig.announcement.en : '';
  const activeExamDef =
    view.type === 'exam-detail'
      ? examsCatalog.find((e) => e.id === view.examId) || EXAMS_CATALOG[0]
      : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <WelcomeSplashModal />
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <ExamDisclaimerModal
        open={disclaimerState.open}
        viewOnly={disclaimerState.viewOnly}
        onAccept={() => {
          acceptExamDisclaimer();
          const targetId = disclaimerState.pendingExamId;
          setDisclaimerState({ open: false, viewOnly: false });
          if (targetId) {
            setView({ type: 'exam-detail', examId: targetId });
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        onClose={() => setDisclaimerState({ open: false, viewOnly: false })}
      />

      <HeaderNav
        activeTab={activeNavTab}
        onNavigate={navigateTopTab}
        onSearchSubmit={(q) => {
          setSearchQuery(q);
          setSelectedCategory('all');
          setView({ type: 'courses' });
        }}
      />

      {annText && (
        <div className="bg-blue-900 text-white text-xs font-medium px-4 py-2 flex items-center justify-center gap-2 text-center">
          <Megaphone className="w-4 h-4 shrink-0 text-orange-300" />
          <span>{annText}</span>
        </div>
      )}

      {!isOnline && (
        <div className="bg-amber-600 text-white text-xs font-medium px-4 py-2 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.common.offlineBanner}</span>
        </div>
      )}

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
        <Suspense
          fallback={
            <div className="py-16 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-blue-900 dark:text-teal-300" />
              <span>{t.common.loading}</span>
            </div>
          }
        >
          {view.type === 'home' && (
            <HomePage
              onStartLearning={() => {
                setSelectedCategory('all');
                setView({ type: 'courses' });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSelectCategory={(catId) => {
                setSelectedCategory(catId);
                setSearchQuery('');
                setView({ type: 'courses' });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenCourse={openCourse}
              onResumeLesson={(cId, lvl, mIdx, lIdx) => openLesson(cId, lvl, mIdx, lIdx)}
              onOpenVerify={() => setView({ type: 'verify' })}
              onOpenTeachers={openTeachers}
              onRequestTeacher={handleRequestTeacherFromHome}
              exams={examsCatalog}
              onOpenExam={openExam}
            />
          )}

          {view.type === 'courses' && (
            <CoursesPage
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              selectedLevel={selectedLevel}
              onLevelChange={setSelectedLevel}
              onOpenCourse={openCourse}
              onOpenTeachers={openTeachers}
              exams={examsCatalog}
              onOpenExam={openExam}
            />
          )}

          {view.type === 'exam-detail' && activeExamDef && (
            <ExamDetailView
              exam={activeExamDef}
              onBack={() => setView({ type: 'home' })}
              onOpenDisclaimer={() => setDisclaimerState({ open: true, viewOnly: true })}
            />
          )}

          {view.type === 'jobs' && (
            <JobsNetworkPage
              initialSubTab={jobsInitialTab}
              initialRequestTeacher={preselectedTeacher}
              onClearInitialRequestTeacher={() => setPreselectedTeacher(null)}
              onOpenAuthModal={() => setAuthModalOpen(true)}
              onOpenCourse={openCourse}
            />
          )}

          {view.type === 'course-detail' && (
            <CourseDetailPage
              courseId={view.courseId}
              level={view.level}
              onLevelChange={(lvl) => setView({ type: 'course-detail', courseId: view.courseId, level: lvl })}
              onBack={() => setView({ type: 'courses' })}
              onOpenLesson={openLesson}
              devTestMode={devTestMode}
              onStartExam={(courseId, level, completedCount, totalCount, devBypass) =>
                setView({
                  type: 'exam',
                  courseId,
                  level,
                  completedCount,
                  totalCount,
                  devBypass,
                })
              }
            />
          )}

          {view.type === 'lesson' && (
            <LessonPage
              courseId={view.courseId}
              level={view.level}
              moduleIndex={view.moduleIndex}
              lessonIndex={view.lessonIndex}
              initialOutline={view.outline}
              onBackToCourse={() =>
                setView({ type: 'course-detail', courseId: view.courseId, level: view.level })
              }
              onNavigateLesson={(mIdx, lIdx) =>
                openLesson(view.courseId, view.level, mIdx, lIdx, view.outline)
              }
              onLessonLoaded={(les: LessonContent) => setActiveLessonTitle(les.title)}
            />
          )}

          {view.type === 'exam' && (
            <ExamView
              courseId={view.courseId}
              level={view.level}
              completedLessonCount={view.completedCount}
              totalLessonCount={view.totalCount}
              devTestMode={view.devBypass}
              onBackToCourse={() =>
                setView({ type: 'course-detail', courseId: view.courseId, level: view.level })
              }
              onOpenVerify={(certId) => setView({ type: 'verify', certId })}
            />
          )}

          {view.type === 'my-learning' && (
            <MyLearningPage
              onBrowseCourses={() => setView({ type: 'courses' })}
              onOpenCourse={openCourse}
              onOpenLesson={openLesson}
              onOpenVerifyCert={(certId) => setView({ type: 'verify', certId })}
            />
          )}

          {view.type === 'settings' && (
            <SettingsPage
              onOpenAuthModal={() => setAuthModalOpen(true)}
              onOpenAdmin={() => {
                window.history.pushState({}, '', '/admin');
                setView({ type: 'admin' });
              }}
            />
          )}

          {view.type === 'admin' && (
            <AdminPage
              onBackHome={() => navigateTopTab('home')}
              onAnnouncementChanged={refreshPublicConfig}
            />
          )}

          {view.type === 'verify' && (
            <VerifyPage initialCertId={view.certId} onBack={() => setView({ type: 'home' })} />
          )}
        </Suspense>
      </main>

      <MobileBottomNav activeTab={activeNavTab} onNavigate={navigateTopTab} />

      <HubTutor
        courseId={tutorCourseId}
        level={tutorLevel}
        moduleIndex={view.type === 'lesson' ? view.moduleIndex : undefined}
        lessonIndex={view.type === 'lesson' ? view.lessonIndex : undefined}
        lessonTitle={view.type === 'lesson' ? activeLessonTitle : undefined}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <HubProvider>
        <AuthProvider>
          <HubShell />
        </AuthProvider>
      </HubProvider>
    </ErrorBoundary>
  );
}
