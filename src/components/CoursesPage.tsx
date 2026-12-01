import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock, GraduationCap, Search, X } from 'lucide-react';
import { CATEGORIES, COURSES, getCategoryById } from '../data/courses';
import { EXAMS_CATALOG } from '../data/exams';
import { getT } from '../data/translations';
import { CourseLevel, ExamDefinition } from '../types/hub';
import { scoreCourseSearch } from '../utils/search';
import { CategoryIcon } from './CategoryIcon';
import { ExamPrepHomeSection } from './exams/ExamPrepHomeSection';

interface CoursesPageProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: string;
  onCategoryChange: (catId: string) => void;
  selectedLevel: CourseLevel | 'all';
  onLevelChange: (level: CourseLevel | 'all') => void;
  onOpenCourse: (courseId: string, level?: CourseLevel) => void;
  onOpenTeachers?: () => void;
  exams?: ExamDefinition[];
  onOpenExam?: (examId: string) => void;
}

const PAGE_SIZE = 12;

export const CoursesPage: React.FC<CoursesPageProps> = ({
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  selectedLevel,
  onLevelChange,
  onOpenCourse,
  onOpenTeachers,
  exams = EXAMS_CATALOG,
  onOpenExam,
}) => {
  const t = getT('en');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [track, setTrack] = useState<'skills' | 'government' | 'entrance'>('skills');

  const govCount = exams.filter((e) => e.kind === 'government').length;
  const entranceCount = exams.filter((e) => e.kind === 'entrance').length;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedCategory, selectedLevel]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim();
    const list = COURSES.filter(
      (course) => selectedCategory === 'all' || course.categoryId === selectedCategory
    );
    if (!q) return list;
    return list
      .map((course) => ({ course, score: scoreCourseSearch(course, q) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.course);
  }, [searchQuery, selectedCategory]);

  const visibleCourses = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;
  const levels: (CourseLevel | 'all')[] = ['all', 'beginner', 'intermediate', 'advanced'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t.courses.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
            {t.courses.subtitle}
          </p>
        </div>

        {onOpenTeachers && (
          <button
            type="button"
            onClick={onOpenTeachers}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-blue-200 dark:border-teal-800 bg-blue-50/70 dark:bg-teal-950/30 text-blue-900 dark:text-teal-300 text-xs sm:text-sm font-semibold hover:bg-blue-100 dark:hover:bg-teal-900/40 self-start sm:self-auto cursor-pointer"
          >
            <GraduationCap className="w-4 h-4" />
            {t.teachers.exploreBtn}
          </button>
        )}
      </div>

      {/* Track Switcher: Skill Courses vs Government Jobs vs College Entrance */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 w-fit">
        <button
          type="button"
          onClick={() => setTrack('skills')}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            track === 'skills'
              ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          Skill Courses ({COURSES.length})
        </button>
        <button
          type="button"
          onClick={() => setTrack('government')}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            track === 'government'
              ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          Government Jobs ({govCount})
        </button>
        <button
          type="button"
          onClick={() => setTrack('entrance')}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            track === 'entrance'
              ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          College Entrance ({entranceCount})
        </button>
      </div>

      {track !== 'skills' && onOpenExam ? (
        <ExamPrepHomeSection
          key={track}
          exams={exams}
          onOpenExam={onOpenExam}
          initialKind={track}
          compact={false}
        />
      ) : (
        <>

      {/* Search & Level Filter Bar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.courses.searchPlaceholder}
            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto">
          {levels.map((lvl) => {
            const active = selectedLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onLevelChange(lvl)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.courses.levels[lvl]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => onCategoryChange('all')}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-blue-900 border-blue-900 text-white dark:bg-teal-600 dark:border-teal-600'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
          }`}
        >
          {t.courses.allCategories} ({COURSES.length})
        </button>
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onCategoryChange(cat.id)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-900 border-blue-900 text-white dark:bg-teal-600 dark:border-teal-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              <CategoryIcon name={cat.iconName} className="w-3.5 h-3.5" />
              {cat.name.en}
            </button>
          );
        })}
      </div>

      {/* Course Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            {t.courses.emptyTitle}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t.courses.emptyDesc}
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onCategoryChange('all');
              onLevelChange('all');
            }}
            className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
          >
            {t.courses.clearFilters}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleCourses.map((course) => {
              const cat = getCategoryById(course.categoryId);
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() =>
                    onOpenCourse(course.id, selectedLevel === 'all' ? 'beginner' : selectedLevel)
                  }
                  className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-700 dark:hover:border-teal-400 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-teal-700 dark:text-teal-300 truncate">
                        {cat?.name.en}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        {course.estimatedHours} {t.courses.hours}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-1.5">
                      {course.title.en}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">
                      {course.shortDescription.en}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {selectedLevel === 'all'
                        ? `${t.courses.levels.beginner} · ${t.courses.levels.intermediate} · ${t.courses.levels.advanced}`
                        : t.courses.levels[selectedLevel]}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-blue-900 dark:text-teal-300">
                      {t.courses.openCourse}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer tabular-nums"
              >
                Show More ({filtered.length - visibleCourses.length} remaining)
              </button>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
};
