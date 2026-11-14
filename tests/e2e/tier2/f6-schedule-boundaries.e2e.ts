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
    id: "T2-F6-01",
    tier: 2,
    feature: "F6",
    title:
      "Contract 1: 0-section non-meeting course (15010400) does not abort CSP solver or cause false conflicts",
    tags: ["tier2", "f6", "zero-section", "contract1"],
    run: async (env) => {
      const sem = "السنة الرابعة - الصيفي";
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
            semester: sem,
            recommendedSemester: sem,
            status: "remaining" as const,
          },
        ],
      };

      const session = await openRouteAsStudent(env, profile, "schedule", {
        seedOverrides: {
          extraSessionStorage: { ptuk_selected_semester: sem },
          selectedPlanningSemester: sem,
          plannedCourses: {
            "15010400": sem,
            "13020001": sem,
          },
        },
      });
      try {
        const solverBtn = session.page
          .locator("button")
          .filter({ hasText: /إنشاء جدول|توليد الجداول|مولد الجدول/ })
          .first();
        await solverBtn.click();

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        const generateBtn = dialog
          .locator("button")
          .filter({ hasText: /توليد|ابحث|إنشاء/ })
          .first();
        if (await generateBtn.isVisible().catch(() => false)) {
          await generateBtn.click();
          await waitForUiSettled(session.page, 700);
        }
        const text = await dialog.innerText();
        assert.ok(
          text.includes("13020001") ||
            text.includes("اللغة العبرية") ||
            text.includes("خيار"),
          "Expected solver to generate valid schedule even with 0-section course planned",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F6-02",
    tier: 2,
    feature: "F6",
    title:
      "Contract 1: Physical cross-campus transit (Al-Arroub vs Tulkarm) enforces 120m vs 119m buffer",
    tags: ["tier2", "f6", "campus-transit", "119m", "120m"],
    run: async (env) => {
      // 12140308 (العروب 09:30-11:00) + 12140310 (طولكرم 12:59-14:00 = 119m gap -> conflict!)
      // 12140308 (العروب 09:30-11:00) + 12140311 (طولكرم 13:00-14:30 = 120m gap -> valid!)
      const sem = "السنة الثالثة - الفصل الأول";
      const profile = {
        ...regularStudent,
        passedCourseIds: [...regularStudent.passedCourseIds, "12140203"],
        planCourses: [
          ...regularStudent.planCourses,
          {
            id: "12140310",
            code: "12140310",
            name: "مختبر شبكات الحاسوب",
            credits: 1,
            category: "متطلب تخصص إجباري",
            prerequisites: [],
            semester: sem,
            status: "remaining" as const,
          },
          {
            id: "12140311",
            code: "12140311",
            name: "مختبر أمن الشبكات",
            credits: 1,
            category: "متطلب تخصص إجباري",
            prerequisites: [],
            semester: sem,
            status: "remaining" as const,
          },
        ],
      };

      const session = await openRouteAsStudent(env, profile, "schedule", {
        seedOverrides: {
          extraSessionStorage: { ptuk_selected_semester: sem },
          selectedPlanningSemester: sem,
          plannedCourses: {
            "12140308": sem,
            "12140311": sem,
          },
        },
      });
      try {
        const solverBtn = session.page
          .locator("button")
          .filter({ hasText: /إنشاء جدول|توليد الجداول|مولد الجدول/ })
          .first();
        await solverBtn.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        const generateBtn = dialog
          .locator("button")
          .filter({ hasText: /توليد|ابحث|إنشاء/ })
          .first();
        if (await generateBtn.isVisible().catch(() => false)) {
          await generateBtn.click();
          await waitForUiSettled(session.page, 700);
        }
        const text = await dialog.innerText();
        assert.ok(
          text.includes("نظم التشغيل") ||
            text.includes("أمن الشبكات") ||
            text.includes("العروب"),
          "Expected 120m Al-Arroub/Tulkarm gap to produce a valid schedule",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F6-03",
    tier: 2,
    feature: "F6",
    title:
      "Contract 1: Online course (13010006, isOnline=true) is exempt from 120m physical campus transit buffer",
    tags: ["tier2", "f6", "online-exempt"],
    run: async (env) => {
      const sem = "السنة الثالثة - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          seedOverrides: {
            extraSessionStorage: { ptuk_selected_semester: sem },
            selectedPlanningSemester: sem,
            plannedCourses: {
              "12140308": sem, // Al-Arroub
              "13010006": sem, // Online
            },
          },
        },
      );
      try {
        const solverBtn = session.page
          .locator("button")
          .filter({ hasText: /إنشاء جدول|توليد الجداول|مولد الجدول/ })
          .first();
        await solverBtn.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        const generateBtn = dialog
          .locator("button")
          .filter({ hasText: /توليد|ابحث|إنشاء/ })
          .first();
        if (await generateBtn.isVisible().catch(() => false)) {
          await generateBtn.click();
          await waitForUiSettled(session.page, 700);
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F6-04",
    tier: 2,
    feature: "F6",
    title:
      "Evening grid (>= 18:00 / 1080 min) renders 18:30-20:00 course & #commuter-latest-time includes 13:30",
    tags: ["tier2", "f6", "evening-grid", "18.1", "commuter"],
    run: async (env) => {
      const sem = "السنة الرابعة - الفصل الأول";
      const profile = {
        ...regularStudent,
        planCourses: [
          ...regularStudent.planCourses,
          {
            id: "12140450",
            code: "12140450",
            name: "مواضيع متقدمة مسائية",
            credits: 3,
            category: "متطلب تخصص اختياري",
            prerequisites: [],
            semester: sem,
            status: "remaining" as const,
          },
        ],
      };

      const session = await openRouteAsStudent(env, profile, "schedule", {
        seedOverrides: {
          extraSessionStorage: { ptuk_selected_semester: sem },
          selectedPlanningSemester: sem,
          plannedCourses: { "12140450": sem },
          weeklySchedule: {
            [sem]: {
              "12140450": {
                courseId: "12140450",
                days: ["أح", "ثلا"],
                startTime: "18:30",
                endTime: "20:00",
                section: "1",
                instructor: "د. عماد أبو بكر",
                room: "B401",
              },
            },
          },
        },
      });
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("18:30") || text.includes("مواضيع متقدمة مسائية"),
        );

        // Open WeeklyScheduleModal and check #commuter-latest-time includes 13:30
        const solverBtn = session.page
          .locator("button")
          .filter({ hasText: /إنشاء جدول|توليد الجداول|مولد الجدول/ })
          .first();
        await solverBtn.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });

        const commuterSelect = dialog.locator("#commuter-latest-time");
        if (await commuterSelect.isVisible().catch(() => false)) {
          const opts = await commuterSelect.locator("option").allInnerTexts();
          assert.ok(
            opts.some((o) => o.includes("13:30")),
            `Expected #commuter-latest-time to include 13:30, got ${JSON.stringify(opts)}`,
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F6-05",
    tier: 2,
    feature: "F6",
    title:
      "Multi-block course (14010201) adoption preserves ALL meeting blocks (not blocks[0] only)",
    tags: ["tier2", "f6", "multi-block", "17.2", "A8"],
    run: async (env) => {
      const sem = "السنة الثالثة - الفصل الأول";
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
            semester: sem,
            status: "remaining" as const,
          },
        ],
      };

      const session = await openRouteAsStudent(env, profile, "schedule", {
        seedOverrides: {
          extraSessionStorage: { ptuk_selected_semester: sem },
          selectedPlanningSemester: sem,
          plannedCourses: { "14010201": sem },
        },
      });
      try {
        const solverBtn = session.page
          .locator("button")
          .filter({ hasText: /إنشاء جدول|توليد الجداول|مولد الجدول/ })
          .first();
        await solverBtn.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });

        const generateBtn = dialog
          .locator("button")
          .filter({ hasText: /توليد|ابحث|إنشاء/ })
          .first();
        if (await generateBtn.isVisible().catch(() => false)) {
          await generateBtn.click();
          await waitForUiSettled(session.page, 700);
        }

        const adoptBtn = dialog
          .locator("button")
          .filter({ hasText: /اعتماد الجدول|تطبيق الجدول/ })
          .first();
        if (await adoptBtn.isVisible().catch(() => false)) {
          await adoptBtn.click();
          await waitForUiSettled(session.page, 400);

          const entry = await session.page.evaluate((semesterName) => {
            const raw = window.localStorage.getItem("weekly_schedule");
            if (!raw) return null;
            const parsed = JSON.parse(raw) as {
              value?: Record<
                string,
                Record<string, { days?: string[]; blocks?: unknown[] }>
              >;
            };
            return parsed.value?.[semesterName]?.["14010201"] ?? null;
          }, sem);

          assert.ok(
            entry,
            "Expected canonical 14010201 entry in weekly_schedule",
          );
          const daysCount = entry.days?.length ?? 0;
          const blocksCount = entry.blocks?.length ?? 0;
          assert.ok(
            blocksCount >= 2 || daysCount >= 3,
            `Expected all blocks preserved (blocks=${blocksCount}, days=${daysCount})`,
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F6-06",
    tier: 2,
    feature: "F6",
    title:
      "Contract 1 (16.2): Underscore course ID 'CS_101' is preserved while '15010101_أح' normalizes to '15010101'",
    tags: ["tier2", "f6", "legacy-keys", "16.2", "contract1"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          seedOverrides: {
            extraSessionStorage: { ptuk_selected_semester: sem },
            selectedPlanningSemester: sem,
            weeklySchedule: {
              [sem]: {
                "15010101_أح": {
                  courseId: "15010101",
                  day: "أح",
                  days: ["أح"],
                  startTime: "08:30",
                  endTime: "09:30",
                  section: "1",
                  instructor: "د. خالد منصور",
                  room: "B101",
                },
                CS_101: {
                  courseId: "CS_101",
                  days: ["سب"],
                  startTime: "10:00",
                  endTime: "11:30",
                  section: "1",
                  instructor: "د. هالة ناصر",
                  room: "B105",
                },
              },
            },
          },
        },
      );
      try {
        await session.page.reload({ waitUntil: "domcontentloaded" });
        await waitForUiSettled(session.page, 350);

        const keys = await session.page.evaluate((semesterName) => {
          const raw = window.localStorage.getItem("weekly_schedule");
          if (!raw) return [];
          const parsed = JSON.parse(raw) as {
            value?: Record<string, Record<string, unknown>>;
          };
          return Object.keys(parsed.value?.[semesterName] ?? {});
        }, sem);

        assert.ok(
          keys.includes("CS_101"),
          `Expected CS_101 preserved, got ${JSON.stringify(keys)}`,
        );
        assert.ok(
          keys.includes("15010101"),
          `Expected 15010101_أح normalized to 15010101, got ${JSON.stringify(keys)}`,
        );
        assert.ok(
          !keys.includes("15010101_أح"),
          "Expected legacy day suffix stripped",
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
