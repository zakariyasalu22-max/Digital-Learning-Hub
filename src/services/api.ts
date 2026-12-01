import {
  AdminOverviewData,
  CertificateRecord,
  CourseLevel,
  CourseOutline,
  CurrentAffairsResponse,
  ExamDefinition,
  ExamLessonContent,
  ExamMockResult,
  ExamQuizQuestion,
  Language,
  LessonContent,
  LevelTestQuestion,
  MockInterviewFeedback,
  PracticalReviewResult,
  PregenStatusData,
  PublicAnnouncement,
  PublicHubConfig,
  QuizQuestion,
  QuizSessionQuestion,
  ResumeDraft,
} from '../types/hub';

function getDeviceHeader(): string {
  try {
    return localStorage.getItem('dlh_device_id_v1') || 'dev_browser';
  } catch {
    return 'dev_browser';
  }
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-device-id': getDeviceHeader(),
      ...(options?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => requestJson<{ status: string; devTestMode: boolean; aiPaused?: boolean }>('/api/health'),

  getPublicConfig: () => requestJson<PublicHubConfig>('/api/public/config'),

  getOutline: (courseId: string, level: CourseLevel, uiLang: Language) =>
    requestJson<{ outline: CourseOutline; cached: boolean }>('/api/outline', {
      method: 'POST',
      body: JSON.stringify({ courseId, level, uiLang }),
    }),

  getLesson: (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language
  ) =>
    requestJson<{ lesson: LessonContent; cached: boolean }>('/api/lesson', {
      method: 'POST',
      body: JSON.stringify({ courseId, level, moduleIndex, lessonIndex, uiLang }),
    }),

  streamLesson: async (
    params: {
      courseId: string;
      level: CourseLevel;
      moduleIndex: number;
      lessonIndex: number;
      uiLang: Language;
    },
    handlers: {
      onMeta?: (meta: { title: string; summary: string; outline?: CourseOutline }) => void;
      onDraftUpdate?: (lesson: Partial<LessonContent>) => void;
      onDraftComplete?: (lesson: LessonContent) => void;
      onVerified?: (data: { lesson: LessonContent; cached: boolean; outline?: CourseOutline }) => void;
      onVerificationFailed?: (message: string) => void;
    },
    signal?: AbortSignal
  ): Promise<void> => {
    const attempt = async (timeoutMs: number) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(new Error('Lesson loading timed out.')), timeoutMs);
      const onParentAbort = () => controller.abort();
      signal?.addEventListener('abort', onParentAbort, { once: true });

      try {
        const res = await fetch('/api/lesson/stream', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-device-id': getDeviceHeader(),
          },
          body: JSON.stringify(params),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Request failed (${res.status})`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let gotVerifiedOrFail = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const lines = frame.split('\n');
            let evName = 'message';
            const dataLines: string[] = [];
            for (const line of lines) {
              if (line.startsWith('event:')) evName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
            }
            if (!dataLines.length) continue;
            const payload = JSON.parse(dataLines.join('\n'));
            if (evName === 'meta') handlers.onMeta?.(payload);
            else if (evName === 'draft_update' && payload?.lesson) handlers.onDraftUpdate?.(payload.lesson);
            else if (evName === 'draft_complete' && payload?.lesson) handlers.onDraftComplete?.(payload.lesson);
            else if (evName === 'verified' && payload?.lesson) {
              gotVerifiedOrFail = true;
              handlers.onVerified?.(payload);
            } else if (evName === 'verification_failed' || evName === 'error') {
              gotVerifiedOrFail = true;
              handlers.onVerificationFailed?.(payload?.error || 'Could not verify lesson.');
            }
          }
        }
        if (!gotVerifiedOrFail) {
          throw new Error('Lesson stream ended before verification finished.');
        }
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', onParentAbort);
      }
    };

    try {
      await attempt(45000);
    } catch (err) {
      if (signal?.aborted) return;
      // Automatic single retry on transient timeout/network error
      await attempt(45000);
    }
  },

  prefetchCachedLessons: (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language
  ) =>
    requestJson<{ lessons: LessonContent[] }>('/api/lessons/prefetch-cached', {
      method: 'POST',
      body: JSON.stringify({ courseId, level, moduleIndex, lessonIndex, uiLang }),
    }),

  reportLessonMistake: (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language,
    reason: string
  ) =>
    requestJson<{ updated: boolean; lesson: LessonContent; message: string }>('/api/lesson/report', {
      method: 'POST',
      body: JSON.stringify({ courseId, level, moduleIndex, lessonIndex, uiLang, reason }),
    }),

  downloadLessonPdf: async (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language,
    mode: 'notes' | 'slides'
  ): Promise<Blob> => {
    const res = await fetch('/api/lesson/pdf', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-id': getDeviceHeader(),
      },
      body: JSON.stringify({ courseId, level, moduleIndex, lessonIndex, uiLang, mode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not generate PDF');
    }
    return res.blob();
  },

  fetchTtsAudioUrl: async (text: string, langHint: string): Promise<string> => {
    const blob = await api.fetchTtsAudioBlobStrict(text, langHint);
    return URL.createObjectURL(blob);
  },

  fetchTtsAudioBlobStrict: async (text: string, langHint: string): Promise<Blob> => {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-id': getDeviceHeader(),
      },
      body: JSON.stringify({ text, langHint }),
    });
    if (!res.ok || res.status === 204) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Cloud audio unavailable (${res.status}). Please tap Retry.`);
    }
    const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
    if (contentType && !contentType.includes('audio') && !contentType.includes('octet-stream')) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Server returned an invalid audio response. Please tap Retry.');
    }
    const rawBlob = await res.blob();
    if (rawBlob.size <= 256) {
      throw new Error('Generated audio was empty. Please tap Retry.');
    }
    const header = new Uint8Array(await rawBlob.slice(0, 12).arrayBuffer());
    const isRiffWav =
      header.length >= 12 &&
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x41 &&
      header[10] === 0x56 &&
      header[11] === 0x45;
    if (!isRiffWav) {
      throw new Error('Audio format verification failed. Please tap Retry.');
    }
    return rawBlob.type === 'audio/wav' ? rawBlob : new Blob([rawBlob], { type: 'audio/wav' });
  },

  fetchTtsAudioBlob: async (text: string, langHint: string): Promise<Blob | null> => {
    try {
      return await api.fetchTtsAudioBlobStrict(text, langHint);
    } catch {
      return null;
    }
  },

  askTutor: (payload: {
    courseId?: string;
    level?: CourseLevel;
    moduleIndex?: number;
    lessonIndex?: number;
    lessonTitle?: string;
    uiLang: Language;
    message: string;
    history: { role: 'user' | 'assistant'; text: string }[];
  }) =>
    requestJson<{ reply: string }>('/api/tutor/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startQuiz: (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language
  ) =>
    requestJson<{ questions: QuizSessionQuestion[] }>('/api/quiz/start', {
      method: 'POST',
      body: JSON.stringify({ courseId, level, moduleIndex, lessonIndex, uiLang }),
    }),

  checkQuizAnswer: (payload: {
    courseId: string;
    level: CourseLevel;
    moduleIndex: number;
    lessonIndex: number;
    uiLang: Language;
    questionId: string;
    answer: string | Record<string, string>;
  }) =>
    requestJson<{
      correct: boolean;
      correctAnswer: string | Record<string, string>;
      explanation: string;
      question: QuizQuestion;
    }>('/api/quiz/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reportQuizQuestion: (courseId: string, questionId: string) =>
    requestJson<{ reported: boolean }>('/api/quiz/report', {
      method: 'POST',
      body: JSON.stringify({ courseId, questionId }),
    }),

  getOfflineQuizPack: (
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language
  ) =>
    requestJson<{ questions: QuizQuestion[] }>('/api/quiz/offline-pack', {
      method: 'POST',
      body: JSON.stringify({ courseId, level, moduleIndex, lessonIndex, uiLang }),
    }),

  getSpeakingPrompt: (payload: {
    courseId: string;
    level: CourseLevel;
    mode: 'listen_repeat' | 'daily_conversation' | 'role_play';
    scenario?: string;
    uiLang: Language;
  }) =>
    requestJson<{ promptSentence: string; pronunciation: string; meaning: string }>(
      '/api/speaking/prompt',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  evaluateSpeaking: (payload: {
    courseId: string;
    level: CourseLevel;
    mode: 'listen_repeat' | 'daily_conversation' | 'role_play';
    scenario?: string;
    uiLang: Language;
    promptSentence?: string;
    audioBase64?: string;
    mimeType?: string;
    typedText?: string;
  }) =>
    requestJson<{
      heardText: string;
      aiReply: string;
      aiReplyTranslation: string;
      correctedSentence: string;
      correctionMeaning: string;
      tip: string;
    }>('/api/speaking/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startExam: (payload: {
    courseId: string;
    level: CourseLevel;
    uiLang: Language;
    completedLessonCount: number;
    totalLessonCount: number;
    devTestMode?: boolean;
  }) =>
    requestJson<{
      sessionId: string;
      startedAt: number;
      expiresAt: number;
      serverNow: number;
      questions: QuizSessionQuestion[];
      savedAnswers: Record<string, string>;
    }>('/api/exam/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getExamSession: (sessionId: string) =>
    requestJson<{
      sessionId: string;
      courseId: string;
      level: CourseLevel;
      uiLang: Language;
      startedAt: number;
      expiresAt: number;
      serverNow: number;
      submitted: boolean;
      score?: number;
      passed?: boolean;
      topicsToRevise?: string[];
      certificateIssuedId?: string;
      questions: QuizSessionQuestion[];
      savedAnswers: Record<string, string>;
    }>(`/api/exam/session/${encodeURIComponent(sessionId)}`),

  saveExamAnswer: (sessionId: string, questionId: string, answer: string) =>
    requestJson<{ saved: boolean }>('/api/exam/answer', {
      method: 'POST',
      body: JSON.stringify({ sessionId, questionId, answer }),
    }),

  submitExam: (sessionId: string, answers: Record<string, string>) =>
    requestJson<{
      sessionId: string;
      score: number;
      passed: boolean;
      correctCount: number;
      total: number;
      topicsToRevise: string[];
      retakeAvailableAt?: number;
    }>('/api/exam/submit', {
      method: 'POST',
      body: JSON.stringify({ sessionId, answers }),
    }),

  issueCertificate: (sessionId: string, fullName: string) =>
    requestJson<{ certificate: CertificateRecord }>('/api/certificates/issue', {
      method: 'POST',
      body: JSON.stringify({ sessionId, fullName }),
    }),

  verifyCertificate: (certId: string) =>
    requestJson<{ valid: boolean; certificate?: CertificateRecord }>(
      `/api/certificates/verify/${encodeURIComponent(certId)}`
    ),

  // Step 6: Level test, Practical Tasks, Career Tools, Backup, Feedback
  startLevelTest: (courseId: string, uiLang: Language) =>
    requestJson<{ questions: LevelTestQuestion[] }>('/api/level-test/start', {
      method: 'POST',
      body: JSON.stringify({ courseId, uiLang }),
    }),

  submitLevelTest: (courseId: string, uiLang: Language, answers: Record<string, string>) =>
    requestJson<{ score: number; correctCount: number; total: number; recommendedLevel: CourseLevel }>(
      '/api/level-test/submit',
      {
        method: 'POST',
        body: JSON.stringify({ courseId, uiLang, answers }),
      }
    ),

  reviewPracticalTask: (payload: {
    courseId: string;
    uiLang: Language;
    fileName?: string;
    textContent?: string;
    base64Image?: string;
    mimeType?: string;
  }) =>
    requestJson<PracticalReviewResult>('/api/practical-task/review', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMockInterviewPrompt: (targetRole: string, uiLang: Language) =>
    requestJson<{ question: string; tip: string }>('/api/mock-interview/prompt', {
      method: 'POST',
      body: JSON.stringify({ targetRole, uiLang }),
    }),

  evaluateMockInterview: (payload: {
    targetRole: string;
    question: string;
    uiLang: Language;
    audioBase64?: string;
    mimeType?: string;
    typedText?: string;
  }) =>
    requestJson<MockInterviewFeedback>('/api/mock-interview/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  downloadResumePdf: async (resume: ResumeDraft): Promise<Blob> => {
    const res = await fetch('/api/resume/pdf', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-id': getDeviceHeader(),
      },
      body: JSON.stringify({ resume }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not generate Resume PDF');
    }
    return res.blob();
  },

  createBackup: (payload: {
    enrolledCourses: unknown[];
    completedLessons: string[];
    bookmarks: unknown[];
    quizScores: Record<string, unknown>;
    certificateIds: string[];
    streakDays: number;
    lastStudyDate?: string;
    earnedBadges: string[];
  }) =>
    requestJson<{ code: string; createdAt: string }>('/api/backup/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  restoreBackup: (code: string) =>
    requestJson<{
      backup: {
        code: string;
        createdAt: string;
        enrolledCourses: {
          courseId: string;
          level: CourseLevel;
          startedAt: string;
          lastOpened?: { moduleIndex: number; lessonIndex: number; title?: string };
        }[];
        completedLessons: string[];
        bookmarks: {
          courseId: string;
          level: CourseLevel;
          moduleIndex?: number;
          lessonIndex?: number;
          title: string;
          savedAt: string;
        }[];
        quizScores: Record<string, any>;
        certificateIds: string[];
        streakDays: number;
        lastStudyDate?: string;
        earnedBadges: string[];
      };
      certificates: CertificateRecord[];
    }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  deleteBackup: (code: string) =>
    requestJson<{ deleted: boolean }>('/api/backup/delete', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  submitFeedback: (payload: {
    rating: number;
    category: string;
    message: string;
    uiLang: Language;
    website?: string;
  }) =>
    requestJson<{ submitted: boolean }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logClientError: (source: string, message: string) =>
    requestJson<{ logged: boolean }>('/api/logs/error', {
      method: 'POST',
      body: JSON.stringify({ source, message }),
    }).catch(() => ({ logged: false })),

  // Step 7: Owner Admin APIs
  getAdminOverview: (idToken: string) =>
    requestJson<AdminOverviewData>('/api/admin/overview', {
      headers: { Authorization: `Bearer ${idToken}` },
    }),

  adminToggleAi: (idToken: string, paused: boolean) =>
    requestJson<{ aiPaused: boolean }>('/api/admin/toggle-ai', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ paused }),
    }),

  adminSetAnnouncement: (idToken: string, ann: { active: boolean; en: string; ml: string }) =>
    requestJson<{ announcement: PublicAnnouncement }>('/api/admin/announcement', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(ann),
    }),

  adminHideLesson: (idToken: string, key: string, hidden: boolean) =>
    requestJson<{ hiddenLessons: string[] }>('/api/admin/lesson/hide', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ key, hidden }),
    }),

  adminRegenerateLesson: (
    idToken: string,
    payload: {
      courseId: string;
      level: CourseLevel;
      moduleIndex: number;
      lessonIndex: number;
      uiLang: Language;
    }
  ) =>
    requestJson<{ regenerated: boolean }>('/api/admin/lesson/regenerate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(payload),
    }),

  // Step 9: Verified Job Matching & Safety Screening
  matchJobs: (
    idToken: string,
    payload: {
      skills: string[];
      completedCourseTitles: string[];
      jobs: { jobId: string; title: string; companyName: string; skills: string[] }[];
      uiLang: Language;
    }
  ) =>
    requestJson<{
      matches: {
        jobId: string;
        reason: string;
        missingSkills: string[];
        suggestedCourseIds: string[];
      }[];
    }>('/api/jobs/match', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(payload),
    }),

  getAdminPregenStatus: (idToken: string) =>
    requestJson<PregenStatusData>('/api/admin/pregen/status', {
      headers: { Authorization: `Bearer ${idToken}` },
    }),

  controlAdminPregen: (
    idToken: string,
    action: 'start' | 'pause' | 'resume' | 'retry_failed' | 'set_cost_limit',
    dailyCostLimitUsd?: number
  ) =>
    requestJson<PregenStatusData>('/api/admin/pregen/control', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ action, dailyCostLimitUsd }),
    }),

  screenSafety: (
    idToken: string,
    payload: {
      contentType:
        | 'job'
        | 'post'
        | 'comment'
        | 'message'
        | 'teacher_profile'
        | 'class_request'
        | 'review'
        | 'class_note';
      text: string;
    }
  ) =>
    requestJson<{ safe: boolean; asksForMoney: boolean; reason: string }>('/api/safety/screen', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(payload),
    }),

  // Step 12 Admin TTS Cap + Step 14 & 15 Exam Preparation
  adminSetTtsLimit: (idToken: string, ttsDailyLimit: number) =>
    requestJson<{ ttsDailyLimit: number }>('/api/admin/tts-limit', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ ttsDailyLimit }),
    }),

  getExamsCatalog: () =>
    requestJson<{ exams: ExamDefinition[]; notice: string }>('/api/exams'),

  adminUpsertExam: (idToken: string, exam: Partial<ExamDefinition>) =>
    requestJson<{ exam: ExamDefinition; exams: ExamDefinition[] }>('/api/admin/exams', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ exam }),
    }),

  adminUploadSyllabusPdf: (idToken: string, examId: string, base64Pdf: string) =>
    requestJson<{ exam: ExamDefinition; exams: ExamDefinition[] }>('/api/admin/exams/syllabus-pdf', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ examId, base64Pdf }),
    }),

  getExamLesson: (examId: string, chapterId: string, uiLang: Language) =>
    requestJson<{ lesson: ExamLessonContent; cached: boolean }>('/api/exams/lesson', {
      method: 'POST',
      body: JSON.stringify({ examId, chapterId, uiLang }),
    }),

  downloadExamLessonPdf: async (examId: string, chapterId: string, uiLang: Language): Promise<Blob> => {
    const res = await fetch('/api/exams/pdf', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-id': getDeviceHeader(),
      },
      body: JSON.stringify({ examId, chapterId, uiLang }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not generate study PDF');
    }
    return res.blob();
  },

  getExamQuiz: (examId: string, chapterId: string, mode: 'topic' | 'daily', uiLang: Language) =>
    requestJson<{ questions: ExamQuizQuestion[] }>('/api/exams/quiz', {
      method: 'POST',
      body: JSON.stringify({ examId, chapterId, mode, uiLang }),
    }),

  startExamMock: (examId: string, uiLang: Language, questionCount = 15) =>
    requestJson<{
      sessionId: string;
      examId: string;
      startedAt: number;
      expiresAt: number;
      marksPerCorrect: number;
      negativeMarkingFactor: number;
      questions: {
        id: string;
        topic: string;
        prompt: string;
        options: string[];
        difficulty: 'easy' | 'medium' | 'hard';
      }[];
    }>('/api/exams/mock/start', {
      method: 'POST',
      body: JSON.stringify({ examId, uiLang, questionCount }),
    }),

  submitExamMock: (sessionId: string, answers: Record<string, string>) =>
    requestJson<
      ExamMockResult & {
        review?: {
          questionId: string;
          topic: string;
          prompt: string;
          selectedAnswer: string;
          correctAnswer: string;
          isCorrect: boolean;
          explanation: string;
        }[];
      }
    >('/api/exams/mock/submit', {
      method: 'POST',
      body: JSON.stringify({ sessionId, answers }),
    }),

  getCurrentAffairs: (lang: Language) =>
    requestJson<{ data: CurrentAffairsResponse; cached: boolean }>(
      `/api/exams/current-affairs?lang=${lang}`
    ),

  reportExamMistake: (payload: {
    examId: string;
    chapterId?: string;
    questionId?: string;
    uiLang: Language;
    reason: string;
  }) =>
    requestJson<{ reported: boolean }>('/api/exams/report', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminResolveExamReport: (idToken: string, reportId: string) =>
    requestJson<{ fixed: boolean; message: string }>('/api/admin/exams/report-fix', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ reportId }),
    }),
};


