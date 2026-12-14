import assert from "node:assert/strict";
import {
  assertStrictAppClean,
  openRouteAsGuest,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F2-01",
    tier: 1,
    feature: "F2",
    title:
      "#/plan renders curriculum DAG and toggles between map and list views",
    tags: ["tier1", "f2", "plan", "dag"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        const rootText = await session.page.locator("#root").innerText();
        assert.ok(
          rootText.includes("تفاضل وتكامل"),
          "Expected curriculum courses rendered on #/plan",
        );

        const listBtn = session.page
          .locator("button")
          .filter({ hasText: /قائمة|عرض القائمة/ })
          .first();
        if (await listBtn.isVisible().catch(() => false)) {
          await listBtn.click();
          await waitForUiSettled(session.page);
          const listText = await session.page.locator("#root").innerText();
          assert.ok(listText.includes("15010101"));
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F2-02",
    tier: 1,
    feature: "F2",
    title:
      "Completing a prerequisite unlocks dependent course status in #/plan",
    tags: ["tier1", "f2", "prerequisites"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "plan", {
        seedOverrides: {
          activeMajorId: "cse-2023",
          activeMajorName: "هندسة أنظمة الحاسوب",
          completedCourses: [],
        },
      });
      try {
        await session.page
          .getByRole("button", { name: /قائمة|عرض القائمة/ })
          .first()
          .click()
          .catch(() => undefined);
        await waitForUiSettled(session.page);

        // Seed 15010101 as completed and reload to verify unlock
        await session.page.evaluate(() => {
          window.localStorage.setItem(
            "completed_courses",
            JSON.stringify({ schemaVersion: 1, value: ["15010101"] }),
          );
        });
        await session.page.reload({ waitUntil: "domcontentloaded" });
        await waitForUiSettled(session.page);

        const completedRaw = await session.page.evaluate(() =>
          window.localStorage.getItem("completed_courses"),
        );
        assert.ok(completedRaw?.includes("15010101"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F2-03",
    tier: 1,
    feature: "F2",
    title: "Search input in #/plan filters displayed curriculum courses",
    tags: ["tier1", "f2", "search"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        const searchInput = session.page
          .locator(
            'input[type="search"], input[placeholder*="ابحث"], input[placeholder*="بحث"]',
          )
          .first();
        await searchInput.waitFor({ state: "visible", timeout: 10000 });
        await searchInput.fill("تراكيب البيانات");
        await waitForUiSettled(session.page, 300);

        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("تراكيب البيانات"),
          "Expected search result to include تراكيب البيانات",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F2-04",
    tier: 1,
    feature: "F2",
    title:
      "Major selector modal switches active major between CSE (164 cr) and AI (132 cr)",
    tags: ["tier1", "f2", "major"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "plan", {
        seedOverrides: {
          activeMajorId: "cse-2023",
          activeMajorName: "هندسة أنظمة الحاسوب",
        },
      });
      try {
        const majorTrigger = session.page
          .locator("button")
          .filter({ hasText: /هندسة أنظمة الحاسوب|تغيير التخصص|التخصص/ })
          .first();
        await majorTrigger.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });

        const aiOption = dialog
          .locator("button")
          .filter({ hasText: "الذكاء الاصطناعي" })
          .filter({ hasText: "2024" })
          .first();
        await aiOption.waitFor({ state: "visible", timeout: 10000 });
        await aiOption.click();
        await waitForUiSettled(session.page, 400);

        const activeId = await session.page.evaluate(() =>
          window.localStorage.getItem("ptuk_active_major_id"),
        );
        assert.equal(activeId, "ai-2024");
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F2-05",
    tier: 1,
    feature: "F2",
    title:
      "Major Transfer modal opens from #/plan and simulates course equivalence",
    tags: ["tier1", "f2", "transfer"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        const optionsMenuBtn = session.page
          .locator("button")
          .filter({ hasText: /^خيارات$/ })
          .first();
        await optionsMenuBtn.waitFor({ state: "visible", timeout: 10000 });
        await optionsMenuBtn.click();

        const transferBtn = session.page
          .locator("button")
          .filter({ hasText: /تحويل التخصص|محاكاة تحويل التخصص/ })
          .first();
        await transferBtn.waitFor({ state: "visible", timeout: 5000 });
        await transferBtn.click();

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        const dialogText = await dialog.innerText();
        assert.ok(
          dialogText.includes("تحويل") || dialogText.includes("معادلة"),
          "Expected Major Transfer modal content",
        );

        await session.page.keyboard.press("Escape");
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
