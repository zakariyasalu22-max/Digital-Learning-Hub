import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Loader2,
  Share2,
  XCircle,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { getCourseById } from '../data/courses';
import { getT } from '../data/translations';
import { api } from '../services/api';
import { CertificateRecord, CourseLevel, QuizSessionQuestion } from '../types/hub';
import { LessonLanguageSwitch } from './LessonLanguageSwitch';

interface ExamViewProps {
  courseId: string;
  level: CourseLevel;
  completedLessonCount: number;
  totalLessonCount: number;
  devTestMode?: boolean;
  onBackToCourse: () => void;
  onOpenVerify: (certId: string) => void;
}

export const ExamView: React.FC<ExamViewProps> = ({
  courseId,
  level,
  completedLessonCount,
  totalLessonCount,
  devTestMode = false,
  onBackToCourse,
  onOpenVerify,
}) => {
  const { lessonLang, state, setActiveExamSessionId, addCertificate } = useHub();
  const t = getT('en');
  const course = getCourseById(courseId);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizSessionQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(45 * 60);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [reviewMode, setReviewMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
    topicsToRevise: string[];
    retakeAvailableAt?: number;
  } | null>(null);

  // Certificate claim state
  const [fullName, setFullName] = useState('');
  const [confirmSpelling, setConfirmSpelling] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [issuedCert, setIssuedCert] = useState<CertificateRecord | null>(null);
  const [certError, setCertError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        // Try resuming existing active exam session first
        if (state.activeExamSessionId) {
          try {
            const existing = await api.getExamSession(state.activeExamSessionId);
            if (existing.courseId === courseId && existing.level === level && !existing.submitted) {
              if (!active) return;
              setSessionId(existing.sessionId);
              setQuestions(existing.questions);
              setAnswers(existing.savedAnswers || {});
              setExpiresAt(existing.expiresAt);
              setServerOffsetMs(existing.serverNow - Date.now());
              setLoading(false);
              return;
            }
          } catch {
            // Start a fresh session below if old one doesn't exist
          }
        }

        const started = await api.startExam({
          courseId,
          level,
          uiLang: lessonLang,
          completedLessonCount,
          totalLessonCount,
          devTestMode,
        });
        if (!active) return;
        setSessionId(started.sessionId);
        setActiveExamSessionId(started.sessionId);
        setQuestions(started.questions);
        setAnswers(started.savedAnswers || {});
        setExpiresAt(started.expiresAt);
        setServerOffsetMs(started.serverNow - Date.now());
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not start exam.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [courseId, level, lessonLang]);

  const handleSubmit = async () => {
    if (!sessionId || submitting || result) return;
    setSubmitting(true);
    try {
      const res = await api.submitExam(sessionId, answers);
      setResult({
        score: res.score,
        passed: res.passed,
        topicsToRevise: res.topicsToRevise || [],
        retakeAvailableAt: res.retakeAvailableAt,
      });
      setActiveExamSessionId(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  // Server-synced countdown timer
  useEffect(() => {
    if (!expiresAt || result || loading) return;
    const tick = () => {
      const estServerNow = Date.now() + serverOffsetMs;
      const secs = Math.max(0, Math.floor((expiresAt - estServerNow) / 1000));
      setRemainingSec(secs);
      if (secs === 0 && !submitting && !result) {
        void handleSubmit();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt, serverOffsetMs, result, loading]);

  const selectOption = (qId: string, opt: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: opt }));
    if (sessionId) {
      void api.saveExamAnswer(sessionId, qId, opt).catch(() => {});
    }
  };

  const handleIssueCert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || !confirmSpelling) return;
    setIssuing(true);
    setCertError(null);
    try {
      const res = await api.issueCertificate(sessionId, fullName.trim());
      setIssuedCert(res.certificate);
      addCertificate(res.certificate);
    } catch (err) {
      setCertError(err instanceof Error ? err.message : 'Could not issue certificate.');
    } finally {
      setIssuing(false);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (!course) return null;

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
        <Loader2 className="w-9 h-9 animate-spin text-blue-900 dark:text-teal-400 mx-auto" />
        <p className="font-medium text-slate-700 dark:text-slate-300">{t.common.loading}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        <button
          type="button"
          onClick={onBackToCourse}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold cursor-pointer"
        >
          {t.exam.backToCourse}
        </button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5 text-center">
          {result.passed ? (
            <CheckCircle2 className="w-14 h-14 text-teal-600 mx-auto" />
          ) : (
            <XCircle className="w-14 h-14 text-orange-600 mx-auto" />
          )}

          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {result.passed ? t.exam.passedTitle : t.exam.failedTitle}
          </h1>

          <div className="text-4xl font-extrabold font-display text-blue-900 dark:text-teal-300 tabular-nums">
            {t.exam.yourScore}: {result.score}%
          </div>

          {result.topicsToRevise.length > 0 && (
            <div className="text-left rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 space-y-1.5">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {t.exam.topicsToRevise}
              </div>
              <ul className="list-disc list-inside text-sm text-slate-700 dark:text-slate-300">
                {result.topicsToRevise.map((tp) => (
                  <li key={tp}>{tp}</li>
                ))}
              </ul>
            </div>
          )}

          {!result.passed && result.retakeAvailableAt && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t.exam.retakeCooldown}{' '}
              {new Date(result.retakeAvailableAt).toLocaleTimeString()}
            </p>
          )}
        </div>

        {/* Certificate Claim Form */}
        {result.passed && !issuedCert && (
          <form
            onSubmit={handleIssueCert}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center gap-2.5 text-blue-900 dark:text-teal-300">
              <Award className="w-6 h-6" />
              <h2 className="font-display text-xl font-bold">{t.exam.claimCertificateTitle}</h2>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                {t.exam.fullNameLabel}
              </label>
              <input
                type="text"
                required
                pattern="[A-Za-z][A-Za-z .'-]{0,78}[A-Za-z.]"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Amina Rahman"
                className="w-full min-h-[46px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.exam.fullNameHint}</p>
            </div>

            {fullName.trim() && (
              <div className="rounded-2xl border-2 border-amber-400/70 bg-slate-50 dark:bg-slate-800/50 p-5 text-center space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  {t.exam.previewLabel}
                </div>
                <div className="font-display text-2xl font-extrabold text-blue-900 dark:text-white">
                  {fullName.trim()}
                </div>
                <div className="text-xs text-teal-700 dark:text-teal-300">
                  {course.title.en} ({level}) · {result.score}%
                </div>
              </div>
            )}

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.exam.privacyNotice}
            </p>

            <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmSpelling}
                onChange={(e) => setConfirmSpelling(e.target.checked)}
                className="mt-1 w-4 h-4"
              />
              <span>{t.exam.confirmCheckbox}</span>
            </label>

            {certError && <p className="text-sm text-red-600">{certError}</p>}

            <button
              type="submit"
              disabled={!confirmSpelling || !fullName.trim() || issuing}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
            >
              {issuing ? t.exam.issuing : t.exam.issueCertBtn}
            </button>
          </form>
        )}

        {/* Issued Certificate Card */}
        {issuedCert && (
          <div className="rounded-3xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4">
            <div className="text-xs font-mono text-teal-700 dark:text-teal-300">
              {issuedCert.certId}
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {issuedCert.fullName}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {issuedCert.courseTitle} ({issuedCert.level}) · {issuedCert.score}%
            </p>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <a
                href={`/api/certificates/${encodeURIComponent(issuedCert.certId)}/pdf`}
                download={`${issuedCert.certId}.pdf`}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold"
              >
                <Download className="w-4 h-4" />
                {t.myLearning.downloadPdf}
              </a>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `I earned my ${issuedCert.courseTitle} certificate on Digital Learning Hub! Verify: ${window.location.origin}/?verify=${issuedCert.certId}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
              >
                <Share2 className="w-4 h-4" />
                {t.myLearning.shareWhatsapp}
              </a>

              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard
                    ?.writeText(`${window.location.origin}/?verify=${issuedCert.certId}`)
                    .catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-teal-600" /> : <Copy className="w-4 h-4" />}
                {copied ? t.myLearning.copied : t.myLearning.copyVerifyLink}
              </button>

              <button
                type="button"
                onClick={() => onOpenVerify(issuedCert.certId)}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-blue-900 dark:text-teal-300 hover:underline cursor-pointer"
              >
                {t.footer.verify}
              </button>
            </div>
          </div>
        )}

        <div className="text-center">
          <button
            type="button"
            onClick={onBackToCourse}
            className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
          >
            {t.exam.backToCourse}
          </button>
        </div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const currentQ = questions[currentIdx];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header with Server Timer */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            {course.title.en} — {t.exam.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.exam.instructions}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {answeredCount === 0 && <LessonLanguageSwitch compact />}
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            {t.exam.questionProgress}: {answeredCount}/{questions.length}
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-teal-300 font-mono font-bold text-sm tabular-nums">
            <Clock className="w-4 h-4" />
            {formatTimer(remainingSec)}
          </div>
        </div>
      </div>

      {!reviewMode && currentQ ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="text-xs font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            {t.lesson.quiz.question} {currentIdx + 1} / {questions.length}
          </div>
          <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white leading-snug">
            {currentQ.prompt}
          </h2>
          <div className="space-y-2.5">
            {(currentQ.options || []).map((opt) => {
              const selected = answers[currentQ.id] === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => selectOption(currentQ.id, opt)}
                  className={`w-full text-left min-h-[48px] px-4 py-3 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-blue-800 bg-blue-50 dark:border-teal-400 dark:bg-teal-950/40 text-blue-950 dark:text-teal-100'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {t.lesson.slides.prev}
            </button>

            {currentIdx + 1 < questions.length ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
              >
                {t.lesson.slides.next}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setReviewMode(true)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.exam.reviewTitle}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <h2 className="font-display font-bold text-xl">{t.exam.reviewTitle}</h2>
          {answeredCount < questions.length && (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              {t.exam.unansweredWarning} ({answeredCount}/{questions.length})
            </p>
          )}
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {questions.map((q, i) => {
              const isAns = Boolean(answers[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setCurrentIdx(i);
                    setReviewMode(false);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                    isAns
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReviewMode(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              {t.lesson.slides.prev}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              {submitting ? t.exam.submitting : t.exam.submitExam}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
