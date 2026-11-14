export interface DatabaseStoreInitOptions {
  dataDir?: string;
  sqlitePath?: string;
  legacyJsonPath?: string;
  supabaseClient?: any;
  disableLegacyMigration?: boolean;
  force?: boolean;
}

export interface DatabaseStoreInitResult {
  initialized: boolean;
  sqlitePath: string;
  migrated: boolean;
}

export interface CourseFilter {
  codes?: string[];
  search?: string;
  majorId?: string;
  limit?: number;
  offset?: number;
  fields?: string[];
}

export class SupabaseSyncAdapter {
  constructor(options?: {
    supabaseClient?: any;
    url?: string;
    serviceRoleKey?: string;
  });
  isConfigured(): boolean;
  getClient(): any;
  fetchCourses(
    filter?: CourseFilter & { majorCourseCodes?: string[] },
  ): Promise<any[] | null>;
  batchUpsertCatalog(
    catalog: any[],
    batchSize?: number,
  ): Promise<{
    success: boolean;
    coursesCount?: number;
    sectionsCount?: number;
    blocksCount?: number;
    message?: string;
  }>;
  pruneExpiredSharedSchedules(nowIso?: string): Promise<number>;
}

export class CourseRepository {
  constructor(deps?: {
    majorRepository?: MajorRepository;
    supabaseAdapter?: SupabaseSyncAdapter;
    calendarSyncRepository?: CalendarAndSyncRepository;
  });
  getCourses(filter?: CourseFilter): Promise<any[]>;
  getCourseByCode(code: string): Promise<any>;
  upsertCatalogCourses(catalog: any[]): Promise<{
    insertedCourses: number;
    insertedSections: number;
    insertedBlocks: number;
    totalCourses: number;
    totalSections: number;
    totalBlocks: number;
  }>;
}

export class MajorRepository {
  getMajors(): any[];
  getMajorById(majorId: string): any;
  upsertMajor(major: any): any;
  saveMajorCohortPlan(majorId: string, cohortYear: string, planData: any): any;
  getMajorCohortPlan(majorId: string, cohortYear: string): any;
}

export class StudentRepository {
  constructor(deps: {
    encryptPayload: (data: any) => string;
    decryptPayload: (encrypted: string) => string | null;
  });
  saveStudentRecord(studentId: string, data: any): any;
  getStudentRecord(studentId: string): any;
}

export class SecurityStateRepository {
  revokeToken(signature: string, expiresAt: number): void;
  isTokenRevoked(signature: string): boolean;
  getRevokedTokens(): Array<{ signature: string; expires_at: number }>;
  getLockout(studentId: string): {
    studentId: string;
    attempts: number;
    firstAttemptAt: number;
    lockedUntil: number;
  } | null;
  setLockout(studentId: string, lockoutData: any): void;
  saveAccountLockout(
    studentId: string,
    attempts: number,
    firstAttemptAt: number,
    lockedUntil: number,
  ): void;
  getAccountLockouts(): Array<{
    student_id: string;
    attempts: number;
    first_attempt_at: number;
    locked_until: number;
  }>;
  clearLockout(studentId: string): void;
  deleteAccountLockout(studentId: string): void;
  pruneExpiredSecurityState(): void;
}

export class TrackedSeatRepository {
  saveTrackedSeats(studentId: string, seats?: any[]): void;
  getTrackedSeats(studentId: string): Array<{
    courseCode: string;
    sec: string;
    courseName: string | null;
    createdAt: string;
  }>;
  removeTrackedSeat(
    studentId: string,
    courseCode: string,
    secNumber: string,
  ): void;
}

export class CalendarAndSyncRepository {
  acquireSyncLock(): boolean;
  releaseSyncLock(): void;
  isSyncActive(): boolean;
  getSyncStatus(): any;
  updateSyncStatus(update?: any): any;
  saveAcademicCalendar(calendarData: any): boolean;
  getAcademicCalendar(): any;
}

export function initDatabaseStore(
  options?: DatabaseStoreInitOptions,
): Promise<DatabaseStoreInitResult>;
export function closeDatabaseStore(): void;
export function ensureStoreInitializedSync(): any;
export function getRepositories(): {
  courseRepository: CourseRepository;
  majorRepository: MajorRepository;
  studentRepository: StudentRepository;
  securityStateRepository: SecurityStateRepository;
  trackedSeatRepository: TrackedSeatRepository;
  calendarSyncRepository: CalendarAndSyncRepository;
  supabaseAdapter: SupabaseSyncAdapter;
};
export function getSupabaseAdapter(): SupabaseSyncAdapter;
