export type Language = 'en' | 'ml';
export type ThemeMode = 'light' | 'dark';
export type TextSize = 'small' | 'medium' | 'large';
export type CourseLevel = 'beginner' | 'intermediate' | 'advanced';

export interface LocalizedText {
  en: string;
  ml: string;
}

export interface Category {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  iconName: string;
}

export interface Course {
  id: string;
  categoryId: string;
  title: LocalizedText;
  shortDescription: LocalizedText;
  whatYouWillLearn: {
    en: string[];
    ml: string[];
  };
  estimatedHours: number;
  isLanguageCourse?: boolean;
  targetLanguageName?: string;
  targetLanguageCode?: string;
  isRtlLanguage?: boolean;
  isPracticalSoftware?: boolean;
  popular?: boolean;
}

export interface LessonMeta {
  index: number;
  title: string;
  summary: string;
  estimatedMinutes: number;
}

export interface ModuleOutline {
  index: number;
  title: string;
  description: string;
  lessons: LessonMeta[];
}

export interface CourseOutline {
  courseId: string;
  level: CourseLevel;
  uiLang: Language;
  modules: ModuleOutline[];
  generatedAt: string;
}

export interface LessonSection {
  heading: string;
  explanation: string;
  example: string;
  steps: string[];
}

export interface LessonTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface DifficultWord {
  word: string;
  meaning: string;
}

export interface LanguagePhraseItem {
  script: string;
  pronunciation: string;
  meaning: string;
}

export interface LessonContent {
  courseId: string;
  level: CourseLevel;
  moduleIndex: number;
  lessonIndex: number;
  uiLang: Language;
  title: string;
  learningGoals: string[];
  sections: LessonSection[];
  diagramOrTable?: LessonTable | null;
  languageItems?: LanguagePhraseItem[];
  difficultWords: DifficultWord[];
  keyPoints: string[];
  practiceActivity: string;
  softwareNote?: string | null;
  generatedAt: string;
  verified: boolean;
}

export type QuizQuestionType = 'mcq' | 'true_false' | 'fill_blank' | 'match_pairs';

export interface MatchPair {
  left: string;
  right: string;
}

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options?: string[];
  pairs?: MatchPair[];
  correctAnswer: string | Record<string, string>;
  explanation: string;
}

export interface QuizSessionQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options?: string[];
  leftItems?: string[];
  rightItems?: string[];
}

export interface WrongQuestionRecord {
  id: string;
  courseId: string;
  level: CourseLevel;
  moduleIndex: number;
  lessonIndex: number;
  lessonTitle: string;
  question: QuizQuestion;
  missedAt: string;
  nextReviewAt: string;
  reviewStage: number; // 0 -> 1 day, 1 -> 3 days, 2 -> 7 days, 3 -> mastered
}

export interface QuizScoreRecord {
  key: string; // `${courseId}:${level}:${moduleIndex}:${lessonIndex}`
  courseId: string;
  level: CourseLevel;
  score: number;
  total: number;
  completedAt: string;
}

export interface SpeakingSessionRecord {
  id: string;
  courseId: string;
  courseTitle: string;
  level: CourseLevel;
  mode: 'listen_repeat' | 'daily_conversation' | 'role_play';
  scenario?: string;
  heardText: string;
  correctedSentence: string;
  date: string;
}

export interface CertificateRecord {
  certId: string;
  fullName: string;
  courseId: string;
  courseTitle: string;
  level: CourseLevel;
  score: number;
  issueDate: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface ResumeEducationItem {
  school: string;
  degree: string;
  year: string;
}

export interface ResumeExperienceItem {
  role: string;
  company: string;
  duration: string;
  details: string;
}

export interface ResumeDraft {
  template: 'classic' | 'modern';
  fullName: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string;
  languages: string;
  education: ResumeEducationItem[];
  experience: ResumeExperienceItem[];
}

export interface UserLocalState {
  language: Language | null;
  lessonLang: Language;
  theme: ThemeMode;
  textSize: TextSize;
  welcomeGuideSeen?: boolean;
  enrolledCourses: {
    courseId: string;
    level: CourseLevel;
    startedAt: string;
    lastOpened?: {
      moduleIndex: number;
      lessonIndex: number;
      title?: string;
    };
  }[];
  completedLessons: string[]; // `${courseId}:${level}:${moduleIndex}:${lessonIndex}`
  bookmarks: {
    courseId: string;
    level: CourseLevel;
    moduleIndex?: number;
    lessonIndex?: number;
    title: string;
    savedAt: string;
  }[];
  quizScores: Record<string, QuizScoreRecord>;
  wrongQuestions: WrongQuestionRecord[];
  masteredFlashcards: string[];
  speakingSessions: SpeakingSessionRecord[];
  certificates: CertificateRecord[];
  audioPositions: Record<string, number>; // section index
  tutorChats: Record<string, TutorMessage[]>; // keyed by courseId or 'general'
  activeExamSessionId?: string;
  streakDays?: number;
  lastStudyDate?: string;
  dailyMinutesGoal?: number;
  todayMinutesStudied?: number;
  todayStudiedDate?: string;
  earnedBadges?: string[];
  reminderTime?: string;
  levelTestResults?: Record<
    string,
    {
      recommendedLevel: CourseLevel;
      score: number;
      takenAt: string;
    }
  >;
  resumeDraft?: ResumeDraft;
  lastBackupCode?: string;
  examDisclaimerAcceptedAt?: string | null;
  examStudyPlans?: Record<string, ExamStudyPlan>;
  examMockHistory?: ExamMockResult[];
  examQuizScores?: Record<
    string,
    {
      examId: string;
      topicId: string;
      score: number;
      total: number;
      updatedAt: string;
    }
  >;
}

export interface LevelTestQuestion {
  id: string;
  difficulty: CourseLevel;
  prompt: string;
  options: string[];
}

export interface PracticalReviewResult {
  summary: string;
  strengths: string[];
  improvements: string[];
  nextStep: string;
}

export interface MockInterviewFeedback {
  heardText: string;
  strengths: string[];
  improvements: string[];
  sampleStrongerAnswer: string;
  followUpQuestion: string;
}

export interface OfflineLessonPackage {
  key: string; // `${courseId}:${level}:${moduleIndex}:${lessonIndex}:${uiLang}`
  courseId: string;
  courseTitle: string;
  level: CourseLevel;
  moduleIndex: number;
  lessonIndex: number;
  uiLang: Language;
  lesson: LessonContent;
  quizPool?: QuizQuestion[];
  audioBlob?: Blob | null;
  savedAt: string;
  bytesEstimate: number;
}

export interface PublicAnnouncement {
  active: boolean;
  en: string;
  ml: string;
  updatedAt: string;
}

export interface PublicHubConfig {
  aiPaused: boolean;
  announcement: PublicAnnouncement;
  hiddenLessons: string[];
}

export interface AdminOverviewData {
  aiPaused: boolean;
  announcement: PublicAnnouncement;
  hiddenLessons: string[];
  dailyUsage: {
    date: string;
    aiGenerations: number;
    tutorCalls: number;
    speakingCalls: number;
    ttsCalls: number;
  };
  limits: {
    aiGenerations: number;
    tutorCalls: number;
    speakingCalls: number;
    ttsCalls: number;
  };
  estimatedCostUsd: number;
  popularCourses: { courseId: string; hits: number }[];
  mistakeReports: {
    id: string;
    courseId: string;
    level: CourseLevel;
    moduleIndex: number;
    lessonIndex: number;
    uiLang: Language;
    reason: string;
    fixed: boolean;
    reportedAt: string;
  }[];
  feedbackList: {
    id: string;
    rating: number;
    category: string;
    message: string;
    uiLang: Language;
    createdAt: string;
  }[];
  errorLogs: {
    id: string;
    source: string;
    message: string;
    createdAt: string;
  }[];
  timingMetrics?: {
    id: string;
    route: string;
    courseId: string;
    cached: boolean;
    dbReadMs: number;
    aiWriteMs: number;
    aiVerifyMs: number;
    totalMs: number;
    createdAt: string;
  }[];
  cacheCounts?: {
    outlines: number;
    lessons: number;
    quizzes: number;
  };
  examMistakeReports?: ExamMistakeReport[];
}

export interface PregenStatusData {
  running: boolean;
  paused: boolean;
  activeTaskKey: string | null;
  lookaheadLength: number;
  completedThisRun: number;
  pendingPriorityCount: number;
  estimatedDailyCostUsd: number;
  dailyCostLimitUsd: number;
  cachedOutlines: number;
  targetPriorityOutlines: number;
  cachedLessons: number;
  cachedQuizzes: number;
  failedCount: number;
  failedItems: {
    key: string;
    kind: 'outline' | 'lesson';
    courseId: string;
    level: CourseLevel;
    moduleIndex?: number;
    lessonIndex?: number;
    uiLang: Language;
    error: string;
    failedAt: string;
  }[];
  lastRunAt: string | null;
  stopReason: string | null;
}

// Step 8 & 9 Firestore Entity Types
export interface UserAccountDoc {
  uid: string;
  fullName: string;
  dob: string; // YYYY-MM-DD
  is18Plus: boolean;
  termsAcceptedAt: string;
  email?: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileEducationItem {
  title: string;
  institution: string;
  year: string;
  source: 'hub' | 'self_declared';
  certId?: string;
}

export interface ProfileExperienceItem {
  role: string;
  company: string;
  duration: string;
  summary: string;
}

export interface ProfileProjectItem {
  name: string;
  description: string;
  link?: string;
}

export interface PublicProfileDoc {
  uid: string;
  fullName: string;
  headline: string;
  about?: string;
  location?: string;
  photoDataUrl?: string;
  skills?: string[];
  languages?: string[];
  education?: ProfileEducationItem[];
  experience?: ProfileExperienceItem[];
  projects?: ProfileProjectItem[];
  verifiedCertIds?: string[];
  showEmail?: boolean;
  showPhone?: boolean;
  publicEmail?: string;
  publicPhone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployerDoc {
  uid: string;
  companyName: string;
  industry: string;
  location: string;
  website?: string;
  description: string;
  contactEmail?: string;
  verificationStatus: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export type JobType = 'full_time' | 'part_time' | 'internship' | 'freelance' | 'contract';

export interface JobListingDoc {
  jobId: string;
  employerUid: string;
  companyName: string;
  title: string;
  description: string;
  skills: string[];
  location: string;
  isRemote: boolean;
  jobType: JobType;
  salary?: string;
  lastDate: string;
  status: 'open' | 'closed' | 'removed';
  createdAt: string;
  updatedAt: string;
}

export interface JobApplicationDoc {
  appId: string;
  jobId: string;
  employerUid: string;
  applicantUid: string;
  applicantName: string;
  headline?: string;
  jobTitle?: string;
  companyName?: string;
  coverNote?: string;
  hasResume?: boolean;
  status: 'applied' | 'shortlisted' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionDoc {
  connId: string;
  userA: string;
  userB: string;
  requesterUid: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface NetworkPostDoc {
  postId: string;
  authorUid: string;
  authorName: string;
  authorHeadline?: string;
  text: string;
  imageDataUrl?: string;
  likeCount: number;
  commentCount: number;
  flagged?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PostCommentDoc {
  commentId: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface ChatMessageDoc {
  msgId: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  text: string;
  createdAt: string;
}

export interface NotificationDoc {
  notifId: string;
  recipientUid: string;
  actorUid: string;
  type:
    | 'connection_request'
    | 'connection_accepted'
    | 'job_status'
    | 'comment'
    | 'system'
    | 'class_request'
    | 'class_accepted'
    | 'class_scheduled'
    | 'class_review'
    | 'teacher_status';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface SafetyReportDoc {
  reportId: string;
  reporterUid: string;
  targetType:
    | 'profile'
    | 'job'
    | 'post'
    | 'comment'
    | 'message'
    | 'teacher'
    | 'class_note'
    | 'teacher_review'
    | 'teacher_message';
  targetId: string;
  reason: string;
  aiFlagReason?: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
}

// Step 10 & Step 13: Teacher Connect Types
export interface TeacherProfileDoc {
  uid: string;
  fullName: string;
  headline: string;
  photoDataUrl?: string;
  subjects: string[];
  classesTaught?: string[];
  syllabi?: string[];
  languagesTaught: string[];
  experienceYears: number;
  experienceSummary: string;
  qualifications: string[];
  qualificationsVerificationStatus: 'self_declared' | 'verified';
  classType: 'one_to_one' | 'group' | 'both';
  availableDays: string[];
  availableTimeRange: string;
  timingSlot?: 'Morning' | 'Afternoon' | 'Evening' | 'Weekend' | 'Flexible';
  timezone: string;
  feeDisplay: string;
  feeAmount?: number;
  feePeriod?: 'per_hour' | 'per_month';
  isFree: boolean;
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'suspended';
  verifiedBadge: boolean;
  ratingAverage: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherVerificationDoc {
  uid: string;
  docType: 'id_proof' | 'qualification';
  fileName: string;
  mimeType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
  dataUrl: string;
  submittedAt: string;
}

export interface ClassRequestDoc {
  reqId: string;
  teacherUid: string;
  teacherName: string;
  studentParentUid: string;
  requesterName: string;
  bookerMode: 'adult_self' | 'child_via_parent';
  learnerName: string;
  learnerAgeGroup: '18_plus' | 'under_18_parent_managed';
  subject: string;
  preferredTime: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface TeacherChatMessageDoc {
  msgId: string;
  reqId: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  text: string;
  createdAt: string;
}

export interface OnlineClassDoc {
  classId: string;
  teacherUid: string;
  teacherName: string;
  title: string;
  subject: string;
  classType: 'one_to_one' | 'group';
  scheduledAtIso: string;
  durationMinutes: number;
  timezone: string;
  meetLink: string;
  acceptedUids: string[];
  attendedUids: string[];
  status: 'scheduled' | 'rescheduled' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface ClassNoteDoc {
  noteId: string;
  classId: string;
  authorUid: string;
  authorName: string;
  title: string;
  text: string;
  fileName?: string;
  mimeType?: string;
  fileDataUrl?: string;
  participantUids: string[];
  createdAt: string;
}

export interface TeacherReviewDoc {
  reviewId: string;
  teacherUid: string;
  reviewerUid: string;
  reviewerName: string;
  classId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface SuspendedUserDoc {
  uid: string;
  reason: string;
  suspendedBy: string;
  createdAt: string;
}

// Step 14 & Step 15: Government Jobs & College Entrance Exam Preparation Types
export type ExamKind = 'government' | 'entrance';

export type ExamCategoryId =
  | 'kerala_psc'
  | 'upsc'
  | 'ssc'
  | 'banking'
  | 'railway'
  | 'teaching'
  | 'college_entrance';

export interface ExamTopic {
  id: string;
  title: string;
  titleMl?: string;
  verified: boolean;
}

export interface ExamSyllabusSubject {
  id: string;
  name: string;
  nameMl?: string;
  weightage?: string;
  topics: ExamTopic[];
}

export interface ExamDefinition {
  id: string;
  kind: ExamKind;
  categoryId: ExamCategoryId;
  name: string;
  shortName: string;
  conductingBody: string;
  overview: string;
  eligibility: string;
  examPattern: string;
  totalMarks: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  negativeMarkingSummary: string;
  officialUrl: string;
  officialPapersUrl: string;
  lastCheckedDate: string;
  syllabusStatus: 'verified' | 'not_yet_available';
  syllabusNote?: string;
  subjects: ExamSyllabusSubject[];
}

export interface ExamFormulaItem {
  name: string;
  formula: string;
  meaning: string;
}

export interface ExamLessonContent {
  examId: string;
  subjectId: string;
  topicId: string;
  uiLang: Language;
  title: string;
  summary: string;
  learningGoals: string[];
  sections: LessonSection[];
  formulaSheet?: ExamFormulaItem[];
  diagramOrTable?: LessonTable | null;
  diagramSvg?: string | null;
  keyPoints: string[];
  practiceTips: string;
  verified: boolean;
  generatedAt: string;
}

export interface ExamQuizQuestion {
  id: string;
  subjectId: string;
  subjectName: string;
  topicTitle: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface ExamSessionQuestion {
  id: string;
  subjectId: string;
  subjectName: string;
  topicTitle: string;
  prompt: string;
  options: string[];
}

export interface ExamMockResult {
  id: string;
  examId: string;
  examName: string;
  mode: 'mock' | 'daily_10';
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  rawScore: number;
  maxScore: number;
  accuracyPct: number;
  weakTopics: { subjectName: string; wrong: number; total: number }[];
  completedAt: string;
}

export interface ExamStudyPlan {
  examId: string;
  examDate: string;
  dailyHours: number;
  createdAt: string;
  weeks: {
    weekNumber: number;
    focusSubjects: string[];
    dailyTarget: string;
  }[];
}

export interface CurrentAffairsItem {
  id: string;
  title: string;
  summary: string;
  category: string;
}

export interface CurrentAffairsResponse {
  date: string;
  uiLang: Language;
  items: CurrentAffairsItem[];
  sources: { title: string; url: string }[];
  cached: boolean;
}

export interface ExamMistakeReport {
  id: string;
  examId: string;
  topicId: string;
  uiLang: Language;
  itemType: 'lesson' | 'question';
  reason: string;
  fixed: boolean;
  reportedAt: string;
}


