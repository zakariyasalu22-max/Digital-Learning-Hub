import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  CertificateRecord,
  CourseLevel,
  CourseOutline,
  CurrentAffairsResponse,
  ExamDefinition,
  ExamLessonContent,
  ExamMistakeReport,
  ExamQuizQuestion,
  Language,
  LessonContent,
  PublicAnnouncement,
  QuizQuestion,
} from '../src/types/hub';
import { HUB_LIMITS } from './config';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_FILE = path.join(DATA_DIR, 'hub-db.json');
const TTS_DIR = path.join(DATA_DIR, 'tts');

export interface ServerExamQuestion extends QuizQuestion {
  topic: string;
}

export interface ServerLevelTestQuestion {
  id: string;
  difficulty: CourseLevel;
  prompt: string;
  options: string[];
  correctAnswer: string;
}

export interface LevelTestBank {
  courseId: string;
  uiLang: Language;
  questions: ServerLevelTestQuestion[];
  generatedAt: string;
}

export interface ExamBank {
  courseId: string;
  level: CourseLevel;
  uiLang: Language;
  questions: ServerExamQuestion[];
  generatedAt: string;
}

export interface QuizPool {
  courseId: string;
  level: CourseLevel;
  moduleIndex: number;
  lessonIndex: number;
  uiLang: Language;
  questions: QuizQuestion[];
  generatedAt: string;
}

export interface ExamSession {
  sessionId: string;
  deviceId: string;
  courseId: string;
  level: CourseLevel;
  uiLang: Language;
  questionIds: string[];
  answers: Record<string, string | Record<string, string>>;
  startedAt: number;
  expiresAt: number;
  submittedAt?: number;
  score?: number;
  passed?: boolean;
  topicsToRevise?: string[];
  certificateIssuedId?: string;
}

export interface LearningBackupPayload {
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
  quizScores: Record<
    string,
    { key: string; courseId: string; level: CourseLevel; score: number; total: number; completedAt: string }
  >;
  certificateIds: string[];
  streakDays: number;
  lastStudyDate?: string;
  earnedBadges: string[];
}

export interface MistakeReportRecord {
  id: string;
  courseId: string;
  level: CourseLevel;
  moduleIndex: number;
  lessonIndex: number;
  uiLang: Language;
  reason: string;
  fixed: boolean;
  reportedAt: string;
}

export interface FeedbackRecord {
  id: string;
  rating: number;
  category: string;
  message: string;
  uiLang: Language;
  createdAt: string;
}

export interface ErrorLogRecord {
  id: string;
  source: string;
  message: string;
  createdAt: string;
}

interface DailyUsage {
  date: string;
  aiGenerations: number;
  tutorCalls: number;
  speakingCalls: number;
  ttsCalls: number;
}

export interface PregenFailedItem {
  key: string;
  kind: 'outline' | 'lesson';
  courseId: string;
  level: CourseLevel;
  moduleIndex?: number;
  lessonIndex?: number;
  uiLang: Language;
  error: string;
  failedAt: string;
}

export interface PregenStoreConfig {
  paused: boolean;
  dailyCostLimitUsd: number;
  failedItems: PregenFailedItem[];
}

export interface TimingMetric {
  id: string;
  route: string;
  courseId: string;
  cached: boolean;
  dbReadMs: number;
  aiWriteMs: number;
  aiVerifyMs: number;
  totalMs: number;
  createdAt: string;
}

export interface ServerExamMockSession {
  sessionId: string;
  examId: string;
  mode: 'mock' | 'daily_10';
  questions: ExamQuizQuestion[];
  createdAt: string;
}

interface HubDatabase {
  outlines: Record<string, CourseOutline>;
  lessons: Record<string, LessonContent>;
  quizzes: Record<string, QuizPool>;
  levelTests: Record<string, LevelTestBank>;
  exams: Record<string, ExamBank>;
  examSessions: Record<string, ExamSession>;
  examCooldowns: Record<string, number>;
  certificates: Record<string, CertificateRecord>;
  reportCounts: Record<string, number>;
  backups: Record<string, LearningBackupPayload>;
  mistakeReports: MistakeReportRecord[];
  feedbackList: FeedbackRecord[];
  errorLogs: ErrorLogRecord[];
  courseHits: Record<string, number>;
  aiPaused: boolean;
  hiddenLessons: string[];
  announcement: PublicAnnouncement;
  dailyUsage: DailyUsage;
  pregenConfig: PregenStoreConfig;
  timingMetrics: TimingMetric[];
  ttsDailyLimit?: number;
  customExams?: Record<string, ExamDefinition>;
  examLessons?: Record<string, ExamLessonContent>;
  examQuizzes?: Record<string, ExamQuizQuestion[]>;
  examMockSessions?: Record<string, ServerExamMockSession>;
  currentAffairsCache?: Record<string, CurrentAffairsResponse>;
  examMistakeReports?: ExamMistakeReport[];
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function createEmptyDb(): HubDatabase {
  return {
    outlines: {},
    lessons: {},
    quizzes: {},
    levelTests: {},
    exams: {},
    examSessions: {},
    examCooldowns: {},
    certificates: {},
    reportCounts: {},
    backups: {},
    mistakeReports: [],
    feedbackList: [],
    errorLogs: [],
    courseHits: {},
    aiPaused: false,
    hiddenLessons: [],
    announcement: {
      active: false,
      en: '',
      ml: '',
      updatedAt: new Date().toISOString(),
    },
    dailyUsage: {
      date: todayKey(),
      aiGenerations: 0,
      tutorCalls: 0,
      speakingCalls: 0,
      ttsCalls: 0,
    },
    pregenConfig: {
      paused: false,
      dailyCostLimitUsd: 2.5,
      failedItems: [],
    },
    timingMetrics: [],
    ttsDailyLimit: HUB_LIMITS.DAILY_TOTAL_TTS_CALLS,
    customExams: {},
    examLessons: {},
    examQuizzes: {},
    examMockSessions: {},
    currentAffairsCache: {},
    examMistakeReports: [],
  };
}

function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(TTS_DIR)) {
    fs.mkdirSync(TTS_DIR, { recursive: true });
  }
}

function loadDb(): HubDatabase {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createEmptyDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<HubDatabase>;
    return {
      ...createEmptyDb(),
      ...parsed,
      dailyUsage:
        parsed.dailyUsage?.date === todayKey()
          ? parsed.dailyUsage
          : {
              date: todayKey(),
              aiGenerations: 0,
              tutorCalls: 0,
              speakingCalls: 0,
              ttsCalls: 0,
            },
    };
  } catch {
    return createEmptyDb();
  }
}

let db: HubDatabase = loadDb();
let writeChain: Promise<void> = Promise.resolve();

function persistDb(): Promise<void> {
  writeChain = writeChain.then(async () => {
    ensureDirectories();
    const tmp = `${DB_FILE}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
    await fs.promises.rename(tmp, DB_FILE);
  });
  return writeChain;
}

function refreshDailyUsage() {
  const today = todayKey();
  if (db.dailyUsage.date !== today) {
    db.dailyUsage = {
      date: today,
      aiGenerations: 0,
      tutorCalls: 0,
      speakingCalls: 0,
      ttsCalls: 0,
    };
  }
}

const generationLocks = new Map<string, Promise<unknown>>();

export async function withGenerationLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const existing = generationLocks.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = (async () => {
    try {
      return await task();
    } finally {
      generationLocks.delete(key);
    }
  })();
  generationLocks.set(key, promise);
  return promise;
}

const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(bucketKey: string, maxRequests: number, windowMs = HUB_LIMITS.WINDOW_MS): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(bucketKey) || [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    rateBuckets.set(bucketKey, active);
    return false;
  }
  active.push(now);
  rateBuckets.set(bucketKey, active);
  return true;
}

export function checkAndIncrementDaily(kind: 'aiGenerations' | 'tutorCalls' | 'speakingCalls' | 'ttsCalls'): boolean {
  refreshDailyUsage();
  const caps = {
    aiGenerations: HUB_LIMITS.DAILY_TOTAL_AI_GENERATIONS,
    tutorCalls: HUB_LIMITS.DAILY_TOTAL_TUTOR_CALLS,
    speakingCalls: HUB_LIMITS.DAILY_TOTAL_SPEAKING_CALLS,
    ttsCalls: store.getTtsDailyLimit(),
  };
  if (db.dailyUsage[kind] >= caps[kind]) {
    return false;
  }
  db.dailyUsage[kind] += 1;
  void persistDb();
  return true;
}

export function outlineKey(courseId: string, level: CourseLevel, uiLang: Language) {
  return `${courseId}:${level}:${uiLang}`;
}

export function lessonKey(
  courseId: string,
  level: CourseLevel,
  moduleIndex: number,
  lessonIndex: number,
  uiLang: Language
) {
  return `${courseId}:${level}:${moduleIndex}:${lessonIndex}:${uiLang}`;
}

export const store = {
  getOutline(courseId: string, level: CourseLevel, uiLang: Language): CourseOutline | undefined {
    return db.outlines[outlineKey(courseId, level, uiLang)];
  },
  async saveOutline(outline: CourseOutline) {
    db.outlines[outlineKey(outline.courseId, outline.level, outline.uiLang)] = outline;
    await persistDb();
  },

  getLesson(
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language
  ): LessonContent | undefined {
    return db.lessons[lessonKey(courseId, level, moduleIndex, lessonIndex, uiLang)];
  },
  async saveLesson(lesson: LessonContent) {
    db.lessons[
      lessonKey(lesson.courseId, lesson.level, lesson.moduleIndex, lesson.lessonIndex, lesson.uiLang)
    ] = lesson;
    await persistDb();
  },
  async deleteLesson(key: string) {
    delete db.lessons[key];
    await persistDb();
  },

  getLessonsForCourseLevel(courseId: string, level: CourseLevel, uiLang: Language): LessonContent[] {
    const prefix = `${courseId}:${level}:`;
    const suffix = `:${uiLang}`;
    return Object.entries(db.lessons)
      .filter(([k]) => k.startsWith(prefix) && k.endsWith(suffix))
      .map(([, v]) => v);
  },

  getQuizPool(
    courseId: string,
    level: CourseLevel,
    moduleIndex: number,
    lessonIndex: number,
    uiLang: Language
  ): QuizPool | undefined {
    return db.quizzes[lessonKey(courseId, level, moduleIndex, lessonIndex, uiLang)];
  },
  async saveQuizPool(pool: QuizPool) {
    db.quizzes[
      lessonKey(pool.courseId, pool.level, pool.moduleIndex, pool.lessonIndex, pool.uiLang)
    ] = pool;
    await persistDb();
  },

  getLevelTest(courseId: string, uiLang: Language): LevelTestBank | undefined {
    return db.levelTests[`${courseId}:${uiLang}`];
  },
  async saveLevelTest(bank: LevelTestBank) {
    db.levelTests[`${bank.courseId}:${bank.uiLang}`] = bank;
    await persistDb();
  },

  getExamBank(courseId: string, level: CourseLevel, uiLang: Language): ExamBank | undefined {
    return db.exams[outlineKey(courseId, level, uiLang)];
  },
  async saveExamBank(bank: ExamBank) {
    db.exams[outlineKey(bank.courseId, bank.level, bank.uiLang)] = bank;
    await persistDb();
  },

  getExamSession(sessionId: string): ExamSession | undefined {
    return db.examSessions[sessionId];
  },
  async saveExamSession(session: ExamSession) {
    db.examSessions[session.sessionId] = session;
    await persistDb();
  },

  getExamCooldown(deviceId: string, courseId: string, level: CourseLevel): number {
    return db.examCooldowns[`${deviceId}:${courseId}:${level}`] || 0;
  },
  async setExamCooldown(deviceId: string, courseId: string, level: CourseLevel, untilMs: number) {
    db.examCooldowns[`${deviceId}:${courseId}:${level}`] = untilMs;
    await persistDb();
  },

  getCertificate(certId: string): CertificateRecord | undefined {
    return db.certificates[certId];
  },
  async saveCertificate(cert: CertificateRecord) {
    db.certificates[cert.certId] = cert;
    await persistDb();
  },

  getReportCount(deviceId: string, key: string): number {
    return db.reportCounts[`${deviceId}:${key}`] || 0;
  },
  async incrementReportCount(deviceId: string, key: string) {
    const k = `${deviceId}:${key}`;
    db.reportCounts[k] = (db.reportCounts[k] || 0) + 1;
    await persistDb();
  },

  // Backups
  getBackup(code: string): LearningBackupPayload | undefined {
    return db.backups[code];
  },
  async saveBackup(backup: LearningBackupPayload) {
    db.backups[backup.code] = backup;
    await persistDb();
  },
  async deleteBackup(code: string): Promise<boolean> {
    if (!db.backups[code]) return false;
    delete db.backups[code];
    await persistDb();
    return true;
  },

  // Analytics, Mistakes, Feedback, Admin controls
  async trackCourseHit(courseId: string) {
    db.courseHits[courseId] = (db.courseHits[courseId] || 0) + 1;
    await persistDb();
  },

  async addMistakeReport(report: MistakeReportRecord) {
    db.mistakeReports = [report, ...db.mistakeReports].slice(0, 100);
    await persistDb();
  },

  async addFeedback(item: FeedbackRecord) {
    db.feedbackList = [item, ...db.feedbackList].slice(0, 200);
    await persistDb();
  },

  async addErrorLog(source: string, message: string) {
    db.errorLogs = [
      {
        id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        source: source.slice(0, 60),
        message: message.slice(0, 240),
        createdAt: new Date().toISOString(),
      },
      ...db.errorLogs,
    ].slice(0, 100);
    await persistDb();
  },

  isAiPaused(): boolean {
    return Boolean(db.aiPaused);
  },
  async setAiPaused(paused: boolean) {
    db.aiPaused = paused;
    await persistDb();
  },

  getHiddenLessons(): string[] {
    return db.hiddenLessons || [];
  },
  async setLessonHidden(key: string, hidden: boolean) {
    const set = new Set(db.hiddenLessons || []);
    if (hidden) set.add(key);
    else set.delete(key);
    db.hiddenLessons = Array.from(set);
    await persistDb();
  },

  getAnnouncement(): PublicAnnouncement {
    return db.announcement;
  },
  async setAnnouncement(ann: PublicAnnouncement) {
    db.announcement = ann;
    await persistDb();
  },

  getEstimatedDailyCostUsd(): number {
    refreshDailyUsage();
    const totalCalls =
      db.dailyUsage.aiGenerations +
      db.dailyUsage.tutorCalls +
      db.dailyUsage.speakingCalls +
      db.dailyUsage.ttsCalls;
    return Number((totalCalls * 0.0008).toFixed(4));
  },

  getPregenConfig(): PregenStoreConfig {
    if (!db.pregenConfig) {
      db.pregenConfig = { paused: false, dailyCostLimitUsd: 2.5, failedItems: [] };
    }
    return db.pregenConfig;
  },
  async setPregenPaused(paused: boolean) {
    const cfg = this.getPregenConfig();
    cfg.paused = paused;
    await persistDb();
  },
  async setPregenCostLimit(limitUsd: number) {
    const cfg = this.getPregenConfig();
    cfg.dailyCostLimitUsd = Math.max(0.1, Math.min(100, Number(limitUsd) || 2.5));
    await persistDb();
  },
  async recordPregenFailure(item: PregenFailedItem) {
    const cfg = this.getPregenConfig();
    cfg.failedItems = [item, ...cfg.failedItems.filter((f) => f.key !== item.key)].slice(0, 60);
    await persistDb();
  },
  async removePregenFailure(key: string) {
    const cfg = this.getPregenConfig();
    cfg.failedItems = cfg.failedItems.filter((f) => f.key !== key);
    await persistDb();
  },
  async clearPregenFailures() {
    const cfg = this.getPregenConfig();
    cfg.failedItems = [];
    await persistDb();
  },

  getCacheCounts() {
    return {
      outlines: Object.keys(db.outlines).length,
      lessons: Object.keys(db.lessons).length,
      quizzes: Object.keys(db.quizzes).length,
    };
  },

  async addTimingMetric(metric: Omit<TimingMetric, 'id' | 'createdAt'>) {
    if (!db.timingMetrics) db.timingMetrics = [];
    db.timingMetrics = [
      {
        ...metric,
        id: `tm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        createdAt: new Date().toISOString(),
      },
      ...db.timingMetrics,
    ].slice(0, 40);
    await persistDb();
  },

  getTtsDailyLimit(): number {
    const val = Number(db.ttsDailyLimit);
    return Number.isFinite(val) && val >= 10 ? val : HUB_LIMITS.DAILY_TOTAL_TTS_CALLS;
  },
  async setTtsDailyLimit(limit: number) {
    db.ttsDailyLimit = Math.max(10, Math.min(50000, Math.round(Number(limit) || HUB_LIMITS.DAILY_TOTAL_TTS_CALLS)));
    await persistDb();
  },

  // Step 14 & 15 Exam Prep Persistence
  getCustomExams(): ExamDefinition[] {
    return Object.values(db.customExams || {});
  },
  getCustomExam(examId: string): ExamDefinition | undefined {
    return db.customExams?.[examId];
  },
  async saveCustomExam(exam: ExamDefinition) {
    if (!db.customExams) db.customExams = {};
    db.customExams[exam.id] = exam;
    await persistDb();
  },
  getExamLesson(examId: string, topicId: string, uiLang: Language): ExamLessonContent | undefined {
    return db.examLessons?.[`${examId}:${topicId}:${uiLang}`];
  },
  async saveExamLesson(lesson: ExamLessonContent) {
    if (!db.examLessons) db.examLessons = {};
    db.examLessons[`${lesson.examId}:${lesson.topicId}:${lesson.uiLang}`] = lesson;
    await persistDb();
  },
  getExamQuizPool(examId: string, topicId: string, uiLang: Language): ExamQuizQuestion[] | undefined {
    return db.examQuizzes?.[`${examId}:${topicId}:${uiLang}`];
  },
  async saveExamQuizPool(examId: string, topicId: string, uiLang: Language, questions: ExamQuizQuestion[]) {
    if (!db.examQuizzes) db.examQuizzes = {};
    db.examQuizzes[`${examId}:${topicId}:${uiLang}`] = questions;
    await persistDb();
  },
  getExamMockSession(sessionId: string): ServerExamMockSession | undefined {
    return db.examMockSessions?.[sessionId];
  },
  async saveExamMockSession(session: ServerExamMockSession) {
    if (!db.examMockSessions) db.examMockSessions = {};
    db.examMockSessions[session.sessionId] = session;
    // Prune older mock sessions beyond 120
    const keys = Object.keys(db.examMockSessions);
    if (keys.length > 120) {
      keys.slice(0, keys.length - 120).forEach((k) => delete db.examMockSessions![k]);
    }
    await persistDb();
  },
  getCurrentAffairs(date: string, uiLang: Language): CurrentAffairsResponse | undefined {
    return db.currentAffairsCache?.[`${date}:${uiLang}`];
  },
  async saveCurrentAffairs(res: CurrentAffairsResponse) {
    if (!db.currentAffairsCache) db.currentAffairsCache = {};
    db.currentAffairsCache[`${res.date}:${res.uiLang}`] = res;
    await persistDb();
  },
  async addExamMistakeReport(report: ExamMistakeReport) {
    if (!db.examMistakeReports) db.examMistakeReports = [];
    db.examMistakeReports = [report, ...db.examMistakeReports].slice(0, 100);
    await persistDb();
  },
  async markExamMistakeFixed(reportId: string) {
    if (!db.examMistakeReports) return;
    db.examMistakeReports = db.examMistakeReports.map((r) =>
      r.id === reportId ? { ...r, fixed: true } : r
    );
    await persistDb();
  },

  getAdminOverview() {
    refreshDailyUsage();
    const totalCalls =
      db.dailyUsage.aiGenerations +
      db.dailyUsage.tutorCalls +
      db.dailyUsage.speakingCalls +
      db.dailyUsage.ttsCalls;
    const estimatedCostUsd = Number((totalCalls * 0.0008).toFixed(4));
    const popularCourses = Object.entries(db.courseHits)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([courseId, hits]) => ({ courseId, hits }));

    return {
      aiPaused: Boolean(db.aiPaused),
      announcement: db.announcement,
      hiddenLessons: db.hiddenLessons || [],
      dailyUsage: db.dailyUsage,
      limits: {
        aiGenerations: HUB_LIMITS.DAILY_TOTAL_AI_GENERATIONS,
        tutorCalls: HUB_LIMITS.DAILY_TOTAL_TUTOR_CALLS,
        speakingCalls: HUB_LIMITS.DAILY_TOTAL_SPEAKING_CALLS,
        ttsCalls: this.getTtsDailyLimit(),
      },
      estimatedCostUsd,
      popularCourses,
      mistakeReports: db.mistakeReports.slice(0, 40),
      feedbackList: db.feedbackList.slice(0, 50),
      errorLogs: db.errorLogs.slice(0, 40),
      timingMetrics: (db.timingMetrics || []).slice(0, 20),
      cacheCounts: this.getCacheCounts(),
      examMistakeReports: (db.examMistakeReports || []).slice(0, 40),
    };
  },

  getCachedTtsAudio(cacheKey: string): Buffer | null {
    ensureDirectories();
    const safeHash = crypto.createHash('sha256').update(cacheKey).digest('hex');
    const filePath = path.join(TTS_DIR, `${safeHash}.wav`);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (
        buf.length > 256 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WAVE'
      ) {
        return buf;
      }
      // Delete broken/empty cached audio file
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore unlink error
      }
    }
    return null;
  },
  async saveCachedTtsAudio(cacheKey: string, audioBuffer: Buffer) {
    if (
      !audioBuffer ||
      audioBuffer.length <= 256 ||
      audioBuffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      audioBuffer.subarray(8, 12).toString('ascii') !== 'WAVE'
    ) {
      return;
    }
    ensureDirectories();
    const safeHash = crypto.createHash('sha256').update(cacheKey).digest('hex');
    const filePath = path.join(TTS_DIR, `${safeHash}.wav`);
    await fs.promises.writeFile(filePath, audioBuffer);
  },
  async purgeBrokenTtsCache() {
    ensureDirectories();
    try {
      const files = await fs.promises.readdir(TTS_DIR);
      for (const f of files) {
        if (!f.endsWith('.wav')) continue;
        const fp = path.join(TTS_DIR, f);
        try {
          const buf = await fs.promises.readFile(fp);
          const valid =
            buf.length > 256 &&
            buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buf.subarray(8, 12).toString('ascii') === 'WAVE';
          if (!valid) {
            await fs.promises.unlink(fp);
          }
        } catch {
          // ignore per-file read error
        }
      }
    } catch {
      // ignore readdir error
    }
  },
};
