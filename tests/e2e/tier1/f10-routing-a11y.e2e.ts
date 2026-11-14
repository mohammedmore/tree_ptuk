import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  MOBILE_VIEWPORT,
  assertStrictAppClean,
  checkNoHorizontalOverflow,
  navigateToRoute,
  openRouteAsGuest,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F10-01",
    tier: 1,
    feature: "F10",
    title: "All 8 canonical hash routes render cleanly with 0 pageerrors",
    tags: ["tier1", "f10", "routes"],
    run: async (env) => {
      const routes = [
        "plan",
        "courses",
        "schedule",
        "gpa",
        "semester-planning",
        "registration",
        "calendar",
        "login",
      ] as const;

      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        for (const route of routes) {
          await navigateToRoute(session.page, env.appBaseUrl, route);
          await waitForUiSettled(session.page, 200);
          const len = await session.page.evaluate(
            () =>
              (document.getElementById("root")?.innerText ?? "").trim().length,
          );
          assert.ok(len > 0, `Expected non-empty render on #/${route}`);
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F10-02",
    tier: 1,
    feature: "F10",
    title:
      "Unknown hash routes (#/learn, #/boost, #/goal, #/browse) fall back safely to plan view",
    tags: ["tier1", "f10", "fallback"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "learn");
      try {
        for (const unknown of ["learn", "boost", "goal", "browse"]) {
          await navigateToRoute(session.page, env.appBaseUrl, unknown);
          await waitForUiSettled(session.page, 200);
          const text = await session.page.locator("#root").innerText();
          assert.ok(
            text.includes("تفاضل وتكامل") || text.includes("الخطة"),
            `Expected #/${unknown} to render fallback PlanPage`,
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F10-03",
    tier: 1,
    feature: "F10",
    title:
      "Desktop sidebar collapse state toggles via Alt+B and persists across reload",
    tags: ["tier1", "f10", "sidebar"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        const before = await session.page.evaluate(() =>
          window.localStorage.getItem("planner_sidebar_collapsed"),
        );
        await session.page.keyboard.press("Alt+b");
        await waitForUiSettled(session.page, 200);
        const after = await session.page.evaluate(() =>
          window.localStorage.getItem("planner_sidebar_collapsed"),
        );
        assert.notEqual(
          after,
          before,
          "Expected Alt+B to toggle sidebar collapsed state",
        );

        await session.page.reload({ waitUntil: "domcontentloaded" });
        await waitForUiSettled(session.page, 200);
        const reloaded = await session.page.evaluate(() =>
          window.localStorage.getItem("planner_sidebar_collapsed"),
        );
        assert.equal(reloaded, after);
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F10-04",
    tier: 1,
    feature: "F10",
    title:
      "Mobile bottom navigation bar exposes >= 44px touch targets with zero horizontal overflow",
    tags: ["tier1", "f10", "mobile", "a11y"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan", {
        contextOptions: { viewport: MOBILE_VIEWPORT },
      });
      try {
        const nav = session.page.getByRole("navigation", {
          name: "التنقل الرئيسي للهاتف",
        });
        await nav.waitFor({ state: "visible", timeout: 10000 });
        const linkBoxes = await nav.locator("a").evaluateAll((els) =>
          els.map((el) => {
            const rect = el.getBoundingClientRect();
            return { width: rect.width, height: rect.height };
          }),
        );
        assert.ok(linkBoxes.length >= 5);
        for (const box of linkBoxes) {
          assert.ok(
            box.width >= 44 && box.height >= 44,
            `Expected >=44x44 touch target, got ${box.width}x${box.height}`,
          );
        }
        await checkNoHorizontalOverflow(session.page);
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F10-05",
    tier: 1,
    feature: "F10",
    title:
      "BaseModal dialogs expose role=dialog, aria-modal=true, and dismiss on Escape",
    tags: ["tier1", "f10", "modal", "a11y"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "calendar",
        {
          contextOptions: { viewport: DESKTOP_VIEWPORT },
        },
      );
      try {
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 15000 });
        assert.equal(await dialog.getAttribute("aria-modal"), "true");

        await session.page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden", timeout: 5000 });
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
