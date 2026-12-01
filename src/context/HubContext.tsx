import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  CertificateRecord,
  CourseLevel,
  ExamMockResult,
  ExamStudyPlan,
  Language,
  QuizQuestion,
  ResumeDraft,
  SpeakingSessionRecord,
  TextSize,
  ThemeMode,
  TutorMessage,
  UserLocalState,
  WrongQuestionRecord,
} from '../types/hub';

const STORAGE_KEY = 'dlh_user_state_v1';
const DEVICE_KEY = 'dlh_device_id_v1';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayIso(): string {
  return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getOrCreateDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'dev_browser';
  }
}

export const EMPTY_RESUME_DRAFT: ResumeDraft = {
  template: 'modern',
  fullName: '',
  email: '',
  phone: '',
  location: '',
  summary: '',
  skills: '',
  languages: '',
  education: [{ school: '', degree: '', year: '' }],
  experience: [{ role: '', company: '', duration: '', details: '' }],
};

const DEFAULT_STATE: UserLocalState = {
  language: 'en',
  lessonLang: 'en',
  theme: 'light',
  textSize: 'medium',
  welcomeGuideSeen: false,
  enrolledCourses: [],
  completedLessons: [],
  bookmarks: [],
  quizScores: {},
  wrongQuestions: [],
  masteredFlashcards: [],
  speakingSessions: [],
  certificates: [],
  audioPositions: {},
  tutorChats: {},
  streakDays: 0,
  dailyMinutesGoal: 10,
  todayMinutesStudied: 0,
  todayStudiedDate: todayIso(),
  earnedBadges: [],
  levelTestResults: {},
  resumeDraft: EMPTY_RESUME_DRAFT,
  examStudyPlans: {},
  examMockHistory: [],
  examQuizScores: {},
};

function loadInitialState(): UserLocalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<UserLocalState>;
    const merged: UserLocalState = { ...DEFAULT_STATE, ...parsed };
    if (!merged.lessonLang) {
      merged.lessonLang = parsed.language === 'ml' ? 'ml' : 'en';
    }
    merged.language = 'en';
    if (merged.todayStudiedDate !== todayIso()) {
      merged.todayMinutesStudied = 0;
      merged.todayStudiedDate = todayIso();
    }
    if (!merged.resumeDraft) {
      merged.resumeDraft = EMPTY_RESUME_DRAFT;
    }
    return merged;
  } catch {
    return DEFAULT_STATE;
  }
}

function computeBadges(prev: UserLocalState, nextCompletedCount: number, nextStreak: number): string[] {
  const badges = new Set<string>(prev.earnedBadges || []);
  if (nextCompletedCount >= 1) badges.add('first_lesson');
  if (nextCompletedCount >= 5) badges.add('five_lessons');
  if (nextStreak >= 3) badges.add('streak_3');
  if (nextStreak >= 7) badges.add('streak_7');
  if (Object.keys(prev.quizScores).length >= 1) badges.add('first_quiz');
  if (prev.speakingSessions.length >= 1) badges.add('speaker');
  if (prev.certificates.length >= 1) badges.add('certified');
  return Array.from(badges);
}

export function lessonCoordKey(
  courseId: string,
  level: CourseLevel,
  moduleIndex: number,
  lessonIndex: number
): string {
  return `${courseId}:${level}:${moduleIndex}:${lessonIndex}`;
}

interface HubContextValue {
  state: UserLocalState;
  lang: Language;
  lessonLang: Language;
  deviceId: string;
  needsLanguageChoice: boolean;
  setLanguage: (lang: Language) => void;
  setLessonLang: (lang: Language) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setTextSize: (size: TextSize) => void;
  markWelcomeGuideSeen: () => void;
  enrollCourse: (courseId: string, level: CourseLevel) => void;
  setLastOpened: (courseId: string, level: CourseLevel, moduleIndex: number, lessonIndex: number, title?: string) => void;
  toggleLessonComplete: (courseId: string, level: CourseLevel, moduleIndex: number, lessonIndex: number) => void;
  isLessonCompleted: (courseId: string, level: CourseLevel, moduleIndex: number, lessonIndex: number) => boolean;
  toggleBookmark: (item: {
    courseId: string;
    level: CourseLevel;
    moduleIndex?: number;
    lessonIndex?: number;
    title: string;
  }) => void;
  isBookmarked: (courseId: string, level: CourseLevel, moduleIndex?: number, lessonIndex?: number) => boolean;
  saveQuizScore: (courseId: string, level: CourseLevel, moduleIndex: number, lessonIndex: number, score: number, total: number) => void;
  addWrongQuestion: (params: {
    courseId: string;
    level: CourseLevel;
    moduleIndex: number;
    lessonIndex: number;
    lessonTitle: string;
    question: QuizQuestion;
  }) => void;
  advanceWrongQuestion: (recordId: string) => void;
  toggleMasteredFlashcard: (cardId: string) => void;
  resetLessonFlashcards: (prefix: string) => void;
  addSpeakingSession: (session: SpeakingSessionRecord) => void;
  addCertificate: (cert: CertificateRecord) => void;
  saveAudioPosition: (lessonKeyStr: string, sectionIdx: number) => void;
  addTutorMessage: (chatKey: string, msg: TutorMessage) => void;
  clearTutorChat: (chatKey: string) => void;
  setActiveExamSessionId: (sessionId?: string) => void;
  recordStudyMinutes: (minutes: number) => void;
  setDailyMinutesGoal: (minutes: number) => void;
  setReminderTime: (time?: string) => void;
  saveLevelTestResult: (courseId: string, recommendedLevel: CourseLevel, score: number) => void;
  saveResumeDraft: (draft: ResumeDraft) => void;
  setLastBackupCode: (code?: string) => void;
  restoreFromBackupPayload: (payload: {
    enrolledCourses: UserLocalState['enrolledCourses'];
    completedLessons: string[];
    bookmarks: UserLocalState['bookmarks'];
    quizScores: UserLocalState['quizScores'];
    certificates: CertificateRecord[];
    streakDays: number;
    lastStudyDate?: string;
    earnedBadges: string[];
  }) => void;
  acceptExamDisclaimer: () => void;
  saveExamStudyPlan: (plan: ExamStudyPlan) => void;
  recordExamMockResult: (result: ExamMockResult) => void;
  recordExamQuizScore: (examId: string, chapterId: string, score: number, total: number) => void;
  resetAllData: () => void;
}

const HubContext = createContext<HubContextValue | null>(null);

export const HubProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<UserLocalState>(loadInitialState);
  const [deviceId] = useState<string>(getOrCreateDeviceId);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', state.theme === 'dark');
    root.setAttribute('data-text-size', state.textSize);
    root.setAttribute('lang', 'en');
  }, [state.theme, state.textSize]);

  const lang: Language = 'en';
  const lessonLang: Language = state.lessonLang === 'ml' ? 'ml' : 'en';
  const needsLanguageChoice = false;

  const updateStreakAndMinutes = (prev: UserLocalState, addMins: number) => {
    const today = todayIso();
    const yest = yesterdayIso();
    let nextStreak = prev.streakDays || 0;
    if (prev.lastStudyDate === today) {
      nextStreak = Math.max(1, nextStreak);
    } else if (prev.lastStudyDate === yest) {
      nextStreak += 1;
    } else {
      nextStreak = 1;
    }
    const baseTodayMins = prev.todayStudiedDate === today ? prev.todayMinutesStudied || 0 : 0;
    return {
      streakDays: nextStreak,
      lastStudyDate: today,
      todayStudiedDate: today,
      todayMinutesStudied: baseTodayMins + addMins,
    };
  };

  const setLanguage = (nextLang: Language) =>
    setState((prev) => ({ ...prev, language: 'en', lessonLang: nextLang }));
  const setLessonLang = (nextLang: Language) =>
    setState((prev) => ({ ...prev, language: 'en', lessonLang: nextLang }));
  const setTheme = (theme: ThemeMode) => setState((prev) => ({ ...prev, theme }));
  const toggleTheme = () => setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  const setTextSize = (textSize: TextSize) => setState((prev) => ({ ...prev, textSize }));
  const markWelcomeGuideSeen = () => setState((prev) => ({ ...prev, welcomeGuideSeen: true }));

  const enrollCourse = (courseId: string, level: CourseLevel) => {
    setState((prev) => {
      const exists = prev.enrolledCourses.some((c) => c.courseId === courseId && c.level === level);
      if (exists) return prev;
      return {
        ...prev,
        enrolledCourses: [
          { courseId, level, startedAt: new Date().toISOString() },
          ...prev.enrolledCourses,
        ],
      };
    });
  };

  const setLastOpened = (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    title?: string
  ) => {
    setState((prev) => {
      const idx = prev.enrolledCourses.findIndex((c) => c.courseId === courseId && c.level === level);
      const updatedEntry = {
        ...(idx >= 0 ? prev.enrolledCourses[idx] : { courseId, level, startedAt: new Date().toISOString() }),
        lastOpened: { moduleIndex, lessonIndex, title },
      };
      const rest = prev.enrolledCourses.filter((c) => !(c.courseId === courseId && c.level === level));
      const streakPatch = updateStreakAndMinutes(prev, 2);
      const badges = computeBadges(prev, prev.completedLessons.length, streakPatch.streakDays);
      return {
        ...prev,
        ...streakPatch,
        earnedBadges: badges,
        enrolledCourses: [updatedEntry, ...rest],
      };
    });
  };

  const toggleLessonComplete = (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number
  ) => {
    const key = lessonCoordKey(courseId, level, moduleIndex, lessonIndex);
    setState((prev) => {
      const exists = prev.completedLessons.includes(key);
      const nextCompleted = exists
        ? prev.completedLessons.filter((k) => k !== key)
        : [...prev.completedLessons, key];
      const streakPatch = exists ? {} : updateStreakAndMinutes(prev, 8);
      const nextStreak = 'streakDays' in streakPatch ? (streakPatch.streakDays as number) : prev.streakDays || 0;
      return {
        ...prev,
        ...streakPatch,
        completedLessons: nextCompleted,
        earnedBadges: computeBadges(prev, nextCompleted.length, nextStreak),
      };
    });
  };

  const isLessonCompleted = (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number
  ) => state.completedLessons.includes(lessonCoordKey(courseId, level, moduleIndex, lessonIndex));

  const toggleBookmark = (item: {
    courseId: string;
    level: CourseLevel;
    moduleIndex?: number;
    lessonIndex?: number;
    title: string;
  }) => {
    setState((prev) => {
      const exists = prev.bookmarks.some(
        (b) =>
          b.courseId === item.courseId &&
          b.level === item.level &&
          b.moduleIndex === item.moduleIndex &&
          b.lessonIndex === item.lessonIndex
      );
      if (exists) {
        return {
          ...prev,
          bookmarks: prev.bookmarks.filter(
            (b) =>
              !(
                b.courseId === item.courseId &&
                b.level === item.level &&
                b.moduleIndex === item.moduleIndex &&
                b.lessonIndex === item.lessonIndex
              )
          ),
        };
      }
      return {
        ...prev,
        bookmarks: [{ ...item, savedAt: new Date().toISOString() }, ...prev.bookmarks],
      };
    });
  };

  const isBookmarked = (courseId: string, level: CourseLevel, moduleIndex?: number, lessonIndex?: number) =>
    state.bookmarks.some(
      (b) =>
        b.courseId === courseId &&
        b.level === level &&
        b.moduleIndex === moduleIndex &&
        b.lessonIndex === lessonIndex
    );

  const saveQuizScore = (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    score: number,
    total: number
  ) => {
    const key = lessonCoordKey(courseId, level, moduleIndex, lessonIndex);
    setState((prev) => {
      const nextScores = {
        ...prev.quizScores,
        [key]: { key, courseId, level, score, total, completedAt: new Date().toISOString() },
      };
      const streakPatch = updateStreakAndMinutes(prev, 4);
      const nextState = { ...prev, ...streakPatch, quizScores: nextScores };
      return {
        ...nextState,
        earnedBadges: computeBadges(nextState, nextState.completedLessons.length, streakPatch.streakDays),
      };
    });
  };

  const addWrongQuestion = (params: {
    courseId: string;
    level: CourseLevel;
    moduleIndex: number;
    lessonIndex: number;
    lessonTitle: string;
    question: QuizQuestion;
  }) => {
    const id = `${params.courseId}:${params.level}:${params.moduleIndex}:${params.lessonIndex}:${params.question.id}`;
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    setState((prev) => {
      const filtered = prev.wrongQuestions.filter((w) => w.id !== id);
      const record: WrongQuestionRecord = {
        id,
        courseId: params.courseId,
        level: params.level,
        moduleIndex: params.moduleIndex,
        lessonIndex: params.lessonIndex,
        lessonTitle: params.lessonTitle,
        question: params.question,
        missedAt: new Date(now).toISOString(),
        nextReviewAt: new Date(now + oneDayMs).toISOString(),
        reviewStage: 0,
      };
      return { ...prev, wrongQuestions: [record, ...filtered] };
    });
  };

  const advanceWrongQuestion = (recordId: string) => {
    const dayIntervals = [1, 3, 7];
    setState((prev) => {
      const updated = prev.wrongQuestions
        .map((w) => {
          if (w.id !== recordId) return w;
          const nextStage = w.reviewStage + 1;
          if (nextStage >= dayIntervals.length) return null;
          const nextMs = Date.now() + dayIntervals[nextStage] * 24 * 60 * 60 * 1000;
          return {
            ...w,
            reviewStage: nextStage,
            nextReviewAt: new Date(nextMs).toISOString(),
          };
        })
        .filter(Boolean) as WrongQuestionRecord[];
      const streakPatch = updateStreakAndMinutes(prev, 2);
      return { ...prev, ...streakPatch, wrongQuestions: updated };
    });
  };

  const toggleMasteredFlashcard = (cardId: string) => {
    setState((prev) => {
      const exists = prev.masteredFlashcards.includes(cardId);
      return {
        ...prev,
        masteredFlashcards: exists
          ? prev.masteredFlashcards.filter((id) => id !== cardId)
          : [...prev.masteredFlashcards, cardId],
      };
    });
  };

  const resetLessonFlashcards = (prefix: string) => {
    setState((prev) => ({
      ...prev,
      masteredFlashcards: prev.masteredFlashcards.filter((id) => !id.startsWith(prefix)),
    }));
  };

  const addSpeakingSession = (session: SpeakingSessionRecord) => {
    setState((prev) => {
      const streakPatch = updateStreakAndMinutes(prev, 3);
      const nextSessions = [session, ...prev.speakingSessions].slice(0, 50);
      const nextState = { ...prev, ...streakPatch, speakingSessions: nextSessions };
      return {
        ...nextState,
        earnedBadges: computeBadges(nextState, nextState.completedLessons.length, streakPatch.streakDays),
      };
    });
  };

  const addCertificate = (cert: CertificateRecord) => {
    setState((prev) => {
      const exists = prev.certificates.some((c) => c.certId === cert.certId);
      if (exists) return prev;
      const nextCerts = [cert, ...prev.certificates];
      const nextState = { ...prev, certificates: nextCerts };
      return {
        ...nextState,
        earnedBadges: computeBadges(nextState, nextState.completedLessons.length, nextState.streakDays || 0),
      };
    });
  };

  const saveAudioPosition = (lessonKeyStr: string, sectionIdx: number) => {
    setState((prev) => ({
      ...prev,
      audioPositions: { ...prev.audioPositions, [lessonKeyStr]: sectionIdx },
    }));
  };

  const addTutorMessage = (chatKey: string, msg: TutorMessage) => {
    setState((prev) => {
      const existing = prev.tutorChats[chatKey] || [];
      return {
        ...prev,
        tutorChats: {
          ...prev.tutorChats,
          [chatKey]: [...existing, msg].slice(-40),
        },
      };
    });
  };

  const clearTutorChat = (chatKey: string) => {
    setState((prev) => ({
      ...prev,
      tutorChats: { ...prev.tutorChats, [chatKey]: [] },
    }));
  };

  const setActiveExamSessionId = (activeExamSessionId?: string) => {
    setState((prev) => ({ ...prev, activeExamSessionId }));
  };

  const recordStudyMinutes = (minutes: number) => {
    setState((prev) => {
      const streakPatch = updateStreakAndMinutes(prev, minutes);
      return {
        ...prev,
        ...streakPatch,
        earnedBadges: computeBadges(prev, prev.completedLessons.length, streakPatch.streakDays),
      };
    });
  };

  const setDailyMinutesGoal = (dailyMinutesGoal: number) => {
    setState((prev) => ({ ...prev, dailyMinutesGoal }));
  };

  const setReminderTime = (reminderTime?: string) => {
    setState((prev) => ({ ...prev, reminderTime }));
  };

  const saveLevelTestResult = (courseId: string, recommendedLevel: CourseLevel, score: number) => {
    setState((prev) => ({
      ...prev,
      levelTestResults: {
        ...(prev.levelTestResults || {}),
        [courseId]: { recommendedLevel, score, takenAt: new Date().toISOString() },
      },
    }));
  };

  const saveResumeDraft = (resumeDraft: ResumeDraft) => {
    setState((prev) => ({ ...prev, resumeDraft }));
  };

  const setLastBackupCode = (lastBackupCode?: string) => {
    setState((prev) => ({ ...prev, lastBackupCode }));
  };

  const restoreFromBackupPayload = (payload: {
    enrolledCourses: UserLocalState['enrolledCourses'];
    completedLessons: string[];
    bookmarks: UserLocalState['bookmarks'];
    quizScores: UserLocalState['quizScores'];
    certificates: CertificateRecord[];
    streakDays: number;
    lastStudyDate?: string;
    earnedBadges: string[];
  }) => {
    setState((prev) => {
      const mergedCertsMap = new Map<string, CertificateRecord>();
      [...prev.certificates, ...payload.certificates].forEach((c) => mergedCertsMap.set(c.certId, c));
      const completedSet = new Set([...prev.completedLessons, ...payload.completedLessons]);
      return {
        ...prev,
        enrolledCourses: payload.enrolledCourses.length ? payload.enrolledCourses : prev.enrolledCourses,
        completedLessons: Array.from(completedSet),
        bookmarks: payload.bookmarks.length ? payload.bookmarks : prev.bookmarks,
        quizScores: { ...prev.quizScores, ...payload.quizScores },
        certificates: Array.from(mergedCertsMap.values()),
        streakDays: Math.max(prev.streakDays || 0, payload.streakDays || 0),
        lastStudyDate: payload.lastStudyDate || prev.lastStudyDate,
        earnedBadges: Array.from(new Set([...(prev.earnedBadges || []), ...(payload.earnedBadges || [])])),
      };
    });
  };

  const acceptExamDisclaimer = () => {
    setState((prev) => ({ ...prev, examDisclaimerAcceptedAt: new Date().toISOString() }));
  };

  const saveExamStudyPlan = (plan: ExamStudyPlan) => {
    setState((prev) => ({
      ...prev,
      examStudyPlans: {
        ...(prev.examStudyPlans || {}),
        [plan.examId]: plan,
      },
    }));
  };

  const recordExamMockResult = (result: ExamMockResult) => {
    setState((prev) => {
      const streakPatch = updateStreakAndMinutes(prev, 10);
      return {
        ...prev,
        ...streakPatch,
        examMockHistory: [result, ...(prev.examMockHistory || [])].slice(0, 40),
      };
    });
  };

  const recordExamQuizScore = (examId: string, chapterId: string, score: number, total: number) => {
    const key = `${examId}:${chapterId}`;
    setState((prev) => {
      const streakPatch = updateStreakAndMinutes(prev, 5);
      return {
        ...prev,
        ...streakPatch,
        examQuizScores: {
          ...(prev.examQuizScores || {}),
          [key]: { examId, topicId: chapterId, score, total, updatedAt: new Date().toISOString() },
        },
      };
    });
  };

  const resetAllData = () => {
    setState({ ...DEFAULT_STATE, language: 'en', lessonLang: state.lessonLang || 'en', welcomeGuideSeen: true });
  };

  return (
    <HubContext.Provider
      value={{
        state,
        lang,
        lessonLang,
        deviceId,
        needsLanguageChoice,
        setLanguage,
        setLessonLang,
        setTheme,
        toggleTheme,
        setTextSize,
        markWelcomeGuideSeen,
        enrollCourse,
        setLastOpened,
        toggleLessonComplete,
        isLessonCompleted,
        toggleBookmark,
        isBookmarked,
        saveQuizScore,
        addWrongQuestion,
        advanceWrongQuestion,
        toggleMasteredFlashcard,
        resetLessonFlashcards,
        addSpeakingSession,
        addCertificate,
        saveAudioPosition,
        addTutorMessage,
        clearTutorChat,
        setActiveExamSessionId,
        recordStudyMinutes,
        setDailyMinutesGoal,
        setReminderTime,
        saveLevelTestResult,
        saveResumeDraft,
        setLastBackupCode,
        restoreFromBackupPayload,
        acceptExamDisclaimer,
        saveExamStudyPlan,
        recordExamMockResult,
        recordExamQuizScore,
        resetAllData,
      }}
    >
      {children}
    </HubContext.Provider>
  );
};

export function useHub() {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used inside HubProvider');
  return ctx;
}

