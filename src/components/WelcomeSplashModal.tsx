import React, { useEffect, useState } from 'react';
import { Award, BookOpen, Headphones, Sparkles, X } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { getT } from '../data/translations';

export const WelcomeSplashModal: React.FC = () => {
  const { state, markWelcomeGuideSeen } = useHub();
  const t = getT('en');
  const [step, setStep] = useState(0);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 650);
    return () => clearTimeout(timer);
  }, []);

  if (showSplash && !state.welcomeGuideSeen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-blue-950 via-blue-900 to-teal-800 text-white p-6">
        <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shadow-lg mb-4 animate-pulse">
          <Sparkles className="w-8 h-8 text-orange-400" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-center">
          {t.appName}
        </h1>
        <p className="text-sm text-blue-100 mt-1 text-center">{t.tagline}</p>
      </div>
    );
  }

  if (state.welcomeGuideSeen) {
    return null;
  }

  const icons = [BookOpen, Headphones, Award];
  const slides = t.welcomeGuide.slides;
  const current = slides[step] || slides[0];
  const Icon = icons[step] || BookOpen;
  const isLast = step >= slides.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-guide-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {slides.map((_, idx) => (
              <span
                key={idx}
                className={`h-2 rounded-full transition-all ${
                  idx === step
                    ? 'w-7 bg-blue-900 dark:bg-teal-400'
                    : 'w-2 bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={markWelcomeGuideSeen}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            {t.welcomeGuide.skip}
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-teal-300 flex items-center justify-center">
          <Icon className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h2
            id="welcome-guide-title"
            className="font-display text-xl font-bold text-slate-900 dark:text-white"
          >
            {current.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {current.desc}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              ←
            </button>
          ) : (
            <span />
          )}

          {isLast ? (
            <button
              type="button"
              onClick={markWelcomeGuideSeen}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              {t.welcomeGuide.done}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(slides.length - 1, s + 1))}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
            >
              {t.welcomeGuide.next} →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
