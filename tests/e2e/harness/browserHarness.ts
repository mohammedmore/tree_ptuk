import { chromium, type Browser, type Page, type Route } from "playwright";
import {
  DESKTOP_VIEWPORT,
  MOBILE_VIEWPORT,
  type AppErrorCollector,
  type AssertNoAppErrorsOptions,
  type BrowserSeedState,
  type CreateIsolatedContextOptions,
  type IsolatedPageSession,
  type NetworkGuardMocks,
  type NetworkGuardStats,
} from "./types.ts";

export { DESKTOP_VIEWPORT, MOBILE_VIEWPORT };

const STORAGE_SCHEMA_VERSION = 1;

const APP_STORAGE_KEYS = {
  completedCourses: "completed_courses",
  plannedCourses: "planned_courses",
  weeklySchedule: "weekly_schedule",
  courseGrades: "course_grades",
  failedCourseIds: "failed_course_ids",
  selectedElectivesMap: "selected_electives_map",
  planStartSemester: "plan_start_semester",
  planEndSemester: "plan_end_semester",
  hidePastSemesters: "hide_past_semesters",
  darkMode: "dark_mode",
} as const;

let seedSequence = 0;

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "127.0.0.1" ||
    hostname === "localhost" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

function isPtukHost(hostname: string): boolean {
  return hostname === "ptuk.edu.ps" || hostname.endsWith(".ptuk.edu.ps");
}

function isSupabaseHost(hostname: string): boolean {
  return hostname === "supabase.co" || hostname.endsWith(".supabase.co");
}

function createEmptyErrorCollector(): AppErrorCollector {
  return {
    pageErrors: [],
    consoleErrors: [],
    unexpectedExternalRequests: [],
    blockedExternalRequests: [],
    failedLocalApiRequests: [],
  };
}

export async function launchIsolatedBrowser(options?: {
  headed?: boolean;
}): Promise<Browser> {
  return chromium.launch({
    headless: !(options?.headed ?? false),
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
    ],
  });
}

export async function installSafeNetworkGuards(
  page: Page,
  mocks?: NetworkGuardMocks,
  collector?: AppErrorCollector,
): Promise<NetworkGuardStats> {
  const stats: NetworkGuardStats = {
    blockedExternalRequests: [],
    unexpectedExternalRequests: [],
  };

  const recordBlocked = (href: string): void => {
    stats.blockedExternalRequests.push(href);
    if (collector) {
      collector.blockedExternalRequests.push(href);
    }
  };

  const recordUnexpected = (href: string): void => {
    stats.unexpectedExternalRequests.push(href);
    if (collector) {
      collector.unexpectedExternalRequests.push(href);
    }
  };

  await page.route("**/*", async (route: Route) => {
    const rawUrl = route.request().url();
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      await route.continue();
      return;
    }

    if (
      url.protocol === "data:" ||
      url.protocol === "blob:" ||
      url.protocol === "about:"
    ) {
      await route.continue();
      return;
    }

    if (isLocalHostname(url.hostname)) {
      if (url.pathname.startsWith("/_vercel/") && !mocks?.allowAnalytics) {
        await route.fulfill({
          status: 200,
          contentType: "application/javascript; charset=utf-8",
          body: "",
        });
        return;
      }
      await route.continue();
      return;
    }

    if (isPtukHost(url.hostname)) {
      recordBlocked(url.href);
      if (mocks?.ptuk) {
        await mocks.ptuk(route, url);
      } else {
        await route.abort("blockedbyclient");
      }
      return;
    }

    if (isSupabaseHost(url.hostname)) {
      recordBlocked(url.href);
      const supabaseMock = mocks?.supabase;
      if (typeof supabaseMock === "function") {
        await supabaseMock(route, url);
        return;
      }
      if (supabaseMock && typeof supabaseMock === "object") {
        if (url.pathname.startsWith("/rest/v1/rpc/")) {
          const rpcName = url.pathname.slice("/rest/v1/rpc/".length);
          const rpcPayload =
            supabaseMock.rpcResponses &&
            Object.prototype.hasOwnProperty.call(
              supabaseMock.rpcResponses,
              rpcName,
            )
              ? supabaseMock.rpcResponses[rpcName]
              : null;
          await route.fulfill({
            status: supabaseMock.status ?? 200,
            contentType: "application/json; charset=utf-8",
            body: JSON.stringify(rpcPayload),
          });
          return;
        }
        if (url.pathname.startsWith("/rest/v1/shared_schedules")) {
          await route.fulfill({
            status: supabaseMock.status ?? 201,
            contentType: "application/json; charset=utf-8",
            body: JSON.stringify(
              supabaseMock.insertResponse ?? [{ id: "MOCK2026" }],
            ),
          });
          return;
        }
        await route.fulfill({
          status: supabaseMock.status ?? 200,
          contentType: "application/json; charset=utf-8",
          body: "{}",
        });
        return;
      }

      await route.fulfill({
        status: 503,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({ message: "Mocked offline Supabase in E2E" }),
      });
      return;
    }

    if (url.hostname === "fonts.googleapis.com") {
      await route.fulfill({
        status: 200,
        contentType: "text/css; charset=utf-8",
        body: "",
      });
      return;
    }

    if (url.hostname === "fonts.gstatic.com") {
      await route.fulfill({
        status: 200,
        contentType: "font/woff2",
        body: Buffer.alloc(0),
      });
      return;
    }

    if (url.hostname === "va.vercel-scripts.com") {
      if (mocks?.allowAnalytics) {
        await route.continue();
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/javascript; charset=utf-8",
          body: "",
        });
      }
      return;
    }

    recordUnexpected(url.href);
    await route.abort("blockedbyclient");
  });

  return stats;
}

export function attachErrorCollectors(
  page: Page,
  existingCollector?: AppErrorCollector,
): AppErrorCollector {
  const collector = existingCollector ?? createEmptyErrorCollector();

  page.on("pageerror", (err) => {
    collector.pageErrors.push(err.message);
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      collector.consoleErrors.push(msg.text());
    }
  });

  page.on("response", (res) => {
    const rawUrl = res.url();
    const status = res.status();
    if (status < 400) return;

    try {
      const parsed = new URL(rawUrl);
      if (
        isLocalHostname(parsed.hostname) &&
        parsed.pathname.startsWith("/api/")
      ) {
        collector.failedLocalApiRequests.push({
          url: rawUrl,
          status,
        });
      }
    } catch {
      // ignore unparseable URLs
    }
  });

  return collector;
}

export function assertNoAppErrors(
  errors: AppErrorCollector,
  options?: AssertNoAppErrorsOptions,
): void {
  const allowedStatuses = options?.allowedStatuses ?? [];
  const allowedPatterns = options?.allowConsoleErrorPatterns ?? [];

  const filteredConsoleErrors = errors.consoleErrors.filter((text) => {
    const matchesStatus = allowedStatuses.some((code) =>
      new RegExp(`\\bstatus of ${code}\\b`).test(text),
    );
    if (matchesStatus) return false;
    return !allowedPatterns.some((pattern) => pattern.test(text));
  });

  const unexpectedApiFailures = options?.failOnLocalApiErrors
    ? errors.failedLocalApiRequests.filter(
        (entry) => !allowedStatuses.includes(entry.status),
      )
    : [];

  const problems: string[] = [];
  if (errors.pageErrors.length > 0) {
    problems.push(`pageErrors: ${JSON.stringify(errors.pageErrors)}`);
  }
  if (filteredConsoleErrors.length > 0) {
    problems.push(`consoleErrors: ${JSON.stringify(filteredConsoleErrors)}`);
  }
  if (errors.unexpectedExternalRequests.length > 0) {
    problems.push(
      `unexpectedExternalRequests: ${JSON.stringify(errors.unexpectedExternalRequests)}`,
    );
  }
  if (unexpectedApiFailures.length > 0) {
    problems.push(
      `failedLocalApiRequests: ${JSON.stringify(unexpectedApiFailures)}`,
    );
  }

  if (problems.length > 0) {
    throw new Error(`Application errors detected:\n${problems.join("\n")}`);
  }
}

export async function createIsolatedContext(
  browser: Browser,
  options?: CreateIsolatedContextOptions,
): Promise<IsolatedPageSession> {
  const viewport = options?.viewport ?? DESKTOP_VIEWPORT;
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: options?.isMobile ?? viewport.isMobile ?? false,
    hasTouch: options?.hasTouch ?? viewport.hasTouch ?? false,
    locale: "ar-PS",
    timezoneId: "Asia/Gaza",
    serviceWorkers: "block",
    bypassCSP: true,
  });

  const page = await context.newPage();
  const errors = createEmptyErrorCollector();
  attachErrorCollectors(page, errors);
  await installSafeNetworkGuards(page, options?.mocks, errors);

  return {
    context,
    page,
    errors,
    assertNoAppErrors: (assertOptions?: AssertNoAppErrorsOptions) =>
      assertNoAppErrors(errors, assertOptions),
    close: async () => {
      await context.close();
    },
  };
}

interface SerializedSeedPayload {
  localStorageEntries: Array<[string, string]>;
  sessionStorageEntries: Array<[string, string]>;
}

function buildSeedPayload(state: BrowserSeedState): SerializedSeedPayload {
  const localStorageEntries: Array<[string, string]> = [];
  const sessionStorageEntries: Array<[string, string]> = [];

  const wrapV1 = (value: unknown): string =>
    JSON.stringify({ schemaVersion: STORAGE_SCHEMA_VERSION, value });

  if (state.completedCourses !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.completedCourses,
      wrapV1(state.completedCourses),
    ]);
  }
  if (state.plannedCourses !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.plannedCourses,
      wrapV1(state.plannedCourses),
    ]);
  }
  if (state.weeklySchedule !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.weeklySchedule,
      wrapV1(state.weeklySchedule),
    ]);
  }
  if (state.courseGrades !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.courseGrades,
      wrapV1(state.courseGrades),
    ]);
  }
  if (state.failedCourseIds !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.failedCourseIds,
      wrapV1(state.failedCourseIds),
    ]);
  }
  if (state.selectedElectivesMap !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.selectedElectivesMap,
      wrapV1(state.selectedElectivesMap),
    ]);
  }
  if (state.planStartSemester !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.planStartSemester,
      wrapV1(state.planStartSemester),
    ]);
  }
  if (state.planEndSemester !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.planEndSemester,
      wrapV1(state.planEndSemester),
    ]);
  }
  if (state.hidePastSemesters !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.hidePastSemesters,
      wrapV1(state.hidePastSemesters),
    ]);
  }
  if (state.darkMode !== undefined) {
    localStorageEntries.push([
      APP_STORAGE_KEYS.darkMode,
      wrapV1(state.darkMode),
    ]);
  }

  if (state.selectedPlanningSemester !== undefined) {
    localStorageEntries.push([
      "selected_planning_semester",
      wrapV1(state.selectedPlanningSemester),
    ]);
  }
  if (state.studentProfile !== undefined) {
    localStorageEntries.push([
      "ptuk_synced_student_profile",
      JSON.stringify(state.studentProfile),
    ]);
  }
  if (state.studentToken !== undefined) {
    localStorageEntries.push(["ptuk_student_token", state.studentToken]);
    sessionStorageEntries.push(["ptuk_student_token", state.studentToken]);
  }
  if (state.activeMajorId !== undefined) {
    localStorageEntries.push(["ptuk_active_major_id", state.activeMajorId]);
  }
  if (state.activeMajorName !== undefined) {
    localStorageEntries.push(["ptuk_active_major_name", state.activeMajorName]);
  }
  if (state.theme !== undefined) {
    localStorageEntries.push(["theme", state.theme]);
  }
  if (state.language !== undefined) {
    localStorageEntries.push(["ptuk_language_preference_v1", state.language]);
  }
  if (state.privacyMask !== undefined) {
    localStorageEntries.push([
      "ptuk_privacy_mask",
      state.privacyMask ? "true" : "false",
    ]);
  }
  if (state.lockedSemesters !== undefined) {
    localStorageEntries.push([
      "ptuk_locked_semesters",
      JSON.stringify(state.lockedSemesters),
    ]);
  }
  if (state.registrationPlansBySemester !== undefined) {
    for (const [semester, plans] of Object.entries(
      state.registrationPlansBySemester,
    )) {
      const storageKey = `ptuk_registration_plans_v1_${semester.replace(/\s+/g, "_")}`;
      localStorageEntries.push([storageKey, JSON.stringify(plans)]);
    }
  }
  if (state.extraLocalStorage !== undefined) {
    for (const [key, val] of Object.entries(state.extraLocalStorage)) {
      localStorageEntries.push([key, val]);
    }
  }
  if (state.extraSessionStorage !== undefined) {
    for (const [key, val] of Object.entries(state.extraSessionStorage)) {
      sessionStorageEntries.push([key, val]);
    }
  }

  return { localStorageEntries, sessionStorageEntries };
}

export async function seedBrowserState(
  page: Page,
  state: BrowserSeedState,
): Promise<void> {
  const payload = buildSeedPayload(state);
  seedSequence += 1;
  const seedMarker = `__ptuk_e2e_seed_applied_${seedSequence}`;

  const currentUrl = page.url();
  if (currentUrl.startsWith("http://") || currentUrl.startsWith("https://")) {
    await page.evaluate((data: SerializedSeedPayload) => {
      for (const [key, value] of data.localStorageEntries) {
        window.localStorage.setItem(key, value);
      }
      for (const [key, value] of data.sessionStorageEntries) {
        window.sessionStorage.setItem(key, value);
      }
    }, payload);
    return;
  }

  await page.addInitScript(
    ({ data, marker }: { data: SerializedSeedPayload; marker: string }) => {
      if (window.sessionStorage.getItem(marker) === "1") {
        return;
      }
      for (const [key, value] of data.localStorageEntries) {
        window.localStorage.setItem(key, value);
      }
      for (const [key, value] of data.sessionStorageEntries) {
        window.sessionStorage.setItem(key, value);
      }
      window.sessionStorage.setItem(marker, "1");
    },
    { data: payload, marker: seedMarker },
  );
}

export async function clearBrowserState(page: Page): Promise<void> {
  seedSequence += 1;
  const clearMarker = `__ptuk_e2e_clear_applied_${seedSequence}`;

  const currentUrl = page.url();
  if (currentUrl.startsWith("http://") || currentUrl.startsWith("https://")) {
    await page.evaluate(async () => {
      window.localStorage.clear();
      window.sessionStorage.clear();
      await new Promise<void>((resolve) => {
        try {
          const req = window.indexedDB.deleteDatabase("ptuk_catalog_db");
          req.onsuccess = () => resolve();
          req.onerror = () => resolve();
          req.onblocked = () => resolve();
        } catch {
          resolve();
        }
      });
    });
    return;
  }

  await page.addInitScript((marker: string) => {
    if (window.sessionStorage.getItem(marker) === "1") {
      return;
    }
    window.localStorage.clear();
    window.sessionStorage.clear();
    try {
      window.indexedDB.deleteDatabase("ptuk_catalog_db");
    } catch {
      // ignore IndexedDB delete errors in pre-navigation context
    }
    window.sessionStorage.setItem(marker, "1");
  }, clearMarker);
}

export interface DemoLoginResult {
  token: string;
  profile: Record<string, unknown>;
}

export async function loginViaDemoApi(
  page: Page,
  apiBaseUrl: string,
  studentId = "202210100",
): Promise<DemoLoginResult> {
  const response = await fetch(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/student/sync`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId,
        password: "demo",
        demoMode: true,
      }),
    },
  );

  if (!response.ok) {
    const bodyText = await response.text();
    throw new Error(`Demo login API failed (${response.status}): ${bodyText}`);
  }

  const json = (await response.json()) as {
    success?: boolean;
    token?: string;
    data?: Record<string, unknown>;
  };

  if (!json.token || !json.data) {
    throw new Error(
      "Demo login API returned incomplete payload (missing token or data)",
    );
  }

  const majorId =
    typeof json.data.majorId === "string" ? json.data.majorId : undefined;
  const majorName =
    typeof json.data.majorName === "string" ? json.data.majorName : undefined;

  await seedBrowserState(page, {
    studentProfile: json.data,
    studentToken: json.token,
    activeMajorId: majorId,
    activeMajorName: majorName,
  });

  return {
    token: json.token,
    profile: json.data,
  };
}

export async function navigateToRoute(
  page: Page,
  appBaseUrl: string,
  route: string,
  timeoutMs = 45000,
): Promise<void> {
  const cleanBase = appBaseUrl.replace(/\/+$/, "");
  const cleanRoute = route.replace(/^#?\/?/, "");
  const targetUrl = `${cleanBase}/#/${cleanRoute}`;

  await page.goto(targetUrl, {
    waitUntil: "domcontentloaded",
    timeout: timeoutMs,
  });
  await page
    .locator("#root")
    .waitFor({ state: "attached", timeout: timeoutMs });
  await page.waitForFunction(
    () => {
      const root = document.getElementById("root");
      return Boolean(root && root.innerText.trim().length > 0);
    },
    undefined,
    { timeout: timeoutMs },
  );
}
