import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  MOBILE_VIEWPORT,
  assertStrictAppClean,
  checkNoHorizontalOverflow,
  navigateToRoute,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T4-J1-05",
    tier: 4,
    feature: "J1",
    title:
      "Journey 5 (Desktop 1440x900): All 8 canonical routes + unknown routes (#/learn, #/boost, #/goal, #/browse) fallback with 0 errors",
    tags: ["tier4", "journey", "routes", "fallback"],
    run: async (env) => {
      const canonicalRoutes = [
        "login",
        "plan",
        "courses",
        "schedule",
        "gpa",
        "semester-planning",
        "registration",
        "calendar",
      ] as const;

      const unknownRoutes = ["learn", "boost", "goal", "browse"] as const;

      const session = await openRouteAsStudent(env, regularStudent, "plan", {
        contextOptions: { viewport: DESKTOP_VIEWPORT },
      });
      try {
        for (const route of canonicalRoutes) {
          await navigateToRoute(session.page, env.appBaseUrl, route);
          await waitForUiSettled(session.page, 250);
          if (route === "calendar") {
            const dialog = session.page
              .locator('[role="dialog"]:visible')
              .last();
            await dialog.waitFor({ state: "visible", timeout: 8000 });
            await session.page.keyboard.press("Escape");
            await waitForUiSettled(session.page, 200);
          }
          await checkNoHorizontalOverflow(session.page);
        }

        for (const unknown of unknownRoutes) {
          await navigateToRoute(session.page, env.appBaseUrl, unknown);
          await waitForUiSettled(session.page, 250);
          const text = await session.page.locator("#root").innerText();
          assert.ok(
            text.includes("تفاضل وتكامل") || text.includes("الخطة"),
            `Expected unknown route #/${unknown} to fall back safely to PlanPage`,
          );
        }

        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T4-J1-06",
    tier: 4,
    feature: "J1",
    title:
      "Journey 6 (Mobile 390x844): Bottom navigation bar, courses, schedule, registration & unknown route fallback",
    tags: ["tier4", "journey", "mobile"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(env, regularStudent, "plan", {
        contextOptions: { viewport: MOBILE_VIEWPORT },
        seedOverrides: {
          plannedCourses: { "12140203": sem, "13020001": sem },
        },
      });
      try {
        const nav = session.page.getByRole("navigation", {
          name: "التنقل الرئيسي للهاتف",
        });
        await nav.waitFor({ state: "visible", timeout: 10000 });

        for (const tabLabel of [
          "الفصل",
          "المواد",
          "الجدول",
          "المعدل",
          "الخطة",
        ]) {
          await nav.getByRole("link", { name: tabLabel }).click();
          await waitForUiSettled(session.page, 250);
          await checkNoHorizontalOverflow(session.page);
        }

        await navigateToRoute(session.page, env.appBaseUrl, "registration");
        await waitForUiSettled(session.page, 350);
        await checkNoHorizontalOverflow(session.page);

        await navigateToRoute(session.page, env.appBaseUrl, "learn");
        await waitForUiSettled(session.page, 250);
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
