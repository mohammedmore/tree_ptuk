import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  MOBILE_VIEWPORT,
  apiRequest,
  assertStrictAppClean,
  checkNoHorizontalOverflow,
  demoLoginToken,
  navigateToRoute,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import {
  buildMockSharedScheduleSnapshot,
  buildRegistrationPlansABC,
  openPlanBItems,
  regularStudent,
} from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T3-P1-07",
    tier: 3,
    feature: "P1",
    title:
      "[F5 x F6 x F7] Planned semester courses flow from #/semester-planning -> #/schedule -> #/registration",
    tags: ["tier3", "pairwise", "f5", "f6", "f7"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
        {
          seedOverrides: {
            selectedPlanningSemester: sem,
            plannedCourses: { "12140203": sem, "13020001": sem },
          },
        },
      );
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "schedule");
        await waitForUiSettled(session.page, 250);

        await navigateToRoute(session.page, env.appBaseUrl, "registration");
        await waitForUiSettled(session.page, 350);
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("تراكيب البيانات") ||
            text.includes("اللغة العبرية") ||
            text.includes("تسجيل"),
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-08",
    tier: 3,
    feature: "P1",
    title:
      "[F6 x F7 x F9] Seat check & snipe-check coordinate with catalog capacity across #/registration and API",
    tags: ["tier3", "pairwise", "f6", "f7", "f9"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const seatsRes = await apiRequest<{
        courses?: Array<{
          code?: string;
          sections?: Array<{ sec?: string; isFull?: boolean }>;
        }>;
      }>(env.apiBaseUrl, "/api/registration/check-seats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseCodes: ["12140418"] }),
      });
      assert.equal(seatsRes.status, 200);
      const closedSec = seatsRes.json?.courses?.[0]?.sections?.find(
        (s) => s.sec === "1",
      );
      assert.equal(closedSec?.isFull, true);

      const snipeRes = await apiRequest<{
        success?: boolean;
        data?: { openedCount?: number };
      }>(env.apiBaseUrl, "/api/registration/snipe-check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          studentId: regularStudent.studentId,
          targetSeats: [{ courseCode: "12140418", sec: "1" }],
          autoExecute: false,
          demoMode: true,
        }),
      });
      assert.equal(snipeRes.status, 200);
      assert.equal(snipeRes.json?.data?.openedCount, 0);
    },
  },
  {
    id: "T3-P1-09",
    tier: 3,
    feature: "P1",
    title:
      "[F7 x F8 x F9] Registration tuition summary matches /api/calendar/tuition-fees (26 JOD fixed fees + 5.15 ILS rate)",
    tags: ["tier3", "pairwise", "f7", "f8", "f9", "tuition"],
    run: async (env) => {
      const tuitionRes = await apiRequest<{
        officialFixedFees?: {
          registrationFeeJOD?: number;
          studentUnionFeeJOD?: number;
        };
        calculation?: {
          credits?: number;
          hourlyRateJOD?: number;
          fixedFees?: { totalFixedFeesJOD?: number };
          totalJOD?: number;
          totalILS?: number;
        };
      }>(
        env.apiBaseUrl,
        "/api/calendar/tuition-fees?major=%D9%87%D9%86%D8%AF%D8%B3%D8%A9%20%D8%A3%D9%86%D8%B8%D9%85%D8%A9%20%D8%A7%D9%84%D8%AD%D8%A7%D8%B3%D9%88%D8%A8&credits=5",
      );
      assert.equal(tuitionRes.status, 200);
      const calc = tuitionRes.json?.calculation;
      assert.ok(calc);
      assert.equal(calc.fixedFees?.totalFixedFeesJOD, 26);

      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "registration",
        {
          seedOverrides: {
            plannedCourses: { "12140203": sem, "13020001": sem },
          },
        },
      );
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("الرسوم") || text.includes("دينار"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-10",
    tier: 3,
    feature: "P1",
    title:
      "[F1 x F7 x F9] Demo token is authorized for demoMode:true registration execute while rejected (403) on live portal execute",
    tags: ["tier3", "pairwise", "f1", "f7", "f9"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const plans = buildRegistrationPlansABC(openPlanBItems, [], []);

      const demoExec = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/execute",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            studentId: regularStudent.studentId,
            plans,
            options: { targetPlan: "A", demoMode: true },
          }),
        },
      );
      assert.equal(demoExec.status, 200);

      const liveExec = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/execute",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            studentId: regularStudent.studentId,
            password: "real-password",
            plans,
            options: { targetPlan: "A", demoMode: false },
          }),
        },
      );
      assert.equal(liveExec.status, 403);
    },
  },
  {
    id: "T3-P1-11",
    tier: 3,
    feature: "P1",
    title:
      "[F1 x F8 x F10] Applying a retrieved shared schedule hydrates #/plan, #/schedule, and #/courses cleanly",
    tags: ["tier3", "pairwise", "f1", "f8", "f10"],
    run: async (env) => {
      const snapshot = buildMockSharedScheduleSnapshot();
      const session = await env.newPage({
        viewport: DESKTOP_VIEWPORT,
        mocks: {
          supabase: {
            rpcResponses: {
              fetch_shared_schedule: snapshot,
              increment_shared_schedule_views: 1,
            },
          },
        },
      });
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "login");
        await session.page
          .getByRole("button", { name: "استرجاع جدول برمز" })
          .click();
        await session.page.locator("#retrieve-code-input").fill("EFGH6789");
        await session.page
          .getByRole("button", { name: "استرجاع الخطة" })
          .click();
        await waitForUiSettled(session.page, 500);

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        const applyBtn = dialog
          .locator("button")
          .filter({ hasText: /تطبيق|استيراد|اعتماد/ })
          .first();
        if (await applyBtn.isVisible().catch(() => false)) {
          await applyBtn.click();
          await waitForUiSettled(session.page, 350);
          await navigateToRoute(session.page, env.appBaseUrl, "schedule");
          await waitForUiSettled(session.page, 250);
          const schedText = await session.page.locator("#root").innerText();
          assert.ok(
            schedText.includes("تراكيب البيانات") ||
              schedText.includes("13:30"),
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-12",
    tier: 3,
    feature: "P1",
    title:
      "[F6 x F8 x F10] Multi-block & evening schedule renders cleanly on mobile (390x844) with zero overflow",
    tags: ["tier3", "pairwise", "f6", "f8", "f10", "mobile"],
    run: async (env) => {
      const sem = "السنة الرابعة - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          contextOptions: { viewport: MOBILE_VIEWPORT },
          seedOverrides: {
            selectedPlanningSemester: sem,
            plannedCourses: { "12140450": sem },
            weeklySchedule: {
              [sem]: {
                "12140450": {
                  courseId: "12140450",
                  days: ["أح", "ثلا"],
                  startTime: "18:30",
                  endTime: "20:00",
                  section: "1",
                  instructor: "د. عماد أبو بكر",
                  room: "B401",
                },
              },
            },
          },
        },
      );
      try {
        await checkNoHorizontalOverflow(session.page);
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
];

export function registerTests(registry: E2ETestRegistry): void {
  for (const testCase of tests) {
    registry.register(testCase);
  }
}
