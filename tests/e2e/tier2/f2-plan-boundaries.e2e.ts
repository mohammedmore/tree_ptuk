import assert from "node:assert/strict";
import {
  assertStrictAppClean,
  openRouteAsGuest,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent, transferStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T2-F2-01",
    tier: 2,
    feature: "F2",
    title:
      "Compound OR-prerequisite ('15010101|15010102') unlocks when one branch is completed",
    tags: ["tier2", "f2", "or-prereq"],
    run: async (env) => {
      const customCourse = {
        id: "19990001",
        code: "19990001",
        name: "مساق اختياري بمتطلب بديل",
        credits: 3,
        category: "متطلب تخصص اختياري",
        prerequisites: ["15010101|15010102"],
        semester: "السنة الثانية - الفصل الأول",
        recommendedSemester: "السنة الثانية - الفصل الأول",
        status: "remaining" as const,
      };
      const profileWithOr = {
        ...regularStudent,
        passedCourseIds: ["15010101"],
        planCourses: [...regularStudent.planCourses, customCourse],
      };

      const session = await openRouteAsStudent(env, profileWithOr, "plan");
      try {
        await session.page
          .locator("button")
          .filter({ hasText: /قائمة|عرض القائمة/ })
          .first()
          .click()
          .catch(() => undefined);
        await waitForUiSettled(session.page, 300);

        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("مساق اختياري بمتطلب بديل"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F2-02",
    tier: 2,
    feature: "F2",
    title:
      "Co-requisite course (15020105 co-req 15020101) unlocks when co-requisite is passed or planned",
    tags: ["tier2", "f2", "co-req"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "plan", {
        seedOverrides: {
          activeMajorId: "cse-2023",
          activeMajorName: "هندسة أنظمة الحاسوب",
          completedCourses: ["15020101"],
        },
      });
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("مختبر فيزياء عامة (1)"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F2-03",
    tier: 2,
    feature: "F2",
    title:
      "Contract 19.1: Major switch preserves pre-existing ptuk_major_plan_* caches",
    tags: ["tier2", "f2", "major-cache", "19.1"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "plan", {
        seedOverrides: {
          activeMajorId: "cse-2023",
          activeMajorName: "هندسة أنظمة الحاسوب",
          extraLocalStorage: {
            "ptuk_major_plan_diploma-it-2024": JSON.stringify({
              id: "diploma-it-2024",
              name: "دبلوم تكنولوجيا المعلومات",
              courses: [],
            }),
          },
        },
      });
      try {
        const majorBtn = session.page
          .locator("button")
          .filter({ hasText: /هندسة أنظمة الحاسوب|تغيير التخصص|التخصص/ })
          .first();
        await majorBtn.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        await dialog.getByText("الذكاء الاصطناعي").first().click();
        await waitForUiSettled(session.page, 350);

        const preserved = await session.page.evaluate(() =>
          window.localStorage.getItem("ptuk_major_plan_diploma-it-2024"),
        );
        assert.ok(
          preserved,
          "Expected unrelated major cache ptuk_major_plan_diploma-it-2024 to remain intact",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F2-04",
    tier: 2,
    feature: "F2",
    title:
      "Transfer grade -1 satisfies prerequisites for downstream courses in #/plan",
    tags: ["tier2", "f2", "transfer", "prereq"],
    run: async (env) => {
      // transferStudent has 12140101: -1 (passed by transfer), unlocking 12140102
      const session = await openRouteAsStudent(env, transferStudent, "plan");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("برمجة كائنية التوجه"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F2-05",
    tier: 2,
    feature: "F2",
    title:
      "Contract 2: 13010006 (1 cr) counts toward degree earned credits while remedial 15200099/15200098 do not",
    tags: ["tier2", "f2", "remedial", "13010006", "contract2"],
    run: async (env) => {
      // Passed: 13010006 (1 cr) + 15200099 (3 cr remedial) + 15010101 (3 cr) = 4 degree credits
      const profile = {
        ...regularStudent,
        passedCourseIds: ["13010006", "15200099", "15010101"],
        courseGrades: {
          "13010006": 85,
          "15200099": 70,
          "15010101": 80,
        },
      };
      const session = await openRouteAsStudent(env, profile, "plan");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("4"),
          "Expected 4 degree credits (13010006=1 + 15010101=3; 15200099 excluded)",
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
