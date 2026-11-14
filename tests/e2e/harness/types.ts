import type { Browser, BrowserContext, Page, Route } from "playwright";

export type E2ETier = 1 | 2 | 3 | 4 | "smoke";

export type E2EFeatureId =
  | "F1"
  | "F2"
  | "F3"
  | "F4"
  | "F5"
  | "F6"
  | "F7"
  | "F8"
  | "F9"
  | "F10"
  | "P1"
  | "J1";

export interface ViewportPreset {
  width: number;
  height: number;
  isMobile?: boolean;
  hasTouch?: boolean;
}

export const DESKTOP_VIEWPORT: ViewportPreset = {
  width: 1440,
  height: 900,
  isMobile: false,
  hasTouch: false,
};

export const MOBILE_VIEWPORT: ViewportPreset = {
  width: 390,
  height: 844,
  isMobile: true,
  hasTouch: true,
};

export interface AppErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
  unexpectedExternalRequests: string[];
  blockedExternalRequests: string[];
  failedLocalApiRequests: Array<{ url: string; status: number }>;
}

export interface AssertNoAppErrorsOptions {
  allowedStatuses?: number[];
  allowConsoleErrorPatterns?: RegExp[];
  failOnLocalApiErrors?: boolean;
}

export interface SupabaseMockConfig {
  insertResponse?: unknown;
  rpcResponses?: Record<string, unknown>;
  status?: number;
}

export interface NetworkGuardMocks {
  ptuk?: (route: Route, url: URL) => Promise<void> | void;
  supabase?:
    SupabaseMockConfig | ((route: Route, url: URL) => Promise<void> | void);
  allowAnalytics?: boolean;
}

export interface NetworkGuardStats {
  blockedExternalRequests: string[];
  unexpectedExternalRequests: string[];
}

export interface SeedScheduleEntry {
  courseId?: string;
  day?: string;
  days: string[];
  startTime: string;
  endTime: string;
  section?: string;
  instructor?: string;
  room?: string;
  location?: string;
  isOnline?: boolean;
}

export interface BrowserSeedState {
  completedCourses?: string[];
  plannedCourses?: Record<string, string>;
  weeklySchedule?: Record<string, Record<string, SeedScheduleEntry>>;
  courseGrades?: Record<string, number>;
  failedCourseIds?: string[];
  selectedElectivesMap?: Record<string, string>;
  planStartSemester?: string;
  planEndSemester?: string;
  hidePastSemesters?: boolean;
  darkMode?: boolean;
  selectedPlanningSemester?: string;
  studentProfile?: Record<string, unknown>;
  studentToken?: string;
  activeMajorId?: string;
  activeMajorName?: string;
  theme?: string;
  language?: "ar" | "en";
  privacyMask?: boolean;
  lockedSemesters?: string[];
  registrationPlansBySemester?: Record<string, unknown>;
  extraLocalStorage?: Record<string, string>;
  extraSessionStorage?: Record<string, string>;
}

export interface IsolatedPageSession {
  context: BrowserContext;
  page: Page;
  errors: AppErrorCollector;
  assertNoAppErrors(options?: AssertNoAppErrorsOptions): void;
  close(): Promise<void>;
}

export interface SeedBlock {
  days: string[];
  start: number;
  end: number;
  rawTime?: string;
  isOnline?: boolean;
}

export interface SeedSection {
  sec: string;
  instructor?: string;
  room?: string;
  building?: string;
  campus?: string;
  status?: string;
  gender?: string;
  isOnline?: boolean;
  capacity?: number | null;
  registered?: number | null;
  blocks: SeedBlock[];
}

export interface SeedCourse {
  id: string;
  code: string;
  name: string;
  type?: string;
  category?: string;
  credits?: number;
  prerequisites?: string[];
  coPrerequisites?: string[];
  semester?: string;
  recommendedSemester?: string;
  seasonal?: "first" | "second" | "both" | "summer";
  sections: SeedSection[];
}

export interface SeedMajorCourse {
  id: string;
  code?: string;
  name: string;
  credits: number;
  category: string;
  prerequisites: string[];
  coPrerequisites?: string[];
  semester?: string;
  recommendedSemester?: string;
  seasonal?: "first" | "second" | "both" | "summer";
}

export interface SeedMajor {
  id: string;
  code: string;
  name: string;
  cohortYear: string;
  displayName?: string;
  college?: string;
  degree?: string;
  totalCredits: number;
  categoryRequirements: Record<string, number>;
  description?: string;
  courses: SeedMajorCourse[];
}

export interface IsolatedBackendOptions {
  seedCourses?: SeedCourse[];
  seedMajors?: SeedMajor[];
  envOverrides?: Record<string, string>;
}

export interface IsolatedBackendHandle {
  apiBaseUrl: string;
  port: number;
  tempDir: string;
  dataDir: string;
  adminApiKey: string;
  syncApiKey: string;
  sessionSecret: string;
  close(): Promise<void>;
}

export interface IsolatedViteOptions {
  apiBaseUrl: string;
  envDir: string;
}

export interface IsolatedViteHandle {
  appBaseUrl: string;
  port: number;
  close(): Promise<void>;
}

export interface CreateIsolatedContextOptions {
  viewport?: ViewportPreset;
  isMobile?: boolean;
  hasTouch?: boolean;
  mocks?: NetworkGuardMocks;
}

export interface CreateIsolatedTestEnvOptions {
  headed?: boolean;
  backend?: IsolatedBackendOptions;
}

export interface IsolatedTestEnv {
  apiBaseUrl: string;
  appBaseUrl: string;
  tempDir: string;
  dataDir: string;
  adminApiKey: string;
  syncApiKey: string;
  browser: Browser;
  newPage(options?: CreateIsolatedContextOptions): Promise<IsolatedPageSession>;
  teardown(): Promise<void>;
}

export interface E2ETestCase {
  id: string;
  tier: E2ETier;
  feature: E2EFeatureId;
  title: string;
  tags?: string[];
  run(env: IsolatedTestEnv): Promise<void>;
}

export interface E2ETestRegistry {
  register(testCase: E2ETestCase): void;
}

export interface E2ERunnerOptions {
  tier?: E2ETier | "all";
  filter?: string;
  headed?: boolean;
  json?: boolean;
}

export interface E2ETestResult {
  id: string;
  tier: E2ETier;
  feature: E2EFeatureId;
  title: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

export interface E2ETierSummary {
  tier: E2ETier;
  total: number;
  passed: number;
  failed: number;
}

export interface E2ERunSummary {
  total: number;
  passed: number;
  failed: number;
  durationMs: number;
  tiers: E2ETierSummary[];
  results: E2ETestResult[];
}
