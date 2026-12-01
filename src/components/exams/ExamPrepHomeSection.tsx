import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  GraduationCap,
  Search,
} from 'lucide-react';
import { EXAM_AFFILIATION_NOTICE, EXAM_CATEGORIES } from '../../data/exams';
import { ExamCategoryId, ExamDefinition, ExamKind } from '../../types/hub';

interface ExamPrepHomeSectionProps {
  exams: ExamDefinition[];
  onOpenExam: (examId: string) => void;
  initialKind?: ExamKind;
  compact?: boolean;
}

export const ExamPrepHomeSection: React.FC<ExamPrepHomeSectionProps> = ({
  exams,
  onOpenExam,
  initialKind = 'government',
  compact = true,
}) => {
  const [kind, setKind] = useState<ExamKind>(initialKind);
  const [govCat, setGovCat] = useState<'all' | ExamCategoryId>('all');
  const [searchQ, setSearchQ] = useState('');
  const [showAll, setShowAll] = useState(!compact);

  const govCategories = useMemo(
    () => EXAM_CATEGORIES.filter((c) => c.kind === 'government'),
    []
  );

  const govCount = useMemo(() => exams.filter((e) => e.kind === 'government').length, [exams]);
  const entranceCount = useMemo(() => exams.filter((e) => e.kind === 'entrance').length, [exams]);

  const filteredExams = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return exams.filter((e) => {
      if (e.kind !== kind) return false;
      if (kind === 'government' && govCat !== 'all' && e.categoryId !== govCat) return false;
      if (q) {
        const hay = `${e.name} ${e.shortName} ${e.conductingBody} ${e.overview}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [exams, kind, govCat, searchQ]);

  const displayedExams = showAll ? filteredExams : filteredExams.slice(0, 6);

  return (
    <section
      aria-labelledby="exam-prep-heading"
      className="space-y-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
            <Award className="w-4 h-4" />
            Free AI Exam Prep
          </div>
          <h2
            id="exam-prep-heading"
            className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"
          >
            Exam Preparation
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Structured syllabi, bilingual English &amp; Malayalam study notes, audio lessons, daily current affairs, and timed mock tests.
          </p>
        </div>

        {/* Main Kind Tabs: Government Jobs | College Entrance */}
        <div className="flex flex-wrap sm:inline-flex w-full sm:w-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              setKind('government');
              setShowAll(!compact);
            }}
            className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer ${
              kind === 'government'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:text-blue-900'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            Government Jobs ({govCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setKind('entrance');
              setShowAll(true);
            }}
            className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer ${
              kind === 'entrance'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:text-blue-900'
            }`}
          >
            <GraduationCap className="w-4 h-4 shrink-0" />
            College Entrance ({entranceCount})
          </button>
        </div>
      </div>

      {/* Exact Mandatory Non-Affiliation Notice */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span className="font-medium">{EXAM_AFFILIATION_NOTICE}</span>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        {kind === 'government' ? (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGovCat('all')}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                govCat === 'all'
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              All ({govCount})
            </button>
            {govCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setGovCat(cat.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                  govCat === cat.id
                    ? 'bg-teal-700 text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Medical, Engineering, Law &amp; Central University Admissions (NCERT &amp; Board-aligned)
          </p>
        )}

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search exams..."
            aria-label="Search exams"
            className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Exam Cards Grid */}
      {displayedExams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
          No exams match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedExams.map((exam) => (
            <div
              key={exam.id}
              onClick={() => onOpenExam(exam.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenExam(exam.id);
                }
              }}
              className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-blue-900 dark:hover:border-teal-400 p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-teal-700 dark:text-teal-300 uppercase tracking-wide">
                    {EXAM_CATEGORIES.find((c) => c.id === exam.categoryId)?.name || exam.categoryId}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
                    <Calendar className="w-3 h-3" />
                    Last checked: {exam.lastCheckedDate}
                  </span>
                </div>

                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white group-hover:text-blue-900 dark:group-hover:text-teal-300">
                  {exam.shortName}
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                  {exam.conductingBody}
                </p>

                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                  {exam.overview}
                </p>

                <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums pt-1">
                  {exam.totalMarks} marks · {exam.durationMinutes} mins ·{' '}
                  {exam.syllabusStatus === 'verified'
                    ? `${exam.subjects.length} subjects`
                    : 'Syllabus: Not yet available'}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between text-xs font-semibold text-blue-900 dark:text-teal-300">
                <span>Open Exam Prep</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      )}

      {filteredExams.length > 6 && (
        <div className="text-center pt-1">
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="min-h-[40px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {showAll
              ? 'Show Fewer Exams'
              : `Show All ${filteredExams.length} Exams`}
          </button>
        </div>
      )}
    </section>
  );
};
