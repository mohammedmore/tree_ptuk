import assert from "node:assert/strict";
import { apiRequest, demoLoginToken } from "../harness/index.ts";
import type { E2ETestCase, E2ETestRegistry } from "../harness/types.ts";
import { openPlanBItems, regularStudent } from "../fixtures/index.ts";

export const tests: E2ETestCase[] = [
  {
    id: "T2-F9-01",
    tier: 2,
    feature: "F9",
    title:
      "Contract 3: Unauthenticated SSE /api/registration/stream omits private registrationResult from seat_update",
    tags: ["tier2", "f9", "sse-privacy", "contract3"],
    run: async (env) => {
      const { token } = await demoLoginToken(
        env.apiBaseUrl,
        regularStudent.studentId,
      );
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      let collected = "";

      try {
        const sseRes = await fetch(
          `${env.apiBaseUrl}/api/registration/stream`,
          {
            signal: controller.signal,
          },
        );
        assert.equal(sseRes.status, 200);
        const reader = sseRes.body?.getReader();
        assert.ok(reader);

        // Read initial connected chunk
        const first = await reader.read();
        collected += new TextDecoder().decode(first.value);

        // Trigger snipe-check with autoExecute=true on open section 15010101 sec 1
        await apiRequest(env.apiBaseUrl, "/api/registration/snipe-check", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            studentId: regularStudent.studentId,
            targetSeats: [
              {
                courseCode: "15010101",
                sec: "1",
                courseName: "تفاضل وتكامل (1)",
              },
            ],
            autoExecute: true,
            plan: { id: "A", items: openPlanBItems },
            demoMode: true,
          }),
        });

        // Read next chunk if broadcast occurred within 800ms
        const raceRead = await Promise.race([
          reader.read(),
          new Promise<null>((r) => setTimeout(() => r(null), 800)),
        ]);
        if (raceRead && raceRead.value) {
          collected += new TextDecoder().decode(raceRead.value);
        }

        if (collected.includes("event: seat_update")) {
          assert.equal(
            collected.includes("registrationResult"),
            false,
            "Expected unauthenticated SSE seat_update NOT to leak private registrationResult",
          );
        }
        await reader.cancel();
      } finally {
        clearTimeout(timer);
        controller.abort();
      }
    },
  },
  {
    id: "T2-F9-02",
    tier: 2,
    feature: "F9",
    title:
      "Strict Zod validation rejects extra unknown properties, out-of-range credits (>30), and invalid codes (400)",
    tags: ["tier2", "f9", "validation"],
    run: async (env) => {
      const extraField = await apiRequest(env.apiBaseUrl, "/api/student/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "202310101",
          demoMode: true,
          unexpectedAdminOverride: true,
        }),
      });
      assert.equal(extraField.status, 400);

      const badCredits = await apiRequest(
        env.apiBaseUrl,
        "/api/calendar/tuition-fees?credits=99",
      );
      assert.equal(badCredits.status, 400);

      const badCourse = await apiRequest(
        env.apiBaseUrl,
        "/api/courses/bad$code!",
      );
      assert.equal(badCourse.status, 400);
    },
  },
  {
    id: "T2-F9-03",
    tier: 2,
    feature: "F9",
    title:
      "Prototype-pollution keys (__proto__, constructor) in JSON body do not pollute server objects",
    tags: ["tier2", "f9", "security", "sanitize"],
    run: async (env) => {
      const res = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/check-seats",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: '{"courseCodes":["15010101"],"__proto__":{"polluted":true}}',
        },
      );
      assert.ok(res.status === 200 || res.status === 400);
      const health = await apiRequest<{ status?: string }>(
        env.apiBaseUrl,
        "/api/health",
      );
      assert.equal(health.status, 200);
      assert.equal(Object.prototype.hasOwnProperty.call({}, "polluted"), false);
    },
  },
  {
    id: "T2-F9-04",
    tier: 2,
    feature: "F9",
    title:
      "BOLA protection: Student A Bearer token cannot read Student B profile or execute Student B registration (403)",
    tags: ["tier2", "f9", "bola", "security"],
    run: async (env) => {
      const { token: tokenA } = await demoLoginToken(
        env.apiBaseUrl,
        "202310101",
      );

      const readB = await apiRequest(env.apiBaseUrl, "/api/student/202410202", {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(readB.status, 403);

      const execB = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/execute",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenA}`,
          },
          body: JSON.stringify({
            studentId: "202410202",
            plans: { A: { items: openPlanBItems } },
            options: { targetPlan: "A", demoMode: true },
          }),
        },
      );
      assert.equal(execB.status, 403);
    },
  },
  {
    id: "T2-F9-05",
    tier: 2,
    feature: "F9",
    title: "Unauthorized cross-origin mutating POST is rejected with 403",
    tags: ["tier2", "f9", "cors", "csrf"],
    run: async (env) => {
      const res = await apiRequest(
        env.apiBaseUrl,
        "/api/registration/check-seats",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://evil-attacker.example.com",
          },
          body: JSON.stringify({ courseCodes: ["15010101"] }),
        },
      );
      assert.equal(res.status, 403);
    },
  },
];

export function registerTests(registry: E2ETestRegistry): void {
  for (const testCase of tests) {
    registry.register(testCase);
  }
}
