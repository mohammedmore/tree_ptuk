import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test, describe, afterEach } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useUIStore } from "../src/stores/useUIStore";
import { useAcademicStore } from "../src/stores/useAcademicStore";
import { useScheduleStore } from "../src/stores/useScheduleStore";
import { useAuthStore } from "../src/stores/useAuthStore";
import {
  STORAGE_STUDENT_KEY,
  STORAGE_STUDENT_TOKEN_KEY,
  getStudentSessionToken,
  type StudentSyncProfile,
} from "../src/services/studentService";
import {
  executeRegistration,
  prewarmRegistration,
  checkPortalRegistrationStatus,
  testRegistrationRequest,
  snipeCheck,
} from "../src/services/registrationService";
import { fetchSyncStatus } from "../src/services/syncService";
import { FALLBACK_MAJORS } from "../src/services/majorService";
import { ApiClient, ApiError } from "../src/services/apiClient";
import { SEMESTERS } from "../src/constants";
import type { RegistrationPlan } from "../src/core/semesterRegistration";
import { hasStudentAcademicWarning } from "../src/core/academicPolicy";
import { buildScheduleEntriesFromGenerated } from "../src/components/modals/weeklySchedule/types";
import StatsDashboard from "../src/components/dashboard/StatsDashboard";
import { AddCourseModal } from "../src/components/modals/AddCourseModal";
import type { MultiBlockScheduleEntry } from "../src/core/sectionSwap";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

function setupMockBrowserEnv() {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const originalWindow = (globalThis as any).window;
  const originalFetch = globalThis.fetch;

  (globalThis as any).window = {
    localStorage,
    sessionStorage,
  };

  return {
    localStorage,
    sessionStorage,
    restore() {
      if (originalWindow !== undefined) {
        (globalThis as any).window = originalWindow;
      } else {
        delete (globalThis as any).window;
      }
      globalThis.fetch = originalFetch;
    },
  };
}

let cleanupEnv: (() => void) | null = null;

afterEach(() => {
  if (cleanupEnv) {
    cleanupEnv();
    cleanupEnv = null;
  }
});

test("useUIStore manages modal visibility, toast state, and batch closeAllModals", () => {
  const store = useUIStore.getState();

  assert.equal(store.isExportModalOpen, false);
  store.setExportModalOpen(true);
  assert.equal(useUIStore.getState().isExportModalOpen, true);

  store.setWeeklyScheduleModalOpen(true);
  store.setCalendarModalOpen(true);
  store.setSystemHealthModalOpen(true);
  store.setSelectedCourseId("12140101");
  store.showToast("تم الحفظ", 0);

  assert.equal(useUIStore.getState().isWeeklyScheduleModalOpen, true);
  assert.equal(useUIStore.getState().isCalendarModalOpen, true);
  assert.equal(useUIStore.getState().isSystemHealthModalOpen, true);
  assert.equal(useUIStore.getState().selectedCourseId, "12140101");
  assert.equal(useUIStore.getState().toastMessage, "تم الحفظ");

  store.clearToast();
  assert.equal(useUIStore.getState().toastMessage, null);

  store.closeAllModals();
  const stateAfter = useUIStore.getState();
  assert.equal(stateAfter.isExportModalOpen, false);
  assert.equal(stateAfter.isWeeklyScheduleModalOpen, false);
  assert.equal(stateAfter.isCalendarModalOpen, false);
  assert.equal(stateAfter.isSystemHealthModalOpen, false);
});

test("useAcademicStore handles course completion, planning, and unplanning", () => {
  const store = useAcademicStore.getState();
  const testCourseId = "12140101";

  store.resetAcademicProgress();

  // Toggle complete
  store.toggleCompleteCourse(testCourseId);
  assert.ok(
    useAcademicStore.getState().completedCourses.has(testCourseId),
    "Course should be completed",
  );

  // Toggle again to uncomplete
  store.toggleCompleteCourse(testCourseId);
  assert.ok(
    !useAcademicStore.getState().completedCourses.has(testCourseId),
    "Course should be uncompleted",
  );

  // Plan course
  store.planCourse(testCourseId, "السنة الأولى - الفصل الأول");
  assert.equal(
    useAcademicStore.getState().plannedCourses[testCourseId],
    "السنة الأولى - الفصل الأول",
  );

  // Unplan course
  store.unplanCourse(testCourseId);
  assert.equal(
    useAcademicStore.getState().plannedCourses[testCourseId],
    undefined,
  );
});

test("useScheduleStore adds entries, manages drafts and tracked seats", () => {
  const store = useScheduleStore.getState();

  store.setScheduleEntry("أح", "08:00 - 09:00", {
    startTime: "08:00",
    endTime: "09:00",
    section: "1",
    instructor: "د. أحمد",
  });

  assert.ok(useScheduleStore.getState().weeklySchedule["أح"]);
  assert.equal(
    useScheduleStore.getState().weeklySchedule["أح"]?.["08:00 - 09:00"]
      ?.section,
    "1",
  );

  store.addTrackedSeat({
    courseCode: "12140101",
    courseName: "برمجة متقدمة",
    sec: "2",
    isFull: true,
    trackedAt: new Date().toISOString(),
  });

  assert.equal(useScheduleStore.getState().trackedSeats.length, 1);
  assert.equal(
    useScheduleStore.getState().trackedSeats[0]?.courseCode,
    "12140101",
  );

  store.removeTrackedSeat("12140101", "2");
  assert.equal(useScheduleStore.getState().trackedSeats.length, 0);

  store.clearWeeklySchedule();
  assert.deepEqual(useScheduleStore.getState().weeklySchedule, {});
});

describe("M3.1 Unified Stores, Storage Hydration & Auth Cleanup", () => {
  test("useAcademicStore & useScheduleStore hydrate/persist via appStorage schemaVersion 1 envelope", () => {
    const env = setupMockBrowserEnv();
    cleanupEnv = env.restore;

    const sem = SEMESTERS[0] || "السنة الأولى - الفصل الأول";
    useAcademicStore.getState().resetForLogout();
    useScheduleStore.getState().clearAllScheduleState();

    const academic = useAcademicStore.getState();
    academic.toggleCompleteCourse("12140101");
    academic.setCourseGrade("TR101", -1);
    academic.setFailedCourseIds(["12140201"]);
    academic.toggleLockSemester(sem);
    academic.planCourse("12140301", sem);

    const schedule = useScheduleStore.getState();
    schedule.setCourseScheduleEntry(sem, "CS_101_أح", {
      startTime: "09:00",
      endTime: "10:00",
      days: ["أح", "ثلا"],
      section: "1",
      instructor: "د. سارة",
    });

    // Verify schemaVersion: 1 envelopes in localStorage
    const gradesEnvelope = JSON.parse(
      env.localStorage.getItem("course_grades") || "{}",
    );
    assert.equal(gradesEnvelope.schemaVersion, 1);
    assert.equal(gradesEnvelope.value["TR101"], -1);

    const lockedEnvelope = JSON.parse(
      env.localStorage.getItem("ptuk_locked_semesters") || "{}",
    );
    assert.equal(lockedEnvelope.schemaVersion, 1);
    assert.deepEqual(lockedEnvelope.value, [sem]);

    // Reset in-memory state and verify clean rehydration from appStorage
    useAcademicStore.getState().resetForLogout();
    useScheduleStore.getState().clearAllScheduleState();
    assert.equal(useAcademicStore.getState().completedCourses.size, 0);
    assert.deepEqual(useScheduleStore.getState().weeklySchedule, {});

    useAcademicStore.getState().hydrateFromStorage();
    useScheduleStore.getState().hydrateFromStorage();

    assert.equal(
      useAcademicStore.getState().completedCourses.has("12140101"),
      true,
    );
    assert.equal(useAcademicStore.getState().courseGrades["TR101"], -1);
    assert.deepEqual(useAcademicStore.getState().failedCourseIds, ["12140201"]);
    assert.equal(useAcademicStore.getState().lockedSemesters.has(sem), true);
    assert.equal(useAcademicStore.getState().plannedCourses["12140301"], sem);

    // CS_101_أح strips only the valid day suffix _أح -> preserves CS_101
    assert.ok(useScheduleStore.getState().weeklySchedule[sem]?.["CS_101"]);
  });

  test("useAuthStore stores JWT strictly in sessionStorage, migrates legacy tokens, and clears student keys on logout while preserving major plan catalogs", async () => {
    const env = setupMockBrowserEnv();
    cleanupEnv = env.restore;

    // Seed a legacy localStorage token + cached major catalog + hourly rate
    env.localStorage.setItem(STORAGE_STUDENT_TOKEN_KEY, "legacy_jwt_token");
    assert.equal(getStudentSessionToken(), "legacy_jwt_token");
    assert.equal(
      env.sessionStorage.getItem(STORAGE_STUDENT_TOKEN_KEY),
      "legacy_jwt_token",
    );
    assert.equal(env.localStorage.getItem(STORAGE_STUDENT_TOKEN_KEY), null);

    env.localStorage.setItem(
      "ptuk_major_plan_ai-2024",
      JSON.stringify({ id: "ai-2024", courses: [{ id: "12140101" }] }),
    );
    env.localStorage.setItem("ptuk_hourly_rate", "26");

    const profile: StudentSyncProfile = {
      studentId: "202110999",
      studentName: "ليلى خليل",
      majorId: "ai-2024",
      majorName: "الذكاء الاصطناعي",
      earnedCredits: 60,
      gpa: 84.5,
      passedCourseIds: ["15200106"],
      failedCourseIds: ["12140202"],
      courseGrades: {
        TR200: -1,
        "15200106": 88,
      },
      planCourses: [
        {
          id: "15200106",
          name: "لغة إنجليزية",
          credits: 3,
          category: "متطلب جامعة إجباري",
          prerequisites: [],
          semester: "السنة الأولى - الفصل الأول",
        },
      ],
    };

    useAuthStore.getState().loginWithProfile(profile, "fresh_jwt_token_123");

    assert.equal(useAuthStore.getState().isAuthenticated, true);
    assert.equal(useAuthStore.getState().token, "fresh_jwt_token_123");
    assert.equal(
      env.sessionStorage.getItem(STORAGE_STUDENT_TOKEN_KEY),
      "fresh_jwt_token_123",
    );
    assert.equal(
      env.localStorage.getItem(STORAGE_STUDENT_TOKEN_KEY),
      null,
      "JWT must NEVER be persisted in localStorage",
    );

    // Synced into useAcademicStore preserving transfer grade -1 and English equivalence 15200099
    assert.equal(useAcademicStore.getState().courseGrades["TR200"], -1);
    assert.equal(
      useAcademicStore.getState().completedCourses.has("15200099"),
      true,
    );
    assert.deepEqual(useAcademicStore.getState().failedCourseIds, ["12140202"]);

    // Logout clears all student-specific state and storage keys, preserving ptuk_major_plan_*
    await useAuthStore.getState().logout({ callApi: false });

    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(useAuthStore.getState().currentStudent, null);
    assert.equal(useAuthStore.getState().token, null);
    assert.equal(env.sessionStorage.getItem(STORAGE_STUDENT_TOKEN_KEY), null);
    assert.equal(env.localStorage.getItem(STORAGE_STUDENT_KEY), null);
    assert.equal(env.localStorage.getItem("completed_courses"), null);
    assert.equal(env.localStorage.getItem("course_grades"), null);
    assert.equal(env.localStorage.getItem("weekly_schedule"), null);
    assert.equal(env.localStorage.getItem("ptuk_hourly_rate"), null);
    assert.equal(useAcademicStore.getState().completedCourses.size, 0);
    assert.deepEqual(useAcademicStore.getState().courseGrades, {});
    assert.deepEqual(useScheduleStore.getState().weeklySchedule, {});
    assert.ok(
      env.localStorage.getItem("ptuk_major_plan_ai-2024"),
      "Major curriculum catalog cache must survive logout",
    );
  });
});

describe("M3.1 Transport, Auth Injection, Strict demoMode & Honest Offline Status", () => {
  const samplePlan: RegistrationPlan = {
    id: "A",
    title: "الخطة A",
    description: "خطة تجريبية",
    items: [
      {
        courseId: "12140101",
        courseName: "برمجة 1",
        section: "1",
        credits: 3,
        priority: 1,
      },
    ],
    totalCredits: 3,
    estimatedTuition: 98,
  };

  test("ApiClient extracts a message and code from a structured API error", async () => {
    const env = setupMockBrowserEnv();
    cleanupEnv = env.restore;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "BACKEND_OFFLINE",
            message: "تعذر الاتصال بالخادم.",
          },
        }),
        { status: 503 },
      )) as typeof fetch;

    const client = new ApiClient({
      baseUrl: "https://api.example.test",
      tokenProvider: () => null,
    });

    await assert.rejects(
      client.get("/api/student/sync"),
      (error: unknown) =>
        error instanceof ApiError &&
        error.status === 503 &&
        error.code === "BACKEND_OFFLINE" &&
        error.message === "تعذر الاتصال بالخادم.",
    );
  });

  test("registrationService injects Authorization: Bearer token and supports snipeCheck", async () => {
    const env = setupMockBrowserEnv();
    cleanupEnv = env.restore;

    env.sessionStorage.setItem(STORAGE_STUDENT_TOKEN_KEY, "jwt_abc_123");

    const capturedRequests: Array<{ url: string; auth: string | undefined }> =
      [];

    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const headers = new Headers(init?.headers);
      capturedRequests.push({
        url: String(input),
        auth: headers.get("Authorization") ?? undefined,
      });

      const urlStr = String(input);
      if (urlStr.endsWith("/api/registration/prewarm")) {
        return new Response(
          JSON.stringify({
            success: true,
            sessionReady: true,
            pingMs: 12,
            serverStatus: "ready",
            message: "ok",
          }),
          { status: 200 },
        );
      }
      if (urlStr.endsWith("/api/registration/portal-status")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { isOpen: true, status: "open", message: "مفتوح" },
          }),
          { status: 200 },
        );
      }
      if (urlStr.endsWith("/api/registration/test-request")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              success: true,
              dryRun: true,
              timestamp: new Date().toISOString(),
              pingMs: 15,
              httpStatus: 200,
              statusCategory: "ready",
              statusTitle: "جاهز",
              statusDescription: "ok",
              requestDetails: {
                endpoint: "/test",
                method: "POST",
                headers: {},
                payloadData: {},
              },
              validatedItems: [],
            },
          }),
          { status: 200 },
        );
      }
      if (urlStr.endsWith("/api/registration/execute")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              status: "completed",
              activePlan: "A",
              startTime: 1,
              endTime: 2,
              durationMs: 1,
              totalItems: 1,
              registeredCount: 1,
              failedCount: 0,
              items: [],
              diagnostics: [],
            },
          }),
          { status: 200 },
        );
      }
      if (urlStr.endsWith("/api/registration/snipe-check")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              checkedAt: new Date().toISOString(),
              checkedCount: 1,
              openedCount: 0,
              openedSeats: [],
            },
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    await prewarmRegistration("202110999", "pass123", false);
    await checkPortalRegistrationStatus("202110999", "pass123");
    await testRegistrationRequest(
      "202110999",
      "pass123",
      samplePlan,
      "20251",
      false,
    );
    await executeRegistration(
      "202110999",
      "pass123",
      { A: samplePlan, B: samplePlan, C: samplePlan },
      { demoMode: false, targetPlan: "A", idempotencyKey: "idem-1" },
    );
    const snipeRes = await snipeCheck({
      studentId: "202110999",
      targetSeats: [{ courseCode: "12140101", sec: "1" }],
      demoMode: false,
    });

    assert.equal(snipeRes.checkedCount, 1);
    assert.equal(capturedRequests.length, 5);
    for (const req of capturedRequests) {
      assert.equal(
        req.auth,
        "Bearer jwt_abc_123",
        `Expected Bearer token on ${req.url}`,
      );
    }
  });

  test("registrationService never fabricates 200 OK / registered when demoMode !== true", async () => {
    const env = setupMockBrowserEnv();
    cleanupEnv = env.restore;

    // 1. Server 401 unauthorized with demoMode=false and no password
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "غير مصرح" }), {
        status: 401,
      })) as typeof fetch;

    await assert.rejects(
      () =>
        executeRegistration(
          "202110999",
          undefined,
          { A: samplePlan, B: samplePlan, C: samplePlan },
          { demoMode: false },
        ),
      (err: unknown) => err instanceof ApiError && err.status === 401,
    );

    await assert.rejects(
      () => prewarmRegistration("202110999", undefined, false),
      (err: unknown) => err instanceof ApiError && err.status === 401,
    );

    await assert.rejects(
      () =>
        testRegistrationRequest(
          "202110999",
          undefined,
          samplePlan,
          "20251",
          false,
        ),
      (err: unknown) => err instanceof ApiError && err.status === 401,
    );

    // 2. Network error with default/omitted demoMode (demoMode !== true) must also throw
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;

    await assert.rejects(
      () =>
        executeRegistration("202110999", undefined, {
          A: samplePlan,
          B: samplePlan,
          C: samplePlan,
        }),
      /Failed to fetch/,
    );

    // 3. Network error with explicit demoMode === true falls back to explicit demo simulation
    const demoExec = await executeRegistration(
      "202110999",
      undefined,
      { A: samplePlan, B: samplePlan, C: samplePlan },
      { demoMode: true, targetPlan: "A" },
    );
    assert.equal(demoExec.status, "completed");
    assert.equal(demoExec.registeredCount, 1);

    // 4. Even when demoMode === true, server 403/401 rejection must NEVER be masked
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "BOLA Violation" }), {
        status: 403,
      })) as typeof fetch;

    await assert.rejects(
      () =>
        executeRegistration(
          "202110999",
          undefined,
          { A: samplePlan, B: samplePlan, C: samplePlan },
          { demoMode: true },
        ),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );
  });

  test("syncService returns honest error status when /api/sync/status fails and cache is empty", async () => {
    const env = setupMockBrowserEnv();
    cleanupEnv = env.restore;

    globalThis.fetch = (async () => {
      throw new TypeError("Network offline");
    }) as typeof fetch;

    const status = await fetchSyncStatus();
    assert.equal(status.lastSyncStatus, "error");
    assert.equal(status.lastSyncTime, null);
    assert.equal(status.totalCourses, 0);
    assert.equal(status.totalSections, 0);
    assert.equal(status.totalBlocks, 0);
    assert.ok(status.lastErrorMessage);
  });

  test("majorService FALLBACK_MAJORS uses ai-2024 with 132 credits", () => {
    const aiFallback = FALLBACK_MAJORS.find((m) => m.id === "ai-2024");
    assert.ok(aiFallback, "FALLBACK_MAJORS must include ai-2024");
    assert.equal(aiFallback?.totalCredits, 132);
    assert.equal(
      FALLBACK_MAJORS.some((m) => m.id === "الذكاء-الاصطناعي_2024"),
      false,
    );
  });

  test("M3.2: hasStudentAcademicWarning handles Arabic warning strings & low GPA accurately", () => {
    assert.equal(hasStudentAcademicWarning(null), false);
    assert.equal(
      hasStudentAcademicWarning({
        studentId: "1",
        studentName: "Test",
        majorId: "cse-2023",
        majorName: "CSE",
        earnedCredits: 60,
        passedCourseIds: [],
        academicWarning: "لا يوجد إنذار",
        gpa: 78,
      }),
      false,
    );
    assert.equal(
      hasStudentAcademicWarning({
        studentId: "2",
        studentName: "Test",
        majorId: "cse-2023",
        majorName: "CSE",
        earnedCredits: 60,
        passedCourseIds: [],
        academicWarning: "إنذار أكاديمي أول",
        gpa: 58,
      }),
      true,
    );
  });

  test("M3.2: buildScheduleEntriesFromGenerated preserves ALL section.blocks for multi-block courses", () => {
    const entries = buildScheduleEntriesFromGenerated([
      {
        courseCode: "CS101",
        courseName: "برمجة",
        courseType: "تخصص",
        color: "",
        section: {
          sec: "1",
          instructor: "د. أحمد",
          room: "H101",
          blocks: [
            { days: ["أح", "ثلا"], start: 9, end: 10 },
            { days: ["خمـ"], start: 14, end: 16 },
          ],
        },
      },
    ]);
    const entry = entries.CS101 as MultiBlockScheduleEntry;
    assert.ok(entry);
    assert.equal(entry.blocks?.length, 2);
    assert.deepEqual(entry.days, ["الأحد", "الثلاثاء", "الخميس"]);
    assert.equal(entry.startTime, "09:00");
    assert.equal(entry.endTime, "10:00");
  });

  test("M3.2: StatsDashboard uses provided categoryRequirements rather than hardcoded CSE totals", () => {
    const html = renderToStaticMarkup(
      React.createElement(StatsDashboard, {
        completedCredits: 30,
        totalCredits: 132,
        completedCreditsPerCategory: {
          "متطلب تخصص إجباري": 24,
          "متطلب جامعة إجباري": 6,
        },
        plannedCreditsPerCategory: {},
        courses: [],
        completedCourses: new Set<string>(),
        plannedCourses: {},
        categoryRequirements: {
          "متطلب تخصص إجباري": 90,
          "متطلب جامعة إجباري": 42,
        },
      }),
    );
    assert.ok(html.includes("90") && html.includes("42"));
    assert.equal(html.includes("/ 107"), false);
  });

  test("M3.2: OfflineBanner renders truthful local-save copy and AddCourseModal supports minor category", () => {
    const offlineBannerSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/common/OfflineBanner.tsx"),
      "utf8",
    );
    assert.ok(
      offlineBannerSrc.includes("التعديلات محفوظة محلياً على هذا الجهاز"),
    );

    const addModalHtml = renderToStaticMarkup(
      React.createElement(AddCourseModal, {
        isOpen: true,
        onClose: () => {},
        onAddCourse: () => {},
      }),
    );
    assert.ok(addModalHtml.includes("متطلب تخصص فرعي"));
    assert.ok(addModalHtml.includes('role="dialog"'));
  });
});
