import { createClient } from "@supabase/supabase-js";
import { optimizeSqliteDb } from "./sqliteDb.js";
import {
  initDatabaseStore as repoInitDatabaseStore,
  closeDatabaseStore as repoCloseDatabaseStore,
  getRepositories,
  getSupabaseAdapter,
} from "./repositories/index.js";

function createDefaultSupabaseClient() {
  if (
    process.env.NODE_ENV === "test" &&
    process.env.ALLOW_REMOTE_SUPABASE_IN_TEST !== "true"
  ) {
    return null;
  }
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !supabaseKey) return null;
  try {
    return createClient(supabaseUrl, supabaseKey);
  } catch (err) {
    console.warn("⚠️ Could not initialize Supabase client:", err.message);
    return null;
  }
}

let supabase = createDefaultSupabaseClient();

/**
 * Explicitly and idempotently initializes the SQLite-WAL persistence store and repositories.
 * Zero import-time disk or SQLite side effects occur until this (or a db method) is called.
 */
export async function initDatabaseStore(options = {}) {
  const result = await repoInitDatabaseStore(options);
  supabase = getSupabaseAdapter().getClient();
  return result;
}

/**
 * Cleanly checkpoints WAL and closes the SQLite connection.
 */
export function closeDatabaseStore() {
  repoCloseDatabaseStore();
}

export function acquireSyncLock() {
  return getRepositories().calendarSyncRepository.acquireSyncLock();
}

export function releaseSyncLock() {
  return getRepositories().calendarSyncRepository.releaseSyncLock();
}

export function isSyncActive() {
  return getRepositories().calendarSyncRepository.isSyncActive();
}

/**
 * Checkpoints SQLite WAL cleanly without rewriting legacy db.json on normal mutations.
 */
export function persistStateSync() {
  return optimizeSqliteDb();
}

/**
 * Legacy compatibility hook. Repositories persist directly to SQLite per operation.
 */
export function persistState() {
  // All repository mutations write directly to SQLite WAL synchronously.
}

/**
 * Returns courses formatted for UI and schedule engine with consistent SQLite/Supabase filtering.
 */
export async function getCourses(filter = {}) {
  return getRepositories().courseRepository.getCourses(filter);
}

/**
 * Returns a single course by its normalized code.
 */
export async function getCourseByCode(code) {
  return getRepositories().courseRepository.getCourseByCode(code);
}

/**
 * Upserts catalog courses atomically into SQLite and updates persisted full-catalog totals.
 */
export async function upsertCatalogCourses(catalog) {
  return getRepositories().courseRepository.upsertCatalogCourses(catalog);
}

/**
 * Lists all valid university majors.
 */
export function getMajors() {
  return getRepositories().majorRepository.getMajors();
}

/**
 * Gets full major details and curriculum by id, code, or name.
 */
export function getMajorById(majorId) {
  return getRepositories().majorRepository.getMajorById(majorId);
}

/**
 * Updates or inserts a major curriculum.
 */
export function upsertMajor(major) {
  return getRepositories().majorRepository.upsertMajor(major);
}

/**
 * Reads current sync status from SQLite.
 */
export function getSyncStatus() {
  return getRepositories().calendarSyncRepository.getSyncStatus();
}

/**
 * Updates sync status in SQLite.
 */
export function updateSyncStatus(update) {
  return getRepositories().calendarSyncRepository.updateSyncStatus(update);
}

/**
 * Encrypts and persists a single student's record in SQLite.
 */
export function saveStudentRecord(studentId, data) {
  return getRepositories().studentRepository.saveStudentRecord(studentId, data);
}

/**
 * Reads and decrypts a single student's record from SQLite.
 */
export function getStudentRecord(studentId) {
  return getRepositories().studentRepository.getStudentRecord(studentId);
}

/**
 * Saves a major's curriculum plan for a specific student cohort year.
 */
export function saveMajorCohortPlan(majorId, cohortYear, planData) {
  return getRepositories().majorRepository.saveMajorCohortPlan(
    majorId,
    cohortYear,
    planData,
  );
}

/**
 * Gets a major's curriculum plan for a specific cohort year (falls back to major curriculum).
 */
export function getMajorCohortPlan(majorId, cohortYear) {
  return getRepositories().majorRepository.getMajorCohortPlan(
    majorId,
    cohortYear,
  );
}

/**
 * Batch upserts catalog courses, sections, and blocks into Supabase with atomic RPC and retry fallback.
 */
export async function batchUpsertToSupabase(catalog, batchSize = 500) {
  return getRepositories().supabaseAdapter.batchUpsertCatalog(
    catalog,
    batchSize,
  );
}

/**
 * Saves Academic Calendar payload to SQLite.
 */
export function saveAcademicCalendar(calendarData) {
  return getRepositories().calendarSyncRepository.saveAcademicCalendar(
    calendarData,
  );
}

/**
 * Gets Academic Calendar from SQLite (or deep-cloned fallback) without sharing mutable references.
 */
export function getAcademicCalendar() {
  return getRepositories().calendarSyncRepository.getAcademicCalendar();
}

export { supabase };
