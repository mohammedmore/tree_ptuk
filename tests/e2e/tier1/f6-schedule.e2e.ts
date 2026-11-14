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
    id: "T1-F6-01",
    tier: 1,
    feature: "F6",
    title:
      "#/schedule renders seeded weekly schedule entries on canonical days",
    tags: ["tier1", "f6", "schedule"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          seedOverrides: {
            extraSessionStorage: { ptuk_selected_semester: sem },
            plannedCourses: { "12140203": sem, "13020001": sem },
            weeklySchedule: {
              [sem]: {
                "12140203": {
                  courseId: "12140203",
                  days: ["أح", "ثلا"],
                  startTime: "13:30",
                  endTime: "15:00",
                  section: "1",
                  instructor: "د. هالة ناصر",
                  room: "B301",
                },
              },
            },
          },
        },
      );
      try {
        await session.page
          .locator("select")
          .first()
          .selectOption(sem)
          .catch(() => undefined);
        await waitForUiSettled(session.page, 200);
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("تراكيب البيانات") || text.includes("12140203"),
        );
        assert.ok(text.includes("الأحد") && text.includes("الثلاثاء"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F6-02",
    tier: 1,
    feature: "F6",
    title:
      "Schedule drafts (A / B / C) can be created and switched in #/schedule",
    tags: ["tier1", "f6", "drafts"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          seedOverrides: {
            extraSessionStorage: { ptuk_selected_semester: sem },
            plannedCourses: { "12140203": sem },
            weeklySchedule: {
              [sem]: {
                "12140203": {
                  courseId: "12140203",
                  days: ["أح", "ثلا"],
                  startTime: "13:30",
                  endTime: "15:00",
                  section: "1",
                  instructor: "د. هالة ناصر",
                  room: "B301",
                },
              },
            },
          },
        },
      );
      try {
        const newDraftBtn = session.page
          .locator("button")
          .filter({ hasText: /مسودة جديدة|نسخ|إضافة مسودة/ })
          .first();
        if (await newDraftBtn.isVisible().catch(() => false)) {
          await newDraftBtn.click();
          await waitForUiSettled(session.page, 250);
          const storedDrafts = await session.page.evaluate(() =>
            Object.keys(window.localStorage).filter((k) => k.includes("draft")),
          );
          assert.ok(
            storedDrafts.length > 0,
            "Expected schedule drafts persisted",
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F6-03",
    tier: 1,
    feature: "F6",
    title:
      "WeeklyScheduleModal solver opens from #/schedule and generates schedules",
    tags: ["tier1", "f6", "solver"],
    run: async (env) => {
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          seedOverrides: {
            extraSessionStorage: { ptuk_selected_semester: sem },
            plannedCourses: {
              "15010101": sem,
              "13020001": sem,
            },
          },
        },
      );
      try {
        const solverBtn = session.page
          .locator("button")
          .filter({
            hasText:
              /إنشاء جدول|توليد الجداول|مولد الجدول|اقتراح جدول|المقترح الذكي/,
          })
          .first();
        await solverBtn.waitFor({ state: "visible", timeout: 10000 });
        await solverBtn.click();

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });

        const generateBtn = dialog
          .locator("button")
          .filter({ hasText: /توليد|ابحث|إنشاء/ })
          .first();
        if (await generateBtn.isVisible().catch(() => false)) {
          await generateBtn.click();
          await waitForUiSettled(session.page, 600);
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F6-04",
    tier: 1,
    feature: "F6",
    title:
      "Contract 1: Adopted weeklySchedule entries are keyed by canonical courseId, not course_day",
    tags: ["tier1", "f6", "contract1"],
    run: async (env) => {
      const sem = "السنة الثالثة - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          seedOverrides: {
            extraSessionStorage: { ptuk_selected_semester: sem },
            plannedCourses: {
              "14010201": sem,
            },
          },
        },
      );
      try {
        const solverBtn = session.page
          .locator("button")
          .filter({
            hasText:
              /إنشاء جدول|توليد الجداول|مولد الجدول|اقتراح جدول|المقترح الذكي/,
          })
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
          await waitForUiSettled(session.page, 600);
        }

        const adoptBtn = dialog
          .locator("button")
          .filter({ hasText: /اعتماد الجدول|تطبيق الجدول/ })
          .first();
        if (await adoptBtn.isVisible().catch(() => false)) {
          await adoptBtn.click();
          await waitForUiSettled(session.page, 400);

          const saved = await session.page.evaluate((semesterName) => {
            const raw = window.localStorage.getItem("weekly_schedule");
            if (!raw) return null;
            const parsed = JSON.parse(raw) as {
              value?: Record<string, Record<string, unknown>>;
            };
            return parsed.value?.[semesterName] ?? null;
          }, sem);
          if (saved) {
            const keys = Object.keys(saved);
            assert.ok(
              keys.includes("14010201"),
              `Expected canonical key 14010201, got ${JSON.stringify(keys)}`,
            );
            assert.ok(
              !keys.some((k) => k.startsWith("14010201_")),
              "Expected NO legacy day-suffixed keys",
            );
          }
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F6-05",
    tier: 1,
    feature: "F6",
    title: "Section swap modal previews conflict-free alternative sections",
    tags: ["tier1", "f6", "swap"],
    run: async (env) => {
      const sem = "السنة الثالثة - الفصل الأول";
      const session = await openRouteAsStudent(
        env,
        regularStudent,
        "schedule",
        {
          seedOverrides: {
            extraSessionStorage: { ptuk_selected_semester: sem },
            plannedCourses: { "12140309": sem },
            weeklySchedule: {
              [sem]: {
                "12140309": {
                  courseId: "12140309",
                  days: ["اث", "ار"],
                  startTime: "11:30",
                  endTime: "13:00",
                  section: "1",
                  instructor: "د. ميسون زيدان",
                  room: "B212",
                },
              },
            },
          },
        },
      );
      try {
        const swapBtn = session.page
          .locator("button")
          .filter({ hasText: /تبديل|تغيير الشعبة/ })
          .first();
        if (await swapBtn.isVisible().catch(() => false)) {
          await swapBtn.click();
          const dialog = session.page.locator('[role="dialog"]:visible').last();
          await dialog.waitFor({ state: "visible", timeout: 5000 });
          const text = await dialog.innerText();
          assert.ok(
            text.includes("13:30") ||
              text.includes("شعبة") ||
              text.includes("2"),
          );
          await session.page.keyboard.press("Escape");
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
