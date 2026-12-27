import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  apiRequest,
  assertStrictAppClean,
  demoLoginToken,
  navigateToRoute,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F1-01",
    tier: 1,
    feature: "F1",
    title:
      "Demo login via #/login form redirects to #/plan and hydrates student profile",
    tags: ["tier1", "f1", "auth", "login"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "login");
        await session.page
          .getByRole("tab", { name: "الدخول المباشر" })
          .click();
        await session.page.locator("#username-input").fill("demo");
        await session.page.locator("#password-input").fill("demo-pass");
        await session.page
          .getByRole("button", { name: "دخول وجلب السجل" })
          .click();

        await session.page.waitForFunction(
          () => window.location.hash.includes("plan"),
          undefined,
          { timeout: 15000 },
        );
        await waitForUiSettled(session.page);

        const state = await session.page.evaluate(() => ({
          profileRaw: window.localStorage.getItem(
            "ptuk_synced_student_profile",
          ),
          sessionToken: window.sessionStorage.getItem("ptuk_student_token"),
          localToken: window.localStorage.getItem("ptuk_student_token"),
          rootText: document.getElementById("root")?.innerText ?? "",
        }));

        assert.ok(
          state.profileRaw,
          "Expected student profile cached after login",
        );
        const token = state.sessionToken ?? state.localToken;
        assert.ok(
          token && token.length > 10,
          "Expected session token stored after login",
        );
        assert.ok(
          state.rootText.trim().length > 0,
          "Expected non-empty #/plan content",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F1-02",
    tier: 1,
    feature: "F1",
    title:
      "Guest mode navigation from #/login opens #/plan without student token",
    tags: ["tier1", "f1", "guest"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "login");
        await session.page.getByRole("button", { name: "تصفح كضيف" }).click();

        await session.page.waitForFunction(
          () => window.location.hash.includes("plan"),
          undefined,
          { timeout: 10000 },
        );
        await waitForUiSettled(session.page);

        const storage = await session.page.evaluate(() => ({
          sessionToken: window.sessionStorage.getItem("ptuk_student_token"),
          localToken: window.localStorage.getItem("ptuk_student_token"),
          profile: window.localStorage.getItem("ptuk_synced_student_profile"),
        }));
        assert.equal(storage.sessionToken, null);
        assert.equal(storage.localToken, null);
        assert.equal(storage.profile, null);
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F1-03",
    tier: 1,
    feature: "F1",
    title:
      "Contract 3: Demo login stores JWT strictly in sessionStorage, never localStorage",
    tags: ["tier1", "f1", "security", "contract3"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "login");
        await session.page
          .getByRole("tab", { name: "الدخول المباشر" })
          .click();
        await session.page.locator("#username-input").fill("demo_202310101");
        await session.page.locator("#password-input").fill("demo");
        await session.page
          .getByRole("button", { name: "دخول وجلب السجل" })
          .click();

        await session.page.waitForFunction(
          () => window.location.hash.includes("plan"),
          undefined,
          { timeout: 15000 },
        );
        await waitForUiSettled(session.page);

        const tokens = await session.page.evaluate(() => ({
          sessionToken: window.sessionStorage.getItem("ptuk_student_token"),
          localToken: window.localStorage.getItem("ptuk_student_token"),
        }));

        assert.ok(
          tokens.sessionToken && tokens.sessionToken.length > 10,
          "Expected JWT token in sessionStorage (ptuk_student_token)",
        );
        assert.equal(
          tokens.localToken,
          null,
          "Expected JWT NOT to be persisted in localStorage per Contract 3",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F1-04",
    tier: 1,
    feature: "F1",
    title:
      "Logout revokes Bearer token server-side and clears client session state",
    tags: ["tier1", "f1", "logout", "contract3"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );

      // Verify token works before logout
      const beforeRes = await apiRequest(
        env.apiBaseUrl,
        `/api/student/${regularStudent.studentId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      assert.equal(beforeRes.status, 200);

      // Logout via API
      const logoutRes = await apiRequest<{ success?: boolean }>(
        env.apiBaseUrl,
        "/api/student/logout",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      assert.equal(logoutRes.status, 200);
      assert.equal(logoutRes.json?.success, true);

      // Token must be rejected after logout
      const afterRes = await apiRequest(
        env.apiBaseUrl,
        `/api/student/${regularStudent.studentId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      assert.ok(
        afterRes.status === 401 || afterRes.status === 403,
        `Expected revoked token to return 401/403, got ${afterRes.status}`,
      );

      // Also verify UI logout clears student profile & storage keys when invoked
      const session = await openRouteAsStudent(env, regularStudent, "plan", {
        token,
        seedOverrides: {
          plannedCourses: { "12140203": "السنة الثانية - الفصل الأول" },
        },
      });
      try {
        const logoutBtn = session.page
          .locator("button, a")
          .filter({ hasText: /تسجيل الخروج|خروج/ })
          .first();
        if (await logoutBtn.isVisible().catch(() => false)) {
          await logoutBtn.click();
          await waitForUiSettled(session.page);
          const afterUi = await session.page.evaluate(() => ({
            sessionToken: window.sessionStorage.getItem("ptuk_student_token"),
            profile: window.localStorage.getItem("ptuk_synced_student_profile"),
          }));
          assert.equal(afterUi.sessionToken, null);
          assert.equal(afterUi.profile, null);
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F1-05",
    tier: 1,
    feature: "F1",
    title:
      "Login form client validation messages and password visibility toggle",
    tags: ["tier1", "f1", "validation", "a11y"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "login");
        await session.page
          .getByRole("tab", { name: "الدخول المباشر" })
          .click();
        await session.page.locator("#username-input").fill("");
        await session.page
          .getByRole("button", { name: "دخول وجلب السجل" })
          .click();

        const userErr = session.page.getByText(
          "أدخل اسم المستخدم أو الرقم الجامعي.",
        );
        await userErr.waitFor({ state: "visible", timeout: 5000 });

        await session.page.locator("#username-input").fill("demo");
        await session.page.locator("#password-input").fill("");
        await session.page
          .getByRole("button", { name: "دخول وجلب السجل" })
          .click();

        const passErr = session.page.getByText(
          "أدخل كلمة المرور للدخول الحي عبر بوابة Edugate.",
        );
        await passErr.waitFor({ state: "visible", timeout: 5000 });

        // Password toggle
        assert.equal(
          await session.page.locator("#password-input").getAttribute("type"),
          "password",
        );
        await session.page
          .getByRole("button", { name: "إظهار كلمة المرور" })
          .click();
        assert.equal(
          await session.page.locator("#password-input").getAttribute("type"),
          "text",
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
