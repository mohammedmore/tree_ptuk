import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import {
  normalizeArabicMessage,
  classifyPortalMessage,
} from "../server/services/scrapers/messages.js";

const tempDir = mkdtempSync(join(os.tmpdir(), "ptuk-reg-failclosed-test-"));
const tempSqlitePath = join(tempDir, "planner.sqlite");
process.env.PLANNER_DATA_DIR = tempDir;
process.env.SQLITE_DB_PATH = tempSqlitePath;
process.env.NODE_ENV = "test";

const [dbMod, engineMod, sniperMod] = (await Promise.all([
  import("../server/db.js"),
  import("../server/services/registrationEngine.js"),
  import("../server/services/seatSniperService.js"),
])) as any[];

const { initDatabaseStore, closeDatabaseStore, upsertCatalogCourses } = dbMod;
const { prewarmSession, executeRegistrationBatch, testRegistrationRequest } =
  engineMod;
const { snipeAndRegister } = sniperMod;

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
      name: "برمجة 1",
      credits: 3,
      sections: [
        {
          sec: "2",
          instructor: "د. سارة",
          room: "B102",
          building: "الهندسة",
          status: "مفتوحة",
          blocks: [{ days: ["الاثنين"], start: 11, end: 12 }],
        },
      ],
    },
  ]);
});

after(() => {
  closeDatabaseStore();
  rmSync(tempDir, { recursive: true, force: true });
});

test("normalizeArabicMessage standardizes Arabic-Indic numerals, Alef, Yaa, Taa Marbuta and spaces", () => {
  const input = "  الشعبة  ١  مكتملة   تماماً  ";
  const normalized = normalizeArabicMessage(input);
  assert.equal(normalized, "الشعبه 1 مكتمله تماما");
});

test("classifyPortalMessage classifies SECTION_FULL correctly", () => {
  const result = classifyPortalMessage("الشعبة رقم 1 مكتملة ولا توجد شواغر");
  assert.equal(result.code, "SECTION_FULL");
  assert.ok(result.userMessage.includes("مغلقة"));
});

test("classifyPortalMessage classifies TIME_CONFLICT correctly", () => {
  const result = classifyPortalMessage(
    "يوجد تعارض في مواعيد المحاضرات مع مادة أخرى",
  );
  assert.equal(result.code, "TIME_CONFLICT");
  assert.ok(result.userMessage.includes("تعارض"));
});

test("classifyPortalMessage classifies FINANCIAL_HOLD correctly", () => {
  const result = classifyPortalMessage(
    "يرجى مراجعة الدائرة المالية لتسديد الرسوم وبراءة الذمة",
  );
  assert.equal(result.code, "FINANCIAL_HOLD");
  assert.ok(result.userMessage.includes("مالي"));
});

test("classifyPortalMessage classifies PREREQ_MISSING correctly", () => {
  const result = classifyPortalMessage("لم يتم استيفاء متطلب سابق للمساق");
  assert.equal(result.code, "PREREQ_MISSING");
});

test("classifyPortalMessage classifies HOURS_LIMIT correctly", () => {
  const result = classifyPortalMessage(
    "تجاوز الحد الأقصى للساعات المسموحة للتسجيل",
  );
  assert.equal(result.code, "HOURS_LIMIT");
});

test("classifyPortalMessage classifies WINDOW_CLOSED correctly", () => {
  const result = classifyPortalMessage(
    "فترة التسجيل غير متاحة حالياً حسب التقويم الجامعي",
  );
  assert.equal(result.code, "WINDOW_CLOSED");
});

test("classifyPortalMessage handles unknown messages safely", () => {
  const result = classifyPortalMessage(
    "نص غير متوقع من الخادم وغير معروف في الكتالوج",
  );
  assert.equal(result.code, "UNKNOWN_MESSAGE");
  assert.ok(result.userMessage.includes("رسالة غير مصنفة"));
});

test("SEC-DEMOMODE-1..4: registrationEngine and seatSniperService fail closed when demoMode !== true and password is missing", async () => {
  const plans = {
    A: {
      items: [{ courseId: "12140101", section: "2", credits: 3 }],
    },
  };

  for (const demoMode of [false, undefined]) {
    await assert.rejects(
      () => prewarmSession({ studentId: "12214050", demoMode }),
      (err: any) =>
        err?.statusCode === 400 && err?.code === "PASSWORD_REQUIRED",
    );

    await assert.rejects(
      () =>
        executeRegistrationBatch({
          studentId: "12214050",
          plans,
          options: demoMode === undefined ? {} : { demoMode },
        }),
      (err: any) =>
        err?.statusCode === 400 && err?.code === "PASSWORD_REQUIRED",
    );

    await assert.rejects(
      () =>
        testRegistrationRequest({
          studentId: "12214050",
          plan: plans.A,
          demoMode,
        }),
      (err: any) =>
        err?.statusCode === 400 && err?.code === "PASSWORD_REQUIRED",
    );

    await assert.rejects(
      () =>
        snipeAndRegister({
          studentId: "12214050",
          targetSeats: [{ courseCode: "12140101", sec: "2" }],
          autoExecute: true,
          demoMode,
        }),
      (err: any) =>
        err?.statusCode === 400 && err?.code === "PASSWORD_REQUIRED",
    );
  }

  // Explicit demoMode: true runs simulation cleanly
  const prewarmOk = await prewarmSession({
    studentId: "12214050",
    demoMode: true,
  });
  assert.equal(prewarmOk.sessionReady, true);

  const execOk = await executeRegistrationBatch({
    studentId: "12214050",
    plans,
    options: { demoMode: true },
  });
  assert.equal(execOk.status, "completed");
  assert.equal(execOk.isSimulation, true);

  const testOk = await testRegistrationRequest({
    studentId: "12214050",
    plan: plans.A,
    demoMode: true,
  });
  assert.equal(testOk.success, true);

  const snipeOk = await snipeAndRegister({
    studentId: "12214050",
    targetSeats: [{ courseCode: "12140101", sec: "2" }],
    autoExecute: true,
    demoMode: true,
  });
  assert.equal(snipeOk.registrationAttempted, true);
  assert.equal(snipeOk.registrationResult?.isSimulation, true);
});
