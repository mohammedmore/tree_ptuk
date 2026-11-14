import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";

const tempDir = mkdtempSync(join(os.tmpdir(), "ptuk-seat-sniper-test-"));
const tempSqlitePath = join(tempDir, "planner.sqlite");
process.env.PLANNER_DATA_DIR = tempDir;
process.env.SQLITE_DB_PATH = tempSqlitePath;
process.env.NODE_ENV = "test";

const [appMod, dbMod, sniperMod, vaultMod, browserPoolMod] = (await Promise.all(
  [
    import("../server/app.js"),
    import("../server/db.js"),
    import("../server/services/seatSniperService.js"),
    import("../server/services/securityVault.js"),
    import("../server/services/scrapers/edugateBrowserPool.js"),
  ],
)) as any[];

const app = appMod.default;
const { initDatabaseStore, closeDatabaseStore, upsertCatalogCourses } = dbMod;
const {
  checkTargetSeatsAvailability,
  snipeAndRegister,
  sqliteSaveTrackedSeats,
  sqliteGetTrackedSeats,
  sqliteRemoveTrackedSeat,
} = sniperMod;
const { signSessionToken } = vaultMod;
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
      code: "15200101",
      name: "القضية الفلسطينية",
      credits: 3,
      sections: [
        {
          sec: "1",
          instructor: "د. أحمد",
          room: "101",
          building: "الآداب",
          status: "مفتوحة",
          blocks: [{ days: ["الأحد"], start: 9, end: 10 }],
        },
        {
          sec: "2",
          instructor: "د. سارة",
          room: "102",
          building: "الآداب",
          status: "مفتوحة",
          capacity: 40,
          registered: 35,
          blocks: [{ days: ["الاثنين"], start: 11, end: 12 }],
        },
      ],
    },
    {
      code: "15200102",
      name: "اللغة العربية",
      credits: 3,
      sections: [
        {
          sec: "2",
          instructor: "د. خالد",
          room: "103",
          building: "الآداب",
          status: "مفتوحة",
          blocks: [{ days: ["الثلاثاء"], start: 10, end: 11 }],
        },
      ],
    },
  ]);
});

after(async () => {
  await closeSharedBrowser();
  closeDatabaseStore();
  rmSync(tempDir, { recursive: true, force: true });
});

test("seatSniper: checkTargetSeatsAvailability returns accurate seat calculations", async () => {
  const targets = [
    { courseCode: "15200101", sec: "1", courseName: "القضية الفلسطينية" },
    { courseCode: "15200101", sec: "2", courseName: "القضية الفلسطينية" },
    {
      courseCode: "NONEXISTENT_COURSE",
      sec: "1",
      courseName: "مساق غير موجود",
    },
  ];

  const results = await checkTargetSeatsAvailability(targets);
  assert.equal(results.length, 3);

  const unknownCapCourse = results[0];
  assert.equal(unknownCapCourse.courseCode, "15200101");
  assert.equal(unknownCapCourse.capacity, null);
  assert.equal(unknownCapCourse.registered, null);
  assert.equal(unknownCapCourse.available, null);
  assert.equal(unknownCapCourse.isFull, false);

  const knownCapCourse = results[1];
  assert.equal(knownCapCourse.courseCode, "15200101");
  assert.equal(knownCapCourse.capacity, 40);
  assert.equal(knownCapCourse.registered, 35);
  assert.equal(knownCapCourse.available, 5);
  assert.equal(knownCapCourse.isFull, false);

  const invalidCourse = results[2];
  assert.equal(invalidCourse.courseCode, "NONEXISTENT_COURSE");
  assert.equal(invalidCourse.isFull, true);
  assert.equal(invalidCourse.available, 0);
});

test("seatSniper: snipeAndRegister coordinates with cascading execution when seat is open", async () => {
  const result = await snipeAndRegister({
    studentId: "202110123",
    targetSeats: [{ courseCode: "15200101", sec: "1", courseName: "برمجة 1" }],
    autoExecute: true,
    demoMode: true,
  });

  assert.ok(result.checkedAt);
  assert.equal(result.totalChecked, 1);
  assert.equal(typeof result.openedCount, "number");
  assert.ok(Array.isArray(result.allSeats));
});

test("seatSniper: SQLite persistence saves, retrieves, and removes tracked seats", () => {
  const studentId = "202419999";
  const seats = [
    { courseCode: "15200101", sec: "1", courseName: "برمجة 1" },
    { courseCode: "15200102", sec: "2", courseName: "برمجة 2" },
  ];

  sqliteSaveTrackedSeats(studentId, seats);

  const saved = sqliteGetTrackedSeats(studentId);
  assert.equal(saved.length, 2);
  assert.equal(saved[0].courseCode, "15200101");
  assert.equal(saved[0].sec, "1");

  sqliteRemoveTrackedSeat(studentId, "15200101", "1");
  const afterRemove = sqliteGetTrackedSeats(studentId);
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].courseCode, "15200102");
});

test("seatSniper: POST /api/registration/snipe-check enforces security and executes check", async () => {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Missing Authorization header -> 401
    const unauthRes = await fetch(`${baseUrl}/api/registration/snipe-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "202110123",
        targetSeats: [{ courseCode: "15200101", sec: "1" }],
      }),
    });
    assert.equal(unauthRes.status, 401);

    // 2. Mismatched student ID -> 403 BOLA
    const attackerToken = signSessionToken({ studentId: "202119999" });
    const bolaRes = await fetch(`${baseUrl}/api/registration/snipe-check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${attackerToken}`,
      },
      body: JSON.stringify({
        studentId: "202110123", // caller claims to be someone else
        targetSeats: [{ courseCode: "15200101", sec: "1" }],
      }),
    });
    assert.equal(bolaRes.status, 403);

    // 3. Valid authenticated request -> 200
    const validToken = signSessionToken({ studentId: "202110123" });
    const validRes = await fetch(`${baseUrl}/api/registration/snipe-check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify({
        studentId: "202110123",
        targetSeats: [{ courseCode: "15200101", sec: "1" }],
        autoExecute: false,
      }),
    });
    assert.equal(validRes.status, 200);
    const data = await validRes.json();
    assert.equal(data.success, true);
    assert.equal(data.data.totalChecked, 1);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
