import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  MOBILE_VIEWPORT,
  loginViaDemoApi,
  navigateToRoute,
  seedBrowserState,
} from "./harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "./harness/types.ts";
import { regularStudent } from "./fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "SMOKE-01",
    tier: "smoke",
    feature: "F9",
    title:
      "Isolated backend health, Vite /api proxy, seeded catalog and majors",
    tags: ["smoke", "isolation", "backend"],
    run: async (env) => {
      const healthRes = await fetch(`${env.apiBaseUrl}/api/health`);
      if (healthRes.status !== 200) {
        const body = await healthRes.text();
        assert.fail(
          `Expected /api/health to return 200, got ${healthRes.status}: ${body}`,
        );
      }
      const health = (await healthRes.json()) as {
        status?: string;
        database?: { sqliteHealthy?: boolean };
      };
      assert.equal(
        health.database?.sqliteHealthy,
        true,
        "Expected isolated SQLite database to be healthy",
      );

      const proxiedHealthRes = await fetch(`${env.appBaseUrl}/api/health`);
      assert.equal(
        proxiedHealthRes.status,
        200,
        "Expected Vite /api/health proxy to reach isolated backend",
      );

      const coursesRes = await fetch(`${env.apiBaseUrl}/api/courses`);
      assert.equal(
        coursesRes.status,
        200,
        "Expected /api/courses to return 200",
      );
      const courses = (await coursesRes.json()) as Array<{ code?: string }>;
      const codes = new Set(courses.map((c) => c.code));
      assert.ok(
        codes.has("15010101"),
        "Expected normalCatalog course 15010101",
      );
      assert.ok(
        codes.has("15010400"),
        "Expected edgeCatalog 0-section course 15010400",
      );
      assert.ok(
        codes.has("14010201"),
        "Expected edgeCatalog multi-block course 14010201",
      );

      const majorsRes = await fetch(`${env.apiBaseUrl}/api/majors`);
      assert.equal(majorsRes.status, 200, "Expected /api/majors to return 200");
      const majors = (await majorsRes.json()) as Array<{ id?: string }>;
      const majorIds = new Set(majors.map((m) => m.id));
      assert.ok(majorIds.has("cse-2023"), "Expected cse-2023 major");
      assert.ok(majorIds.has("ai-2024"), "Expected ai-2024 major");
      assert.ok(
        majorIds.has("diploma-it-2024"),
        "Expected diploma-it-2024 major",
      );
    },
  },
  {
    id: "SMOKE-02",
    tier: "smoke",
    feature: "F1",
    title: "Demo login API and /api/student/:id Bearer token enforcement",
    tags: ["smoke", "auth", "api"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        const { token, profile } = await loginViaDemoApi(
          session.page,
          env.apiBaseUrl,
          "202310101",
        );
        assert.ok(token.length > 10, "Expected non-empty signed student token");
        assert.equal(profile.studentId, "202310101");

        const unauthRes = await fetch(
          `${env.apiBaseUrl}/api/student/202310101`,
        );
        assert.ok(
          unauthRes.status === 401 || unauthRes.status === 403,
          `Expected 401 or 403 without Bearer token, got ${unauthRes.status}`,
        );

        const authRes = await fetch(`${env.apiBaseUrl}/api/student/202310101`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(
          authRes.status,
          200,
          "Expected 200 with valid Bearer token",
        );
        const authJson = (await authRes.json()) as {
          success?: boolean;
          data?: { studentId?: string };
        };
        assert.equal(authJson.success, true);
        assert.equal(authJson.data?.studentId, "202310101");
        session.assertNoAppErrors();
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "SMOKE-03",
    tier: "smoke",
    feature: "F10",
    title:
      "Browser boot on #/login and #/plan across desktop and mobile RTL viewports",
    tags: ["smoke", "browser", "rtl", "mobile"],
    run: async (env) => {
      const desktop = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await navigateToRoute(desktop.page, env.appBaseUrl, "login");
        const loginDir = await desktop.page.evaluate(() =>
          document.documentElement.getAttribute("dir"),
        );
        assert.equal(loginDir, "rtl", "Expected dir=rtl on #/login");

        await navigateToRoute(desktop.page, env.appBaseUrl, "plan");
        const planText = await desktop.page.locator("#root").innerText();
        assert.ok(planText.trim().length > 0, "Expected non-empty #/plan UI");
        desktop.assertNoAppErrors({ failOnLocalApiErrors: true });
      } finally {
        await desktop.close();
      }

      const mobile = await env.newPage({ viewport: MOBILE_VIEWPORT });
      try {
        await navigateToRoute(mobile.page, env.appBaseUrl, "plan");
        const metrics = await mobile.page.evaluate(() => ({
          innerWidth: window.innerWidth,
          dir: document.documentElement.getAttribute("dir"),
          textLen: (document.getElementById("root")?.innerText ?? "").trim()
            .length,
        }));
        assert.equal(metrics.innerWidth, MOBILE_VIEWPORT.width);
        assert.equal(metrics.dir, "rtl");
        assert.ok(metrics.textLen > 0, "Expected non-empty mobile #/plan UI");
        mobile.assertNoAppErrors({ failOnLocalApiErrors: true });
      } finally {
        await mobile.close();
      }
    },
  },
  {
    id: "SMOKE-04",
    tier: "smoke",
    feature: "F2",
    title:
      "seedBrowserState schema v1 and student profile persistence across reload",
    tags: ["smoke", "storage", "hydration"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await seedBrowserState(session.page, {
          studentProfile: regularStudent,
          studentToken: "smoke-seed-token",
          activeMajorId: regularStudent.majorId,
          activeMajorName: regularStudent.majorName,
          completedCourses: regularStudent.passedCourseIds,
          plannedCourses: {
            "13020001": "السنة الثانية - الفصل الأول",
          },
          courseGrades: regularStudent.courseGrades,
        });

        await navigateToRoute(session.page, env.appBaseUrl, "plan");
        // Wait for initial App.tsx student-sync effect & 150ms debounced storage flush
        await session.page.waitForTimeout(300);

        await session.page.reload({ waitUntil: "domcontentloaded" });
        await session.page.waitForFunction(
          () => {
            const root = document.getElementById("root");
            return Boolean(root && root.innerText.trim().length > 0);
          },
          undefined,
          { timeout: 15000 },
        );

        const persisted = await session.page.evaluate(() => ({
          plannedRaw: window.localStorage.getItem("planned_courses"),
          completedRaw: window.localStorage.getItem("completed_courses"),
          profileRaw: window.localStorage.getItem(
            "ptuk_synced_student_profile",
          ),
          sessionToken: window.sessionStorage.getItem("ptuk_student_token"),
          bodyText: document.getElementById("root")?.innerText ?? "",
        }));

        assert.ok(
          persisted.plannedRaw,
          "Expected planned_courses in localStorage",
        );
        assert.ok(
          persisted.completedRaw,
          "Expected completed_courses in localStorage",
        );
        assert.ok(
          persisted.profileRaw,
          "Expected ptuk_synced_student_profile in localStorage",
        );
        assert.equal(persisted.sessionToken, "smoke-seed-token");

        const plannedEnvelope = JSON.parse(persisted.plannedRaw) as {
          schemaVersion?: number;
          value?: Record<string, string>;
        };
        assert.equal(plannedEnvelope.schemaVersion, 1);
        assert.equal(
          plannedEnvelope.value?.["13020001"],
          "السنة الثانية - الفصل الأول",
        );

        const completedEnvelope = JSON.parse(persisted.completedRaw) as {
          schemaVersion?: number;
          value?: string[];
        };
        assert.equal(completedEnvelope.schemaVersion, 1);
        assert.ok(
          Array.isArray(completedEnvelope.value) &&
            completedEnvelope.value.includes("15010101"),
          "Expected completed_courses schema v1 array to preserve 15010101",
        );

        const profileObj = JSON.parse(persisted.profileRaw) as {
          studentName?: string;
        };
        assert.equal(profileObj.studentName, regularStudent.studentName);
        assert.ok(
          persisted.bodyText.includes(regularStudent.studentName),
          "Expected hydrated student name to render in UI after reload",
        );
        // Pre-M3 App.tsx:673 writes raw string to selected_planning_semester which App.tsx:457
        // attempts to JSON.parse on reload; allow that known pre-M3 message while rejecting all others.
        session.assertNoAppErrors({
          failOnLocalApiErrors: true,
          allowConsoleErrorPatterns: [
            /Unable to parse localStorage key "selected_planning_semester"/,
          ],
        });
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "SMOKE-05",
    tier: "smoke",
    feature: "F8",
    title:
      "installSafeNetworkGuards intercepts Edugate and Supabase without real network calls",
    tags: ["smoke", "network-guard", "isolation"],
    run: async (env) => {
      const mockedSession = await env.newPage({
        viewport: DESKTOP_VIEWPORT,
        mocks: {
          ptuk: async (route) => {
            await route.fulfill({
              status: 200,
              contentType: "application/json; charset=utf-8",
              body: JSON.stringify({ intercepted: "ptuk" }),
            });
          },
          supabase: {
            insertResponse: [{ id: "E2ESMOKE" }],
          },
        },
      });

      try {
        await navigateToRoute(mockedSession.page, env.appBaseUrl, "plan");

        const results = await mockedSession.page.evaluate(async () => {
          const ptukRes = await fetch(
            "https://edugate.ptuk.edu.ps/student/onlineRegistration",
          );
          const ptukJson = (await ptukRes.json()) as { intercepted?: string };

          const supaRes = await fetch(
            "https://mock-e2e-project.supabase.co/rest/v1/shared_schedules",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: "E2ESMOKE" }),
            },
          );
          const supaJson = (await supaRes.json()) as Array<{ id?: string }>;

          const fontRes = await fetch(
            "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic",
          );

          return {
            ptukStatus: ptukRes.status,
            ptukJson,
            supaStatus: supaRes.status,
            supaJson,
            fontStatus: fontRes.status,
          };
        });

        assert.equal(results.ptukStatus, 200);
        assert.equal(results.ptukJson.intercepted, "ptuk");
        assert.equal(results.supaStatus, 201);
        assert.equal(results.supaJson[0]?.id, "E2ESMOKE");
        assert.equal(results.fontStatus, 200);

        assert.ok(
          mockedSession.errors.blockedExternalRequests.some((u) =>
            u.includes("edugate.ptuk.edu.ps"),
          ),
          "Expected edugate.ptuk.edu.ps to be recorded in blockedExternalRequests",
        );
        assert.ok(
          mockedSession.errors.blockedExternalRequests.some((u) =>
            u.includes("supabase.co"),
          ),
          "Expected supabase.co to be recorded in blockedExternalRequests",
        );
        mockedSession.assertNoAppErrors({ failOnLocalApiErrors: true });
      } finally {
        await mockedSession.close();
      }

      const defaultGuardSession = await env.newPage({
        viewport: DESKTOP_VIEWPORT,
      });
      try {
        await navigateToRoute(
          defaultGuardSession.page,
          env.appBaseUrl,
          "login",
        );
        const defaultProbe = await defaultGuardSession.page.evaluate(
          async () => {
            let ptukBlocked = false;
            try {
              await fetch("https://edugate.ptuk.edu.ps/student/login");
            } catch {
              ptukBlocked = true;
            }
            const supaRes = await fetch(
              "https://mock-e2e-project.supabase.co/rest/v1/shared_schedules",
            );
            return {
              ptukBlocked,
              supaStatus: supaRes.status,
            };
          },
        );
        assert.equal(
          defaultProbe.ptukBlocked,
          true,
          "Expected default guard to abort unmocked edugate.ptuk.edu.ps request",
        );
        assert.equal(
          defaultProbe.supaStatus,
          503,
          "Expected default guard to return deterministic 503 for unmocked supabase.co",
        );
        assert.equal(
          defaultGuardSession.errors.unexpectedExternalRequests.length,
          0,
        );
      } finally {
        await defaultGuardSession.close();
      }
    },
  },
];

export function registerTests(registry: E2ETestRegistry): void {
  for (const testCase of tests) {
    registry.register(testCase);
  }
}
