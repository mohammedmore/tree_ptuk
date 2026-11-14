import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function makeTempDir(prefix = "ptuk-m22-") {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("M2.2 Backend Persistence Repositories & Observability (Isolated)", () => {
  const createdDirs: string[] = [];
  let mainTmpDir: string;
  let originalEnvDataDir: string | undefined;
  let originalEnvSqlitePath: string | undefined;

  before(() => {
    originalEnvDataDir = process.env.PLANNER_DATA_DIR;
    originalEnvSqlitePath = process.env.SQLITE_DB_PATH;
    mainTmpDir = makeTempDir("ptuk-m22-main-");
    createdDirs.push(mainTmpDir);
  });

  after(async () => {
    try {
      const { closeDatabaseStore } =
        await import("../server/repositories/index.js");
      closeDatabaseStore();
    } catch {
      // ignore if never initialized
    }
    if (originalEnvDataDir === undefined) {
      delete process.env.PLANNER_DATA_DIR;
    } else {
      process.env.PLANNER_DATA_DIR = originalEnvDataDir;
    }
    if (originalEnvSqlitePath === undefined) {
      delete process.env.SQLITE_DB_PATH;
    } else {
      process.env.SQLITE_DB_PATH = originalEnvSqlitePath;
    }
    for (const dir of createdDirs) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("1. Zero import-time side effects: importing db.js, sqliteDb.js, and repositories/index.js creates zero files or directories", () => {
    const isolatedRoot = makeTempDir("ptuk-m22-import-");
    createdDirs.push(isolatedRoot);
    const nonExistentDataDir = path.join(isolatedRoot, "never-created-data");

    const dbUrl = pathToFileURL(path.join(REPO_ROOT, "server", "db.js")).href;
    const sqliteUrl = pathToFileURL(
      path.join(REPO_ROOT, "server", "sqliteDb.js"),
    ).href;
    const repoUrl = pathToFileURL(
      path.join(REPO_ROOT, "server", "repositories", "index.js"),
    ).href;

    const script = `
      await import(${JSON.stringify(sqliteUrl)});
      await import(${JSON.stringify(repoUrl)});
      await import(${JSON.stringify(dbUrl)});
      console.log("IMPORT_OK");
    `;

    const stdout = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: isolatedRoot,
        env: {
          ...process.env,
          PLANNER_DATA_DIR: nonExistentDataDir,
          SQLITE_DB_PATH: path.join(nonExistentDataDir, "planner.sqlite"),
        },
        encoding: "utf8",
      },
    );

    assert.match(stdout, /IMPORT_OK/);
    assert.equal(existsSync(nonExistentDataDir), false);
    assert.deepEqual(readdirSync(isolatedRoot), []);
  });

  test("2. Explicit idempotent initDatabaseStore(), WAL mode, path rebinding, and one-time legacy db.json migration", async () => {
    const { initDatabaseStore, closeDatabaseStore, getRepositories } =
      await import("../server/repositories/index.js");
    const { getSqliteDb } = await import("../server/sqliteDb.js");

    const dirA = path.join(mainTmpDir, "store-a");
    const dirB = path.join(mainTmpDir, "store-b");
    mkdirSync(dirA, { recursive: true });
    mkdirSync(dirB, { recursive: true });

    const first = await initDatabaseStore({
      dataDir: dirA,
      disableLegacyMigration: true,
      force: true,
    });
    assert.equal(first.initialized, true);
    assert.equal(first.sqlitePath, path.join(dirA, "planner.sqlite"));
    assert.equal(existsSync(path.join(dirA, "planner.sqlite")), true);
    assert.equal(existsSync(path.join(dirA, "db.json")), false);

    const journalMode = getSqliteDb()
      .prepare("PRAGMA journal_mode")
      .pluck()
      .get();
    assert.equal(String(journalMode).toLowerCase(), "wal");

    // Idempotent second call
    const second = await initDatabaseStore({ dataDir: dirA });
    assert.equal(second.initialized, true);
    assert.equal(second.migrated, false);

    // One-time legacy migration in dirB
    writeFileSync(
      path.join(dirB, "db.json"),
      JSON.stringify({
        courses: {
          "12140101": {
            code: "12140101",
            name: "مقدمة في هندسة الحاسوب",
            type: "متطلب تخصص",
            sections: [
              {
                sec: "1",
                instructor: "د. سليم",
                room: "B101",
                building: "الهندسة",
                status: "مفتوحة",
                blocks: [
                  {
                    days: ["الأحد", "الثلاثاء"],
                    start: 9,
                    end: 10.5,
                    rawTime: "09:00 - 10:30",
                  },
                ],
              },
            ],
          },
        },
        majors: {
          cse: { id: "cse", name: "dummy", courses: [] },
        },
        students: {
          "202310001": {
            studentId: "202310001",
            studentName: "طالب مهاجر",
            isLiveEdugate: true,
            gpa: 85,
          },
        },
      }),
      "utf8",
    );

    const migratedInit = await initDatabaseStore({ dataDir: dirB });
    assert.equal(migratedInit.initialized, true);
    assert.equal(migratedInit.migrated, true);

    const repos = getRepositories();
    const migratedCourse =
      await repos.courseRepository.getCourseByCode("12140101");
    assert.ok(migratedCourse);
    assert.equal(migratedCourse.sections.length, 1);

    const migratedStudent =
      repos.studentRepository.getStudentRecord("202310001");
    assert.ok(migratedStudent);
    assert.equal(migratedStudent.studentName, "طالب مهاجر");

    // Legacy dummy 'cse' was skipped during migration
    const majors = repos.majorRepository.getMajors();
    assert.equal(
      majors.some((m: any) => m.id === "cse"),
      false,
    );

    closeDatabaseStore();
  });

  test("3. CourseRepository: sections: [] deletes stale SQLite sections, undefined preserves, and full totals persist across partial batches", async () => {
    const dir = path.join(mainTmpDir, "courses-upsert");
    const { initDatabaseStore, closeDatabaseStore, getRepositories } =
      await import("../server/repositories/index.js");
    const { getSqliteDb } = await import("../server/sqliteDb.js");

    await initDatabaseStore({
      dataDir: dir,
      disableLegacyMigration: true,
      force: true,
    });
    const { courseRepository, calendarSyncRepository } = getRepositories();

    // Upsert C1 with 2 sections (3 total blocks)
    const res1 = await courseRepository.upsertCatalogCourses([
      {
        code: "C1",
        name: "برمجة 1",
        type: "تخصص",
        sections: [
          {
            sec: "1",
            instructor: "أ. أحمد",
            room: "R1",
            building: "B1",
            status: "مفتوحة",
            blocks: [
              { days: ["الأحد"], start: 9, end: 10, rawTime: "09:00-10:00" },
              {
                days: ["الثلاثاء"],
                start: 11,
                end: 12,
                rawTime: "11:00-12:00",
              },
            ],
          },
          {
            sec: "2",
            instructor: "أ. سارة",
            room: "R2",
            building: "B1",
            status: "مفتوحة",
            blocks: [
              {
                days: ["الاثنين"],
                start: 10,
                end: 11,
                rawTime: "10:00-11:00",
              },
            ],
          },
        ],
      },
    ]);
    assert.equal(res1.totalCourses, 1);
    assert.equal(res1.totalSections, 2);
    assert.equal(res1.totalBlocks, 3);

    // Partial batch upsert C2 with 1 section (2 blocks) must aggregate across full catalog
    const res2 = await courseRepository.upsertCatalogCourses([
      {
        code: "C2",
        name: "هياكل البيانات",
        type: "تخصص",
        sections: [
          {
            sec: "1",
            instructor: "د. خالد",
            room: "R3",
            building: "B2",
            status: "مفتوحة",
            blocks: [
              { days: ["الأحد"], start: 8, end: 9, rawTime: "08:00-09:00" },
              {
                days: ["الأربعاء"],
                start: 8,
                end: 9,
                rawTime: "08:00-09:00",
              },
            ],
          },
        ],
      },
    ]);
    assert.equal(res2.totalCourses, 2);
    assert.equal(res2.totalSections, 3);
    assert.equal(res2.totalBlocks, 5);

    // Metadata-only update (sections === undefined) preserves C2 sections
    await courseRepository.upsertCatalogCourses([
      { code: "C2", name: "هياكل البيانات المتقدمة" },
    ]);
    const c2AfterMeta = await courseRepository.getCourseByCode("C2");
    assert.equal(c2AfterMeta.name, "هياكل البيانات المتقدمة");
    assert.equal(c2AfterMeta.sections.length, 1);

    // Explicit sections: [] MUST delete stale SQLite sections for C1
    const res3 = await courseRepository.upsertCatalogCourses([
      { code: "C1", name: "برمجة 1", sections: [] },
    ]);
    const c1AfterClear = await courseRepository.getCourseByCode("C1");
    assert.deepEqual(c1AfterClear.sections, []);

    const db = getSqliteDb();
    const c1SectionRows = db
      .prepare("SELECT count(1) FROM sections WHERE course_code = ?")
      .pluck()
      .get("C1");
    assert.equal(c1SectionRows, 0);
    assert.equal(res3.totalCourses, 2);
    assert.equal(res3.totalSections, 1);
    assert.equal(res3.totalBlocks, 2);

    const status = calendarSyncRepository.getSyncStatus();
    assert.equal(status.totalCourses, 2);
    assert.equal(status.totalSections, 1);
    assert.equal(status.totalBlocks, 2);

    closeDatabaseStore();
  });

  test("4. CourseRepository filtering: codes, search, limit, offset, majorId, and fields whitelist", async () => {
    const dir = path.join(mainTmpDir, "courses-filter");
    const { initDatabaseStore, closeDatabaseStore, getRepositories } =
      await import("../server/repositories/index.js");

    await initDatabaseStore({
      dataDir: dir,
      disableLegacyMigration: true,
      force: true,
    });
    const { courseRepository, majorRepository } = getRepositories();

    majorRepository.upsertMajor({
      id: "swe-2024",
      code: "SWE-2024",
      name: "هندسة البرمجيات",
      cohortYear: "2024",
      courses: Array.from({ length: 12 }, (_, idx) => ({
        id: idx === 0 ? "19040112" : idx === 1 ? "19040113" : `99000${idx}`,
        name: `Course ${idx}`,
      })),
    });

    await courseRepository.upsertCatalogCourses([
      {
        code: "19040112",
        name: "برمجة الحاسوب (1)",
        type: "تخصص",
        credits: 3,
        sections: [{ sec: "1", blocks: [] }],
      },
      {
        code: "19040113",
        name: "برمجة الحاسوب (2)",
        type: "تخصص",
        credits: 3,
        sections: [],
      },
      {
        code: "15010101",
        name: "تفاضل وتكامل 100%",
        type: "كلية",
        credits: 3,
        sections: [],
      },
    ]);

    // Search + LIKE escaping (%)
    const percentSearch = await courseRepository.getCourses({ search: "100%" });
    assert.equal(percentSearch.length, 1);
    assert.equal(percentSearch[0].code, "15010101");

    // Pagination
    const page2 = await courseRepository.getCourses({ limit: 1, offset: 1 });
    assert.equal(page2.length, 1);
    assert.equal(page2[0].code, "19040112");

    // majorId filter
    const majorOnly = await courseRepository.getCourses({
      majorId: "swe-2024",
    });
    assert.deepEqual(
      majorOnly.map((c: any) => c.code),
      ["19040112", "19040113"],
    );

    // Unknown majorId returns []
    const unknownMajor = await courseRepository.getCourses({
      majorId: "does-not-exist",
    });
    assert.deepEqual(unknownMajor, []);

    // fields whitelist rejects unknown/prototype fields
    const projected = await courseRepository.getCourses({
      codes: ["19040112"],
      fields: ["code", "name", "__proto__", "constructor", "evilField"],
    });
    assert.equal(projected.length, 1);
    assert.deepEqual(Object.keys(projected[0]).sort(), ["code", "name"]);
    assert.equal(projected[0].sections, undefined);
    assert.equal(projected[0].evilField, undefined);

    closeDatabaseStore();
  });

  test("5. MajorRepository, StudentRepository (per-student encryption), SecurityStateRepository, TrackedSeatRepository & Calendar immutability", async () => {
    const dir = path.join(mainTmpDir, "all-repos");
    const { initDatabaseStore, closeDatabaseStore, getRepositories } =
      await import("../server/repositories/index.js");
    const {
      getSqliteDb,
      sqliteIsTokenRevoked,
      sqliteGetLockout,
      sqliteSetLockout,
      sqliteClearLockout,
    } = (await import("../server/sqliteDb.js")) as any;
    const { AUTHENTIC_FALLBACK_CALENDAR } =
      await import("../server/services/scrapers/academicCalendarScraper.js");

    await initDatabaseStore({
      dataDir: dir,
      disableLegacyMigration: true,
      force: true,
    });
    const {
      majorRepository,
      studentRepository,
      securityStateRepository,
      trackedSeatRepository,
      calendarSyncRepository,
    } = getRepositories();

    // MajorRepository + Cohort fallback
    majorRepository.upsertMajor({
      id: "cs-2024",
      code: "CS-2024",
      name: "علم الحاسوب",
      cohortYear: "2024",
      courses: Array.from({ length: 12 }, (_, i) => ({ id: `CS${i}` })),
    });
    assert.ok(majorRepository.getMajorById("cs-2024"));
    majorRepository.saveMajorCohortPlan("cs-2024", "2024", {
      title: "Cohort 2024 Plan",
      courses: [],
    });
    assert.equal(
      majorRepository.getMajorCohortPlan("cs-2024", "2024").title,
      "Cohort 2024 Plan",
    );
    // Fallback to major if cohort plan missing
    assert.equal(
      majorRepository.getMajorCohortPlan("cs-2024", "2020").id,
      "cs-2024",
    );

    // StudentRepository: targeted per-student encryption without touching other students
    studentRepository.saveStudentRecord("20240001", {
      studentId: "20240001",
      studentName: "طالب أ سري",
      financialBalance: "900 JOD",
      gpa: 88.5,
      isLiveEdugate: true,
    });
    studentRepository.saveStudentRecord("20240002", {
      studentId: "20240002",
      studentName: "طالب ب سري",
      financialBalance: "450 JOD",
      gpa: 91.0,
      isLiveEdugate: true,
    });

    const db = getSqliteDb();
    const rowB1 = db
      .prepare(
        "SELECT encrypted_payload, updated_at FROM students WHERE student_id = ?",
      )
      .get("20240002") as { encrypted_payload: string; updated_at: string };
    assert.equal(rowB1.encrypted_payload.includes("طالب ب سري"), false);
    assert.equal(rowB1.encrypted_payload.includes("450 JOD"), false);

    // Update student A -> student B ciphertext & updated_at MUST stay untouched
    studentRepository.saveStudentRecord("20240001", {
      studentId: "20240001",
      studentName: "طالب أ محدث",
      financialBalance: "0 JOD",
      gpa: 89.0,
      isLiveEdugate: true,
    });
    const rowB2 = db
      .prepare(
        "SELECT encrypted_payload, updated_at FROM students WHERE student_id = ?",
      )
      .get("20240002") as { encrypted_payload: string; updated_at: string };
    assert.equal(rowB2.encrypted_payload, rowB1.encrypted_payload);
    assert.equal(rowB2.updated_at, rowB1.updated_at);

    const decA = studentRepository.getStudentRecord("20240001");
    assert.equal(decA.studentName, "طالب أ محدث");

    // SecurityStateRepository & sqliteDb helpers
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    securityStateRepository.revokeToken("sig-abc-123", futureExp);
    assert.equal(securityStateRepository.isTokenRevoked("sig-abc-123"), true);
    assert.equal(sqliteIsTokenRevoked("sig-abc-123"), true);
    assert.equal(sqliteIsTokenRevoked("sig-unknown"), false);

    sqliteSetLockout("20240001", {
      attempts: 5,
      firstAttemptAt: Date.now(),
      lockedUntil: Date.now() + 60000,
    });
    const lockout = sqliteGetLockout("20240001");
    assert.ok(lockout);
    assert.equal(lockout.attempts, 5);
    sqliteClearLockout("20240001");
    assert.equal(sqliteGetLockout("20240001"), null);

    // TrackedSeatRepository CRUD preserves ordering and removes individual seats
    trackedSeatRepository.saveTrackedSeats("20240001", [
      { courseCode: "19040112", sec: "1", courseName: "برمجة 1" },
      { courseCode: "19040113", sec: "2", courseName: "برمجة 2" },
    ]);
    const seatsInitial = trackedSeatRepository.getTrackedSeats("20240001");
    assert.equal(seatsInitial.length, 2);
    assert.equal(seatsInitial[0]?.courseCode, "19040112");
    assert.equal(seatsInitial[1]?.courseCode, "19040113");

    trackedSeatRepository.saveTrackedSeats("20240001", [
      { courseCode: "19040112", sec: "1", courseName: "برمجة 1 محدث" },
    ]);
    const seatsUpdated = trackedSeatRepository.getTrackedSeats("20240001");
    assert.equal(seatsUpdated.length, 1);
    assert.equal(seatsUpdated[0]?.courseName, "برمجة 1 محدث");
    trackedSeatRepository.removeTrackedSeat("20240001", "19040112", "1");
    assert.equal(trackedSeatRepository.getTrackedSeats("20240001").length, 0);

    // Calendar clone immutability
    const cal1 = calendarSyncRepository.getAcademicCalendar();
    cal1.semesters[0].isCurrent = true;
    cal1.semesters[0].events[0].isToday = true;
    const cal2 = calendarSyncRepository.getAcademicCalendar();
    assert.equal(cal2.semesters[0].isCurrent, undefined);
    assert.equal(cal2.semesters[0].events[0].isToday, undefined);
    assert.equal(
      (AUTHENTIC_FALLBACK_CALENDAR.semesters[0] as any).isCurrent,
      undefined,
    );

    closeDatabaseStore();
  });

  test("6. SupabaseSyncAdapter: filter forwarding (search, limit/offset, majorCourseCodes, fields), 0-row fidelity, and sections: [] cleanup", async () => {
    const dir = path.join(mainTmpDir, "supabase-mock");
    const {
      initDatabaseStore,
      closeDatabaseStore,
      getRepositories,
      SupabaseSyncAdapter,
    } = await import("../server/repositories/index.js");

    const capturedQueries: any[] = [];
    const deletedEmptyCourseCodes: string[] = [];
    const rpcCalls: any[] = [];

    let mockReturnRows: any[] = [
      {
        code: "19040112",
        name: "برمجة الحاسوب (1)",
        type: "تخصص",
        sections: [
          {
            id: 10,
            sec_number: "1",
            instructor: "د. علي",
            room: "B101",
            building: "IT",
            status: "مفتوحة",
            section_blocks: [
              {
                day: "الأحد",
                start_hour: 9,
                end_hour: 10,
                raw_time: "09:00-10:00",
              },
            ],
          },
        ],
      },
    ];
    let mockQueryError: any = null;

    const mockSupabase = {
      from(table: string) {
        const record: any = { table, ops: [] };
        const builder: any = {
          select(clause: string) {
            record.selectClause = clause;
            return builder;
          },
          in(col: string, vals: any[]) {
            record.ops.push({ op: "in", col, vals });
            if (record.isDelete && table === "sections") {
              deletedEmptyCourseCodes.push(...vals);
            }
            return builder;
          },
          or(expr: string) {
            record.ops.push({ op: "or", expr });
            return builder;
          },
          order(col: string, opts: any) {
            record.ops.push({ op: "order", col, opts });
            return builder;
          },
          range(from: number, to: number) {
            record.ops.push({ op: "range", from, to });
            return builder;
          },
          delete() {
            record.isDelete = true;
            return builder;
          },
          upsert(rows: any[]) {
            record.upsertRows = rows;
            return builder;
          },
          then(resolve: any) {
            capturedQueries.push(record);
            if (record.isDelete) {
              return resolve({ data: [], error: null });
            }
            return resolve({
              data: mockQueryError ? null : mockReturnRows,
              error: mockQueryError,
            });
          },
        };
        return builder;
      },
      async rpc(fnName: string, params: any) {
        rpcCalls.push({ fnName, params });
        return { data: { success: true }, error: null };
      },
    };

    const adapter = new SupabaseSyncAdapter({ supabaseClient: mockSupabase });

    const fetched = await adapter.fetchCourses({
      codes: ["19040112", "19040113"],
      majorCourseCodes: ["19040112"],
      search: "برمجة,()",
      limit: 25,
      offset: 5,
      fields: ["code", "name", "__proto__", "hack"],
    });

    assert.equal(fetched?.length, 1);
    assert.deepEqual(Object.keys(fetched![0]).sort(), ["code", "name"]);

    const q = capturedQueries[0];
    assert.equal(q.selectClause.includes("sections"), false);
    assert.deepEqual(
      q.ops.find((o: any) => o.op === "in"),
      { op: "in", col: "code", vals: ["19040112"] },
    );
    assert.ok(
      q.ops
        .find((o: any) => o.op === "or")
        .expr.includes("code.ilike.%برمجة%,name.ilike.%برمجة%"),
    );
    assert.deepEqual(
      q.ops.find((o: any) => o.op === "range"),
      { op: "range", from: 5, to: 29 },
    );

    // 0-row match in CourseRepository must return [] instead of falling back to local SQLite
    await initDatabaseStore({
      dataDir: dir,
      supabaseClient: mockSupabase,
      disableLegacyMigration: true,
      force: true,
    });
    const { courseRepository } = getRepositories();
    // Seed local SQLite with a course that should NOT leak when Supabase returns 0 rows
    await courseRepository.upsertCatalogCourses([
      { code: "19040112", name: "Local Course", sections: [] },
    ]);

    mockReturnRows = [];
    const zeroMatch = await courseRepository.getCourses({ search: "Nothing" });
    assert.deepEqual(zeroMatch, []);

    // When Supabase errors, CourseRepository falls back to SQLite
    mockQueryError = { message: "transient network error" };
    const fallbackRows = await courseRepository.getCourses({
      codes: ["19040112"],
    });
    assert.equal(fallbackRows.length, 1);
    assert.equal(fallbackRows[0].code, "19040112");

    // batchUpsertCatalog cleans up sections for courses synced with sections: []
    const syncRes = await adapter.batchUpsertCatalog([
      { code: "19040112", name: "C1", sections: [] },
    ]);
    assert.equal(syncRes.success, true);
    assert.equal(rpcCalls.length, 1);
    assert.deepEqual(deletedEmptyCourseCodes, ["19040112"]);

    closeDatabaseStore();
  });

  test("7. Observability & getSqliteMetrics(): reports accurate walSizeBytes, studentsCount, and Prometheus gauges", async () => {
    const dir = path.join(mainTmpDir, "observability-metrics");
    const { initDatabaseStore, closeDatabaseStore, getRepositories } =
      await import("../server/repositories/index.js");
    const { getSqliteMetrics } = await import("../server/sqliteDb.js");
    const { toPrometheusFormat } =
      await import("../server/services/observability.js");

    const { sqlitePath } = await initDatabaseStore({
      dataDir: dir,
      disableLegacyMigration: true,
      force: true,
    });
    const { studentRepository } = getRepositories();

    studentRepository.saveStudentRecord("20250001", {
      studentId: "20250001",
      studentName: "طالب 1",
      isLiveEdugate: true,
    });
    studentRepository.saveStudentRecord("20250002", {
      studentId: "20250002",
      studentName: "طالب 2",
      isLiveEdugate: true,
    });

    const walPath = `${sqlitePath}-wal`;
    const expectedWalBytes = existsSync(walPath) ? statSync(walPath).size : 0;

    const metrics = getSqliteMetrics();
    assert.equal(metrics.studentsCount, 2);
    assert.equal(metrics.tableCounts.students, 2);
    assert.equal(metrics.walSizeBytes, expectedWalBytes);
    assert.equal(typeof metrics.walFormatted, "string");
    assert.ok(expectedWalBytes > 0, "Active WAL file should have > 0 bytes");

    const prom = toPrometheusFormat();
    assert.ok(
      prom.includes("sqlite_registered_students_total 2"),
      `Expected sqlite_registered_students_total 2 in:\n${prom}`,
    );
    assert.ok(
      prom.includes(`sqlite_wal_size_bytes ${expectedWalBytes}`),
      `Expected sqlite_wal_size_bytes ${expectedWalBytes} in:\n${prom}`,
    );

    closeDatabaseStore();
  });

  test("8. Iteration 2 Remediation: SQLite/Supabase parity (non-whitelisted fields, limit<=0, codes:[], search ',()'/parens), metadata preservation, and concurrent initDatabaseStore single-flight", async () => {
    const dir = path.join(mainTmpDir, "iter2-parity");
    const concurrentDir = path.join(mainTmpDir, "iter2-concurrent");
    mkdirSync(concurrentDir, { recursive: true });

    const {
      initDatabaseStore,
      closeDatabaseStore,
      getRepositories,
      SupabaseSyncAdapter,
    } = await import("../server/repositories/index.js");

    // 8a. Concurrent cold-start initDatabaseStore() single-flight deduplication
    writeFileSync(
      path.join(concurrentDir, "db.json"),
      JSON.stringify({
        courses: {
          "19040112": {
            code: "19040112",
            name: "برمجة الحاسوب (A, B)",
            type: "تخصص",
            sections: [],
          },
        },
        majors: {},
        students: {},
      }),
      "utf8",
    );

    const [initA, initB] = await Promise.all([
      initDatabaseStore({ dataDir: concurrentDir }),
      initDatabaseStore({ dataDir: concurrentDir }),
    ]);
    assert.equal(initA.initialized, true);
    assert.equal(initB.initialized, true);
    assert.equal(initA.sqlitePath, initB.sqlitePath);
    // Single-flight guarantees both callers share the exact same initialization result
    assert.equal(initA.migrated, true);
    assert.equal(initB.migrated, true);
    assert.strictEqual(initA, initB);

    closeDatabaseStore();

    // 8b. SQLite metadata preservation in sqliteUpsertCoursesBatch()
    await initDatabaseStore({
      dataDir: dir,
      disableLegacyMigration: true,
      force: true,
    });
    const { courseRepository } = getRepositories();

    await courseRepository.upsertCatalogCourses([
      {
        code: "19040112",
        name: "برمجة الحاسوب (A, B)",
        type: "تخصص",
        credits: 3,
        category: "إجباري تخصص",
        commonName: "Computer Programming",
        recommendedSemester: 2,
        sections: [{ sec: "1", blocks: [] }],
      },
      {
        code: "19040113",
        name: "هياكل البيانات",
        type: "تخصص",
        credits: 3,
        sections: [],
      },
    ]);

    // Subsequent catalog sync supplies name, type, and sections WITHOUT optional metadata fields
    await courseRepository.upsertCatalogCourses([
      {
        code: "19040112",
        name: "برمجة الحاسوب (A, B) محدث",
        type: "تخصص",
        sections: [{ sec: "2", blocks: [] }],
      },
    ]);

    const updatedCourse = await courseRepository.getCourseByCode("19040112");
    assert.ok(updatedCourse);
    assert.equal(updatedCourse.name, "برمجة الحاسوب (A, B) محدث");
    assert.equal(updatedCourse.sections.length, 1);
    assert.equal(updatedCourse.sections[0].sec, "2");
    assert.equal(updatedCourse.credits, 3);
    assert.equal(updatedCourse.category, "إجباري تخصص");
    assert.equal(updatedCourse.commonName, "Computer Programming");
    assert.equal(updatedCourse.recommendedSemester, 2);

    // 8c. SQLite edge cases: non-whitelisted fields, limit 0 / -1, codes: [], search ",()" and "(A, B)"
    const sqliteBadFields = await courseRepository.getCourses({
      codes: ["19040112"],
      fields: ["__proto__", "constructor", "password", "encrypted_payload"],
    });
    assert.deepEqual(sqliteBadFields, [{}]);
    assert.deepEqual(Object.keys(sqliteBadFields[0] ?? {}), []);

    const sqliteCodeOnly = await courseRepository.getCourses({
      codes: ["19040112"],
      fields: ["code"],
    });
    assert.deepEqual(sqliteCodeOnly, [{ code: "19040112" }]);

    assert.deepEqual(await courseRepository.getCourses({ limit: 0 }), []);
    assert.deepEqual(await courseRepository.getCourses({ limit: -1 }), []);
    assert.deepEqual(await courseRepository.getCourses({ codes: [] }), []);
    assert.deepEqual(
      await courseRepository.getCourses({ codes: ["  ", ""] }),
      [],
    );
    assert.deepEqual(await courseRepository.getCourses({ search: ",()" }), []);

    const sqliteParenMatch = await courseRepository.getCourses({
      search: "(A, B)",
    });
    assert.equal(sqliteParenMatch.length, 1);
    assert.equal(sqliteParenMatch[0].code, "19040112");

    // 8d. Mocked SupabaseSyncAdapter parity for all edge cases
    const supaCaptured: any[] = [];
    const mockSupaRows = [
      {
        code: "19040112",
        name: "برمجة الحاسوب (A, B) محدث",
        type: "تخصص",
        sections: [{ id: 1, sec_number: "2", section_blocks: [] }],
      },
    ];
    const mockSupabase = {
      from(table: string) {
        const record: any = { table, ops: [] };
        const builder: any = {
          select(clause: string) {
            record.selectClause = clause;
            return builder;
          },
          in(col: string, vals: any[]) {
            record.ops.push({ op: "in", col, vals });
            return builder;
          },
          or(expr: string) {
            record.ops.push({ op: "or", expr });
            return builder;
          },
          order(col: string, opts: any) {
            record.ops.push({ op: "order", col, opts });
            return builder;
          },
          range(from: number, to: number) {
            record.ops.push({ op: "range", from, to });
            return builder;
          },
          then(resolve: any) {
            supaCaptured.push(record);
            const hasOnlyCode =
              record.selectClause === "code" &&
              !record.selectClause.includes("name");
            const rows = mockSupaRows.map((r) =>
              hasOnlyCode ? { code: r.code } : r,
            );
            return resolve({ data: rows, error: null });
          },
        };
        return builder;
      },
    };

    const adapter = new SupabaseSyncAdapter({ supabaseClient: mockSupabase });

    const supaBadFields = await adapter.fetchCourses({
      codes: ["19040112"],
      fields: ["__proto__", "constructor", "password", "encrypted_payload"],
    });
    assert.deepEqual(supaBadFields, [{}]);
    assert.deepEqual(Object.keys(supaBadFields?.[0] ?? {}), []);

    const supaCodeOnly = await adapter.fetchCourses({
      codes: ["19040112"],
      fields: ["code"],
    });
    assert.deepEqual(supaCodeOnly, [{ code: "19040112" }]);
    const firstSupaCodeOnly = supaCodeOnly?.[0];
    assert.ok(firstSupaCodeOnly);
    assert.equal(Object.hasOwn(firstSupaCodeOnly, "name"), false);
    assert.equal(Object.hasOwn(firstSupaCodeOnly, "type"), false);

    // limit <= 0 returns [] without issuing an unfiltered .range(0, 499) query
    const queriesBeforeLimit = supaCaptured.length;
    assert.deepEqual(await adapter.fetchCourses({ limit: 0 }), []);
    assert.deepEqual(await adapter.fetchCourses({ limit: -1 }), []);
    assert.deepEqual(await adapter.fetchCourses({ codes: [] }), []);
    assert.deepEqual(await adapter.fetchCourses({ codes: ["  "] }), []);
    assert.deepEqual(await adapter.fetchCourses({ search: ",()" }), []);
    assert.equal(supaCaptured.length, queriesBeforeLimit);

    // "(A, B)" emits a safe .or() filter without raw PostgREST delimiters
    const supaParen = await adapter.fetchCourses({ search: "(A, B)" });
    assert.equal(supaParen?.length, 1);
    const parenOr = supaCaptured[supaCaptured.length - 1].ops.find(
      (o: any) => o.op === "or",
    );
    assert.ok(parenOr);
    assert.equal(parenOr.expr, "code.ilike.%A%B%,name.ilike.%A%B%");

    // Through CourseRepository wired with mockSupabase
    await initDatabaseStore({
      dataDir: dir,
      supabaseClient: mockSupabase,
      disableLegacyMigration: true,
      force: true,
    });
    const { courseRepository: supaRepo } = getRepositories();
    assert.deepEqual(
      await supaRepo.getCourses({
        codes: ["19040112"],
        fields: ["__proto__", "constructor", "password", "encrypted_payload"],
      }),
      [{}],
    );
    assert.deepEqual(await supaRepo.getCourses({ limit: 0 }), []);
    assert.deepEqual(await supaRepo.getCourses({ limit: -1 }), []);
    assert.deepEqual(await supaRepo.getCourses({ codes: [] }), []);
    assert.deepEqual(await supaRepo.getCourses({ search: ",()" }), []);

    closeDatabaseStore();
  });

  test("9. Server.js awaits startServer(PORT), exports resolved http.Server, supports graceful shutdown, and exits non-zero on fatal boot failure", () => {
    const serverDir = path.join(mainTmpDir, "server-boot");
    mkdirSync(serverDir, { recursive: true });
    const serverUrl = pathToFileURL(path.join(REPO_ROOT, "Server.js")).href;

    const bootScript = `
      import http from "node:http";
      const { server } = await import(${JSON.stringify(serverUrl)});
      if (!server || server instanceof Promise || typeof server.then === "function") {
        throw new Error("Expected exported server to be a resolved http.Server, not a Promise");
      }
      if (!server.listening) {
        await new Promise((resolve, reject) => {
          server.once("listening", resolve);
          server.once("error", reject);
        });
      }
      const address = server.address();
      if (!address || typeof address === "string" || !address.port) {
        throw new Error("Expected bound TCP port");
      }
      const statusCode = await new Promise((resolve, reject) => {
        http.get(
          \`http://127.0.0.1:\${address.port}/api/health/live\`,
          { agent: false },
          (res) => {
            res.resume();
            res.on("end", () => resolve(res.statusCode));
          },
        ).on("error", reject);
      });
      if (statusCode !== 200) {
        throw new Error(\`Unexpected health status: \${statusCode}\`);
      }
      console.log(\`SERVER_LIVE:\${address.port}\`);
      process.emit("SIGTERM");
    `;

    const bootResult = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", bootScript],
      {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          NODE_ENV: "test",
          PORT: "0",
          PLANNER_DATA_DIR: serverDir,
          SQLITE_DB_PATH: path.join(serverDir, "planner.sqlite"),
        },
        encoding: "utf8",
        timeout: 30000,
      },
    );

    assert.equal(
      bootResult.status,
      0,
      `Expected clean SIGTERM shutdown exit 0, got ${bootResult.status}.\nSTDOUT:\n${bootResult.stdout}\nSTDERR:\n${bootResult.stderr}`,
    );
    assert.match(bootResult.stdout, /SERVER_LIVE:\d+/);
    assert.match(bootResult.stdout, /HTTP server closed\./);

    // Fatal boot failure: SQLITE_DB_PATH pointing to an existing directory causes initDatabaseStore() to fail
    const badSqliteDir = path.join(mainTmpDir, "not-a-sqlite-file");
    mkdirSync(badSqliteDir, { recursive: true });
    const failResult = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "Server.js")],
      {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          NODE_ENV: "test",
          PORT: "0",
          PLANNER_DATA_DIR: serverDir,
          SQLITE_DB_PATH: badSqliteDir,
        },
        encoding: "utf8",
        timeout: 30000,
      },
    );

    assert.notEqual(failResult.status, 0);
    assert.match(failResult.stderr, /Fatal server startup failure/i);
  });
});
