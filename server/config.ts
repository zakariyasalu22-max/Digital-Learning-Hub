/**
 * Server-side cost control, rate limiting, and environment configuration.
 * Adjust these limits easily to control AI generation and endpoint usage.
 */
export const HUB_LIMITS = {
  // Daily global caps (reset automatically at UTC midnight)
  DAILY_TOTAL_AI_GENERATIONS: Number(process.env.DAILY_TOTAL_AI_GENERATIONS || 400),
  DAILY_TOTAL_TUTOR_CALLS: Number(process.env.DAILY_TOTAL_TUTOR_CALLS || 1000),
  DAILY_TOTAL_SPEAKING_CALLS: Number(process.env.DAILY_TOTAL_SPEAKING_CALLS || 500),
  DAILY_TOTAL_TTS_CALLS: Number(process.env.DAILY_TOTAL_TTS_CALLS || 500),

  // Per-device / per-IP rolling window limits
  WINDOW_MS: 60 * 60 * 1000, // 1 hour
  PER_DEVICE_GEN_PER_HOUR: 30,
  PER_IP_GEN_PER_HOUR: 60,
  PER_DEVICE_TUTOR_PER_HOUR: 50,
  PER_IP_TUTOR_PER_HOUR: 90,
  PER_DEVICE_SPEAKING_PER_HOUR: 40,
  PER_IP_SPEAKING_PER_HOUR: 80,
  PER_DEVICE_VERIFY_PER_MINUTE: 20,

  // Mistake report limit per device per lesson
  MAX_REPORTS_PER_LESSON_PER_DEVICE: 2,

  // Input constraints
  MAX_TUTOR_MESSAGE_CHARS: 500,
  MAX_TUTOR_HISTORY_MESSAGES: 6,
  MAX_REPORT_REASON_CHARS: 300,
  MAX_AUDIO_BASE64_BYTES: 3 * 1024 * 1024, // ~3MB cap for 30s webm/mp4 audio

  // Exam & certificate rules
  EXAM_QUESTION_COUNT: 30,
  EXAM_BANK_MIN_SIZE: 60,
  EXAM_DURATION_MS: 45 * 60 * 1000, // 45 minutes
  EXAM_PASS_PERCENT: 60,
  EXAM_RETAKE_COOLDOWN_MS: 60 * 60 * 1000, // 1 hour
};

export const IS_DEV_TEST_MODE = process.env.ALLOW_DEV_TEST_MODE === 'true';
