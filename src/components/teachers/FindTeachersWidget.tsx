import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  CalendarClock,
  Flag,
  Loader2,
  Search,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { getT } from '../../data/translations';
import { db } from '../../firebase';
import { TeacherProfileDoc } from '../../types/hub';

export const SUBJECT_PRESETS = [
  'All Subjects',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Malayalam',
  'Hindi',
  'Social Science',
  'Accountancy',
  'Economics',
  'Computer Science',
  'Python',
  'Excel',
  'Spoken English',
  'Web Design',
  'Digital Marketing',
];

export const CLASS_LEVEL_OPTIONS = [
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'College',
  'Adult',
];

export const SYLLABUS_OPTIONS = ['State', 'CBSE', 'ICSE', 'Other'];

export const TIMING_SLOT_OPTIONS: Array<'Morning' | 'Afternoon' | 'Evening' | 'Weekend' | 'Flexible'> = [
  'Morning',
  'Afternoon',
  'Evening',
  'Weekend',
  'Flexible',
];

interface FindTeachersWidgetProps {
  teachers?: TeacherProfileDoc[];
  loadingExternal?: boolean;
  compactHome?: boolean;
  blockedUids?: Set<string>;
  currentUserUid?: string;
  canRequest?: boolean;
  onRequestTeacher: (teacher: TeacherProfileDoc) => void;
  onOpenReviews?: (teacher: TeacherProfileDoc) => void;
  onReportTeacher?: (teacher: TeacherProfileDoc) => void;
  onBlockTeacher?: (uid: string) => void;
  onExploreAll?: () => void;
}

export const FindTeachersWidget: React.FC<FindTeachersWidgetProps> = ({
  teachers: externalTeachers,
  loadingExternal,
  compactHome = false,
  blockedUids,
  currentUserUid,
  canRequest = true,
  onRequestTeacher,
  onOpenReviews,
  onReportTeacher,
  onBlockTeacher,
  onExploreAll,
}) => {
  const t = getT('en');
  const [internalTeachers, setInternalTeachers] = useState<TeacherProfileDoc[]>([]);
  const [loadingInternal, setLoadingInternal] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [syllabusFilter, setSyllabusFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [feeFilter, setFeeFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [minFee, setMinFee] = useState('');
  const [maxFee, setMaxFee] = useState('');
  const [timingFilter, setTimingFilter] = useState('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [visibleCount, setVisibleCount] = useState(compactHome ? 6 : 12);

  useEffect(() => {
    if (externalTeachers !== undefined) return;
    let cancelled = false;
    setLoadingInternal(true);
    getDocs(query(collection(db, 'teacherProfiles'), where('approvalStatus', '==', 'approved'), limit(80)))
      .then((snap) => {
        if (!cancelled) {
          setInternalTeachers(snap.docs.map((d) => d.data() as TeacherProfileDoc));
        }
      })
      .catch(() => {
        if (!cancelled) setInternalTeachers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingInternal(false);
      });
    return () => {
      cancelled = true;
    };
  }, [externalTeachers]);

  const teachers = externalTeachers !== undefined ? externalTeachers : internalTeachers;
  const loading = externalTeachers !== undefined ? Boolean(loadingExternal) : loadingInternal;

  const subjectOptions = useMemo(() => {
    const set = new Set<string>(SUBJECT_PRESETS);
    teachers.forEach((tc) => tc.subjects.forEach((s) => set.add(s)));
    return Array.from(set);
  }, [teachers]);

  const languageOptions = useMemo(() => {
    const set = new Set<string>(['English', 'Malayalam', 'Hindi']);
    teachers.forEach((tc) => tc.languagesTaught.forEach((l) => set.add(l)));
    return Array.from(set).sort();
  }, [teachers]);

  const rankedTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minFeeNum = minFee.trim() !== '' && Number.isFinite(Number(minFee)) ? Number(minFee) : null;
    const maxFeeNum = maxFee.trim() !== '' && Number.isFinite(Number(maxFee)) ? Number(maxFee) : null;

    const filtered = teachers.filter((tc) => {
      if (blockedUids?.has(tc.uid)) return false;
      if (subjectFilter !== 'all') {
        const hasExact = tc.subjects.some((s) => s.toLowerCase() === subjectFilter.toLowerCase());
        const hasAllSubjects = tc.subjects.some((s) => s.toLowerCase() === 'all subjects');
        if (!hasExact && !hasAllSubjects) return false;
      }
      if (classFilter !== 'all') {
        if (!tc.classesTaught?.includes(classFilter)) return false;
      }
      if (syllabusFilter !== 'all') {
        if (!tc.syllabi?.includes(syllabusFilter)) return false;
      }
      if (languageFilter !== 'all') {
        if (!tc.languagesTaught.some((l) => l.toLowerCase() === languageFilter.toLowerCase())) return false;
      }
      if (feeFilter === 'free' && !tc.isFree) return false;
      if (feeFilter === 'paid' && tc.isFree) return false;

      const numericFee = tc.isFree ? 0 : typeof tc.feeAmount === 'number' ? tc.feeAmount : null;
      if (minFeeNum !== null) {
        if (numericFee === null || numericFee < minFeeNum) return false;
      }
      if (maxFeeNum !== null) {
        if (numericFee === null || numericFee > maxFeeNum) return false;
      }

      if (timingFilter !== 'all') {
        if ((tc.timingSlot || 'Flexible') !== timingFilter) return false;
      }
      if (minRating > 0 && tc.ratingAverage < minRating) return false;

      if (q) {
        const hay = `${tc.fullName} ${tc.headline} ${tc.subjects.join(' ')} ${(tc.classesTaught || []).join(' ')} ${(tc.syllabi || []).join(' ')} ${tc.languagesTaught.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Best-match ranking: verified + exact subject + query hit + rating
    return [...filtered].sort((a, b) => {
      const score = (tc: TeacherProfileDoc) => {
        let s = 0;
        if (tc.verifiedBadge) s += 4;
        if (subjectFilter !== 'all' && tc.subjects.some((x) => x.toLowerCase() === subjectFilter.toLowerCase())) {
          s += 3;
        }
        if (q && tc.fullName.toLowerCase().includes(q)) s += 2;
        if (q && tc.subjects.some((x) => x.toLowerCase().includes(q))) s += 2;
        s += tc.ratingAverage * 0.6 + Math.min(tc.ratingCount, 10) * 0.12;
        return s;
      };
      return score(b) - score(a);
    });
  }, [
    teachers,
    blockedUids,
    subjectFilter,
    classFilter,
    syllabusFilter,
    languageFilter,
    feeFilter,
    minFee,
    maxFee,
    timingFilter,
    minRating,
    searchQuery,
  ]);

  const visibleTeachers = rankedTeachers.slice(0, visibleCount);

  return (
    <div className="space-y-4">
      {/* Mandatory verbatim safety warning */}
      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs sm:text-sm text-amber-950 dark:text-amber-200 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
        <span className="font-medium">{t.teachers.safetyBanner}</span>
      </div>

      {/* Filters Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleCount(compactHome ? 6 : 12);
            }}
            placeholder={t.teachers.searchPlaceholder}
            aria-label="Search teachers"
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => {
            setSubjectFilter(e.target.value);
            setVisibleCount(compactHome ? 6 : 12);
          }}
          aria-label="Filter by subject"
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">Subject: Any</option>
          {subjectOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setVisibleCount(compactHome ? 6 : 12);
          }}
          aria-label="Filter by class or level"
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">Class / Level: Any</option>
          {CLASS_LEVEL_OPTIONS.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={syllabusFilter}
          onChange={(e) => {
            setSyllabusFilter(e.target.value);
            setVisibleCount(compactHome ? 6 : 12);
          }}
          aria-label="Filter by syllabus"
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">Syllabus: Any</option>
          {SYLLABUS_OPTIONS.map((sy) => (
            <option key={sy} value={sy}>{sy}</option>
          ))}
        </select>

        <select
          value={languageFilter}
          onChange={(e) => {
            setLanguageFilter(e.target.value);
            setVisibleCount(compactHome ? 6 : 12);
          }}
          aria-label="Filter by language"
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">{t.teachers.allLanguages}</option>
          {languageOptions.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>

        <select
          value={feeFilter}
          onChange={(e) => {
            setFeeFilter(e.target.value as 'all' | 'free' | 'paid');
            setVisibleCount(compactHome ? 6 : 12);
          }}
          aria-label="Filter by fee"
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">Fee: All</option>
          <option value="free">Free</option>
          <option value="paid">Paid</option>
        </select>

        <select
          value={timingFilter}
          onChange={(e) => {
            setTimingFilter(e.target.value);
            setVisibleCount(compactHome ? 6 : 12);
          }}
          aria-label="Filter by timing"
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">Timing: Any</option>
          {TIMING_SLOT_OPTIONS.map((slot) => (
            <option key={slot} value={slot}>{slot}</option>
          ))}
        </select>
      </div>

      {/* Fee Range & Min Rating Row */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-600 dark:text-slate-300 font-medium">Fee range (₹):</span>
          <input
            type="number"
            min={0}
            value={minFee}
            onChange={(e) => setMinFee(e.target.value)}
            placeholder="Min"
            className="w-20 min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <span className="text-slate-400">–</span>
          <input
            type="number"
            min={0}
            value={maxFee}
            onChange={(e) => setMaxFee(e.target.value)}
            placeholder="Max"
            className="w-20 min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>

        <select
          value={minRating}
          onChange={(e) => setMinRating(Number(e.target.value))}
          aria-label="Filter by minimum rating"
          className="min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value={0}>{t.teachers.minRating}</option>
          <option value={3}>3.0+ ★</option>
          <option value={4}>4.0+ ★</option>
        </select>

        {(searchQuery || subjectFilter !== 'all' || classFilter !== 'all' || syllabusFilter !== 'all' || languageFilter !== 'all' || feeFilter !== 'all' || minFee || maxFee || timingFilter !== 'all' || minRating > 0) && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSubjectFilter('all');
              setClassFilter('all');
              setSyllabusFilter('all');
              setLanguageFilter('all');
              setFeeFilter('all');
              setMinFee('');
              setMaxFee('');
              setTimingFilter('all');
              setMinRating(0);
            }}
            className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Directory Grid */}
      {loading ? (
        <div className="py-10 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-900 dark:text-teal-300 mx-auto" />
        </div>
      ) : visibleTeachers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 text-center text-sm text-slate-500">
          {t.teachers.noTeachersFound}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleTeachers.map((tc) => (
              <article
                key={tc.uid}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    {tc.photoDataUrl ? (
                      <img
                        src={tc.photoDataUrl}
                        alt={tc.fullName}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-teal-300 font-display font-bold text-lg flex items-center justify-center shrink-0">
                        {tc.fullName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                          {tc.fullName}
                        </h3>
                        {tc.verifiedBadge && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {tc.headline}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Subjects:</span>{' '}
                      {tc.subjects.join(' · ')}
                    </div>
                    {tc.classesTaught && tc.classesTaught.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">Classes:</span>{' '}
                        {tc.classesTaught.join(' · ')}
                        {tc.syllabi && tc.syllabi.length > 0 ? ` (${tc.syllabi.join(', ')})` : ''}
                      </div>
                    )}
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Languages:</span>{' '}
                      {tc.languagesTaught.join(' · ')}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums text-slate-500 dark:text-slate-400">
                      <span>{tc.experienceYears} yrs exp</span>
                      <span>·</span>
                      <span>{tc.classType === 'both' ? '1-on-1 & Group' : tc.classType === 'group' ? 'Group' : '1-on-1'}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {tc.isFree ? t.teachers.freeFee : tc.feeDisplay}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {tc.timingSlot ? `${tc.timingSlot} · ` : ''}
                        {tc.availableDays.join(', ')} · {tc.availableTimeRange} ({tc.timezone})
                      </span>
                    </div>
                    {tc.qualifications.length > 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        <Award className="w-3 h-3 inline mr-1" />
                        {tc.qualifications.join(', ')} ·{' '}
                        <span className="italic">
                          {tc.qualificationsVerificationStatus === 'verified'
                            ? t.teachers.verifiedBadge
                            : t.teachers.selfDeclaredBadge}
                        </span>
                      </div>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-0.5">
                      {tc.experienceSummary}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    {onOpenReviews ? (
                      <button
                        type="button"
                        onClick={() => onOpenReviews(tc)}
                        className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-blue-900 font-semibold tabular-nums cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {tc.ratingCount > 0 ? tc.ratingAverage.toFixed(1) : 'New'} ({tc.ratingCount})
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {tc.ratingCount > 0 ? tc.ratingAverage.toFixed(1) : 'New'} ({tc.ratingCount})
                      </span>
                    )}

                    <div className="flex items-center gap-1.5">
                      {tc.uid !== currentUserUid && onReportTeacher && (
                        <button
                          type="button"
                          onClick={() => onReportTeacher(tc)}
                          aria-label="Report teacher"
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {tc.uid !== currentUserUid && onBlockTeacher && (
                        <button
                          type="button"
                          onClick={() => onBlockTeacher(tc.uid)}
                          aria-label="Block teacher"
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {tc.uid !== currentUserUid && (
                    <button
                      type="button"
                      disabled={!canRequest}
                      onClick={() => onRequestTeacher(tc)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {t.teachers.requestClassBtn}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {rankedTeachers.length > visibleCount && (
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + (compactHome ? 6 : 12))}
                className="min-h-[42px] px-6 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Show More ({rankedTeachers.length - visibleCount})
              </button>
            )}
            {compactHome && onExploreAll && (
              <button
                type="button"
                onClick={onExploreAll}
                className="min-h-[42px] px-5 rounded-xl bg-blue-900 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Open Teacher Connect & My Classes →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
