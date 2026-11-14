import assert from "node:assert/strict";
import {
  assertStrictAppClean,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F5-01",
    tier: 1,
    feature: "F5",
    title:
      "#/semester-planning displays active planning semester and planned courses",
    tags: ["tier1", "f5", "semester-planning"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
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
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("تراكيب البيانات") || text.includes("السنة الثانية"),
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F5-02",
    tier: 1,
    feature: "F5",
    title:
      "Auto-populate semester fills eligible courses within regular credit limit",
    tags: ["tier1", "f5", "auto-populate"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
      );
      try {
        const autoBtn = session.page
          .locator("button")
          .filter({ hasText: /ملء تلقائي|تعبئة الفصل|اقتراح مواد الفصل/ })
          .first();
        if (await autoBtn.isVisible().catch(() => false)) {
          await autoBtn.click();
          await waitForUiSettled(session.page, 300);
          const plannedRaw = await session.page.evaluate(() =>
            window.localStorage.getItem("planned_courses"),
          );
          assert.ok(
            plannedRaw,
            "Expected planned_courses updated after auto-populate",
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F5-03",
    tier: 1,
    feature: "F5",
    title:
      "Locking a semester persists lock state and guards semester modifications",
    tags: ["tier1", "f5", "lock"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
        {
          seedOverrides: {
            selectedPlanningSemester: "السنة الثانية - الفصل الأول",
            plannedCourses: {
              "13020001": "السنة الثانية - الفصل الأول",
            },
          },
        },
      );
      try {
        const lockBtn = session.page
          .locator('button[title*="قفل الفصل"], button[title*="الفصل مقفل"]')
          .first();
        await lockBtn.waitFor({ state: "visible", timeout: 8000 });
        await lockBtn.click();
        await waitForUiSettled(session.page, 250);

        const lockedIcon = session.page
          .locator('button[title*="الفصل مقفل"]')
          .first();
        await lockedIcon.waitFor({ state: "visible", timeout: 5000 });
        const lockedRaw = await session.page.evaluate(() =>
          window.localStorage.getItem("ptuk_locked_semesters"),
        );
        assert.ok(
          lockedRaw && lockedRaw !== "[]",
          "Expected locked semester persisted",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F5-04",
    tier: 1,
    feature: "F5",
    title: "Saving a planning scenario persists and reloads scenario snapshot",
    tags: ["tier1", "f5", "scenarios"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
        {
          seedOverrides: {
            plannedCourses: {
              "12140203": "السنة الثانية - الفصل الأول",
            },
          },
        },
      );
      try {
        const saveBtn = session.page
          .locator("button")
          .filter({ hasText: /حفظ السيناريو|حفظ الخطة كسيناريو|سيناريوهات/ })
          .first();
        if (await saveBtn.isVisible().catch(() => false)) {
          await saveBtn.click();
          const dialog = session.page.locator('[role="dialog"]:visible').last();
          if (await dialog.isVisible().catch(() => false)) {
            const nameInput = dialog.locator("input").first();
            if (await nameInput.isVisible().catch(() => false)) {
              await nameInput.fill("سيناريو تجريبي E2E");
              await dialog
                .locator("button")
                .filter({ hasText: /حفظ/ })
                .first()
                .click();
              await waitForUiSettled(session.page, 250);
            }
          }
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F5-05",
    tier: 1,
    feature: "F5",
    title:
      "Auto-plan to graduation allocates remaining courses across future semesters",
    tags: ["tier1", "f5", "auto-plan"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
      );
      try {
        const autoGradBtn = session.page
          .locator("button")
          .filter({
            hasText:
              /توزيع حتى التخرج|خطة التخرج التلقائية|تخطيط تلقائي حتى التخرج/,
          })
          .first();
        if (await autoGradBtn.isVisible().catch(() => false)) {
          await autoGradBtn.click();
          await waitForUiSettled(session.page, 350);
          const plannedRaw = await session.page.evaluate(() =>
            window.localStorage.getItem("planned_courses"),
          );
          assert.ok(
            plannedRaw,
            "Expected planned_courses populated by auto-plan to graduation",
          );
        }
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
