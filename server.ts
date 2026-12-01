import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { COURSES, getCourseById } from './src/data/courses';
import {
  EXAM_AFFILIATION_NOTICE,
  EXAMS_CATALOG,
  mergeCatalogWithCustom,
  PREVERIFIED_EXAM_LESSONS,
  PREVERIFIED_EXAM_QUESTIONS,
} from './src/data/exams';
import {
  CourseLevel,
  ExamDefinition,
  ExamMockResult,
  Language,
  LessonContent,
  QuizSessionQuestion,
} from './src/types/hub';
import { HUB_LIMITS, IS_DEV_TEST_MODE } from './server/config';
import {
  checkAndIncrementDaily,
  checkRateLimit,
  lessonKey,
  outlineKey,
  store,
  withGenerationLock,
} from './server/store';
import {
  askHubTutor,
  evaluateMockInterview,
  evaluateSpeakingPractice,
  fetchGroundedCurrentAffairs,
  generateAndVerifyExamBank,
  generateAndVerifyLesson,
  generateAndVerifyLessonTimed,
  generateAndVerifyQuizPool,
  generateCourseOutline,
  generateLevelTest,
  generateMockInterviewPrompt,
  generateSpeakingPrompt,
  generateVerifiedExamLesson,
  generateVerifiedExamQuestions,
  matchJobsForProfile,
  parseOfficialSyllabusPdf,
  payloadToLessonContent,
  recheckAndFixExamLesson,
  recheckAndFixLesson,
  reviewPracticalTask,
  screenSafetyContent,
  streamLessonDraft,
  synthesizeSpeechWav,
  verifyLessonWithSecondPass,
} from './server/gemini';
import { pregenerator } from './server/pregenerator';
import { generateCertificatePdf, generateExamLessonPdf, generateLessonPdf, generateResumePdf } from './server/pdf';
import { requireAdmin, requireVerifiedUser } from './server/firebaseAdmin';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));
void store.purgeBrokenTtsCache();

// Lightweight gzip compression for JSON API payloads (slow-connection optimization)
app.use('/api', (req, res, next) => {
  if (req.path === '/lesson/stream') {
    next();
    return;
  }
  const accept = req.headers['accept-encoding'] || '';
  if (!accept.includes('gzip')) {
    next();
    return;
  }
  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    try {
      const str = JSON.stringify(body);
      if (str.length > 1024 && !res.headersSent) {
        const gz = zlib.gzipSync(Buffer.from(str, 'utf8'));
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.send(gz);
        return res;
      }
    } catch {
      // Fallback to uncompressed json
    }
    return origJson(body);
  }) as typeof res.json;
  next();
});

function getDeviceId(req: Request): string {
  const raw = req.header('x-device-id') || req.body?.deviceId || 'anon-device';
  return String(raw).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'anon-device';
}

function getClientIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

function validateCourseAndLevel(courseId: unknown, level: unknown, uiLang: unknown): {
  courseId: string;
  level: CourseLevel;
  uiLang: Language;
} | null {
  if (typeof courseId !== 'string' || !getCourseById(courseId)) return null;
  if (level !== 'beginner' && level !== 'intermediate' && level !== 'advanced') return null;
  const lang: Language = uiLang === 'ml' ? 'ml' : 'en';
  return { courseId, level, uiLang: lang };
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function aiPausedGuard(res: Response): boolean {
  if (store.isAiPaused()) {
    res.status(503).json({
      error: 'AI generation is temporarily paused by the administrator. Saved and offline lessons remain available.',
    });
    return true;
  }
  return false;
}

function checkGenerationLimits(req: Request, res: Response): boolean {
  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`gen:dev:${deviceId}`, HUB_LIMITS.PER_DEVICE_GEN_PER_HOUR) ||
    !checkRateLimit(`gen:ip:${ip}`, HUB_LIMITS.PER_IP_GEN_PER_HOUR)
  ) {
    res.status(429).json({
      error: 'Rate limit reached. Saved lessons remain available. Please try again later.',
    });
    return false;
  }
  if (!checkAndIncrementDaily('aiGenerations')) {
    res.status(429).json({
      error: 'Daily AI generation limit reached. Saved lessons remain available. Please try again tomorrow.',
    });
    return false;
  }
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', devTestMode: IS_DEV_TEST_MODE, aiPaused: store.isAiPaused() });
});

app.get('/api/public/config', (_req, res) => {
  res.json({
    aiPaused: store.isAiPaused(),
    announcement: store.getAnnouncement(),
    hiddenLessons: store.getHiddenLessons(),
  });
});

app.get('/sitemap.xml', (req, res) => {
  const origin = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const urls = [
    `<url><loc>${origin}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
    ...COURSES.map(
      (c) =>
        `<url><loc>${origin}/?course=${encodeURIComponent(c.id)}</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>`
    ),
  ];
  res.setHeader('Content-Type', 'application/xml');
  res.send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
  );
});

// 1. Course Outline (cached & shared, triggers background module-1 lookahead)
app.post('/api/outline', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  if (!valid) {
    res.status(400).json({ error: 'Invalid course or level.' });
    return;
  }
  const course = getCourseById(valid.courseId)!;
  void store.trackCourseHit(valid.courseId);
  const tStart = Date.now();

  try {
    const db0 = Date.now();
    const cached = store.getOutline(valid.courseId, valid.level, valid.uiLang);
    const dbReadMs = Date.now() - db0;
    if (cached) {
      pregenerator.queueNextLessons(valid.courseId, valid.level, 0, 0, valid.uiLang);
      res.json({ outline: cached, cached: true, timings: { dbReadMs, aiWriteMs: 0, totalMs: Date.now() - tStart } });
      return;
    }
    if (aiPausedGuard(res)) return;

    let aiWriteMs = 0;
    const outline = await withGenerationLock(
      `outline:${outlineKey(valid.courseId, valid.level, valid.uiLang)}`,
      async () => {
        const doubleCheck = store.getOutline(valid.courseId, valid.level, valid.uiLang);
        if (doubleCheck) return doubleCheck;
        if (!checkGenerationLimits(req, res)) {
          throw new Error('__LIMIT_HANDLED__');
        }
        const g0 = Date.now();
        const generated = await generateCourseOutline(course, valid.level, valid.uiLang);
        aiWriteMs = Date.now() - g0;
        await store.saveOutline(generated);
        return generated;
      }
    );

    const totalMs = Date.now() - tStart;
    void store.addTimingMetric({
      route: '/api/outline',
      courseId: valid.courseId,
      cached: false,
      dbReadMs,
      aiWriteMs,
      aiVerifyMs: 0,
      totalMs,
    });
    pregenerator.queueNextLessons(valid.courseId, valid.level, 0, 0, valid.uiLang);
    res.json({ outline, cached: false, timings: { dbReadMs, aiWriteMs, totalMs } });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Outline error:', err);
    void store.addErrorLog('api/outline', err instanceof Error ? err.message : 'Outline failed');
    res.status(500).json({ error: 'Could not prepare course outline. Please try again.' });
  }
});

// 2. Lesson Content (generated, 2nd-pass verified, cached & shared, with timing breakdown)
app.post('/api/lesson', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  if (!valid || !Number.isInteger(moduleIndex) || !Number.isInteger(lessonIndex) || moduleIndex < 1 || lessonIndex < 1) {
    res.status(400).json({ error: 'Invalid lesson coordinates.' });
    return;
  }

  const lKey = lessonKey(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  if (store.getHiddenLessons().includes(lKey)) {
    res.status(403).json({ error: 'This lesson is temporarily hidden for quality review by the administrator.' });
    return;
  }

  const course = getCourseById(valid.courseId)!;
  void store.trackCourseHit(valid.courseId);
  const tStart = Date.now();

  try {
    const db0 = Date.now();
    const cached = store.getLesson(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
    const dbReadMs = Date.now() - db0;
    if (cached && cached.verified) {
      pregenerator.queueNextLessons(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
      res.json({
        lesson: cached,
        cached: true,
        timings: { dbReadMs, aiWriteMs: 0, aiVerifyMs: 0, totalMs: Date.now() - tStart },
      });
      return;
    }
    if (aiPausedGuard(res)) return;

    let aiWriteMs = 0;
    let aiVerifyMs = 0;

    const lesson = await withGenerationLock(
      `lesson:${lKey}`,
      async () => {
        const doubleCheck = store.getLesson(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
        if (doubleCheck && doubleCheck.verified) return doubleCheck;

        let outline = store.getOutline(valid.courseId, valid.level, valid.uiLang);
        if (!outline) {
          if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
          outline = await generateCourseOutline(course, valid.level, valid.uiLang);
          await store.saveOutline(outline);
        }

        const mod = outline.modules.find((m) => m.index === moduleIndex);
        const les = mod?.lessons.find((l) => l.index === lessonIndex);
        if (!mod || !les) {
          throw new Error('Lesson not found in outline.');
        }

        if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
        const timed = await generateAndVerifyLessonTimed(
          course,
          valid.level,
          moduleIndex,
          mod.title,
          lessonIndex,
          les.title,
          les.summary,
          valid.uiLang
        );
        aiWriteMs = timed.writeMs;
        aiVerifyMs = timed.verifyMs;
        await store.saveLesson(timed.lesson);
        return timed.lesson;
      }
    );

    const totalMs = Date.now() - tStart;
    void store.addTimingMetric({
      route: '/api/lesson',
      courseId: valid.courseId,
      cached: false,
      dbReadMs,
      aiWriteMs,
      aiVerifyMs,
      totalMs,
    });
    pregenerator.queueNextLessons(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
    res.json({
      lesson,
      cached: false,
      timings: { dbReadMs, aiWriteMs, aiVerifyMs, totalMs },
    });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Lesson error:', err);
    void store.addErrorLog('api/lesson', err instanceof Error ? err.message : 'Lesson failed');
    res.status(500).json({ error: 'Could not prepare this lesson right now. Please try again.' });
  }
});

// 2b. Fast Streaming Lesson Endpoint (SSE): instant meta + live draft -> background verify -> verified swap
app.post('/api/lesson/stream', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  if (!valid || !Number.isInteger(moduleIndex) || !Number.isInteger(lessonIndex) || moduleIndex < 1 || lessonIndex < 1) {
    res.status(400).json({ error: 'Invalid lesson coordinates.' });
    return;
  }

  const lKey = lessonKey(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  if (store.getHiddenLessons().includes(lKey)) {
    res.status(403).json({ error: 'This lesson is temporarily hidden for quality review by the administrator.' });
    return;
  }

  const course = getCourseById(valid.courseId)!;
  void store.trackCourseHit(valid.courseId);
  const tStart = Date.now();
  const db0 = Date.now();
  const cached = store.getLesson(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  const dbReadMs = Date.now() - db0;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableFinished) {
      clientClosed = true;
    }
  });

  const sendSse = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  if (cached && cached.verified) {
    const outline = store.getOutline(valid.courseId, valid.level, valid.uiLang);
    sendSse('verified', {
      lesson: cached,
      outline,
      cached: true,
      timings: { dbReadMs, aiWriteMs: 0, aiVerifyMs: 0, totalMs: Date.now() - tStart },
    });
    pregenerator.queueNextLessons(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
    res.end();
    return;
  }

  if (store.isAiPaused()) {
    sendSse('error', {
      error: 'AI generation is temporarily paused by the administrator. Saved and offline lessons remain available.',
    });
    res.end();
    return;
  }

  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`gen:dev:${deviceId}`, HUB_LIMITS.PER_DEVICE_GEN_PER_HOUR) ||
    !checkRateLimit(`gen:ip:${ip}`, HUB_LIMITS.PER_IP_GEN_PER_HOUR) ||
    !checkAndIncrementDaily('aiGenerations')
  ) {
    sendSse('error', { error: 'Rate limit reached. Saved lessons remain available. Please try again later.' });
    res.end();
    return;
  }

  try {
    let outline = store.getOutline(valid.courseId, valid.level, valid.uiLang);
    if (!outline) {
      outline = await withGenerationLock(
        `outline:${outlineKey(valid.courseId, valid.level, valid.uiLang)}`,
        async () => {
          const d = store.getOutline(valid.courseId, valid.level, valid.uiLang);
          if (d) return d;
          const g = await generateCourseOutline(course, valid.level, valid.uiLang);
          await store.saveOutline(g);
          return g;
        }
      );
    }

    const mod = outline.modules.find((m) => m.index === moduleIndex);
    const les = mod?.lessons.find((l) => l.index === lessonIndex);
    if (!mod || !les) {
      sendSse('error', { error: 'Lesson not found in outline.' });
      res.end();
      return;
    }

    // Immediate title + outline display
    sendSse('meta', {
      courseId: valid.courseId,
      level: valid.level,
      moduleIndex,
      lessonIndex,
      moduleTitle: mod.title,
      title: les.title,
      summary: les.summary,
      outline,
      dbReadMs,
    });

    let firstChunkMs = 0;
    const { raw, writeMs } = await streamLessonDraft({
      course,
      level: valid.level,
      moduleIndex,
      moduleTitle: mod.title,
      lessonIndex,
      lessonTitle: les.title,
      lessonSummary: les.summary,
      uiLang: valid.uiLang,
      onDraftUpdate: (partial) => {
        if (!firstChunkMs) firstChunkMs = Date.now() - tStart;
        sendSse('draft_update', { lesson: partial, firstChunkMs });
      },
    });

    sendSse('draft_complete', {
      lesson: payloadToLessonContent(course, valid.level, moduleIndex, lessonIndex, valid.uiLang, raw, false),
      writeMs,
      firstChunkMs,
    });

    // Background 2nd-pass verification (never saved to DB until verified === true)
    const vStart = Date.now();
    let check = await verifyLessonWithSecondPass(course, valid.uiLang, raw);
    let verifyMs = Date.now() - vStart;
    let finalLesson: LessonContent | null = null;

    if (check.approved) {
      finalLesson = payloadToLessonContent(course, valid.level, moduleIndex, lessonIndex, valid.uiLang, raw, true);
    } else {
      // Try one clean regeneration before discarding draft
      const repaired = await generateAndVerifyLessonTimed(
        course,
        valid.level,
        moduleIndex,
        mod.title,
        lessonIndex,
        les.title,
        les.summary,
        valid.uiLang
      ).catch(() => null);
      if (repaired) {
        finalLesson = repaired.lesson;
        verifyMs += repaired.verifyMs;
      }
    }

    if (!finalLesson) {
      sendSse('verification_failed', { error: check.issues || 'Draft failed quality verification and was removed.' });
      res.end();
      return;
    }

    await store.saveLesson(finalLesson);
    const totalMs = Date.now() - tStart;
    void store.addTimingMetric({
      route: '/api/lesson/stream',
      courseId: valid.courseId,
      cached: false,
      dbReadMs,
      aiWriteMs: writeMs,
      aiVerifyMs: verifyMs,
      totalMs,
    });
    pregenerator.queueNextLessons(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);

    sendSse('verified', {
      lesson: finalLesson,
      outline,
      cached: false,
      timings: { dbReadMs, firstChunkMs, aiWriteMs: writeMs, aiVerifyMs: verifyMs, totalMs },
    });
    res.end();
  } catch (err) {
    console.error('Lesson stream error:', err);
    void store.addErrorLog('api/lesson/stream', err instanceof Error ? err.message : 'Stream failed');
    sendSse('verification_failed', {
      error: err instanceof Error ? err.message : 'Could not load this lesson right now.',
    });
    res.end();
  }
});

// 2c. Lookahead Cache Fetcher (returns any already-verified next-2 lessons for instant browser caching)
app.post('/api/lessons/prefetch-cached', (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex || 0);
  const lessonIndex = Number(req.body?.lessonIndex || 0);
  if (!valid) {
    res.status(400).json({ error: 'Invalid course or level.' });
    return;
  }
  const outline = store.getOutline(valid.courseId, valid.level, valid.uiLang);
  if (!outline) {
    res.json({ lessons: [] });
    return;
  }
  const flat: { moduleIndex: number; lessonIndex: number }[] = [];
  outline.modules.forEach((m) => m.lessons.forEach((l) => flat.push({ moduleIndex: m.index, lessonIndex: l.index })));
  const idx = moduleIndex === 0 ? -1 : flat.findIndex((x) => x.moduleIndex === moduleIndex && x.lessonIndex === lessonIndex);
  const nextCoords = flat.slice(Math.max(0, idx + 1), Math.max(0, idx + 1) + 2);

  const lessons = nextCoords
    .map((c) => store.getLesson(valid.courseId, valid.level, c.moduleIndex, c.lessonIndex, valid.uiLang))
    .filter((l): l is LessonContent => Boolean(l && l.verified));

  pregenerator.queueNextLessons(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  res.json({ lessons });
});

// 3. Report a Mistake in a Lesson
app.post('/api/lesson/report', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, HUB_LIMITS.MAX_REPORT_REASON_CHARS) : '';
  if (!valid || !Number.isInteger(moduleIndex) || !Number.isInteger(lessonIndex) || reason.length < 4) {
    res.status(400).json({ error: 'Please provide a brief description of the mistake.' });
    return;
  }

  const deviceId = getDeviceId(req);
  const rKey = lessonKey(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  if (store.getReportCount(deviceId, rKey) >= HUB_LIMITS.MAX_REPORTS_PER_LESSON_PER_DEVICE) {
    res.status(429).json({ error: 'You have already reported this lesson. Thank you for your feedback.' });
    return;
  }

  const lesson = store.getLesson(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  if (!lesson) {
    res.status(404).json({ error: 'Lesson not found.' });
    return;
  }

  if (aiPausedGuard(res)) return;
  if (!checkGenerationLimits(req, res)) return;

  try {
    const course = getCourseById(valid.courseId)!;
    const result = await recheckAndFixLesson(course, lesson, reason);
    await store.incrementReportCount(deviceId, rKey);
    await store.addMistakeReport({
      id: `mr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      courseId: valid.courseId,
      level: valid.level,
      moduleIndex,
      lessonIndex,
      uiLang: valid.uiLang,
      reason,
      fixed: result.updated,
      reportedAt: new Date().toISOString(),
    });
    if (result.updated) {
      await store.saveLesson(result.lesson);
    }
    res.json({
      updated: result.updated,
      lesson: result.lesson,
      message: result.message,
    });
  } catch (err) {
    console.error('Report recheck error:', err);
    void store.addErrorLog('api/lesson/report', err instanceof Error ? err.message : 'Report recheck failed');
    res.status(500).json({ error: 'Could not verify correction right now. Please try again later.' });
  }
});

// 4. Download Lesson Notes or Slides PDF
app.post('/api/lesson/pdf', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  const mode = req.body?.mode === 'slides' ? 'slides' : 'notes';

  if (!valid || !Number.isInteger(moduleIndex) || !Number.isInteger(lessonIndex)) {
    res.status(400).json({ error: 'Invalid lesson parameters.' });
    return;
  }

  const lesson = store.getLesson(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  if (!lesson) {
    res.status(404).json({ error: 'Open the lesson first before downloading PDF.' });
    return;
  }

  const course = getCourseById(valid.courseId)!;
  try {
    const pdfBuf = await generateLessonPdf({
      lesson,
      courseTitle: course.title[valid.uiLang],
      mode,
      uiLang: valid.uiLang,
      isRtlCourse: course.isRtlLanguage,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${course.id}-m${moduleIndex}-l${lessonIndex}-${mode}.pdf"`
    );
    res.send(pdfBuf);
  } catch (err) {
    console.error('Lesson PDF error:', err);
    res.status(500).json({ error: 'Failed to generate PDF.' });
  }
});

// 5. Server-side Cloud TTS (cached by hash, always valid RIFF/WAV)
app.post('/api/tts', async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 4500) : '';
  const langHint = typeof req.body?.langHint === 'string' ? req.body.langHint.slice(0, 40) : 'English';
  if (!text) {
    res.status(400).json({ error: 'Missing text for TTS.' });
    return;
  }

  const cacheKey = `wav-v2:${langHint}:${text}`;
  const cached = store.getCachedTtsAudio(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(cached.length));
    res.send(cached);
    return;
  }

  if (aiPausedGuard(res)) return;
  if (!checkAndIncrementDaily('ttsCalls')) {
    res.status(429).json({ error: 'Daily audio synthesis limit reached.' });
    return;
  }

  try {
    const wav = await synthesizeSpeechWav(text, langHint);
    if (
      !wav ||
      wav.length <= 256 ||
      wav.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      wav.subarray(8, 12).toString('ascii') !== 'WAVE'
    ) {
      throw new Error('Generated audio was empty or invalid.');
    }
    await store.saveCachedTtsAudio(cacheKey, wav);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wav.length));
    res.send(wav);
  } catch (err) {
    console.error('TTS error:', err);
    const msg = err instanceof Error ? err.message : 'Cloud audio unavailable.';
    void store.addErrorLog('api/tts', msg);
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'Audio service is busy right now. Please tap Retry.' });
      return;
    }
    res.status(503).json({ error: `Cloud audio unavailable: ${msg.slice(0, 140)}` });
  }
});

// 6. Hub Tutor 24/7 Chat
app.post('/api/tutor/chat', async (req, res) => {
  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`tutor:dev:${deviceId}`, HUB_LIMITS.PER_DEVICE_TUTOR_PER_HOUR) ||
    !checkRateLimit(`tutor:ip:${ip}`, HUB_LIMITS.PER_IP_TUTOR_PER_HOUR)
  ) {
    res.status(429).json({ error: 'Tutor rate limit reached. Please try again in a little while.' });
    return;
  }
  if (aiPausedGuard(res)) return;
  if (!checkAndIncrementDaily('tutorCalls')) {
    res.status(429).json({ error: 'Daily tutor limit reached. Please try again tomorrow.' });
    return;
  }

  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, HUB_LIMITS.MAX_TUTOR_MESSAGE_CHARS) : '';
  if (!message) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const course = typeof req.body?.courseId === 'string' ? getCourseById(req.body.courseId) : undefined;
  let lessonSummaryText = '';
  let lessonTitle = typeof req.body?.lessonTitle === 'string' ? req.body.lessonTitle : undefined;

  if (
    course &&
    (req.body?.level === 'beginner' || req.body?.level === 'intermediate' || req.body?.level === 'advanced') &&
    Number.isInteger(Number(req.body?.moduleIndex)) &&
    Number.isInteger(Number(req.body?.lessonIndex))
  ) {
    const saved = store.getLesson(
      course.id,
      req.body.level,
      Number(req.body.moduleIndex),
      Number(req.body.lessonIndex),
      uiLang
    );
    if (saved) {
      lessonTitle = saved.title;
      lessonSummaryText = [
        `Goals: ${saved.learningGoals.join('; ')}`,
        `Key points: ${saved.keyPoints.join('; ')}`,
        saved.sections.map((s) => `${s.heading}: ${s.explanation.slice(0, 260)}`).join('\n'),
      ].join('\n');
    }
  }

  const history = Array.isArray(req.body?.history)
    ? req.body.history
        .slice(-HUB_LIMITS.MAX_TUTOR_HISTORY_MESSAGES)
        .filter((h: { role?: unknown; text?: unknown }) => (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
        .map((h: { role: 'user' | 'assistant'; text: string }) => ({
          role: h.role,
          text: h.text.slice(0, 600),
        }))
    : [];

  try {
    const reply = await askHubTutor({
      courseTitle: course?.title[uiLang],
      lessonTitle,
      lessonSummaryText,
      uiLang,
      message,
      history,
    });
    res.json({ reply });
  } catch (err) {
    console.error('Tutor chat error:', err);
    res.status(500).json({ error: 'Hub Tutor could not respond right now. Please try again.' });
  }
});

// 7. Lesson Quiz (15-question verified pool -> serve 5 random with shuffled options)
app.post('/api/quiz/start', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  if (!valid || !Number.isInteger(moduleIndex) || !Number.isInteger(lessonIndex)) {
    res.status(400).json({ error: 'Invalid lesson parameters.' });
    return;
  }

  const lesson = store.getLesson(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  if (!lesson || !lesson.verified) {
    res.status(404).json({ error: 'Please wait for lesson verification to finish before starting the quiz.' });
    return;
  }

  const course = getCourseById(valid.courseId)!;

  try {
    let pool = store.getQuizPool(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
    if (!pool) {
      pool = await withGenerationLock(
        `quiz:${lessonKey(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang)}`,
        async () => {
          const doubleCheck = store.getQuizPool(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
          if (doubleCheck) return doubleCheck;
          if (store.isAiPaused()) {
            res.status(503).json({
              error: 'AI generation is temporarily paused by the administrator. Saved and offline lessons remain available.',
            });
            throw new Error('__LIMIT_HANDLED__');
          }
          if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
          const questions = await generateAndVerifyQuizPool(course, lesson);
          const created = {
            courseId: valid.courseId,
            level: valid.level,
            moduleIndex,
            lessonIndex,
            uiLang: valid.uiLang,
            questions,
            generatedAt: new Date().toISOString(),
          };
          await store.saveQuizPool(created);
          return created;
        }
      );
    }

    const picked = shuffleArray(pool.questions).slice(0, 5);
    const clientQuestions: QuizSessionQuestion[] = picked.map((q) => {
      if (q.type === 'match_pairs' && q.pairs) {
        return {
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          leftItems: q.pairs.map((p) => p.left),
          rightItems: shuffleArray(q.pairs.map((p) => p.right)),
        };
      }
      return {
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options ? shuffleArray(q.options) : undefined,
      };
    });

    res.json({ questions: clientQuestions });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Quiz start error:', err);
    res.status(500).json({ error: 'Could not prepare lesson quiz. Please try again.' });
  }
});

app.post('/api/quiz/check', (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId : '';
  const userAnswer = req.body?.answer;

  if (!valid || !questionId) {
    res.status(400).json({ error: 'Invalid submission.' });
    return;
  }

  const pool = store.getQuizPool(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  const q = pool?.questions.find((item) => item.id === questionId);
  if (!q) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }

  let isCorrect = false;
  if (q.type === 'match_pairs' && typeof q.correctAnswer === 'object' && userAnswer && typeof userAnswer === 'object') {
    const expected = q.correctAnswer as Record<string, string>;
    const keys = Object.keys(expected);
    isCorrect = keys.length > 0 && keys.every((k) => String(userAnswer[k] || '').trim() === expected[k]);
  } else if (q.type === 'fill_blank' && typeof q.correctAnswer === 'string') {
    isCorrect = String(userAnswer || '').trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
  } else if (typeof q.correctAnswer === 'string') {
    isCorrect = String(userAnswer || '').trim() === q.correctAnswer.trim();
  }

  res.json({
    correct: isCorrect,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    question: q,
  });
});

app.post('/api/quiz/report', async (req, res) => {
  const deviceId = getDeviceId(req);
  const key = `qrep:${req.body?.courseId}:${req.body?.questionId}`;
  await store.incrementReportCount(deviceId, key);
  res.json({ reported: true });
});

app.post('/api/quiz/offline-pack', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  if (!valid || !Number.isInteger(moduleIndex) || !Number.isInteger(lessonIndex)) {
    res.status(400).json({ error: 'Invalid lesson parameters.' });
    return;
  }
  const lesson = store.getLesson(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
  if (!lesson || !lesson.verified) {
    res.status(404).json({ error: 'Verified lesson must be loaded before saving quiz offline.' });
    return;
  }
  const course = getCourseById(valid.courseId)!;
  try {
    let pool = store.getQuizPool(valid.courseId, valid.level, moduleIndex, lessonIndex, valid.uiLang);
    if (!pool) {
      if (aiPausedGuard(res)) return;
      if (!checkGenerationLimits(req, res)) return;
      const questions = await generateAndVerifyQuizPool(course, lesson);
      pool = {
        courseId: valid.courseId,
        level: valid.level,
        moduleIndex,
        lessonIndex,
        uiLang: valid.uiLang,
        questions,
        generatedAt: new Date().toISOString(),
      };
      await store.saveQuizPool(pool);
    }
    res.json({ questions: shuffleArray(pool.questions).slice(0, 5) });
  } catch (err) {
    console.error('Offline quiz pack error:', err);
    res.status(500).json({ error: 'Could not bundle quiz for offline mode.' });
  }
});

// 8. Speaking Practice
app.post('/api/speaking/prompt', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  if (!valid) {
    res.status(400).json({ error: 'Invalid parameters.' });
    return;
  }
  const mode =
    req.body?.mode === 'daily_conversation' || req.body?.mode === 'role_play'
      ? req.body.mode
      : 'listen_repeat';
  const scenario = typeof req.body?.scenario === 'string' ? req.body.scenario.slice(0, 40) : undefined;
  const course = getCourseById(valid.courseId)!;

  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`spk:dev:${deviceId}`, HUB_LIMITS.PER_DEVICE_SPEAKING_PER_HOUR) ||
    !checkRateLimit(`spk:ip:${ip}`, HUB_LIMITS.PER_IP_SPEAKING_PER_HOUR)
  ) {
    res.status(429).json({ error: 'Speaking practice rate limit reached. Please try again later.' });
    return;
  }
  if (aiPausedGuard(res)) return;
  if (!checkAndIncrementDaily('speakingCalls')) {
    res.status(429).json({ error: 'Daily speaking practice limit reached.' });
    return;
  }

  try {
    const promptData = await generateSpeakingPrompt({
      course,
      level: valid.level,
      mode,
      scenario,
      uiLang: valid.uiLang,
    });
    res.json(promptData);
  } catch (err) {
    console.error('Speaking prompt error:', err);
    res.status(500).json({ error: 'Could not generate speaking prompt.' });
  }
});

app.post('/api/speaking/evaluate', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  if (!valid) {
    res.status(400).json({ error: 'Invalid parameters.' });
    return;
  }

  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`spk:dev:${deviceId}`, HUB_LIMITS.PER_DEVICE_SPEAKING_PER_HOUR) ||
    !checkRateLimit(`spk:ip:${ip}`, HUB_LIMITS.PER_IP_SPEAKING_PER_HOUR)
  ) {
    res.status(429).json({ error: 'Speaking practice rate limit reached. Please try again later.' });
    return;
  }
  if (aiPausedGuard(res)) return;
  if (!checkAndIncrementDaily('speakingCalls')) {
    res.status(429).json({ error: 'Daily speaking practice limit reached.' });
    return;
  }

  const mode =
    req.body?.mode === 'daily_conversation' || req.body?.mode === 'role_play'
      ? req.body.mode
      : 'listen_repeat';
  const scenario = typeof req.body?.scenario === 'string' ? req.body.scenario.slice(0, 40) : undefined;
  const promptSentence = typeof req.body?.promptSentence === 'string' ? req.body.promptSentence.slice(0, 300) : undefined;
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : undefined;
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.slice(0, 60) : 'audio/webm';
  const typedText = typeof req.body?.typedText === 'string' ? req.body.typedText.trim().slice(0, 400) : undefined;

  if (audioBase64 && audioBase64.length > HUB_LIMITS.MAX_AUDIO_BASE64_BYTES) {
    res.status(400).json({ error: 'Audio recording exceeds 30-second limit.' });
    return;
  }
  if (!audioBase64 && !typedText) {
    res.status(400).json({ error: 'Provide voice audio or typed response.' });
    return;
  }

  try {
    const course = getCourseById(valid.courseId)!;
    const evaluation = await evaluateSpeakingPractice({
      course,
      level: valid.level,
      mode,
      scenario,
      uiLang: valid.uiLang,
      promptSentence,
      audioBase64,
      mimeType,
      typedText,
    });
    res.json(evaluation);
  } catch (err) {
    console.error('Speaking evaluate error:', err);
    res.status(500).json({ error: 'Could not evaluate response right now. Please try again.' });
  }
});

// 9. Final Exam (Server-timed, server-graded, verified 60+ question bank -> 30 random)
app.post('/api/exam/start', async (req, res) => {
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  if (!valid) {
    res.status(400).json({ error: 'Invalid course or level.' });
    return;
  }

  const deviceId = getDeviceId(req);
  const completedCount = Number(req.body?.completedLessonCount || 0);
  const totalCount = Number(req.body?.totalLessonCount || 0);
  const devBypass = IS_DEV_TEST_MODE && req.body?.devTestMode === true;

  if (!devBypass && (totalCount < 1 || completedCount < totalCount)) {
    res.status(403).json({
      error: 'Complete all lessons in this level before starting the Final Exam.',
    });
    return;
  }

  const cooldownUntil = store.getExamCooldown(deviceId, valid.courseId, valid.level);
  if (!devBypass && cooldownUntil > Date.now()) {
    res.status(429).json({
      error: 'Retake cooldown active. You can retake the exam after 1 hour.',
      retakeAvailableAt: cooldownUntil,
    });
    return;
  }

  const course = getCourseById(valid.courseId)!;

  try {
    let bank = store.getExamBank(valid.courseId, valid.level, valid.uiLang);
    if (!bank) {
      bank = await withGenerationLock(
        `exam:${outlineKey(valid.courseId, valid.level, valid.uiLang)}`,
        async () => {
          const doubleCheck = store.getExamBank(valid.courseId, valid.level, valid.uiLang);
          if (doubleCheck) return doubleCheck;
          if (store.isAiPaused()) {
            res.status(503).json({
              error: 'AI generation is temporarily paused by the administrator. Saved and offline lessons remain available.',
            });
            throw new Error('__LIMIT_HANDLED__');
          }

          let outline = store.getOutline(valid.courseId, valid.level, valid.uiLang);
          if (!outline) {
            if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
            outline = await generateCourseOutline(course, valid.level, valid.uiLang);
            await store.saveOutline(outline);
          }

          if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
          const savedLessons = store
            .getLessonsForCourseLevel(valid.courseId, valid.level, valid.uiLang)
            .filter((l) => l.verified);
          const questions = await generateAndVerifyExamBank(
            course,
            valid.level,
            valid.uiLang,
            outline,
            savedLessons
          );
          const created = {
            courseId: valid.courseId,
            level: valid.level,
            uiLang: valid.uiLang,
            questions,
            generatedAt: new Date().toISOString(),
          };
          await store.saveExamBank(created);
          return created;
        }
      );
    }

    const picked = shuffleArray(bank.questions).slice(0, HUB_LIMITS.EXAM_QUESTION_COUNT);
    const now = Date.now();
    const sessionId = `EXM-${crypto.randomBytes(12).toString('hex')}`;
    const session = {
      sessionId,
      deviceId,
      courseId: valid.courseId,
      level: valid.level,
      uiLang: valid.uiLang,
      questionIds: picked.map((q) => q.id),
      answers: {},
      startedAt: now,
      expiresAt: now + HUB_LIMITS.EXAM_DURATION_MS,
    };
    await store.saveExamSession(session);

    // NEVER send correctAnswer to client before submission!
    const safeQuestions = picked.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options ? shuffleArray(q.options) : undefined,
    }));

    res.json({
      sessionId: session.sessionId,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      serverNow: Date.now(),
      questions: safeQuestions,
      savedAnswers: session.answers,
    });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Exam start error:', err);
    res.status(500).json({ error: 'Could not start exam right now. Please try again.' });
  }
});

app.get('/api/exam/session/:sessionId', (req, res) => {
  const session = store.getExamSession(req.params.sessionId);
  if (!session) {
    res.status(404).json({ error: 'Exam session not found.' });
    return;
  }
  const bank = store.getExamBank(session.courseId, session.level, session.uiLang);
  if (!bank) {
    res.status(404).json({ error: 'Exam questions unavailable.' });
    return;
  }

  const questions = session.questionIds
    .map((id) => bank.questions.find((q) => q.id === id))
    .filter(Boolean)
    .map((q) => ({
      id: q!.id,
      type: q!.type,
      prompt: q!.prompt,
      options: q!.options,
    }));

  res.json({
    sessionId: session.sessionId,
    courseId: session.courseId,
    level: session.level,
    uiLang: session.uiLang,
    startedAt: session.startedAt,
    expiresAt: session.expiresAt,
    serverNow: Date.now(),
    submitted: Boolean(session.submittedAt),
    score: session.score,
    passed: session.passed,
    topicsToRevise: session.topicsToRevise,
    certificateIssuedId: session.certificateIssuedId,
    questions,
    savedAnswers: session.answers,
  });
});

app.post('/api/exam/answer', async (req, res) => {
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
  const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId : '';
  const answer = typeof req.body?.answer === 'string' ? req.body.answer : '';

  const session = store.getExamSession(sessionId);
  if (!session || session.submittedAt) {
    res.status(400).json({ error: 'Exam session is closed or invalid.' });
    return;
  }
  if (Date.now() > session.expiresAt + 15000) {
    res.status(400).json({ error: 'Exam time has expired.' });
    return;
  }
  if (!session.questionIds.includes(questionId)) {
    res.status(400).json({ error: 'Invalid question for this session.' });
    return;
  }

  session.answers[questionId] = answer;
  await store.saveExamSession(session);
  res.json({ saved: true });
});

app.post('/api/exam/submit', async (req, res) => {
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
  const session = store.getExamSession(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Exam session not found.' });
    return;
  }

  // Prevent repeated submission tampering
  if (session.submittedAt) {
    res.json({
      sessionId: session.sessionId,
      score: session.score,
      passed: session.passed,
      total: session.questionIds.length,
      topicsToRevise: session.topicsToRevise || [],
      certificateIssuedId: session.certificateIssuedId,
    });
    return;
  }

  // Merge any final answers sent in submit payload if still within grace window
  if (req.body?.answers && typeof req.body.answers === 'object' && Date.now() <= session.expiresAt + 30000) {
    for (const qId of session.questionIds) {
      if (typeof req.body.answers[qId] === 'string') {
        session.answers[qId] = req.body.answers[qId];
      }
    }
  }

  const bank = store.getExamBank(session.courseId, session.level, session.uiLang);
  if (!bank) {
    res.status(500).json({ error: 'Exam bank unavailable for grading.' });
    return;
  }

  let correctCount = 0;
  const weakTopics = new Set<string>();

  for (const qId of session.questionIds) {
    const q = bank.questions.find((item) => item.id === qId);
    if (!q) continue;
    const given = String(session.answers[qId] || '').trim();
    if (given && given === String(q.correctAnswer).trim()) {
      correctCount += 1;
    } else if (q.topic) {
      weakTopics.add(q.topic);
    }
  }

  const total = session.questionIds.length || 1;
  const score = Math.round((correctCount / total) * 100);
  const passed = score >= HUB_LIMITS.EXAM_PASS_PERCENT;

  session.submittedAt = Date.now();
  session.score = score;
  session.passed = passed;
  session.topicsToRevise = Array.from(weakTopics).slice(0, 6);
  await store.saveExamSession(session);

  let retakeAvailableAt: number | undefined;
  if (!passed) {
    retakeAvailableAt = Date.now() + HUB_LIMITS.EXAM_RETAKE_COOLDOWN_MS;
    await store.setExamCooldown(session.deviceId, session.courseId, session.level, retakeAvailableAt);
  }

  res.json({
    sessionId: session.sessionId,
    score,
    passed,
    correctCount,
    total,
    topicsToRevise: session.topicsToRevise,
    retakeAvailableAt,
  });
});

// 10. Issue Official Certificate (ONLY server-side, ONLY for verified pass)
app.post('/api/certificates/issue', async (req, res) => {
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
  const fullNameRaw = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().replace(/\s+/g, ' ') : '';

  if (!/^[A-Za-z][A-Za-z .'-]{0,78}[A-Za-z.]$/.test(fullNameRaw)) {
    res.status(400).json({ error: 'Please enter your full name using English letters only (2-80 characters).' });
    return;
  }

  const session = store.getExamSession(sessionId);
  if (!session || !session.submittedAt || !session.passed || typeof session.score !== 'number') {
    res.status(403).json({ error: 'A verified passing Final Exam is required to issue a certificate.' });
    return;
  }

  if (session.certificateIssuedId) {
    const existing = store.getCertificate(session.certificateIssuedId);
    if (existing) {
      res.json({ certificate: existing });
      return;
    }
  }

  const course = getCourseById(session.courseId);
  if (!course) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }

  const randomHex = crypto.randomBytes(6).toString('hex').toUpperCase();
  const certId = `DLH-${randomHex.slice(0, 4)}-${randomHex.slice(4, 8)}-${randomHex.slice(8, 12)}`;

  const certificate = {
    certId,
    fullName: fullNameRaw,
    courseId: course.id,
    courseTitle: course.title.en,
    level: session.level,
    score: session.score,
    issueDate: new Date().toISOString(),
  };

  await store.saveCertificate(certificate);
  session.certificateIssuedId = certId;
  await store.saveExamSession(session);

  res.json({ certificate });
});

// 11. Download Official A4 Landscape Certificate PDF
app.get('/api/certificates/:certId/pdf', async (req, res) => {
  const certId = req.params.certId.trim();
  const cert = store.getCertificate(certId);
  if (!cert) {
    res.status(404).json({ error: 'Certificate not found.' });
    return;
  }

  const origin =
    process.env.APP_URL ||
    `${req.protocol}://${req.get('host')}`;
  const verifyUrl = `${origin.replace(/\/$/, '')}/?verify=${encodeURIComponent(cert.certId)}`;

  try {
    const pdfBuf = await generateCertificatePdf({ cert, verifyUrl });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.certId}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    console.error('Certificate PDF error:', err);
    res.status(500).json({ error: 'Failed to generate certificate PDF.' });
  }
});

// 12. Public Certificate Verification (rate-limited)
app.get('/api/certificates/verify/:certId', (req, res) => {
  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (
    !checkRateLimit(`ver:dev:${deviceId}`, HUB_LIMITS.PER_DEVICE_VERIFY_PER_MINUTE, 60 * 1000) ||
    !checkRateLimit(`ver:ip:${ip}`, 40, 60 * 1000)
  ) {
    res.status(429).json({ error: 'Too many verification checks. Please wait a minute.' });
    return;
  }

  const certId = req.params.certId.trim();
  if (!/^DLH-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(certId)) {
    res.json({ valid: false });
    return;
  }

  const cert = store.getCertificate(certId);
  if (!cert) {
    res.json({ valid: false });
    return;
  }
  res.json({ valid: true, certificate: cert });
});

// 13. Optional 10-Question Placement Level Test
app.post('/api/level-test/start', async (req, res) => {
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const course = getCourseById(courseId);
  if (!course) {
    res.status(400).json({ error: 'Invalid course.' });
    return;
  }

  try {
    let bank = store.getLevelTest(courseId, uiLang);
    if (!bank) {
      if (aiPausedGuard(res)) return;
      bank = await withGenerationLock(`leveltest:${courseId}:${uiLang}`, async () => {
        const doubleCheck = store.getLevelTest(courseId, uiLang);
        if (doubleCheck) return doubleCheck;
        if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
        const questions = await generateLevelTest(course, uiLang);
        const created = {
          courseId,
          uiLang,
          questions,
          generatedAt: new Date().toISOString(),
        };
        await store.saveLevelTest(created);
        return created;
      });
    }

    // Never expose correct answers to the browser
    const clientQuestions = bank.questions.map((q) => ({
      id: q.id,
      difficulty: q.difficulty,
      prompt: q.prompt,
      options: shuffleArray(q.options),
    }));
    res.json({ questions: clientQuestions });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Level test start error:', err);
    void store.addErrorLog('api/level-test/start', err instanceof Error ? err.message : 'Level test error');
    res.status(500).json({ error: 'Could not prepare placement test right now.' });
  }
});

app.post('/api/level-test/submit', (req, res) => {
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  const bank = store.getLevelTest(courseId, uiLang);
  if (!bank) {
    res.status(404).json({ error: 'Level test not found.' });
    return;
  }

  let correctCount = 0;
  let advCorrect = 0;
  for (const q of bank.questions) {
    const given = String(answers[q.id] || '').trim();
    if (given && given === q.correctAnswer.trim()) {
      correctCount += 1;
      if (q.difficulty === 'advanced') advCorrect += 1;
    }
  }
  const total = bank.questions.length || 1;
  const score = Math.round((correctCount / total) * 100);
  const recommendedLevel: CourseLevel =
    score >= 80 && advCorrect >= 2 ? 'advanced' : score >= 50 ? 'intermediate' : 'beginner';

  res.json({ score, correctCount, total, recommendedLevel });
});

// 14. Practical Digital Task Review (Strict validation, never executes code/macros, never writes files to disk)
const ALLOWED_PRACTICAL_EXTS = new Set([
  '.csv',
  '.txt',
  '.md',
  '.json',
  '.html',
  '.css',
  '.js',
  '.py',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

app.post('/api/practical-task/review', async (req, res) => {
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const course = getCourseById(courseId);
  if (!course) {
    res.status(400).json({ error: 'Invalid course.' });
    return;
  }

  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (!checkRateLimit(`prac:dev:${deviceId}`, 20) || !checkRateLimit(`prac:ip:${ip}`, 40)) {
    res.status(429).json({ error: 'Practical review rate limit reached. Please try again later.' });
    return;
  }
  if (aiPausedGuard(res)) return;
  if (!checkAndIncrementDaily('aiGenerations')) {
    res.status(429).json({ error: 'Daily AI review limit reached. Please try again tomorrow.' });
    return;
  }

  const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 120) : undefined;
  const textContent = typeof req.body?.textContent === 'string' ? req.body.textContent.slice(0, 20000) : undefined;
  const base64Image = typeof req.body?.base64Image === 'string' ? req.body.base64Image : undefined;
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.slice(0, 60) : undefined;

  if (fileName) {
    const ext = path.extname(fileName).toLowerCase();
    if (!ALLOWED_PRACTICAL_EXTS.has(ext)) {
      res.status(400).json({
        error: 'Unsupported file type. Allowed: .csv, .txt, .md, .json, .html, .css, .js, .py, .png, .jpg, .webp',
      });
      return;
    }
  }
  if (base64Image) {
    if (!mimeType || !['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
      res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are allowed.' });
      return;
    }
    if (base64Image.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size must be under 1.5MB.' });
      return;
    }
  }
  if (!textContent?.trim() && !base64Image) {
    res.status(400).json({ error: 'Please paste text/code or upload a supported file or image.' });
    return;
  }

  try {
    const review = await reviewPracticalTask({
      course,
      uiLang,
      fileName,
      textContent,
      base64Image,
      mimeType,
    });
    res.json(review);
  } catch (err) {
    console.error('Practical review error:', err);
    void store.addErrorLog('api/practical-task/review', err instanceof Error ? err.message : 'Review failed');
    res.status(500).json({ error: 'Could not review your work right now. Please try again.' });
  }
});

// 15. Career Tools: Mock Interview & Resume Builder PDF
app.post('/api/mock-interview/prompt', async (req, res) => {
  const targetRole =
    typeof req.body?.targetRole === 'string' ? req.body.targetRole.trim().slice(0, 80) : 'Digital Skills Trainee';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const deviceId = getDeviceId(req);
  if (!checkRateLimit(`mi:dev:${deviceId}`, 25)) {
    res.status(429).json({ error: 'Rate limit reached. Please wait a little while.' });
    return;
  }
  if (aiPausedGuard(res)) return;
  if (!checkAndIncrementDaily('speakingCalls')) {
    res.status(429).json({ error: 'Daily practice limit reached.' });
    return;
  }
  try {
    const result = await generateMockInterviewPrompt({ targetRole: targetRole || 'Digital Skills Trainee', uiLang });
    res.json(result);
  } catch (err) {
    console.error('Mock interview prompt error:', err);
    res.status(500).json({ error: 'Could not generate interview question.' });
  }
});

app.post('/api/mock-interview/evaluate', async (req, res) => {
  const targetRole =
    typeof req.body?.targetRole === 'string' ? req.body.targetRole.trim().slice(0, 80) : 'Digital Skills Trainee';
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 400) : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : undefined;
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.slice(0, 60) : 'audio/webm';
  const typedText = typeof req.body?.typedText === 'string' ? req.body.typedText.trim().slice(0, 1200) : undefined;

  if (!question || (!audioBase64 && !typedText)) {
    res.status(400).json({ error: 'Provide an answer by text or voice.' });
    return;
  }
  if (audioBase64 && audioBase64.length > HUB_LIMITS.MAX_AUDIO_BASE64_BYTES) {
    res.status(400).json({ error: 'Voice answer exceeds 30-second limit.' });
    return;
  }

  const deviceId = getDeviceId(req);
  if (!checkRateLimit(`mi:dev:${deviceId}`, 25)) {
    res.status(429).json({ error: 'Rate limit reached. Please wait a little while.' });
    return;
  }
  if (aiPausedGuard(res)) return;
  if (!checkAndIncrementDaily('speakingCalls')) {
    res.status(429).json({ error: 'Daily practice limit reached.' });
    return;
  }

  try {
    const evaluation = await evaluateMockInterview({
      targetRole: targetRole || 'Digital Skills Trainee',
      question,
      uiLang,
      audioBase64,
      mimeType,
      typedText,
    });
    res.json(evaluation);
  } catch (err) {
    console.error('Mock interview evaluate error:', err);
    res.status(500).json({ error: 'Could not evaluate interview answer.' });
  }
});

app.post('/api/resume/pdf', async (req, res) => {
  const r = req.body?.resume;
  if (!r || typeof r !== 'object' || typeof r.fullName !== 'string' || !r.fullName.trim()) {
    res.status(400).json({ error: 'Please enter your Full Name before generating Resume PDF.' });
    return;
  }
  try {
    const pdfBuf = await generateResumePdf({
      template: r.template === 'modern' ? 'modern' : 'classic',
      fullName: String(r.fullName).slice(0, 80),
      email: String(r.email || '').slice(0, 120),
      phone: String(r.phone || '').slice(0, 30),
      location: String(r.location || '').slice(0, 100),
      summary: String(r.summary || '').slice(0, 1200),
      skills: String(r.skills || '').slice(0, 500),
      languages: String(r.languages || '').slice(0, 300),
      education: Array.isArray(r.education)
        ? r.education.slice(0, 10).map((e: Record<string, unknown>) => ({
            school: String(e?.school || '').slice(0, 120),
            degree: String(e?.degree || '').slice(0, 120),
            year: String(e?.year || '').slice(0, 20),
          }))
        : [],
      experience: Array.isArray(r.experience)
        ? r.experience.slice(0, 10).map((e: Record<string, unknown>) => ({
            role: String(e?.role || '').slice(0, 100),
            company: String(e?.company || '').slice(0, 100),
            duration: String(e?.duration || '').slice(0, 60),
            details: String(e?.details || '').slice(0, 600),
          }))
        : [],
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="resume-digital-learning-hub.pdf"');
    res.send(pdfBuf);
  } catch (err) {
    console.error('Resume PDF error:', err);
    res.status(500).json({ error: 'Could not generate Resume PDF.' });
  }
});

// 16. Backup Without Login (Rate-limited; strictly learning progress, bookmarks, scores & cert IDs — NO resume or chats)
app.post('/api/backup/create', async (req, res) => {
  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (!checkRateLimit(`bkp:c:${deviceId}`, 10) || !checkRateLimit(`bkp:c:ip:${ip}`, 20)) {
    res.status(429).json({ error: 'Too many backup requests. Please wait a little while.' });
    return;
  }

  const p = req.body || {};
  const code = `DLHB-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
  const payload = {
    code,
    createdAt: new Date().toISOString(),
    enrolledCourses: Array.isArray(p.enrolledCourses) ? p.enrolledCourses.slice(0, 200) : [],
    completedLessons: Array.isArray(p.completedLessons)
      ? p.completedLessons.filter((x: unknown) => typeof x === 'string').slice(0, 2500)
      : [],
    bookmarks: Array.isArray(p.bookmarks) ? p.bookmarks.slice(0, 300) : [],
    quizScores: p.quizScores && typeof p.quizScores === 'object' ? p.quizScores : {},
    certificateIds: Array.isArray(p.certificateIds)
      ? p.certificateIds.filter((x: unknown) => typeof x === 'string').slice(0, 200)
      : [],
    streakDays: Number.isFinite(Number(p.streakDays)) ? Math.max(0, Number(p.streakDays)) : 0,
    lastStudyDate: typeof p.lastStudyDate === 'string' ? p.lastStudyDate.slice(0, 20) : undefined,
    earnedBadges: Array.isArray(p.earnedBadges)
      ? p.earnedBadges.filter((x: unknown) => typeof x === 'string').slice(0, 30)
      : [],
  };

  await store.saveBackup(payload);
  res.json({ code, createdAt: payload.createdAt });
});

app.post('/api/backup/restore', (req, res) => {
  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (!checkRateLimit(`bkp:r:${deviceId}`, 12) || !checkRateLimit(`bkp:r:ip:${ip}`, 20)) {
    res.status(429).json({ error: 'Too many restore attempts. Please wait and try again.' });
    return;
  }
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!/^DLHB-[A-F0-9]{24}$/.test(code)) {
    res.status(400).json({ error: 'Invalid backup code format.' });
    return;
  }
  const backup = store.getBackup(code);
  if (!backup) {
    res.status(404).json({ error: 'Backup code not found or already deleted.' });
    return;
  }

  const certificates = backup.certificateIds
    .map((id) => store.getCertificate(id))
    .filter(Boolean);

  res.json({ backup, certificates });
});

app.post('/api/backup/delete', async (req, res) => {
  const deviceId = getDeviceId(req);
  if (!checkRateLimit(`bkp:d:${deviceId}`, 12)) {
    res.status(429).json({ error: 'Too many requests.' });
    return;
  }
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!/^DLHB-[A-F0-9]{24}$/.test(code)) {
    res.status(400).json({ error: 'Invalid backup code.' });
    return;
  }
  const deleted = await store.deleteBackup(code);
  if (!deleted) {
    res.status(404).json({ error: 'Backup not found.' });
    return;
  }
  res.json({ deleted: true });
});

// 17. Feedback & Anonymous Error Logging
app.post('/api/feedback', async (req, res) => {
  const deviceId = getDeviceId(req);
  const ip = getClientIp(req);
  if (!checkRateLimit(`fb:dev:${deviceId}`, 5) || !checkRateLimit(`fb:ip:${ip}`, 10)) {
    res.status(429).json({ error: 'Too many feedback submissions. Thank you!' });
    return;
  }
  // Simple honeypot spam field
  if (req.body?.website) {
    res.status(400).json({ error: 'Invalid submission.' });
    return;
  }
  const rating = Number(req.body?.rating);
  const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 40) : 'general';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1000) : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';

  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || message.length < 4) {
    res.status(400).json({ error: 'Please select a rating (1-5) and write a brief message.' });
    return;
  }

  await store.addFeedback({
    id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    rating,
    category,
    message,
    uiLang,
    createdAt: new Date().toISOString(),
  });
  res.json({ submitted: true });
});

app.post('/api/logs/error', async (req, res) => {
  const deviceId = getDeviceId(req);
  if (!checkRateLimit(`err:${deviceId}`, 10, 60 * 1000)) {
    res.status(429).json({ error: 'Rate limit exceeded.' });
    return;
  }
  const source = typeof req.body?.source === 'string' ? req.body.source.slice(0, 60) : 'client';
  const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 240) : 'Unknown error';
  await store.addErrorLog(source, message);
  res.json({ logged: true });
});

// 18. Private Owner Admin Routes (Server-Verified Google ID Token === zakariyamuhammed654@gmail.com)
app.get('/api/admin/overview', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  res.json(store.getAdminOverview());
});

app.post('/api/admin/toggle-ai', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const paused = Boolean(req.body?.paused);
  await store.setAiPaused(paused);
  res.json({ aiPaused: store.isAiPaused() });
});

app.post('/api/admin/announcement', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const active = Boolean(req.body?.active);
  const en = typeof req.body?.en === 'string' ? req.body.en.trim().slice(0, 400) : '';
  const ml = typeof req.body?.ml === 'string' ? req.body.ml.trim().slice(0, 400) : '';
  const ann = { active, en, ml, updatedAt: new Date().toISOString() };
  await store.setAnnouncement(ann);
  res.json({ announcement: ann });
});

app.post('/api/admin/lesson/hide', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
  const hidden = Boolean(req.body?.hidden);
  if (!key) {
    res.status(400).json({ error: 'Missing lesson key.' });
    return;
  }
  await store.setLessonHidden(key, hidden);
  res.json({ hiddenLessons: store.getHiddenLessons() });
});

app.post('/api/admin/lesson/regenerate', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const valid = validateCourseAndLevel(req.body?.courseId, req.body?.level, req.body?.uiLang);
  const moduleIndex = Number(req.body?.moduleIndex);
  const lessonIndex = Number(req.body?.lessonIndex);
  if (!valid || !Number.isInteger(moduleIndex) || !Number.isInteger(lessonIndex)) {
    res.status(400).json({ error: 'Invalid lesson coordinates.' });
    return;
  }

  if (store.isAiPaused()) {
    res.status(503).json({ error: 'AI generation is paused. Existing cached lesson preserved.' });
    return;
  }

  const course = getCourseById(valid.courseId)!;
  const outline = store.getOutline(valid.courseId, valid.level, valid.uiLang);
  const mod = outline?.modules.find((m) => m.index === moduleIndex);
  const les = mod?.lessons.find((l) => l.index === lessonIndex);
  if (!outline || !mod || !les) {
    res.status(404).json({ error: 'Course outline or lesson entry not found. Open the course first.' });
    return;
  }

  try {
    const regenerated = await generateAndVerifyLesson(
      course,
      valid.level,
      moduleIndex,
      mod.title,
      lessonIndex,
      les.title,
      les.summary,
      valid.uiLang
    );
    await store.saveLesson(regenerated);
    res.json({ regenerated: true, lesson: regenerated });
  } catch (err) {
    console.error('Admin regenerate error:', err);
    res.status(500).json({ error: 'Failed to regenerate lesson. Existing cached lesson was preserved.' });
  }
});

// 19. Verified User AI Endpoints (Jobs Skill Matching & Safety Scam/Spam Screening)
app.post('/api/jobs/match', async (req, res) => {
  const user = await requireVerifiedUser(req, res);
  if (!user) return;
  if (!checkRateLimit(`jmatch:${user.uid}`, 15)) {
    res.status(429).json({ error: 'Job matching limit reached. Please try again later.' });
    return;
  }
  if (aiPausedGuard(res)) return;

  const skills = Array.isArray(req.body?.skills)
    ? req.body.skills.filter((s: unknown) => typeof s === 'string').slice(0, 25)
    : [];
  const completedCourseTitles = Array.isArray(req.body?.completedCourseTitles)
    ? req.body.completedCourseTitles.filter((s: unknown) => typeof s === 'string').slice(0, 30)
    : [];
  const jobs = Array.isArray(req.body?.jobs) ? req.body.jobs.slice(0, 15) : [];

  try {
    const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
    const availableCourseTitles = COURSES.map((c) => ({ id: c.id, title: c.title[uiLang] }));
    const result = await matchJobsForProfile({
      skills,
      completedCourseTitles,
      jobs,
      availableCourseTitles,
      uiLang,
    });
    res.json(result);
  } catch (err) {
    console.error('Job match error:', err);
    res.status(500).json({ error: 'Could not compute job matches right now.' });
  }
});

app.get('/api/admin/pregen/status', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  res.json(pregenerator.getStatus());
});

app.post('/api/admin/pregen/control', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const action = req.body?.action;
  if (action === 'start') {
    await pregenerator.start();
  } else if (action === 'pause') {
    await pregenerator.pause();
  } else if (action === 'resume') {
    await pregenerator.resume();
  } else if (action === 'retry_failed') {
    await pregenerator.retryFailed();
  } else if (action === 'set_cost_limit') {
    const limit = Number(req.body?.dailyCostLimitUsd);
    if (!Number.isFinite(limit) || limit < 0.1 || limit > 100) {
      res.status(400).json({ error: 'Cost limit must be between $0.10 and $100.' });
      return;
    }
    await pregenerator.setCostLimit(limit);
  } else {
    res.status(400).json({ error: 'Invalid pregen action.' });
    return;
  }
  res.json(pregenerator.getStatus());
});

app.post('/api/safety/screen', async (req, res) => {
  const user = await requireVerifiedUser(req, res);
  if (!user) return;
  if (!checkRateLimit(`safety:${user.uid}`, 40)) {
    res.status(429).json({ error: 'Too many submissions. Please wait a moment.' });
    return;
  }
  const allowedTypes = new Set([
    'job',
    'post',
    'comment',
    'message',
    'teacher_profile',
    'class_request',
    'review',
    'class_note',
  ]);
  const contentType =
    typeof req.body?.contentType === 'string' && allowedTypes.has(req.body.contentType)
      ? (req.body.contentType as
          | 'job'
          | 'post'
          | 'comment'
          | 'message'
          | 'teacher_profile'
          | 'class_request'
          | 'review'
          | 'class_note')
      : 'post';
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 2500) : '';
  if (!text) {
    res.status(400).json({ error: 'Content is empty.' });
    return;
  }
  try {
    const result = await screenSafetyContent({ contentType, text });
    res.json(result);
  } catch {
    res.json({ safe: true, asksForMoney: false, reason: 'OK' });
  }
});

// 20. Step 12 Admin TTS Cap + Step 14 & 15 Exam Preparation (Gov Jobs & College Entrance)
function getEffectiveExamCatalog(): ExamDefinition[] {
  return mergeCatalogWithCustom(store.getCustomExams());
}

function resolveExam(examId: unknown): ExamDefinition | undefined {
  if (typeof examId !== 'string') return undefined;
  return getEffectiveExamCatalog().find((e) => e.id === examId.trim());
}

app.post('/api/admin/tts-limit', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const limit = Number(req.body?.ttsDailyLimit);
  if (!Number.isInteger(limit) || limit < 10 || limit > 10000) {
    res.status(400).json({ error: 'Daily TTS limit must be between 10 and 10,000.' });
    return;
  }
  await store.setTtsDailyLimit(limit);
  res.json({ ttsDailyLimit: store.getTtsDailyLimit() });
});

app.get('/api/exams', (_req, res) => {
  res.json({
    exams: getEffectiveExamCatalog(),
    notice: EXAM_AFFILIATION_NOTICE,
  });
});

app.post('/api/admin/exams', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const body = req.body?.exam;
  const rawTitle = typeof body?.name === 'string' ? body.name : typeof body?.title === 'string' ? body.title : '';
  if (!body || typeof body !== 'object' || typeof body.id !== 'string' || !rawTitle.trim()) {
    res.status(400).json({ error: 'Exam id and name are required.' });
    return;
  }
  const cleanId = body.id.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 48);
  if (!cleanId || rawTitle.trim().length < 2) {
    res.status(400).json({ error: 'Invalid exam details.' });
    return;
  }

  const base = resolveExam(cleanId) || EXAMS_CATALOG.find((e) => e.id === cleanId);
  const marksPerCorrect = Number.isFinite(Number(body.marksPerCorrect))
    ? Math.max(1, Math.min(10, Number(body.marksPerCorrect)))
    : base?.marksPerCorrect ?? 1;
  const negativeMarksPerWrong = Number.isFinite(Number(body.negativeMarksPerWrong))
    ? Math.max(0, Math.min(4, Number(body.negativeMarksPerWrong)))
    : base?.negativeMarksPerWrong ?? 0.25;

  const exam: ExamDefinition = {
    id: cleanId,
    kind: body.kind === 'entrance' ? 'entrance' : 'government',
    categoryId:
      typeof body.categoryId === 'string' && body.categoryId.trim()
        ? (body.categoryId.trim() as ExamDefinition['categoryId'])
        : body.kind === 'entrance'
        ? 'college_entrance'
        : base?.categoryId || 'kerala_psc',
    name: rawTitle.trim().slice(0, 120),
    shortName: (typeof body.shortName === 'string' && body.shortName.trim() ? body.shortName.trim() : rawTitle.trim()).slice(0, 40),
    conductingBody: (typeof body.conductingBody === 'string' && body.conductingBody.trim()
      ? body.conductingBody.trim()
      : base?.conductingBody || 'Official Exam Body').slice(0, 120),
    overview: (typeof body.overview === 'string' && body.overview.trim()
      ? body.overview.trim()
      : base?.overview || 'Competitive exam preparation').slice(0, 500),
    eligibility: (typeof body.eligibility === 'string' && body.eligibility.trim()
      ? body.eligibility.trim()
      : base?.eligibility || 'Check official notification.').slice(0, 300),
    examPattern: (typeof body.examPattern === 'string' && body.examPattern.trim()
      ? body.examPattern.trim()
      : base?.examPattern || 'Check official notification.').slice(0, 400),
    totalMarks: Number.isFinite(Number(body.totalMarks))
      ? Math.max(10, Math.min(1000, Number(body.totalMarks)))
      : base?.totalMarks ?? 100,
    durationMinutes: Number.isFinite(Number(body.durationMinutes))
      ? Math.max(10, Math.min(300, Number(body.durationMinutes)))
      : base?.durationMinutes ?? 60,
    marksPerCorrect,
    negativeMarksPerWrong,
    negativeMarkingSummary:
      typeof body.negativeMarkingSummary === 'string' && body.negativeMarkingSummary.trim()
        ? body.negativeMarkingSummary.trim().slice(0, 160)
        : base?.negativeMarkingSummary || `+${marksPerCorrect} per correct, -${negativeMarksPerWrong} per wrong answer.`,
    officialUrl:
      typeof body.officialUrl === 'string' && /^https?:\/\//i.test(body.officialUrl.trim())
        ? body.officialUrl.trim()
        : base?.officialUrl || 'https://www.india.gov.in/',
    officialPapersUrl:
      typeof body.officialPapersUrl === 'string' && /^https?:\/\//i.test(body.officialPapersUrl.trim())
        ? body.officialPapersUrl.trim()
        : base?.officialPapersUrl || base?.officialUrl || 'https://www.india.gov.in/',
    lastCheckedDate:
      typeof body.lastCheckedDate === 'string' && body.lastCheckedDate.trim()
        ? body.lastCheckedDate.trim().slice(0, 20)
        : new Date().toISOString().slice(0, 10),
    syllabusStatus:
      body.syllabusStatus === 'verified' || (Array.isArray(body.subjects) && body.subjects.length > 0)
        ? 'verified'
        : base?.syllabusStatus || 'not_yet_available',
    syllabusNote: typeof body.syllabusNote === 'string' ? body.syllabusNote.trim().slice(0, 240) : base?.syllabusNote,
    subjects: Array.isArray(body.subjects) && body.subjects.length > 0 ? body.subjects : base?.subjects || [],
  };

  await store.saveCustomExam(exam);
  res.json({ exam, exams: getEffectiveExamCatalog() });
});

app.post('/api/admin/exams/syllabus-pdf', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const exam = resolveExam(req.body?.examId);
  const base64Pdf = typeof req.body?.base64Pdf === 'string' ? req.body.base64Pdf : '';
  if (!exam || !base64Pdf) {
    res.status(400).json({ error: 'Exam ID and syllabus PDF file are required.' });
    return;
  }
  if (base64Pdf.length > 8 * 1024 * 1024) {
    res.status(400).json({ error: 'PDF size must be under 5MB.' });
    return;
  }
  if (aiPausedGuard(res)) return;

  try {
    // Processed strictly in memory and discarded immediately after extraction
    const subjects = await parseOfficialSyllabusPdf({ examTitle: exam.name, base64Pdf });
    const updated: ExamDefinition = {
      ...exam,
      subjects,
      syllabusStatus: 'verified',
      syllabusNote: 'Verified from official syllabus PDF.',
      lastCheckedDate: new Date().toISOString().slice(0, 10),
    };
    await store.saveCustomExam(updated);
    res.json({ exam: updated, exams: getEffectiveExamCatalog() });
  } catch (err) {
    console.error('Syllabus PDF parse error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not extract syllabus from PDF.' });
  }
});

function findExamTopicById(exam: ExamDefinition, topicId: string) {
  for (const subj of exam.subjects) {
    const topic = subj.topics.find((t) => t.id === topicId);
    if (topic) return { subject: subj, topic };
    if (subj.id === topicId && subj.topics.length > 0) {
      return { subject: subj, topic: subj.topics[0] };
    }
  }
  return null;
}

app.post('/api/exams/lesson', async (req, res) => {
  const exam = resolveExam(req.body?.examId);
  const chapterId = typeof req.body?.chapterId === 'string' ? req.body.chapterId.trim() : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  if (!exam || !chapterId) {
    res.status(400).json({ error: 'Invalid exam or chapter.' });
    return;
  }

  const preverified = PREVERIFIED_EXAM_LESSONS[`${exam.id}:${chapterId}:${uiLang}`];
  const saved = store.getExamLesson(exam.id, chapterId, uiLang);
  if (saved && saved.verified) {
    res.json({ lesson: saved, cached: true });
    return;
  }
  if (preverified) {
    res.json({ lesson: preverified, cached: true });
    return;
  }

  const found = findExamTopicById(exam, chapterId);
  if (!found || !found.topic.verified) {
    res.status(404).json({ error: 'Verified syllabus topic not found for this exam yet.' });
    return;
  }

  if (aiPausedGuard(res)) return;

  try {
    const lesson = await withGenerationLock(`examles:${exam.id}:${found.topic.id}:${uiLang}`, async () => {
      const again = store.getExamLesson(exam.id, found.topic.id, uiLang);
      if (again && again.verified) return again;
      if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
      const created = await generateVerifiedExamLesson({
        exam,
        subjectId: found.subject.id,
        topicId: found.topic.id,
        topicTitle: found.topic.title,
        topicSummary: `${found.subject.name} — ${found.topic.title}`,
        uiLang,
      });
      await store.saveExamLesson(created);
      return created;
    });
    res.json({ lesson, cached: false });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Exam lesson error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not load study notes right now.' });
  }
});

app.post('/api/exams/pdf', async (req, res) => {
  const exam = resolveExam(req.body?.examId);
  const chapterId = typeof req.body?.chapterId === 'string' ? req.body.chapterId.trim() : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  if (!exam || !chapterId) {
    res.status(400).json({ error: 'Invalid exam or chapter.' });
    return;
  }
  const lesson =
    store.getExamLesson(exam.id, chapterId, uiLang) ||
    PREVERIFIED_EXAM_LESSONS[`${exam.id}:${chapterId}:${uiLang}`];
  if (!lesson) {
    res.status(404).json({ error: 'Open this study lesson first before downloading PDF.' });
    return;
  }
  try {
    const pdfBuf = await generateExamLessonPdf({ lesson, examTitle: exam.name });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${exam.id}-${chapterId}-${uiLang}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    console.error('Exam PDF error:', err);
    res.status(500).json({ error: 'Could not generate study PDF.' });
  }
});

app.post('/api/exams/quiz', async (req, res) => {
  const exam = resolveExam(req.body?.examId);
  const chapterId = typeof req.body?.chapterId === 'string' && req.body.chapterId.trim() ? req.body.chapterId.trim() : 'all';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const mode = req.body?.mode === 'daily' ? 'daily' : 'topic';
  if (!exam) {
    res.status(400).json({ error: 'Invalid exam.' });
    return;
  }

  const found = chapterId !== 'all' ? findExamTopicById(exam, chapterId) : null;
  const subjMatch = chapterId !== 'all' ? exam.subjects.find((s) => s.id === chapterId) : undefined;
  const poolScope = `${mode}:${chapterId}`;

  try {
    let pool = store.getExamQuizPool(exam.id, poolScope, uiLang);
    if (!pool?.length && uiLang === 'en' && mode === 'topic' && chapterId === 'all' && PREVERIFIED_EXAM_QUESTIONS[exam.id]) {
      pool = PREVERIFIED_EXAM_QUESTIONS[exam.id];
    }
    if (!pool?.length && uiLang === 'en' && mode === 'topic' && PREVERIFIED_EXAM_QUESTIONS[exam.id]) {
      const filtered = PREVERIFIED_EXAM_QUESTIONS[exam.id].filter((q) => q.subjectId === chapterId || q.subjectId === found?.subject.id);
      if (filtered.length >= 5) pool = filtered;
    }

    if (!pool?.length) {
      if (aiPausedGuard(res)) return;
      pool = await withGenerationLock(`examq:${exam.id}:${poolScope}:${uiLang}`, async () => {
        const again = store.getExamQuizPool(exam.id, poolScope, uiLang);
        if (again?.length) return again;
        if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
        const generated = await generateVerifiedExamQuestions({
          exam,
          subjectId: found?.subject.id || subjMatch?.id,
          subjectName: found?.subject.name || subjMatch?.name,
          topicTitle: found?.topic.title || subjMatch?.name,
          mode,
          count: 10,
          uiLang,
        });
        await store.saveExamQuizPool(exam.id, poolScope, uiLang, generated);
        return generated;
      });
    }

    res.json({ questions: shuffleArray(pool).slice(0, 10) });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Exam quiz error:', err);
    res.status(500).json({ error: 'Could not prepare practice questions right now.' });
  }
});

app.post('/api/exams/mock/start', async (req, res) => {
  const exam = resolveExam(req.body?.examId);
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const count = Math.max(10, Math.min(30, Number(req.body?.questionCount || 15)));
  if (!exam) {
    res.status(400).json({ error: 'Invalid exam.' });
    return;
  }

  try {
    let pool = store.getExamQuizPool(exam.id, 'mock', uiLang);
    if (!pool?.length && uiLang === 'en' && PREVERIFIED_EXAM_QUESTIONS[exam.id]?.length >= 10) {
      pool = PREVERIFIED_EXAM_QUESTIONS[exam.id];
    }
    if (!pool?.length) {
      if (aiPausedGuard(res)) return;
      pool = await withGenerationLock(`exammock:${exam.id}:${uiLang}`, async () => {
        const again = store.getExamQuizPool(exam.id, 'mock', uiLang);
        if (again?.length) return again;
        if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
        const generated = await generateVerifiedExamQuestions({
          exam,
          mode: 'mock',
          count: 20,
          uiLang,
        });
        await store.saveExamQuizPool(exam.id, 'mock', uiLang, generated);
        return generated;
      });
    }

    const picked = shuffleArray(pool).slice(0, Math.min(count, pool.length));
    const sessionId = `EXMOCK-${crypto.randomBytes(8).toString('hex')}`;
    const durationMinutes = Math.max(10, Math.min(60, picked.length * 2));
    const now = Date.now();
    await store.saveExamMockSession({
      sessionId,
      examId: exam.id,
      mode: 'mock',
      questions: picked,
      createdAt: new Date(now).toISOString(),
    });

    // Strip answers until submitted
    const clientQuestions = picked.map((q) => ({
      id: q.id,
      topic: `${q.subjectName} · ${q.topicTitle}`,
      prompt: q.prompt,
      options: shuffleArray(q.options),
      difficulty: 'medium' as const,
    }));

    res.json({
      sessionId,
      examId: exam.id,
      startedAt: now,
      expiresAt: now + durationMinutes * 60 * 1000,
      marksPerCorrect: exam.marksPerCorrect,
      negativeMarkingFactor: exam.negativeMarksPerWrong,
      questions: clientQuestions,
    });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Exam mock start error:', err);
    res.status(500).json({ error: 'Could not start mock test right now.' });
  }
});

app.post('/api/exams/mock/submit', async (req, res) => {
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
  const session = store.getExamMockSession(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Mock test session not found.' });
    return;
  }
  const exam = resolveExam(session.examId);
  if (!exam) {
    res.status(404).json({ error: 'Exam definition not found.' });
    return;
  }

  const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  const topicStats = new Map<string, { wrong: number; total: number }>();

  const review = session.questions.map((q) => {
    const selected = typeof answers[q.id] === 'string' ? String(answers[q.id]).trim() : '';
    const isCorrect = Boolean(selected && selected === q.correctAnswer.trim());
    if (!selected) unansweredCount += 1;
    else if (isCorrect) correctCount += 1;
    else wrongCount += 1;

    const subj = q.subjectName || q.topicTitle;
    const st = topicStats.get(subj) || { wrong: 0, total: 0 };
    st.total += 1;
    if (!isCorrect) st.wrong += 1;
    topicStats.set(subj, st);

    return {
      questionId: q.id,
      topic: q.topicTitle,
      prompt: q.prompt,
      selectedAnswer: selected,
      correctAnswer: q.correctAnswer,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const maxScore = Number((session.questions.length * exam.marksPerCorrect).toFixed(2));
  const rawScore = Number(
    (correctCount * exam.marksPerCorrect - wrongCount * exam.negativeMarksPerWrong).toFixed(2)
  );
  const accuracyPct = Math.round((correctCount / Math.max(1, session.questions.length)) * 100);
  const weakTopics = Array.from(topicStats.entries())
    .map(([subjectName, s]) => ({
      subjectName,
      wrong: s.wrong,
      total: s.total,
    }))
    .sort((a, b) => b.wrong - a.wrong);

  const result: ExamMockResult & { review?: typeof review } = {
    id: sessionId,
    examId: exam.id,
    examName: exam.shortName,
    mode: session.mode,
    correctCount,
    wrongCount,
    unansweredCount,
    rawScore,
    maxScore,
    accuracyPct,
    weakTopics,
    completedAt: new Date().toISOString(),
    review,
  };

  res.json(result);
});

app.get('/api/exams/current-affairs', async (req, res) => {
  const uiLang: Language = req.query.lang === 'ml' ? 'ml' : 'en';
  const today = new Date().toISOString().slice(0, 10);
  const cached = store.getCurrentAffairs(today, uiLang);
  if (cached) {
    res.json({ data: { ...cached, cached: true }, cached: true });
    return;
  }

  if (aiPausedGuard(res)) return;
  try {
    const data = await withGenerationLock(`curraff:${today}:${uiLang}`, async () => {
      const again = store.getCurrentAffairs(today, uiLang);
      if (again) return again;
      if (!checkGenerationLimits(req, res)) throw new Error('__LIMIT_HANDLED__');
      const fetched = await fetchGroundedCurrentAffairs(uiLang);
      await store.saveCurrentAffairs(fetched);
      return fetched;
    });
    res.json({ data, cached: false });
  } catch (err) {
    if (err instanceof Error && err.message === '__LIMIT_HANDLED__') return;
    console.error('Current affairs error:', err);
    void store.addErrorLog('api/exams/current-affairs', err instanceof Error ? err.message : 'Current affairs failed');
    res.status(500).json({ error: 'Could not load current affairs right now.' });
  }
});

app.post('/api/exams/report', async (req, res) => {
  const exam = resolveExam(req.body?.examId);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
  const uiLang: Language = req.body?.uiLang === 'ml' ? 'ml' : 'en';
  const topicId = typeof req.body?.chapterId === 'string' && req.body.chapterId.trim()
    ? req.body.chapterId.trim()
    : 'general';
  const hasQuestionId = typeof req.body?.questionId === 'string' && req.body.questionId.trim().length > 0;
  if (!exam || reason.length < 4) {
    res.status(400).json({ error: 'Please briefly describe the error.' });
    return;
  }
  const deviceId = getDeviceId(req);
  if (!checkRateLimit(`exrep:${deviceId}`, 8)) {
    res.status(429).json({ error: 'Report limit reached. Thank you for helping keep content accurate.' });
    return;
  }
  const report = {
    id: `er_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    examId: exam.id,
    topicId,
    uiLang,
    itemType: hasQuestionId ? ('question' as const) : ('lesson' as const),
    reason,
    fixed: false,
    reportedAt: new Date().toISOString(),
  };
  await store.addExamMistakeReport(report);
  res.json({ reported: true, report });
});

app.post('/api/admin/exams/report-fix', async (req, res) => {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId : '';
  const reports = store.getAdminOverview().examMistakeReports;
  const report = reports.find((r) => r.id === reportId);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const exam = resolveExam(report.examId);
  if (!exam) {
    res.status(404).json({ error: 'Exam not found.' });
    return;
  }
  if (report.topicId && report.itemType === 'lesson') {
    const existingLesson = store.getExamLesson(exam.id, report.topicId, report.uiLang);
    if (existingLesson) {
      try {
        const resFix = await recheckAndFixExamLesson({
          exam,
          lesson: existingLesson,
          reason: report.reason,
        });
        if (resFix.updated) {
          await store.saveExamLesson(resFix.lesson);
        }
        await store.markExamMistakeFixed(report.id);
        res.json({ fixed: true, message: resFix.message });
        return;
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Recheck failed.' });
        return;
      }
    }
  }
  await store.markExamMistakeFixed(report.id);
  res.json({ fixed: true, message: 'Report reviewed and marked resolved.' });
});

// Block direct browser access to server-only code, assets, data store, and environment files
app.use(['/server', '/.env', '/.git'], (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (
    p.startsWith('/server/') ||
    p === '/server.ts' ||
    p.startsWith('/.env') ||
    p === '/package.json' ||
    p === '/package-lock.json' ||
    p === '/tsconfig.json'
  ) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  next();
});

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const safeClient = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled: skip WebSocket connection */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          )
          .replace(
            'const socket = new WebSocket(socketUrl, "vite-ping");',
            'return false; const socket = null;'
          )
          .replace(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(safeClient);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Digital Learning Hub server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
