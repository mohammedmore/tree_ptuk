import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

// Configure isolated temporary SQLite directory BEFORE importing server modules
const tempDir = mkdtempSync(join(os.tmpdir(), "ptuk-m2-3-test-"));
const tempSqlitePath = join(tempDir, "planner.sqlite");
process.env.PLANNER_DATA_DIR = tempDir;
process.env.SQLITE_DB_PATH = tempSqlitePath;
process.env.NODE_ENV = "test";

const [
  db,
  poolMod,
  sessionMod,
  portalMod,
  transcriptMod,
  liveRegMod,
  engineMod,
  sniperMod,
  idempotencyMod,
  timeParserJs,
  timeParserTs,
  securityVault,
  calendarScraperMod,
] = (await Promise.all([
  import("../server/db.js"),
  import("../server/services/scrapers/edugateBrowserPool.js"),
  import("../server/services/scrapers/edugateSession.js"),
  import("../server/services/studentPortalService.js"),
  import("../server/services/portal/TranscriptParser.js"),
  import("../server/services/scrapers/edugateLiveRegistration.js"),
  import("../server/services/registrationEngine.js"),
  import("../server/services/seatSniperService.js"),
  import("../server/services/registration/idempotencyStore.js"),
  import("../server/services/scheduleTimeParser.js"),
  import("../src/core/scheduleTimeParser.ts"),
  import("../server/services/securityVault.js"),
  import("../server/services/scrapers/academicCalendarScraper.js"),
])) as any[];

const { EdugateBrowserPool, closeSharedBrowser } = poolMod;
const { EdugateSession, withSession } = sessionMod;
const { authenticateAndSyncStudent } = portalMod;
const { TranscriptParser } = transcriptMod;
const { executeRealEdugateRegistration } = liveRegMod;
const { executeRegistrationBatch, testRegistrationRequest } = engineMod;
const { checkTargetSeatsAvailability, snipeAndRegister } = sniperMod;
const {
  clearRegistrationIdempotencyStore,
  acquireIdempotencyLock,
  releaseIdempotencyLock,
  getScopedIdempotencyKey,
} = idempotencyMod;
const { maskStudentId } = securityVault;
const { scrapeAcademicCalendar, AUTHENTIC_FALLBACK_CALENDAR } =
  calendarScraperMod;

before(async () => {
  await db.initDatabaseStore({
    dataDir: tempDir,
    sqlitePath: tempSqlitePath,
    disableLegacyMigration: true,
    force: true,
  });

  await db.upsertCatalogCourses([
    {
      code: "15200101",
      name: "القضية الفلسطينية",
      credits: 3,
      sections: [
        {
          sec: "1",
          instructor: "د. أحمد",
          room: "101",
          building: "المبنى الرئيسي",
          status: "مفتوحة",
          blocks: [{ days: ["أح", "ثلا"], start: 9, end: 10.5 }],
        },
        {
          sec: "2",
          instructor: "د. سارة",
          room: "102",
          building: "المبنى الرئيسي",
          status: "مفتوحة",
          capacity: 45,
          registered: 40,
          blocks: [{ days: ["اث", "ار"], start: 11, end: 12.5 }],
        },
      ],
    },
  ]);
});

after(async () => {
  await closeSharedBrowser();
  db.closeDatabaseStore();
  rmSync(tempDir, { recursive: true, force: true });
});

describe("M2.3: EdugateBrowserPool & EdugateSession Leak/Refcount/Mutex Safety", () => {
  test("EdugateSession.open() closes launched browser on mid-open failure (no leak)", async () => {
    let browserClosed = false;
    let contextClosed = false;
    const mockLauncher = {
      async launch() {
        return {
          async newContext() {
            return {
              setDefaultTimeout() {},
              async route() {
                throw new Error("route setup exploded");
              },
              async newPage() {
                return {};
              },
              async close() {
                contextClosed = true;
              },
            };
          },
          async close() {
            browserClosed = true;
          },
        };
      },
    };

    const session = new EdugateSession({
      isolatedBrowser: true,
      launcher: mockLauncher,
    });

    await assert.rejects(() => session.open(), /route setup exploded/);
    assert.equal(
      contextClosed,
      true,
      "Context must be closed on open() failure",
    );
    assert.equal(
      browserClosed,
      true,
      "Browser must be closed on open() failure",
    );
  });

  test("EdugateBrowserPool deduplicates concurrent launches, guards double-release, and honors activeContexts before idle close", async () => {
    let launchCount = 0;
    let browserClosedCount = 0;
    let ctxSeq = 0;

    const mockLauncher = {
      async launch() {
        launchCount++;
        await new Promise((r) => setTimeout(r, 25));
        let connected = true;
        return {
          isConnected: () => connected,
          async newContext() {
            const id = ++ctxSeq;
            return {
              id,
              setDefaultTimeout() {},
              async route() {},
              async newPage() {
                return { id };
              },
              async close() {},
            };
          },
          async close() {
            connected = false;
            browserClosedCount++;
          },
        };
      },
    };

    const pool = new EdugateBrowserPool({
      launcher: mockLauncher,
      idleTimeoutMs: 40,
    });

    const [h1, h2] = await Promise.all([
      pool.acquireContext(),
      pool.acquireContext(),
    ]);
    assert.equal(launchCount, 1, "Concurrent acquireContext must launch once");
    assert.equal(pool.getStats().activeContexts, 2);

    // Release first context & double-release it (must stay at 1, not 0)
    await pool.releaseContext(h1.context);
    await pool.releaseContext(h1.context);
    assert.equal(pool.getStats().activeContexts, 1);

    // Wait longer than idleTimeoutMs while second context is still active
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(
      browserClosedCount,
      0,
      "Idle timer must NOT close browser while activeContexts > 0",
    );

    // Release second context -> idle timer triggers closeAll()
    await pool.releaseContext(h2.context);
    assert.equal(pool.getStats().activeContexts, 0);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(
      browserClosedCount,
      1,
      "Idle timer must close browser after activeContexts reaches 0",
    );
  });

  test("EdugateBrowserPool.withStudentContext serializes same studentId while allowing different students concurrently", async () => {
    const events: string[] = [];
    let activeForA = 0;
    let maxActiveForA = 0;
    let overlapBetweenAAndB = false;
    let activeB = false;

    const mockLauncher = {
      async launch() {
        return {
          isConnected: () => true,
          async newContext() {
            return {
              setDefaultTimeout() {},
              async route() {},
              async newPage() {
                return {};
              },
              async close() {},
            };
          },
          async close() {},
        };
      },
    };

    const pool = new EdugateBrowserPool({
      launcher: mockLauncher,
      idleTimeoutMs: 5000,
    });

    await Promise.all([
      pool.withStudentContext("202110123", async () => {
        activeForA++;
        maxActiveForA = Math.max(maxActiveForA, activeForA);
        events.push("A1-start");
        if (activeB) overlapBetweenAAndB = true;
        await new Promise((r) => setTimeout(r, 25));
        if (activeB) overlapBetweenAAndB = true;
        await new Promise((r) => setTimeout(r, 25));
        if (activeB) overlapBetweenAAndB = true;
        events.push("A1-end");
        activeForA--;
      }),
      pool.withStudentContext("202110123", async () => {
        activeForA++;
        maxActiveForA = Math.max(maxActiveForA, activeForA);
        events.push("A2-start");
        await new Promise((r) => setTimeout(r, 20));
        events.push("A2-end");
        activeForA--;
      }),
      pool.withStudentContext("202299999", async () => {
        activeB = true;
        events.push("B-start");
        if (activeForA > 0) overlapBetweenAAndB = true;
        await new Promise((r) => setTimeout(r, 15));
        if (activeForA > 0) overlapBetweenAAndB = true;
        await new Promise((r) => setTimeout(r, 15));
        if (activeForA > 0) overlapBetweenAAndB = true;
        events.push("B-end");
        activeB = false;
      }),
    ]);

    assert.equal(
      maxActiveForA,
      1,
      "Same studentId must be strictly serialized",
    );
    assert.equal(
      events.indexOf("A1-end") < events.indexOf("A2-start"),
      true,
      "Second call for same studentId must wait until first completes",
    );
    assert.equal(
      overlapBetweenAAndB,
      true,
      "Different studentIds must execute concurrently",
    );

    await pool.closeAll();
  });

  test("withSession serializes when studentId option is supplied", async () => {
    const order: string[] = [];
    const mockLauncher = {
      async launch() {
        return {
          isConnected: () => true,
          async newContext() {
            return {
              setDefaultTimeout() {},
              async route() {},
              async newPage() {
                return {};
              },
              async close() {},
            };
          },
          async close() {},
        };
      },
    };

    await Promise.all([
      withSession(
        async () => {
          order.push("s1-start");
          await new Promise((r) => setTimeout(r, 25));
          order.push("s1-end");
        },
        { studentId: "202110555", launcher: mockLauncher },
      ),
      withSession(
        async () => {
          order.push("s2-start");
          order.push("s2-end");
        },
        { studentId: "202110555", launcher: mockLauncher },
      ),
    ]);

    assert.deepEqual(order, ["s1-start", "s1-end", "s2-start", "s2-end"]);
  });
});

describe("M2.3: TranscriptParser HTML Fixture Suite", () => {
  test("parses multi-semester HTML with Arabic-Indic digits, chronological retake override, -1 exemptions, and remedial exclusions (13010006 degree-bearing)", () => {
    const parser = new TranscriptParser();
    const transcriptHtml = `
      <html dir="rtl">
        <body>
          <div>المعدل التراكمي: ٨٢.٥</div>
          <fieldset>
            <legend>الفصل الأول ٢٠٢١/٢٠٢٢</legend>
            <table>
              <thead>
                <tr><th>رمز المقرر</th><th>اسم المقرر</th><th>الساعات</th><th>العلامة</th><th>التقدير</th></tr>
              </thead>
              <tbody>
                <tr><td>19040113</td><td>برمجة حاسوب 1</td><td>٣</td><td>٤٢</td><td>راسب</td></tr>
                <tr><td>15200099</td><td>إنجليزي إستدراكي</td><td>٣</td><td>٧٥</td><td>ناجح</td></tr>
                <tr><td>13010006</td><td>مهارات الحاسوب وتطبيقاته</td><td>١</td><td>معفى</td><td>معفى</td></tr>
              </tbody>
            </table>
          </fieldset>
          <fieldset>
            <legend>الفصل الثاني ٢٠٢١/٢٠٢٢</legend>
            <table>
              <thead>
                <tr><th>رمز المقرر</th><th>اسم المقرر</th><th>الساعات</th><th>العلامة</th><th>التقدير</th></tr>
              </thead>
              <tbody>
                <tr><td>19040113</td><td>برمجة حاسوب 1</td><td>٣</td><td>٨٥</td><td>ناجح</td></tr>
                <tr><td>15200101</td><td>القضية الفلسطينية</td><td>٣</td><td>٩٠</td><td>ناجح</td></tr>
              </tbody>
            </table>
          </fieldset>
        </body>
      </html>
    `;

    const exemptionHtml = `
      <table>
        <thead>
          <tr><th>اسم الامتحان</th><th>الفصل</th><th>المقررات المعفاة</th><th>النتيجة</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>امتحان مستوى انجليزي</td>
            <td>20211</td>
            <td>15200099,15200106</td>
            <td>ناجح</td>
          </tr>
        </tbody>
      </table>
    `;

    const { semesterTables, parsedGpa } =
      parser.parseTranscriptHtml(transcriptHtml);
    assert.equal(parsedGpa, 82.5);
    assert.equal(semesterTables.length, 2);

    const { passedCourseCodes } = parser.parseExemptionHtml(exemptionHtml);
    assert.equal(passedCourseCodes.has("15200099"), true);
    assert.equal(passedCourseCodes.has("15200106"), true);

    const parsed = parser.parseTranscriptTables({
      semesterTables,
      parsedGpa: null,
      scrapedExams: [
        {
          examName: "امتحان مستوى انجليزي",
          semester: "20211",
          exemptedCoursesRaw: "15200099,15200106",
          passedRaw: "ناجح",
          cells: ["امتحان مستوى انجليزي", "20211", "15200099,15200106", "ناجح"],
          text: "امتحان مستوى انجليزي 20211 15200099,15200106 ناجح",
        },
      ],
    });

    // Chronological retake overrides earlier failure
    assert.equal(parsed.passedCourseIds.has("19040113"), true);
    assert.equal(parsed.failedCourseIds.has("19040113"), false);
    assert.equal(parsed.courseGrades["19040113"], 85);

    // Non-numeric exempted course gets -1 and is excluded from GPA calculation
    assert.equal(parsed.courseGrades["13010006"], -1);
    assert.equal(parsed.courseGrades["15200106"], -1);

    // Earned credits: 19040113 (3) + 15200101 (3) + 13010006 (1, degree-bearing!) + 15200106 (3) = 10
    // Remedial 15200099 MUST be excluded!
    assert.equal(parsed.earnedCredits, 10);

    // Calculated GPA only uses numeric non-remedial courses: (85*3 + 90*3) / 6 = 87.5
    assert.equal(parsed.gpa, 87.5);
  });
});

interface FakePortalConfig {
  mode?: "open" | "financial_hold" | "window_closed" | "missing_controls";
  initialRows?: Array<{
    courseId: string;
    courseName: string;
    section: string;
  }>;
  onAdd?: (
    courseId: string,
    section: string,
    state: {
      rows: Array<{ courseId: string; courseName: string; section: string }>;
    },
  ) => { growl?: string; addRow?: boolean };
  onSubmit?: (state: {
    rows: Array<{ courseId: string; courseName: string; section: string }>;
  }) => { growl?: string; dropCourseIds?: string[] };
}

async function startFakePortalServer(config: FakePortalConfig) {
  let submitCount = 0;
  const state = {
    rows: [...(config.initialRows || [])],
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");

    if (
      req.method === "GET" &&
      url.pathname === "/student/onlineRegistration"
    ) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });

      if (config.mode === "financial_hold") {
        res.end(
          `<html><body><p>لا يمكنك التسجيل حالياً: يرجى مراجعة الدائرة المالية لتسديد الرسوم.</p></body></html>`,
        );
        return;
      }
      if (config.mode === "window_closed") {
        res.end(
          `<html><body><p>فترة التسجيل غير متاحة حالياً حسب التقويم الأكاديمي.</p></body></html>`,
        );
        return;
      }
      if (config.mode === "missing_controls") {
        res.end(
          `<html><body><form><div>صفحة تسجيل غير معروفة بدون أزرار</div></form></body></html>`,
        );
        return;
      }

      const initialRowsJson = JSON.stringify(state.rows);
      res.end(`
        <!doctype html>
        <html dir="rtl">
          <head><meta charset="utf-8" /></head>
          <body>
            <div class="ui-growl-message" id="growl"></div>
            <form id="regForm">
              <input id="courseCodeInput" name="courseCode" type="text" />
              <input id="sectionInput" name="sectionNo" type="text" />
              <button type="button" id="addBtn">إضافة</button>
              <button type="button" id="submitBtn">تثبيت</button>
            </form>
            <table id="registeredTable">
              <thead><tr><th>رمز المقرر</th><th>اسم المقرر</th><th>الشعبة</th></tr></thead>
              <tbody id="contents:registeredCourses_data"></tbody>
            </table>
            <script>
              var pendingAjax = 0;
              window.PrimeFaces = {
                ajax: {
                  Queue: {
                    isEmpty: function() { return pendingAjax === 0; }
                  }
                }
              };
              function renderRows(rows) {
                var tbody = document.getElementById("contents:registeredCourses_data");
                tbody.innerHTML = "";
                rows.forEach(function(r) {
                  var tr = document.createElement("tr");
                  tr.setAttribute("data-course-id", r.courseId);
                  tr.setAttribute("data-section", r.section);
                  tr.innerHTML = "<td>" + r.courseId + "</td><td>" + (r.courseName || "") + "</td><td>" + r.section + "</td>";
                  tbody.appendChild(tr);
                });
              }
              renderRows(${initialRowsJson});

              document.getElementById("addBtn").addEventListener("click", async function() {
                var courseId = document.getElementById("courseCodeInput").value.trim();
                var section = document.getElementById("sectionInput").value.trim();
                pendingAjax++;
                try {
                  var resp = await fetch("/api/fake-add", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ courseId: courseId, section: section })
                  });
                  var data = await resp.json();
                  document.getElementById("growl").textContent = data.growl || "";
                  renderRows(data.rows || []);
                } finally {
                  pendingAjax = Math.max(0, pendingAjax - 1);
                }
              });

              document.getElementById("submitBtn").addEventListener("click", async function() {
                pendingAjax++;
                try {
                  var resp = await fetch("/api/fake-submit", { method: "POST" });
                  var data = await resp.json();
                  document.getElementById("growl").textContent = data.growl || "";
                  renderRows(data.rows || []);
                } finally {
                  pendingAjax = Math.max(0, pendingAjax - 1);
                }
              });
            </script>
          </body>
        </html>
      `);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/fake-add") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        const { courseId, section } = JSON.parse(body || "{}");
        const outcome = config.onAdd
          ? config.onAdd(courseId, section, state)
          : { growl: "", addRow: true };
        if (outcome.addRow) {
          state.rows.push({
            courseId,
            courseName: `Course ${courseId}`,
            section,
          });
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            growl: outcome.growl || "",
            rows: state.rows,
          }),
        );
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/fake-submit") {
      submitCount++;
      const outcome = config.onSubmit
        ? config.onSubmit(state)
        : { growl: "تم تثبيت التسجيل بنجاح" };
      if (outcome.dropCourseIds?.length) {
        state.rows = state.rows.filter(
          (r) => !outcome.dropCourseIds!.includes(r.courseId),
        );
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          growl: outcome.growl || "",
          rows: state.rows,
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  return {
    portalUrl: `http://127.0.0.1:${addr.port}/student/onlineRegistration`,
    getSubmitCount: () => submitCount,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

describe("M2.3: edugateLiveRegistration Against Real Headless Playwright + Fake HTTP Portal", () => {
  test("pre-batch snapshot & section-aware check: pre-existing section 1 does NOT falsely verify requested section 2", async () => {
    const portal = await startFakePortalServer({
      initialRows: [
        { courseId: "15200101", courseName: "القضية الفلسطينية", section: "1" },
      ],
      onAdd: () => ({
        growl: "الشعبة مغلقة واكتمل عددها",
        addRow: false,
      }),
    });

    try {
      const result = await executeRealEdugateRegistration({
        studentId: "202110777",
        password: "secret",
        items: [
          {
            courseId: "15200101",
            courseName: "القضية الفلسطينية",
            section: "2",
          },
        ],
        options: {
          portalUrl: portal.portalUrl,
          autoFallbackOnFull: false,
        },
      });

      assert.equal(result.status, "failed");
      assert.equal(result.registeredCount, 0);
      assert.equal(result.items[0].verified, false);
      assert.equal(result.items[0].status, "failed");
      assert.equal(result.items[0].errorCode, "SECTION_FULL");
      assert.equal(portal.getSubmitCount(), 0);
    } finally {
      await portal.close();
    }
  });

  test("happy path add + post-submit confirmation sets verified: true and confirmedAfterSubmit: true", async () => {
    const portal = await startFakePortalServer({
      onAdd: () => ({ growl: "تمت إضافة المساق بنجاح", addRow: true }),
      onSubmit: () => ({ growl: "تم تثبيت التسجيل بنجاح" }),
    });

    try {
      const result = await executeRealEdugateRegistration({
        studentId: "202110888",
        password: "secret",
        items: [
          {
            courseId: "15200101",
            courseName: "القضية الفلسطينية",
            section: "2",
          },
        ],
        options: { portalUrl: portal.portalUrl },
      });

      assert.equal(result.status, "completed");
      assert.equal(result.registeredCount, 1);
      assert.equal(result.items[0].verified, true);
      assert.equal(result.items[0].confirmedAfterSubmit, true);
      assert.equal(portal.getSubmitCount(), 1);
    } finally {
      await portal.close();
    }
  });

  test("post-submit rejection (growl error / dropped row) downgrades batch to failed", async () => {
    const portal = await startFakePortalServer({
      onAdd: () => ({ growl: "", addRow: true }),
      onSubmit: () => ({
        growl: "تجاوز الحد الأقصى للساعات المسموح بتسجيلها",
        dropCourseIds: ["15200101"],
      }),
    });

    try {
      const result = await executeRealEdugateRegistration({
        studentId: "202110999",
        password: "secret",
        items: [
          {
            courseId: "15200101",
            courseName: "القضية الفلسطينية",
            section: "2",
          },
        ],
        options: { portalUrl: portal.portalUrl },
      });

      assert.equal(result.status, "failed");
      assert.equal(result.registeredCount, 0);
      assert.equal(result.items[0].verified, false);
      assert.equal(result.items[0].confirmedAfterSubmit, false);
      assert.equal(result.items[0].errorCode, "POST_SUBMIT_FAILED");
      assert.ok(
        result.diagnostics.some((d: any) => d.code === "POST_SUBMIT_FAILED"),
      );
    } finally {
      await portal.close();
    }
  });

  test("UNKNOWN_MESSAGE growl aborts batch immediately without clicking submitBtn", async () => {
    const portal = await startFakePortalServer({
      onAdd: () => ({
        growl: "خطأ داخلي غير متوقع في النظام رقم 503",
        addRow: false,
      }),
    });

    try {
      const result = await executeRealEdugateRegistration({
        studentId: "202110111",
        password: "secret",
        items: [
          {
            courseId: "15200101",
            courseName: "القضية الفلسطينية",
            section: "1",
          },
          { courseId: "15200102", courseName: "اللغة العربية", section: "1" },
        ],
        options: { portalUrl: portal.portalUrl },
      });

      assert.equal(result.status, "failed");
      assert.equal(result.abortedOnUnknown, true);
      assert.equal(result.items[0].status, "failed");
      assert.equal(result.items[0].errorCode, "UNKNOWN_MESSAGE");
      assert.equal(result.items[1].status, "aborted");
      assert.equal(result.items[1].errorCode, "ABORTED_ON_UNKNOWN_MESSAGE");
      assert.equal(portal.getSubmitCount(), 0, "submitBtn must NOT be clicked");
    } finally {
      await portal.close();
    }
  });

  test("Plan A SECTION_FULL -> Plan B TIME_CONFLICT -> Plan C success fallback", async () => {
    const portal = await startFakePortalServer({
      onAdd: (_courseId, section) => {
        if (section === "1") {
          return { growl: "الشعبة مغلقة واكتمل عددها", addRow: false };
        }
        if (section === "2") {
          return { growl: "يوجد تعارض في الوقت مع مادة أخرى", addRow: false };
        }
        return { growl: "", addRow: true };
      },
    });

    try {
      const result = await executeRealEdugateRegistration({
        studentId: "202110222",
        password: "secret",
        items: [
          {
            courseId: "15200101",
            courseName: "القضية الفلسطينية",
            section: "1",
          },
        ],
        plans: {
          A: { items: [{ courseId: "15200101", section: "1" }] },
          B: { items: [{ courseId: "15200101", section: "2" }] },
          C: { items: [{ courseId: "15200101", section: "3" }] },
        },
        options: {
          portalUrl: portal.portalUrl,
          targetPlan: "A",
          autoFallbackOnFull: true,
        },
      });

      assert.equal(result.status, "completed");
      assert.equal(result.items[0].effectivePlan, "C");
      assert.equal(result.items[0].effectiveSection, "3");
      assert.equal(result.items[0].fallbackUsed, true);
      assert.equal(result.items[0].verified, true);
    } finally {
      await portal.close();
    }
  });

  test("missing registration controls fails closed with EVIDENCE_REQUIRED", async () => {
    const portal = await startFakePortalServer({ mode: "missing_controls" });
    try {
      const result = await executeRealEdugateRegistration({
        studentId: "202110333",
        password: "secret",
        items: [
          {
            courseId: "15200101",
            courseName: "القضية الفلسطينية",
            section: "1",
          },
        ],
        options: { portalUrl: portal.portalUrl },
      });

      assert.equal(result.status, "failed");
      assert.equal(result.items[0].errorCode, "EVIDENCE_REQUIRED");
      assert.equal(result.diagnostics[0].code, "UNVERIFIED_PORTAL_STRUCTURE");
    } finally {
      await portal.close();
    }
  });

  test("financial hold & closed window halt safely and maskStudentId hides raw studentId from logs", async () => {
    const logs: string[] = [];
    const origLog = console.log;
    const origWarn = console.warn;
    console.log = (...args: unknown[]) => logs.push(args.map(String).join(" "));
    console.warn = (...args: unknown[]) =>
      logs.push(args.map(String).join(" "));

    const targetId = "202198765";
    const finPortal = await startFakePortalServer({ mode: "financial_hold" });
    const closedPortal = await startFakePortalServer({ mode: "window_closed" });

    try {
      const finRes = await executeRealEdugateRegistration({
        studentId: targetId,
        password: "secret",
        items: [{ courseId: "15200101", section: "1" }],
        options: { portalUrl: finPortal.portalUrl },
      });
      assert.equal(finRes.status, "financial_hold");
      assert.equal(finRes.diagnostics[0].code, "FINANCIAL_HOLD");

      const closedRes = await executeRealEdugateRegistration({
        studentId: targetId,
        password: "secret",
        items: [{ courseId: "15200101", section: "1" }],
        options: { portalUrl: closedPortal.portalUrl },
      });
      assert.equal(closedRes.status, "portal_closed");
      assert.equal(closedRes.diagnostics[0].code, "PORTAL_WINDOW_CLOSED");

      const combined = logs.join("\n");
      assert.equal(
        combined.includes(targetId),
        false,
        "Raw studentId must never appear in console logs",
      );
      assert.equal(
        combined.includes(maskStudentId(targetId)),
        true,
        "Masked studentId must appear in logs",
      );
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      await finPortal.close();
      await closedPortal.close();
    }
  });
});

describe("M2.3: registrationEngine, seatSniperService, scheduleTimeParser & studentPortalService Contracts", () => {
  test("scheduleTimeParser.js matches src/core/scheduleTimeParser.ts across Arabic/Persian numerals, 24:00, >24 minutes, diacritics, and clamping", () => {
    const cases = ["الأَحَد", "\u200Bالخميس\uFEFF", "thursday", "ثلا"];
    for (const c of cases) {
      assert.equal(
        timeParserJs.normalizeDayKey(c),
        timeParserTs.normalizeDayKey(c),
      );
    }

    const times = [8.5, 510, 1440, -1, 1441, "٠٩:٣٠", "۲۴:۰۰", "540", "bad"];
    for (const t of times) {
      assert.equal(
        timeParserJs.parseTimeToMinutes(t),
        timeParserTs.parseTimeToMinutes(t),
      );
    }

    assert.equal(timeParserJs.minutesToTimeString(1500), "23:59");
    assert.equal(timeParserJs.minutesToTimeString(-10), "00:00");
    assert.equal(timeParserJs.minutesToTimeString(NaN), "00:00");
  });

  test("registrationEngine enforces requireAllOrNothing rollback on partial failure", async () => {
    const result = await executeRegistrationBatch({
      studentId: "202110400",
      plans: {
        A: {
          items: [
            {
              courseId: "15200102",
              courseName: "العربية",
              section: "2",
              credits: 3,
            },
            {
              courseId: "15200101",
              courseName: "القضية",
              section: "1",
              credits: 3,
            },
          ],
        },
      },
      options: {
        demoMode: true,
        autoFallbackOnFull: false,
        requireAllOrNothing: true,
      },
    });

    assert.equal(result.status, "failed");
    assert.equal(result.registeredCount, 0);
    assert.equal(result.failedCount, 2);
    assert.equal(result.items[0].status, "rolled_back");
    assert.ok(
      result.diagnostics.some((d: any) => d.code === "ALL_OR_NOTHING_ROLLBACK"),
    );
  });

  test("registrationEngine tracks intra-batch registeredTimes conflicts and falls back across Plan B", async () => {
    const result = await executeRegistrationBatch({
      studentId: "202110401",
      plans: {
        A: {
          items: [
            {
              courseId: "19040112",
              courseName: "أساسيات برمجة",
              section: "1",
              credits: 3,
              blocks: [{ days: ["الأحد"], start: "٠٨:٣٠", end: 10 }],
            },
            {
              courseId: "15010101",
              courseName: "تفاضل 1",
              section: "2",
              credits: 3,
              // Overlaps 08:30-10:00 using >24 minute format (540..630 = 09:00..10:30)
              blocks: [{ days: ["أح"], start: 540, end: 630 }],
            },
          ],
        },
        B: {
          items: [
            {
              courseId: "15010101",
              courseName: "تفاضل 1",
              section: "4",
              credits: 3,
              blocks: [{ days: ["الاثنين"], start: 11, end: 12.5 }],
            },
          ],
        },
      },
      options: {
        demoMode: true,
        targetPlan: "A",
        autoFallbackOnFull: true,
      },
    });

    assert.equal(result.status, "completed");
    assert.equal(result.items[1].effectivePlan, "B");
    assert.equal(result.items[1].effectiveSection, "4");
    assert.equal(result.items[1].fallbackUsed, true);
  });

  test("registrationEngine shares student-scoped atomic idempotency store across distinct students", async () => {
    clearRegistrationIdempotencyStore();
    const sharedKey = "direct-engine-idem-1";

    const resA1 = await executeRegistrationBatch({
      studentId: "202110001",
      plans: {
        A: { items: [{ courseId: "15200102", section: "2", credits: 3 }] },
      },
      options: { demoMode: true, idempotencyKey: sharedKey },
    });
    assert.equal(resA1.isIdempotentReplay, undefined);

    const resA2 = await executeRegistrationBatch({
      studentId: "202110001",
      plans: {
        A: { items: [{ courseId: "15200102", section: "2", credits: 3 }] },
      },
      options: { demoMode: true, idempotencyKey: sharedKey },
    });
    assert.equal(resA2.isIdempotentReplay, true);

    const resB1 = await executeRegistrationBatch({
      studentId: "202110002",
      plans: {
        A: { items: [{ courseId: "15200102", section: "2", credits: 3 }] },
      },
      options: { demoMode: true, idempotencyKey: sharedKey },
    });
    assert.equal(
      resB1.isIdempotentReplay,
      undefined,
      "Same raw idempotencyKey for another student must execute independently",
    );

    const inFlightScoped = getScopedIdempotencyKey("202110001", "busy-key", {
      isAuthenticated: false,
    });
    acquireIdempotencyLock(inFlightScoped);
    try {
      await assert.rejects(
        () =>
          executeRegistrationBatch({
            studentId: "202110001",
            plans: { A: { items: [] } },
            options: { demoMode: true, idempotencyKey: "busy-key" },
          }),
        (err: any) => err?.code === "IDEMPOTENCY_IN_PROGRESS",
      );
    } finally {
      releaseIdempotencyLock(inFlightScoped);
    }
  });

  test("seatSniperService returns null (never 40) when capacity is unknown, treats open-unknown as opened, and forwards options.demoMode", async () => {
    const [unknownSec, knownSec] = await checkTargetSeatsAvailability([
      { courseCode: "15200101", sec: "1" },
      { courseCode: "15200101", sec: "2" },
    ]);

    assert.equal(unknownSec.capacity, null);
    assert.equal(unknownSec.registered, null);
    assert.equal(unknownSec.available, null);
    assert.equal(unknownSec.isFull, false);

    assert.equal(knownSec.capacity, 45);
    assert.equal(knownSec.registered, 40);
    assert.equal(knownSec.available, 5);

    const snipeRes = await snipeAndRegister({
      studentId: "202110123",
      password: "should-not-hit-live-portal",
      targetSeats: [{ courseCode: "15200101", sec: "1" }],
      autoExecute: true,
      plan: {
        items: [
          {
            courseId: "15200102",
            courseName: "العربية",
            section: "2",
            credits: 3,
          },
        ],
      },
      demoMode: true,
    });

    assert.equal(snipeRes.openedCount, 1);
    assert.equal(snipeRes.registrationAttempted, true);
    assert.equal(snipeRes.registrationResult?.isSimulation, true);
    assert.equal(snipeRes.registrationResult?.status, "completed");
  });

  test("testRegistrationRequest returns null for unknown seatsAvailable and masks studentId in Cookie header", async () => {
    const res = await testRegistrationRequest({
      studentId: "202198765",
      plan: {
        items: [
          {
            courseId: "15200101",
            courseName: "القضية",
            section: "1",
            credits: 3,
          },
          {
            courseId: "15200101",
            courseName: "القضية",
            section: "2",
            credits: 3,
          },
        ],
      },
      demoMode: true,
    });

    assert.equal(res.validatedItems[0].seatsAvailable, null);
    assert.equal(res.validatedItems[1].seatsAvailable, 5);
    assert.equal(
      res.requestDetails.headers.Cookie.includes("202198765"),
      false,
    );
    assert.equal(
      res.requestDetails.headers.Cookie.includes(maskStudentId("202198765")),
      true,
    );
  });

  test("studentPortalService rejects passwordless live IDs without demoMode and protects isLiveEdugate records from demo overwrite", async () => {
    await assert.rejects(
      () =>
        authenticateAndSyncStudent("202155555", undefined, { demoMode: false }),
      /كلمة المرور/,
    );

    db.saveStudentRecord("202155556", {
      studentId: "202155556",
      studentName: "طالب حقيقي",
      isLiveEdugate: true,
    });

    await assert.rejects(
      () =>
        authenticateAndSyncStudent("202155556", undefined, { demoMode: true }),
      /لا يمكن استبدال/,
    );
  });

  test("academicCalendarScraper returns cloned fallback calendar without mutating AUTHENTIC_FALLBACK_CALENDAR", async () => {
    const cal = await scrapeAcademicCalendar();
    assert.notEqual(cal, AUTHENTIC_FALLBACK_CALENDAR);
  });
});
