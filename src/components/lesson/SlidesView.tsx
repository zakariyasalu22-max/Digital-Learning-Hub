import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import { useHub } from '../../context/HubContext';
import { getT } from '../../data/translations';
import { LessonContent } from '../../types/hub';

interface SlidesViewProps {
  lesson: LessonContent;
  courseTitle: string;
  isRtlCourse?: boolean;
}

interface SlideItem {
  title: string;
  subtitle?: string;
  bullets: string[];
  callout?: string;
}

export const SlidesView: React.FC<SlidesViewProps> = ({ lesson, courseTitle, isRtlCourse }) => {
  const t = getT('en');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [idx, setIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const slides: SlideItem[] = useMemo(() => {
    const list: SlideItem[] = [
      {
        title: lesson.title,
        subtitle: `${courseTitle} · ${t.courses.levels[lesson.level]}`,
        bullets: lesson.learningGoals,
      },
      ...lesson.sections.map((s) => ({
        title: s.heading,
        bullets: [s.explanation, ...(s.steps || []).slice(0, 3)],
        callout: s.example ? `${t.lesson.exampleLabel}: ${s.example}` : undefined,
      })),
    ];

    if (lesson.languageItems && lesson.languageItems.length > 0) {
      list.push({
        title: t.lesson.languageItemsTitle,
        bullets: lesson.languageItems
          .slice(0, 6)
          .map((item) => `${item.script}  (${item.pronunciation})  —  ${item.meaning}`),
      });
    }

    list.push({
      title: t.lesson.keyPointsTitle,
      bullets: lesson.keyPoints,
      callout: `${t.lesson.practiceActivityTitle}: ${lesson.practiceActivity}`,
    });

    return list;
  }, [lesson, courseTitle, t]);

  useEffect(() => {
    setIdx(0);
  }, [lesson.title]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIdx((prev) => Math.min(slides.length - 1, prev + 1));
      if (e.key === 'ArrowLeft') setIdx((prev) => Math.max(0, prev - 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slides.length]);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  const current = slides[idx] || slides[0];

  return (
    <div ref={containerRef} className="space-y-4">
      <div
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          touchStartX.current = null;
          if (dx < -45) setIdx((p) => Math.min(slides.length - 1, p + 1));
          if (dx > 45) setIdx((p) => Math.max(0, p - 1));
        }}
        className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-white via-slate-50 to-blue-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/40 p-6 sm:p-10 flex flex-col justify-between shadow-sm select-none ${
          isFullscreen ? 'min-h-screen rounded-none' : 'min-h-[380px] sm:min-h-[440px]'
        }`}
      >
        <div className="flex items-center justify-between gap-4 text-xs font-semibold text-teal-700 dark:text-teal-300">
          <span className="truncate">{courseTitle}</span>
          <div className="flex items-center gap-3 shrink-0">
            <span className="tabular-nums">
              {t.lesson.slides.slideOf} {idx + 1} {t.lesson.slides.of} {slides.length}
            </span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {isFullscreen ? t.lesson.slides.exitFullscreen : t.lesson.slides.fullscreen}
              </span>
            </button>
          </div>
        </div>

        <div className="my-6 space-y-5">
          <div>
            {current.subtitle && (
              <p className="text-xs font-semibold text-blue-900 dark:text-teal-300 mb-1">
                {current.subtitle}
              </p>
            )}
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
              {current.title}
            </h2>
          </div>

          <ul
            dir={isRtlCourse ? 'auto' : 'ltr'}
            className="space-y-3 text-base sm:text-lg text-slate-800 dark:text-slate-200"
          >
            {current.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="w-2 h-2 rounded-full bg-orange-600 mt-2.5 shrink-0" />
                <span className="leading-relaxed">{b}</span>
              </li>
            ))}
          </ul>

          {current.callout && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 p-4 text-sm text-teal-950 dark:text-teal-100">
              {current.callout}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            {t.lesson.slides.prev}
          </button>

          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
            {t.lesson.slides.swipeHint}
          </span>

          <button
            type="button"
            disabled={idx === slides.length - 1}
            onClick={() => setIdx((p) => Math.min(slides.length - 1, p + 1))}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
          >
            {t.lesson.slides.next}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
