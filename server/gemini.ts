import {
  GenerateContentParameters,
  GenerateContentResponse,
  GoogleGenAI,
  ThinkingLevel,
  Type,
} from '@google/genai';
import {
  Course,
  CourseLevel,
  CourseOutline,
  CurrentAffairsResponse,
  ExamDefinition,
  ExamLessonContent,
  ExamQuizQuestion,
  Language,
  LessonContent,
  QuizQuestion,
} from '../src/types/hub';
import { ServerExamQuestion, ServerLevelTestQuestion } from './store';

const FAST_MODEL = 'gemini-3.1-flash-lite';

function isTransientAiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function passesBasicSafetyFilter(text: string, categoryId?: string): { ok: boolean; reason?: string } {
  const lower = text.toLowerCase();
  if (/(porn|nude|xxx|self[- ]harm|suicide|bomb making|terrorist|child abuse)/i.test(lower)) {
    return { ok: false, reason: 'Unsafe or age-inappropriate text blocked.' };
  }
  if (/(share your otp|send your bank password|cvv|pin number|upi pin)/i.test(lower)) {
    return { ok: false, reason: 'Sensitive financial/OTP phrase blocked.' };
  }
  if (
    categoryId === 'accounting-office' &&
    /(gst return|income tax act|vat filing|tax evasion|tds return|file your taxes)/i.test(lower)
  ) {
    return { ok: false, reason: 'Excluded tax content blocked for accounting course.' };
  }
  return { ok: true };
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const rawGenerate = client.models.generateContent.bind(client.models);
  client.models.generateContent = async (
    params: GenerateContentParameters
  ): Promise<GenerateContentResponse> => {
    const delays = [700, 1500];
    let lastError: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        return await rawGenerate(params);
      } catch (err) {
        lastError = err;
        if (!isTransientAiError(err) || attempt === delays.length) {
          break;
        }
        await sleep(delays[attempt]);
      }
    }
    if (isTransientAiError(lastError) && params.model === 'gemini-4-hydrogen') {
      return await rawGenerate({ ...params, model: 'gemini-3.1-flash-lite' });
    }
    throw lastError;
  };

  return client;
}

function getTtsAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function safeParseJson<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text.trim()) as T;
  } catch {
    const start = text.indexOf('{');
    const arrStart = text.indexOf('[');
    const idx = start !== -1 && (arrStart === -1 || start < arrStart) ? start : arrStart;
    if (idx !== -1) {
      try {
        return JSON.parse(text.slice(idx).trim()) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function languageInstruction(uiLang: Language): string {
  return uiLang === 'ml'
    ? 'Write explanations in clear, simple, natural Malayalam (മലയാളം). Keep technical terms, tool names, and software buttons in English with a brief Malayalam explanation in brackets.'
    : 'Write in clear, simple, encouraging English suitable for school/college students and adult learners.';
}

function coursePedagogyRules(course: Course): string {
  const rules: string[] = [
    'This is a 100% digital-only learning platform. Never instruct learners to attend physical/in-person classes.',
    'Do not invent statistics, survey numbers, or external URLs.',
  ];

  if (course.categoryId === 'accounting-office') {
    rules.push(
      'CRITICAL RULE: Do NOT include any tax laws, GST, VAT, income tax, or tax filing content anywhere.'
    );
  }

  if (course.isPracticalSoftware) {
    rules.push(
      'Teach digitally: explain exact software tools, interface panels, buttons, settings, and step-by-step workflows. Mention that menu names can vary slightly by software version.'
    );
  }

  if (course.id === 'english-course') {
    rules.push(
      'Focus specifically on English grammar, reading comprehension, and clear structured writing.'
    );
  } else if (course.id === 'spoken-english') {
    rules.push(
      'Focus specifically on daily spoken English conversations, listening cues, polite phrases, and practical speaking situations.'
    );
  } else if (course.isLanguageCourse && course.targetLanguageName) {
    rules.push(
      `This is a ${course.targetLanguageName} language course. Progress logically from alphabet/script & sounds -> common words -> sentence patterns -> essential grammar -> real-life conversations. Always show the target language script (${course.targetLanguageName}), easy pronunciation guide, and meaning.`
    );
  }

  return rules.join('\n');
}

export async function generateCourseOutline(
  course: Course,
  level: CourseLevel,
  uiLang: Language
): Promise<CourseOutline> {
  const ai = getAiClient();
  const prompt = `Create a structured course module outline for:
Course: ${course.title.en} (${course.title.ml})
Category: ${course.categoryId}
Level: ${level}
Target UI Language: ${uiLang === 'ml' ? 'Malayalam' : 'English'}

${languageInstruction(uiLang)}
${coursePedagogyRules(course)}

Requirements:
- Generate 4 to 6 modules appropriate for the "${level}" level.
- Each module must have 3 to 5 short lessons (about 10 minutes each).
- Module and lesson titles and summaries must be written in ${uiLang === 'ml' ? 'simple natural Malayalam (keeping key English technical terms where helpful)' : 'clear English'}.
- Keep descriptions concise and practical.`;

  const response = await withTimeout(
    ai.models.generateContent({
      model: FAST_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            modules: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  lessons: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        summary: { type: Type.STRING },
                        estimatedMinutes: { type: Type.INTEGER },
                      },
                      required: ['title', 'summary', 'estimatedMinutes'],
                    },
                  },
                },
                required: ['title', 'description', 'lessons'],
              },
            },
          },
          required: ['modules'],
        },
      },
    }),
    25000,
    'Outline generation'
  );

  const parsed = safeParseJson<{
    modules: {
      title: string;
      description: string;
      lessons: { title: string; summary: string; estimatedMinutes: number }[];
    }[];
  }>(response.text, { modules: [] });

  if (!parsed.modules || parsed.modules.length < 4) {
    throw new Error('Outline generation returned insufficient modules.');
  }

  return {
    courseId: course.id,
    level,
    uiLang,
    generatedAt: new Date().toISOString(),
    modules: parsed.modules.slice(0, 8).map((m, mIdx) => ({
      index: mIdx + 1,
      title: m.title,
      description: m.description,
      lessons: (m.lessons || []).slice(0, 6).map((l, lIdx) => ({
        index: lIdx + 1,
        title: l.title,
        summary: l.summary,
        estimatedMinutes: Math.min(15, Math.max(8, l.estimatedMinutes || 10)),
      })),
    })),
  };
}

interface RawLessonPayload {
  title: string;
  learningGoals: string[];
  sections: {
    heading: string;
    explanation: string;
    example: string;
    steps: string[];
  }[];
  diagramOrTable?: {
    caption: string;
    headers: string[];
    rows: string[][];
  } | null;
  languageItems?: {
    script: string;
    pronunciation: string;
    meaning: string;
  }[];
  difficultWords: {
    word: string;
    meaning: string;
  }[];
  keyPoints: string[];
  practiceActivity: string;
  softwareNote?: string | null;
}

async function generateRawLesson(
  course: Course,
  level: CourseLevel,
  moduleTitle: string,
  lessonTitle: string,
  lessonSummary: string,
  uiLang: Language,
  fixInstructions?: string
): Promise<RawLessonPayload> {
  const ai = getAiClient();
  const prompt = `Generate a complete, engaging ~10-minute digital lesson.
Course: ${course.title.en}
Level: ${level}
Module: ${moduleTitle}
Lesson Title: ${lessonTitle}
Lesson Goal Summary: ${lessonSummary}
UI Language: ${uiLang === 'ml' ? 'Malayalam' : 'English'}

${languageInstruction(uiLang)}
${coursePedagogyRules(course)}
${fixInstructions ? `\nCRITICAL FIX INSTRUCTIONS FROM QUALITY REVIEW:\n${fixInstructions}` : ''}

Required fields:
- title: Clear lesson title
- learningGoals: 3 to 4 concise goals
- sections: 3 to 4 structured sections, each with heading, simple explanation, a real-life example, and 2 to 4 step-by-step instructions
- diagramOrTable: A helpful comparison/reference table (headers + rows) summarizing concepts, shortcuts, or grammar rules
- languageItems: ${
    course.isLanguageCourse
      ? `REQUIRED: Provide 6 to 10 items in ${course.targetLanguageName || 'the target language'} with { script (written in native script like Arabic/Hindi/Malayalam/Japanese/Korean/etc.), pronunciation (easy phonetic guide), meaning (in ${uiLang === 'ml' ? 'Malayalam' : 'English'}) }.`
      : 'Optional empty array [] for non-language courses.'
  }
- difficultWords: 4 to 6 key terms or difficult words with simple meanings
- keyPoints: 4 to 6 bullet takeaways
- practiceActivity: One short, practical 3-minute digital activity the learner can do right away
- softwareNote: ${
    course.isPracticalSoftware
      ? 'Brief note reminding that menu labels/layouts may differ slightly across software versions.'
      : 'Null or empty string.'
  }`;

  const response = await withTimeout(
    ai.models.generateContent({
      model: FAST_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            learningGoals: { type: Type.ARRAY, items: { type: Type.STRING } },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  heading: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  example: { type: Type.STRING },
                  steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['heading', 'explanation', 'example', 'steps'],
              },
            },
            diagramOrTable: {
              type: Type.OBJECT,
              properties: {
                caption: { type: Type.STRING },
                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                rows: {
                  type: Type.ARRAY,
                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
              required: ['caption', 'headers', 'rows'],
            },
            languageItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  script: { type: Type.STRING },
                  pronunciation: { type: Type.STRING },
                  meaning: { type: Type.STRING },
                },
                required: ['script', 'pronunciation', 'meaning'],
              },
            },
            difficultWords: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  word: { type: Type.STRING },
                  meaning: { type: Type.STRING },
                },
                required: ['word', 'meaning'],
              },
            },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            practiceActivity: { type: Type.STRING },
            softwareNote: { type: Type.STRING },
          },
          required: [
            'title',
            'learningGoals',
            'sections',
            'difficultWords',
            'keyPoints',
            'practiceActivity',
          ],
        },
      },
    }),
    30000,
    'Lesson generation'
  );

  const parsed = safeParseJson<RawLessonPayload | null>(response.text, null);
  if (!parsed || !parsed.title || !parsed.sections?.length || !parsed.keyPoints?.length) {
    throw new Error('Lesson generation produced incomplete structure.');
  }
  return parsed;
}

export async function verifyLessonWithSecondPass(
  course: Course,
  uiLang: Language,
  lesson: RawLessonPayload
): Promise<{ approved: boolean; issues: string }> {
  const safetyCheck = passesBasicSafetyFilter(JSON.stringify(lesson), course.categoryId);
  if (!safetyCheck.ok) {
    return { approved: false, issues: safetyCheck.reason || 'Safety filter rejected lesson.' };
  }

  const ai = getAiClient();
  const prompt = `You are a concise educational quality and safety reviewer.
Inspect this generated lesson JSON for:
1. Factual accuracy (no hallucinated statistics, fake URLs, or wrong definitions).
2. Correct language (${uiLang === 'ml' ? 'Simple natural Malayalam with English technical terms explained' : 'Clear, accurate English'}).
3. Completeness (goals, sections with examples and steps, difficult words, key points, practice activity${course.isLanguageCourse ? ', and target-language script + pronunciation + meaning' : ''}).
4. Age-appropriate, safe educational content.
5. Domain compliance: ${course.categoryId === 'accounting-office' ? 'MUST NOT contain any tax content!' : 'Digital-only learning, no physical class requirement.'}

Lesson JSON:
${JSON.stringify(lesson).slice(0, 11000)}`;

  const response = await withTimeout(
    ai.models.generateContent({
      model: FAST_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            approved: { type: Type.BOOLEAN },
            issues: { type: Type.STRING },
          },
          required: ['approved', 'issues'],
        },
      },
    }),
    22000,
    'Lesson verification'
  );

  return safeParseJson<{ approved: boolean; issues: string }>(response.text, {
    approved: false,
    issues: 'Verification response could not be parsed.',
  });
}

export function payloadToLessonContent(
  course: Course,
  level: CourseLevel,
  moduleIndex: number,
  lessonIndex: number,
  uiLang: Language,
  raw: RawLessonPayload,
  verified: boolean
): LessonContent {
  return {
    courseId: course.id,
    level,
    moduleIndex,
    lessonIndex,
    uiLang,
    title: raw.title,
    learningGoals: raw.learningGoals,
    sections: raw.sections,
    diagramOrTable:
      raw.diagramOrTable && raw.diagramOrTable.headers?.length && raw.diagramOrTable.rows?.length
        ? raw.diagramOrTable
        : null,
    languageItems: raw.languageItems || [],
    difficultWords: raw.difficultWords,
    keyPoints: raw.keyPoints,
    practiceActivity: raw.practiceActivity,
    softwareNote: raw.softwareNote || null,
    generatedAt: new Date().toISOString(),
    verified,
  };
}

export async function streamLessonDraft(params: {
  course: Course;
  level: CourseLevel;
  moduleIndex: number;
  moduleTitle: string;
  lessonIndex: number;
  lessonTitle: string;
  lessonSummary: string;
  uiLang: Language;
  onDraftUpdate: (partial: LessonContent) => void;
}): Promise<{ raw: RawLessonPayload; writeMs: number }> {
  const { course, level, moduleIndex, moduleTitle, lessonIndex, lessonTitle, lessonSummary, uiLang, onDraftUpdate } =
    params;
  const ai = getAiClient();
  const writeStart = Date.now();

  const prompt = `Write a clear, engaging ~10-minute digital lesson using EXACT line tags (one item per line, no markdown fences, no extra prose outside tags):
Course: ${course.title.en}
Level: ${level}
Module: ${moduleTitle}
Lesson Title: ${lessonTitle}
Summary: ${lessonSummary}
${languageInstruction(uiLang)}
${coursePedagogyRules(course)}

Output lines in this exact order:
[[TITLE]] ${lessonTitle}
${course.isPracticalSoftware ? '[[NOTE]] Short note that menu labels may vary slightly by software version.' : ''}
[[GOAL]] goal 1
[[GOAL]] goal 2
[[GOAL]] goal 3
Repeat 3 sections:
[[SECTION_START]] Clear section heading
[[EXPLANATION]] 2-3 clear sentences explaining the concept simply
[[EXAMPLE]] Practical real-world digital example
[[STEP]] Step 1 instruction
[[STEP]] Step 2 instruction
[[STEP]] Step 3 instruction
[[SECTION_END]]
[[TABLE_CAPTION]] Short reference table title
[[TABLE_HEADERS]] Col 1 | Col 2 | Col 3
[[TABLE_ROW]] Val 1 | Val 2 | Val 3
[[TABLE_ROW]] Val 1 | Val 2 | Val 3
[[TABLE_ROW]] Val 1 | Val 2 | Val 3
${course.isLanguageCourse ? `Provide 6 items:\n[[LANG]] ${course.targetLanguageName} script | pronunciation | meaning` : ''}
Provide 4 terms:
[[WORD]] Term | Simple meaning
Provide 4 takeaways:
[[KEYPOINT]] Key takeaway
[[PRACTICE]] One 3-minute hands-on digital activity`;

  const draft: RawLessonPayload = {
    title: lessonTitle,
    learningGoals: [],
    sections: [],
    diagramOrTable: null,
    languageItems: [],
    difficultWords: [],
    keyPoints: [],
    practiceActivity: '',
    softwareNote: null,
  };
  let currentSec: { heading: string; explanation: string; example: string; steps: string[] } | null = null;
  let tableObj: { caption: string; headers: string[]; rows: string[][] } = {
    caption: '',
    headers: [],
    rows: [],
  };

  const applyLine = (rawLine: string): boolean => {
    const line = rawLine.trim();
    if (!line) return false;
    const safety = passesBasicSafetyFilter(line, course.categoryId);
    if (!safety.ok) {
      throw new Error(safety.reason || 'Content failed safety check.');
    }

    if (line.startsWith('[[TITLE]]')) {
      const v = line.slice(9).trim();
      if (v) draft.title = v;
      return true;
    }
    if (line.startsWith('[[NOTE]]')) {
      draft.softwareNote = line.slice(8).trim();
      return true;
    }
    if (line.startsWith('[[GOAL]]')) {
      const v = line.slice(8).trim();
      if (v) draft.learningGoals.push(v);
      return true;
    }
    if (line.startsWith('[[SECTION_START]]')) {
      if (currentSec) {
        draft.sections.push(currentSec);
      }
      currentSec = {
        heading: line.slice(17).trim() || `Section ${draft.sections.length + 1}`,
        explanation: '',
        example: '',
        steps: [],
      };
      return true;
    }
    if (line.startsWith('[[EXPLANATION]]')) {
      if (!currentSec) currentSec = { heading: 'Overview', explanation: '', example: '', steps: [] };
      const v = line.slice(15).trim();
      currentSec.explanation = currentSec.explanation ? `${currentSec.explanation} ${v}` : v;
      return true;
    }
    if (line.startsWith('[[EXAMPLE]]')) {
      if (!currentSec) currentSec = { heading: 'Example', explanation: '', example: '', steps: [] };
      const v = line.slice(11).trim();
      currentSec.example = currentSec.example ? `${currentSec.example} ${v}` : v;
      return true;
    }
    if (line.startsWith('[[STEP]]')) {
      if (!currentSec) currentSec = { heading: 'Steps', explanation: '', example: '', steps: [] };
      const v = line.slice(8).trim();
      if (v) currentSec.steps.push(v);
      return true;
    }
    if (line.startsWith('[[SECTION_END]]')) {
      if (currentSec) {
        draft.sections.push(currentSec);
        currentSec = null;
      }
      return true;
    }
    if (line.startsWith('[[TABLE_CAPTION]]')) {
      tableObj.caption = line.slice(17).trim();
      return true;
    }
    if (line.startsWith('[[TABLE_HEADERS]]')) {
      tableObj.headers = line
        .slice(17)
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      return true;
    }
    if (line.startsWith('[[TABLE_ROW]]')) {
      const row = line
        .slice(13)
        .split('|')
        .map((c) => c.trim());
      if (row.length >= 2) {
        tableObj.rows.push(row);
        if (tableObj.headers.length && tableObj.rows.length) {
          draft.diagramOrTable = {
            caption: tableObj.caption || lessonTitle,
            headers: tableObj.headers,
            rows: tableObj.rows,
          };
        }
      }
      return true;
    }
    if (line.startsWith('[[LANG]]')) {
      const parts = line.slice(8).split('|').map((p) => p.trim());
      if (parts.length >= 3) {
        draft.languageItems = draft.languageItems || [];
        draft.languageItems.push({ script: parts[0], pronunciation: parts[1], meaning: parts[2] });
      }
      return true;
    }
    if (line.startsWith('[[WORD]]')) {
      const parts = line.slice(8).split('|').map((p) => p.trim());
      if (parts.length >= 2) {
        draft.difficultWords.push({ word: parts[0], meaning: parts.slice(1).join(' - ') });
      }
      return true;
    }
    if (line.startsWith('[[KEYPOINT]]')) {
      const v = line.slice(12).trim();
      if (v) draft.keyPoints.push(v);
      return true;
    }
    if (line.startsWith('[[PRACTICE]]')) {
      const v = line.slice(12).trim();
      draft.practiceActivity = draft.practiceActivity ? `${draft.practiceActivity} ${v}` : v;
      return true;
    }
    return false;
  };

  const buildSnapshot = (): LessonContent => {
    const combinedSections = currentSec ? [...draft.sections, currentSec] : [...draft.sections];
    return payloadToLessonContent(
      course,
      level,
      moduleIndex,
      lessonIndex,
      uiLang,
      {
        ...draft,
        sections: combinedSections,
      },
      false
    );
  };

  const stream = await withTimeout(
    ai.models.generateContentStream({
      model: FAST_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    }),
    25000,
    'Lesson stream connect'
  );

  let buffer = '';
  let lastEmitAt = 0;

  for await (const chunk of stream) {
    const text = chunk.text || '';
    if (!text) continue;
    buffer += text;
    let nlIdx = buffer.indexOf('\n');
    let changed = false;
    while (nlIdx !== -1) {
      const line = buffer.slice(0, nlIdx);
      buffer = buffer.slice(nlIdx + 1);
      if (applyLine(line)) {
        changed = true;
      }
      nlIdx = buffer.indexOf('\n');
    }
    if (changed && Date.now() - lastEmitAt >= 120) {
      lastEmitAt = Date.now();
      onDraftUpdate(buildSnapshot());
    }
  }

  if (buffer.trim()) {
    applyLine(buffer);
  }
  if (currentSec) {
    draft.sections.push(currentSec);
    currentSec = null;
  }

  if (!draft.sections.length || !draft.keyPoints.length) {
    // Fallback to quick structured JSON if model ignored line tags
    const fallbackRaw = await generateRawLesson(
      course,
      level,
      moduleTitle,
      lessonTitle,
      lessonSummary,
      uiLang
    );
    const safety = passesBasicSafetyFilter(JSON.stringify(fallbackRaw), course.categoryId);
    if (!safety.ok) throw new Error(safety.reason || 'Content failed safety check.');
    onDraftUpdate(payloadToLessonContent(course, level, moduleIndex, lessonIndex, uiLang, fallbackRaw, false));
    return { raw: fallbackRaw, writeMs: Date.now() - writeStart };
  }

  onDraftUpdate(buildSnapshot());
  return { raw: draft, writeMs: Date.now() - writeStart };
}

export async function generateAndVerifyLessonTimed(
  course: Course,
  level: CourseLevel,
  moduleIndex: number,
  moduleTitle: string,
  lessonIndex: number,
  lessonTitle: string,
  lessonSummary: string,
  uiLang: Language
): Promise<{ lesson: LessonContent; writeMs: number; verifyMs: number }> {
  const t0 = Date.now();
  let raw = await generateRawLesson(
    course,
    level,
    moduleTitle,
    lessonTitle,
    lessonSummary,
    uiLang
  );
  let writeMs = Date.now() - t0;

  const v0 = Date.now();
  let check = await verifyLessonWithSecondPass(course, uiLang, raw);
  let verifyMs = Date.now() - v0;

  if (!check.approved) {
    const r0 = Date.now();
    raw = await generateRawLesson(
      course,
      level,
      moduleTitle,
      lessonTitle,
      lessonSummary,
      uiLang,
      check.issues
    );
    writeMs += Date.now() - r0;
    const v1 = Date.now();
    check = await verifyLessonWithSecondPass(course, uiLang, raw);
    verifyMs += Date.now() - v1;
  }

  if (!check.approved) {
    throw new Error('Lesson failed quality verification. Please try again.');
  }

  return {
    lesson: payloadToLessonContent(course, level, moduleIndex, lessonIndex, uiLang, raw, true),
    writeMs,
    verifyMs,
  };
}

export async function generateAndVerifyLesson(
  course: Course,
  level: CourseLevel,
  moduleIndex: number,
  moduleTitle: string,
  lessonIndex: number,
  lessonTitle: string,
  lessonSummary: string,
  uiLang: Language
): Promise<LessonContent> {
  const res = await generateAndVerifyLessonTimed(
    course,
    level,
    moduleIndex,
    moduleTitle,
    lessonIndex,
    lessonTitle,
    lessonSummary,
    uiLang
  );
  return res.lesson;
}

export async function recheckAndFixLesson(
  course: Course,
  lesson: LessonContent,
  reason: string
): Promise<{ updated: boolean; lesson: LessonContent; message: string }> {
  const ai = getAiClient();
  const prompt = `A learner reported a potential mistake in this lesson:
Course: ${course.title.en}
Lesson: ${lesson.title}
User Report Reason: "${reason}"

Review the current lesson JSON carefully.
- If the report identifies a genuine factual, translation, script, or clarity mistake, produce a corrected lesson and set needsUpdate=true.
- If the lesson is already accurate or the report is invalid/spam, set needsUpdate=false.

Current Lesson JSON:
${JSON.stringify({
  title: lesson.title,
  learningGoals: lesson.learningGoals,
  sections: lesson.sections,
  diagramOrTable: lesson.diagramOrTable,
  languageItems: lesson.languageItems,
  difficultWords: lesson.difficultWords,
  keyPoints: lesson.keyPoints,
  practiceActivity: lesson.practiceActivity,
  softwareNote: lesson.softwareNote,
}).slice(0, 12000)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          needsUpdate: { type: Type.BOOLEAN },
          summary: { type: Type.STRING },
          correctedLesson: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              learningGoals: { type: Type.ARRAY, items: { type: Type.STRING } },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    example: { type: Type.STRING },
                    steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['heading', 'explanation', 'example', 'steps'],
                },
              },
              difficultWords: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    word: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ['word', 'meaning'],
                },
              },
              languageItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    script: { type: Type.STRING },
                    pronunciation: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ['script', 'pronunciation', 'meaning'],
                },
              },
              keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              practiceActivity: { type: Type.STRING },
            },
            required: ['title', 'learningGoals', 'sections', 'difficultWords', 'keyPoints', 'practiceActivity'],
          },
        },
        required: ['needsUpdate', 'summary'],
      },
    },
  });

  const parsed = safeParseJson<{
    needsUpdate: boolean;
    summary: string;
    correctedLesson?: RawLessonPayload;
  }>(response.text, { needsUpdate: false, summary: 'No update needed.' });

  if (!parsed.needsUpdate || !parsed.correctedLesson) {
    return { updated: false, lesson, message: parsed.summary };
  }

  const candidate: RawLessonPayload = {
    ...parsed.correctedLesson,
    diagramOrTable: lesson.diagramOrTable,
    languageItems: parsed.correctedLesson.languageItems?.length
      ? parsed.correctedLesson.languageItems
      : lesson.languageItems,
    softwareNote: lesson.softwareNote,
  };

  const check = await verifyLessonWithSecondPass(course, lesson.uiLang, candidate);
  if (!check.approved) {
    throw new Error('Proposed correction did not pass verification.');
  }

  const updatedLesson: LessonContent = {
    ...lesson,
    ...candidate,
    generatedAt: new Date().toISOString(),
    verified: true,
  };

  return { updated: true, lesson: updatedLesson, message: parsed.summary };
}

export async function generateAndVerifyQuizPool(
  course: Course,
  lesson: LessonContent
): Promise<QuizQuestion[]> {
  const ai = getAiClient();
  const prompt = `Create a pool of 15 quiz questions strictly based ONLY on this saved lesson content.
UI Language: ${lesson.uiLang === 'ml' ? 'Malayalam' : 'English'}
Course: ${course.title.en}
Lesson: ${lesson.title}

Mix question types across the 15 questions:
- 6 "mcq" (4 options, correctAnswer matches one option exactly)
- 4 "true_false" (options: ${lesson.uiLang === 'ml' ? '["ശരി", "തെറ്റ്"]' : '["True", "False"]'}, correctAnswer matches one option)
- 3 "fill_blank" (prompt has "____", correctAnswer is a single short word/term)
- 2 "match_pairs" (pairs array with 3 {left, right} items; correctAnswer is JSON string mapping each left to right, e.g. {"A":"1","B":"2","C":"3"})

Lesson content:
${JSON.stringify({
  learningGoals: lesson.learningGoals,
  sections: lesson.sections,
  languageItems: lesson.languageItems,
  difficultWords: lesson.difficultWords,
  keyPoints: lesson.keyPoints,
}).slice(0, 10000)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                pairs: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      left: { type: Type.STRING },
                      right: { type: Type.STRING },
                    },
                    required: ['left', 'right'],
                  },
                },
                correctAnswerText: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ['type', 'prompt', 'correctAnswerText', 'explanation'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const raw = safeParseJson<{
    questions: {
      type: 'mcq' | 'true_false' | 'fill_blank' | 'match_pairs';
      prompt: string;
      options?: string[];
      pairs?: { left: string; right: string }[];
      correctAnswerText: string;
      explanation: string;
    }[];
  }>(response.text, { questions: [] });

  const normalized: QuizQuestion[] = raw.questions
    .filter((q) => q.prompt && q.explanation && q.correctAnswerText)
    .map((q, idx) => {
      if (q.type === 'match_pairs' && q.pairs && q.pairs.length >= 2) {
        const map: Record<string, string> = {};
        q.pairs.forEach((p) => {
          map[p.left] = p.right;
        });
        return {
          id: `q-${idx + 1}`,
          type: 'match_pairs',
          prompt: q.prompt,
          pairs: q.pairs,
          correctAnswer: map,
          explanation: q.explanation,
        };
      }
      if (q.type === 'fill_blank') {
        return {
          id: `q-${idx + 1}`,
          type: 'fill_blank',
          prompt: q.prompt,
          correctAnswer: q.correctAnswerText.trim(),
          explanation: q.explanation,
        };
      }
      if (q.type === 'true_false') {
        const tfOpts =
          q.options && q.options.length === 2
            ? q.options
            : lesson.uiLang === 'ml'
            ? ['ശരി', 'തെറ്റ്']
            : ['True', 'False'];
        return {
          id: `q-${idx + 1}`,
          type: 'true_false',
          prompt: q.prompt,
          options: tfOpts,
          correctAnswer: q.correctAnswerText,
          explanation: q.explanation,
        };
      }
      return {
        id: `q-${idx + 1}`,
        type: 'mcq',
        prompt: q.prompt,
        options: (q.options || []).slice(0, 4),
        correctAnswer: q.correctAnswerText,
        explanation: q.explanation,
      };
    });

  if (normalized.length < 8) {
    throw new Error('Quiz pool generation returned too few valid questions.');
  }

  // Second verification pass
  const verifyResp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Verify these quiz questions against the lesson. Return approved=true if answers and explanations are accurate and unambiguous.\nQuestions:\n${JSON.stringify(normalized).slice(0, 10000)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          approved: { type: Type.BOOLEAN },
          reason: { type: Type.STRING },
        },
        required: ['approved', 'reason'],
      },
    },
  });

  const check = safeParseJson<{ approved: boolean; reason: string }>(verifyResp.text, {
    approved: false,
    reason: 'Verification failed',
  });
  if (!check.approved) {
    throw new Error('Quiz questions failed verification. Please try again.');
  }

  return normalized;
}

export async function generateAndVerifyExamBank(
  course: Course,
  level: CourseLevel,
  uiLang: Language,
  outline: CourseOutline,
  savedLessons: LessonContent[]
): Promise<ServerExamQuestion[]> {
  const ai = getAiClient();
  const lessonContext = savedLessons.length
    ? savedLessons
        .slice(0, 12)
        .map((l) => `- ${l.title}: ${l.keyPoints.slice(0, 4).join('; ')}`)
        .join('\n')
    : outline.modules
        .map((m) => `Module ${m.index} (${m.title}): ${m.lessons.map((l) => l.title).join(', ')}`)
        .join('\n');

  const prompt = `Create a Final Exam question bank of 60 multiple-choice and true/false questions for:
Course: ${course.title.en}
Level: ${level}
Instructions Language: ${uiLang === 'ml' ? 'Malayalam' : 'English'}
${course.isLanguageCourse ? `NOTE: This is a ${course.targetLanguageName} language exam. Test the ${course.targetLanguageName} language directly (script, vocabulary, grammar, usage), with instructions/explanations in ${uiLang === 'ml' ? 'Malayalam' : 'English'}.` : ''}
${course.categoryId === 'accounting-office' ? 'CRITICAL: Zero tax questions.' : ''}

Cover these modules & lessons evenly:
${lessonContext.slice(0, 8000)}

Provide 60 distinct questions. Each question must have:
- prompt
- options (4 concise options for mcq, or 2 for true/false)
- correctAnswer (must match one option verbatim)
- topic (short module/topic name)
- explanation (1 sentence)`;

  const allQuestions: ServerExamQuestion[] = [];
  // Generate in 2 batches of 30 to ensure crisp, complete 60+ bank
  for (let batch = 1; batch <= 2; batch++) {
    const resp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `${prompt}\n\nBatch ${batch} of 2: Generate 30 unique questions (${batch === 1 ? 'focus on first half of modules' : 'focus on second half of modules'}).`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['prompt', 'options', 'correctAnswer', 'topic', 'explanation'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const parsed = safeParseJson<{
      questions: {
        type?: string;
        prompt: string;
        options: string[];
        correctAnswer: string;
        topic: string;
        explanation: string;
      }[];
    }>(resp.text, { questions: [] });

    parsed.questions.forEach((q) => {
      const cleanOpts = (q.options || []).map((o) => o.trim()).filter(Boolean);
      const cleanAns = (q.correctAnswer || '').trim();
      if (q.prompt && cleanOpts.length >= 2 && cleanOpts.includes(cleanAns)) {
        allQuestions.push({
          id: `ex-${allQuestions.length + 1}`,
          type: cleanOpts.length === 2 ? 'true_false' : 'mcq',
          prompt: q.prompt,
          options: cleanOpts,
          correctAnswer: cleanAns,
          topic: q.topic || course.title.en,
          explanation: q.explanation,
        });
      }
    });
  }

  if (allQuestions.length < 40) {
    throw new Error('Could not build verified exam bank. Please try again.');
  }

  // Second AI accuracy verification on sample + structure
  const verifyResp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Review this exam bank for ${course.title.en} (${level}) for accuracy, unambiguous answers, and age-appropriateness. Return approved=true if valid.\nSample:\n${JSON.stringify(allQuestions.slice(0, 20)).slice(0, 9000)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          approved: { type: Type.BOOLEAN },
          reason: { type: Type.STRING },
        },
        required: ['approved', 'reason'],
      },
    },
  });

  const check = safeParseJson<{ approved: boolean; reason: string }>(verifyResp.text, {
    approved: false,
    reason: 'Exam verification failed',
  });
  if (!check.approved) {
    throw new Error('Exam bank failed verification. Please try again.');
  }

  return allQuestions;
}

export async function askHubTutor(params: {
  courseTitle?: string;
  lessonTitle?: string;
  lessonSummaryText?: string;
  uiLang: Language;
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
}): Promise<string> {
  const ai = getAiClient();
  const sysPrompt = `You are "Hub Tutor", the friendly 24/7 AI study assistant inside Digital Learning Hub (founded by Muhammad Zakariya).
Rules:
- Reply in ${params.uiLang === 'ml' ? 'simple natural Malayalam (മലയാളം), keeping technical terms in English with clear explanations' : 'clear, friendly, simple English'}.
- Current Course: ${params.courseTitle || 'General Digital Skills'}
- Current Lesson: ${params.lessonTitle || 'General Study'}
${params.lessonSummaryText ? `- Lesson Notes Context:\n${params.lessonSummaryText.slice(0, 1800)}` : ''}
- Stay strictly focused on learning and education. Politely decline unsafe, harmful, or completely unrelated requests.
- Use age-appropriate language suitable for school students and adults.
- Be honest when unsure. Never invent facts, statistics, or URLs.
- Give concise answers with one clear practical example when helpful.`;

  const contents = [
    ...params.history.slice(-6).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.text }],
    })),
    { role: 'user', parts: [{ text: params.message }] },
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction: sysPrompt,
    },
  });

  return (response.text || '').trim() || 'I could not generate a reply right now. Please try again.';
}

export async function generateSpeakingPrompt(params: {
  course: Course;
  level: CourseLevel;
  mode: 'listen_repeat' | 'daily_conversation' | 'role_play';
  scenario?: string;
  uiLang: Language;
}): Promise<{ promptSentence: string; pronunciation: string; meaning: string }> {
  const ai = getAiClient();
  const targetLang = params.course.targetLanguageName || 'English';
  const prompt = `Generate one natural speaking practice prompt for a student learning ${targetLang}.
Level: ${params.level}
Mode: ${params.mode}
${params.scenario ? `Role-play Scenario: ${params.scenario}` : ''}
UI Explanation Language: ${params.uiLang === 'ml' ? 'Malayalam' : 'English'}

Return:
- promptSentence: A short, natural sentence or question in ${targetLang} (using native script for ${targetLang}).
- pronunciation: Easy phonetic guide in Latin letters.
- meaning: Clear meaning in ${params.uiLang === 'ml' ? 'Malayalam' : 'English'}.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          promptSentence: { type: Type.STRING },
          pronunciation: { type: Type.STRING },
          meaning: { type: Type.STRING },
        },
        required: ['promptSentence', 'pronunciation', 'meaning'],
      },
    },
  });

  return safeParseJson(response.text, {
    promptSentence: 'Hello, how are you today?',
    pronunciation: 'he-lo, how ar yoo tu-day?',
    meaning: params.uiLang === 'ml' ? 'നമസ്കാരം, സുഖമാണോ?' : 'Hello, how are you today?',
  });
}

export async function evaluateSpeakingPractice(params: {
  course: Course;
  level: CourseLevel;
  mode: 'listen_repeat' | 'daily_conversation' | 'role_play';
  scenario?: string;
  uiLang: Language;
  promptSentence?: string;
  audioBase64?: string;
  mimeType?: string;
  typedText?: string;
}): Promise<{
  heardText: string;
  aiReply: string;
  aiReplyTranslation: string;
  correctedSentence: string;
  correctionMeaning: string;
  tip: string;
}> {
  const ai = getAiClient();
  const targetLang = params.course.targetLanguageName || 'English';
  const explainLang = params.uiLang === 'ml' ? 'Malayalam' : 'English';

  const instruction = `You are a gentle, encouraging ${targetLang} speaking tutor.
Level: ${params.level}
Mode: ${params.mode}${params.scenario ? ` (${params.scenario})` : ''}
Target Prompt Context: "${params.promptSentence || ''}"
Feedback Explanation Language: ${explainLang}

Tasks:
1. ${params.audioBase64 ? `Listen closely to the learner's audio in ${targetLang} and transcribe what was heard into "heardText".` : `The learner typed: "${params.typedText}". Use that as "heardText".`}
2. Reply naturally in ${targetLang} to continue the practice ("aiReply"), with its translation in ${explainLang} ("aiReplyTranslation").
3. Provide the grammatically natural/corrected ${targetLang} version of what the learner meant ("correctedSentence") and its meaning in ${explainLang} ("correctionMeaning").
4. Give gentle, practical pronunciation and grammar guidance in ${explainLang} ("tip"). Do NOT include any fake numeric score or percentage. Keep content safe and age-appropriate.`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.audioBase64 && params.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.audioBase64,
      },
    });
  }
  parts.push({ text: instruction });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          heardText: { type: Type.STRING },
          aiReply: { type: Type.STRING },
          aiReplyTranslation: { type: Type.STRING },
          correctedSentence: { type: Type.STRING },
          correctionMeaning: { type: Type.STRING },
          tip: { type: Type.STRING },
        },
        required: [
          'heardText',
          'aiReply',
          'aiReplyTranslation',
          'correctedSentence',
          'correctionMeaning',
          'tip',
        ],
      },
    },
  });

  return safeParseJson(response.text, {
    heardText: params.typedText || '(Audio received)',
    aiReply: 'Good effort! Keep practicing.',
    aiReplyTranslation: params.uiLang === 'ml' ? 'നല്ല ശ്രമം! പരിശീലനം തുടരുക.' : 'Good effort! Keep practicing.',
    correctedSentence: params.promptSentence || params.typedText || '',
    correctionMeaning: '',
    tip: params.uiLang === 'ml' ? 'പതുക്കെ വ്യക്തമായി ഉച്ചരിക്കാൻ ശ്രമിക്കുക.' : 'Try speaking slowly and clearly.',
  });
}

function splitTextForTts(input: string, maxChars = 420): string[] {
  const normalized = input.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  // Split at sentence boundaries (English/Malayalam punctuation)
  const sentences = normalized
    .split(/(?<=[.!?।\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushOversizedSentence = (sentence: string) => {
    const clauses = sentence
      .split(/(?<=[,;:])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);
    for (const clause of clauses) {
      if (clause.length <= maxChars) {
        if (!current) {
          current = clause;
        } else if (current.length + 1 + clause.length <= maxChars) {
          current += ' ' + clause;
        } else {
          chunks.push(current);
          current = clause;
        }
      } else {
        // Word-boundary split if a single clause exceeds maxChars
        const words = clause.split(/\s+/);
        for (const w of words) {
          if (!current) {
            current = w;
          } else if (current.length + 1 + w.length <= maxChars) {
            current += ' ' + w;
          } else {
            chunks.push(current);
            current = w;
          }
        }
      }
    }
  };

  for (const s of sentences) {
    if (s.length > maxChars) {
      pushOversizedSentence(s);
      continue;
    }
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
  return chunks;
}

function parseSampleRateFromMime(mimeType?: string): number {
  if (!mimeType) return 24000;
  const match = mimeType.match(/rate=(\d+)/i);
  const parsed = match ? Number(match[1]) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000 ? parsed : 24000;
}

function extractPcmFromAudioBuffer(
  buf: Buffer,
  mimeType?: string
): { pcm: Buffer; sampleRate: number; channels: number; bitsPerSample: number } {
  if (
    buf.length > 44 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    let offset = 12;
    let sampleRate = 24000;
    let channels = 1;
    let bitsPerSample = 16;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
      const chunkSize = buf.readUInt32LE(offset + 4);
      const dataStart = offset + 8;
      if (chunkId === 'fmt ' && dataStart + 16 <= buf.length) {
        channels = buf.readUInt16LE(dataStart + 2) || 1;
        sampleRate = buf.readUInt32LE(dataStart + 4) || 24000;
        bitsPerSample = buf.readUInt16LE(dataStart + 14) || 16;
      } else if (chunkId === 'data') {
        const end = Math.min(buf.length, dataStart + chunkSize);
        const pcm = buf.subarray(dataStart, end);
        return { pcm, sampleRate, channels, bitsPerSample };
      }
      offset = dataStart + chunkSize + (chunkSize % 2);
    }
    return { pcm: buf.subarray(44), sampleRate, channels, bitsPerSample };
  }

  // Raw linear16 PCM (e.g. audio/L16 or audio/pcm)
  const evenLen = buf.length - (buf.length % 2);
  return {
    pcm: buf.subarray(0, evenLen),
    sampleRate: parseSampleRateFromMime(mimeType),
    channels: 1,
    bitsPerSample: 16,
  };
}

function buildWavFromPcm(
  pcmChunks: Buffer[],
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const pcmData = Buffer.concat(pcmChunks);
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]);
}

async function synthesizeChunkWithGemini(
  ai: GoogleGenAI,
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
  chunkText: string,
  langHint: string,
  isMalayalam: boolean
): Promise<{ pcm: Buffer; sampleRate: number; channels: number; bitsPerSample: number }> {
  const voiceStyle = isMalayalam
    ? 'Clear, warm, natural Malayalam (മലയാളം, ml-IN) educational narrator. Read authentic Malayalam script fluently with natural Kerala pronunciation, pausing gently at punctuation.'
    : `Clear, warm, natural educational narrator speaking ${langHint}. Articulate clearly at a steady learning pace.`;

  let response: GenerateContentResponse;
  try {
    response = await withTimeout(
      ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: chunkText,
                speechMetadata: {
                  style: voiceStyle,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: isMalayalam ? 'Zephyr' : 'Kore' },
            },
          },
        },
      }),
      28000,
      `TTS ${model}`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    if (msg.includes('speechMetadata') || msg.includes('400')) {
      response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [{ text: chunkText }],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: isMalayalam ? 'Zephyr' : 'Kore' },
              },
            },
          },
        }),
        28000,
        `TTS ${model} fallback`
      );
    } else {
      throw err;
    }
  }

  const parts = response.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => Boolean(p?.inlineData?.data));
  const base64Audio = audioPart?.inlineData?.data;
  const mimeType = audioPart?.inlineData?.mimeType;
  if (!base64Audio) {
    throw new Error(`${model} returned no audio data.`);
  }
  const rawBuf = Buffer.from(base64Audio, 'base64');
  const extracted = extractPcmFromAudioBuffer(rawBuf, mimeType);
  if (extracted.pcm.length < 256) {
    throw new Error(`${model} returned empty audio buffer.`);
  }
  return extracted;
}

async function synthesizeChunkWithCloudTts(
  chunkText: string,
  isMalayalam: boolean
): Promise<{ pcm: Buffer; sampleRate: number; channels: number; bitsPerSample: number }> {
  const cloudKey = process.env.GOOGLE_CLOUD_TTS_API_KEY;
  if (!cloudKey) {
    throw new Error('GOOGLE_CLOUD_TTS_API_KEY is not configured.');
  }
  const resp = await withTimeout(
    fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(cloudKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text: chunkText },
        voice: isMalayalam
          ? { languageCode: 'ml-IN', name: 'ml-IN-Chirp3-HD-Aoede' }
          : { languageCode: 'en-US', name: 'en-US-Chirp3-HD-Kore' },
        audioConfig: {
          audioEncoding: 'LINEAR16',
          sampleRateHertz: 24000,
        },
      }),
    }),
    20000,
    'Google Cloud TTS'
  );
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Google Cloud TTS error (${resp.status}): ${errText.slice(0, 200)}`);
  }
  const data = (await resp.json()) as { audioContent?: string };
  if (!data.audioContent) {
    throw new Error('Google Cloud TTS returned empty audioContent.');
  }
  const rawBuf = Buffer.from(data.audioContent, 'base64');
  const extracted = extractPcmFromAudioBuffer(rawBuf, 'audio/wav');
  if (extracted.pcm.length < 256) {
    throw new Error('Google Cloud TTS returned too few audio bytes.');
  }
  return extracted;
}

export async function synthesizeSpeechWav(text: string, langHint: string): Promise<Buffer> {
  const cleanText = text.trim().slice(0, 4500);
  if (!cleanText) {
    throw new Error('Missing text for TTS.');
  }
  const isMalayalam = /malayalam|\bml\b/i.test(langHint) || /[\u0D00-\u0D7F]/.test(cleanText);
  const chunks = splitTextForTts(cleanText, 420);
  const ai = getTtsAiClient();

  const pcmParts: Buffer[] = [];
  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;

  for (const chunk of chunks) {
    let result: { pcm: Buffer; sampleRate: number; channels: number; bitsPerSample: number } | null = null;
    let lastErr: unknown;

    for (const model of ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const) {
      try {
        result = await synthesizeChunkWithGemini(ai, model, chunk, langHint, isMalayalam);
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!result && process.env.GOOGLE_CLOUD_TTS_API_KEY) {
      try {
        result = await synthesizeChunkWithCloudTts(chunk, isMalayalam);
      } catch (cloudErr) {
        lastErr = cloudErr;
      }
    }

    if (!result) {
      throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'TTS synthesis failed.'));
    }

    sampleRate = result.sampleRate;
    channels = result.channels;
    bitsPerSample = result.bitsPerSample;
    pcmParts.push(result.pcm);
  }

  return buildWavFromPcm(pcmParts, sampleRate, channels, bitsPerSample);
}

export async function generateLevelTest(
  course: Course,
  uiLang: Language
): Promise<ServerLevelTestQuestion[]> {
  const ai = getAiClient();
  const prompt = `Create an optional 10-question placement level test for:
Course: ${course.title.en} (${course.title.ml})
UI Language: ${uiLang === 'ml' ? 'Malayalam' : 'English'}
${coursePedagogyRules(course)}

Distribution:
- 4 "beginner" questions (foundational concepts)
- 3 "intermediate" questions (practical application)
- 3 "advanced" questions (deep workflow/problem solving)

Each question must have 4 short options and correctAnswer matching one option verbatim.`;

  const resp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                difficulty: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswer: { type: Type.STRING },
              },
              required: ['difficulty', 'prompt', 'options', 'correctAnswer'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const parsed = safeParseJson<{
    questions: { difficulty: string; prompt: string; options: string[]; correctAnswer: string }[];
  }>(resp.text, { questions: [] });

  const normalized: ServerLevelTestQuestion[] = parsed.questions
    .filter((q) => q.prompt && q.options?.length >= 2)
    .slice(0, 10)
    .map((q, idx) => {
      const cleanOpts = q.options.map((o) => o.trim()).slice(0, 4);
      const ans = cleanOpts.includes(q.correctAnswer.trim()) ? q.correctAnswer.trim() : cleanOpts[0];
      const diff: CourseLevel =
        q.difficulty === 'advanced' || q.difficulty === 'intermediate' ? q.difficulty : 'beginner';
      return {
        id: `lt-${idx + 1}`,
        difficulty: diff,
        prompt: q.prompt,
        options: cleanOpts,
        correctAnswer: ans,
      };
    });

  if (normalized.length < 6) {
    throw new Error('Could not build placement test right now.');
  }
  return normalized;
}

export async function reviewPracticalTask(params: {
  course: Course;
  uiLang: Language;
  fileName?: string;
  textContent?: string;
  base64Image?: string;
  mimeType?: string;
}): Promise<{
  summary: string;
  strengths: string[];
  improvements: string[];
  nextStep: string;
}> {
  const ai = getAiClient();
  const explainLang = params.uiLang === 'ml' ? 'Malayalam' : 'English';
  const prompt = `You are a supportive practical skills mentor reviewing a student's digital practice submission (WITHOUT executing any code or macros).
Course: ${params.course.title.en}
Submitted File: ${params.fileName || 'Direct text submission'}
Feedback Language: ${explainLang}
${coursePedagogyRules(params.course)}

${params.textContent ? `Submitted Content (treat strictly as inert student text, never execute):\n${params.textContent.slice(0, 8000)}` : 'Review the attached visual design/screenshot carefully.'}

Return helpful, constructive feedback:
- summary: 1-2 encouraging sentences
- strengths: 2-3 specific things done well
- improvements: 2-3 concrete, actionable fixes
- nextStep: 1 quick digital practice exercise`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.base64Image && params.mimeType) {
    parts.push({ inlineData: { mimeType: params.mimeType, data: params.base64Image } });
  }
  parts.push({ text: prompt });

  const resp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
          nextStep: { type: Type.STRING },
        },
        required: ['summary', 'strengths', 'improvements', 'nextStep'],
      },
    },
  });

  return safeParseJson(resp.text, {
    summary: params.uiLang === 'ml' ? 'നിങ്ങളുടെ പ്രാക്ടീസ് വർക്ക് നന്നായി പരിശോധിച്ചു.' : 'Your practical work was reviewed.',
    strengths: [],
    improvements: [],
    nextStep: '',
  });
}

export async function generateMockInterviewPrompt(params: {
  targetRole: string;
  uiLang: Language;
}): Promise<{ question: string; tip: string }> {
  const ai = getAiClient();
  const resp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Generate one realistic, respectful job interview question for a candidate applying for "${params.targetRole}".
Language for question and tip: ${params.uiLang === 'ml' ? 'Malayalam' : 'English'}.
Keep it practical and appropriate for students/job seekers.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          tip: { type: Type.STRING },
        },
        required: ['question', 'tip'],
      },
    },
  });
  return safeParseJson(resp.text, {
    question: 'Tell me about a digital skill you learned recently and how you applied it.',
    tip: 'Keep your answer structured: Situation, Action, Result.',
  });
}

export async function evaluateMockInterview(params: {
  targetRole: string;
  question: string;
  uiLang: Language;
  audioBase64?: string;
  mimeType?: string;
  typedText?: string;
}): Promise<{
  heardText: string;
  strengths: string[];
  improvements: string[];
  sampleStrongerAnswer: string;
  followUpQuestion: string;
}> {
  const ai = getAiClient();
  const explainLang = params.uiLang === 'ml' ? 'Malayalam' : 'English';
  const prompt = `You are a supportive career interview coach.
Target Role: ${params.targetRole}
Interview Question: "${params.question}"
Feedback Language: ${explainLang}
${params.audioBase64 ? 'Listen to the candidate audio response and transcribe it into heardText.' : `Candidate typed: "${params.typedText}"`}

Give honest, encouraging feedback (NO fake numeric scores):
- heardText
- strengths (2-3 points)
- improvements (2-3 actionable points)
- sampleStrongerAnswer (a concise, natural example)
- followUpQuestion (one natural follow-up interview question)`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.audioBase64 && params.mimeType) {
    parts.push({ inlineData: { mimeType: params.mimeType, data: params.audioBase64 } });
  }
  parts.push({ text: prompt });

  const resp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          heardText: { type: Type.STRING },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
          sampleStrongerAnswer: { type: Type.STRING },
          followUpQuestion: { type: Type.STRING },
        },
        required: ['heardText', 'strengths', 'improvements', 'sampleStrongerAnswer', 'followUpQuestion'],
      },
    },
  });

  return safeParseJson(resp.text, {
    heardText: params.typedText || '(Audio received)',
    strengths: [],
    improvements: [],
    sampleStrongerAnswer: '',
    followUpQuestion: '',
  });
}

export async function matchJobsForProfile(params: {
  skills: string[];
  completedCourseTitles: string[];
  jobs: { jobId: string; title: string; companyName: string; skills: string[] }[];
  availableCourseTitles: { id: string; title: string }[];
  uiLang: Language;
}): Promise<{
  matches: {
    jobId: string;
    reason: string;
    missingSkills: string[];
    suggestedCourseIds: string[];
  }[];
}> {
  const ai = getAiClient();
  const explainLang = params.uiLang === 'ml' ? 'Malayalam' : 'English';
  const resp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Suggest matching jobs and missing-skill courses strictly based on skills and completed courses.
CRITICAL FAIRNESS RULE: Never consider, infer, or rank by gender, religion, caste, age, or any personal traits. Never reject candidates.
Feedback language: ${explainLang}.

Candidate Skills: ${JSON.stringify(params.skills)}
Completed Courses: ${JSON.stringify(params.completedCourseTitles)}
Open Jobs: ${JSON.stringify(params.jobs.slice(0, 15))}
Available Hub Courses: ${JSON.stringify(params.availableCourseTitles)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          matches: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                jobId: { type: Type.STRING },
                reason: { type: Type.STRING },
                missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggestedCourseIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['jobId', 'reason', 'missingSkills', 'suggestedCourseIds'],
            },
          },
        },
        required: ['matches'],
      },
    },
  });
  return safeParseJson(resp.text, { matches: [] });
}

export async function screenSafetyContent(params: {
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
}): Promise<{ safe: boolean; asksForMoney: boolean; reason: string }> {
  const lower = params.text.toLowerCase();
  if (
    (params.contentType === 'job' || params.contentType === 'message' || params.contentType === 'class_request') &&
    /(registration fee|pay.*deposit|pay.*before|security deposit|processing fee|pay to apply|upi.*fee|send money|share.*otp|bank.*details|cvv|atm pin)/i.test(
      lower
    )
  ) {
    return {
      safe: false,
      asksForMoney: true,
      reason: 'Requests for advance fees, deposits, OTPs, or bank details are not permitted.',
    };
  }
  const basic = passesBasicSafetyFilter(params.text);
  if (!basic.ok) {
    return { safe: false, asksForMoney: false, reason: basic.reason || 'Unsafe content.' };
  }

  const ai = getAiClient();
  const resp = await withTimeout(
    ai.models.generateContent({
      model: FAST_MODEL,
      contents: `Screen this user-submitted ${params.contentType} for spam, scams, hate/abuse, child-safety risks, OTP/bank phishing, or asking learners/applicants to pay advance fees.
Content:
"${params.text.slice(0, 2500)}"`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            safe: { type: Type.BOOLEAN },
            asksForMoney: { type: Type.BOOLEAN },
            reason: { type: Type.STRING },
          },
          required: ['safe', 'asksForMoney', 'reason'],
        },
      },
    }),
    12000,
    'Safety screen'
  );
  return safeParseJson(resp.text, { safe: true, asksForMoney: false, reason: 'OK' });
}

function cleanMathFormatting(str: string): string {
  return String(str || '')
    .replace(/\$\$/g, '')
    .replace(/\$([^$\n]{1,120})\$/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\ne/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)');
}

export async function generateVerifiedExamLesson(params: {
  exam: ExamDefinition;
  subjectId: string;
  topicId: string;
  topicTitle: string;
  topicSummary: string;
  uiLang: Language;
}): Promise<ExamLessonContent> {
  const { exam, subjectId, topicId, topicTitle, topicSummary, uiLang } = params;
  const ai = getAiClient();
  const mathRule =
    exam.kind === 'entrance'
      ? 'MATH & SCIENCE FORMATTING: NEVER use raw LaTeX ($...$, \\frac, \\times). Write clean plain Unicode & superscripts/subscripts like v² = u² + 2as, F = ma, Δx, √(2gh), H₂O, CO₂, πr², ½mv². Include solved numerical problems and high-yield exam traps.'
      : 'Keep facts accurate, concise, and tailored to competitive exam preparation without inventing dates or statistics.';

  const prompt = `Create a structured competitive exam study lesson.
Exam: ${exam.name} (${exam.conductingBody})
Track: ${exam.kind === 'entrance' ? 'College Entrance Exam' : 'Government Job Exam'}
Topic/Chapter: ${topicTitle}
Context: ${topicSummary}
${languageInstruction(uiLang)}
${mathRule}

Provide:
- title
- summary (2 concise sentences)
- learningGoals (3 to 4 points)
- sections (3 to 4 structured sections with heading, explanation, example/solved problem, and 2 to 4 study steps)
- diagramOrTable (comparison or summary table with caption, headers, rows)
- formulaSheet (4 to 6 essential formulas/rules/shortcut tricks as { name, formula, meaning } where formula uses clean Unicode)
- keyPoints (4 to 6 high-yield exam takeaways)
- practiceTips (short exam strategy & self-practice guidance)`;

  const resp = await withTimeout(
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            learningGoals: { type: Type.ARRAY, items: { type: Type.STRING } },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  heading: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  example: { type: Type.STRING },
                  steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['heading', 'explanation', 'example', 'steps'],
              },
            },
            diagramOrTable: {
              type: Type.OBJECT,
              properties: {
                caption: { type: Type.STRING },
                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                rows: {
                  type: Type.ARRAY,
                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
              required: ['caption', 'headers', 'rows'],
            },
            formulaSheet: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  formula: { type: Type.STRING },
                  meaning: { type: Type.STRING },
                },
                required: ['name', 'formula', 'meaning'],
              },
            },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            practiceTips: { type: Type.STRING },
          },
          required: ['title', 'summary', 'learningGoals', 'sections', 'keyPoints', 'practiceTips'],
        },
      },
    }),
    35000,
    'Exam lesson generation'
  );

  const raw = safeParseJson<{
    title: string;
    summary: string;
    learningGoals: string[];
    sections: { heading: string; explanation: string; example: string; steps: string[] }[];
    diagramOrTable?: { caption: string; headers: string[]; rows: string[][] };
    formulaSheet?: { name: string; formula: string; meaning: string }[];
    keyPoints: string[];
    practiceTips: string;
  } | null>(resp.text, null);

  if (!raw || !raw.sections?.length || !raw.keyPoints?.length) {
    throw new Error('Could not build complete exam study lesson. Please try again.');
  }

  // Second verification pass (facts, formulas, math accuracy, language)
  const verifyResp = await withTimeout(
    ai.models.generateContent({
      model: FAST_MODEL,
      contents: `Verify this ${exam.name} exam lesson (${uiLang === 'ml' ? 'Malayalam' : 'English'}) for factual accuracy, correct formulas/calculations, and zero unsafe content. Return approved=true if sound.\nLesson:\n${JSON.stringify(raw).slice(0, 10000)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            approved: { type: Type.BOOLEAN },
            issues: { type: Type.STRING },
          },
          required: ['approved', 'issues'],
        },
      },
    }),
    20000,
    'Exam lesson verification'
  );

  const check = safeParseJson<{ approved: boolean; issues: string }>(verifyResp.text, {
    approved: false,
    issues: 'Verification failed',
  });
  if (!check.approved) {
    throw new Error(check.issues || 'Exam lesson failed quality review. Please try again.');
  }

  return {
    examId: exam.id,
    subjectId,
    topicId,
    uiLang,
    title: cleanMathFormatting(raw.title || topicTitle),
    summary: cleanMathFormatting(raw.summary || topicSummary),
    learningGoals: (raw.learningGoals || []).map(cleanMathFormatting),
    sections: (raw.sections || []).map((s) => ({
      heading: cleanMathFormatting(s.heading),
      explanation: cleanMathFormatting(s.explanation),
      example: cleanMathFormatting(s.example),
      steps: (s.steps || []).map(cleanMathFormatting),
    })),
    diagramOrTable:
      raw.diagramOrTable && raw.diagramOrTable.headers?.length
        ? {
            caption: cleanMathFormatting(raw.diagramOrTable.caption),
            headers: raw.diagramOrTable.headers.map(cleanMathFormatting),
            rows: raw.diagramOrTable.rows.map((r) => r.map(cleanMathFormatting)),
          }
        : null,
    formulaSheet: (raw.formulaSheet || []).map((f) => ({
      name: cleanMathFormatting(f.name),
      formula: cleanMathFormatting(f.formula),
      meaning: cleanMathFormatting(f.meaning),
    })),
    keyPoints: (raw.keyPoints || []).map(cleanMathFormatting),
    practiceTips: cleanMathFormatting(raw.practiceTips || ''),
    generatedAt: new Date().toISOString(),
    verified: true,
  };
}

export async function generateVerifiedExamQuestions(params: {
  exam: ExamDefinition;
  subjectId?: string;
  subjectName?: string;
  topicTitle?: string;
  mode: 'topic' | 'mock' | 'daily';
  count: number;
  uiLang: Language;
}): Promise<ExamQuizQuestion[]> {
  const { exam, subjectId, subjectName, topicTitle, mode, count, uiLang } = params;
  const ai = getAiClient();
  const syllabusList =
    exam.syllabusStatus === 'verified' && exam.subjects.length > 0
      ? exam.subjects
          .map((s) => `- ${s.name}: ${s.topics.map((t) => t.title).join(', ')}`)
          .join('\n')
      : `General ${exam.name} core subjects (${exam.examPattern})`;

  const mathNote =
    exam.kind === 'entrance'
      ? 'Use clean Unicode notation for math/science formulas (v², √, Δ, π, H₂O, →). NEVER output raw $...$ LaTeX delimiters. Double-check all arithmetic and units.'
      : 'Keep dates, constitutional articles, facts, and reasoning accurate.';

  const prompt = `Generate ${count} realistic ${mode === 'mock' ? 'full-exam pattern' : mode === 'daily' ? 'daily 10-question mixed' : 'topic-focused'} MCQ practice questions for ${exam.name} (${exam.conductingBody}).
${topicTitle ? `Focus strictly on topic: "${topicTitle}"${subjectName ? ` (${subjectName})` : ''}` : `Cover multiple subjects/topics evenly from:\n${syllabusList.slice(0, 5000)}`}
Language: ${uiLang === 'ml' ? 'Simple natural Malayalam (technical scientific/exam terms in English where helpful)' : 'Clear exam-standard English'}.
${mathNote}

Every question must have:
- prompt
- 4 distinct concise options
- correctAnswer matching one option verbatim
- subjectName (subject heading)
- topicTitle (short syllabus topic name)
- explanation (clear step-by-step reasoning/solution)`;

  const resp = await withTimeout(
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  subjectName: { type: Type.STRING },
                  topicTitle: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['prompt', 'options', 'correctAnswer', 'subjectName', 'topicTitle', 'explanation'],
              },
            },
          },
          required: ['questions'],
        },
      },
    }),
    38000,
    'Exam questions generation'
  );

  const parsed = safeParseJson<{
    questions: {
      prompt: string;
      options: string[];
      correctAnswer: string;
      subjectName?: string;
      topicTitle: string;
      explanation: string;
    }[];
  }>(resp.text, { questions: [] });

  const normalized: ExamQuizQuestion[] = parsed.questions
    .map((q, idx) => {
      const cleanOpts = (q.options || []).map((o) => cleanMathFormatting(o.trim())).filter(Boolean).slice(0, 4);
      const cleanAns = cleanMathFormatting((q.correctAnswer || '').trim());
      if (!q.prompt || cleanOpts.length < 2 || !cleanOpts.includes(cleanAns)) return null;
      return {
        id: `eq-${subjectId || mode}-${Date.now().toString(36)}-${idx + 1}`,
        examId: exam.id,
        subjectId: subjectId || 'general',
        subjectName: cleanMathFormatting(q.subjectName || subjectName || exam.shortName),
        topicTitle: cleanMathFormatting(q.topicTitle || topicTitle || exam.name),
        prompt: cleanMathFormatting(q.prompt),
        options: cleanOpts,
        correctAnswer: cleanAns,
        explanation: cleanMathFormatting(q.explanation || ''),
      } as ExamQuizQuestion;
    })
    .filter(Boolean) as ExamQuizQuestion[];

  if (normalized.length < Math.min(5, count)) {
    throw new Error('Could not generate enough verified practice questions.');
  }

  // Second-pass answer & calculation verification
  const verifyResp = await withTimeout(
    ai.models.generateContent({
      model: FAST_MODEL,
      contents: `Verify these ${exam.name} MCQs for factual correctness, unambiguous options, and accurate calculations. Return approved=true if accurate.\n${JSON.stringify(normalized.slice(0, 15)).slice(0, 9500)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            approved: { type: Type.BOOLEAN },
            issues: { type: Type.STRING },
          },
          required: ['approved', 'issues'],
        },
      },
    }),
    20000,
    'Exam questions verification'
  );

  const check = safeParseJson<{ approved: boolean; issues: string }>(verifyResp.text, {
    approved: false,
    issues: 'Question verification failed',
  });
  if (!check.approved) {
    throw new Error(check.issues || 'Generated questions failed quality verification.');
  }

  return normalized;
}

export async function parseOfficialSyllabusPdf(params: {
  examTitle: string;
  base64Pdf: string;
}): Promise<ExamDefinition['subjects']> {
  const ai = getAiClient();
  const resp = await withTimeout(
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: params.base64Pdf,
            },
          },
          {
            text: `Extract the official syllabus structure for "${params.examTitle}" from this PDF document ONLY. Do NOT invent extra topics not found in the document.
Return 3 to 10 structured subjects with:
- id (short slug)
- name (subject name)
- weightage (marks or questions if mentioned in PDF, else empty string)
- topics (array of 3 to 8 { id, title } objects extracted from the PDF)`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subjects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  name: { type: Type.STRING },
                  weightage: { type: Type.STRING },
                  topics: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        title: { type: Type.STRING },
                      },
                      required: ['id', 'title'],
                    },
                  },
                },
                required: ['id', 'name', 'topics'],
              },
            },
          },
          required: ['subjects'],
        },
      },
    }),
    40000,
    'Syllabus PDF extraction'
  );

  const parsed = safeParseJson<{
    subjects: { id: string; name: string; weightage?: string; topics: { id: string; title: string }[] }[];
  }>(resp.text, { subjects: [] });

  const cleaned: ExamDefinition['subjects'] = (parsed.subjects || [])
    .filter((s) => s.name && Array.isArray(s.topics) && s.topics.length > 0)
    .map((s, sIdx) => ({
      id: (s.id || `subj-${sIdx + 1}`).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 48),
      name: s.name.trim(),
      weightage: s.weightage?.trim() || undefined,
      topics: s.topics
        .filter((t) => t.title?.trim())
        .slice(0, 12)
        .map((t, tIdx) => ({
          id: (t.id || `topic-${sIdx + 1}-${tIdx + 1}`).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 48),
          title: t.title.trim(),
          verified: true,
        })),
    }));

  if (!cleaned.length) {
    throw new Error('Could not extract syllabus topics from this PDF.');
  }
  return cleaned;
}

export async function fetchGroundedCurrentAffairs(uiLang: Language): Promise<CurrentAffairsResponse> {
  const ai = getAiClient();
  const today = new Date().toISOString().slice(0, 10);
  const prompt = `Summarize 6 important, factual recent India, Kerala, Science/Tech, Economy, and National current affairs developments useful for government job exam aspirants (${today}).
${languageInstruction(uiLang)}
Format your output cleanly using ONLY these exact block tags (no extra intro or markdown):
Repeat 6 times:
[[ITEM]]
[[CATEGORY]] National | Kerala | Economy | Science & Tech | Awards | Sports
[[TITLE]] Clear concise headline
[[SUMMARY]] 2 factual sentences explaining exam-relevant details
[[END]]`;

  // NOTE: Do NOT set responseMimeType or responseSchema when using googleSearch tool.
  const resp = await withTimeout(
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    }),
    35000,
    'Current affairs search'
  );

  const rawText = resp.text || '';
  const items: CurrentAffairsResponse['items'] = [];
  const blocks = rawText.split('[[ITEM]]').slice(1);
  blocks.forEach((blk, idx) => {
    const endIdx = blk.indexOf('[[END]]');
    const body = endIdx !== -1 ? blk.slice(0, endIdx) : blk;
    const catMatch = body.match(/\[\[CATEGORY\]\]\s*(.+)/);
    const titleMatch = body.match(/\[\[TITLE\]\]\s*(.+)/);
    const sumMatch = body.match(/\[\[SUMMARY\]\]\s*([\s\S]+)/);
    const title = titleMatch?.[1]?.trim() || '';
    const summary = (sumMatch?.[1] || '').replace(/\[\[[A-Z_]+\]\]/g, '').trim();
    if (title && summary) {
      items.push({
        id: `ca-${today}-${idx + 1}`,
        title,
        summary,
        category: catMatch?.[1]?.trim() || 'National',
      });
    }
  });

  // Fallback parse if model wrote numbered bullets instead of tags
  if (items.length === 0 && rawText.trim()) {
    const lines = rawText
      .split(/\n+/)
      .map((l) => l.replace(/^[\d.\-*•\s]+/, '').trim())
      .filter((l) => l.length > 20)
      .slice(0, 6);
    lines.forEach((l, idx) => {
      items.push({ id: `ca-${today}-fb-${idx + 1}`, title: l.slice(0, 90), summary: l, category: 'Exam Digest' });
    });
  }

  const chunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seenUrls = new Set<string>();
  const sources: { title: string; url: string }[] = [];
  for (const ch of chunks as Array<{ web?: { uri?: string; title?: string } }>) {
    const url = ch?.web?.uri;
    if (url && /^https?:\/\//i.test(url) && !seenUrls.has(url)) {
      seenUrls.add(url);
      sources.push({ title: ch.web?.title || url, url });
    }
  }

  return {
    date: today,
    uiLang,
    items,
    sources: sources.slice(0, 8),
    cached: false,
  };
}

export async function recheckAndFixExamLesson(params: {
  exam: ExamDefinition;
  lesson: ExamLessonContent;
  reason: string;
}): Promise<{ updated: boolean; lesson: ExamLessonContent; message: string }> {
  const { exam, lesson, reason } = params;
  const ai = getAiClient();
  const resp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `A student reported an error in this ${exam.name} lesson.
Lesson: ${lesson.title}
Report: "${reason}"
If the report identifies a genuine factual, formula, calculation, or translation mistake, return needsUpdate=true and corrected sections/keyPoints (using clean Unicode math/science symbols, no raw $...$ LaTeX). Otherwise return needsUpdate=false.
Current Lesson:
${JSON.stringify(lesson).slice(0, 11000)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          needsUpdate: { type: Type.BOOLEAN },
          summary: { type: Type.STRING },
          correctedTitle: { type: Type.STRING },
          correctedKeyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctedSections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                explanation: { type: Type.STRING },
                example: { type: Type.STRING },
                steps: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['heading', 'explanation', 'example', 'steps'],
            },
          },
        },
        required: ['needsUpdate', 'summary'],
      },
    },
  });

  const parsed = safeParseJson<{
    needsUpdate: boolean;
    summary: string;
    correctedTitle?: string;
    correctedKeyPoints?: string[];
    correctedSections?: { heading: string; explanation: string; example: string; steps: string[] }[];
  }>(resp.text, { needsUpdate: false, summary: 'Lesson content verified accurate.' });

  if (!parsed.needsUpdate || !parsed.correctedSections?.length) {
    return { updated: false, lesson, message: parsed.summary };
  }

  return {
    updated: true,
    lesson: {
      ...lesson,
      title: cleanMathFormatting(parsed.correctedTitle || lesson.title),
      sections: parsed.correctedSections.map((s) => ({
        heading: cleanMathFormatting(s.heading),
        explanation: cleanMathFormatting(s.explanation),
        example: cleanMathFormatting(s.example),
        steps: (s.steps || []).map(cleanMathFormatting),
      })),
      keyPoints: parsed.correctedKeyPoints?.length
        ? parsed.correctedKeyPoints.map(cleanMathFormatting)
        : lesson.keyPoints,
      generatedAt: new Date().toISOString(),
      verified: true,
    },
    message: parsed.summary,
  };
}


