import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
  configureSqlite,
  getActiveSqliteConfig,
  getSqliteDb,
  closeSqlite,
  sqliteUpsertCoursesBatch,
  sqliteGetCourseTotals,
  sqliteUpsertMajor,
  sqliteUpsertCohortPlan,
} from "../sqliteDb.js";
import { CourseRepository } from "./CourseRepository.js";
import { MajorRepository } from "./MajorRepository.js";
import { StudentRepository } from "./StudentRepository.js";
import { SecurityStateRepository } from "./SecurityStateRepository.js";
import { TrackedSeatRepository } from "./TrackedSeatRepository.js";
import { CalendarAndSyncRepository } from "./CalendarAndSyncRepository.js";
import { SupabaseSyncAdapter } from "./SupabaseSyncAdapter.js";

export {
  CourseRepository,
  MajorRepository,
  StudentRepository,
  SecurityStateRepository,
  TrackedSeatRepository,
  CalendarAndSyncRepository,
  SupabaseSyncAdapter,
};

const require = createRequire(import.meta.url);

let storeState = {
  initialized: false,
  sqlitePath: null,
  repositories: null,
  supabaseAdapter: null,
};
const inFlightInitPromises = new Map();

function isSqliteCatalogAndUsersEmpty(db) {
  const counts =
    (db.prepare("SELECT count(1) FROM courses").pluck().get() || 0) +
    (db.prepare("SELECT count(1) FROM majors").pluck().get() || 0) +
    (db.prepare("SELECT count(1) FROM students").pluck().get() || 0) +
    (db.prepare("SELECT count(1) FROM cohort_plans").pluck().get() || 0);
  return counts === 0;
}

function isLegacyCorruptedMajor(id, m) {
  if (!m) return true;
  const normId = String(id || m.id || "").toLowerCase();
  if (
    !m.cohortYear ||
    m.cohortYear === "m.m." ||
    ["cse", "swe", "cs", "ee"].includes(normId) ||
    normId.includes("هندسة-أنظمة-الحاسوب_") ||
    normId === "الذكاء-الاصطناعي_2024" ||
    !Array.isArray(m.courses) ||
    m.courses.length < 10
  ) {
    return true;
  }
  const isCse =
    normId.includes("cse") ||
    m.name?.includes("أنظمة الحاسوب") ||
    m.name?.includes("هندسة الحاسوب");
  const hasCircuits = m.courses.some((c) => (c.id || c.code) === "12110236");
  return !isCse && hasCircuits;
}

function isLegacyCorruptedStudent(id, s) {
  if (!s || typeof s !== "object") return true;
  if (id === "m.m.hadrob") return true;
  return Boolean(
    !s.isLiveEdugate ||
    s.studentName === "طالب تجريبي" ||
    s.studentName === "رقم الطالب :" ||
    s.studentName?.includes("رقم الطالب") ||
    s.cohortYear === "m.m." ||
    (Array.isArray(s.passedCourseIds) &&
      s.passedCourseIds.length <= 2 &&
      Array.isArray(s.semesters) &&
      s.semesters.length > 3),
  );
}

function migrateLegacyJsonIfNeeded({
  dataDir,
  legacyJsonPath,
  disableLegacyMigration,
  decryptPayload,
  studentRepository,
  calendarSyncRepository,
}) {
  if (disableLegacyMigration) return false;
  const db = getSqliteDb();
  if (!isSqliteCatalogAndUsersEmpty(db)) return false;

  const jsonPath = legacyJsonPath || join(dataDir, "db.json");
  if (!existsSync(jsonPath)) return false;

  try {
    const raw = readFileSync(jsonPath, "utf8");
    if (!raw.trim()) return false;
    const loaded = JSON.parse(raw);

    if (loaded.courses && typeof loaded.courses === "object") {
      const courseList = Object.values(loaded.courses).filter(
        (c) => c && c.code,
      );
      if (courseList.length > 0) {
        sqliteUpsertCoursesBatch(courseList);
      }
    }

    if (loaded.majors && typeof loaded.majors === "object") {
      for (const [id, m] of Object.entries(loaded.majors)) {
        if (!isLegacyCorruptedMajor(id, m)) {
          sqliteUpsertMajor({ ...m, id: String(m.id || id).toLowerCase() });
        }
      }
    }

    if (loaded.cohortPlans && typeof loaded.cohortPlans === "object") {
      for (const [key, plan] of Object.entries(loaded.cohortPlans)) {
        if (
          plan &&
          plan.majorId &&
          plan.cohortYear &&
          !key.includes("هندسة-أنظمة-الحاسوب_") &&
          Array.isArray(plan.courses) &&
          plan.courses.length >= 10
        ) {
          sqliteUpsertCohortPlan(plan.majorId, plan.cohortYear, plan);
        }
      }
    }

    let restoredStudents = {};
    if (loaded.students_encrypted) {
      try {
        const decrypted = decryptPayload(loaded.students_encrypted);
        restoredStudents = decrypted ? JSON.parse(decrypted) : {};
      } catch {
        restoredStudents = {};
      }
    } else if (loaded.students && typeof loaded.students === "object") {
      restoredStudents = loaded.students;
    }

    for (const [id, student] of Object.entries(restoredStudents)) {
      if (!isLegacyCorruptedStudent(id, student)) {
        studentRepository.saveStudentRecord(id, student);
      }
    }

    const totals = sqliteGetCourseTotals();
    const syncUpdate = {
      ...(loaded.syncStatus || {}),
      totalCourses: totals.totalCourses,
      totalSections: totals.totalSections,
      totalBlocks: totals.totalBlocks,
    };

    const lastSyncFile = join(dirname(dataDir), "last_sync.txt");
    if (!syncUpdate.lastSyncTime && existsSync(lastSyncFile)) {
      try {
        const content = readFileSync(lastSyncFile, "utf8").trim();
        if (content) {
          syncUpdate.lastSyncTime = new Date(content).toISOString();
          syncUpdate.lastSyncStatus = "success";
        }
      } catch {
        // Ignore legacy file read error
      }
    }

    calendarSyncRepository.updateSyncStatus(syncUpdate);
    return true;
  } catch (err) {
    console.warn("⚠️ Legacy db.json migration skipped:", err.message);
    return false;
  }
}

function buildContainer(vault, options = {}, config) {
  const supabaseAdapter = new SupabaseSyncAdapter({
    supabaseClient: options.supabaseClient,
    url: options.url,
    serviceRoleKey: options.serviceRoleKey,
  });
  const majorRepository = new MajorRepository();
  const calendarSyncRepository = new CalendarAndSyncRepository();
  const courseRepository = new CourseRepository({
    majorRepository,
    supabaseAdapter,
    calendarSyncRepository,
  });
  const studentRepository = new StudentRepository({
    encryptPayload: vault.encryptPayload,
    decryptPayload: vault.decryptPayload,
  });
  const securityStateRepository = new SecurityStateRepository();
  const trackedSeatRepository = new TrackedSeatRepository();

  const migrated = migrateLegacyJsonIfNeeded({
    dataDir: config.dataDir,
    legacyJsonPath: options.legacyJsonPath,
    disableLegacyMigration: Boolean(options.disableLegacyMigration),
    decryptPayload: vault.decryptPayload,
    studentRepository,
    calendarSyncRepository,
  });

  storeState = {
    initialized: true,
    sqlitePath: config.sqlitePath,
    supabaseAdapter,
    repositories: {
      courseRepository,
      majorRepository,
      studentRepository,
      securityStateRepository,
      trackedSeatRepository,
      calendarSyncRepository,
      supabaseAdapter,
    },
  };

  return { migrated };
}

/**
 * Explicitly and idempotently initializes SQLite WAL, repositories, and optional Supabase adapter.
 * Safe to call repeatedly with different `dataDir`/`sqlitePath` in isolated tests.
 */
export async function initDatabaseStore(options = {}) {
  const hasExplicitPath =
    options.dataDir !== undefined || options.sqlitePath !== undefined;
  const config = hasExplicitPath
    ? configureSqlite({
        dataDir: options.dataDir,
        sqlitePath: options.sqlitePath,
        force: Boolean(options.force),
      })
    : options.force
      ? configureSqlite({ force: true })
      : getActiveSqliteConfig();

  if (options.force || storeState.sqlitePath !== config.sqlitePath) {
    storeState.initialized = false;
  }

  if (
    !options.force &&
    options.supabaseClient === undefined &&
    inFlightInitPromises.has(config.sqlitePath)
  ) {
    return inFlightInitPromises.get(config.sqlitePath);
  }

  if (
    storeState.initialized &&
    storeState.sqlitePath === config.sqlitePath &&
    !options.force &&
    options.supabaseClient === undefined
  ) {
    return {
      initialized: true,
      sqlitePath: config.sqlitePath,
      migrated: false,
    };
  }

  const initPromise = (async () => {
    getSqliteDb();
    const vault = await import("../services/securityVault.js");
    const { migrated } = buildContainer(vault, options, config);

    return {
      initialized: true,
      sqlitePath: config.sqlitePath,
      migrated,
    };
  })();

  inFlightInitPromises.set(config.sqlitePath, initPromise);
  try {
    return await initPromise;
  } finally {
    if (inFlightInitPromises.get(config.sqlitePath) === initPromise) {
      inFlightInitPromises.delete(config.sqlitePath);
    }
  }
}

/**
 * Lazy synchronous fallback initializer invoked only on first repository/db call
 * when an external caller did not explicitly await `initDatabaseStore()`.
 * Never executes at module import time.
 */
export function ensureStoreInitializedSync() {
  const config = getActiveSqliteConfig();
  if (storeState.initialized && storeState.sqlitePath === config.sqlitePath) {
    return storeState;
  }

  getSqliteDb();
  const vault = require("../services/securityVault.js");
  buildContainer(vault, {}, config);
  return storeState;
}

/**
 * Cleanly closes SQLite WAL and resets repository container state.
 */
export function closeDatabaseStore() {
  inFlightInitPromises.clear();
  closeSqlite();
  storeState = {
    initialized: false,
    sqlitePath: null,
    repositories: null,
    supabaseAdapter: null,
  };
}

export function getRepositories() {
  ensureStoreInitializedSync();
  return storeState.repositories;
}

export function getSupabaseAdapter() {
  ensureStoreInitializedSync();
  return storeState.supabaseAdapter;
}
