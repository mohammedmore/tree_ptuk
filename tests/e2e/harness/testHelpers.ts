import assert from "node:assert/strict";
import type { Locator, Page } from "playwright";
import {
  DESKTOP_VIEWPORT,
  navigateToRoute,
  seedBrowserState,
} from "./browserHarness.ts";
import type {
  AssertNoAppErrorsOptions,
  BrowserSeedState,
  CreateIsolatedContextOptions,
  IsolatedPageSession,
  IsolatedTestEnv,
} from "./types.ts";
import type { StudentPersonaProfile } from "../fixtures/students.ts";

export interface ApiJsonResponse<T = unknown> {
  status: number;
  headers: Headers;
  json: T | null;
  text: string;
}

export async function apiRequest<T = unknown>(
  baseUrl: string,
  endpoint: string,
  init: RequestInit = {},
): Promise<ApiJsonResponse<T>> {
  const url = `${baseUrl.replace(/\/+$/, "")}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const res = await fetch(url, init);
  const text = await res.text();
  let json: T | null = null;
  try {
    json = JSON.parse(text) as T;
  } catch {
    json = null;
  }
  return {
    status: res.status,
    headers: res.headers,
    json,
    text,
  };
}

export async function demoLoginToken(
  apiBaseUrl: string,
  studentId: string,
): Promise<{ token: string; data: Record<string, unknown> }> {
  const res = await apiRequest<{
    success?: boolean;
    token?: string;
    data?: Record<string, unknown>;
    error?: string;
  }>(apiBaseUrl, "/api/student/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId,
      password: "demo",
      demoMode: true,
    }),
  });
  assert.equal(
    res.status,
    200,
    `Expected demo sync 200 for ${studentId}, got ${res.status}: ${res.text}`,
  );
  assert.ok(res.json?.token, "Expected token from demo sync");
  assert.ok(res.json?.data, "Expected data from demo sync");
  return {
    token: res.json.token,
    data: res.json.data,
  };
}

export async function openRouteAsStudent(
  env: IsolatedTestEnv,
  profile: StudentPersonaProfile,
  route: string,
  options?: {
    seedOverrides?: Partial<BrowserSeedState>;
    contextOptions?: CreateIsolatedContextOptions;
    token?: string;
  },
): Promise<IsolatedPageSession> {
  const session = await env.newPage({
    viewport: DESKTOP_VIEWPORT,
    ...options?.contextOptions,
  });

  const token = options?.token ?? `e2e-token-${profile.studentId}`;

  await seedBrowserState(session.page, {
    studentProfile: profile,
    studentToken: token,
    activeMajorId: profile.majorId,
    activeMajorName: profile.majorName,
    completedCourses: profile.passedCourseIds,
    failedCourseIds: profile.failedCourseIds,
    courseGrades: profile.courseGrades,
    ...options?.seedOverrides,
  });

  await navigateToRoute(session.page, env.appBaseUrl, route);
  await waitForUiSettled(session.page);
  return session;
}

export async function openRouteAsGuest(
  env: IsolatedTestEnv,
  route: string,
  options?: {
    seedOverrides?: Partial<BrowserSeedState>;
    contextOptions?: CreateIsolatedContextOptions;
  },
): Promise<IsolatedPageSession> {
  const session = await env.newPage({
    viewport: DESKTOP_VIEWPORT,
    ...options?.contextOptions,
  });

  if (options?.seedOverrides) {
    await seedBrowserState(session.page, options.seedOverrides);
  }

  await navigateToRoute(session.page, env.appBaseUrl, route);
  await waitForUiSettled(session.page);
  return session;
}

export async function waitForUiSettled(
  page: Page,
  delayMs = 250,
): Promise<void> {
  await page.waitForFunction(
    () => {
      const root = document.getElementById("root");
      if (!root) return false;
      const loadingFallback = document.querySelector(
        '[aria-label="جاري تحميل الصفحة..."]',
      );
      if (loadingFallback) return false;
      const text = root.innerText.trim();
      return text.length > 0;
    },
    undefined,
    { timeout: 20000 },
  );
  if (delayMs > 0) {
    await page.waitForTimeout(delayMs);
  }
}

export async function checkNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.clientWidth + 2,
    `Horizontal overflow detected: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`,
  );
}

export async function assertDialogAccessible(
  page: Page,
  dialogLocator?: Locator,
): Promise<void> {
  const dialog =
    dialogLocator ?? page.locator('[role="dialog"]:visible').last();
  await dialog.waitFor({ state: "visible", timeout: 10000 });
  const ariaModal = await dialog.getAttribute("aria-modal");
  assert.equal(ariaModal, "true", 'Expected dialog to have aria-modal="true"');

  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {
    // Allow caller to assert whether Escape dismissed
  });
}

export function assertStrictAppClean(
  session: IsolatedPageSession,
  options?: AssertNoAppErrorsOptions,
): void {
  session.assertNoAppErrors({
    failOnLocalApiErrors: true,
    ...options,
  });
}
