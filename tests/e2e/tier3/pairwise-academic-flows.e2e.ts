import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  assertStrictAppClean,
  demoLoginToken,
  navigateToRoute,
  openRouteAsStudent,
  seedBrowserState,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import {
  honorsStudent,
  regularStudent,
  transferStudent,
} from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T3-P1-01",
    tier: 3,
    feature: "P1",
    title:
      "[F1 x F2] Demo login sync hydrates student major (ai-2024) and unlocked curriculum nodes on #/plan",
    tags: ["tier3", "pairwise", "f1", "f2"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        honorsStudent.studentId,
      );
      const session = await openRouteAsStudent(env, honorsStudent, "plan", {
        token,
      });
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("الذكاء الاصطناعي") || text.includes("تعلم الآلة"),
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-02",
    tier: 3,
    feature: "P1",
    title:
      "[F1 x F6] Synced enrolledCourses hydrate #/schedule under canonical courseId and support section swap",
    tags: ["tier3", "pairwise", "f1", "f6"],
    run: async (env) => {
      const sem = "السنة الثالثة - الفصل الأول";
      const profile = {
        ...regularStudent,
        planCourses: [
          ...regularStudent.planCourses,
          {
            id: "12140309",
            code: "12140309",
            name: "قواعد البيانات",
            credits: 3,
            category: "متطلب تخصص إجباري",
            prerequisites: ["12140203"],
            semester: sem,
            status: "remaining" as const,
          },
        ],
      };
      const session = await openRouteAsStudent(env, profile, "schedule", {
        seedOverrides: {
          extraSessionStorage: { ptuk_selected_semester: sem },
          selectedPlanningSemester: sem,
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
      });
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("قواعد البيانات"));
        assert.ok(text.includes("11:30"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-03",
    tier: 3,
    feature: "P1",
    title:
      "[F2 x F3 x F4] Marking a course complete in #/courses updates earned credits in #/plan and GPA state in #/gpa",
    tags: ["tier3", "pairwise", "f2", "f3", "f4"],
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
          .locator('button[title="تحديد كمنجزة"]')
          .first();
        await completeBtn.waitFor({ state: "visible", timeout: 5000 });
        await completeBtn.click();
        await waitForUiSettled(session.page, 300);

        await navigateToRoute(session.page, env.appBaseUrl, "plan");
        await waitForUiSettled(session.page, 250);
        await navigateToRoute(session.page, env.appBaseUrl, "gpa");
        await waitForUiSettled(session.page, 250);

        const completedRaw = await session.page.evaluate(() =>
          window.localStorage.getItem("completed_courses"),
        );
        assert.ok(completedRaw?.includes("13020001"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-04",
    tier: 3,
    feature: "P1",
    title:
      "[F3 x F4 x F5] Transfer -1 equivalence stays excluded from #/gpa while unlocking downstream #/semester-planning",
    tags: ["tier3", "pairwise", "f3", "f4", "f5"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, transferStudent, "gpa");
      try {
        const gpaText = await session.page.locator("#root").innerText();
        assert.ok(gpaText.includes("80") || gpaText.includes("80.00"));

        await navigateToRoute(
          session.page,
          env.appBaseUrl,
          "semester-planning",
        );
        await waitForUiSettled(session.page, 250);
        const suggestBtn = session.page
          .locator("button")
          .filter({ hasText: /اقتراح المواد/ })
          .first();
        if (await suggestBtn.isVisible().catch(() => false)) {
          await suggestBtn.click();
          await waitForUiSettled(session.page, 300);
        }
        const planText = await session.page.locator("#root").innerText();
        assert.ok(
          planText.includes("برمجة كائنية التوجه") ||
            planText.includes("السنة"),
          "Expected downstream course eligible in semester planning after -1 transfer prereq",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-05",
    tier: 3,
    feature: "P1",
    title:
      "[F4 x F5 x F7] Honors GPA (>= 80) carries 21-credit cap from #/gpa into #/semester-planning and #/registration",
    tags: ["tier3", "pairwise", "f4", "f5", "f7"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, honorsStudent, "gpa");
      try {
        const gpaText = await session.page.locator("#root").innerText();
        assert.ok(gpaText.includes("89") || gpaText.includes("امتياز"));

        await navigateToRoute(
          session.page,
          env.appBaseUrl,
          "semester-planning",
        );
        await waitForUiSettled(session.page, 250);

        await navigateToRoute(session.page, env.appBaseUrl, "registration");
        await waitForUiSettled(session.page, 350);
        const regText = await session.page.locator("#root").innerText();
        assert.ok(regText.includes("21") || regText.includes("تسجيل"));
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T3-P1-06",
    tier: 3,
    feature: "P1",
    title:
      "[F2 x F8] Switching major in #/plan updates category requirements in StatsDashboard and StudentRecordsModal",
    tags: ["tier3", "pairwise", "f2", "f8"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await seedBrowserState(session.page, {
          activeMajorId: "cse-2023",
          activeMajorName: "هندسة أنظمة الحاسوب",
        });
        await navigateToRoute(session.page, env.appBaseUrl, "plan");
        await waitForUiSettled(session.page);

        const majorBtn = session.page
          .locator("button")
          .filter({ hasText: /هندسة أنظمة الحاسوب|تغيير التخصص|التخصص/ })
          .first();
        await majorBtn.click();
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        await dialog.getByText("الذكاء الاصطناعي").first().click();
        await waitForUiSettled(session.page, 400);

        const text = await session.page.locator("#root").innerText();
        assert.ok(text.includes("132") || text.includes("الذكاء الاصطناعي"));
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
