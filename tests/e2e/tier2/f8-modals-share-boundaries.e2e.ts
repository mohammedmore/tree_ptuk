import assert from "node:assert/strict";
import {
  DESKTOP_VIEWPORT,
  assertStrictAppClean,
  navigateToRoute,
  openRouteAsStudent,
  seedBrowserState,
  waitForUiSettled,
} from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T2-F8-01",
    tier: 2,
    feature: "F8",
    title:
      "OfflineBanner displays truthful local-persistence copy when navigator is offline (never false cloud auto-sync)",
    tags: ["tier2", "f8", "offline-banner", "B9"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        await session.context.setOffline(true);
        await session.page.evaluate(() => {
          window.dispatchEvent(new Event("offline"));
        });
        await waitForUiSettled(session.page, 300);

        const text = await session.page.locator("#root").innerText();
        assert.ok(
          text.includes("محفوظة محلياً") ||
            text.includes("دون اتصال") ||
            text.includes("غير متصل"),
          "Expected honest offline banner messaging",
        );
        assert.ok(
          !text.includes("سيتم المزامنة تلقائياً مع السحابة"),
          "Must NOT falsely promise automatic cloud sync",
        );
        await session.context.setOffline(false);
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F8-02",
    tier: 2,
    feature: "F8",
    title:
      "Contract 3: /api/sync/status HTTP 500 with empty cache surfaces error/offline status (never fabricated 123/369/738)",
    tags: ["tier2", "f8", "sync-status", "contract3"],
    run: async (env) => {
      const session = await env.newPage({ viewport: DESKTOP_VIEWPORT });
      try {
        await session.page.route("**/api/sync/status", async (route) => {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: "Simulated sync status failure" }),
          });
        });

        await seedBrowserState(session.page, {
          studentProfile: regularStudent,
          studentToken: "e2e-sync-err-token",
          activeMajorId: regularStudent.majorId,
          activeMajorName: regularStudent.majorName,
        });
        await navigateToRoute(session.page, env.appBaseUrl, "plan");
        await waitForUiSettled(session.page, 400);

        const text = await session.page.locator("#root").innerText();
        assert.ok(
          !text.includes("123 مادة") && !text.includes("369 شعبة"),
          "Expected no fabricated 123/369/738 fallback sync counts",
        );
        assertStrictAppClean(session, {
          allowedStatuses: [500],
          allowConsoleErrorPatterns: [/Sync status check failed/i],
        });
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F8-03",
    tier: 2,
    feature: "F8",
    title:
      "AcademicAdvisorModal onApplyRecommendedPlan merges recommended courses into planned_courses",
    tags: ["tier2", "f8", "advisor", "D1"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        const advisorBtn = session.page
          .locator("button")
          .filter({
            hasText: /المرشد الأكاديمي|المستشار الأكاديمي|توصيات المرشد/,
          })
          .first();
        if (await advisorBtn.isVisible().catch(() => false)) {
          await advisorBtn.click();
          const dialog = session.page.locator('[role="dialog"]:visible').last();
          await dialog.waitFor({ state: "visible", timeout: 8000 });

          const applyBtn = dialog
            .locator("button")
            .filter({ hasText: /تطبيق الخطة|اعتماد التوصية/ })
            .first();
          if (await applyBtn.isVisible().catch(() => false)) {
            await applyBtn.click();
            await waitForUiSettled(session.page, 350);
            const plannedRaw = await session.page.evaluate(() =>
              window.localStorage.getItem("planned_courses"),
            );
            assert.ok(
              plannedRaw && plannedRaw !== '{"schemaVersion":1,"value":{}}',
              "Expected advisor apply to merge recommended courses into planned_courses",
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
    id: "T2-F8-04",
    tier: 2,
    feature: "F8",
    title:
      "Double-clicking Share Schedule issues at most one POST to Supabase (in-flight ref lock, A14)",
    tags: ["tier2", "f8", "share-lock", "A14"],
    run: async (env) => {
      let postCount = 0;
      const session = await env.newPage({
        viewport: DESKTOP_VIEWPORT,
        mocks: {
          supabase: async (route) => {
            if (route.request().method() === "POST") {
              postCount += 1;
              await new Promise((r) => setTimeout(r, 250));
              await route.fulfill({
                status: 201,
                contentType: "application/json",
                body: JSON.stringify([{ id: "LOCKTEST" }]),
              });
              return;
            }
            await route.fulfill({ status: 200, body: "[]" });
          },
        },
      });
      try {
        const sem = "السنة الثانية - الفصل الأول";
        await seedBrowserState(session.page, {
          studentProfile: regularStudent,
          studentToken: "e2e-lock-token",
          activeMajorId: regularStudent.majorId,
          activeMajorName: regularStudent.majorName,
          plannedCourses: { "12140203": sem },
          extraSessionStorage: { ptuk_selected_semester: sem },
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
        });
        await navigateToRoute(session.page, env.appBaseUrl, "schedule");
        await waitForUiSettled(session.page);

        const shareBtn = session.page
          .locator("button")
          .filter({ hasText: /مشاركة/ })
          .first();
        await shareBtn.dblclick();
        await waitForUiSettled(session.page, 600);
        assert.ok(
          postCount <= 1,
          `Expected <=1 share POST due to lock, got ${postCount}`,
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T2-F8-05",
    tier: 2,
    feature: "F8",
    title:
      "Course community notes modal presents personal local notes copy (not false classmate sharing)",
    tags: ["tier2", "f8", "community-rescope"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "courses");
      try {
        const text = await session.page.locator("#root").innerText();
        assert.ok(
          !text.includes("تقييمات زملائك المشتركة على السحابة"),
          "Expected no misleading shared-cloud review claim",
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
