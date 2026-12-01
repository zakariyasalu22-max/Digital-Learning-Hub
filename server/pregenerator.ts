import { COURSES, getCourseById } from '../src/data/courses';
import { CourseLevel, Language } from '../src/types/hub';
import { generateAndVerifyLessonTimed, generateCourseOutline, synthesizeSpeechWav } from './gemini';
import { checkAndIncrementDaily, lessonKey, outlineKey, store, withGenerationLock } from './store';

interface PregenTask {
  key: string;
  kind: 'outline' | 'lesson' | 'tts';
  courseId: string;
  level: CourseLevel;
  moduleIndex?: number;
  lessonIndex?: number;
  uiLang: Language;
}

class BackgroundPregenerator {
  private running = false;
  private activeTaskKey: string | null = null;
  private lookaheadQueue: PregenTask[] = [];
  private completedThisRun = 0;
  private lastRunAt: string | null = null;
  private stopReason: string | null = null;

  private canProceed(): { ok: boolean; reason?: string } {
    if (store.isAiPaused()) {
      return { ok: false, reason: 'Global AI paused by admin' };
    }
    const cfg = store.getPregenConfig();
    if (cfg.paused) {
      return { ok: false, reason: 'Background pre-generation paused by admin' };
    }
    const estCost = store.getEstimatedDailyCostUsd();
    if (estCost >= cfg.dailyCostLimitUsd) {
      return {
        ok: false,
        reason: `Daily estimated cost limit reached ($${estCost.toFixed(4)} / $${cfg.dailyCostLimitUsd.toFixed(2)})`,
      };
    }
    return { ok: true };
  }

  private buildNextPriorityBatch(): PregenTask[] {
    const tasks: PregenTask[] = [];
    const seen = new Set<string>();
    const add = (t: PregenTask) => {
      if (!seen.has(t.key)) {
        seen.add(t.key);
        tasks.push(t);
      }
    };

    const sortedCourses = [...COURSES].sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)));
    const langs: Language[] = ['en', 'ml'];

    // Tier 1: Course Outlines (Popular first, Beginner EN & ML)
    for (const c of sortedCourses) {
      for (const uiLang of langs) {
        if (!store.getOutline(c.id, 'beginner', uiLang)) {
          add({
            key: `outline:${outlineKey(c.id, 'beginner', uiLang)}`,
            kind: 'outline',
            courseId: c.id,
            level: 'beginner',
            uiLang,
          });
        }
      }
    }

    // Tier 2: Module 1 Lessons for every Beginner course (Popular first, EN & ML)
    for (const c of sortedCourses) {
      for (const uiLang of langs) {
        const outline = store.getOutline(c.id, 'beginner', uiLang);
        const mod1 = outline?.modules.find((m) => m.index === 1);
        if (mod1) {
          for (const les of mod1.lessons) {
            const lk = lessonKey(c.id, 'beginner', 1, les.index, uiLang);
            if (!store.getLesson(c.id, 'beginner', 1, les.index, uiLang)) {
              add({
                key: `lesson:${lk}`,
                kind: 'lesson',
                courseId: c.id,
                level: 'beginner',
                moduleIndex: 1,
                lessonIndex: les.index,
                uiLang,
              });
            }
          }
        }
      }
    }

    // Tier 3: Popular courses remaining Beginner modules
    for (const c of sortedCourses.filter((x) => x.popular)) {
      for (const uiLang of langs) {
        const outline = store.getOutline(c.id, 'beginner', uiLang);
        if (!outline) continue;
        for (const mod of outline.modules.filter((m) => m.index > 1)) {
          for (const les of mod.lessons) {
            const lk = lessonKey(c.id, 'beginner', mod.index, les.index, uiLang);
            if (!store.getLesson(c.id, 'beginner', mod.index, les.index, uiLang)) {
              add({
                key: `lesson:${lk}`,
                kind: 'lesson',
                courseId: c.id,
                level: 'beginner',
                moduleIndex: mod.index,
                lessonIndex: les.index,
                uiLang,
              });
            }
          }
        }
      }
    }

    // Tier 3b: Popular courses Segment 0 Audio pre-generation (Module 1 Lesson 1, EN & ML)
    for (const c of sortedCourses.filter((x) => x.popular)) {
      for (const uiLang of langs) {
        const les = store.getLesson(c.id, 'beginner', 1, 1, uiLang);
        if (!les) continue;
        const sec0 = les.sections?.[0];
        if (!sec0) continue;
        const segmentText = [les.title, sec0.heading, sec0.explanation, sec0.example]
          .filter(Boolean)
          .join('. ')
          .slice(0, 1800);
        const langHint = uiLang === 'ml' ? 'Malayalam' : 'English';
        const cacheKey = `wav-v2:${langHint}:${segmentText}`;
        if (segmentText && !store.getCachedTtsAudio(cacheKey)) {
          add({
            key: `tts:${c.id}:beginner:1:1:${uiLang}`,
            kind: 'tts',
            courseId: c.id,
            level: 'beginner',
            moduleIndex: 1,
            lessonIndex: 1,
            uiLang,
          });
        }
      }
    }

    // Tier 4: All other courses remaining Beginner modules
    for (const c of sortedCourses.filter((x) => !x.popular)) {
      for (const uiLang of langs) {
        const outline = store.getOutline(c.id, 'beginner', uiLang);
        if (!outline) continue;
        for (const mod of outline.modules.filter((m) => m.index > 1)) {
          for (const les of mod.lessons) {
            const lk = lessonKey(c.id, 'beginner', mod.index, les.index, uiLang);
            if (!store.getLesson(c.id, 'beginner', mod.index, les.index, uiLang)) {
              add({
                key: `lesson:${lk}`,
                kind: 'lesson',
                courseId: c.id,
                level: 'beginner',
                moduleIndex: mod.index,
                lessonIndex: les.index,
                uiLang,
              });
            }
          }
        }
      }
    }

    return tasks;
  }

  queueNextLessons(
    courseId: string,
    level: CourseLevel,
    currentModuleIndex: number,
    currentLessonIndex: number,
    uiLang: Language
  ) {
    const outline = store.getOutline(courseId, level, uiLang);
    if (!outline) return;
    const flat: { moduleIndex: number; lessonIndex: number }[] = [];
    outline.modules.forEach((m) => {
      m.lessons.forEach((l) => {
        flat.push({ moduleIndex: m.index, lessonIndex: l.index });
      });
    });

    const currPos =
      currentModuleIndex === 0 && currentLessonIndex === 0
        ? -1
        : flat.findIndex((x) => x.moduleIndex === currentModuleIndex && x.lessonIndex === currentLessonIndex);

    const targets = flat.slice(Math.max(0, currPos + 1), Math.max(0, currPos + 1) + 2);
    let added = false;

    for (const target of targets) {
      if (store.getLesson(courseId, level, target.moduleIndex, target.lessonIndex, uiLang)) continue;
      const lk = lessonKey(courseId, level, target.moduleIndex, target.lessonIndex, uiLang);
      const taskKey = `lesson:${lk}`;
      if (!this.lookaheadQueue.some((q) => q.key === taskKey)) {
        this.lookaheadQueue.push({
          key: taskKey,
          kind: 'lesson',
          courseId,
          level,
          moduleIndex: target.moduleIndex,
          lessonIndex: target.lessonIndex,
          uiLang,
        });
        added = true;
      }
    }

    if (added && !this.running) {
      const gate = this.canProceed();
      if (gate.ok) {
        void this.runLoop(false);
      }
    }
  }

  private async processTask(task: PregenTask) {
    const course = getCourseById(task.courseId);
    if (!course) return;
    this.activeTaskKey = task.key;
    this.lastRunAt = new Date().toISOString();

    try {
      if (task.kind === 'outline') {
        if (store.getOutline(task.courseId, task.level, task.uiLang)) return;
        await withGenerationLock(task.key, async () => {
          if (store.getOutline(task.courseId, task.level, task.uiLang)) return;
          if (!checkAndIncrementDaily('aiGenerations')) {
            throw new Error('Daily generation cap reached');
          }
          const outline = await generateCourseOutline(course, task.level, task.uiLang);
          await store.saveOutline(outline);
        });
      } else if (task.kind === 'lesson' && task.moduleIndex && task.lessonIndex) {
        if (store.getLesson(task.courseId, task.level, task.moduleIndex, task.lessonIndex, task.uiLang)) return;
        const lk = lessonKey(task.courseId, task.level, task.moduleIndex, task.lessonIndex, task.uiLang);
        await withGenerationLock(task.key, async () => {
          if (store.getLesson(task.courseId, task.level, task.moduleIndex!, task.lessonIndex!, task.uiLang)) return;
          let outline = store.getOutline(task.courseId, task.level, task.uiLang);
          if (!outline) {
            if (!checkAndIncrementDaily('aiGenerations')) throw new Error('Daily generation cap reached');
            outline = await generateCourseOutline(course, task.level, task.uiLang);
            await store.saveOutline(outline);
          }
          const mod = outline.modules.find((m) => m.index === task.moduleIndex);
          const les = mod?.lessons.find((l) => l.index === task.lessonIndex);
          if (!mod || !les) return;

          if (!checkAndIncrementDaily('aiGenerations')) throw new Error('Daily generation cap reached');
          const { lesson } = await generateAndVerifyLessonTimed(
            course,
            task.level,
            task.moduleIndex!,
            mod.title,
            task.lessonIndex!,
            les.title,
            les.summary,
            task.uiLang
          );
          await store.saveLesson(lesson);
        });
        await store.removePregenFailure(lk);
      } else if (task.kind === 'tts' && task.moduleIndex && task.lessonIndex) {
        const les = store.getLesson(task.courseId, task.level, task.moduleIndex, task.lessonIndex, task.uiLang);
        const sec0 = les?.sections?.[0];
        if (!les || !sec0) return;
        const segmentText = [les.title, sec0.heading, sec0.explanation, sec0.example]
          .filter(Boolean)
          .join('. ')
          .slice(0, 1800);
        const langHint = task.uiLang === 'ml' ? 'Malayalam' : 'English';
        const cacheKey = `wav-v2:${langHint}:${segmentText}`;
        if (!segmentText || store.getCachedTtsAudio(cacheKey)) return;
        await withGenerationLock(task.key, async () => {
          if (store.getCachedTtsAudio(cacheKey)) return;
          if (!checkAndIncrementDaily('ttsCalls')) {
            throw new Error('Daily TTS cap reached');
          }
          const wav = await synthesizeSpeechWav(segmentText, langHint);
          await store.saveCachedTtsAudio(cacheKey, wav);
        });
      }
      this.completedThisRun += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Pre-gen error');
      await store.recordPregenFailure({
        key: task.key,
        kind: task.kind === 'tts' ? 'lesson' : task.kind,
        courseId: task.courseId,
        level: task.level,
        moduleIndex: task.moduleIndex,
        lessonIndex: task.lessonIndex,
        uiLang: task.uiLang,
        error: msg.slice(0, 200),
        failedAt: new Date().toISOString(),
      });
    } finally {
      this.activeTaskKey = null;
    }
  }

  private async runLoop(fullSweep: boolean) {
    if (this.running) return;
    this.running = true;
    this.stopReason = null;

    try {
      while (true) {
        const gate = this.canProceed();
        if (!gate.ok) {
          this.stopReason = gate.reason || 'Paused';
          break;
        }

        let nextTask = this.lookaheadQueue.shift();
        if (!nextTask && fullSweep) {
          const batch = this.buildNextPriorityBatch();
          const failedKeys = new Set(store.getPregenConfig().failedItems.map((f) => f.key));
          nextTask = batch.find((t) => !failedKeys.has(t.key));
        }

        if (!nextTask) {
          this.stopReason = fullSweep ? 'All priority items cached' : null;
          break;
        }

        await this.processTask(nextTask);
        // Gentle pacing delay so live learner requests always stay responsive
        await new Promise((r) => setTimeout(r, 350));
      }
    } finally {
      this.running = false;
      this.activeTaskKey = null;
    }
  }

  async start() {
    await store.setPregenPaused(false);
    this.completedThisRun = 0;
    void this.runLoop(true);
  }

  async pause() {
    await store.setPregenPaused(true);
    this.stopReason = 'Paused by admin';
  }

  async resume() {
    await store.setPregenPaused(false);
    void this.runLoop(true);
  }

  async retryFailed() {
    const failed = [...store.getPregenConfig().failedItems];
    await store.clearPregenFailures();
    await store.setPregenPaused(false);
    for (const f of failed) {
      this.lookaheadQueue.push({
        key: f.key,
        kind: f.kind,
        courseId: f.courseId,
        level: f.level,
        moduleIndex: f.moduleIndex,
        lessonIndex: f.lessonIndex,
        uiLang: f.uiLang,
      });
    }
    void this.runLoop(true);
  }

  async setCostLimit(usd: number) {
    await store.setPregenCostLimit(usd);
  }

  getStatus() {
    const cfg = store.getPregenConfig();
    const counts = store.getCacheCounts();
    const totalCourses = COURSES.length;
    const targetOutlines = totalCourses * 2; // Beginner EN & ML priority
    const estCost = store.getEstimatedDailyCostUsd();
    const pendingPriorityCount = this.buildNextPriorityBatch().length;

    return {
      running: this.running,
      paused: cfg.paused,
      activeTaskKey: this.activeTaskKey,
      lookaheadLength: this.lookaheadQueue.length,
      completedThisRun: this.completedThisRun,
      pendingPriorityCount,
      estimatedDailyCostUsd: estCost,
      dailyCostLimitUsd: cfg.dailyCostLimitUsd,
      cachedOutlines: counts.outlines,
      targetPriorityOutlines: targetOutlines,
      cachedLessons: counts.lessons,
      cachedQuizzes: counts.quizzes,
      failedCount: cfg.failedItems.length,
      failedItems: cfg.failedItems.slice(0, 20),
      lastRunAt: this.lastRunAt,
      stopReason: this.stopReason,
    };
  }
}

export const pregenerator = new BackgroundPregenerator();
