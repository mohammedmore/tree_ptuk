import { normalizeDayKey } from "../core/scheduleTimeParser";
import {
  CAMPUS_TRANSIT_MINUTES,
  CampusTransitPolicy,
  ConflictDetector,
  ConflictExplainer,
  DAY_NAMES_MAP,
  KNOWN_DAYS,
  ScheduleCspSolver,
  ScheduleDiversifier,
  ScheduleScorer,
  type CatalogCourse,
  type CatalogScheduleFilters,
  type CatalogSection,
  type CommuterTimeRange,
  type ConflictAutoFix,
  type ConflictExplanation,
  type GeneratedScheduleCourse,
  type MeetingOption,
  type MeetingStats,
  type NormalizedBlock,
  type OnlineCheckInput,
  type ScheduleBlock,
  type ScheduleQualityIndex,
  type ScheduleStats,
  type SolvedSchedule,
  type SolverConstraints,
  type SolverCourse,
} from "./solver";

export {
  KNOWN_DAYS,
  DAY_NAMES_MAP,
  CAMPUS_TRANSIT_MINUTES,
  CampusTransitPolicy,
  ConflictDetector,
  ScheduleScorer,
  ScheduleDiversifier,
  ScheduleCspSolver,
  ConflictExplainer,
  normalizeDayKey,
};

export type {
  MeetingOption,
  ScheduleBlock,
  CatalogSection,
  CatalogCourse,
  GeneratedScheduleCourse,
  SolverCourse,
  SolverConstraints,
  CommuterTimeRange,
  CatalogScheduleFilters,
  ScheduleStats,
  MeetingStats,
  SolvedSchedule,
  ConflictAutoFix,
  ConflictExplanation,
  ScheduleQualityIndex,
  NormalizedBlock,
  OnlineCheckInput,
};

const defaultTransitPolicy = new CampusTransitPolicy();
const defaultDetector = new ConflictDetector(defaultTransitPolicy);
const defaultScorer = new ScheduleScorer(defaultDetector);
const defaultDiversifier = new ScheduleDiversifier();
const defaultSolver = new ScheduleCspSolver(
  defaultDetector,
  defaultScorer,
  defaultDiversifier,
);
const defaultExplainer = new ConflictExplainer(defaultDetector);

/**
 * Maps canonical day keys or aliases back to display-ready Arabic day names.
 */
export function dayKeyToName(value: unknown): string {
  const key = normalizeDayKey(value);
  if (!key) return String(value ?? "");
  return DAY_NAMES_MAP[key] ?? String(value ?? "");
}

/**
 * Determines whether a section or block represents an asynchronous / online class.
 */
export function isOnlineComponent(sectionOrBlock?: OnlineCheckInput): boolean {
  return defaultDetector.isOnlineComponent(sectionOrBlock);
}

/**
 * Detects whether a section has unannounced / TBA timing (Item 148).
 */
export function isTbaSection(section?: CatalogSection): boolean {
  return defaultDetector.isTbaSection(section);
}

/**
 * Returns true when any block in the proposed section overlaps an assigned
 * section on at least one shared day, or violates inter-campus transit buffers.
 */
export function hasConflict(
  schedule: Array<{ section: CatalogSection } | CatalogSection>,
  newSection: CatalogSection,
): boolean {
  return defaultDetector.hasConflict(schedule, newSection);
}

/**
 * Generates conflict-free combinations choosing one section from each course.
 * Uses CSP Forward Checking (MRV heuristic) with non-meeting course pass-through.
 */
export function generateAllSchedules(
  courses: CatalogCourse[] = [],
  filters: CatalogScheduleFilters = {},
): GeneratedScheduleCourse[][] {
  return defaultSolver.generate(courses, filters);
}

/**
 * Item 50: Selects a diverse subset of schedules.
 */
export function selectDiverseSchedules(
  schedules: GeneratedScheduleCourse[][],
  maxResults = 20,
  minDifferenceRatio = 0.35,
): GeneratedScheduleCourse[][] {
  return defaultDiversifier.selectDiverseSchedules(
    schedules,
    maxResults,
    minDifferenceRatio,
  );
}

export function getBlockStats(
  schedule: Array<
    GeneratedScheduleCourse | CatalogSection | { section: CatalogSection }
  >,
): ScheduleStats {
  return defaultScorer.getBlockStats(schedule);
}

/**
 * Calculates Schedule Quality Index (Item 52).
 */
export function calculateScheduleQuality(
  schedule: Array<
    GeneratedScheduleCourse | CatalogSection | { section: CatalogSection }
  >,
): ScheduleQualityIndex {
  return defaultScorer.calculateScheduleQuality(schedule);
}

/**
 * Computes summary values for either block-based generated schedules or
 * legacy flat meeting entries.
 */
export function getStats(
  schedule:
    | GeneratedScheduleCourse[]
    | MeetingOption[]
    | Record<string, MeetingOption> = [],
): ScheduleStats | MeetingStats {
  return defaultScorer.getStats(schedule);
}

/**
 * Backtracking search across the legacy meeting-option shape.
 */
export function solveSchedule(
  courses: SolverCourse[],
  constraints: SolverConstraints = {},
): {
  schedules: SolvedSchedule[];
  exploredNodes: number;
  truncated: boolean;
} {
  return defaultSolver.solveLegacy(courses, constraints);
}

/**
 * Explains why schedule combinations could not be formed and returns actionable auto-fixes.
 */
export function explainScheduleConflicts(
  courses: CatalogCourse[] = [],
  filters: CatalogScheduleFilters = {},
): ConflictExplanation {
  return defaultExplainer.explain(courses, filters);
}
