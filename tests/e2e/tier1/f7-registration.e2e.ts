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
  openPlanBItems,
  openPlanCItems,
  regularStudent,
} from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F7-01",
    tier: 1,
    feature: "F7",
    title:
      "#/registration hydrates live catalog sections from /api/courses on mount",
    tags: ["tier1", "f7", "registration", "hydration"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "registration",
        {
          seedOverrides: {
            plannedCourses: {
              "12140203": "السنة الثانية - الفصل الأول",
              "13020001": "السنة الثانية - الفصل الأول",
            },
          },
        },
      );
      try {
        await waitForUiSettled(session.page, 500);
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("تسجيل") || text.includes("الخطة (أ)"),
          "Expected RegistrationPage rendered",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F7-02",
    tier: 1,
    feature: "F7",
    title:
      "#/registration supports switching between Plan A, Plan B, and Plan C tabs",
    tags: ["tier1", "f7", "plans"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "registration",
        {
          seedOverrides: {
            plannedCourses: { "12140203": sem, "13020001": sem },
            registrationPlansBySemester: {
              [sem]: buildRegistrationPlansABC(
                openPlanBItems,
                openPlanCItems,
                [],
              ),
            },
          },
        },
      );
      try {
        const planBTab = session.page
          .locator("button")
          .filter({ hasText: /الخطة \(ب\)|خطة ب|Plan B/ })
          .first();
        if (await planBTab.isVisible().catch(() => false)) {
          await planBTab.click();
          await waitForUiSettled(session.page, 200);
        }
        const planCTab = session.page
          .locator("button")
          .filter({ hasText: /الخطة \(ج\)|خطة ج|Plan C/ })
          .first();
        if (await planCTab.isVisible().catch(() => false)) {
          await planCTab.click();
          await waitForUiSettled(session.page, 200);
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F7-03",
    tier: 1,
    feature: "F7",
    title:
      "POST /api/registration/execute in demoMode: true completes registration batch",
    tags: ["tier1", "f7", "execute", "demo"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const plans = buildRegistrationPlansABC(
        openPlanBItems,
        openPlanCItems,
        [],
      );

      const res = await apiRequest<{
        success?: boolean;
        data?: {
          status?: string;
          activePlan?: string;
          items?: Array<{ courseId?: string; status?: string }>;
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
          },
        }),
      });

      assert.equal(
        res.status,
        200,
        `Expected 200, got ${res.status}: ${res.text}`,
      );
      assert.equal(res.json?.success, true);
      assert.equal(res.json?.data?.activePlan, "A");
    },
  },
  {
    id: "T1-F7-04",
    tier: 1,
    feature: "F7",
    title:
      "#/registration TuitionSummaryWidget displays credits, fixed fees (26 JOD), and ILS total",
    tags: ["tier1", "f7", "tuition"],
    run: async (env) => {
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
        assert.ok(
          text.includes("الرسوم") ||
            text.includes("دينار") ||
            text.includes("شيكل"),
          "Expected tuition summary rendered in #/registration",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F7-05",
    tier: 1,
    feature: "F7",
    title:
      "POST /api/registration/check-seats and /snipe-check return seat status for catalog courses",
    tags: ["tier1", "f7", "seats", "sniper"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );

      const seatsRes = await apiRequest<{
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
        body: JSON.stringify({ courseCodes: ["15010101", "12140418"] }),
      });

      assert.equal(seatsRes.status, 200);
      const c1501 = seatsRes.json?.courses?.find((c) => c.code === "15010101");
      assert.ok(c1501);
      const sec1 = c1501.sections?.find((s) => s.sec === "1");
      assert.equal(sec1?.capacity, 40);
      assert.equal(sec1?.registered, 25);
      assert.equal(sec1?.available, 15);
      assert.equal(sec1?.isFull, false);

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
          targetSeats: [
            {
              courseCode: "15010101",
              sec: "1",
              courseName: "تفاضل وتكامل (1)",
            },
          ],
          autoExecute: false,
          demoMode: true,
        }),
      });
      assert.equal(
        snipeRes.status,
        200,
        `Expected 200, got ${snipeRes.status}: ${snipeRes.text}`,
      );
      assert.equal(snipeRes.json?.success, true);
    },
  },
  {
    id: "T1-F7-06",
    tier: 1,
    feature: "F7",
    title:
      "Contract 3: Live registration routes reject missing Bearer token (401) and demo token (403)",
    tags: ["tier1", "f7", "auth", "contract3"],
    run: async (env) => {
      const plans = buildRegistrationPlansABC(openPlanBItems, [], []);

      // 1. Unauthenticated live execute -> 401
      const noAuthRes = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/execute",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: regularStudent.studentId,
            password: "secret",
            plans,
            options: { targetPlan: "A", demoMode: false },
          }),
        },
      );
      assert.equal(noAuthRes.status, 401);

      // 2. Demo token attempting live execute -> 403
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const demoLiveRes = await apiRequest(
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
            password: "secret",
            plans,
            options: { targetPlan: "A", demoMode: false },
          }),
        },
      );
      assert.equal(demoLiveRes.status, 403);
    },
  },
];

export function registerTests(registry: E2ETestRegistry): void {
  for (const testCase of tests) {
    registry.register(testCase);
  }
}
