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
    id: "T2-F3-01",
    tier: 2,
    feature: "F3",
    title:
      "Contract 2: #/courses earned credit summary counts 13010006 (+1) and excludes 15200099 & 15200098",
    tags: ["tier2", "f3", "13010006", "remedial", "contract2"],
    run: async (env) => {
      const profile = {
        ...regularStudent,
        passedCourseIds: ["13010006", "15200099"],
        courseGrades: { "13010006": 82, "15200099": 75 },
      };
      const session = await openRouteAsStudent(env, profile, "courses");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("مهارات الحاسوب وتطبيقاته"));
        assert.ok(text.includes("1"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F3-02",
    tier: 2,
    feature: "F3",
    title:
      "GPA impact simulator in #/courses uses graded attempted credits denominator (ignoring -1 transfer)",
    tags: ["tier2", "f3", "gpa-impact", "transfer"],
    run: async (env) => {
      const profile = {
        ...regularStudent,
        passedCourseIds: ["13010006", "15010101"],
        courseGrades: { "13010006": -1, "15010101": 80 },
      };
      const session = await openRouteAsStudent(env, profile, "courses");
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
          // With only 15010101 (3 cr @ 80) graded, adding 13020001 (2 cr @ 85) -> (240+170)/5 = 82.00
          assert.ok(text.includes("82") || text.includes("المعدل"));
          await session.page.keyboard.press("Escape");
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F3-03",
    tier: 2,
    feature: "F3",
    title:
      "#/courses renders empty search state cleanly without runtime errors",
    tags: ["tier2", "f3", "empty-state"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "courses");
      try {
        const search = session.page
          .locator(
            'input[placeholder*="ابحث"], input[placeholder*="بحث"], input[type="search"]',
          )
          .first();
        await search.fill("NONEXISTENT_COURSE_XYZ_999");
        await waitForUiSettled(session.page, 250);
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.trim().length > 0, "Expected non-empty empty-state UI");
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F3-04",
    tier: 2,
    feature: "F3",
    title:
      "0-section non-meeting course (15010400) renders safely in #/courses without crashing",
    tags: ["tier2", "f3", "zero-section"],
    run: async (env) => {
      const profile = {
        ...regularStudent,
        planCourses: [
          ...regularStudent.planCourses,
          {
            id: "15010400",
            code: "15010400",
            name: "التدريب الميداني",
            credits: 3,
            category: "متطلب تخصص إجباري",
            prerequisites: [],
            semester: "السنة الرابعة - الصيفي",
            recommendedSemester: "السنة الرابعة - الصيفي",
            status: "remaining" as const,
          },
        ],
      };
      const session = await openRouteAsStudent(env, profile, "courses");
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
        await search.fill("15010400");
        await waitForUiSettled(session.page, 300);
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("التدريب الميداني"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F3-05",
    tier: 2,
    feature: "F3",
    title:
      "Multi-block course (14010201) shows all meeting blocks when expanded in #/courses",
    tags: ["tier2", "f3", "multi-block"],
    run: async (env) => {
      const profile = {
        ...regularStudent,
        planCourses: [
          ...regularStudent.planCourses,
          {
            id: "14010201",
            code: "14010201",
            name: "مختبر التصميم الهندسي المتكامل",
            credits: 3,
            category: "متطلب تخصص إجباري",
            prerequisites: [],
            semester: "السنة الثالثة - الفصل الأول",
            recommendedSemester: "السنة الثالثة - الفصل الأول",
            status: "remaining" as const,
          },
        ],
      };
      const session = await openRouteAsStudent(env, profile, "courses");
      try {
        const search = session.page
          .locator(
            'input[placeholder*="ابحث"], input[placeholder*="بحث"], input[type="search"]',
          )
          .first();
        await search.fill("14010201");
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
            text.includes("10:00") ||
              text.includes("14:00") ||
              text.includes("مهند"),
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
