import React from 'react';
import { Globe2 } from 'lucide-react';
import { useHub } from '../context/HubContext';

interface LessonLanguageSwitchProps {
  compact?: boolean;
}

export const LessonLanguageSwitch: React.FC<LessonLanguageSwitchProps> = ({ compact = false }) => {
  const { lessonLang, setLessonLang } = useHub();

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
        <Globe2 className="w-3.5 h-3.5 text-blue-900 dark:text-teal-300" />
        Lesson Language:
      </span>
      <div
        role="group"
        aria-label="Lesson Language"
        className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
      >
        <button
          type="button"
          onClick={() => setLessonLang('en')}
          className={`${
            compact ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[38px] px-3.5 text-xs sm:text-sm'
          } rounded-lg font-semibold transition-colors cursor-pointer ${
            lessonLang === 'en'
              ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          English
        </button>
        <button
          type="button"
          onClick={() => setLessonLang('ml')}
          className={`${
            compact ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[38px] px-3.5 text-xs sm:text-sm'
          } rounded-lg font-semibold transition-colors cursor-pointer ${
            lessonLang === 'ml'
              ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Malayalam
        </button>
      </div>
    </div>
  );
};
