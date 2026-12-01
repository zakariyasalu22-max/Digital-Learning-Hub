import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Flag,
  Layers,
  Loader2,
  Newspaper,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Timer,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useHub } from '../../context/HubContext';
import { EXAM_AFFILIATION_NOTICE, EXAM_CATEGORIES } from '../../data/exams';
import { api } from '../../services/api';
import {
  CurrentAffairsResponse,
  ExamDefinition,
  ExamLessonContent,
  ExamMockResult,
  ExamQuizQuestion,
  ExamStudyPlan,
  Language,
} from '../../types/hub';
import { deleteCachedAudioBlob, getCachedAudioBlob, saveCachedAudioBlob } from '../../utils/offlineStorage';
import { LessonLanguageSwitch } from '../LessonLanguageSwitch';
import { FormattedMathText } from './FormattedMathText';

interface ExamDetailViewProps {
  exam: ExamDefinition;
  onBack: () => void;
  onOpenDisclaimer: () => void;
}

type ExamTab = 'overview' | 'notes' | 'practice' | 'plan' | 'affairs';
type PracticeSubMode = 'topic' | 'flashcards' | 'daily' | 'mock';

function sanitizeSvg(rawSvg?: string | null): string {
  if (!rawSvg || !rawSvg.trim().startsWith('<svg')) return '';
  return rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<(foreignObject|iframe|object|embed|style|link|meta|image|feImage)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(foreignObject|iframe|object|embed|style|link|meta|image|feImage)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi, (_m, _all, d, s, u) => {
      const val = (d ?? s ?? u ?? '').replace(/[\u0000-\u0020]+/g, '');
      return val.startsWith('#') ? ` href="${val}"` : '';
    })
    .replace(/(?:javascript|vbscript|data\s*:)/gi, '');
}

export const ExamDetailView: React.FC<ExamDetailViewProps> = ({
  exam,
  onBack,
  onOpenDisclaimer,
}) => {
  const {
    state,
    lessonLang,
    saveExamStudyPlan,
    recordExamMockResult,
    recordExamQuizScore,
  } = useHub();

  const [activeTab, setActiveTab] = useState<ExamTab>('overview');

  // Topic selection
  const firstVerifiedTopic = useMemo(() => {
    for (const subj of exam.subjects) {
      for (const tp of subj.topics) {
        if (tp.verified) return tp.id;
      }
    }
    return exam.subjects[0]?.topics[0]?.id || '';
  }, [exam]);

  const [selectedTopicId, setSelectedTopicId] = useState<string>(firstVerifiedTopic);

  useEffect(() => {
    setSelectedTopicId(firstVerifiedTopic);
  }, [exam.id, firstVerifiedTopic]);

  const flatTopics = useMemo(
    () =>
      exam.subjects.flatMap((subj) =>
        subj.topics.map((tp) => ({
          subjectId: subj.id,
          subjectName: subj.name,
          subjectNameMl: subj.nameMl,
          ...tp,
        }))
      ),
    [exam]
  );

  // Study Notes & Audio State
  const [lesson, setLesson] = useState<ExamLessonContent | null>(null);
  const [altLessons, setAltLessons] = useState<Partial<Record<Language, ExamLessonContent>>>({});
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Audio player state for Study Notes
  const [audioLang, setAudioLang] = useState<Language>(lessonLang);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeSegIdx, setActiveSegIdx] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const memoryAudioUrls = useRef<Record<string, string>>({});

  useEffect(() => {
    setAudioLang(lessonLang);
  }, [lessonLang]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      Object.values(memoryAudioUrls.current).forEach((u) => URL.revokeObjectURL(u));
      memoryAudioUrls.current = {};
    };
  }, [exam.id, selectedTopicId]);

  const loadStudyNotes = async (topicId: string, langToLoad: Language) => {
    if (!topicId || exam.syllabusStatus === 'not_yet_available') {
      setLesson(null);
      setLessonError(null);
      return;
    }
    const tp = flatTopics.find((t) => t.id === topicId);
    if (tp && !tp.verified) {
      setLesson(null);
      setLessonError('Verified syllabus topic notes for this chapter are not yet available.');
      return;
    }

    setLessonLoading(true);
    setLessonError(null);
    try {
      const res = await api.getExamLesson(exam.id, topicId, langToLoad);
      setLesson(res.lesson);
      setAltLessons((prev) => ({ ...prev, [langToLoad]: res.lesson }));
    } catch (err) {
      setLessonError(err instanceof Error ? err.message : 'Could not load study notes.');
    } finally {
      setLessonLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'notes' && selectedTopicId) {
      void loadStudyNotes(selectedTopicId, lessonLang);
    }
  }, [activeTab, selectedTopicId, lessonLang, exam.id]);

  // Listen mode segments built strictly from the chosen audio language lesson
  const effectiveAudioLesson =
    altLessons[audioLang] || (lesson?.uiLang === audioLang ? lesson : null);

  const audioSegments = useMemo(() => {
    if (!effectiveAudioLesson) return [];
    return [
      {
        title: effectiveAudioLesson.title,
        text: `${effectiveAudioLesson.title}. ${effectiveAudioLesson.summary}. ${effectiveAudioLesson.learningGoals.join('. ')}`,
      },
      ...effectiveAudioLesson.sections.map((s) => ({
        title: s.heading,
        text: `${s.heading}. ${s.explanation}. ${s.example}. ${(s.steps || []).join('. ')}`,
      })),
      {
        title: 'Key Takeaways',
        text: `${effectiveAudioLesson.keyPoints.join('. ')}. ${effectiveAudioLesson.practiceTips || ''}`,
      },
    ];
  }, [effectiveAudioLesson]);

  const stopExamAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setAudioPlaying(false);
  };

  const ensureAudioTextAndPlay = async (segIndex: number, targetLang: Language) => {
    setAudioError(null);
    setAudioLoading(true);
    try {
      let targetLesson = altLessons[targetLang] || (lesson?.uiLang === targetLang ? lesson : null);
      if (!targetLesson && selectedTopicId) {
        const res = await api.getExamLesson(exam.id, selectedTopicId, targetLang);
        targetLesson = res.lesson;
        setAltLessons((prev) => ({ ...prev, [targetLang]: res.lesson }));
      }
      if (!targetLesson) {
        throw new Error('Study notes could not be loaded for this audio language.');
      }

      const segs = [
        {
          title: targetLesson.title,
          text: `${targetLesson.title}. ${targetLesson.summary}. ${targetLesson.learningGoals.join('. ')}`,
        },
        ...targetLesson.sections.map((s) => ({
          title: s.heading,
          text: `${s.heading}. ${s.explanation}. ${s.example}. ${(s.steps || []).join('. ')}`,
        })),
        {
          title: 'Key Takeaways',
          text: `${targetLesson.keyPoints.join('. ')}. ${targetLesson.practiceTips || ''}`,
        },
      ];

      const safeIdx = Math.max(0, Math.min(segs.length - 1, segIndex));
      const seg = segs[safeIdx];
      setActiveSegIdx(safeIdx);

      const cacheKey = `exam:${exam.id}:${targetLesson.topicId}:${targetLang}:${safeIdx}`;
      let objUrl = memoryAudioUrls.current[cacheKey];
      if (!objUrl) {
        const cachedBlob = await getCachedAudioBlob(cacheKey);
        if (cachedBlob) {
          objUrl = URL.createObjectURL(cachedBlob);
          memoryAudioUrls.current[cacheKey] = objUrl;
        } else {
          const langName = targetLang === 'ml' ? 'Malayalam' : 'English';
          const blob = await api.fetchTtsAudioBlobStrict(seg.text, langName);
          if (!blob) {
            throw new Error('Server-side voice-over is temporarily unavailable.');
          }
          await saveCachedAudioBlob(cacheKey, blob).catch(() => {});
          objUrl = URL.createObjectURL(blob);
          memoryAudioUrls.current[cacheKey] = objUrl;
        }
      }

      if (audioRef.current) {
        audioRef.current.pause();
      }
      const el = new Audio(objUrl);
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      el.playbackRate = playbackSpeed;
      audioRef.current = el;
      el.onended = () => {
        if (safeIdx + 1 < segs.length) {
          void ensureAudioTextAndPlay(safeIdx + 1, targetLang);
        } else {
          setAudioPlaying(false);
        }
      };
      el.onerror = () => {
        if (memoryAudioUrls.current[cacheKey]) {
          URL.revokeObjectURL(memoryAudioUrls.current[cacheKey]);
          delete memoryAudioUrls.current[cacheKey];
        }
        void deleteCachedAudioBlob(cacheKey);
        setAudioPlaying(false);
        setAudioError(
          targetLang === 'ml'
            ? 'Malayalam cloud audio could not play right now. Please tap Retry.'
            : 'English cloud audio could not play right now. Please tap Retry.'
        );
      };
      await el.play();
      setAudioPlaying(true);
    } catch (err) {
      setAudioPlaying(false);
      setAudioError(
        err instanceof Error
          ? err.message
          : targetLang === 'ml'
          ? 'Malayalam voice service is temporarily busy. Please tap Retry.'
          : 'English audio could not load. Please tap Retry.'
      );
    } finally {
      setAudioLoading(false);
    }
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // Mistake report
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  // Practice & Mock State
  const [practiceMode, setPracticeMode] = useState<PracticeSubMode>('topic');
  const [practiceQuestions, setPracticeQuestions] = useState<ExamQuizQuestion[]>([]);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, string>>({});
  const [practiceChecked, setPracticeChecked] = useState(false);
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [practiceError, setPracticeError] = useState<string | null>(null);

  // Flashcards State
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Timed Mock Test State
  const [mockSessionId, setMockSessionId] = useState<string | null>(null);
  const [mockQuestions, setMockQuestions] = useState<
    { id: string; topic: string; prompt: string; options: string[] }[]
  >([]);
  const [mockAnswers, setMockAnswers] = useState<Record<string, string>>({});
  const [mockSecondsLeft, setMockSecondsLeft] = useState(0);
  const [mockResult, setMockResult] = useState<
    (ExamMockResult & {
      review?: {
        questionId: string;
        topic: string;
        prompt: string;
        selectedAnswer: string;
        correctAnswer: string;
        isCorrect: boolean;
        explanation: string;
      }[];
    }) | null
  >(null);
  const [mockLoading, setMockLoading] = useState(false);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    autoSubmittedRef.current = false;
    setMockSessionId(null);
    setMockQuestions([]);
    setMockAnswers({});
    setMockSecondsLeft(0);
    setMockResult(null);
    setPracticeQuestions([]);
    setPracticeAnswers({});
    setPracticeChecked(false);
    setPracticeError(null);
    setLesson(null);
    setAltLessons({});
    setActiveSegIdx(0);
    setAudioError(null);
    setShowReportBox(false);
    setReportMsg(null);
  }, [exam.id]);

  useEffect(() => {
    if (!mockSessionId || mockResult || mockSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setMockSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [mockSessionId, mockResult, mockSecondsLeft]);

  useEffect(() => {
    if (mockSessionId && !mockResult && mockSecondsLeft === 0 && !mockLoading && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void handleSubmitMock();
    }
  }, [mockSessionId, mockResult, mockSecondsLeft, mockLoading]);

  const handleLoadPractice = async (mode: 'topic' | 'daily') => {
    setPracticeLoading(true);
    setPracticeError(null);
    setPracticeChecked(false);
    setPracticeAnswers({});
    try {
      const scope = mode === 'daily' ? 'all' : selectedTopicId || 'all';
      const res = await api.getExamQuiz(exam.id, scope, mode, lessonLang);
      setPracticeQuestions(res.questions);
    } catch (err) {
      setPracticeError(err instanceof Error ? err.message : 'Could not load practice questions.');
    } finally {
      setPracticeLoading(false);
    }
  };

  const handleStartMock = async () => {
    autoSubmittedRef.current = false;
    setMockLoading(true);
    setPracticeError(null);
    setMockResult(null);
    setMockAnswers({});
    try {
      const res = await api.startExamMock(exam.id, lessonLang, 15);
      setMockSessionId(res.sessionId);
      setMockQuestions(res.questions);
      const mins = Math.max(10, Math.round((res.expiresAt - res.startedAt) / 1000));
      setMockSecondsLeft(mins);
    } catch (err) {
      setPracticeError(err instanceof Error ? err.message : 'Could not start timed mock test.');
    } finally {
      setMockLoading(false);
    }
  };

  const handleSubmitMock = async () => {
    if (!mockSessionId) return;
    setMockLoading(true);
    try {
      const res = await api.submitExamMock(mockSessionId, mockAnswers);
      setMockResult(res);
      recordExamMockResult(res);
      setMockSessionId(null);
    } catch (err) {
      setPracticeError(err instanceof Error ? err.message : 'Failed to submit mock test.');
    } finally {
      setMockLoading(false);
    }
  };

  // Flashcards derived from lesson formulaSheet + keyPoints
  const flashcards = useMemo(() => {
    const cards: { front: string; back: string }[] = [];
    if (lesson?.formulaSheet?.length) {
      lesson.formulaSheet.forEach((f) =>
        cards.push({ front: f.name, back: `${f.formula} — ${f.meaning}` })
      );
    }
    if (lesson?.keyPoints?.length) {
      lesson.keyPoints.forEach((kp, idx) =>
        cards.push({ front: `High-Yield Point #${idx + 1}`, back: kp })
      );
    }
    return cards;
  }, [lesson]);

  // Study Plan State
  const existingPlan = state.examStudyPlans?.[exam.id];
  const [planDate, setPlanDate] = useState(
    existingPlan?.examDate || new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
  );
  const [planHours, setPlanHours] = useState(existingPlan?.dailyHours || 2);
  const [planSavedMsg, setPlanSavedMsg] = useState<string | null>(null);

  const handleGeneratePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const diffDays = Math.max(
      7,
      Math.round((new Date(planDate).getTime() - Date.now()) / 86400000)
    );
    const totalWeeks = Math.max(2, Math.min(12, Math.ceil(diffDays / 7)));
    const subjectsList = exam.subjects.length
      ? exam.subjects.map((s) => s.name)
      : [exam.shortName];

    const weeks: ExamStudyPlan['weeks'] = [];
    for (let w = 1; w <= totalWeeks; w++) {
      if (w === totalWeeks) {
        weeks.push({
          weekNumber: w,
          focusSubjects: ['Full-Syllabus Revision & Timed Mock Tests'],
          dailyTarget: `${planHours} hrs/day: 1 timed mock test + mistake analysis & formula review`,
        });
      } else {
        const s1 = subjectsList[(w - 1) % subjectsList.length];
        const s2 = subjectsList[w % subjectsList.length];
        weeks.push({
          weekNumber: w,
          focusSubjects: s1 === s2 ? [s1] : [s1, s2],
          dailyTarget: `${planHours} hrs/day: Study notes (${Math.max(1, Math.round(planHours * 0.6))}h) + 20 practice MCQs & revision`,
        });
      }
    }

    saveExamStudyPlan({
      examId: exam.id,
      examDate: planDate,
      dailyHours: planHours,
      createdAt: new Date().toISOString(),
      weeks,
    });
    setPlanSavedMsg('Weekly study plan saved to your device.');
  };

  // Current Affairs State
  const [affairs, setAffairs] = useState<CurrentAffairsResponse | null>(null);
  const [affairsLoading, setAffairsLoading] = useState(false);
  const [affairsError, setAffairsError] = useState<string | null>(null);
  const [affairsCat, setAffairsCat] = useState('All');

  const loadCurrentAffairs = async () => {
    setAffairsLoading(true);
    setAffairsError(null);
    try {
      const res = await api.getCurrentAffairs(lessonLang);
      setAffairs(res.data);
    } catch (err) {
      setAffairsError(err instanceof Error ? err.message : 'Could not load current affairs.');
    } finally {
      setAffairsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'affairs') {
      void loadCurrentAffairs();
    }
  }, [activeTab, lessonLang]);

  const sanitizedSvg = useMemo(() => sanitizeSvg(lesson?.diagramSvg), [lesson?.diagramSvg]);
  const examMockHistory = useMemo(
    () => (state.examMockHistory || []).filter((m) => m.examId === exam.id).slice(0, 6),
    [state.examMockHistory, exam.id]
  );

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopExamAudio();
            onBack();
          }}
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Exams
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <LessonLanguageSwitch compact />
          <button
            type="button"
            onClick={onOpenDisclaimer}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-950 dark:text-amber-200 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            Disclaimer
          </button>
        </div>
      </div>

      {/* Hero Header Card */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <span className="text-teal-700 dark:text-teal-300 uppercase tracking-wider">
            {EXAM_CATEGORIES.find((c) => c.id === exam.categoryId)?.name} · {exam.kind === 'entrance' ? 'College Entrance' : 'Government Job'}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
            <Calendar className="w-3.5 h-3.5" />
            Last checked: {exam.lastCheckedDate}
          </span>
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          {exam.name}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
          Conducted by {exam.conductingBody}
        </p>
        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{exam.overview}</p>

        {/* Verbatim Affiliation Notice */}
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="font-medium">{EXAM_AFFILIATION_NOTICE}</span>
        </div>

        {/* Official External Links (only explicit <a> links, never window.open) */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <a
            href={exam.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-blue-900 dark:text-teal-300 hover:underline"
          >
            Official Website
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={exam.officialPapersUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-blue-900 dark:text-teal-300 hover:underline"
          >
            Official Previous Papers
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'overview', label: 'Overview & Syllabus', icon: BookOpen },
            { id: 'notes', label: 'Study Notes & Audio', icon: Volume2 },
            { id: 'practice', label: 'Practice & Mock Test', icon: CheckCircle2 },
            { id: 'plan', label: 'Study Plan', icon: Calendar },
            { id: 'affairs', label: 'Current Affairs', icon: Newspaper },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id !== 'notes') stopExamAudio();
                setActiveTab(tab.id);
              }}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-blue-900 text-white dark:bg-teal-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & VERIFIED SYLLABUS */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-1.5">
              <div className="text-xs font-semibold text-slate-500 uppercase">Eligibility</div>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{exam.eligibility}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-1.5">
              <div className="text-xs font-semibold text-slate-500 uppercase">Exam Pattern</div>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{exam.examPattern}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-1.5">
              <div className="text-xs font-semibold text-slate-500 uppercase">Marking &amp; Negative Marking</div>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {exam.negativeMarkingSummary}
              </p>
              <div className="text-xs text-slate-500 pt-1 tabular-nums">
                Total: {exam.totalMarks} marks · {exam.durationMinutes} mins
              </div>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Official Syllabus Breakdown
                </h2>
                {exam.syllabusNote && (
                  <p className="text-xs text-slate-500 mt-0.5">{exam.syllabusNote}</p>
                )}
              </div>
              <span
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  exam.syllabusStatus === 'verified'
                    ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {exam.syllabusStatus === 'verified' ? 'Verified Syllabus' : 'Not yet available'}
              </span>
            </div>

            {exam.syllabusStatus === 'not_yet_available' || exam.subjects.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 text-sm text-slate-600 dark:text-slate-300">
                Not yet available — verified topic breakdown for this exam is pending admin syllabus upload. Please check the official notification link above.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {exam.subjects.map((subj) => (
                  <div
                    key={subj.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                          {lessonLang === 'ml' && subj.nameMl ? subj.nameMl : subj.name}
                        </h3>
                        {lessonLang === 'ml' && subj.nameMl && (
                          <div className="text-xs text-slate-500">{subj.name}</div>
                        )}
                      </div>
                      {subj.weightage && (
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                          {subj.weightage}
                        </span>
                      )}
                    </div>

                    <ul className="space-y-2">
                      {subj.topics.map((tp) => (
                        <li key={tp.id}>
                          {tp.verified ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTopicId(tp.id);
                                setActiveTab('notes');
                              }}
                              className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-900 dark:hover:border-teal-400 text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span>
                                {lessonLang === 'ml' && tp.titleMl ? tp.titleMl : tp.title}
                              </span>
                              <span className="text-xs font-semibold text-blue-900 dark:text-teal-300 shrink-0">
                                Study →
                              </span>
                            </button>
                          ) : (
                            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500 flex items-center justify-between">
                              <span>{tp.title}</span>
                              <span>Not yet available</span>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: STUDY NOTES & BILINGUAL AUDIO */}
      {activeTab === 'notes' && (
        <div className="space-y-5">
          {flatTopics.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-300">
              Study notes are not yet available until the official syllabus for {exam.shortName} is verified.
            </div>
          ) : (
            <>
              {/* Topic Selector + PDF Download */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Select Syllabus Topic ({lessonLang === 'ml' ? 'Malayalam Notes' : 'English Notes'})
                  </label>
                  <select
                    value={selectedTopicId}
                    onChange={(e) => {
                      stopExamAudio();
                      setActiveSegIdx(0);
                      setAudioError(null);
                      setShowReportBox(false);
                      setReportMsg(null);
                      setSelectedTopicId(e.target.value);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-medium"
                  >
                    {flatTopics.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {tp.subjectName} — {lessonLang === 'ml' && tp.titleMl ? tp.titleMl : tp.title}
                        {tp.verified ? '' : ' (Not yet available)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!lesson || downloadingPdf}
                    onClick={async () => {
                      if (!lesson) return;
                      setDownloadingPdf(true);
                      try {
                        const blob = await api.downloadExamLessonPdf(exam.id, lesson.topicId, lesson.uiLang);
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${exam.id}-${lesson.topicId}-${lesson.uiLang}.pdf`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      } catch (err) {
                        setLessonError(err instanceof Error ? err.message : 'PDF download failed.');
                      } finally {
                        setDownloadingPdf(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {downloadingPdf ? 'Preparing PDF...' : 'Download PDF'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowReportBox((v) => !v)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report Mistake
                  </button>
                </div>
              </div>

              {showReportBox && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (reportReason.trim().length < 4) return;
                    try {
                      await api.reportExamMistake({
                        examId: exam.id,
                        chapterId: selectedTopicId,
                        uiLang: lessonLang,
                        reason: reportReason.trim(),
                      });
                      setReportMsg('Thank you! Error report sent for verification.');
                      setReportReason('');
                      setShowReportBox(false);
                    } catch (err) {
                      setReportMsg(err instanceof Error ? err.message : 'Report could not be sent.');
                    }
                  }}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    required
                    minLength={4}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Describe any factual, formula, or translation issue..."
                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Submit Report
                  </button>
                </form>
              )}

              {reportMsg && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/30 p-3 text-xs font-semibold text-teal-800 dark:text-teal-200">
                  {reportMsg}
                </div>
              )}

              {/* Bilingual Server TTS Audio Bar */}
              <div className="rounded-2xl border border-blue-200 dark:border-slate-700 bg-blue-50/50 dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    <Volume2 className="w-4 h-4 text-blue-900 dark:text-teal-300" />
                    Listen to Study Notes
                  </div>

                  {/* Explicit English Audio | Malayalam Audio selector */}
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        stopExamAudio();
                        setActiveSegIdx(0);
                        setAudioError(null);
                        setAudioLang('en');
                      }}
                      className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                        audioLang === 'en' ? 'bg-blue-900 text-white' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      English Audio
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopExamAudio();
                        setActiveSegIdx(0);
                        setAudioError(null);
                        setAudioLang('ml');
                      }}
                      className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                        audioLang === 'ml' ? 'bg-blue-900 text-white' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      Malayalam Audio
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={audioLoading}
                    onClick={() => {
                      if (audioPlaying) {
                        audioRef.current?.pause();
                        setAudioPlaying(false);
                      } else if (audioRef.current && audioRef.current.paused && audioRef.current.src) {
                        void audioRef.current.play();
                        setAudioPlaying(true);
                      } else {
                        void ensureAudioTextAndPlay(activeSegIdx, audioLang);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    {audioLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : audioPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    {audioPlaying ? 'Pause' : `Play ${audioLang === 'ml' ? 'Malayalam' : 'English'}`}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (audioRef.current) {
                        audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10);
                      }
                    }}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    -10s
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (audioRef.current && audioRef.current.duration) {
                        audioRef.current.currentTime = Math.min(
                          audioRef.current.duration,
                          audioRef.current.currentTime + 10
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    +10s
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>

                  <select
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    aria-label="Audio speed"
                    className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value={0.75}>0.75x</option>
                    <option value={1}>1.0x</option>
                    <option value={1.25}>1.25x</option>
                    <option value={1.5}>1.5x</option>
                  </select>

                  {audioSegments.length > 0 && (
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      Section {activeSegIdx + 1} / {audioSegments.length}: {audioSegments[activeSegIdx]?.title}
                    </span>
                  )}
                </div>

                {audioError && (
                  <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-red-800 dark:text-red-200">
                    <span>{audioError}</span>
                    <button
                      type="button"
                      onClick={() => void ensureAudioTextAndPlay(activeSegIdx, audioLang)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  </div>
                )}
              </div>

              {/* Study Notes Body */}
              {lessonLoading ? (
                <div className="py-12 text-center space-y-2">
                  <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-900 dark:text-teal-300" />
                  <p className="text-xs sm:text-sm text-slate-500">
                    Preparing verified study notes...
                  </p>
                </div>
              ) : lessonError ? (
                <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-5 text-sm text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-3">
                  <span>{lessonError}</span>
                  <button
                    type="button"
                    onClick={() => void loadStudyNotes(selectedTopicId, lessonLang)}
                    className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Try Again
                  </button>
                </div>
              ) : lesson ? (
                <article className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 space-y-6">
                  <header className="space-y-2 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                      <FormattedMathText text={lesson.title} />
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      <FormattedMathText text={lesson.summary} />
                    </p>
                  </header>

                  {/* Learning Goals */}
                  <section className="rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900 p-4 space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-teal-300">
                      Learning Goals
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200 list-disc pl-5">
                      {lesson.learningGoals.map((g, i) => (
                        <li key={i}>
                          <FormattedMathText text={g} />
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* Sections */}
                  <div className="space-y-5">
                    {lesson.sections.map((sec, idx) => (
                      <section
                        key={idx}
                        className={`rounded-2xl border p-5 space-y-3 transition-colors ${
                          audioPlaying && activeSegIdx === idx + 1
                            ? 'border-blue-900 dark:border-teal-400 bg-blue-50/40 dark:bg-teal-950/20'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          {idx + 1}. <FormattedMathText text={sec.heading} />
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                          <FormattedMathText text={sec.explanation} />
                        </p>
                        {sec.example && (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                            <span className="font-bold text-teal-700 dark:text-teal-300 block mb-1">
                              Worked Example:
                            </span>
                            <FormattedMathText text={sec.example} />
                          </div>
                        )}
                        {sec.steps?.length > 0 && (
                          <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                            {sec.steps.map((st, sIdx) => (
                              <li key={sIdx}>
                                <FormattedMathText text={st} />
                              </li>
                            ))}
                          </ol>
                        )}
                      </section>
                    ))}
                  </div>

                  {/* Formula / Concept Sheet */}
                  {lesson.formulaSheet && lesson.formulaSheet.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        Formula &amp; Quick Reference Sheet
                      </h3>
                      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-xs sm:text-sm border-collapse">
                          <thead>
                            <tr className="bg-blue-900 text-white">
                              <th className="p-3 font-semibold">Concept</th>
                              <th className="p-3 font-semibold">Formula / Rule</th>
                              <th className="p-3 font-semibold">Meaning &amp; Application</th>
                            </tr>
                          </thead>
                          <tbody>
                            {lesson.formulaSheet.map((f, idx) => (
                              <tr
                                key={idx}
                                className="border-t border-slate-200 dark:border-slate-800 odd:bg-slate-50/50 dark:odd:bg-slate-800/30"
                              >
                                <td className="p-3 font-semibold text-slate-900 dark:text-white">
                                  <FormattedMathText text={f.name} />
                                </td>
                                <td className="p-3 font-mono font-semibold text-teal-700 dark:text-teal-300">
                                  <FormattedMathText text={f.formula} />
                                </td>
                                <td className="p-3 text-slate-700 dark:text-slate-300">
                                  <FormattedMathText text={f.meaning} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Diagram / Table */}
                  {sanitizedSvg && (
                    <div
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-4 overflow-x-auto"
                      dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
                    />
                  )}

                  {lesson.diagramOrTable && lesson.diagramOrTable.headers?.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        <FormattedMathText text={lesson.diagramOrTable.caption} />
                      </h3>
                      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-xs sm:text-sm border-collapse">
                          <thead>
                            <tr className="bg-teal-700 text-white">
                              {lesson.diagramOrTable.headers.map((h, i) => (
                                <th key={i} className="p-3 font-semibold">
                                  <FormattedMathText text={h} />
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {lesson.diagramOrTable.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="border-t border-slate-200 dark:border-slate-800">
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="p-3 text-slate-700 dark:text-slate-300">
                                    <FormattedMathText text={cell} />
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Key Points & Practice Tips */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        High-Yield Takeaways
                      </h3>
                      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                        {lesson.keyPoints.map((kp, i) => (
                          <li key={i}>
                            <FormattedMathText text={kp} />
                          </li>
                        ))}
                      </ul>
                    </div>
                    {lesson.practiceTips && (
                      <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-1.5">
                        <h3 className="font-display font-bold text-sm text-amber-950 dark:text-amber-200">
                          Exam Strategy &amp; Tips
                        </h3>
                        <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                          <FormattedMathText text={lesson.practiceTips} />
                        </p>
                      </div>
                    )}
                  </div>
                </article>
              ) : null}
            </>
          )}
        </div>
      )}

      {/* TAB 3: PRACTICE QUESTIONS, FLASHCARDS, DAILY 10 & TIMED MOCK */}
      {activeTab === 'practice' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'topic', label: 'Topic Practice' },
                { id: 'flashcards', label: 'Flashcards' },
                { id: 'daily', label: 'Daily 10 Questions' },
                { id: 'mock', label: 'Timed Mock Test' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPracticeMode(m.id);
                  setPracticeError(null);
                  if (m.id === 'topic' || m.id === 'daily') {
                    void handleLoadPractice(m.id);
                  } else if (m.id === 'flashcards' && !lesson && selectedTopicId) {
                    void loadStudyNotes(selectedTopicId, lessonLang);
                  }
                }}
                className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                  practiceMode === m.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {practiceError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-200">
              {practiceError}
            </div>
          )}

          {/* Topic Practice or Daily 10 */}
          {(practiceMode === 'topic' || practiceMode === 'daily') && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-lg">
                    {practiceMode === 'daily' ? 'Daily 10 Practice Questions' : 'Topic Practice Set'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Answer all questions and check explanations below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLoadPractice(practiceMode)}
                  disabled={practiceLoading}
                  className="min-h-[38px] px-4 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                >
                  {practiceLoading ? 'Loading...' : practiceQuestions.length ? 'New Question Set' : 'Load Questions'}
                </button>
              </div>

              {practiceLoading ? (
                <div className="py-10 text-center">
                  <Loader2 className="w-7 h-7 animate-spin mx-auto text-blue-900 dark:text-teal-300" />
                </div>
              ) : practiceQuestions.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Click &quot;Load Questions&quot; above to begin practicing.
                </p>
              ) : (
                <div className="space-y-4">
                  {practiceQuestions.map((q, idx) => {
                    const chosen = practiceAnswers[q.id];
                    const isRight = chosen === q.correctAnswer;
                    return (
                      <div
                        key={q.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                      >
                        <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          Q{idx + 1} · {q.subjectName}
                        </div>
                        <p className="font-medium text-sm text-slate-900 dark:text-white">
                          <FormattedMathText text={q.prompt} />
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt) => {
                            const selected = chosen === opt;
                            let cls =
                              'border-slate-200 dark:border-slate-700 hover:border-blue-900';
                            if (practiceChecked) {
                              if (opt === q.correctAnswer) {
                                cls = 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 font-semibold';
                              } else if (selected && !isRight) {
                                cls = 'border-red-500 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200';
                              }
                            } else if (selected) {
                              cls = 'border-blue-900 bg-blue-50 dark:bg-blue-950/40 font-semibold';
                            }
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={practiceChecked}
                                onClick={() =>
                                  setPracticeAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className={`text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm cursor-pointer ${cls}`}
                              >
                                <FormattedMathText text={opt} />
                              </button>
                            );
                          })}
                        </div>
                        {practiceChecked && (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-700 dark:text-slate-200">
                            <span className="font-bold">Explanation: </span>
                            <FormattedMathText text={q.explanation} />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    {!practiceChecked ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeChecked(true);
                          const score = practiceQuestions.filter(
                            (q) => practiceAnswers[q.id] === q.correctAnswer
                          ).length;
                          recordExamQuizScore(
                            `${exam.id}:${practiceMode}:${selectedTopicId || 'all'}`,
                            exam.id,
                            score,
                            practiceQuestions.length
                          );
                        }}
                        className="min-h-[44px] px-6 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
                      >
                        Check Answers
                      </button>
                    ) : (
                      <div className="text-sm font-bold text-blue-900 dark:text-teal-300 tabular-nums">
                        Score:{' '}
                        {practiceQuestions.filter((q) => practiceAnswers[q.id] === q.correctAnswer).length}{' '}
                        / {practiceQuestions.length}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Flashcards */}
          {practiceMode === 'flashcards' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg flex items-center gap-2">
                  <Layers className="w-5 h-5 text-teal-700 dark:text-teal-300" />
                  Formula &amp; Key Fact Flashcards
                </h3>
                {flashcards.length > 0 && (
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {(cardIndex % flashcards.length) + 1} / {flashcards.length}
                  </span>
                )}
              </div>

              {flashcards.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Open a Study Notes topic first to build flashcards for its formulas and key facts.
                </p>
              ) : (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setCardFlipped((f) => !f)}
                    className="w-full min-h-[180px] rounded-2xl border-2 border-dashed border-blue-200 dark:border-slate-700 bg-blue-50/40 dark:bg-slate-800/50 p-6 flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      {cardFlipped ? 'Answer / Formula' : 'Prompt (Tap to flip)'}
                    </span>
                    <div className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white max-w-xl">
                      <FormattedMathText
                        text={
                          cardFlipped
                            ? flashcards[cardIndex % flashcards.length].back
                            : flashcards[cardIndex % flashcards.length].front
                        }
                      />
                    </div>
                  </button>

                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCardFlipped(false);
                        setCardIndex((i) => (i - 1 + flashcards.length) % flashcards.length);
                      }}
                      className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCardFlipped(false);
                        setCardIndex((i) => (i + 1) % flashcards.length);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Next Card
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Timed Mock Test */}
          {practiceMode === 'mock' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
              {!mockSessionId && !mockResult && (
                <div className="space-y-3">
                  <h3 className="font-display font-bold text-lg flex items-center gap-2">
                    <Timer className="w-5 h-5 text-orange-600" />
                    Timed Mock Test — {exam.shortName}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Simulates real exam conditions with countdown timer and {exam.negativeMarkingSummary}
                  </p>
                  <button
                    type="button"
                    disabled={mockLoading}
                    onClick={() => void handleStartMock()}
                    className="min-h-[44px] px-6 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    {mockLoading ? 'Preparing Mock Paper...' : 'Start Timed Mock Test'}
                  </button>
                </div>
              )}

              {mockSessionId && !mockResult && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Answered {Object.keys(mockAnswers).length} / {mockQuestions.length}
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs font-bold tabular-nums">
                      <Clock className="w-4 h-4" />
                      {Math.floor(mockSecondsLeft / 60)}:{String(mockSecondsLeft % 60).padStart(2, '0')}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {mockQuestions.map((q, idx) => (
                      <div key={q.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                        <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          Question {idx + 1} · {q.topic}
                        </div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          <FormattedMathText text={q.prompt} />
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setMockAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={`text-left px-3 py-2 rounded-xl border text-xs sm:text-sm cursor-pointer ${
                                mockAnswers[q.id] === opt
                                  ? 'border-blue-900 bg-blue-50 dark:bg-blue-950/40 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <FormattedMathText text={opt} />
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={mockLoading}
                    onClick={() => void handleSubmitMock()}
                    className="min-h-[44px] px-6 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    {mockLoading ? 'Scoring...' : 'Submit Mock Test'}
                  </button>
                </div>
              )}

              {mockResult && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-blue-200 dark:border-slate-700 bg-blue-50/50 dark:bg-slate-800/50 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                        Mock Test Score: {mockResult.rawScore} / {mockResult.maxScore}
                      </h3>
                      <span className="text-sm font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                        Accuracy: {mockResult.accuracyPct}%
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs font-semibold tabular-nums">
                      <span className="text-teal-700 dark:text-teal-300">
                        Correct: {mockResult.correctCount}
                      </span>
                      <span className="text-red-600">Wrong: {mockResult.wrongCount}</span>
                      <span className="text-slate-500">Unanswered: {mockResult.unansweredCount}</span>
                    </div>

                    {mockResult.weakTopics.length > 0 && (
                      <div className="pt-2 space-y-1">
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Weak Topic Breakdown:
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {mockResult.weakTopics.map((wt) => (
                            <span
                              key={wt.subjectName}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            >
                              {wt.subjectName}: {wt.wrong}/{wt.total} missed
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {mockResult.review && mockResult.review.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-display font-bold text-base">Detailed Solutions</h4>
                      {mockResult.review.map((r, i) => (
                        <div
                          key={r.questionId}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-2 font-bold">
                            {r.isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                            )}
                            <span>
                              Q{i + 1}: <FormattedMathText text={r.prompt} />
                            </span>
                          </div>
                          <div>
                            Your answer: <span className="font-semibold">{r.selectedAnswer || 'Skipped'}</span> ·
                            Correct: <span className="font-semibold text-teal-700 dark:text-teal-300">{r.correctAnswer}</span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">
                            <FormattedMathText text={r.explanation} />
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMockResult(null);
                      void handleStartMock();
                    }}
                    className="min-h-[42px] px-5 rounded-xl bg-blue-900 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Take Another Mock Test
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STUDY PLAN & SCORE HISTORY */}
      {activeTab === 'plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Weekly Study Plan Builder
            </h2>
            <form onSubmit={handleGeneratePlan} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <label className="space-y-1">
                <span className="font-semibold">Target Exam Date</span>
                <input
                  type="date"
                  required
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Daily Study Hours</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={planHours}
                  onChange={(e) => setPlanHours(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Generate &amp; Save Study Plan
                </button>
              </div>
            </form>

            {planSavedMsg && (
              <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">{planSavedMsg}</div>
            )}

            {existingPlan && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-500">
                  Target: {existingPlan.examDate} · {existingPlan.dailyHours} hrs/day
                </div>
                {existingPlan.weeks.map((w) => (
                  <div
                    key={w.weekNumber}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                  >
                    <div className="font-bold text-blue-900 dark:text-teal-300">
                      Week {w.weekNumber}: {w.focusSubjects.join(', ')}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{w.dailyTarget}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Mock Test History
            </h2>
            {examMockHistory.length === 0 ? (
              <p className="text-sm text-slate-500">
                Complete a Timed Mock Test under Practice &amp; Mock Test to track accuracy and weak topics here.
              </p>
            ) : (
              <div className="space-y-2.5">
                {examMockHistory.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>Score: {m.rawScore} / {m.maxScore}</span>
                      <span className="text-teal-700 dark:text-teal-300">{m.accuracyPct}% accuracy</span>
                    </div>
                    <div className="text-slate-500">
                      {new Date(m.completedAt).toLocaleDateString()} · Correct {m.correctCount}, Wrong {m.wrongCount}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: CURRENT AFFAIRS */}
      {activeTab === 'affairs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Daily Current Affairs Digest ({lessonLang === 'ml' ? 'Malayalam' : 'English'})
              </h2>
              {affairs && (
                <p className="text-xs text-slate-500">Updated: {affairs.date}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadCurrentAffairs()}
              disabled={affairsLoading}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${affairsLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {affairsLoading ? (
            <div className="py-10 text-center">
              <Loader2 className="w-7 h-7 animate-spin mx-auto text-blue-900 dark:text-teal-300" />
            </div>
          ) : affairsError ? (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-800 dark:text-red-200">
              {affairsError}
            </div>
          ) : affairs ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {['All', ...Array.from(new Set(affairs.items.map((it) => it.category)))].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAffairsCat(cat)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      affairsCat === cat
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {affairs.items
                  .filter((it) => affairsCat === 'All' || it.category === affairsCat)
                  .map((it) => (
                    <div
                      key={it.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
                    >
                      <div className="text-[11px] font-bold uppercase text-teal-700 dark:text-teal-300">
                        {it.category}
                      </div>
                      <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        {it.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {it.summary}
                      </p>
                    </div>
                  ))}
              </div>

              {affairs.sources.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500">Sources:</div>
                  <div className="flex flex-wrap gap-2">
                    {affairs.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 dark:text-teal-300 hover:underline"
                      >
                        {src.title}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
