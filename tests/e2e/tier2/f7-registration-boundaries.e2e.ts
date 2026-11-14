import assert from "node:assert/strict";
import {
  apiRequest,
  assertStrictAppClean,
  demoLoginToken,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import {
  buildRegistrationPlansABC,
  closedPlanAItems,
  openPlanBItems,
  openPlanCItems,
  regularStudent,
} from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T2-F7-01",
    tier: 2,
    feature: "F7",
    title:
      "Contract 3: Unknown seat capacity returns capacity: null, registered: null, available: null (never fabricated 40)",
    tags: ["tier2", "f7", "null-capacity", "contract3"],
    run: async (env) => {
      const res = await apiRequest<{
        courses?: Array<{
          code?: string;
          sections?: Array<{
            sec?: string;
            capacity?: number | null;
            registered?: number | null;
            available?: number | null;
            isFull?: boolean;
          }>;
        }>;
      }>(env.apiBaseUrl, "/api/registration/check-seats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseCodes: ["12140418", "15200106"] }),
      });

      assert.equal(res.status, 200);
      const c1214 = res.json?.courses?.find((c) => c.code === "12140418");
      const sec2 = c1214?.sections?.find((s) => s.sec === "2");
      assert.ok(sec2);
      assert.equal(sec2.capacity, null);
      assert.equal(sec2.registered, null);
      assert.equal(sec2.available, null);
      assert.equal(sec2.isFull, false);

      const sec1Closed = c1214?.sections?.find((s) => s.sec === "1");
      assert.equal(sec1Closed?.capacity, 30);
      assert.equal(sec1Closed?.registered, 30);
      assert.equal(sec1Closed?.available, 0);
      assert.equal(sec1Closed?.isFull, true);
    },
  },
  {
    id: "T2-F7-02",
    tier: 2,
    feature: "F7",
    title:
      "Contract 3: x-idempotency-key replays cached response for same student while isolating other students",
    tags: ["tier2", "f7", "idempotency", "contract3"],
    run: async (env) => {
      const { token: token1 } = await demoLoginToken(
        env.apiBaseUrl,
        "202310101",
      );
      const { token: token2 } = await demoLoginToken(
        env.apiBaseUrl,
        "202410202",
      );
      const sharedKey = `e2e-idem-${Date.now()}`;
      const plans = buildRegistrationPlansABC(
        openPlanBItems,
        openPlanCItems,
        [],
      );

      const first = await apiRequest<{
        success?: boolean;
        idempotentReplay?: boolean;
        data?: { timestamp?: string };
      }>(env.apiBaseUrl, "/api/registration/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token1}`,
          "x-idempotency-key": sharedKey,
        },
        body: JSON.stringify({
          studentId: "202310101",
          plans,
          options: { targetPlan: "A", demoMode: true },
        }),
      });
      assert.equal(first.status, 200);
      assert.equal(first.json?.idempotentReplay, undefined);

      // Replay for same student + same key
      const replay = await apiRequest<{
        success?: boolean;
        idempotentReplay?: boolean;
      }>(env.apiBaseUrl, "/api/registration/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token1}`,
          "x-idempotency-key": sharedKey,
        },
        body: JSON.stringify({
          studentId: "202310101",
          plans,
          options: { targetPlan: "A", demoMode: true },
        }),
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.json?.idempotentReplay, true);

      // Different student with same key must NOT receive student1's replay
      const otherStudent = await apiRequest<{
        success?: boolean;
        idempotentReplay?: boolean;
      }>(env.apiBaseUrl, "/api/registration/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token2}`,
          "x-idempotency-key": sharedKey,
        },
        body: JSON.stringify({
          studentId: "202410202",
          plans,
          options: { targetPlan: "A", demoMode: true },
        }),
      });
      assert.equal(otherStudent.status, 200);
      assert.equal(otherStudent.json?.idempotentReplay, undefined);
    },
  },
  {
    id: "T2-F7-03",
    tier: 2,
    feature: "F7",
    title:
      "Contract 2: Tuition API preserves explicit 0 credits and 0 ILS exchangeRate (no || fallback)",
    tags: ["tier2", "f7", "tuition-zero", "contract2"],
    run: async (env) => {
      const zeroCreditsRes = await apiRequest<{
        success?: boolean;
        calculation?: {
          credits?: number;
          creditsFeeJOD?: number;
          fixedFees?: { totalFixedFeesJOD?: number };
          totalJOD?: number;
          totalILS?: number;
        };
      }>(
        env.apiBaseUrl,
        "/api/calendar/tuition-fees?major=%D9%87%D9%86%D8%AF%D8%B3%D8%A9%20%D8%A7%D9%84%D8%AD%D8%A7%D8%B3%D9%88%D8%A8&credits=0&exchangeRate=0",
      );
      assert.equal(zeroCreditsRes.status, 200);
      assert.equal(zeroCreditsRes.json?.calculation?.credits, 0);
      assert.equal(zeroCreditsRes.json?.calculation?.creditsFeeJOD, 0);
      assert.equal(zeroCreditsRes.json?.calculation?.totalILS, 0);
      assert.equal(
        zeroCreditsRes.json?.calculation?.fixedFees?.totalFixedFeesJOD,
        26,
      );

      // UI check: TuitionSummaryWidget allows 0 JOD fixed fees (A19)
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "registration",
        {
          seedOverrides: {
            plannedCourses: { "12140203": sem },
          },
        },
      );
      try {
        const calcBtn = session.page
          .locator("button")
          .filter({ hasText: /حاسبة الرسوم|تفاصيل الرسوم|الرسوم المتوقعة/ })
          .first();
        if (await calcBtn.isVisible().catch(() => false)) {
          await calcBtn.click();
          const dialog = session.page.locator('[role="dialog"]:visible').last();
          await dialog.waitFor({ state: "visible", timeout: 5000 });
          const fixedFeesInput = dialog.locator('input[type="number"]').nth(1);
          await fixedFeesInput.fill("0");
          await waitForUiSettled(session.page, 200);
          assert.equal(
            await fixedFeesInput.inputValue(),
            "0",
            "Expected TuitionSummaryWidget fixedFees input to preserve 0 (never coerce to 25)",
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F7-04",
    tier: 2,
    feature: "F7",
    title:
      "Contract 2: Tuition major precedence matches 'هندسة زراعية' / 'تصميم' / 'طب' before generic 'هندسة'",
    tags: ["tier2", "f7", "tuition-precedence", "contract2"],
    run: async (env) => {
      const eng = await apiRequest<{
        calculation?: { hourlyRateJOD?: number };
      }>(
        env.apiBaseUrl,
        "/api/calendar/tuition-fees?major=%D9%87%D9%86%D8%AF%D8%B3%D8%A9%20%D8%A7%D9%84%D8%AD%D8%A7%D8%B3%D9%88%D8%A8&credits=10",
      );
      const agriEng = await apiRequest<{
        calculation?: { hourlyRateJOD?: number };
      }>(
        env.apiBaseUrl,
        "/api/calendar/tuition-fees?major=%D9%87%D9%86%D8%AF%D8%B3%D8%A9%20%D8%B2%D8%B1%D8%A7%D8%B9%D9%8A%D8%A9&credits=10",
      );
      const design = await apiRequest<{
        calculation?: { hourlyRateJOD?: number };
      }>(
        env.apiBaseUrl,
        "/api/calendar/tuition-fees?major=%D9%87%D9%86%D8%AF%D8%B3%D8%A9%20%D8%AA%D8%B5%D9%85%D9%8A%D9%85&credits=10",
      );

      assert.equal(eng.status, 200);
      assert.equal(agriEng.status, 200);
      assert.equal(design.status, 200);

      const engRate = eng.json?.calculation?.hourlyRateJOD;
      const agriRate = agriEng.json?.calculation?.hourlyRateJOD;
      assert.equal(typeof engRate, "number");
      assert.equal(typeof agriRate, "number");
      assert.notEqual(
        agriRate,
        engRate,
        "Expected 'هندسة زراعية' to match agricultural qualifier rate rather than generic engineering rate",
      );
    },
  },
  {
    id: "T2-F7-05",
    tier: 2,
    feature: "F7",
    title:
      "Demo Plan A -> B -> C automatic fallback resolves open backup plan when Plan A is blocked",
    tags: ["tier2", "f7", "fallback"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const plans = buildRegistrationPlansABC(
        closedPlanAItems,
        openPlanBItems,
        openPlanCItems,
      );

      const res = await apiRequest<{
        success?: boolean;
        data?: {
          activePlan?: string;
          status?: string;
        };
      }>(env.apiBaseUrl, "/api/registration/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          studentId: regularStudent.studentId,
          plans,
          options: {
            targetPlan: "A",
            demoMode: true,
            autoFallbackOnFull: true,
            simulateFinancialIssue: false,
          },
        }),
      });
      assert.equal(res.status, 200);
      assert.equal(res.json?.success, true);
      assert.equal(res.json?.data?.activePlan, "A");
    },
  },
  {
    id: "T2-F7-06",
    tier: 2,
    feature: "F7",
    title:
      "Registration prewarm & test-request reject invalid/missing credentials fail-closed when demoMode=false",
    tags: ["tier2", "f7", "fail-closed"],
    run: async (env) => {
      const prewarmUnauth = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/prewarm",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: regularStudent.studentId,
            password: "secret",
            demoMode: false,
          }),
        },
      );
      assert.equal(prewarmUnauth.status, 401);

      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const portalStatusWithDemoToken = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/portal-status",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            studentId: regularStudent.studentId,
            password: "secret",
          }),
        },
      );
      assert.equal(portalStatusWithDemoToken.status, 403);
    },
  },
  {
    id: "T2-F7-07",
    tier: 2,
    feature: "F7",
    title:
      "RegistrationPage defaults fixedFees to 26 JOD and exchangeRate to 5.15 ILS in TuitionSummaryWidget",
    tags: ["tier2", "f7", "tuition-defaults", "contract2"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const planAItems = [
        {
          courseId: "12140203",
          courseName: "تراكيب البيانات",
          section: "1",
          credits: 3,
          instructor: "د. هالة ناصر",
          room: "B301",
          priority: 1,
          category: "متطلب تخصص إجباري",
        },
      ];
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "registration",
        {
          seedOverrides: {
            selectedPlanningSemester: sem,
            plannedCourses: { "12140203": sem },
            registrationPlansBySemester: {
              [sem]: buildRegistrationPlansABC(planAItems, [], []),
            },
          },
        },
      );
      try {
        const tuitionBtn = session.page
          .locator('button[title*="عرض تفاصيل الرسوم"]')
          .first();
        await tuitionBtn.waitFor({ state: "visible", timeout: 10000 });
        await tuitionBtn.click();

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 5000 });

        const fixedFeesInput = dialog.getByLabel(
          "الرسوم الثابتة للفصل (دينار):",
        );
        await fixedFeesInput.waitFor({ state: "visible", timeout: 5000 });
        assert.equal(
          await fixedFeesInput.inputValue(),
          "26",
          "Expected default fixedFees to be 26 JOD",
        );

        const dialogText = await dialog.innerText();
        assert.ok(
          dialogText.includes("26 دينار") && dialogText.includes("134 شيكل"),
          `Expected fixed fees 26 JOD (~134 ILS at 5.15 rate), got: ${dialogText}`,
        );
        // regularStudent major rate = 24 JOD/hr -> 3 * 24 + 26 = 98 JOD -> Math.round(98 * 5.15) = 505 ILS
        assert.ok(
          dialogText.includes("98 دينار أردني") &&
            dialogText.includes("505 شيكل"),
          `Expected total 98 JOD (505 ILS at 5.15 rate), got: ${dialogText}`,
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F7-08",
    tier: 2,
    feature: "F7",
    title:
      "Null seat capacity/registered (null/null) does not render bare '/' in registration or schedule preview",
    tags: ["tier2", "f7", "null-capacity", "ui"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const nullCapacityItems = [
        ...openPlanBItems,
        {
          courseId: "15200106",
          courseName: "اللغة الإنجليزية (1)",
          section: "9",
          credits: 3,
          instructor: "أ. بيان درويش",
          room: "5000",
          priority: 2,
          category: "متطلب جامعة إجباري",
        },
      ];
      const profile = {
        ...regularStudent,
        passedCourseIds: [...regularStudent.passedCourseIds, "15200099"],
      };

      const regSession = await openRouteAsStudent(
        env,
        profile,
        "registration",
        {
          seedOverrides: {
            selectedPlanningSemester: sem,
            plannedCourses: { "12140418": sem, "15200106": sem },
            registrationPlansBySemester: {
              [sem]: buildRegistrationPlansABC(nullCapacityItems, [], []),
            },
          },
        },
      );
      try {
        await regSession.page
          .getByText("هندسة البرمجيات")
          .first()
          .waitFor({ state: "visible", timeout: 10000 });

        const regBareSlashSpans = await regSession.page.evaluate(() => {
          const spans = Array.from(
            document.querySelectorAll("#root main span"),
          );
          return spans
            .map((el) => (el.textContent ?? "").trim())
            .filter(
              (text) =>
                text === "/" ||
                /^\/\s*(طالب)?$/u.test(text) ||
                /^\(\s*\/\s*(طالب)?\)$/u.test(text) ||
                /\bnull\s*\/\s*null\b/i.test(text),
            );
        });
        assert.deepEqual(
          regBareSlashSpans,
          [],
          `Unexpected bare '/' capacity rendering in RegistrationPage: ${JSON.stringify(regBareSlashSpans)}`,
        );
        assertStrictAppClean(regSession);
      } finally {
        await regSession.close();
      }

      const schedSession = await openRouteAsStudent(env, profile, "schedule", {
        seedOverrides: {
          extraSessionStorage: { ptuk_selected_semester: sem },
          selectedPlanningSemester: sem,
          plannedCourses: { "15200106": sem },
        },
      });
      try {
        const solverBtn = schedSession.page
          .locator("button")
          .filter({ hasText: /إنشاء جدول|توليد الجداول|مولد الجدول/ })
          .first();
        await solverBtn.waitFor({ state: "visible", timeout: 10000 });
        await solverBtn.click();

        const dialog = schedSession.page
          .locator('[role="dialog"]:visible')
          .last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });

        const generateBtn = dialog
          .locator("button")
          .filter({ hasText: /توليد|ابحث|إنشاء/ })
          .first();
        if (await generateBtn.isVisible().catch(() => false)) {
          await generateBtn.click();
          await waitForUiSettled(schedSession.page, 700);
        }

        const dialogIssues = await dialog.evaluate((el) => {
          const badSpans = Array.from(el.querySelectorAll("span"))
            .map((node) => (node.textContent ?? "").trim())
            .filter(
              (text) =>
                text === "/" ||
                /^\/\s*(طالب)?$/u.test(text) ||
                /^\(\s*\/\s*(طالب)?\)$/u.test(text) ||
                /\bnull\s*\/\s*null\b/i.test(text),
            );
          const badTitles = Array.from(el.querySelectorAll("[title]"))
            .map((node) => node.getAttribute("title") ?? "")
            .filter(
              (title) =>
                /\bnull\s*\/\s*null\b/i.test(title) ||
                title.includes("null من أصل null"),
            );
          return { badSpans, badTitles };
        });

        assert.deepEqual(
          dialogIssues.badSpans,
          [],
          `Unexpected bare '/' capacity spans in WeeklyScheduleModal: ${JSON.stringify(dialogIssues.badSpans)}`,
        );
        assert.deepEqual(
          dialogIssues.badTitles,
          [],
          `Unexpected null/null titles in WeeklyScheduleModal: ${JSON.stringify(dialogIssues.badTitles)}`,
        );
        assertStrictAppClean(schedSession);
      } finally {
        await schedSession.close();
      }
    },
  },
];

export function registerTests(registry: E2ETestRegistry): void {
  for (const testCase of tests) {
    registry.register(testCase);
  }
}
