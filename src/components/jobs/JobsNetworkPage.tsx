import React, { useEffect, useState } from 'react';
import { Briefcase, CalendarClock, GraduationCap, Lock, ShieldAlert, User, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getT } from '../../data/translations';
import { CourseLevel, TeacherProfileDoc } from '../../types/hub';
import { MyClassesView } from '../teachers/MyClassesView';
import { TeachersPortal } from '../teachers/TeachersPortal';
import { JobsTab } from './JobsTab';
import { NetworkTab } from './NetworkTab';
import { ProfileTab } from './ProfileTab';

export type JobsHubTab = 'jobs' | 'teachers' | 'classes' | 'network' | 'profile';

interface JobsNetworkPageProps {
  initialSubTab?: JobsHubTab;
  initialRequestTeacher?: TeacherProfileDoc | null;
  onClearInitialRequestTeacher?: () => void;
  onOpenAuthModal: () => void;
  onOpenCourse: (courseId: string, level?: CourseLevel) => void;
}

export const JobsNetworkPage: React.FC<JobsNetworkPageProps> = ({
  initialSubTab = 'jobs',
  initialRequestTeacher = null,
  onClearInitialRequestTeacher,
  onOpenAuthModal,
  onOpenCourse,
}) => {
  const { user, account, loading, isSuspended, suspensionReason } = useAuth();
  const t = getT('en');
  const [tab, setTab] = useState<JobsHubTab>(initialSubTab);

  useEffect(() => {
    setTab(initialSubTab);
  }, [initialSubTab]);

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">{t.common.loading}</div>
    );
  }

  if (!user || !account) {
    return (
      <div className="max-w-lg mx-auto my-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-teal-300 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {t.jobsNetwork.signInPromptTitle}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.jobsNetwork.signInPromptDesc}
        </p>
        <button
          type="button"
          onClick={onOpenAuthModal}
          className="min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
        >
          {t.jobsNetwork.signInBtn}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          {t.jobsNetwork.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
          {t.jobsNetwork.subtitle}
        </p>
      </div>

      {isSuspended && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 flex items-start gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <div>
            <div className="font-bold">Account Suspended</div>
            <p>{suspensionReason || 'Your account has been suspended by an administrator.'}</p>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setTab('jobs')}
          className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'jobs'
              ? 'bg-blue-900 text-white dark:bg-teal-600'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          {t.jobsNetwork.tabs.jobs}
        </button>

        <button
          type="button"
          onClick={() => setTab('teachers')}
          className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'teachers'
              ? 'bg-blue-900 text-white dark:bg-teal-600'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          {t.teachers.tabTeachers}
        </button>

        <button
          type="button"
          onClick={() => setTab('classes')}
          className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'classes'
              ? 'bg-blue-900 text-white dark:bg-teal-600'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <CalendarClock className="w-4 h-4" />
          {t.teachers.tabMyClasses}
        </button>

        <button
          type="button"
          onClick={() => setTab('network')}
          className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'network'
              ? 'bg-blue-900 text-white dark:bg-teal-600'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          {t.jobsNetwork.tabs.network}
        </button>

        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'profile'
              ? 'bg-blue-900 text-white dark:bg-teal-600'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <User className="w-4 h-4" />
          {t.jobsNetwork.tabs.profile}
        </button>
      </div>

      {tab === 'jobs' && <JobsTab onOpenCourse={onOpenCourse} />}
      {tab === 'teachers' && (
        <TeachersPortal
          initialRequestTeacher={initialRequestTeacher}
          onClearInitialRequestTeacher={onClearInitialRequestTeacher}
        />
      )}
      {tab === 'classes' && <MyClassesView />}
      {tab === 'network' && <NetworkTab />}
      {tab === 'profile' && <ProfileTab />}
    </div>
  );
};

