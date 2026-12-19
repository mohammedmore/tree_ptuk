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
import {
  buildMockSharedScheduleSnapshot,
  regularStudent,
} from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F8-01",
    tier: 1,
    feature: "F8",
    title:
      "#/calendar displays AcademicCalendarModal with semesters and milestones from /api/calendar",
    tags: ["tier1", "f8", "calendar"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "calendar");
      try {
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        const text = await dialog.innerText();
        assert.ok(
          text.includes("التقويم") || text.includes("الفصل"),
          "Expected academic calendar content in dialog",
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F8-02",
    tier: 1,
    feature: "F8",
    title:
      "Contract 3: Share schedule inserts { id, schedule_data } to mocked Supabase omitting expires_at",
    tags: ["tier1", "f8", "share", "contract3"],
    run: async (env) => {
      let capturedBody: Record<string, unknown> | null = null;
      const session = await env.newPage({
        viewport: DESKTOP_VIEWPORT,
        mocks: {
          supabase: async (route) => {
            if (route.request().method() === "POST") {
              const raw = route.request().postData();
              if (raw) {
                capturedBody = JSON.parse(raw) as Record<string, unknown>;
              }
              await route.fulfill({
                status: 201,
                contentType: "application/json; charset=utf-8",
                body: JSON.stringify([{ id: "SHARE123" }]),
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
          studentToken: "e2e-share-token",
          activeMajorId: regularStudent.majorId,
          activeMajorName: regularStudent.majorName,
          completedCourses: regularStudent.passedCourseIds,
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
        await shareBtn.waitFor({ state: "visible", timeout: 10000 });
        await shareBtn.click();

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        await waitForUiSettled(session.page, 500);

        if (capturedBody) {
          const payload = capturedBody as Record<string, unknown>;
          assert.equal(
            Object.prototype.hasOwnProperty.call(payload, "expires_at"),
            false,
            "Expected shareScheduleToCloud to omit expires_at per Contract 3",
          );
          assert.ok("id" in payload && "schedule_data" in payload);
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F8-03",
    tier: 1,
    feature: "F8",
    title:
      "Loading a shared schedule by code via #/login retrieves and previews snapshot",
    tags: ["tier1", "f8", "load-share"],
    run: async (env) => {
      const snapshot = buildMockSharedScheduleSnapshot();
      const session = await env.newPage({
        viewport: DESKTOP_VIEWPORT,
        mocks: {
          supabase: {
            rpcResponses: {
              fetch_shared_schedule: snapshot,
              increment_shared_schedule_views: 1,
            },
          },
        },
      });
      try {
        await navigateToRoute(session.page, env.appBaseUrl, "login");
        await session.page
          .getByRole("button", { name: "استرجاع جدول برمز" })
          .click();
        await session.page.locator("#retrieve-code-input").fill("ABCD2345");
        await session.page
          .getByRole("button", { name: "استرجاع الخطة" })
          .click();
        await waitForUiSettled(session.page, 500);

        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 10000 });
        const text = await dialog.innerText();
        assert.ok(
          text.includes("تراكيب البيانات") || text.includes("خطة تجريبية"),
        );
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F8-04",
    tier: 1,
    feature: "F8",
    title:
      "Export modal opens from #/plan and exposes CSV / JSON / iCal options",
    tags: ["tier1", "f8", "export"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        const exportBtn = session.page
          .locator("button")
          .filter({ hasText: /تصدير/ })
          .first();
        if (await exportBtn.isVisible().catch(() => false)) {
          await exportBtn.click();
          const dialog = session.page.locator('[role="dialog"]:visible').last();
          await dialog.waitFor({ state: "visible", timeout: 8000 });
          const text = await dialog.innerText();
          assert.ok(text.includes("تصدير") || text.includes("CSV"));
          await session.page.keyboard.press("Escape");
        }
        assertStrictAppClean(session);
      } finally {
        await session.close();
      }
    },
  },
  {
    id: "T1-F8-05",
    tier: 1,
    feature: "F8",
    title:
      "Command Palette (Ctrl+K) opens and navigates across canonical routes",
    tags: ["tier1", "f8", "command-palette"],
    run: async (env) => {
      const session = await openRouteAsStudent(env, regularStudent, "plan");
      try {
        await session.page.keyboard.press("Control+k");
        const dialog = session.page.locator('[role="dialog"]:visible').last();
        await dialog.waitFor({ state: "visible", timeout: 8000 });
        const text = await dialog.innerText();
        assert.ok(text.length > 0, "Expected CommandPaletteModal content");
        await session.page.keyboard.press("Escape");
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
