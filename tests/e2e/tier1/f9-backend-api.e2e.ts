import assert from "node:assert/strict";
import { apiRequest, demoLoginToken } from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T1-F9-01",
    tier: 1,
    feature: "F9",
    title:
      "Health, liveness, readiness, and OpenAPI docs endpoints return expected payloads",
    tags: ["tier1", "f9", "health", "docs"],
    run: async (env) => {
      const live = await apiRequest<{ status?: string }>(
        env.apiBaseUrl,
        "/api/health/live",
      );
      assert.equal(live.status, 200);
      assert.equal(live.json?.status, "ok");

      const ready = await apiRequest<{
        status?: string;
        sqliteHealthy?: boolean;
      }>(env.apiBaseUrl, "/api/health/ready");
      assert.equal(ready.status, 200);
      assert.equal(ready.json?.status, "ready");
      assert.equal(ready.json?.sqliteHealthy, true);

      const docs = await apiRequest<{
        openapi?: string;
        paths?: Record<string, unknown>;
      }>(env.apiBaseUrl, "/api/docs/json");
      assert.equal(docs.status, 200);
      assert.ok(docs.json?.openapi);

      const notFound = await apiRequest<{ error?: string }>(
        env.apiBaseUrl,
        "/api/non-existent-route-e2e",
      );
      assert.equal(notFound.status, 404);
      assert.ok(notFound.json?.error);
    },
  },
  {
    id: "T1-F9-02",
    tier: 1,
    feature: "F9",
    title:
      "/api/courses supports codes, search, compact=1, and /api/courses/:code lookup",
    tags: ["tier1", "f9", "courses-api"],
    run: async (env) => {
      const filtered = await apiRequest<Array<{ code?: string }>>(
        env.apiBaseUrl,
        "/api/courses?codes=15010101,12140203",
      );
      assert.equal(filtered.status, 200);
      assert.equal(filtered.json?.length, 2);

      const compact = await apiRequest<
        Array<{ code?: string; secCount?: number }>
      >(env.apiBaseUrl, "/api/courses?codes=15010101&compact=1");
      assert.equal(compact.status, 200);
      assert.equal(compact.json?.[0]?.code, "15010101");
      assert.equal(typeof compact.json?.[0]?.secCount, "number");

      const single = await apiRequest<{ code?: string }>(
        env.apiBaseUrl,
        "/api/courses/15010101",
      );
      assert.equal(single.status, 200);
      assert.equal(single.json?.code, "15010101");

      const missing = await apiRequest(env.apiBaseUrl, "/api/courses/99999999");
      assert.equal(missing.status, 404);
    },
  },
  {
    id: "T1-F9-03",
    tier: 1,
    feature: "F9",
    title:
      "/api/majors returns major details and POST /api/majors enforces ADMIN_API_KEY",
    tags: ["tier1", "f9", "majors-api"],
    run: async (env) => {
      const aiRes = await apiRequest<{ id?: string; totalCredits?: number }>(
        env.apiBaseUrl,
        "/api/majors/ai-2024",
      );
      assert.equal(aiRes.status, 200);
      assert.equal(aiRes.json?.id, "ai-2024");
      assert.equal(aiRes.json?.totalCredits, 132);

      const unauthCreate = await apiRequest(env.apiBaseUrl, "/api/majors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "test-m", name: "Test Major" }),
      });
      assert.ok(unauthCreate.status === 401 || unauthCreate.status === 403);

      const missingMajor = await apiRequest(
        env.apiBaseUrl,
        "/api/majors/does-not-exist-e2e",
      );
      assert.equal(missingMajor.status, 404);
    },
  },
  {
    id: "T1-F9-04",
    tier: 1,
    feature: "F9",
    title:
      "/api/student/sync enforces password/demoMode and /api/student/:id enforces session ownership",
    tags: ["tier1", "f9", "student-api"],
    run: async (env) => {
      const noPass = await apiRequest(env.apiBaseUrl, "/api/student/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: "202310101", demoMode: false }),
      });
      assert.equal(noPass.status, 400);

      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const selfRes = await apiRequest<{
        success?: boolean;
        data?: { studentId?: string };
      }>(env.apiBaseUrl, `/api/student/${regularStudent.studentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(selfRes.status, 200);
      assert.equal(selfRes.json?.data?.studentId, regularStudent.studentId);

      // Admin key can also read observability stats
      const statsNoKey = await apiRequest(
        env.apiBaseUrl,
        "/api/observability/stats",
      );
      assert.ok(statsNoKey.status === 401 || statsNoKey.status === 403);

      const statsWithKey = await apiRequest(
        env.apiBaseUrl,
        "/api/observability/stats",
        { headers: { "x-api-key": env.adminApiKey } },
      );
      assert.equal(statsWithKey.status, 200);
    },
  },
  {
    id: "T1-F9-05",
    tier: 1,
    feature: "F9",
    title:
      "/api/calendar, /api/calendar/tuition-fees, and /api/sync/status return structured JSON",
    tags: ["tier1", "f9", "calendar-api", "tuition-api"],
    run: async (env) => {
      const cal = await apiRequest<{
        success?: boolean;
        semesters?: unknown[];
      }>(env.apiBaseUrl, "/api/calendar");
      assert.equal(cal.status, 200);
      assert.equal(cal.json?.success, true);
      assert.ok(Array.isArray(cal.json?.semesters));

      const tuition = await apiRequest<{
        success?: boolean;
        officialFixedFees?: {
          registrationFeeJOD?: number;
          studentUnionFeeJOD?: number;
        };
        calculation?: { totalJOD?: number; totalILS?: number };
      }>(
        env.apiBaseUrl,
        "/api/calendar/tuition-fees?major=%D9%87%D9%86%D8%AF%D8%B3%D8%A9%20%D8%A7%D9%84%D8%AD%D8%A7%D8%B3%D9%88%D8%A8&credits=15",
      );
      assert.equal(tuition.status, 200);
      assert.equal(tuition.json?.success, true);
      assert.equal(typeof tuition.json?.calculation?.totalJOD, "number");
      assert.equal(typeof tuition.json?.calculation?.totalILS, "number");

      const syncStatus = await apiRequest<{ success?: boolean }>(
        env.apiBaseUrl,
        "/api/sync/status",
      );
      assert.equal(syncStatus.status, 200);
      assert.equal(syncStatus.json?.success, true);
    },
  },
  {
    id: "T1-F9-06",
    tier: 1,
    feature: "F9",
    title: "GET /api/registration/stream emits SSE connected event cleanly",
    tags: ["tier1", "f9", "sse"],
    run: async (env) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(`${env.apiBaseUrl}/api/registration/stream`, {
          signal: controller.signal,
        });
        assert.equal(res.status, 200);
        assert.ok(
          res.headers.get("content-type")?.includes("text/event-stream"),
          "Expected text/event-stream content-type",
        );

        const reader = res.body?.getReader();
        assert.ok(reader, "Expected readable SSE stream");
        const firstChunk = await reader.read();
        const text = new TextDecoder().decode(firstChunk.value);
        assert.ok(
          text.includes("event: connected"),
          `Expected connected event in SSE stream, got: ${text}`,
        );
        await reader.cancel();
      } finally {
        clearTimeout(timer);
        controller.abort();
      }
    },
  },
];

export function registerTests(registry: E2ETestRegistry): void {
  for (const testCase of tests) {
    registry.register(testCase);
  }
}
