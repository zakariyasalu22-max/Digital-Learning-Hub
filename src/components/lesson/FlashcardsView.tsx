import React, { useMemo, useState } from 'react';
import { Check, RotateCw } from 'lucide-react';
import { lessonCoordKey, useHub } from '../../context/HubContext';
import { getT } from '../../data/translations';
import { LessonContent } from '../../types/hub';

interface FlashcardsViewProps {
  lesson: LessonContent;
}

interface Flashcard {
  id: string;
  front: string;
  back: string;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({ lesson }) => {
  const { state, toggleMasteredFlashcard, resetLessonFlashcards } = useHub();
  const t = getT('en');
  const prefix = `${lessonCoordKey(lesson.courseId, lesson.level, lesson.moduleIndex, lesson.lessonIndex)}:fc:`;

  const allCards: Flashcard[] = useMemo(() => {
    const cards: Flashcard[] = [];
    lesson.difficultWords.forEach((dw, idx) => {
      cards.push({ id: `${prefix}dw:${idx}`, front: dw.word, back: dw.meaning });
    });
    lesson.keyPoints.forEach((kp, idx) => {
      cards.push({
        id: `${prefix}kp:${idx}`,
        front: `${t.lesson.keyPointsTitle} #${idx + 1}`,
        back: kp,
      });
    });
    (lesson.languageItems || []).forEach((li, idx) => {
      cards.push({
        id: `${prefix}li:${idx}`,
        front: `${li.script} (${li.pronunciation})`,
        back: li.meaning,
      });
    });
    return cards;
  }, [lesson, prefix, t]);

  const remaining = allCards.filter((c) => !state.masteredFlashcards.includes(c.id));
  const [cursor, setCursor] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (remaining.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <p className="font-display font-bold text-lg text-teal-700 dark:text-teal-300">
          {t.lesson.flashcards.allMastered}
        </p>
        <button
          type="button"
          onClick={() => {
            resetLessonFlashcards(prefix);
            setCursor(0);
            setFlipped(false);
          }}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-900 text-white text-sm font-semibold cursor-pointer"
        >
          {t.lesson.flashcards.resetCards}
        </button>
      </div>
    );
  }

  const card = remaining[cursor % remaining.length];

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
        <span>{t.lesson.flashcards.subtitle}</span>
        <span className="tabular-nums">
          {remaining.length} {t.lesson.flashcards.cardsRemaining}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className="w-full min-h-[240px] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col items-center justify-center text-center shadow-sm hover:border-blue-700 dark:hover:border-teal-400 transition-colors cursor-pointer"
      >
        <span className="text-xs font-semibold text-teal-700 dark:text-teal-300 mb-3">
          {flipped ? 'Back' : t.lesson.flashcards.tapToFlip}
        </span>
        <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-relaxed">
          {flipped ? card.back : card.front}
        </p>
      </button>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setFlipped(false);
            setCursor((c) => (c + 1) % remaining.length);
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCw className="w-4 h-4" />
          {t.lesson.flashcards.practiceAgain}
        </button>

        <button
          type="button"
          onClick={() => {
            toggleMasteredFlashcard(card.id);
            setFlipped(false);
            setCursor(0);
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
        >
          <Check className="w-4 h-4" />
          {t.lesson.flashcards.iKnowIt}
        </button>
      </div>
    </div>
  );
};
