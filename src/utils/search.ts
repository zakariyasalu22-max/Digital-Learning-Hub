import { Course } from '../types/hub';

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function normalizeText(str: string): string {
  return str.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function scoreCourseSearch(course: Course, rawQuery: string): number {
  const q = normalizeText(rawQuery);
  if (!q) return 1;

  const titleEn = normalizeText(course.title.en);
  const titleMl = normalizeText(course.title.ml);
  const fullHay = normalizeText(
    [
      course.title.en,
      course.title.ml,
      course.shortDescription.en,
      course.shortDescription.ml,
      course.targetLanguageName || '',
      ...course.whatYouWillLearn.en,
      ...course.whatYouWillLearn.ml,
    ].join(' ')
  );

  // Exact substring hits get highest score
  if (titleEn.includes(q) || titleMl.includes(q)) return 100;
  if (fullHay.includes(q)) return 80;

  // Token-level fuzzy matching (handles typos in English & Malayalam)
  const qTokens = q.split(' ').filter((t) => t.length >= 2);
  if (qTokens.length === 0) return 0;

  const hayWords = fullHay.split(' ').filter((w) => w.length >= 2);
  let matchedTokens = 0;

  for (const qt of qTokens) {
    let best = false;
    for (const hw of hayWords) {
      if (hw.includes(qt) || qt.includes(hw)) {
        best = true;
        break;
      }
      const maxDist = qt.length >= 7 ? 2 : qt.length >= 4 ? 1 : 0;
      if (maxDist > 0 && Math.abs(hw.length - qt.length) <= maxDist && levenshtein(qt, hw) <= maxDist) {
        best = true;
        break;
      }
    }
    if (best) matchedTokens += 1;
  }

  if (matchedTokens === qTokens.length) return 60;
  if (qTokens.length > 1 && matchedTokens > 0) return 30 * (matchedTokens / qTokens.length);
  return 0;
}
