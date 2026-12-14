export const KNOWN_DAYS: readonly string[] = [
  "سب",
  "أح",
  "اث",
  "ثلا",
  "ار",
  "خمـ",
];

export const DAY_NAMES_MAP: Record<string, string> = {
  سب: "السبت",
  أح: "الأحد",
  اث: "الاثنين",
  ثلا: "الثلاثاء",
  ار: "الأربعاء",
  خمـ: "الخميس",
  جم: "الجمعة",
};

export interface MeetingOption {
  days?: string[];
  day?: string;
  startTime: string;
  endTime: string;
  section?: string;
  instructor?: string;
  room?: string;
  blocks?: ScheduleBlock[];
}

export interface ScheduleBlock {
  days: string[];
  start: number;
  end: number;
  rawTime?: string;
  isOnline?: boolean;
}

export interface CatalogSection {
  sec: string;
  instructor?: string;
  room?: string;
  status?: string;
  building?: string;
  campus?: string;
  blocks: ScheduleBlock[];
  isOnline?: boolean;
  gender?: string;
  rawTime?: string;
}

export interface CatalogCourse {
  id: string;
  code?: string;
  name: string;
  type?: string;
  category?: string;
  color?: string;
  credits?: number;
  sections?: CatalogSection[];
}

export interface GeneratedScheduleCourse {
  courseCode: string;
  courseName: string;
  courseType: string;
  color: string;
  section: CatalogSection;
}

export interface SolverCourse {
  id: string;
  name?: string;
  options?: MeetingOption[];
  candidates?: MeetingOption[];
}

export interface SolverConstraints {
  maxWorkDays?: number;
  offDays?: string[];
  preferredStart?: string;
  preferredEnd?: string;
  maxResults?: number;
  nodeLimit?: number;
}

export interface CommuterTimeRange {
  earliest?: string;
  latest?: string;
}

export interface CatalogScheduleFilters {
  /** Meeting-day keys that must remain free, for example "سب" or "أح". */
  freeDays?: string[];
  /** Section numbers to omit, keyed by course code. */
  excludedSections?: Record<string, string[]>;
  /** Required section number, keyed by course code. */
  pinnedSections?: Record<string, string>;
  /** Preferred ordering for generated schedules. */
  timePreference?: "morning" | "late" | "compact" | "min_days" | "";
  /** Maximum allowed gap between consecutive classes, in hours. */
  maxGap?: number | null;
  /** Maximum number of schedules to generate. */
  maxResults?: number;
  /** Gender preference filter: all, male only, female only (Item 149). */
  genderPreference?: "all" | "male" | "female";
  /** Item 50: Prioritizes diverse solution generation to avoid near-identical section duplicates in top results. */
  diverseSolutions?: boolean;
  /** Optional commuter time-window boundary constraint. */
  commuterTimeRange?: CommuterTimeRange;
  /** Optional section numbers excluded specifically by the commuter time filter. */
  commuterExcludedSections?: Record<string, string[]>;
  /** Optional search node budget for CSP backtracking. */
  nodeLimit?: number;
}

export interface ScheduleStats {
  byDay: Record<string, Array<{ start: number; end: number }>>;
  usedDays: string[];
  maxGap: number;
  totalGap: number;
  maxClasses: number;
  earliestStart: number;
  latestEnd: number;
}

export interface MeetingStats {
  courseCount: number;
  workDays: number;
  days: string[];
  totalHours: number;
  earliestStart: string | null;
  latestEnd: string | null;
}

export interface SolvedSchedule {
  entries: Array<MeetingOption & { courseId: string }>;
  stats: MeetingStats;
  score: number;
}

export interface ConflictAutoFix {
  type:
    | "remove_course"
    | "unpin_section"
    | "clear_free_days"
    | "clear_exclusions"
    | "clear_commuter_filter"
    | "remove_max_gap";
  courseCode?: string;
  label: string;
}

export interface ConflictExplanation {
  hasConflict: boolean;
  hasConflicts?: boolean;
  summary: string;
  details: string[];
  autoFixes: ConflictAutoFix[];
}

export interface ScheduleQualityIndex {
  score: number;
  tier: "excellent" | "good" | "fair" | "demanding";
  tone: "ok" | "warn";
  badge: string;
  summary: string;
  breakdown: {
    daysScore: number;
    gapsScore: number;
    timingScore: number;
  };
}
