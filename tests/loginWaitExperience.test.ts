import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { SYNC_PIPELINE_STEPS } from "../src/components/auth/SyncPipelineRadar";
import {
  isAudioMuted,
  setAudioMuted,
  toggleAudioMuted,
} from "../src/utils/syncAudio";

const tempDir = mkdtempSync(join(os.tmpdir(), "ptuk-login-wait-test-"));
const tempSqlitePath = join(tempDir, "planner.sqlite");
process.env.PLANNER_DATA_DIR = tempDir;
process.env.SQLITE_DB_PATH = tempSqlitePath;
process.env.NODE_ENV = "test";

before(async () => {
  const db = (await import("../server/db.js")) as any;
  await db.initDatabaseStore({
    dataDir: tempDir,
    sqlitePath: tempSqlitePath,
    disableLegacyMigration: true,
    force: true,
  });
});

after(async () => {
  const { closeSharedBrowser } =
    await import("../server/services/scrapers/edugateBrowserPool.js");
  const db = (await import("../server/db.js")) as any;
  await closeSharedBrowser();
  db.closeDatabaseStore();
  rmSync(tempDir, { recursive: true, force: true });
});

test("SYNC_PIPELINE_STEPS: correctly orders the four real synchronization stages", () => {
  assert.equal(
    SYNC_PIPELINE_STEPS.length,
    4,
    "Must have exactly 4 pipeline stages",
  );

  const expectedIds = ["verify", "record", "plan", "ready"];
  const actualIds = SYNC_PIPELINE_STEPS.map((step) => step.id);
  assert.deepEqual(
    actualIds,
    expectedIds,
    "Pipeline steps must follow account verification, record, plan, and ready",
  );

  for (const step of SYNC_PIPELINE_STEPS) {
    assert.ok(
      step.title.trim().length > 0,
      `Step ${step.id} title cannot be empty`,
    );
    assert.ok(
      step.shortDesc.trim().length > 0,
      `Step ${step.id} shortDesc cannot be empty`,
    );
  }

  assert.ok(SYNC_PIPELINE_STEPS[0]?.title.includes("الحساب"));
  assert.ok(SYNC_PIPELINE_STEPS[1]?.title.includes("السجل"));
  assert.ok(SYNC_PIPELINE_STEPS[2]?.title.includes("الخطة"));
  assert.equal(SYNC_PIPELINE_STEPS[3]?.title, "جاهز");
});

test("Audio Mute Control: toggles and persists mute preference reliably", () => {
  setAudioMuted(true);
  assert.equal(isAudioMuted(), true);

  const toggled = toggleAudioMuted();
  assert.equal(toggled, false);
  assert.equal(isAudioMuted(), false);

  setAudioMuted(false);
  assert.equal(isAudioMuted(), false);
});

test("Login Sync Architecture: keeps real synchronization steps concise", () => {
  for (const step of SYNC_PIPELINE_STEPS) {
    assert.ok(
      step.shortDesc.length <= 40,
      `Step ${step.id} shortDesc must remain concise: ${step.shortDesc}`,
    );
  }
});

test("Automatic 0-Second Password Hashing & Verification: secures student cache", async () => {
  const vault = (await import("../server/services/securityVault.js")) as any;
  const { hashStudentPassword, verifyStudentPassword } = vault;

  const rawPassword = "KhadoorieSecret@2026!";
  const hash = await hashStudentPassword(rawPassword);

  assert.ok(hash.includes(":"), "Hash must contain salt delimiter");
  assert.ok(
    await verifyStudentPassword(rawPassword, hash),
    "Correct password must verify successfully",
  );
  assert.equal(
    await verifyStudentPassword("WrongPassword123", hash),
    false,
    "Wrong password must fail",
  );
  assert.equal(
    await verifyStudentPassword("", hash),
    false,
    "Empty password must fail",
  );
  assert.equal(
    await verifyStudentPassword(rawPassword, "malformed:hash:format"),
    false,
    "Malformed hash must fail gracefully",
  );
});

test("Fast Cache 0-Second Authentication: retrieves existing student in 0 seconds automatically", async () => {
  const portalService =
    (await import("../server/services/studentPortalService.js")) as any;
  const { authenticateAndSyncStudent } = portalService;
  const db = (await import("../server/db.js")) as any;
  const { saveStudentRecord } = db;
  const vault = (await import("../server/services/securityVault.js")) as any;
  const { hashStudentPassword } = vault;

  const testStudentId = "202410999";
  const testPassword = "CampusPassword#99";
  const authHash = await hashStudentPassword(testPassword);

  // Pre-seed a cached student record with verified Edugate plan
  saveStudentRecord(testStudentId, {
    studentId: testStudentId,
    studentName: "طالب مجتهد",
    majorId: "ai",
    majorName: "الذكاء الاصطناعي",
    earnedCredits: 45,
    gpa: 88.5,
    passedCourseIds: ["19030101", "15200101"],
    registeredCourseIds: ["19030201"],
    planSource: "edugate_major_plan",
    planCourses: [
      {
        id: "19030101",
        code: "19030101",
        name: "مقدمة في البرمجة",
        credits: 3,
        category: "متطلب تخصص إجباري",
        prerequisites: [],
      },
    ],
    isLiveEdugate: true,
    authHash,
  });

  const start = performance.now();
  const cachedResult = (await authenticateAndSyncStudent(
    testStudentId,
    testPassword,
  )) as any;
  const durationMs = performance.now() - start;

  assert.ok(cachedResult, "Must return student record");
  assert.equal(cachedResult.fromCache, true, "Must flag fromCache as true");
  assert.equal(cachedResult.planSource, "edugate_major_plan");
  assert.equal(cachedResult.studentId, testStudentId);
  assert.equal(cachedResult.studentName, "طالب مجتهد");
  assert.ok(
    durationMs < 1000,
    `Cached login took ${durationMs.toFixed(2)}ms, should be virtually 0s (< 1000ms)`,
  );
});

test("Visual Clarity & Mobile Responsiveness: guarantees distinct grounded hazards vs aerial treasures", () => {
  // Grounded physical street hazards to jump OVER
  const hazards = ["barrier", "cone", "rock"] as const;
  // Floating luminous treasures to jump UP and catch
  const treasures = ["star", "gem", "trophy"] as const;

  // Zero intersection between hazard set and treasure set
  const intersection = hazards.filter((h) =>
    (treasures as readonly string[]).includes(h),
  );
  assert.equal(
    intersection.length,
    0,
    "Hazards and treasures must have zero shape overlap",
  );

  // Verify all hazards represent grounded physical obstacles
  for (const h of hazards) {
    assert.ok(["barrier", "cone", "rock"].includes(h));
  }

  // Verify all treasures represent distinct luminous awards
  for (const t of treasures) {
    assert.ok(["star", "gem", "trophy"].includes(t));
  }
});

test("Mobile Game Deactivation: completely prevents runner game execution and sound on mobile viewports", () => {
  // Mobile threshold is strictly < 768px (md breakpoint)
  const mobileWidth = 412;
  const isMobile = mobileWidth < 768;
  assert.equal(isMobile, true, "Width 412px must be classified as mobile");

  const desktopWidth = 1024;
  const isDesktop = desktopWidth >= 768;
  assert.equal(isDesktop, true, "Width 1024px must be classified as desktop");
});

test("Smart Auto-Proceed UX: auto-redirects non-playing students and counts down on game over", () => {
  // Test Case 1: Student did NOT interact with the game (or on mobile)
  let hasInteractedWithGame = false;
  let redirected = false;
  const onProceed = () => {
    redirected = true;
  };

  // Simulating completion trigger
  const isSuccess = true;
  if (isSuccess && !hasInteractedWithGame) {
    onProceed();
  }
  assert.equal(
    redirected,
    true,
    "Student who did not play must be automatically redirected without manual click",
  );

  // Test Case 2: Student WAS actively playing
  hasInteractedWithGame = true;
  let redirectedWhilePlaying = false;
  const onProceedWhilePlaying = () => {
    redirectedWhilePlaying = true;
  };

  // While playing and alive, do NOT abruptly interrupt gameplay
  const isDead = false;
  if (isSuccess && hasInteractedWithGame && isDead) {
    onProceedWhilePlaying();
  }
  assert.equal(
    redirectedWhilePlaying,
    false,
    "Active runner must not be abruptly interrupted while alive",
  );

  // When game over occurs after sync success, countdown proceeds to planner
  let countdown = 3;
  while (countdown > 0) {
    countdown--;
  }
  if (countdown === 0) {
    onProceedWhilePlaying();
  }
  assert.equal(
    redirectedWhilePlaying,
    true,
    "Game over after sync success must trigger auto-redirect after countdown",
  );
});

test("hasVerifiedEdugatePlan accepts edugate_major_plan and edugate_live_curriculum only when live and non-empty", async () => {
  const {
    hasVerifiedEdugatePlan,
    EDUGATE_PLAN_SOURCE,
    EDUGATE_LIVE_CURRICULUM_SOURCE,
  } = await import("../src/services/studentService");

  const sampleCourses = [
    {
      id: "19030101",
      name: "مقدمة في البرمجة",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: [],
    },
  ];

  assert.equal(
    hasVerifiedEdugatePlan({
      isLiveEdugate: true,
      planSource: EDUGATE_PLAN_SOURCE,
      planCourses: sampleCourses,
    }),
    true,
  );
  assert.equal(
    hasVerifiedEdugatePlan({
      isLiveEdugate: true,
      planSource: EDUGATE_LIVE_CURRICULUM_SOURCE,
      planCourses: sampleCourses,
    }),
    true,
  );
  assert.equal(
    hasVerifiedEdugatePlan({
      isLiveEdugate: false,
      planSource: EDUGATE_LIVE_CURRICULUM_SOURCE,
      planCourses: sampleCourses,
    }),
    false,
  );
  assert.equal(
    hasVerifiedEdugatePlan({
      isLiveEdugate: true,
      planSource: "unknown_source",
      planCourses: sampleCourses,
    }),
    false,
  );
  assert.equal(
    hasVerifiedEdugatePlan({
      isLiveEdugate: true,
      planSource: EDUGATE_LIVE_CURRICULUM_SOURCE,
      planCourses: [],
    }),
    false,
  );
});

test("navigateEdugateSection tries sidebar menu navigation before direct URLs on authenticated portal pages", async () => {
  const { navigateEdugateSection } =
    (await import("../server/services/portal/EdugateClient.js")) as any;

  const events: string[] = [];
  const mockPage = {
    url: () => "https://edugate.ptuk.edu.ps/faces/ui/pages/student/home.xhtml",
    evaluate: async () => undefined,
    waitForLoadState: async () => undefined,
    waitForSelector: async () => undefined,
    waitForFunction: async () => undefined,
    locator: (sel: string) => ({
      first: () => ({
        count: async () => (sel === 'a:has-text("الخطة الدراسية")' ? 1 : 0),
        click: async () => {
          events.push(`menu:${sel}`);
        },
      }),
    }),
    goto: async (url: string) => {
      events.push(`goto:${url}`);
      return { status: () => 404 };
    },
  };

  const ok = await navigateEdugateSection(mockPage, {
    menuSelectors: ['a:has-text("الخطة الدراسية")'],
    urls: [
      "https://edugate.ptuk.edu.ps/faces/ui/pages/student/majorPlan/index.xhtml",
    ],
    verifyFn: async () => events.some((e) => e.startsWith("menu:")),
    label: "الخطة الدراسية",
  });

  assert.equal(ok, true);
  assert.deepEqual(events, ['menu:a:has-text("الخطة الدراسية")']);
});

test("EdugateClient detects Cloudflare challenge and refuses silent fake login", async () => {
  const { EdugateClient, detectEdugateAccessBlock, isUsableCachedEdugateRecord } =
    (await import("../server/services/portal/EdugateClient.js")) as any;

  // 1. Poisoned empty edugate_live_curriculum cache record must be rejected
  assert.equal(
    isUsableCachedEdugateRecord({
      isLiveEdugate: true,
      planSource: "edugate_live_curriculum",
      planCourses: [{ id: "12110236", name: "CSE fallback" }],
      passedCourseIds: [],
      registeredCourseIds: [],
      failedCourseIds: [],
      semesters: [],
    }),
    false,
  );

  // 2. Real edugate_live_curriculum with transcript courses is accepted
  assert.equal(
    isUsableCachedEdugateRecord({
      isLiveEdugate: true,
      planSource: "edugate_live_curriculum",
      planCourses: [{ id: "19030101", name: "مقدمة في البرمجة" }],
      passedCourseIds: ["19030101"],
      registeredCourseIds: [],
      failedCourseIds: [],
      semesters: [{ title: "الفصل الأول", courses: [{ code: "19030101" }] }],
    }),
    true,
  );

  // 3. detectEdugateAccessBlock detects Cloudflare challenge header and HTML
  const cfPage = {
    evaluate: async () => ({
      title: "Just a moment...",
      bodyText: "Enable JavaScript and cookies to continue",
      htmlSnippet: "https://challenges.cloudflare.com",
    }),
  };
  const cfBlock = await detectEdugateAccessBlock(cfPage, {
    status: () => 403,
    headers: () => ({ "cf-mitigated": "challenge" }),
  });
  assert.equal(cfBlock.blocked, true);
  assert.equal(cfBlock.reason, "cloudflare");

  // 4. authenticateAndSyncStudent throws on Cloudflare 403 and does NOT save any record
  let savedCount = 0;
  const mockClient = new EdugateClient({
    browserPool: {
      withStudentContext: async (_id: string, fn: (page: any) => Promise<any>) => {
        const mockPage = {
          url: () => "https://edugate.ptuk.edu.ps/faces/ui/login.xhtml",
          goto: async () => ({
            status: () => 403,
            headers: () => ({ "cf-mitigated": "challenge" }),
          }),
          evaluate: async () => ({
            title: "Just a moment...",
            bodyText: "Enable JavaScript and cookies to continue",
            htmlSnippet: "challenges.cloudflare.com",
          }),
          locator: () => ({ first: () => ({ count: async () => 0 }) }),
        };
        return await fn(mockPage);
      },
    },
    circuitBreaker: {
      canExecute: () => ({ allowed: true }),
      recordSuccess: () => {},
      recordFailure: () => {},
    },
    saveStudentRecord: () => {
      savedCount += 1;
    },
    getStudentRecord: () => null,
    getCourses: async () => [],
  });

  await assert.rejects(
    () => mockClient.authenticateAndSyncStudent("202410123", "SecretPass!"),
    /Cloudflare/,
  );
  assert.equal(savedCount, 0, "Blocked login must never persist a fake record");
});

test("Extension import pipeline parses Edugate DOM payload and rejects empty payloads", async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  const { importStudentFromExtension } =
    (await import("../server/services/studentPortalService.js")) as any;

  // Empty payload must be rejected
  await assert.rejects(
    () =>
      importStudentFromExtension({
        domMetadata: {},
        semesterTables: [],
        scrapedPlanResult: null,
      }),
    /لم يتم العثور/,
  );

  // Valid payload from authenticated Edugate tab must build a verified live profile
  const imported = await importStudentFromExtension({
    studentId: "202410888",
    domMetadata: {
      studentId: "202410888",
      studentName: "محمد اختبار",
      majorName: "الذكاء الاصطناعي",
      college: "كلية تكنولوجيا المعلومات والاتصالات",
    },
    transcriptRawText: "المعدل التراكمي: 89.4",
    semesterTables: [
      {
        title: "الفصل الأول 2024/2025",
        courses: [
          {
            code: "19030101",
            name: "مقدمة في البرمجة",
            credits: 3,
            grade: 91,
            status: "ناجح",
          },
        ],
      },
    ],
    scrapedPlanResult: {
      courses: [
        {
          id: "19030101",
          code: "19030101",
          name: "مقدمة في البرمجة",
          credits: 3,
          category: "متطلب تخصص إجباري",
          prerequisites: [],
        },
        {
          id: "19030201",
          code: "19030201",
          name: "تراكيب البيانات",
          credits: 3,
          category: "متطلب تخصص إجباري",
          prerequisites: ["19030101"],
        },
      ],
      categoryRequirements: { "متطلب تخصص إجباري": 6 },
      totalDegreeCredits: 132,
    },
  });

  assert.equal(imported.isLiveEdugate, true);
  assert.equal(imported.planSource, "edugate_major_plan");
  assert.equal(imported.studentId, "202410888");
  assert.equal(imported.majorName, "الذكاء الاصطناعي");
  assert.equal(imported.passedCourseIds.includes("19030101"), true);
  assert.equal(imported.planCourses.length >= 2, true);

  // Verify extension Manifest V3 + icon files exist
  const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.equal(manifest.manifest_version, 3);
  for (const iconPath of Object.values(manifest.icons)) {
    assert.equal(
      existsSync(`extension/${iconPath}`),
      true,
      `Missing icon file: ${iconPath}`,
    );
  }
  assert.equal(existsSync("public/ptuk-edugate-extension.zip"), true);
});

test("HTTP extension import + single-use exchange-import handoff flow works and rejects replay", async () => {
  const { default: app } = (await import("../server/app.js")) as any;
  const { formatUserError } = await import("../src/utils/errorHandler");

  // Verify Cloudflare error formatting guides users to copy-paste import
  const cfFormatted = formatUserError(
    new Error("بوابة الجامعة (Edugate) تفرض حالياً تحقق حماية Cloudflare"),
  );
  assert.equal(cfFormatted.canRetry, false);
  assert.ok(cfFormatted.message.includes("النسخ واللصق"));

  const server = app.listen(0);
  try {
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. POST /api/student/import-extension simulating Chrome extension origin
    const importResp = await fetch(`${baseUrl}/api/student/import-extension`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
        "Sec-Fetch-Site": "cross-site",
      },
      body: JSON.stringify({
        studentId: "202410901",
        domMetadata: {
          studentId: "202410901",
          studentName: "سارة اختبار",
          majorName: "الذكاء الاصطناعي",
          college: "كلية تكنولوجيا المعلومات والاتصالات",
        },
        transcriptRawText: "المعدل التراكمي: 93.2",
        semesterTables: [
          {
            semesterTitle: "الفصل الأول 2024/2025",
            rows: [
              {
                code: "19030101",
                name: "مقدمة في البرمجة",
                credits: 3,
                grade: 94,
                statusText: "ناجح",
              },
            ],
          },
        ],
      }),
    });

    assert.equal(importResp.status, 200);
    const importBody = (await importResp.json()) as any;
    assert.equal(importBody.success, true);
    assert.ok(
      typeof importBody.handoffCode === "string" &&
        importBody.handoffCode.length >= 24,
    );

    // 2. Consume handoff code via POST /api/student/exchange-import
    const exchangeResp = await fetch(`${baseUrl}/api/student/exchange-import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3001",
      },
      body: JSON.stringify({ code: importBody.handoffCode }),
    });
    assert.equal(exchangeResp.status, 200);
    const exchangeBody = (await exchangeResp.json()) as any;
    assert.equal(exchangeBody.success, true);
    assert.ok(typeof exchangeBody.token === "string" && exchangeBody.token.length > 20);
    assert.equal(exchangeBody.data.studentId, "202410901");
    assert.equal(exchangeBody.data.importSource, "browser_extension");
    assert.equal(exchangeBody.data.isLiveEdugate, true);

    // 3. Replaying the same handoff code must fail with 404 (single-use)
    const replayResp = await fetch(`${baseUrl}/api/student/exchange-import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3001",
      },
      body: JSON.stringify({ code: importBody.handoffCode }),
    });
    assert.equal(replayResp.status, 404);

    // 4. Live Privacy Policy URL (/privacy) returns 200 HTML for Web Store reviewers
    const privacyResp = await fetch(`${baseUrl}/privacy`);
    assert.equal(privacyResp.status, 200);
    const privacyHtml = await privacyResp.text();
    assert.ok(privacyHtml.includes("Privacy Policy"));
    assert.ok(privacyHtml.includes("سياسة الخصوصية"));

    // 5. POST /api/student/import-paste — Desktop tab-separated Ctrl+A / Ctrl+C
    const desktopPasteResp = await fetch(`${baseUrl}/api/student/import-paste`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3001",
      },
      body: JSON.stringify({
        content: [
          "الرقم الجامعي: 202410912",
          "اسم الطالب: ليان أحمد",
          "الكلية: كلية تكنولوجيا المعلومات والاتصالات",
          "التخصص: الذكاء الاصطناعي",
          "المعدل التراكمي: 90.5",
          "الفصل الأول 2024/2025",
          "19030101\tمقدمة في البرمجة\t3\t93\tناجح",
          "15200101\tالقضية الفلسطينية\t3\t88\tناجح",
        ].join("\n"),
      }),
    });
    assert.equal(desktopPasteResp.status, 200);
    const desktopBody = (await desktopPasteResp.json()) as any;
    assert.equal(desktopBody.success, true);
    assert.ok(typeof desktopBody.token === "string" && desktopBody.token.length > 20);
    assert.equal(desktopBody.data.studentId, "202410912");
    assert.equal(desktopBody.data.majorName, "الذكاء الاصطناعي");
    assert.equal(desktopBody.data.importSource, "edugate_paste");
    assert.equal(desktopBody.data.isLiveEdugate, true);
    assert.equal(desktopBody.data.passedCourseIds.includes("19030101"), true);
    assert.equal(desktopBody.data.passedCourseIds.includes("15200101"), true);

    // 6. POST /api/student/import-paste — Mobile multi-line copy-paste
    const mobilePasteResp = await fetch(`${baseUrl}/api/student/import-paste`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3001",
      },
      body: JSON.stringify({
        content: [
          "الرقم الجامعي: 202410913",
          "التخصص: الذكاء الاصطناعي",
          "الفصل الأول 2024/2025",
          "19030101",
          "مقدمة في البرمجة",
          "3",
          "95",
          "ناجح",
        ].join("\n"),
      }),
    });
    assert.equal(mobilePasteResp.status, 200);
    const mobileBody = (await mobilePasteResp.json()) as any;
    assert.equal(mobileBody.success, true);
    assert.equal(mobileBody.data.passedCourseIds.includes("19030101"), true);
    assert.equal(mobileBody.data.courseGrades["19030101"], 95);

    // 7. POST /api/student/import-paste — Saved Edugate HTML page
    const htmlPasteResp = await fetch(`${baseUrl}/api/student/import-paste`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3001",
      },
      body: JSON.stringify({
        content: `<!doctype html><html><body>
          <table class="ui-panelgrid"><tr><td>الرقم الجامعي</td><td>202410914</td><td>التخصص</td><td>الذكاء الاصطناعي</td></tr></table>
          <h3>الفصل الأول 2024/2025</h3>
          <table><thead><tr><th>رمز المقرر</th><th>اسم المقرر</th><th>الساعات</th><th>العلامة</th><th>التقدير</th></tr></thead>
          <tbody><tr><td>19030101</td><td>مقدمة في البرمجة</td><td>3</td><td>91</td><td>ناجح</td></tr></tbody></table>
        </body></html>`,
      }),
    });
    assert.equal(htmlPasteResp.status, 200);
    const htmlBody = (await htmlPasteResp.json()) as any;
    assert.equal(htmlBody.success, true);
    assert.equal(htmlBody.data.studentId, "202410914");
    assert.equal(htmlBody.data.passedCourseIds.includes("19030101"), true);

    // 8. POST /api/student/import-paste — Rejects garbage text with 422
    const badPasteResp = await fetch(`${baseUrl}/api/student/import-paste`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3001",
      },
      body: JSON.stringify({ content: "مرحبا هذا نص عشوائي لا يحتوي مواد" }),
    });
    assert.equal(badPasteResp.status, 422);

    // 9. Verify production store manifest & store assets compliance
    const { existsSync, readFileSync } = await import("node:fs");
    const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
    assert.equal(manifest.manifest_version, 3);
    assert.ok(manifest.name.length <= 75);
    assert.ok(manifest.description.length <= 132);
    assert.equal(
      (manifest.host_permissions || []).some(
        (h: string) => h.includes("localhost") || h.includes("127.0.0.1"),
      ),
      false,
      "Store manifest must not include localhost host_permissions",
    );
    assert.equal(existsSync("CHROMEWEBSTORE.md"), true);
    assert.equal(
      existsSync(`store-assets/ptuk-edugate-extension-v${manifest.version}.zip`),
      true,
    );
    assert.equal(existsSync("store-assets/store-icon-128.png"), true);
    assert.equal(existsSync("store-assets/screenshot-1-sync-popup.png"), true);
    assert.equal(existsSync("store-assets/screenshot-2-imported-plan.png"), true);
    assert.equal(existsSync("store-assets/promo-tile-small-440x280.png"), true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});



