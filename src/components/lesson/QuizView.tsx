import React, { useState } from 'react';
import { CheckCircle2, Flag, Loader2, RefreshCw, WifiOff, XCircle } from 'lucide-react';
import { useHub } from '../../context/HubContext';
import { getT } from '../../data/translations';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { api } from '../../services/api';
import { LessonContent, QuizQuestion, QuizSessionQuestion } from '../../types/hub';

interface QuizViewProps {
  lesson: LessonContent;
  offlineQuizPool?: QuizQuestion[];
}

export const QuizView: React.FC<QuizViewProps> = ({ lesson, offlineQuizPool }) => {
  const { lessonLang, saveQuizScore, addWrongQuestion } = useHub();
  const t = getT('en');
  const isOnline = useOnlineStatus();

  const [questions, setQuestions] = useState<QuizSessionQuestion[]>([]);
  const [usingOfflineMode, setUsingOfflineMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string>('');
  const [matchSelections, setMatchSelections] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    explanation: string;
    correctAnswer: string | Record<string, string>;
  } | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  const loadOfflineQuestions = () => {
    if (!offlineQuizPool || offlineQuizPool.length === 0) return false;
    const mapped: QuizSessionQuestion[] = offlineQuizPool.slice(0, 5).map((q) => {
      if (q.type === 'match_pairs' && q.pairs) {
        return {
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          leftItems: q.pairs.map((p) => p.left),
          rightItems: q.pairs.map((p) => p.right).sort(() => Math.random() - 0.5),
        };
      }
      return {
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options ? [...q.options].sort(() => Math.random() - 0.5) : undefined,
      };
    });
    setQuestions(mapped);
    setUsingOfflineMode(true);
    return true;
  };

  const startQuiz = async () => {
    setLoading(true);
    setError(null);
    setFinished(false);
    setScore(0);
    setCurrentIdx(0);
    setSelectedAnswer('');
    setMatchSelections({});
    setFeedback(null);
    setUsingOfflineMode(false);

    if (!isOnline) {
      const ok = loadOfflineQuestions();
      setLoading(false);
      if (!ok) {
        setError(t.offline.onlineOnlyDesc);
      }
      return;
    }

    try {
      const res = await api.startQuiz(
        lesson.courseId,
        lesson.level,
        lesson.moduleIndex,
        lesson.lessonIndex,
        lessonLang
      );
      setQuestions(res.questions);
    } catch (err) {
      if (!loadOfflineQuestions()) {
        setError(err instanceof Error ? err.message : 'Could not load quiz');
      }
    } finally {
      setLoading(false);
    }
  };

  const currentQ = questions[currentIdx];

  const handleCheck = async () => {
    if (!currentQ) return;
    setChecking(true);
    const payloadAnswer =
      currentQ.type === 'match_pairs' ? matchSelections : selectedAnswer;

    if (usingOfflineMode && offlineQuizPool) {
      const q = offlineQuizPool.find((item) => item.id === currentQ.id);
      if (q) {
        let isCorrect = false;
        if (q.type === 'match_pairs' && typeof q.correctAnswer === 'object') {
          const expected = q.correctAnswer as Record<string, string>;
          const keys = Object.keys(expected);
          isCorrect = keys.length > 0 && keys.every((k) => String(matchSelections[k] || '').trim() === expected[k]);
        } else if (q.type === 'fill_blank' && typeof q.correctAnswer === 'string') {
          isCorrect = selectedAnswer.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
        } else if (typeof q.correctAnswer === 'string') {
          isCorrect = selectedAnswer.trim() === q.correctAnswer.trim();
        }
        setFeedback({
          correct: isCorrect,
          explanation: q.explanation,
          correctAnswer: q.correctAnswer,
        });
        if (isCorrect) {
          setScore((s) => s + 1);
        } else {
          addWrongQuestion({
            courseId: lesson.courseId,
            level: lesson.level,
            moduleIndex: lesson.moduleIndex,
            lessonIndex: lesson.lessonIndex,
            lessonTitle: lesson.title,
            question: q,
          });
        }
      }
      setChecking(false);
      return;
    }

    try {
      const res = await api.checkQuizAnswer({
        courseId: lesson.courseId,
        level: lesson.level,
        moduleIndex: lesson.moduleIndex,
        lessonIndex: lesson.lessonIndex,
        uiLang: lessonLang,
        questionId: currentQ.id,
        answer: payloadAnswer,
      });
      setFeedback({
        correct: res.correct,
        explanation: res.explanation,
        correctAnswer: res.correctAnswer,
      });
      if (res.correct) {
        setScore((s) => s + 1);
      } else {
        addWrongQuestion({
          courseId: lesson.courseId,
          level: lesson.level,
          moduleIndex: lesson.moduleIndex,
          lessonIndex: lesson.lessonIndex,
          lessonTitle: lesson.title,
          question: res.question,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check answer');
    } finally {
      setChecking(false);
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      setFinished(true);
      saveQuizScore(
        lesson.courseId,
        lesson.level,
        lesson.moduleIndex,
        lesson.lessonIndex,
        score,
        questions.length
      );
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedAnswer('');
      setMatchSelections({});
      setFeedback(null);
    }
  };

  const handleReportQuestion = async (qId: string) => {
    if (reportedIds.includes(qId) || !isOnline) return;
    setReportedIds((p) => [...p, qId]);
    await api.reportQuizQuestion(lesson.courseId, qId).catch(() => {});
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-blue-800 dark:text-teal-400 mx-auto" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          {t.lesson.quiz.loadingQuiz}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-6 text-center space-y-3">
        <p className="text-sm text-red-800 dark:text-red-300">{error}</p>
        <button
          type="button"
          onClick={startQuiz}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold cursor-pointer"
        >
          {t.lesson.retry}
        </button>
      </div>
    );
  }

  if (questions.length === 0) {
    const offlineBlocked = !isOnline && (!offlineQuizPool || offlineQuizPool.length === 0);
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {t.lesson.quiz.title}
        </h2>
        {offlineBlocked && (
          <p className="text-xs text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5 justify-center">
            <WifiOff className="w-3.5 h-3.5" />
            {t.offline.onlineOnlyDesc}
          </p>
        )}
        <div>
          <button
            type="button"
            disabled={offlineBlocked}
            onClick={startQuiz}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
          >
            {t.lesson.quiz.startQuiz}
          </button>
        </div>
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / questions.length) * 100);
    const message =
      pct >= 80
        ? t.lesson.quiz.encourageHigh
        : pct >= 50
        ? t.lesson.quiz.encourageMid
        : t.lesson.quiz.encourageLow;

    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {t.lesson.quiz.scoreTitle}
        </h2>
        <div className="text-4xl font-extrabold font-display text-blue-900 dark:text-teal-300 tabular-nums">
          {score} / {questions.length} ({pct}%)
        </div>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          {message}
        </p>
        <button
          type="button"
          onClick={startQuiz}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          {t.lesson.quiz.retryQuiz}
        </button>
      </div>
    );
  }

  const canCheck =
    currentQ.type === 'match_pairs'
      ? (currentQ.leftItems || []).every((l) => Boolean(matchSelections[l]))
      : Boolean(selectedAnswer.trim());

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
        <span className="tabular-nums">
          {t.lesson.quiz.question} {currentIdx + 1} / {questions.length}
          {usingOfflineMode ? ` · ${t.offline.savedLabel}` : ''}
        </span>
        {isOnline && !usingOfflineMode && (
          <button
            type="button"
            onClick={() => void handleReportQuestion(currentQ.id)}
            className="inline-flex items-center gap-1 hover:text-red-600 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            {reportedIds.includes(currentQ.id) ? t.lesson.quiz.reportedMsg : t.lesson.quiz.reportQuestion}
          </button>
        )}
      </div>

      <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-snug">
        {currentQ.prompt}
      </h3>

      {(currentQ.type === 'mcq' || currentQ.type === 'true_false') && (
        <div className="space-y-2.5">
          {(currentQ.options || []).map((opt) => {
            const active = selectedAnswer === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={Boolean(feedback)}
                onClick={() => setSelectedAnswer(opt)}
                className={`w-full text-left min-h-[48px] px-4 py-3 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-800 bg-blue-50 dark:border-teal-400 dark:bg-teal-950/40 text-blue-950 dark:text-teal-100'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      )}

      {currentQ.type === 'fill_blank' && (
        <input
          type="text"
          disabled={Boolean(feedback)}
          value={selectedAnswer}
          onChange={(e) => setSelectedAnswer(e.target.value)}
          placeholder={t.lesson.quiz.typeAnswerPlaceholder}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        />
      )}

      {currentQ.type === 'match_pairs' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.lesson.quiz.matchInstruction}
          </p>
          {(currentQ.leftItems || []).map((left) => (
            <div key={left} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold">
                {left}
              </div>
              <select
                disabled={Boolean(feedback)}
                value={matchSelections[left] || ''}
                onChange={(e) =>
                  setMatchSelections((prev) => ({ ...prev, [left]: e.target.value }))
                }
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="">--</option>
                {(currentQ.rightItems || []).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border p-4 space-y-1.5 text-sm ${
            feedback.correct
              ? 'border-teal-300 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/30 text-teal-950 dark:text-teal-100'
              : 'border-red-300 bg-red-50/70 dark:border-red-900 dark:bg-red-950/30 text-red-950 dark:text-red-100'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {feedback.correct ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            <span>{feedback.correct ? t.lesson.quiz.correct : t.lesson.quiz.wrong}</span>
          </div>
          <p>{feedback.explanation}</p>
        </div>
      )}

      <div className="flex justify-end pt-2">
        {!feedback ? (
          <button
            type="button"
            disabled={!canCheck || checking}
            onClick={handleCheck}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
          >
            {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : t.lesson.quiz.checkAnswer}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
          >
            {currentIdx + 1 >= questions.length ? t.lesson.quiz.finishQuiz : t.lesson.quiz.nextQuestion}
          </button>
        )}
      </div>
    </div>
  );
};
