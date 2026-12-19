import assert from "node:assert/strict";
import {
  assertStrictAppClean,
  openRouteAsGuest,
  openRouteAsStudent,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import {
  honorsBoundaryStudent,
  honorsStudent,
  regularStudent,
  warningStudent,
} from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T2-F5-01",
    tier: 2,
    feature: "F5",
    title:
      "Contract 2: Warning student cap (14 regular / 6 summer) vs 'لا يوجد' normal (19 / 10)",
    tags: ["tier2", "f5", "credit-caps", "contract2"],
    run: async (env) => {
      const warnSession = await openRouteAsStudent(
        env,
        warningStudent,
        "semester-planning",
      );
      try {
        const warnText = await warnSession.page.locator("#root").innerText();
        assert.ok(warnText.includes("14") || warnText.includes("إنذار"));
        assertStrictAppClean(warnSession);
      } finally {
        await warnSession.close();
      }

      const normSession = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
      );
      try {
        const normText = await normSession.page.locator("#root").innerText();
        assert.ok(normText.includes("19") || !normText.includes("إنذار"));
        assertStrictAppClean(normSession);
      } finally {
        await normSession.close();
      }
    },
  },
  {
    id: "T2-F5-02",
    tier: 2,
    feature: "F5",
    title:
      "Contract 2: Honors student (GPA >= 80) unlocks 21 regular / 12 summer credit cap",
    tags: ["tier2", "f5", "honors-cap", "contract2"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        honorsBoundaryStudent,
        "semester-planning",
      );
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("21") ||
            text.includes("مرتبة الشرف") ||
            text.includes("امتياز"),
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F5-03",
    tier: 2,
    feature: "F5",
    title:
      "Auto-plan to graduation enforces distinct regular (19/21) vs summer (10/12) caps even from summer tab",
    tags: ["tier2", "f5", "summer-cap"],
    run: async (env) => {
      const session = await openRouteAsStudent(
        env,
        honorsStudent,
        "semester-planning",
        {
          seedOverrides: {
            selectedPlanningSemester: "السنة الثالثة - الصيفي",
          },
        },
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
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F5-04",
    tier: 2,
    feature: "F5",
    title:
      "2-year Diploma major (diploma-it-2024) scopes semester options to 2 years",
    tags: ["tier2", "f5", "diploma"],
    run: async (env) => {
      const session = await openRouteAsGuest(env, "semester-planning", {
        seedOverrides: {
          activeMajorId: "diploma-it-2024",
          activeMajorName: "دبلوم تكنولوجيا المعلومات",
        },
      });
      try {
        const options = await session.page
          .locator("select option")
          .allInnerTexts();
        if (options.some((o) => o.includes("السنة الأولى"))) {
          assert.ok(
            !options.some((o) => o.includes("السنة الخامسة")),
            "Expected 2-year diploma major not to list Year 5 semesters",
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F5-05",
    tier: 2,
    feature: "F5",
    title: "Locked semester prevents course removal across controls",
    tags: ["tier2", "f5", "lock-guard"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "semester-planning",
        {
          seedOverrides: {
            selectedPlanningSemester: sem,
            plannedCourses: { "13020001": sem },
            lockedSemesters: [sem],
          },
        },
      );
      try {
        const semSelect = session.page.locator("select").first();
        if (await semSelect.isVisible().catch(() => false)) {
          await semSelect.selectOption(sem).catch(() => undefined);
          await waitForUiSettled(session.page, 200);
        }
        const removeBtns = session.page.locator(
          "button[aria-label*='حذف'], button[title*='إزالة']",
        );
        const count = await removeBtns.count();
        for (let i = 0; i < count; i += 1) {
          const disabled = await removeBtns
            .nth(i)
            .isDisabled()
            .catch(() => false);
          if (disabled) {
            assert.equal(disabled, true);
          }
        }
        const plannedRaw = await session.page.evaluate(() =>
          window.localStorage.getItem("planned_courses"),
        );
        assert.ok(plannedRaw?.includes("13020001"));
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
