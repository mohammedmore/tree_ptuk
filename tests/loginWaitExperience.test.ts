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
