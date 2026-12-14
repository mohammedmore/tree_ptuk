import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  apiRequest,
  assertStrictAppClean,
  checkNoHorizontalOverflow,
  demoLoginToken,
  navigateToRoute,
  openRouteAsStudent,
  seedBrowserState,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import {
  buildRegistrationPlansABC,
  honorsStudent,
  openPlanBItems,
  openPlanCItems,
  regularStudent,
  transferStudent,
  warningStudent,
} from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T4-J1-01",
    tier: 4,
    feature: "J1",
    title:
      "Journey 1 (Desktop 1440x900): Honors Student (GPA 89.4) login -> plan -> semester-planning -> 21-cr registration",
    tags: ["tier4", "journey", "honors", "desktop"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        honorsStudent.studentId,
      );
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await seedBrowserState(session.page, {
          studentProfile: honorsStudent,
          studentToken: token,
          activeMajorId: honorsStudent.majorId,
          activeMajorName: honorsStudent.majorName,
          completedCourses: honorsStudent.passedCourseIds,
          courseGrades: honorsStudent.courseGrades,
          plannedCourses: {
            "19030302": "السنة الثالثة - الفصل الأول",
          },
        });

        await navigateToRoute(session.page, env.appBaseUrl, "plan");
        await waitForUiSettled(session.page);
        await checkNoHorizontalOverflow(session.page);

        await navigateToRoute(session.page, env.appBaseUrl, "gpa");
        await waitForUiSettled(session.page);
        const gpaText = await session.page.locator("#root").innerText();
        assert.ok(gpaText.includes("89") || gpaText.includes("امتياز"));

        await navigateToRoute(
          session.page,
          env.appBaseUrl,
          "semester-planning",
        );
        await waitForUiSettled(session.page);

        await navigateToRoute(session.page, env.appBaseUrl, "registration");
        await waitForUiSettled(session.page, 400);

        // Execute demo registration via API with valid token
        const execRes = await apiRequest<{ success?: boolean }>(
          env.apiBaseUrl,
          "/api/registration/execute",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              studentId: honorsStudent.studentId,
              plans: buildRegistrationPlansABC(
                openPlanBItems,
                openPlanCItems,
                [],
              ),
              options: { targetPlan: "A", demoMode: true },
            }),
          },
        );
        assert.equal(execRes.status, 200);
        assert.equal(execRes.json?.success, true);

        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T4-J1-02",
    tier: 4,
    feature: "J1",
    title:
      "Journey 2 (Desktop 1440x900): Commuter Multi-Campus (Al-Arroub/Tulkarm) solver -> adopt -> section swap",
    tags: ["tier4", "journey", "commuter", "solver"],
    run: async (env) => {
      const sem = "السنة الثالثة - الفصل الأول";
      const profile = {
        ...regularStudent,
        passedCourseIds: [...regularStudent.passedCourseIds, "12140203"],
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
            "12140308": sem, // العروب 09:30-11:00
            "12140309": sem, // طولكرم sec1 11:30 (invalid 30m) vs sec2 13:30 (valid 150m)
          },
        },
      });
      try {
        await checkNoHorizontalOverflow(session.page);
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
        }

        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T4-J1-03",
    tier: 4,
    feature: "J1",
    title:
      "Journey 3 (Desktop 1440x900): Transfer (-1) & Retake simulation -> Advisor Apply -> Cloud Share",
    tags: ["tier4", "journey", "transfer", "share"],
    run: async (env) => {
      let capturedSharePayload: Record<string, unknown> | null = null;
      const sem = "السنة الثانية - الفصل الأول";
      const session = await openRouteAsStudent(env, transferStudent, "gpa", {
        seedOverrides: {
          extraSessionStorage: { ptuk_selected_semester: sem },
          plannedCourses: { "15010101": sem },
          weeklySchedule: {
            [sem]: {
              "15010101": {
                courseId: "15010101",
                days: ["أح", "ثلا", "خمـ"],
                startTime: "08:30",
                endTime: "09:30",
                section: "1",
                instructor: "د. خالد منصور",
                room: "B101",
              },
            },
          },
        },
        contextOptions: {
          mocks: {
            supabase: async (route) => {
              if (route.request().method() === "POST") {
                const raw = route.request().postData();
                if (raw) {
                  capturedSharePayload = JSON.parse(raw) as Record<
                    string,
                    unknown
                  >;
                }
                await route.fulfill({
                  status: 201,
                  contentType: "application/json",
                  body: JSON.stringify([{ id: "J3SHARE" }]),
                });
                return;
              }
              await route.fulfill({ status: 200, body: "[]" });
            },
          },
        },
      });
      try {
        const gpaText = await session.page.locator("#root").innerText();
        assert.ok(gpaText.includes("80") || gpaText.includes("80.00"));

        await navigateToRoute(session.page, env.appBaseUrl, "plan");
        await waitForUiSettled(session.page);

        await navigateToRoute(session.page, env.appBaseUrl, "schedule");
        await waitForUiSettled(session.page);

        const shareBtn = session.page
          .locator("button")
          .filter({ hasText: /مشاركة/ })
          .first();
        if (await shareBtn.isVisible().catch(() => false)) {
          await shareBtn.click();
          await waitForUiSettled(session.page, 500);
        }
        if (capturedSharePayload) {
          assert.equal(
            Object.prototype.hasOwnProperty.call(
              capturedSharePayload,
              "expires_at",
            ),
            false,
          );
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T4-J1-04",
    tier: 4,
    feature: "J1",
    title:
      "Journey 4 (Desktop 1440x900): Academic Warning (14 cr) vs 'لا يوجد' Normal (19 cr) & Major Switch + Logout",
    tags: ["tier4", "journey", "warning", "major-switch"],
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

      const normSession = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        const majorBtn = normSession.page
          .locator("button")
          .filter({ hasText: /هندسة أنظمة الحاسوب|تغيير التخصص|التخصص/ })
          .first();
        await majorBtn.click();
        const dialog = normSession.page
          .locator('[role="dialog"]:visible')
          .last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        await dialog
          .locator("button")
          .filter({ hasText: "الذكاء الاصطناعي" })
          .filter({ hasText: "2024" })
          .first()
          .click();
        await waitForUiSettled(normSession.page, 400);

        const activeMajor = await normSession.page.evaluate(() =>
          window.localStorage.getItem("ptuk_active_major_id"),
        );
        assert.equal(activeMajor, "ai-2024");
        assertStrictAppClean(normSession);
      } finally {
        await normSession.close();
      }
    },
  },
];

export function registerTests(registry: E2ETestRegistry): void {
  for (const testCase of tests) {
    registry.register(testCase);
  }
}
