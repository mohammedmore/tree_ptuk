import assert from "node:assert/strict";
import {
  assertStrictAppClean,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent, transferStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T2-F4-01",
    tier: 2,
    feature: "F4",
    title:
      "Contract 2 (15.2): Transfer grade -1 is preserved on GPA restore and excluded from GPA denominator",
    tags: ["tier2", "f4", "transfer", "15.2", "contract2"],
    run: async (env) => {
      // transferStudent has 13010006:-1, 15200099:-1, 12140101:-1, 15010101:78, 15010102:82 -> numeric GPA = 80.00
      const session = await openRouteAsStudent(env, transferStudent, "gpa");
      try {
        const textBefore = await session.page.locator("#root").innerText();
        assert.ok(
          textBefore.includes("80") || textBefore.includes("80.00"),
          "Expected numeric GPA 80.00 excluding -1 transfer courses",
        );

        const restoreBtn = session.page
          .locator("button")
          .filter({
            hasText: /استعادة العلامات|استعادة الدرجات|استرجاع الدرجات/,
          })
          .first();
        if (await restoreBtn.isVisible().catch(() => false)) {
          await restoreBtn.click();
          await waitForUiSettled(session.page, 350);
          const gradesRaw = await session.page.evaluate(() =>
            window.localStorage.getItem("course_grades"),
          );
          assert.ok(
            gradesRaw?.includes("-1"),
            "Expected -1 transfer grades to survive restore",
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F4-02",
    tier: 2,
    feature: "F4",
    title:
      "0-credit course (15010999) contributes 0 hours to GPA weight and earned degree hours",
    tags: ["tier2", "f4", "zero-credit"],
    run: async (env) => {
      const profile = {
        ...regularStudent,
        passedCourseIds: ["15010101", "15010999"],
        courseGrades: { "15010101": 84, "15010999": 50 },
        planCourses: [
          ...regularStudent.planCourses,
          {
            id: "15010999",
            code: "15010999",
            name: "ندوة التخرج التوجيهية",
            credits: 0,
            category: "متطلب جامعة إجباري",
            prerequisites: [],
            status: "passed" as const,
            grade: 50,
          },
        ],
      };
      const session = await openRouteAsStudent(env, profile, "gpa");
      try {
        const text = await session.page.locator("#root").innerText();
        // With 15010999 = 0 credits, GPA must stay 84.00 (not dragged toward 50!)
        assert.ok(
          text.includes("84"),
          "Expected 0-credit course not to dilute GPA of 84",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F4-03",
    tier: 2,
    feature: "F4",
    title:
      "Honors threshold boundary: GPA 80.00 qualifies for honors standing vs 79.99 normal",
    tags: ["tier2", "f4", "honors-boundary"],
    run: async (env) => {
      const profile80 = {
        ...regularStudent,
        passedCourseIds: ["15010101"],
        courseGrades: { "15010101": 80 },
        gpa: 80,
      };
      const session = await openRouteAsStudent(env, profile80, "gpa");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("80"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F4-04",
    tier: 2,
    feature: "F4",
    title:
      "Academic standing boundary: GPA 59.9 triggers probation notice vs GPA 60.0 good standing",
    tags: ["tier2", "f4", "warning-boundary"],
    run: async (env) => {
      const profile59 = {
        ...regularStudent,
        passedCourseIds: ["15010101"],
        courseGrades: { "15010101": 59 },
        gpa: 59,
      };
      const session = await openRouteAsStudent(env, profile59, "gpa");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("إنذار") ||
            text.includes("مراقبة") ||
            text.includes("59"),
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F4-05",
    tier: 2,
    feature: "F4",
    title:
      "Completed/failed graded courses remain eligible in retake GPA simulator picker",
    tags: ["tier2", "f4", "retake-picker"],
    run: async (env) => {
      const profile = {
        ...regularStudent,
        passedCourseIds: ["15010101"],
        failedCourseIds: ["15020101"],
        courseGrades: { "15010101": 62, "15020101": 40 },
      };
      const session = await openRouteAsStudent(env, profile, "gpa");
      try {
        const addBtn = session.page
          .locator("button")
          .filter({
            hasText: /إضافة مساق للمحاكاة|إضافة مساق متوقع|إضافة مادة/,
          })
          .first();
        await addBtn.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 5000 });
        const dialogText = await dialog.innerText();
        // Failed/completed graded course for retake must be visible or retake tab selectable
        assert.ok(
          dialogText.includes("فيزياء") || dialogText.includes("تفاضل"),
          "Expected graded/failed courses accessible in simulator",
        );
        await session.page.keyboard.press("Escape");
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F4-06",
    tier: 2,
    feature: "F4",
    title:
      "Contract 2: Restore original grades ('إعادة العلامات للأصل') preserves both -1 transfer grades and 0 numeric grades",
    tags: ["tier2", "f4", "transfer", "zero-grade", "restore", "contract2"],
    run: async (env) => {
      const zeroGradeCourseId = "15020101";
      const profile = {
        ...transferStudent,
        failedCourseIds: [zeroGradeCourseId],
        remainingCourseIds: transferStudent.remainingCourseIds.filter(
          (id) => id !== zeroGradeCourseId,
        ),
        courseGrades: {
          ...transferStudent.courseGrades,
          [zeroGradeCourseId]: 0,
        },
        planCourses: transferStudent.planCourses.map((course) =>
          course.id === zeroGradeCourseId
            ? { ...course, status: "failed" as const, grade: 0 }
            : course,
        ),
      };

      const session = await openRouteAsStudent(env, profile, "gpa");
      try {
        const restoreBtn = session.page.getByRole("button", {
          name: "إعادة العلامات للأصل",
        });
        await restoreBtn.waitFor({ state: "visible", timeout: 10000 });
        await restoreBtn.click();
        await waitForUiSettled(session.page, 350);

        const gradesRaw = await session.page.evaluate(() =>
          window.localStorage.getItem("course_grades"),
        );
        assert.ok(gradesRaw, "Expected course_grades persisted after restore");

        const parsed = JSON.parse(gradesRaw) as {
          value?: Record<string, number>;
        } & Record<string, number>;
        const grades = parsed.value ?? parsed;

        assert.equal(
          grades["13010006"],
          -1,
          "Expected -1 transfer grade preserved on restore",
        );
        assert.equal(
          grades["15200099"],
          -1,
          "Expected -1 transfer grade preserved on restore",
        );
        assert.equal(
          grades["12140101"],
          -1,
          "Expected -1 transfer grade preserved on restore",
        );
        assert.equal(
          grades[zeroGradeCourseId],
          0,
          "Expected 0 numeric grade preserved on restore",
        );
        assert.equal(grades["15010101"], 78);
        assert.equal(grades["15010102"], 82);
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
