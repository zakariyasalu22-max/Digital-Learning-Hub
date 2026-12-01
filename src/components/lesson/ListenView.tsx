import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Pause, Play, RefreshCw, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { lessonCoordKey, useHub } from '../../context/HubContext';
import { getT } from '../../data/translations';
import { api } from '../../services/api';
import { Course, Language, LessonContent } from '../../types/hub';
import { findMatchingDeviceVoice } from '../../utils/audioPlayer';
import {
  audioSegmentCacheKey,
  deleteCachedAudioBlob,
  getCachedAudioBlob,
  getOfflineLesson,
  getQuickLesson,
  isValidAudioBlob,
  offlinePackageKey,
  purgeBrokenMalayalamAudioCache,
  saveCachedAudioBlob,
} from '../../utils/offlineStorage';

interface ListenViewProps {
  course: Course;
  lesson: LessonContent;
}

function splitLongTextAtSentences(title: string, text: string, maxChars = 900): { title: string; text: string }[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [{ title, text: clean }];

  const sentences = clean
    .split(/(?<=[.!?।\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if (!current) {
      current = s;
    } else if (current.length + 1 + s.length <= maxChars) {
      current += ' ' + s;
    } else {
      chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);

  if (chunks.length <= 1) return [{ title, text: clean }];
  return chunks.map((chunk, i) => ({
    title: `${title} (${i + 1}/${chunks.length})`,
    text: chunk,
  }));
}

export const ListenView: React.FC<ListenViewProps> = ({ lesson }) => {
  const { lessonLang, state, saveAudioPosition } = useHub();
  const t = getT('en');
  const coordKey = lessonCoordKey(lesson.courseId, lesson.level, lesson.moduleIndex, lesson.lessonIndex);

  const [audioLang, setAudioLang] = useState<Language>(lessonLang);
  const [altLessons, setAltLessons] = useState<Partial<Record<Language, LessonContent>>>({
    [lesson.uiLang]: lesson,
  });
  const [loadingTargetText, setLoadingTargetText] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  useEffect(() => {
    void purgeBrokenMalayalamAudioCache();
  }, []);

  useEffect(() => {
    setAltLessons((prev) => ({ ...prev, [lesson.uiLang]: lesson }));
  }, [lesson]);

  useEffect(() => {
    setAudioLang(lessonLang);
  }, [lessonLang]);

  const effectiveLesson = altLessons[audioLang] || (lesson.uiLang === audioLang ? lesson : null);

  const segments = useMemo(() => {
    if (!effectiveLesson) return [];
    const baseSegments = [
      {
        title: t.lesson.learningGoals,
        text: [effectiveLesson.title, ...effectiveLesson.learningGoals].filter(Boolean).join('. '),
      },
      ...effectiveLesson.sections.map((s) => ({
        title: s.heading,
        text: [s.heading, s.explanation, s.example, ...(s.steps || [])].filter(Boolean).join('. '),
      })),
      {
        title: t.lesson.keyPointsTitle,
        text: [t.lesson.keyPointsTitle, ...effectiveLesson.keyPoints, effectiveLesson.practiceActivity]
          .filter(Boolean)
          .join('. '),
      },
    ];
    if (audioLang !== 'ml') {
      return baseSegments;
    }
    return baseSegments.flatMap((seg) => splitLongTextAtSentences(seg.title, seg.text, 900));
  }, [effectiveLesson, t, audioLang]);

  const savedIndex =
    segments.length > 0
      ? Math.min(segments.length - 1, Math.max(0, state.audioPositions[coordKey] || 0))
      : 0;

  const [activeIdx, setActiveIdx] = useState(savedIndex);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [voiceStatus, setVoiceStatus] = useState<'cloud' | 'device' | 'unavailable'>('cloud');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const activeIdxRef = useRef(activeIdx);
  activeIdxRef.current = activeIdx;
  const playSeqRef = useRef(0);
  const blobCacheRef = useRef<Record<string, Blob>>({});

  const langName = audioLang === 'ml' ? 'Malayalam' : 'English';
  const langCode = audioLang === 'ml' ? 'ml-IN' : 'en-US';

  const stopPlayback = useCallback(() => {
    playSeqRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    return () => stopPlayback();
  }, [coordKey, stopPlayback]);

  const fetchTargetLessonText = useCallback(
    async (targetLang: Language): Promise<LessonContent | null> => {
      if (targetLang === lesson.uiLang) return lesson;
      if (altLessons[targetLang]) return altLessons[targetLang]!;

      setLoadingTargetText(true);
      try {
        const key = offlinePackageKey(
          lesson.courseId,
          lesson.level,
          lesson.moduleIndex,
          lesson.lessonIndex,
          targetLang
        );
        const [offlinePkg, quick] = await Promise.all([getOfflineLesson(key), getQuickLesson(key)]);
        const cached = offlinePkg?.lesson || quick;
        if (cached && cached.verified) {
          setAltLessons((prev) => ({ ...prev, [targetLang]: cached }));
          return cached;
        }
        const res = await api.getLesson(
          lesson.courseId,
          lesson.level,
          lesson.moduleIndex,
          lesson.lessonIndex,
          targetLang
        );
        if (res.lesson) {
          setAltLessons((prev) => ({ ...prev, [targetLang]: res.lesson }));
          return res.lesson;
        }
        throw new Error(`Could not load ${targetLang === 'ml' ? 'Malayalam' : 'English'} lesson text.`);
      } finally {
        setLoadingTargetText(false);
      }
    },
    [altLessons, lesson]
  );

  useEffect(() => {
    stopPlayback();
    setTtsError(null);
    setVoiceStatus('cloud');
    setCurrentTime(0);
    setDuration(0);

    if (audioLang === lesson.uiLang || altLessons[audioLang]) return;

    let cancelled = false;
    void fetchTargetLessonText(audioLang).catch((err) => {
      if (!cancelled) {
        setVoiceStatus('unavailable');
        setTtsError(
          err instanceof Error
            ? err.message
            : `Could not load ${langName} lesson text for audio playback.`
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [audioLang, lesson.courseId, lesson.level, lesson.moduleIndex, lesson.lessonIndex, lesson.uiLang, stopPlayback]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (segments.length > 0 && activeIdx >= segments.length) {
      setActiveIdx(0);
    }
  }, [segments.length, activeIdx]);

  const getOrFetchSegmentBlob = async (
    idx: number,
    segList: { title: string; text: string }[],
    forceFresh = false
  ): Promise<Blob | null> => {
    const seg = segList[idx];
    if (!seg || !seg.text.trim()) return null;
    const cacheKey = audioSegmentCacheKey(
      lesson.courseId,
      lesson.level,
      lesson.moduleIndex,
      lesson.lessonIndex,
      audioLang,
      idx
    );

    if (forceFresh) {
      delete blobCacheRef.current[cacheKey];
      await deleteCachedAudioBlob(cacheKey);
    } else {
      if (blobCacheRef.current[cacheKey]) {
        const validMem = await isValidAudioBlob(blobCacheRef.current[cacheKey], audioLang === 'ml');
        if (validMem) return blobCacheRef.current[cacheKey];
        delete blobCacheRef.current[cacheKey];
      }
      const idbBlob = await getCachedAudioBlob(cacheKey);
      if (idbBlob) {
        blobCacheRef.current[cacheKey] = idbBlob;
        return idbBlob;
      }
      if (idx === 0 && (audioLang !== 'ml' || !navigator.onLine)) {
        const pkg = await getOfflineLesson(
          offlinePackageKey(
            lesson.courseId,
            lesson.level,
            lesson.moduleIndex,
            lesson.lessonIndex,
            audioLang
          )
        );
        if (pkg?.audioBlob && (await isValidAudioBlob(pkg.audioBlob, audioLang === 'ml'))) {
          blobCacheRef.current[cacheKey] = pkg.audioBlob;
          return pkg.audioBlob;
        }
      }
    }

    const fetched =
      audioLang === 'ml'
        ? await api.fetchTtsAudioBlobStrict(seg.text, langName)
        : await api.fetchTtsAudioBlob(seg.text, langName);

    if (fetched) {
      blobCacheRef.current[cacheKey] = fetched;
      void saveCachedAudioBlob(cacheKey, fetched);
      return fetched;
    }
    return null;
  };

  const prefetchNextSegment = (nextIdx: number, segList: { title: string; text: string }[]) => {
    if (nextIdx >= segList.length) return;
    void getOrFetchSegmentBlob(nextIdx, segList).catch(() => {});
  };

  const playSegment = async (index: number, forceFresh = false) => {
    if (index < 0 || index >= segments.length) {
      stopPlayback();
      return;
    }
    stopPlayback();
    const requestSeq = playSeqRef.current;
    setTtsError(null);
    setActiveIdx(index);
    saveAudioPosition(coordKey, index);
    setLoadingAudio(true);

    const seg = segments[index];
    const cacheKey = audioSegmentCacheKey(
      lesson.courseId,
      lesson.level,
      lesson.moduleIndex,
      lesson.lessonIndex,
      audioLang,
      index
    );

    try {
      const blob = await getOrFetchSegmentBlob(index, segments, forceFresh);
      if (playSeqRef.current !== requestSeq) return;
      if (!blob) {
        throw new Error(`Cloud audio unavailable for ${langName}.`);
      }

      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      setVoiceStatus('cloud');
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.setAttribute('playsinline', 'true');
      audio.playbackRate = speed;
      audioRef.current = audio;

      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration)) {
          setDuration(audio.duration);
        }
      };
      audio.ontimeupdate = () => {
        setCurrentTime(audio.currentTime || 0);
        if (Number.isFinite(audio.duration)) {
          setDuration(audio.duration || 0);
        }
      };
      audio.onended = () => {
        if (audioUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioUrlRef.current = null;
        }
        if (playSeqRef.current !== requestSeq) return;
        if (activeIdxRef.current + 1 < segments.length) {
          void playSegment(activeIdxRef.current + 1);
        } else {
          setIsPlaying(false);
        }
      };
      audio.onerror = () => {
        delete blobCacheRef.current[cacheKey];
        void deleteCachedAudioBlob(cacheKey);
        if (playSeqRef.current !== requestSeq) return;
        setIsPlaying(false);
        setVoiceStatus(audioLang === 'ml' ? 'unavailable' : 'cloud');
        setTtsError(`Could not play ${langName} audio. Please tap Retry.`);
      };

      setLoadingAudio(false);
      setIsPlaying(true);
      await audio.play();

      // Silently prefetch the next section in the background
      prefetchNextSegment(index + 1, segments);
    } catch (err) {
      if (playSeqRef.current !== requestSeq) return;
      setLoadingAudio(false);
      // CRITICAL: Never fall back to device SpeechSynthesis for Malayalam
      if (audioLang === 'ml') {
        delete blobCacheRef.current[cacheKey];
        void deleteCachedAudioBlob(cacheKey);
        setVoiceStatus('unavailable');
        setIsPlaying(false);
        const msg = err instanceof Error ? err.message : '';
        setTtsError(
          msg && !msg.includes('play()')
            ? msg
            : 'Malayalam cloud voice could not be loaded right now. Tap Retry to try again.'
        );
        return;
      }

      const voice = findMatchingDeviceVoice(langCode);
      if (!voice || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setVoiceStatus('unavailable');
        setIsPlaying(false);
        setTtsError('Audio unavailable right now. Please tap Retry.');
        return;
      }
      setVoiceStatus('device');
      const utter = new SpeechSynthesisUtterance(seg.text);
      utter.voice = voice;
      utter.lang = voice.lang;
      utter.rate = speed;
      utter.onend = () => {
        if (playSeqRef.current !== requestSeq) return;
        if (activeIdxRef.current + 1 < segments.length) {
          void playSegment(activeIdxRef.current + 1);
        } else {
          setIsPlaying(false);
        }
      };
      setIsPlaying(true);
      window.speechSynthesis.speak(utter);
    }
  };

  const handleRetryAudio = async () => {
    setTtsError(null);
    if (!effectiveLesson) {
      try {
        await fetchTargetLessonText(audioLang);
        setVoiceStatus('cloud');
      } catch (err) {
        setVoiceStatus('unavailable');
        setTtsError(
          err instanceof Error
            ? err.message
            : `Could not load ${langName} lesson text. Please tap Retry.`
        );
      }
      return;
    }
    await playSegment(activeIdx, true);
  };

  const togglePlay = () => {
    if (isPlaying) {
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        stopPlayback();
      }
    } else if (audioRef.current && audioRef.current.paused && audioRef.current.currentTime > 0) {
      setIsPlaying(true);
      void audioRef.current.play();
    } else {
      void playSegment(activeIdx);
    }
  };

  const seekBy = (deltaSeconds: number) => {
    if (audioRef.current && audioRef.current.duration) {
      const nextTime = Math.min(
        audioRef.current.duration,
        Math.max(0, audioRef.current.currentTime + deltaSeconds)
      );
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
    } else {
      const nextIdx =
        deltaSeconds < 0
          ? Math.max(0, activeIdx - 1)
          : Math.min(segments.length - 1, activeIdx + 1);
      void playSegment(nextIdx);
    }
  };

  const speeds = [0.75, 1, 1.25, 1.5];

  return (
    <div className="space-y-6">
      {/* Player Controls */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">
              {t.lesson.listen.nowReading}: {segments[activeIdx]?.title || lesson.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.lesson.listen.resumeHint} ·{' '}
              {voiceStatus === 'cloud'
                ? t.lesson.listen.usingCloudTts
                : voiceStatus === 'device'
                ? t.lesson.listen.usingDeviceVoice
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Explicit English Audio | Malayalam Audio selector */}
            <div
              role="group"
              aria-label="Audio Language"
              className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
            >
              <button
                type="button"
                onClick={() => setAudioLang('en')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  audioLang === 'en'
                    ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.lesson.listen.englishAudio}
              </button>
              <button
                type="button"
                onClick={() => setAudioLang('ml')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  audioLang === 'ml'
                    ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.lesson.listen.malayalamAudio}
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {speeds.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                    speed === sp
                      ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {loadingTargetText && (
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-blue-900 dark:text-teal-300" />
            <span>Preparing {langName} lesson audio...</span>
          </div>
        )}

        {(voiceStatus === 'unavailable' || ttsError) && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-3">
              <VolumeX className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{ttsError || t.lesson.listen.noVoiceWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleRetryAudio()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t.lesson.listen.retryAudio}
            </button>
          </div>
        )}

        {/* Transport buttons */}
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={segments.length === 0 || loadingTargetText}
            onClick={() => seekBy(-10)}
            className="min-w-[54px] min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {t.lesson.listen.back10}
          </button>

          <button
            type="button"
            onClick={togglePlay}
            disabled={loadingAudio || loadingTargetText || segments.length === 0}
            className="min-w-[64px] min-h-[64px] rounded-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
            aria-label={isPlaying ? t.lesson.listen.pause : t.lesson.listen.play}
          >
            {loadingAudio ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-6 h-6" />
            ) : (
              <Play className="w-6 h-6 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={segments.length === 0 || loadingTargetText}
            onClick={() => seekBy(10)}
            className="min-w-[54px] min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {t.lesson.listen.forward10}
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        {duration > 0 && (
          <div className="space-y-1">
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-900 dark:bg-teal-400 transition-all"
                style={{ width: `${Math.min(100, (currentTime / duration) * 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-slate-500 tabular-nums">
              <span>{Math.floor(currentTime)}s</span>
              <span>{Math.floor(duration)}s</span>
            </div>
          </div>
        )}
      </div>

      {/* Highlighted Section Transcript */}
      <div className="space-y-3">
        {segments.map((seg, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={seg.title + idx}
              type="button"
              onClick={() => void playSegment(idx)}
              className={`w-full text-left rounded-2xl border p-5 transition-colors cursor-pointer ${
                active
                  ? 'border-blue-800 bg-blue-50/70 dark:border-teal-500 dark:bg-teal-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {seg.title}
                </h3>
                <Volume2
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-blue-900 dark:text-teal-300' : 'text-slate-400'
                  }`}
                />
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {seg.text}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
