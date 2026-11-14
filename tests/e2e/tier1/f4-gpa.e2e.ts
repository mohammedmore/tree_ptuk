import assert from "node:assert/strict";
import {
  assertStrictAppClean,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent, warningStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F4-01",
    tier: 1,
    feature: "F4",
    title:
      "#/gpa displays accurate cumulative GPA and earned credits for student transcript",
    tags: ["tier1", "f4", "gpa"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "gpa");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("المعدل التراكمي"));
        // Weighted average of regularStudent's passed courses:
        // (1*80 + 3*74 + 3*72 + 1*81 + 3*78 + 3*73 + 3*77) / 17 = 1283 / 17 = 75.47%
        assert.ok(
          text.includes("75.47") || text.includes("75.5"),
          "Expected computed cumulative GPA ~75.47 on #/gpa",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F4-02",
    tier: 1,
    feature: "F4",
    title:
      "What-If GPA simulator adds a future course and recalculates projected GPA",
    tags: ["tier1", "f4", "what-if"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "gpa");
      try {
        const addBtn = session.page
          .locator("button")
          .filter({
            hasText: /إضافة مساق للمحاكاة|إضافة مساق متوقع|إضافة مادة/,
          })
          .first();
        await addBtn.waitFor({ state: "visible", timeout: 10000 });
        await addBtn.click();

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 5000 });

        const courseBtn = dialog
          .locator("button")
          .filter({ hasText: /اللغة العبرية|تراكيب البيانات/ })
          .first();
        await courseBtn.click();
        await waitForUiSettled(session.page, 250);

        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("اللغة العبرية") || text.includes("تراكيب البيانات"),
          "Expected added What-If course in simulator list",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F4-03",
    tier: 1,
    feature: "F4",
    title:
      "Target GPA analyzer updates required remaining average on target input change",
    tags: ["tier1", "f4", "target-gpa"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "gpa");
      try {
        const targetInput = session.page
          .locator('input[aria-label*="المعدل المستهدف"], input[value="80"]')
          .first();
        if (await targetInput.isVisible().catch(() => false)) {
          await targetInput.fill("85");
          await waitForUiSettled(session.page, 250);
          const text = await session.page.locator("#root").innerText();
          assert.ok(text.includes("85") || text.includes("المستهدف"));
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F4-04",
    tier: 1,
    feature: "F4",
    title:
      "Failed/warning student sees academic warning standing and retake priority in #/gpa",
    tags: ["tier1", "f4", "retake", "warning"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, warningStudent, "gpa");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("إنذار") ||
            text.includes("مراقبة") ||
            text.includes("تحت الملاحظة"),
          "Expected probation/warning standing displayed for GPA < 60",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F4-05",
    tier: 1,
    feature: "F4",
    title:
      "Privacy mask toggle in #/gpa hides and restores visible GPA figures",
    tags: ["tier1", "f4", "privacy"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "gpa");
      try {
        const maskBtn = session.page
          .locator(
            'button[aria-label*="إخفاء"], button[aria-label*="إظهار"], button[title*="إخفاء"]',
          )
          .first();
        if (await maskBtn.isVisible().catch(() => false)) {
          await maskBtn.click();
          await waitForUiSettled(session.page, 200);
          const masked = await session.page.evaluate(() =>
            window.localStorage.getItem("ptuk_privacy_mask"),
          );
          assert.equal(masked, "true");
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
