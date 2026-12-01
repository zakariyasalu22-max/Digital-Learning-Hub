import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, RefreshCw, Send, Square, Volume2 } from 'lucide-react';
import { useHub } from '../../context/HubContext';
import { getT } from '../../data/translations';
import { api } from '../../services/api';
import { Course, CourseLevel } from '../../types/hub';
import { playTextSpeech } from '../../utils/audioPlayer';

interface SpeakingViewProps {
  course: Course;
  initialLevel: CourseLevel;
}

export const SpeakingView: React.FC<SpeakingViewProps> = ({ course, initialLevel }) => {
  const { lessonLang, addSpeakingSession } = useHub();
  const t = getT('en');

  const [mode, setMode] = useState<'listen_repeat' | 'daily_conversation' | 'role_play'>('listen_repeat');
  const [scenario, setScenario] = useState('shop');
  const [level, setLevel] = useState<CourseLevel>(initialLevel);

  const [promptData, setPromptData] = useState<{
    promptSentence: string;
    pronunciation: string;
    meaning: string;
  } | null>(null);
  const [loadingPrompt, setLoadingPrompt] = useState(false);

  const [recording, setRecording] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [micDenied, setMicDenied] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<{
    heardText: string;
    aiReply: string;
    aiReplyTranslation: string;
    correctedSentence: string;
    correctionMeaning: string;
    tip: string;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const loadPrompt = async () => {
    setLoadingPrompt(true);
    setError(null);
    setResult(null);
    try {
      const data = await api.getSpeakingPrompt({
        courseId: course.id,
        level,
        mode,
        scenario: mode === 'role_play' ? scenario : undefined,
        uiLang: lessonLang,
      });
      setPromptData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load prompt');
    } finally {
      setLoadingPrompt(false);
    }
  };

  useEffect(() => {
    void loadPrompt();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, [course.id, level, mode, scenario, lessonLang]);

  const submitEvaluation = async (payload: { audioBase64?: string; mimeType?: string; typedText?: string }) => {
    setEvaluating(true);
    setError(null);
    try {
      const evalRes = await api.evaluateSpeaking({
        courseId: course.id,
        level,
        mode,
        scenario: mode === 'role_play' ? scenario : undefined,
        uiLang: lessonLang,
        promptSentence: promptData?.promptSentence,
        ...payload,
      });
      setResult(evalRes);
      addSpeakingSession({
        id: `spk_${Date.now()}`,
        courseId: course.id,
        courseTitle: course.title.en,
        level,
        mode,
        scenario: mode === 'role_play' ? scenario : undefined,
        heardText: evalRes.heardText,
        correctedSentence: evalRes.correctedSentence,
        date: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicDenied(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          const base64 = dataUrl.split(',')[1];
          if (base64) {
            void submitEvaluation({ audioBase64: base64, mimeType });
          }
        };
        reader.readAsDataURL(blob);
      };

      setSecondsLeft(30);
      setRecording(true);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            if (recorder.state === 'recording') recorder.stop();
            setRecording(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch {
      setMicDenied(true);
    }
  };

  const stopRecording = () => {
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const targetLangCode = course.targetLanguageCode || 'en';
  const targetLangName = course.targetLanguageName || 'English';

  const playPhrase = (text: string, rate = 1) => {
    void playTextSpeech({
      text,
      langCode: targetLangCode,
      langName: targetLangName,
      rate,
      onError: () => setError(t.lesson.listen.noVoiceWarning),
    });
  };

  const modes: ('listen_repeat' | 'daily_conversation' | 'role_play')[] = [
    'listen_repeat',
    'daily_conversation',
    'role_play',
  ];
  const scenarios = ['shop', 'bus', 'school', 'office', 'interview', 'travel'] as const;
  const levels: CourseLevel[] = ['beginner', 'intermediate', 'advanced'];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {t.lesson.speaking.title} ({targetLangName})
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {t.lesson.speaking.subtitle}
          </p>
        </div>

        {/* Mode & Level Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {t.lesson.speaking.modeLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    mode === m
                      ? 'bg-blue-900 border-blue-900 text-white dark:bg-teal-600 dark:border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {t.lesson.speaking.modes[m]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {t.lesson.speaking.levelLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {levels.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLevel(l)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    level === l
                      ? 'bg-blue-900 border-blue-900 text-white dark:bg-teal-600 dark:border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {t.courses.levels[l]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {mode === 'role_play' && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {t.lesson.speaking.scenarioLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {scenarios.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setScenario(sc)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    scenario === sc
                      ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.lesson.speaking.scenarios[sc]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Current Prompt Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-5 space-y-3">
          {loadingPrompt ? (
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t.common.loading}</span>
            </div>
          ) : (
            promptData && (
              <>
                <p
                  dir={course.isRtlLanguage ? 'rtl' : 'ltr'}
                  className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"
                >
                  {promptData.promptSentence}
                </p>
                <p className="text-sm font-mono text-teal-700 dark:text-teal-300">
                  {promptData.pronunciation}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {promptData.meaning}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => playPhrase(promptData.promptSentence, 1)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {t.lesson.listen.playWord}
                  </button>
                  <button
                    type="button"
                    onClick={() => playPhrase(promptData.promptSentence, 0.75)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold cursor-pointer"
                  >
                    {t.lesson.speaking.playSlow}
                  </button>
                  <button
                    type="button"
                    onClick={loadPrompt}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {t.lesson.speaking.getPrompt}
                  </button>
                </div>
              </>
            )
          )}
        </div>

        {/* Mic Recording & Typing Fallback */}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t.lesson.speaking.micPermissionNotice}
        </p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {!recording ? (
            <button
              type="button"
              disabled={evaluating || micDenied}
              onClick={startRecording}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white font-semibold text-sm cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              {t.lesson.speaking.startRecording}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm tabular-nums cursor-pointer"
            >
              <Square className="w-4 h-4" />
              {t.lesson.speaking.stopRecording} ({secondsLeft}s)
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!typedText.trim()) return;
            void submitEvaluation({ typedText: typedText.trim() });
            setTypedText('');
          }}
          className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800"
        >
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {t.lesson.speaking.typeInstead}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              dir={course.isRtlLanguage ? 'auto' : 'ltr'}
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder={t.lesson.speaking.typePlaceholder}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={evaluating || !typedText.trim()}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {t.lesson.speaking.sendTyped}
            </button>
          </div>
        </form>

        {evaluating && (
          <div className="flex items-center gap-2 text-sm text-blue-900 dark:text-teal-300">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t.lesson.speaking.evaluating}</span>
          </div>
        )}

        {error && (
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        )}
      </div>

      {/* Feedback Output */}
      {result && (
        <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.lesson.speaking.heardLabel}
            </div>
            <p dir={course.isRtlLanguage ? 'auto' : 'ltr'} className="text-base font-medium text-slate-900 dark:text-white mt-0.5">
              {result.heardText}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
            <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
              {t.lesson.speaking.replyLabel}
            </div>
            <p dir={course.isRtlLanguage ? 'auto' : 'ltr'} className="font-semibold text-slate-900 dark:text-white">
              {result.aiReply}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{result.aiReplyTranslation}</p>
          </div>

          <div className="space-y-1">
            <div className="text-xs font-semibold text-blue-900 dark:text-teal-300">
              {t.lesson.speaking.correctedLabel}
            </div>
            <p dir={course.isRtlLanguage ? 'auto' : 'ltr'} className="text-lg font-bold text-slate-900 dark:text-white">
              {result.correctedSentence}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t.lesson.speaking.meaningLabel}: {result.correctionMeaning}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => playPhrase(result.correctedSentence, 1)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                {t.lesson.speaking.playCorrect}
              </button>
              <button
                type="button"
                onClick={() => playPhrase(result.correctedSentence, 0.75)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.lesson.speaking.playSlow}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.lesson.speaking.tipLabel}
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300">{result.tip}</p>
            <p className="text-xs text-slate-400">{t.lesson.speaking.guidanceDisclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
};
