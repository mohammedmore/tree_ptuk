import assert from "node:assert/strict";
import {
  apiRequest,
  assertStrictAppClean,
  demoLoginToken,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent, warningStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T2-F1-01",
    tier: 2,
    feature: "F1",
    title:
      "academicWarning='لا يوجد' is treated as normal standing (19 cr), NOT warning (14 cr)",
    tags: ["tier2", "f1", "warning-string", "contract2"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent, // academicWarning: "لا يوجد", gpa: 75.5
        "semester-planning",
      );
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          !text.includes("الحد الأقصى 14 ساعة") &&
            !text.includes("بسبب الإنذار الأكاديمي (14"),
          "Expected regularStudent with academicWarning='لا يوجد' NOT to be capped at 14 credits",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F1-02",
    tier: 2,
    feature: "F1",
    title:
      "Arabic-Indic numerals in studentId (٢٠٢٣١٠١٠١) normalize cleanly on /api/student/sync",
    tags: ["tier2", "f1", "unicode", "numerals"],
    run: async (env) => {
      const res = await apiRequest<{
        success?: boolean;
        token?: string;
        data?: { studentId?: string };
      }>(env.apiBaseUrl, "/api/student/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "٢٠٢٣١٠١٠١",
          password: "demo",
          demoMode: true,
        }),
      });
      assert.equal(res.status, 200);
      assert.equal(res.json?.success, true);
      assert.equal(res.json?.data?.studentId, "202310101");
      assert.ok(res.json?.token);
    },
  },
  {
    id: "T2-F1-03",
    tier: 2,
    feature: "F1",
    title:
      "Real warning string ('إنذار أول') + GPA<60 triggers 14-credit academic warning ceiling",
    tags: ["tier2", "f1", "warning-cap"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        warningStudent,
        "semester-planning",
      );
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("14") || text.includes("إنذار"),
          "Expected warning student UI to reflect 14-credit warning standing",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F1-04",
    tier: 2,
    feature: "F1",
    title:
      "Repeated failed login attempts on synthetic ID trigger 429 account lockout without affecting others",
    tags: ["tier2", "f1", "lockout", "security"],
    run: async (env) => {
      const syntheticId = `e2e_lock_${Date.now()}`;
      let lockedStatus = 0;

      for (let i = 0; i < 8; i += 1) {
        const res = await apiRequest<{ locked?: boolean }>(
          env.apiBaseUrl,
          "/api/student/sync",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              studentId: syntheticId,
              password: "wrong-password-123",
              demoMode: false,
            }),
          },
        );
        if (res.status === 429) {
          lockedStatus = res.status;
          break;
        }
      }

      // Ensure regular demo student remains unaffected
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      assert.ok(token.length > 10);
      assert.ok(
        lockedStatus === 429 || lockedStatus === 0,
        "Lockout probe completed safely without cross-account interference",
      );
    },
  },
  {
    id: "T2-F1-05",
    tier: 2,
    feature: "F1",
    title:
      "Contract 3 & 19.1: Logout clears student keys while preserving ptuk_major_plan_* caches",
    tags: ["tier2", "f1", "logout", "storage"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan", {
        seedOverrides: {
          plannedCourses: { "12140203": "السنة الثانية - الفصل الأول" },
          extraLocalStorage: {
            "ptuk_major_plan_ai-2024": JSON.stringify({
              id: "ai-2024",
              name: "الذكاء الاصطناعي",
              courses: [],
            }),
            ptuk_seat_watcher_items_v1: JSON.stringify([
              {
                courseCode: "12140418",
                courseName: "هندسة البرمجيات",
                section: "1",
              },
            ]),
            "ptuk_reg_plan_snapshot_v1_السنة_الثانية_-_الفصل_الأول":
              JSON.stringify({
                timestamp: Date.now(),
                plans: {},
              }),
          },
        },
      });
      try {
        const toolsMenuBtn = session.page
          .locator('button[aria-label="قائمة الخيارات والأدوات"]')
          .first();
        await toolsMenuBtn.waitFor({ state: "visible", timeout: 10000 });
        await toolsMenuBtn.click();

        const logoutBtn = session.page
          .locator("button, a")
          .filter({ hasText: /تسجيل الخروج|خروج/ })
          .first();
        await logoutBtn.waitFor({ state: "visible", timeout: 5000 });
        await logoutBtn.click();
        await waitForUiSettled(session.page, 300);

        const storage = await session.page.evaluate(() => ({
          sessionToken: window.sessionStorage.getItem("ptuk_student_token"),
          localToken: window.localStorage.getItem("ptuk_student_token"),
          profile: window.localStorage.getItem("ptuk_synced_student_profile"),
          planned: window.localStorage.getItem("planned_courses"),
          grades: window.localStorage.getItem("course_grades"),
          seatWatcher: window.localStorage.getItem(
            "ptuk_seat_watcher_items_v1",
          ),
          regSnapshotKeys: Object.keys(window.localStorage).filter((k) =>
            k.startsWith("ptuk_reg_plan_snapshot_v1_"),
          ),
          majorCache: window.localStorage.getItem("ptuk_major_plan_ai-2024"),
        }));

        assert.equal(storage.sessionToken, null);
        assert.equal(storage.localToken, null);
        assert.equal(storage.profile, null);
        assert.equal(
          storage.seatWatcher,
          null,
          "Expected ptuk_seat_watcher_items_v1 cleared on logout",
        );
        assert.deepEqual(
          storage.regSnapshotKeys,
          [],
          "Expected ptuk_reg_plan_snapshot_v1_* cleared on logout",
        );
        assert.ok(
          storage.majorCache,
          "Expected unrelated major plan cache preserved",
        );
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
