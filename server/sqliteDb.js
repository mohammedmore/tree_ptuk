import Database from "better-sqlite3";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = join(__dirname, "..", "data");

export const ALLOWED_COURSE_FIELDS = new Set([
  "code",
  "name",
  "type",
  "sections",
  "credits",
  "category",
  "commonName",
  "recommendedSemester",
]);

let configuredDataDir = process.env.PLANNER_DATA_DIR
  ? process.env.PLANNER_DATA_DIR.trim()
  : DEFAULT_DATA_DIR;
let configuredSqliteFile = process.env.SQLITE_DB_PATH
  ? process.env.SQLITE_DB_PATH.trim()
  : join(configuredDataDir, "planner.sqlite");

let sqliteInstance = null;

function resolvePaths(options = {}) {
  const dataDir =
    options.dataDir !== undefined && options.dataDir !== null
      ? String(options.dataDir)
      : options.sqlitePath
        ? dirname(String(options.sqlitePath))
        : process.env.PLANNER_DATA_DIR
          ? process.env.PLANNER_DATA_DIR.trim()
          : DEFAULT_DATA_DIR;

  const sqlitePath =
    options.sqlitePath !== undefined && options.sqlitePath !== null
      ? String(options.sqlitePath)
      : options.dataDir !== undefined && options.dataDir !== null
        ? join(dataDir, "planner.sqlite")
        : process.env.SQLITE_DB_PATH
          ? process.env.SQLITE_DB_PATH.trim()
          : join(dataDir, "planner.sqlite");

  return { dataDir, sqlitePath };
}

/**
 * Configures the SQLite database file path without touching disk at import time.
 * If an existing connection is open to a different path (or force=true), cleanly closes it first.
 */
export function configureSqlite(options = {}) {
  const { dataDir, sqlitePath } = resolvePaths(options);
  const pathChanged = sqlitePath !== configuredSqliteFile;

  if (sqliteInstance && (pathChanged || options.force)) {
    closeSqlite();
  }

  configuredDataDir = dataDir;
  configuredSqliteFile = sqlitePath;

  return {
    dataDir: configuredDataDir,
    sqlitePath: configuredSqliteFile,
  };
}

/**
 * Returns the currently configured SQLite paths.
 */
export function getActiveSqliteConfig() {
  return {
    dataDir: configuredDataDir,
    sqlitePath: configuredSqliteFile,
  };
}

/**
 * Cleanly checkpoints WAL and closes the active SQLite connection.
 */
export function closeSqlite() {
  if (!sqliteInstance) return;
  try {
    sqliteInstance.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    // Ignore checkpoint errors during teardown
  }
  try {
    sqliteInstance.close();
  } catch {
    // Ignore close errors during teardown
  }
  sqliteInstance = null;
}

export const closeSqliteDb = closeSqlite;

/**
 * Lazily opens SQLite in WAL mode, creating the parent directory on first DB access.
 */
export function getSqliteDb() {
  if (sqliteInstance) return sqliteInstance;

  const dbDir = dirname(configuredSqliteFile);
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }

  sqliteInstance = new Database(configuredSqliteFile);
  // High-performance WAL mode and normal synchronous for resilient concurrency
  sqliteInstance.pragma("journal_mode = WAL");
  sqliteInstance.pragma("synchronous = NORMAL");
  sqliteInstance.pragma("foreign_keys = ON");
  sqliteInstance.pragma("busy_timeout = 5000");

  initTables(sqliteInstance);
  return sqliteInstance;
}

function initTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS courses (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sections (
      course_code TEXT NOT NULL,
      sec_number TEXT NOT NULL,
      instructor TEXT,
      room TEXT,
      building TEXT,
      status TEXT,
      gender TEXT,
      blocks_json TEXT NOT NULL,
      PRIMARY KEY (course_code, sec_number),
      FOREIGN KEY (course_code) REFERENCES courses(code) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS majors (
      id TEXT PRIMARY KEY,
      code TEXT,
      name TEXT NOT NULL,
      cohort_year TEXT,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cohort_plans (
      key TEXT PRIMARY KEY,
      major_id TEXT NOT NULL,
      cohort_year TEXT NOT NULL,
      plan_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      student_id TEXT PRIMARY KEY,
      encrypted_payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_status (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      last_sync_time TEXT,
      last_sync_status TEXT,
      total_courses INTEGER DEFAULT 0,
      total_sections INTEGER DEFAULT 0,
      total_blocks INTEGER DEFAULT 0,
      duration_seconds REAL DEFAULT 0,
      last_error_message TEXT,
      next_scheduled_sync TEXT,
      sync_interval_cron TEXT DEFAULT '*/30 * * * *'
    );

    CREATE TABLE IF NOT EXISTS academic_calendar (
      id TEXT PRIMARY KEY,
      academic_year TEXT NOT NULL,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      signature TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      revoked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_lockouts (
      student_id TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      first_attempt_at INTEGER NOT NULL,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_tracked_seats (
      student_id TEXT NOT NULL,
      course_code TEXT NOT NULL,
      sec_number TEXT NOT NULL,
      course_name TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (student_id, course_code, sec_number)
    );

    CREATE INDEX IF NOT EXISTS idx_tracked_seats_student ON student_tracked_seats(student_id);
    CREATE INDEX IF NOT EXISTS idx_sections_course ON sections(course_code);
    CREATE INDEX IF NOT EXISTS idx_sections_course_sec ON sections(course_code, sec_number);
    CREATE INDEX IF NOT EXISTS idx_sections_instructor ON sections(instructor);
    CREATE INDEX IF NOT EXISTS idx_sections_status ON sections(status);
    CREATE INDEX IF NOT EXISTS idx_courses_name ON courses(name);
    CREATE INDEX IF NOT EXISTS idx_majors_cohort ON majors(cohort_year);
    CREATE INDEX IF NOT EXISTS idx_cohort_plans_major_year ON cohort_plans(major_id, cohort_year);
    CREATE INDEX IF NOT EXISTS idx_revoked_tokens_exp ON revoked_tokens(expires_at);
    CREATE INDEX IF NOT EXISTS idx_account_lockouts_locked ON account_lockouts(locked_until);
  `);

  // Idempotent schema migration: ensure sections.gender exists on pre-existing databases
  const sectionCols = db.prepare("PRAGMA table_info(sections)").all();
  if (!sectionCols.some((col) => col.name === "gender")) {
    db.exec("ALTER TABLE sections ADD COLUMN gender TEXT");
  }

  const row = db.prepare("SELECT id FROM sync_status WHERE id = 1").get();
  if (!row) {
    db.prepare(
      `
      INSERT INTO sync_status (id, last_sync_status, sync_interval_cron)
      VALUES (1, 'idle', '*/30 * * * *')
    `,
    ).run();
  }
}

/**
 * Projects a course object strictly onto whitelisted fields.
 */
export function projectCourseFields(course, fields) {
  if (!Array.isArray(fields) || fields.length === 0) return course;
  const projected = {};
  for (const rawField of fields) {
    const field = String(rawField).trim();
    if (!ALLOWED_COURSE_FIELDS.has(field)) continue;
    if (Object.hasOwn(course, field) && course[field] !== undefined) {
      projected[field] = course[field];
    } else if (field === "sections") {
      projected.sections = [];
    }
  }
  return projected;
}

/**
 * Upserts a batch of courses and their sections into SQLite within an atomic transaction.
 * - If c.sections === undefined: metadata-only update, preserving existing sections.
 * - If Array.isArray(c.sections): replaces sections authoritatively (including sections: [] deleting stale rows).
 */
export function sqliteUpsertCoursesBatch(courses) {
  if (!Array.isArray(courses) || courses.length === 0) return;
  const db = getSqliteDb();

  const selectExistingCourse = db.prepare(
    "SELECT data_json FROM courses WHERE code = ?",
  );
  const insertCourse = db.prepare(`
    INSERT INTO courses (code, name, type, data_json, updated_at)
    VALUES (@code, @name, @type, @data_json, @updated_at)
    ON CONFLICT(code) DO UPDATE SET
      name = excluded.name,
      type = excluded.type,
      data_json = excluded.data_json,
      updated_at = excluded.updated_at
  `);

  const deleteSections = db.prepare(
    `DELETE FROM sections WHERE course_code = ?`,
  );
  const insertSection = db.prepare(`
    INSERT INTO sections (course_code, sec_number, instructor, room, building, status, gender, blocks_json)
    VALUES (@course_code, @sec_number, @instructor, @room, @building, @status, @gender, @blocks_json)
    ON CONFLICT(course_code, sec_number) DO UPDATE SET
      instructor = excluded.instructor,
      room = excluded.room,
      building = excluded.building,
      status = excluded.status,
      gender = excluded.gender,
      blocks_json = excluded.blocks_json
  `);

  const transaction = db.transaction((items) => {
    const now = new Date().toISOString();
    for (const raw of items) {
      if (!raw || !raw.code) continue;
      const code = String(raw.code).trim();
      if (!code) continue;

      const hasAuthoritativeSections = Array.isArray(raw.sections);
      let existingData = null;
      const existingRow = selectExistingCourse.get(code);
      if (existingRow?.data_json) {
        try {
          existingData = JSON.parse(existingRow.data_json);
        } catch {
          existingData = null;
        }
      }

      const definedRaw = {};
      for (const [key, value] of Object.entries(raw)) {
        if (value !== undefined) {
          definedRaw[key] = value;
        }
      }

      const mergedCourse = {
        ...(existingData || {}),
        ...definedRaw,
        code,
        name: definedRaw.name ?? existingData?.name ?? "",
        type: definedRaw.type ?? existingData?.type ?? "",
        sections: hasAuthoritativeSections
          ? raw.sections
          : Array.isArray(existingData?.sections)
            ? existingData.sections
            : [],
      };

      insertCourse.run({
        code,
        name: mergedCourse.name || "",
        type: mergedCourse.type || "",
        data_json: JSON.stringify(mergedCourse),
        updated_at: now,
      });

      if (hasAuthoritativeSections) {
        // Always delete existing sections for this course when sections array is provided (even if [])
        deleteSections.run(code);
        for (const s of raw.sections) {
          if (!s) continue;
          const secNumber = String(s.sec ?? s.sec_number ?? "").trim();
          if (!secNumber) continue;
          insertSection.run({
            course_code: code,
            sec_number: secNumber,
            instructor: s.instructor || "",
            room: s.room || "",
            building: s.building || "",
            status: s.status || "",
            gender: s.gender || "",
            blocks_json: JSON.stringify(
              Array.isArray(s.blocks) ? s.blocks : [],
            ),
          });
        }
      }
    }
  });

  transaction(courses);
}

/**
 * Computes full persisted catalog totals directly from SQLite tables.
 */
export function sqliteGetCourseTotals() {
  const db = getSqliteDb();
  const totalCourses =
    db.prepare("SELECT count(1) FROM courses").pluck().get() || 0;
  const totalSections =
    db.prepare("SELECT count(1) FROM sections").pluck().get() || 0;

  let totalBlocks = 0;
  try {
    totalBlocks =
      db
        .prepare(
          "SELECT COALESCE(SUM(json_array_length(blocks_json)), 0) FROM sections",
        )
        .pluck()
        .get() || 0;
  } catch {
    const rows = db.prepare("SELECT blocks_json FROM sections").all();
    for (const r of rows) {
      try {
        const parsed = JSON.parse(r.blocks_json);
        if (Array.isArray(parsed)) totalBlocks += parsed.length;
      } catch {
        // ignore malformed block json
      }
    }
  }

  return { totalCourses, totalSections, totalBlocks };
}

function escapeLikePattern(term) {
  return String(term).replace(/[\\%_]/g, "\\$&");
}

/**
 * Normalizes pagination limit across SQLite and Supabase repositories.
 * - undefined / null / "" / NaN -> defaultLimit (500)
 * - finite <= 0 -> 0 (caller returns [] immediately)
 * - finite > 0 -> clamped to [1, maxLimit]
 */
export function normalizeCourseQueryLimit(
  limit,
  maxLimit = 50000,
  defaultLimit = 500,
) {
  if (
    limit === undefined ||
    limit === null ||
    (typeof limit === "string" && limit.trim() === "")
  ) {
    return defaultLimit;
  }
  const parsed = Number(limit);
  if (!Number.isFinite(parsed)) {
    return defaultLimit;
  }
  if (parsed <= 0) {
    return 0;
  }
  return Math.max(1, Math.min(Math.floor(parsed), maxLimit));
}

/**
 * Reads courses filtered by codes, search, majorId, pagination, and whitelisted fields.
 */
export function sqliteGetCourses({
  codes,
  search,
  majorId,
  fields,
  limit = 500,
  offset = 0,
} = {}) {
  const db = getSqliteDb();

  const safeLimit = normalizeCourseQueryLimit(limit, 50000, 500);
  if (safeLimit === 0) {
    return [];
  }

  let effectiveCodes = null;
  if (Array.isArray(codes)) {
    effectiveCodes = codes.map((c) => String(c).trim()).filter(Boolean);
    if (effectiveCodes.length === 0) {
      return [];
    }
  }

  if (majorId) {
    const major = sqliteGetMajorById(majorId);
    if (!major || !Array.isArray(major.courses) || major.courses.length === 0) {
      return [];
    }
    const majorCodes = new Set(
      major.courses
        .map((c) => String(c.id || c.code || "").trim())
        .filter(Boolean),
    );
    if (majorCodes.size === 0) return [];
    if (effectiveCodes && effectiveCodes.length > 0) {
      effectiveCodes = effectiveCodes.filter((c) => majorCodes.has(c));
      if (effectiveCodes.length === 0) return [];
    } else {
      effectiveCodes = Array.from(majorCodes);
    }
  }

  let query = "SELECT data_json FROM courses";
  const params = [];
  const whereClauses = [];

  if (effectiveCodes && effectiveCodes.length > 0) {
    const placeholders = effectiveCodes.map(() => "?").join(",");
    whereClauses.push(`code IN (${placeholders})`);
    params.push(...effectiveCodes);
  }

  if (search && String(search).trim()) {
    whereClauses.push(
      "(LOWER(code) LIKE LOWER(?) ESCAPE '\\' OR LOWER(name) LIKE LOWER(?) ESCAPE '\\')",
    );
    const pattern = `%${escapeLikePattern(String(search).trim())}%`;
    params.push(pattern, pattern);
  }

  if (whereClauses.length > 0) {
    query += " WHERE " + whereClauses.join(" AND ");
  }

  const parsedOffset = Number(offset);
  const safeOffset =
    Number.isFinite(parsedOffset) && parsedOffset > 0
      ? Math.floor(parsedOffset)
      : 0;

  query += " ORDER BY code ASC LIMIT ? OFFSET ?";
  params.push(safeLimit, safeOffset);

  const rows = db.prepare(query).all(...params);
  const parsed = rows.map((r) => JSON.parse(r.data_json));

  if (Array.isArray(fields) && fields.length > 0) {
    return parsed.map((course) => projectCourseFields(course, fields));
  }

  return parsed;
}

/**
 * Upsert major into SQLite.
 */
export function sqliteUpsertMajor(major) {
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO majors (id, code, name, cohort_year, data_json, updated_at)
    VALUES (@id, @code, @name, @cohort_year, @data_json, @updated_at)
    ON CONFLICT(id) DO UPDATE SET
      code = excluded.code,
      name = excluded.name,
      cohort_year = excluded.cohort_year,
      data_json = excluded.data_json,
      updated_at = excluded.updated_at
  `,
  ).run({
    id: String(major.id).toLowerCase().trim(),
    code: major.code || major.id,
    name: major.name || "",
    cohort_year: major.cohortYear || null,
    data_json: JSON.stringify(major),
    updated_at: now,
  });
}

/**
 * Get all valid majors from SQLite.
 */
export function sqliteGetMajors() {
  const db = getSqliteDb();
  const rows = db
    .prepare(
      `
    SELECT data_json FROM majors
    WHERE cohort_year IS NOT NULL
      AND cohort_year != 'm.m.'
      AND LOWER(id) NOT IN ('cse', 'swe', 'cs', 'ee')
  `,
    )
    .all();
  return rows.map((r) => JSON.parse(r.data_json));
}

/**
 * Get a single major by id, code, or name from SQLite.
 */
export function sqliteGetMajorById(majorId) {
  if (!majorId) return null;
  const db = getSqliteDb();
  const norm = String(majorId).toLowerCase().trim();
  const direct = db
    .prepare("SELECT data_json FROM majors WHERE LOWER(id) = ?")
    .get(norm);
  if (direct?.data_json) {
    return JSON.parse(direct.data_json);
  }
  const byCodeOrName = db
    .prepare(
      "SELECT data_json FROM majors WHERE LOWER(code) = ? OR LOWER(TRIM(name)) = ? LIMIT 1",
    )
    .get(norm, norm);
  return byCodeOrName?.data_json ? JSON.parse(byCodeOrName.data_json) : null;
}

/**
 * Reads sync status row (id = 1) from SQLite.
 */
export function sqliteGetSyncStatus() {
  const db = getSqliteDb();
  const row = db
    .prepare(
      `
    SELECT
      last_sync_time,
      last_sync_status,
      total_courses,
      total_sections,
      total_blocks,
      duration_seconds,
      last_error_message,
      next_scheduled_sync,
      sync_interval_cron
    FROM sync_status
    WHERE id = 1
  `,
    )
    .get();

  if (!row) {
    return {
      lastSyncTime: null,
      lastSyncStatus: "idle",
      totalCourses: 0,
      totalSections: 0,
      totalBlocks: 0,
      durationSeconds: 0,
      lastErrorMessage: null,
      nextScheduledSync: null,
      syncIntervalCron: "*/30 * * * *",
    };
  }

  return {
    lastSyncTime: row.last_sync_time ?? null,
    lastSyncStatus: row.last_sync_status ?? "idle",
    totalCourses: row.total_courses ?? 0,
    totalSections: row.total_sections ?? 0,
    totalBlocks: row.total_blocks ?? 0,
    durationSeconds: row.duration_seconds ?? 0,
    lastErrorMessage: row.last_error_message ?? null,
    nextScheduledSync: row.next_scheduled_sync ?? null,
    syncIntervalCron: row.sync_interval_cron ?? "*/30 * * * *",
  };
}

/**
 * Updates sync status row (id = 1) in SQLite.
 */
export function sqliteUpdateSyncStatus(update = {}) {
  const db = getSqliteDb();
  const current = sqliteGetSyncStatus();
  const next = {
    ...current,
    ...update,
  };

  db.prepare(
    `
    INSERT INTO sync_status (
      id,
      last_sync_time,
      last_sync_status,
      total_courses,
      total_sections,
      total_blocks,
      duration_seconds,
      last_error_message,
      next_scheduled_sync,
      sync_interval_cron
    )
    VALUES (
      1,
      @lastSyncTime,
      @lastSyncStatus,
      @totalCourses,
      @totalSections,
      @totalBlocks,
      @durationSeconds,
      @lastErrorMessage,
      @nextScheduledSync,
      @syncIntervalCron
    )
    ON CONFLICT(id) DO UPDATE SET
      last_sync_time = excluded.last_sync_time,
      last_sync_status = excluded.last_sync_status,
      total_courses = excluded.total_courses,
      total_sections = excluded.total_sections,
      total_blocks = excluded.total_blocks,
      duration_seconds = excluded.duration_seconds,
      last_error_message = excluded.last_error_message,
      next_scheduled_sync = excluded.next_scheduled_sync,
      sync_interval_cron = excluded.sync_interval_cron
  `,
  ).run({
    lastSyncTime: next.lastSyncTime ?? null,
    lastSyncStatus: next.lastSyncStatus ?? "idle",
    totalCourses: Number(next.totalCourses) || 0,
    totalSections: Number(next.totalSections) || 0,
    totalBlocks: Number(next.totalBlocks) || 0,
    durationSeconds: Number(next.durationSeconds) || 0,
    lastErrorMessage: next.lastErrorMessage ?? null,
    nextScheduledSync: next.nextScheduledSync ?? null,
    syncIntervalCron: next.syncIntervalCron || "*/30 * * * *",
  });

  return next;
}

/**
 * Save encrypted student record to SQLite.
 */
export function sqliteSaveStudent(studentId, encryptedPayload) {
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO students (student_id, encrypted_payload, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(student_id) DO UPDATE SET
      encrypted_payload = excluded.encrypted_payload,
      updated_at = excluded.updated_at
  `,
  ).run(studentId, encryptedPayload, now);
}

/**
 * Get encrypted student record from SQLite.
 */
export function sqliteGetStudent(studentId) {
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT encrypted_payload FROM students WHERE student_id = ?")
    .get(studentId);
  return row ? row.encrypted_payload : null;
}

/**
 * Upsert major cohort study plan into SQLite.
 */
export function sqliteUpsertCohortPlan(majorId, cohortYear, planData) {
  if (!majorId || !cohortYear) return;
  const db = getSqliteDb();
  const key = `${String(majorId).toLowerCase()}_${String(cohortYear)}`;
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO cohort_plans (key, major_id, cohort_year, plan_json, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      plan_json = excluded.plan_json,
      updated_at = excluded.updated_at
  `,
  ).run(
    key,
    String(majorId).toLowerCase(),
    String(cohortYear),
    JSON.stringify(planData),
    now,
  );
}

/**
 * Get major cohort study plan from SQLite.
 */
export function sqliteGetCohortPlan(majorId, cohortYear) {
  if (!majorId || !cohortYear) return null;
  const db = getSqliteDb();
  const key = `${String(majorId).toLowerCase()}_${String(cohortYear)}`;
  const row = db
    .prepare("SELECT plan_json FROM cohort_plans WHERE key = ?")
    .get(key);
  return row ? JSON.parse(row.plan_json) : null;
}

/**
 * Optimizes SQLite database B-trees and queries with WAL checkpointing.
 */
export function optimizeSqliteDb() {
  try {
    const db = getSqliteDb();
    db.pragma("optimize");
    db.pragma("wal_checkpoint(TRUNCATE)");
    return true;
  } catch (err) {
    console.warn("⚠️ SQLite optimize error:", err.message);
    return false;
  }
}

function formatByteSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(2)} KB`;
}

/**
 * Gathers SQLite storage and table health metrics, including active -wal file size and student count.
 */
export function getSqliteMetrics() {
  try {
    const db = getSqliteDb();
    const pageCount = db.prepare("PRAGMA page_count").pluck().get() || 0;
    const pageSize = db.prepare("PRAGMA page_size").pluck().get() || 4096;
    const freelistPages =
      db.prepare("PRAGMA freelist_count").pluck().get() || 0;
    const courseCount =
      db.prepare("SELECT count(1) FROM courses").pluck().get() || 0;
    const sectionCount =
      db.prepare("SELECT count(1) FROM sections").pluck().get() || 0;
    const studentCount =
      db.prepare("SELECT count(1) FROM students").pluck().get() || 0;
    const revokedTokensCount =
      db.prepare("SELECT count(1) FROM revoked_tokens").pluck().get() || 0;
    const lockoutsCount =
      db.prepare("SELECT count(1) FROM account_lockouts").pluck().get() || 0;
    const majorsCount =
      db.prepare("SELECT count(1) FROM majors").pluck().get() || 0;
    const trackedSeatsCount =
      db.prepare("SELECT count(1) FROM student_tracked_seats").pluck().get() ||
      0;

    let walSizeBytes = 0;
    const walPath = `${configuredSqliteFile}-wal`;
    try {
      if (existsSync(walPath)) {
        walSizeBytes = statSync(walPath).size || 0;
      }
    } catch {
      walSizeBytes = 0;
    }

    const sizeBytes = pageCount * pageSize;

    return {
      sizeBytes,
      sizeFormatted: `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
      walSizeBytes,
      walFormatted: formatByteSize(walSizeBytes),
      freelistPages,
      studentsCount: studentCount,
      tableCounts: {
        courses: courseCount,
        sections: sectionCount,
        students: studentCount,
        revokedTokens: revokedTokensCount,
        accountLockouts: lockoutsCount,
        majors: majorsCount,
        trackedSeats: trackedSeatsCount,
      },
    };
  } catch (err) {
    return { error: err.message };
  }
}

/**
 * Saves Academic Calendar payload to SQLite.
 */
export function sqliteSaveAcademicCalendar(calendarData) {
  const db = getSqliteDb();
  const id = calendarData.academicYear || "current";
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO academic_calendar (id, academic_year, data_json, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      academic_year = excluded.academic_year,
      data_json = excluded.data_json,
      updated_at = excluded.updated_at
  `,
  ).run(
    id,
    calendarData.academicYear || "2026/2027",
    JSON.stringify(calendarData),
    now,
  );
}

/**
 * Retrieves the latest Academic Calendar payload from SQLite.
 */
export function sqliteGetAcademicCalendar() {
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT data_json FROM academic_calendar ORDER BY updated_at DESC LIMIT 1",
    )
    .get();
  return row ? JSON.parse(row.data_json) : null;
}

/**
 * Persists a revoked session token signature to SQLite.
 */
export function sqliteRevokeToken(signature, expiresAt) {
  if (!signature) return;
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO revoked_tokens (signature, expires_at, revoked_at)
    VALUES (?, ?, ?)
    ON CONFLICT(signature) DO UPDATE SET
      expires_at = excluded.expires_at,
      revoked_at = excluded.revoked_at
  `,
  ).run(signature, expiresAt, now);
}

/**
 * Checks whether a token signature is currently revoked and unexpired in SQLite.
 */
export function sqliteIsTokenRevoked(signature) {
  if (!signature) return false;
  const db = getSqliteDb();
  const now = Math.floor(Date.now() / 1000);
  const row = db
    .prepare(
      "SELECT 1 FROM revoked_tokens WHERE signature = ? AND expires_at > ? LIMIT 1",
    )
    .get(signature, now);
  return Boolean(row);
}

/**
 * Retrieves all active (unexpired) revoked token signatures.
 */
export function sqliteGetRevokedTokens() {
  const db = getSqliteDb();
  const now = Math.floor(Date.now() / 1000);
  const rows = db
    .prepare(
      `
    SELECT signature, expires_at FROM revoked_tokens
    WHERE expires_at > ?
  `,
    )
    .all(now);
  return rows;
}

/**
 * Saves or updates an account lockout record in SQLite.
 */
export function sqliteSaveAccountLockout(
  studentId,
  attempts,
  firstAttemptAt,
  lockedUntil,
) {
  if (!studentId) return;
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO account_lockouts (student_id, attempts, first_attempt_at, locked_until, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(student_id) DO UPDATE SET
      attempts = excluded.attempts,
      first_attempt_at = excluded.first_attempt_at,
      locked_until = excluded.locked_until,
      updated_at = excluded.updated_at
  `,
  ).run(studentId, attempts, firstAttemptAt, lockedUntil, now);
}

/**
 * Retrieves a single account lockout record by studentId.
 */
export function sqliteGetLockout(studentId) {
  if (!studentId) return null;
  const db = getSqliteDb();
  const row = db
    .prepare(
      `
    SELECT student_id, attempts, first_attempt_at, locked_until
    FROM account_lockouts
    WHERE student_id = ?
  `,
    )
    .get(studentId);
  if (!row) return null;
  return {
    studentId: row.student_id,
    attempts: row.attempts,
    firstAttemptAt: row.first_attempt_at,
    lockedUntil: row.locked_until,
  };
}

/**
 * Saves or updates an account lockout record from a lockoutData object.
 */
export function sqliteSetLockout(studentId, lockoutData = {}) {
  if (!studentId) return;
  const attempts = Number(lockoutData.attempts) || 0;
  const firstAttemptAt =
    lockoutData.firstAttemptAt ??
    lockoutData.firstAttempt ??
    lockoutData.first_attempt_at ??
    Date.now();
  const lockedUntil = lockoutData.lockedUntil ?? lockoutData.locked_until ?? 0;
  sqliteSaveAccountLockout(studentId, attempts, firstAttemptAt, lockedUntil);
}

/**
 * Retrieves active account lockouts (locked or within attempt window).
 */
export function sqliteGetAccountLockouts() {
  const db = getSqliteDb();
  const now = Date.now();
  const windowStart = now - 15 * 60 * 1000;
  const rows = db
    .prepare(
      `
    SELECT student_id, attempts, first_attempt_at, locked_until
    FROM account_lockouts
    WHERE locked_until > ? OR first_attempt_at > ?
  `,
    )
    .all(now, windowStart);
  return rows;
}

/**
 * Removes an account lockout record from SQLite upon successful login.
 */
export function sqliteDeleteAccountLockout(studentId) {
  if (!studentId) return;
  const db = getSqliteDb();
  db.prepare("DELETE FROM account_lockouts WHERE student_id = ?").run(
    studentId,
  );
}

export const sqliteClearLockout = sqliteDeleteAccountLockout;

/**
 * Prunes expired tokens and obsolete lockout rows from SQLite.
 */
export function sqlitePruneExpiredSecurityState() {
  try {
    const db = getSqliteDb();
    const nowSec = Math.floor(Date.now() / 1000);
    const nowMs = Date.now();
    const windowStart = nowMs - 30 * 60 * 1000;

    db.prepare("DELETE FROM revoked_tokens WHERE expires_at <= ?").run(nowSec);
    db.prepare(
      "DELETE FROM account_lockouts WHERE locked_until <= ? AND first_attempt_at <= ?",
    ).run(nowMs, windowStart);
  } catch (err) {
    console.warn("⚠️ SQLite security prune warning:", err.message);
  }
}

/**
 * Persists tracked seats for a student in SQLite, preserving caller list order.
 */
export function sqliteSaveTrackedSeats(studentId, seats = []) {
  if (!studentId || !Array.isArray(seats)) return;
  const db = getSqliteDb();
  const now = new Date().toISOString();

  const validSeats = seats
    .filter((seat) => seat && seat.courseCode && seat.sec)
    .map((seat) => ({
      courseCode: String(seat.courseCode).trim(),
      sec: String(seat.sec).trim(),
      courseName: seat.courseName || null,
    }));

  const insert = db.prepare(`
    INSERT INTO student_tracked_seats (student_id, course_code, sec_number, course_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, course_code, sec_number) DO UPDATE SET
      course_name = excluded.course_name,
      updated_at = excluded.updated_at
  `);

  const deleteAllForStudent = db.prepare(
    "DELETE FROM student_tracked_seats WHERE student_id = ?",
  );

  const tx = db.transaction(() => {
    deleteAllForStudent.run(studentId);
    for (const seat of validSeats) {
      insert.run(
        studentId,
        seat.courseCode,
        seat.sec,
        seat.courseName,
        now,
        now,
      );
    }
  });

  tx();
}

/**
 * Retrieves tracked seats for a student from SQLite.
 */
export function sqliteGetTrackedSeats(studentId) {
  if (!studentId) return [];
  const db = getSqliteDb();
  const rows = db
    .prepare(
      `
    SELECT course_code as courseCode, sec_number as sec, course_name as courseName, created_at as createdAt
    FROM student_tracked_seats
    WHERE student_id = ?
    ORDER BY created_at ASC, rowid ASC
  `,
    )
    .all(studentId);
  return rows;
}

/**
 * Removes a specific tracked seat for a student.
 */
export function sqliteRemoveTrackedSeat(studentId, courseCode, secNumber) {
  if (!studentId || !courseCode || !secNumber) return;
  const db = getSqliteDb();
  db.prepare(
    `
    DELETE FROM student_tracked_seats
    WHERE student_id = ? AND course_code = ? AND sec_number = ?
  `,
  ).run(studentId, String(courseCode).trim(), String(secNumber).trim());
}

/**
 * Creates a consistent online backup of the active SQLite database using
 * better-sqlite3's `.backup()` API and prunes old snapshots beyond `maxBackups`.
 * Safe to run while WAL mode is actively serving requests.
 */
export async function backupSqliteDb({
  backupDir,
  maxBackups = 7,
} = {}) {
  const db = getSqliteDb();
  const targetDir = backupDir || join(configuredDataDir, "backups");
  if (!existsSync(targetDir)) {
    mkdirSync(targetDir, { recursive: true });
  }

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .replace("Z", "");
  const backupPath = join(targetDir, `planner-${stamp}.sqlite`);

  await db.backup(backupPath);

  const keep = Math.max(1, Math.floor(Number(maxBackups) || 7));
  const backups = readdirSync(targetDir)
    .filter((f) => /^planner-.*\.sqlite$/.test(f))
    .sort()
    .reverse();

  let prunedCount = 0;
  for (const oldFile of backups.slice(keep)) {
    try {
      unlinkSync(join(targetDir, oldFile));
      prunedCount += 1;
    } catch {
      // Non-fatal cleanup failure
    }
  }

  return {
    success: true,
    backupPath,
    prunedCount,
    totalBackups: Math.min(backups.length, keep),
  };
}

