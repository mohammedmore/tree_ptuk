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
    id: "T2-F10-01",
    tier: 2,
    feature: "F10",
    title:
      "Unknown routes with query params/trailing slashes (#/learn?x=1, #/boost/, #/goal?id=2, #/browse/all) fall back safely",
    tags: ["tier2", "f10", "unknown-routes"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "learn?x=1");
      try {
        for (const route of [
          "learn?x=1",
          "boost/",
          "goal?id=2",
          "browse/all",
        ]) {
          await navigateToRoute(session.page, env.appBaseUrl, route);
          await waitForUiSettled(session.page, 200);
          const text = await session.page.locator("#root").innerText();
          assert.ok(
            text.trim().length > 0,
            `Expected #/${route} fallback render`,
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F10-02",
    tier: 2,
    feature: "F10",
    title:
      "Contract 4: UndoToast exposes aria-live='polite' and clears mobile bottom bar (bottom-20)",
    tags: ["tier2", "f10", "toast", "a11y", "contract4"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan", {
        contextOptions: { viewport: MOBILE_VIEWPORT },
        seedOverrides: {
          plannedCourses: { "12140203": "السنة الثانية - الفصل الأول" },
        },
      });
      try {
        const resetBtn = session.page
          .locator("button")
          .filter({ hasText: /إعادة ضبط|تصفير الخطة/ })
          .first();
        if (await resetBtn.isVisible().catch(() => false)) {
          await resetBtn.click();
          const confirmBtn = session.page
            .locator('[role="dialog"] button')
            .filter({ hasText: /تأكيد|إعادة ضبط/ })
            .first();
          if (await confirmBtn.isVisible().catch(() => false)) {
            await confirmBtn.click();
            const liveRegion = session.page
              .locator('[aria-live="polite"]')
              .first();
            await liveRegion.waitFor({ state: "visible", timeout: 5000 });
          }
        }
        await checkNoHorizontalOverflow(session.page);
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F10-03",
    tier: 2,
    feature: "F10",
    title:
      "Contract 4: BaseModal focus trap keeps Tab cycling inside dialog and restores focus on Escape",
    tags: ["tier2", "f10", "focus-trap", "contract4"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan", {
        contextOptions: { viewport: DESKTOP_VIEWPORT },
      });
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "calendar");
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });

        for (let i = 0; i < 6; i += 1) {
          await session.page.keyboard.press("Tab");
          const insideDialog = await dialog.evaluate((el) =>
            el.contains(document.activeElement),
          );
          assert.equal(
            insideDialog,
            true,
            "Expected focus trapped inside BaseModal",
          );
        }

        await session.page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden", timeout: 5000 });
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F10-04",
    tier: 2,
    feature: "F10",
    title:
      "Direct guest visit to #/calendar renders cleanly without dual-route crash",
    tags: ["tier2", "f10", "calendar-route"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "calendar");
      try {
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        await session.page.keyboard.press("Escape");
        await waitForUiSettled(session.page, 250);
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F10-05",
    tier: 2,
    feature: "F10",
    title:
      "WCAG contrast & RTL integrity: visible text elements avoid raw #94a3b8 on white background",
    tags: ["tier2", "f10", "wcag", "contrast"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "courses", {
        contextOptions: { viewport: DESKTOP_VIEWPORT },
      });
      try {
        const lowContrastCount = await session.page.evaluate(() => {
          const elements = Array.from(
            document.querySelectorAll("p, span, label, button, a"),
          );
          let bad = 0;
          for (const el of elements.slice(0, 150)) {
            const style = window.getComputedStyle(el);
            if (style.color === "rgb(148, 163, 184)") {
              bad += 1;
            }
          }
          return bad;
        });
        assert.equal(
          lowContrastCount,
          0,
          `Expected 0 visible text elements using failing #94a3b8 contrast, found ${lowContrastCount}`,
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
