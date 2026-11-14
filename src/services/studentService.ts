import {
  apiClient,
  readStudentSessionToken,
  STORAGE_STUDENT_TOKEN_KEY,
} from "./apiClient";

export { STORAGE_STUDENT_TOKEN_KEY };

export interface EnrolledCourseBlock {
  days: string[];
  start: number;
  end: number;
  rawTime: string;
}

export interface EnrolledCourse {
  code: string;
  name: string;
  sec: string;
  instructor?: string;
  room?: string;
  building?: string;
  blocks: EnrolledCourseBlock[];
}

export interface StudentSemesterCourse {
  code: string;
  name: string;
  status: string;
  credits: number;
  grade?: number | null;
  isPassed: boolean;
  isRegistered: boolean;
  isFailed: boolean;
}

export interface StudentSemester {
  title: string;
  courses: StudentSemesterCourse[];
}

export interface AcademicTransaction {
  id?: string;
  type: string;
  semester: string;
  date: string;
  status: string;
  notes?: string;
}

export interface FinancialRecord {
  balance: string;
  currency?: string;
  totalDebit?: number;
  totalCredit?: number;
  payments?: Array<{
    receiptNo: string;
    date: string;
    amount: number;
    description: string;
  }>;
}

export interface ExemptionExamRecord {
  code: string;
  name: string;
  examName?: string;
  semester?: string;
  status: string;
  grade?: number | null;
  isPassed: boolean;
  rawText?: string;
}

export interface StudentSyncProfile {
  studentId: string;
  studentName?: string;
  majorId: string;
  majorName: string;
  cohortYear?: string;
  college?: string;
  degree?: string;
  academicStatus?: string;
  academicAdvisor?: string;
  academicWarning?: string;
  currentSemester?: string;
  financialBalance?: string;
  earnedCredits: number;
  totalCredits?: number;
  gpa: number;
  passedCourseIds: string[];
  registeredCourseIds?: string[];
  failedCourseIds?: string[];
  remainingCourseIds?: string[];
  courseGrades?: Record<string, number>;
  planCourses?: any[];
  categoryRequirements?: Record<string, number>;
  enrolledCourses?: EnrolledCourse[];
  semesters?: StudentSemester[];
  transactions?: AcademicTransaction[];
  financial?: FinancialRecord;
  exemptionExams?: ExemptionExamRecord[];
  isDemo?: boolean;
  isLiveEdugate?: boolean;
  fromCache?: boolean;
  lastSyncedAt?: string;
  note?: string;
}

export const STORAGE_STUDENT_KEY = "ptuk_synced_student_profile";

const STUDENT_LOCAL_STORAGE_KEYS = [
  STORAGE_STUDENT_KEY,
  STORAGE_STUDENT_TOKEN_KEY,
  "completed_courses",
  "failed_course_ids",
  "planned_courses",
  "weekly_schedule",
  "course_grades",
  "course_marks",
  "selected_electives_map",
  "selected_planning_semester",
  "ptuk_locked_semesters",
  "locked_semesters",
  "plan_start_semester",
  "plan_end_semester",
  "hide_past_semesters",
  "ptuk_hourly_rate",
  "ptuk_active_major_id",
  "ptuk_active_major_name",
  "ptuk_tracked_seats_v1",
  "ptuk_seat_watcher_items_v1",
  "ptuk_reg_idempotency_key",
] as const;

const STUDENT_LOCAL_STORAGE_PREFIXES = [
  "ptuk_registration_plans",
  "ptuk_registration_autosnap",
  "ptuk_reg_plan_snapshot_v1_",
  "ptuk_schedule_drafts_",
  "ptuk_active_draft_id_",
] as const;

const STUDENT_SESSION_STORAGE_KEYS = [
  STORAGE_STUDENT_TOKEN_KEY,
  "ptuk_reg_idempotency_key",
] as const;

export function persistStudentSessionToken(
  token: string | null | undefined,
): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage?.setItem(STORAGE_STUDENT_TOKEN_KEY, token);
    } else {
      window.sessionStorage?.removeItem(STORAGE_STUDENT_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors
  }

  // Never keep JWT tokens in localStorage
  try {
    window.localStorage?.removeItem(STORAGE_STUDENT_TOKEN_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export async function syncStudentProfile(
  studentId: string,
  password?: string,
  demoMode = false,
  signal?: AbortSignal,
  forceLive = false,
): Promise<StudentSyncProfile> {
  const cleanId = (studentId || "").trim();
  if (!cleanId) {
    throw new Error("رقم الطالب مطلوب للمتابعة.");
  }

  const result = await apiClient.post<{
    success: boolean;
    token?: string;
    data?: StudentSyncProfile;
    error?: string;
  }>(
    "/api/student/sync",
    {
      studentId: cleanId,
      password: password ? password.trim() : undefined,
      demoMode,
      forceLive,
    },
    {
      signal,
      timeoutMs: 90000,
      skipAuth: true,
    },
  );

  if (!result.success || !result.data) {
    throw new Error(result.error || "استجابة غير صحيحة من خادم المزامنة.");
  }

  const profile: StudentSyncProfile = result.data;

  // Persist student profile in localStorage and session JWT strictly in sessionStorage
  if (typeof window !== "undefined") {
    try {
      window.localStorage?.setItem(
        STORAGE_STUDENT_KEY,
        JSON.stringify(profile),
      );
    } catch {
      // Ignore storage quota errors
    }
    if (result.token) {
      persistStudentSessionToken(result.token);
    }
  }

  return profile;
}

export function getStudentSessionToken(): string | null {
  return readStudentSessionToken();
}

export function getCachedStudentProfile(): StudentSyncProfile | null {
  if (typeof window !== "undefined" && window.localStorage) {
    const raw = window.localStorage.getItem(STORAGE_STUDENT_KEY);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        // ignore
      }
    }
  }
  return null;
}

/**
 * Clears all student-specific profile, auth token, grades, schedule, planning,
 * and hourly-rate keys on logout without wiping cached `ptuk_major_plan_*` catalogs.
 */
export function clearAllStudentStorageKeys(): void {
  if (typeof window === "undefined") return;

  try {
    const ls = window.localStorage;
    if (ls) {
      for (const key of STUDENT_LOCAL_STORAGE_KEYS) {
        ls.removeItem(key);
      }

      if (typeof ls.length === "number" && typeof ls.key === "function") {
        const dynamicKeysToRemove: string[] = [];
        for (let i = 0; i < ls.length; i++) {
          const key = ls.key(i);
          if (!key || key.startsWith("ptuk_major_plan_")) continue;
          if (
            STUDENT_LOCAL_STORAGE_PREFIXES.some((prefix) =>
              key.startsWith(prefix),
            )
          ) {
            dynamicKeysToRemove.push(key);
          }
        }
        for (const key of dynamicKeysToRemove) {
          ls.removeItem(key);
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }

  try {
    const ss = window.sessionStorage;
    if (ss) {
      for (const key of STUDENT_SESSION_STORAGE_KEYS) {
        ss.removeItem(key);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

export function clearStudentProfile(): void {
  clearAllStudentStorageKeys();
}

export async function logoutStudent(): Promise<void> {
  const token = getStudentSessionToken();
  clearAllStudentStorageKeys();
  if (token) {
    try {
      await apiClient.post("/api/student/logout", undefined, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        skipAuth: true,
        timeoutMs: 5000,
      });
    } catch {
      // Ignore network errors on logout
    }
  }
}

export async function fetchStudentRecord(
  studentId: string,
): Promise<StudentSyncProfile> {
  const cleanId = (studentId || "").trim();
  if (!cleanId) {
    throw new Error("رقم الطالب مطلوب للمتابعة.");
  }

  const result = await apiClient.get<{ data: StudentSyncProfile }>(
    `/api/student/${encodeURIComponent(cleanId)}`,
  );
  return result.data;
}
