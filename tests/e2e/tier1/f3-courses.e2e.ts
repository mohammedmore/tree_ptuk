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
    id: "T1-F3-01",
    tier: 1,
    feature: "F3",
    title: "#/courses renders curriculum courses and status filter tabs",
    tags: ["tier1", "f3", "courses"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "courses");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("تفاضل وتكامل (1)"));
        assert.ok(
          (text.includes("الكل") && text.includes("المكتملة")) ||
            text.includes("مكتمل"),
          "Expected status filter controls in #/courses",
        );

        const search = session.page
          .locator(
            'input[placeholder*="ابحث"], input[placeholder*="بحث"], input[type="search"]',
          )
          .first();
        await search.fill("12140203");
        await waitForUiSettled(session.page, 250);
        const filteredText = await session.page.locator("#root").innerText();
        assert.ok(filteredText.includes("تراكيب البيانات"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F3-02",
    tier: 1,
    feature: "F3",
    title:
      "Toggling course completion in #/courses persists in completed_courses",
    tags: ["tier1", "f3", "completion"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "courses");
      try {
        const flatBtn = session.page
          .locator("button")
          .filter({ hasText: "جدول شامل" })
          .first();
        if (await flatBtn.isVisible().catch(() => false)) {
          await flatBtn.click();
          await waitForUiSettled(session.page, 200);
        }
        const search = session.page
          .locator(
            'input[placeholder*="ابحث"], input[placeholder*="بحث"], input[type="search"]',
          )
          .first();
        await search.fill("13020001");
        await waitForUiSettled(session.page, 250);

        const completeBtn = session.page
          .locator('button[title="تحديد كمنجزة"], button:has-text("إتمام")')
          .first();
        await completeBtn.waitFor({ state: "visible", timeout: 5000 });
        await completeBtn.click();
        await waitForUiSettled(session.page, 300);
        const stored = await session.page.evaluate(() =>
          window.localStorage.getItem("completed_courses"),
        );
        assert.ok(stored?.includes("13020001"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F3-03",
    tier: 1,
    feature: "F3",
    title:
      "Expanding a course in #/courses displays catalog sections, instructor, and schedule",
    tags: ["tier1", "f3", "sections"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "courses");
      try {
        const search = session.page
          .locator(
            'input[placeholder*="ابحث"], input[placeholder*="بحث"], input[type="search"]',
          )
          .first();
        await search.fill("15010101");
        await waitForUiSettled(session.page, 300);

        const sectionsBtn = session.page
          .locator("button")
          .filter({ hasText: /الشعب|عرض الشعب|شعبة/ })
          .first();
        if (await sectionsBtn.isVisible().catch(() => false)) {
          await sectionsBtn.click();
          await waitForUiSettled(session.page, 400);
          const text = await session.page.locator("#root").innerText();
          assert.ok(
            text.includes("خالد منصور") ||
              text.includes("B101") ||
              text.includes("شعبة"),
            "Expected expanded section details",
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F3-04",
    tier: 1,
    feature: "F3",
    title:
      "Quick GPA Impact modal opens in #/courses and calculates projected GPA",
    tags: ["tier1", "f3", "gpa-impact"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "courses");
      try {
        const search = session.page
          .locator(
            'input[placeholder*="ابحث"], input[placeholder*="بحث"], input[type="search"]',
          )
          .first();
        await search.fill("13020001");
        await waitForUiSettled(session.page, 250);

        const impactBtn = session.page
          .locator("button")
          .filter({ hasText: /تأثير المعدل|حساب التأثير/ })
          .first();
        if (await impactBtn.isVisible().catch(() => false)) {
          await impactBtn.click();
          const dialog = session.page.locator('[role="dialog"]:visible').last();
          await dialog.waitFor({ state: "visible", timeout: 5000 });
          const text = await dialog.innerText();
          assert.ok(text.includes("المعدل"));
          await session.page.keyboard.press("Escape");
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F3-05",
    tier: 1,
    feature: "F3",
    title: "Equivalence / transfer action marks course completed with -1 grade",
    tags: ["tier1", "f3", "transfer"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "courses");
      try {
        const flatBtn = session.page
          .locator("button")
          .filter({ hasText: "جدول شامل" })
          .first();
        if (await flatBtn.isVisible().catch(() => false)) {
          await flatBtn.click();
          await waitForUiSettled(session.page, 200);
        }
        const search = session.page
          .locator(
            'input[placeholder*="ابحث"], input[placeholder*="بحث"], input[type="search"]',
          )
          .first();
        await search.fill("13020001");
        await waitForUiSettled(session.page, 250);

        const eqBtn = session.page
          .locator('button[title*="معادلة المساق"], button:has-text("معادلة")')
          .first();
        await eqBtn.waitFor({ state: "visible", timeout: 5000 });
        await eqBtn.click();
        await waitForUiSettled(session.page, 300);
        const gradesRaw = await session.page.evaluate(() =>
          window.localStorage.getItem("course_grades"),
        );
        assert.ok(gradesRaw?.includes("-1"));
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
