import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import type http from "node:http";
import "../server/index.d.ts";

const tempDir = mkdtempSync(join(os.tmpdir(), "ptuk-backend-api-test-"));
const tempSqlitePath = join(tempDir, "planner.sqlite");
process.env.PLANNER_DATA_DIR = tempDir;
process.env.SQLITE_DB_PATH = tempSqlitePath;
process.env.NODE_ENV = "test";

const [appMod, dbMod, portalMod, ptukScraperMod, vaultMod, browserPoolMod] =
  (await Promise.all([
    import("../server/app.js"),
    import("../server/db.js"),
    import("../server/services/studentPortalService.js"),
    import("../server/services/scrapers/ptukScraper.js"),
    import("../server/services/securityVault.js"),
    import("../server/services/scrapers/edugateBrowserPool.js"),
  ])) as any[];

const app = appMod.default;
const {
  initDatabaseStore,
  closeDatabaseStore,
  getCourses,
  getMajors,
  getMajorById,
  getSyncStatus,
  upsertCatalogCourses,
  updateSyncStatus,
  acquireSyncLock,
  releaseSyncLock,
  isSyncActive,
} = dbMod;
const { authenticateAndSyncStudent } = portalMod;
const { parseDays, parseScheduleBlocks } = ptukScraperMod;
const { maskStudentId } = vaultMod;
const { closeSharedBrowser } = browserPoolMod;

before(async () => {
  await initDatabaseStore({
    dataDir: tempDir,
    sqlitePath: tempSqlitePath,
    disableLegacyMigration: true,
    force: true,
  });

  await upsertCatalogCourses([
    {
      code: "12140101",
      name: "مقدمة في هندسة الحاسوب",
      type: "تخصص إجباري",
      credits: 3,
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
              rawTime: "09:00-10:30",
            },
          ],
        },
        {
          sec: "2",
          instructor: "د. سارة",
          room: "B102",
          building: "الهندسة",
          status: "مفتوحة",
          blocks: [
            {
              days: ["الاثنين", "الأربعاء"],
              start: 11,
              end: 12.5,
              rawTime: "11:00-12:30",
            },
          ],
        },
      ],
    },
    {
      code: "15200099",
      name: "إنجليزي إستدراكي",
      type: "استدراكي",
      credits: 3,
      sections: [
        {
          sec: "1",
          instructor: "أ. ريم",
          room: "A101",
          building: "الآداب",
          status: "مفتوحة",
          blocks: [
            { days: ["الأحد"], start: 8, end: 9, rawTime: "08:00-09:00" },
          ],
        },
      ],
    },
    {
      code: "13010006",
      name: "مهارات الحاسوب وتطبيقاته",
      type: "متطلب جامعة إجباري",
      credits: 1,
      sections: [
        {
          sec: "1",
          instructor: "أ. رامي",
          room: "L201",
          building: "الحاسوب",
          status: "مفتوحة",
          blocks: [
            { days: ["الاثنين"], start: 10, end: 11, rawTime: "10:00-11:00" },
          ],
        },
      ],
    },
    {
      code: "15200101",
      name: "القضية الفلسطينية",
      type: "متطلب جامعة إجباري",
      credits: 3,
      sections: [
        {
          sec: "1",
          instructor: "د. أحمد",
          room: "A202",
          building: "الآداب",
          status: "مفتوحة",
          blocks: [
            { days: ["الأحد"], start: 12, end: 13, rawTime: "12:00-13:00" },
          ],
        },
      ],
    },
  ]);

  updateSyncStatus({
    lastSyncTime: new Date().toISOString(),
    lastSyncStatus: "success",
  });
});

after(async () => {
  await closeSharedBrowser();
  closeDatabaseStore();
  rmSync(tempDir, { recursive: true, force: true });
});

test("db.js getCourses returns courses with sections and blocks", async () => {
  const courses = await getCourses();
  assert.ok(Array.isArray(courses));
  assert.ok(courses.length > 0, "Should return seeded courses");

  const cseCourse = courses.find((c: any) => c.code === "12140101");
  assert.ok(cseCourse, "Should find course 12140101");
  assert.ok(Array.isArray(cseCourse.sections));
  assert.ok(cseCourse.sections.length > 0, "Course should have sections");
  assert.ok(
    Array.isArray(cseCourse.sections[0].blocks),
    "Section should have blocks",
  );
});

test("db.js getCourses filters by course codes", async () => {
  const filtered = await getCourses({ codes: ["15200099", "13010006"] });
  assert.equal(filtered.length, 2);
  const codes = filtered.map((c: any) => c.code);
  assert.ok(codes.includes("15200099"));
  assert.ok(codes.includes("13010006"));
});

test("db.js getMajors returns array and has purged legacy dummy majors", () => {
  const majors = getMajors();
  assert.ok(Array.isArray(majors));
  const legacyIds = majors.map((m: any) => m.id);
  assert.ok(!legacyIds.includes("cse"), "Should have purged dummy cse");
  assert.ok(!legacyIds.includes("swe"), "Should have purged dummy swe");
  assert.ok(!legacyIds.includes("cs"), "Should have purged dummy cs");
  assert.ok(!legacyIds.includes("ee"), "Should have purged dummy ee");
});

test("db.js getSyncStatus returns valid tracking metadata", () => {
  const status = getSyncStatus();
  assert.ok(status);
  assert.equal(typeof status.totalCourses, "number");
  assert.ok(status.totalCourses > 0);
  assert.ok(status.lastSyncTime !== null);
});

test("studentPortalService handles authentication, dynamically creates cohort major with clean plan, and excludes remedial hours", async () => {
  const student = await authenticateAndSyncStudent("202110123", "demo", {
    demoMode: true,
  });
  assert.ok(student);
  assert.equal(student.studentId, "202110123");
  assert.equal(student.cohortYear, "2021");
  assert.ok(
    student.majorId.includes("2021"),
    "Major ID should incorporate cohort year",
  );
  assert.ok(Array.isArray(student.passedCourseIds));
  assert.ok(student.passedCourseIds.length > 10, "Should have passed courses");
  assert.ok(
    student.passedCourseIds.includes("15200099"),
    "Should include English remedial (15200099)",
  );
  assert.ok(
    student.passedCourseIds.includes("13010006"),
    "Should include Computer Skills (13010006)",
  );

  // Remedial hours (15200099 / 15200098) must NOT be included in earned credits;
  // 13010006 (Computer Skills, 1 credit) is degree-bearing.
  const totalPassedWithRemedial = student.passedCourseIds.reduce(
    (sum: number, id: string) => {
      return sum + (id === "15200099" ? 3 : 0);
    },
    0,
  );
  assert.ok(totalPassedWithRemedial >= 3, "Passed English remedial (15200099)");
  const allCompletedSum = (student.planCourses || [])
    .filter((c: any) => student.passedCourseIds.includes(c.id))
    .reduce((sum: number, c: any) => sum + (c.credits || 0), 0);
  assert.equal(
    student.earnedCredits,
    allCompletedSum - 3,
    "Earned credits must exclude 3 credits of remedial 15200099 while counting 13010006",
  );

  // Verify the dynamically saved clean general major in database
  const cleanMajor = getMajorById(student.majorId);
  assert.ok(cleanMajor, "Clean major must be registered in database");
  assert.equal(cleanMajor.cohortYear, "2021");
  assert.ok(Array.isArray(cleanMajor.courses));
  assert.ok(cleanMajor.courses.length > 50);

  // General curriculum must be clean: NO student grades or student completion status
  for (const course of cleanMajor.courses) {
    assert.equal(
      course.grade,
      undefined,
      `Course ${course.id} must not have student grade in general plan`,
    );
    assert.equal(
      course.status,
      undefined,
      `Course ${course.id} must not have student status in general plan`,
    );
  }

  // Major (or its canonical CSE listing) is listed in getMajors for guests and other students
  const availableMajors = getMajors();
  const foundInList = availableMajors.find(
    (m: any) => m.id === student.majorId || m.name === cleanMajor.name,
  );
  assert.ok(foundInList, "Saved major should appear in getMajors()");
  assert.ok(foundInList.cohortYear, "Listed major should include cohortYear");

  assert.ok(
    Array.isArray((student as any).exemptionExams),
    "Student profile must include exemptionExams",
  );
  assert.ok(Array.isArray(student.enrolledCourses));
  assert.equal(typeof student.gpa, "number");
  assert.ok(student.studentName, "Student profile must include studentName");
  assert.ok(
    student.academicStatus,
    "Student profile must include academicStatus",
  );
});

test("ptukScraper parseDays accurately parses real Edugate day abbreviations", () => {
  assert.deepEqual(parseDays("[ 09:00_10:00 ] أح ثلا خمـ"), [
    "الأحد",
    "الثلاثاء",
    "الخميس",
  ]);
  assert.deepEqual(parseDays("[ 11:00_12:00 ] أح ثلا"), ["الأحد", "الثلاثاء"]);
  assert.deepEqual(parseDays("[ 09:30_11:00 ] اث ار"), ["الاثنين", "الأربعاء"]);
  assert.deepEqual(parseDays("08:30-09:30 ح ث خ"), [
    "الأحد",
    "الثلاثاء",
    "الخميس",
  ]);
  assert.deepEqual(parseDays("09:30-11:00 ن ر"), ["الاثنين", "الأربعاء"]);
  assert.deepEqual(parseDays("[ 10:00_13:00 ] سب"), ["السبت"]);
  assert.deepEqual(parseDays("[ 08:00_10:00 ] جمـ"), ["الجمعة"]);
  assert.deepEqual(parseDays("[ 12:00_13:00 ] جمـ سب"), ["الجمعة", "السبت"]);

  const multiBlocks = parseScheduleBlocks(
    "[ 09:00_10:00 ] ثلا خمـ[ 10:00_11:00 ] ثلا",
  );
  assert.equal(multiBlocks.length, 2);
  assert.deepEqual(multiBlocks[0].days, ["الثلاثاء", "الخميس"]);
  assert.equal(multiBlocks[0].start, 9);
  assert.equal(multiBlocks[0].end, 10);
  assert.deepEqual(multiBlocks[1].days, ["الثلاثاء"]);
  assert.equal(multiBlocks[1].start, 10);
  assert.equal(multiBlocks[1].end, 11);
});

test("db.js sync lock prevents concurrent sync executions", () => {
  assert.equal(isSyncActive(), false);
  assert.equal(acquireSyncLock(), true);
  assert.equal(isSyncActive(), true);
  assert.equal(
    acquireSyncLock(),
    false,
    "Second concurrent lock acquisition must fail",
  );

  releaseSyncLock();
  assert.equal(isSyncActive(), false);
});

test("registrationEngine prewarms session successfully", async () => {
  const { prewarmSession } =
    await import("../server/services/registrationEngine.js");
  const res = await prewarmSession({ studentId: "202310123", demoMode: true });
  assert.ok(res.success);
  assert.equal(res.sessionReady, true);
  assert.equal(typeof res.pingMs, "number");
});

test("registrationEngine executes batch with cascading fallback from Plan A to Plan B when section is full", async () => {
  const { executeRegistrationBatch } =
    await import("../server/services/registrationEngine.js");
  const plans = {
    A: {
      id: "A",
      title: "الخطة الأساسية",
      description: "",
      totalCredits: 3,
      estimatedTuition: 75,
      items: [
        {
          courseId: "12140101",
          courseName: "برمجة 1",
          section: "1", // Simulated full in demo mode
          credits: 3,
          priority: 1,
        },
      ],
    },
    B: {
      id: "B",
      title: "الخطة البديلة",
      description: "",
      totalCredits: 3,
      estimatedTuition: 75,
      items: [
        {
          courseId: "12140101",
          courseName: "برمجة 1",
          section: "2", // Alternative available section!
          credits: 3,
          priority: 1,
        },
      ],
    },
    C: {
      id: "C",
      title: "خطة الطوارئ",
      description: "",
      totalCredits: 0,
      estimatedTuition: 0,
      items: [],
    },
  };

  const summary = await executeRegistrationBatch({
    studentId: "202310123",
    plans,
    options: { demoMode: true, autoFallbackOnFull: true, targetPlan: "A" },
  });

  assert.ok(summary);
  assert.equal(summary.status, "completed");
  assert.equal(summary.registeredCount, 1);
  assert.equal(summary.failedCount, 0);
  assert.equal(summary.items.length, 1);
  assert.equal(summary.items[0].status, "registered");
  assert.equal(summary.items[0].fallbackUsed, true);
  assert.equal(summary.items[0].effectivePlan, "B");
  assert.equal(summary.items[0].effectiveSection, "2");
  assert.ok(summary.diagnostics.length > 0);
});

test("registrationEngine testRegistrationRequest verifies payload without actual registration and detects section errors", async () => {
  const { testRegistrationRequest } =
    await import("../server/services/registrationEngine.js");
  const testPlan = {
    id: "A",
    title: "خطة 1",
    description: "",
    totalCredits: 3,
    estimatedTuition: 75,
    items: [
      {
        courseId: "12140101",
        courseName: "مقدمة في هندسة الحاسوب",
        section: "99",
        credits: 3,
        priority: 1,
      },
      {
        courseId: "15200101",
        courseName: "القضية الفلسطينية",
        section: "1",
        credits: 3,
        priority: 2,
      },
    ],
  };

  const result = await testRegistrationRequest({
    studentId: "202310123",
    plan: testPlan,
    demoMode: true,
  });

  assert.ok(result);
  assert.equal(result.dryRun, true);
  assert.equal(typeof result.pingMs, "number");
  assert.equal(result.requestDetails.method, "POST");
  assert.ok(result.requestDetails.endpoint.includes("edugate.ptuk.edu.ps"));
  assert.equal(result.requestDetails.payloadData.studentNo, "202310123");
  assert.equal(
    result.requestDetails.headers.Cookie?.includes("202310123"),
    false,
  );
  assert.ok(
    result.requestDetails.headers.Cookie?.includes(maskStudentId("202310123")),
  );
  assert.equal(result.validatedItems.length, 2);
  assert.equal(result.validatedItems[0]?.isValid, false);
  assert.equal(result.validatedItems[1]?.isValid, true);
  assert.equal(result.validatedItems[1]?.seatsAvailable, null);
  assert.equal(result.statusCategory, "warning");
  assert.equal(result.errorType, "SECTION_NOT_FOUND");
});

test("database maintenance and sqlite optimization execute cleanly", async () => {
  const { optimizeSqliteDb } = await import("../server/sqliteDb.js");
  const { runDatabaseMaintenance } =
    await import("../server/services/scheduler.js");

  const optResult = optimizeSqliteDb();
  assert.equal(optResult, true);

  const maintenanceResult = await runDatabaseMaintenance();
  assert.ok(maintenanceResult.success);
  assert.equal(typeof maintenanceResult.prunedSharedSchedules, "number");
});

test("sqliteDb getSqliteMetrics returns accurate storage and count analytics", async () => {
  const { getSqliteMetrics, sqliteUpsertCohortPlan, sqliteGetCohortPlan } =
    await import("../server/sqliteDb.js");

  const metrics = getSqliteMetrics();
  assert.ok(metrics);
  assert.equal(typeof metrics.sizeBytes, "number");
  assert.ok(metrics.sizeFormatted.includes("MB"));
  assert.ok(typeof metrics.tableCounts.courses === "number");
  assert.ok(typeof metrics.tableCounts.sections === "number");
  assert.ok(typeof metrics.tableCounts.students === "number");

  // Test cohort plans persistence roundtrip in SQLite
  const testMajorId = "cse_test";
  const testYear = "2024";
  const planData = { title: "CSE Plan 2024", semesters: [] };

  sqliteUpsertCohortPlan(testMajorId, testYear, planData);
  const retrieved = sqliteGetCohortPlan(testMajorId, testYear);
  assert.ok(retrieved);
  assert.equal(retrieved.title, "CSE Plan 2024");
});

test("edugateCircuitBreaker trips to OPEN on upstream failures and resets on success", async () => {
  const { edugateCircuitBreaker } =
    await import("../server/utils/circuitBreaker.js");

  edugateCircuitBreaker.reset();
  assert.equal(edugateCircuitBreaker.canExecute().allowed, true);
  assert.equal(edugateCircuitBreaker.getStatus().state, "CLOSED");

  // User auth errors should NOT trip the breaker
  edugateCircuitBreaker.recordFailure(new Error("بيانات الدخول غير صحيحة"));
  assert.equal(edugateCircuitBreaker.getStatus().consecutiveFailures, 0);

  // Upstream network failures DO trip the breaker
  edugateCircuitBreaker.recordFailure(
    new Error("ETIMEDOUT connecting to edugate.ptuk.edu.ps:443"),
  );
  edugateCircuitBreaker.recordFailure(new Error("502 Bad Gateway"));
  edugateCircuitBreaker.recordFailure(new Error("Connection reset by peer"));

  assert.equal(edugateCircuitBreaker.getStatus().consecutiveFailures, 3);
  const check = edugateCircuitBreaker.canExecute();
  assert.equal(check.allowed, false);
  assert.ok(check.reason?.includes("Circuit Breaker Tripped"));

  // Reset and verify recovery
  edugateCircuitBreaker.recordSuccess();
  assert.equal(edugateCircuitBreaker.getStatus().state, "CLOSED");
  assert.equal(edugateCircuitBreaker.canExecute().allowed, true);
});

test("GET /api/health reports comprehensive database metrics and circuit status", async () => {
  const http = await import("node:http");
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();

    assert.equal(data.status, "healthy");
    assert.ok(data.database.sqliteHealthy);
    assert.ok(data.database.metrics);
    assert.ok(data.database.metrics.sizeFormatted);
    assert.ok(data.circuitBreaker);
    assert.equal(data.circuitBreaker.edugate.state, "CLOSED");
  } finally {
    (server as http.Server).closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("GET /api/registration/stream establishes real-time SSE connection and receives broadcast events", async () => {
  const http = await import("node:http");
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const { broadcastRegistrationEvent, closeAllSseClients } =
    await import("../server/routes/registration.js");

  const controller = new AbortController();
  try {
    const res = await fetch(`${baseUrl}/api/registration/stream`, {
      signal: controller.signal,
    });

    assert.equal(res.status, 200);
    assert.ok(res.headers.get("content-type")?.includes("text/event-stream"));

    const reader = res.body?.getReader();
    assert.ok(reader, "Should have a readable stream body");

    const firstChunk = await reader.read();
    const text = new TextDecoder().decode(firstChunk.value);
    assert.ok(text.includes("event: connected"));
    assert.ok(text.includes('"status":"connected"'));

    // Test broadcasting to the active SSE client
    broadcastRegistrationEvent("seat_update", {
      courseCode: "12140101",
      opened: true,
    });

    const secondChunk = await reader.read();
    const secondText = new TextDecoder().decode(secondChunk.value);
    assert.ok(secondText.includes("event: seat_update"));
    assert.ok(secondText.includes("12140101"));

    // Test graceful shutdown termination
    closeAllSseClients();
    const thirdChunk = await reader.read();
    const thirdText = new TextDecoder().decode(thirdChunk.value);
    assert.ok(thirdText.includes("event: shutdown"));
  } finally {
    controller.abort();
    (server as http.Server).closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("GET /api/docs and /api/docs/ui serve complete OpenAPI 3.1 specification and HTML developer portal", async () => {
  const http = await import("node:http");
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. JSON Specification
    const resJson = await fetch(`${baseUrl}/api/docs`, {
      headers: { Accept: "application/json" },
    });
    assert.equal(resJson.status, 200);
    const spec = await resJson.json();
    assert.equal(spec.openapi, "3.1.0");
    assert.ok(spec.info?.title?.includes("PTUK"));
    assert.ok(spec.paths["/courses"]);
    assert.ok(spec.paths["/courses/{code}"]);
    assert.ok(spec.paths["/student/sync"]);
    assert.ok(spec.paths["/registration/stream"]);
    assert.ok(spec.paths["/registration/execute"]);
    assert.ok(spec.paths["/registration/snipe-check"]);
    assert.ok(spec.paths["/calendar"]);
    assert.ok(spec.paths["/sync/status"]);

    // 2. HTML UI Portal at /api/docs/ui
    const resUi = await fetch(`${baseUrl}/api/docs/ui`);
    assert.equal(resUi.status, 200);
    assert.ok(resUi.headers.get("content-type")?.includes("text/html"));
    const html = await resUi.text();
    assert.ok(html.includes("PTUK Academic Planner"));
    assert.ok(html.includes("OpenAPI 3.1.0"));
    assert.ok(html.includes("apiSearch"));

    // 3. GET /api/docs with Accept: text/html content-negotiation
    const resNegotiated = await fetch(`${baseUrl}/api/docs`, {
      headers: { Accept: "text/html" },
    });
    assert.equal(resNegotiated.status, 200);
    assert.ok(resNegotiated.headers.get("content-type")?.includes("text/html"));

    // 4. GET /api/docs/json
    const resExplicitJson = await fetch(`${baseUrl}/api/docs/json`);
    assert.equal(resExplicitJson.status, 200);
    const explicitSpec = await resExplicitJson.json();
    assert.equal(explicitSpec.openapi, "3.1.0");
  } finally {
    (server as http.Server).closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
