export type PlanKey = "A" | "B" | "C";

export interface RegistrationSectionBlock {
  days: string[];
  start: number;
  end: number;
  rawTime?: string;
  isOnline?: boolean;
}

export interface RegistrationSectionItem {
  courseId: string;
  courseName: string;
  section: string;
  credits: number;
  instructor?: string;
  room?: string;
  timeText?: string;
  priority: number; // 1 = highest priority (e.g. labs, limited seats), 2 = normal, 3 = elective
  category?: string;
  reserveSection?: string; // Point 10: Reserve section fallback if primary is full
  isOnline?: boolean;
  blocks?: RegistrationSectionBlock[];
}

export interface RegistrationPlan {
  id: PlanKey;
  title: string;
  description: string;
  items: RegistrationSectionItem[];
  totalCredits: number;
  estimatedTuition: number; // e.g. credits * 25 JOD
}

export type CourseRegistrationStatus =
  | "pending"
  | "registering"
  | "registered"
  | "full"
  | "financial_issue"
  | "prereq_missing"
  | "conflict"
  | "server_error"
  | "skipped";

export interface CourseAttemptResult {
  courseId: string;
  courseName: string;
  section: string;
  originalPlan: PlanKey;
  effectivePlan: PlanKey;
  effectiveSection: string;
  status: CourseRegistrationStatus;
  message: string;
  retriesCount: number;
  timestamp: string;
  fallbackUsed?: boolean;
}

export interface PlanDiagnostic {
  type: "warning" | "error" | "info" | "success";
  code:
    | "CAPACITY_FULL"
    | "INSUFFICIENT_FUNDS"
    | "PREREQ_MISSING"
    | "TIME_CONFLICT"
    | "CREDIT_LIMIT_EXCEEDED"
    | "SERVER_TIMEOUT";
  title: string;
  detail: string;
  courseId?: string;
  suggestedAction?: string;
}

export interface RegistrationExecutionSummary {
  status:
    | "idle"
    | "running"
    | "completed"
    | "partial"
    | "failed"
    | "portal_closed"
    | "financial_hold";
  activePlan: PlanKey;
  startTime: number;
  endTime?: number;
  durationMs?: number;
  totalItems: number;
  registeredCount: number;
  failedCount: number;
  items: CourseAttemptResult[];
  diagnostics: PlanDiagnostic[];
}

export interface SeatWatcherItem {
  courseId: string;
  courseName: string;
  section: string;
  instructor?: string;
  timeText?: string;
  capacity?: number;
  registered?: number;
  available?: number;
  isAvailable?: boolean;
  lastChecked?: string;
}

export interface SectionSaturationInfo {
  registered: number;
  capacity: number;
  available: number;
  percent: number;
  status: "open" | "critical" | "full";
  badgeText: string;
}
