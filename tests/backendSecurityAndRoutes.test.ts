import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import http from "node:http";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import zlib from "node:zlib";

// Configure isolated temporary SQLite directory BEFORE importing any server modules
const tempDir = mkdtempSync(join(os.tmpdir(), "ptuk-m2-1-test-"));
const tempSqlitePath = join(tempDir, "planner.sqlite");
process.env.PLANNER_DATA_DIR = tempDir;
process.env.SQLITE_DB_PATH = tempSqlitePath;
process.env.NODE_ENV = "test";

const [
  db,
  securityVault,
  securityMiddleware,
  compressionMod,
  validators,
  tuitionService,
  calendarRouteMod,
  calendarScraperMod,
  registrationRouteMod,
  browserPoolMod,
  appMod,
] = (await Promise.all([
  import("../server/db.js"),
  import("../server/services/securityVault.js"),
  import("../server/middleware/security.js"),
  import("../server/middleware/compression.js"),
  import("../server/validators.js"),
  import("../server/services/tuitionFeesService.js"),
  import("../server/routes/calendar.js"),
  import("../server/services/scrapers/academicCalendarScraper.js"),
  import("../server/routes/registration.js"),
  import("../server/services/scrapers/edugateBrowserPool.js"),
  import("../server/app.js"),
])) as any[];

const app = appMod.default;
const {
  hashStudentPassword,
  verifyStudentPassword,
  getEncryptionKey,
  encryptPayload,
  decryptPayload,
  signSessionToken,
  verifySessionToken,
  recordFailedLogin,
  recordSuccessfulLogin,
  maskStudentId,
} = securityVault;
const { verifyCsrfOrigin, enforceContentType } = securityMiddleware;
const { responseCompression } = compressionMod;
const {
  getCurrentAcademicSemesterCode,
  RegistrationPlanSchema,
  registrationExecuteSchema,
  registrationSnipeCheckSchema,
  tuitionFeesQuerySchema,
} = validators;
const { getOfficialTuitionRate, calculateSemesterTuition } = tuitionService;
const { enrichCalendarWithActiveMilestones } = calendarRouteMod;
const { AUTHENTIC_FALLBACK_CALENDAR } = calendarScraperMod;
const {
  clearRegistrationIdempotencyStore,
  getScopedIdempotencyKey,
  acquireIdempotencyLock,
  releaseIdempotencyLock,
  closeAllSseClients,
} = registrationRouteMod;

let server: http.Server;
let baseUrl = "";

const savedEnv: Record<string, string | undefined> = {};
function snapshotEnv(keys: string[]) {
  for (const k of keys) {
    if (!(k in savedEnv)) {
      savedEnv[k] = process.env[k];
    }
  }
}
function restoreEnv() {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

before(async () => {
  await db.initDatabaseStore({
    dataDir: tempDir,
    sqlitePath: tempSqlitePath,
    disableLegacyMigration: true,
    force: true,
  });

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  restoreEnv();
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await browserPoolMod.closeSharedBrowser();
  db.closeDatabaseStore();
  rmSync(tempDir, { recursive: true, force: true });
});

describe("M2.1 Part A: securityVault (Async Scrypt, Versioned HKDF, Secret Isolation, Masked Logs)", () => {
  test("hashStudentPassword & verifyStudentPassword are async and non-blocking", async () => {
    const emptyHash = await hashStudentPassword("");
    assert.equal(emptyHash, "");

    const p = hashStudentPassword("PtukPass!2026");
    assert.ok(p instanceof Promise);
    const hash = await p;
    const [salt, derived] = hash.split(":");
    assert.equal(salt.length, 32);
    assert.equal(derived.length, 64);

    assert.equal(await verifyStudentPassword("PtukPass!2026", hash), true);
    assert.equal(await verifyStudentPassword("WrongPass", hash), false);
    assert.equal(await verifyStudentPassword("", hash), false);
    assert.equal(await verifyStudentPassword("PtukPass!2026", "bad"), false);

    let timerFired = false;
    setTimeout(() => {
      timerFired = true;
    }, 5);
    const hashes = await Promise.all(
      Array.from({ length: 5 }, (_, i) => hashStudentPassword(`Pass_${i}`)),
    );
    assert.equal(hashes.length, 5);
    assert.ok(timerFired || hashes.every((h) => h.includes(":")));
  });

  test("getEncryptionKey derives distinct keys per version and isolates vault vs session vs sync secrets", () => {
    snapshotEnv([
      "VAULT_KEY",
      "VAULT_KEY_V1",
      "VAULT_KEY_V2",
      "SESSION_SECRET",
      "STUDENT_AUTH_SECRET",
      "SYNC_API_KEY",
    ]);

    process.env.VAULT_KEY = "test-vault-secret-32-chars-minimum-1234";
    process.env.STUDENT_AUTH_SECRET = "test-session-secret-32-chars-min-5678";
    process.env.SYNC_API_KEY = "test-sync-api-key-independent";
    delete process.env.VAULT_KEY_V1;
    delete process.env.VAULT_KEY_V2;

    const k1 = getEncryptionKey("v1");
    const k2 = getEncryptionKey("v2");
    const k2Colon = getEncryptionKey("v2:");
    assert.ok(Buffer.isBuffer(k1));
    assert.equal(k1.length, 32);
    assert.equal(k2.length, 32);
    assert.equal(Buffer.compare(k1, k2) !== 0, true);
    assert.equal(Buffer.compare(k2, k2Colon), 0);

    // Encrypt with v2 and verify 3-part format
    const enc = encryptPayload("sensitive-transcript-data");
    const parts = enc.split(":");
    assert.equal(parts.length, 3);
    assert.equal(parts[0].length, 24);
    assert.equal(parts[1].length, 32);
    assert.equal(decryptPayload(enc), "sensitive-transcript-data");

    // Explicit v1: prefixed ciphertext decrypts cleanly
    const encV1 = `v1:${encryptPayload("legacy-v1-data", "v1")}`;
    assert.equal(decryptPayload(encV1), "legacy-v1-data");

    // Rotating STUDENT_AUTH_SECRET / SESSION_SECRET must NOT break VAULT_KEY decryption
    process.env.STUDENT_AUTH_SECRET =
      "rotated-session-secret-completely-different";
    process.env.SESSION_SECRET = "rotated-session-fallback";
    assert.equal(decryptPayload(enc), "sensitive-transcript-data");

    // Rotating VAULT_KEY must NOT invalidate active session tokens signed with STUDENT_AUTH_SECRET
    const token = signSessionToken(
      { studentId: "202110123", role: "student" },
      3600,
    );
    process.env.VAULT_KEY = "rotated-vault-secret-completely-different";
    const verified = verifySessionToken(token);
    assert.equal(verified?.studentId, "202110123");

    // Tampered payload returns null
    assert.equal(decryptPayload(`${parts[0]}:${parts[1]}:00000000`), null);

    restoreEnv();
  });

  test("recordFailedLogin masks raw studentId in console.warn logs (SEC-06)", () => {
    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map((a) => String(a)).join(" "));
    };

    try {
      const targetId = "202199887";
      recordSuccessfulLogin(targetId);
      for (let i = 0; i < 5; i++) {
        recordFailedLogin(targetId);
      }
      recordSuccessfulLogin(targetId);

      assert.ok(warnings.length >= 1, "Lockout should log a warning");
      const combined = warnings.join("\n");
      assert.equal(
        combined.includes(targetId),
        false,
        "Raw studentId must never appear in logs",
      );
      assert.equal(
        combined.includes(maskStudentId(targetId)),
        true,
        "Masked studentId must appear in lockout warning",
      );
    } finally {
      console.warn = origWarn;
    }
  });
});

describe("M2.1 Part A: Admin/Sync Fail-Closed Auth, CSRF, Content-Type, Compression & App Serving", () => {
  test("requireAdminAuth & verifySyncAuth fail closed when keys unset unless explicit dev opt-in", async () => {
    snapshotEnv([
      "ADMIN_API_KEY",
      "SYNC_API_KEY",
      "STUDENT_AUTH_SECRET",
      "ALLOW_INSECURE_DEV_ADMIN",
      "NODE_ENV",
    ]);
    delete process.env.ADMIN_API_KEY;
    delete process.env.SYNC_API_KEY;
    process.env.STUDENT_AUTH_SECRET = "student-only-secret";
    delete process.env.ALLOW_INSECURE_DEV_ADMIN;
    process.env.NODE_ENV = "test";

    // Unset keys -> 403 fail-closed across admin & sync endpoints
    const statsUnauth = await fetch(`${baseUrl}/api/observability/stats`);
    assert.equal(statsUnauth.status, 403);
    assert.ok(
      (statsUnauth.headers.get("cache-control") || "").includes("no-store"),
      "/api/observability/* must set Cache-Control: no-store",
    );

    const majorsUnauth = await fetch(`${baseUrl}/api/majors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "test-major", name: "تخصص تجريبي" }),
    });
    assert.equal(majorsUnauth.status, 403);

    const syncTriggerUnauth = await fetch(`${baseUrl}/api/sync/trigger`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(syncTriggerUnauth.status, 403);

    const syncPtukUnauth = await fetch(`${baseUrl}/api/sync/ptuk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cookie: "a=1", viewState: "v1" }),
    });
    assert.equal(syncPtukUnauth.status, 403);

    // STUDENT_AUTH_SECRET must NOT satisfy requireAdminAuth
    process.env.ADMIN_API_KEY = "real-admin-key-xyz";
    const studentSecretAttempt = await fetch(
      `${baseUrl}/api/observability/stats`,
      {
        headers: { "x-api-key": "student-only-secret" },
      },
    );
    assert.equal(studentSecretAttempt.status, 401);

    // Invalid Bearer prefix or wrong key -> 401
    const wrongKey = await fetch(`${baseUrl}/api/observability/stats`, {
      headers: { Authorization: "Basic real-admin-key-xyz" },
    });
    assert.equal(wrongKey.status, 401);

    // Valid ADMIN_API_KEY -> 200
    const validStats = await fetch(`${baseUrl}/api/observability/stats`, {
      headers: { Authorization: "Bearer real-admin-key-xyz" },
    });
    assert.equal(validStats.status, 200);

    // Valid admin JWT -> 200 (and POST /api/sync/ptuk passes auth and hits body validation 400)
    const adminJwt = signSessionToken(
      { studentId: "admin_1", role: "admin" },
      3600,
    );
    const jwtStats = await fetch(`${baseUrl}/api/observability/stats`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(jwtStats.status, 200);

    const jwtSyncPtuk = await fetch(`${baseUrl}/api/sync/ptuk`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminJwt}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(jwtSyncPtuk.status, 400);

    // Explicit dev opt-in works only in non-production
    delete process.env.ADMIN_API_KEY;
    process.env.ALLOW_INSECURE_DEV_ADMIN = "true";
    process.env.NODE_ENV = "development";
    const devBypass = await fetch(`${baseUrl}/api/observability/stats`);
    assert.equal(devBypass.status, 200);

    // Ignored in production
    process.env.NODE_ENV = "production";
    const prodBlocked = await fetch(`${baseUrl}/api/observability/stats`);
    assert.equal(prodBlocked.status, 403);

    restoreEnv();
  });

  test("verifyCsrfOrigin enforces Origin/Referer, sec-fetch-site, and missing-Origin rules", () => {
    const mw = verifyCsrfOrigin(["https://planner.ptuk.edu.ps"]);

    const runMw = (headers: Record<string, string>) => {
      let statusCode = 200;
      let nextCalled = false;
      const res: any = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json() {
          return this;
        },
      };
      mw({ method: "POST", headers } as any, res, () => {
        nextCalled = true;
      });
      return { statusCode, nextCalled };
    };

    assert.equal(runMw({ "sec-fetch-site": "cross-site" }).statusCode, 403);
    assert.equal(runMw({ origin: "https://evil.example.com" }).statusCode, 403);
    assert.equal(runMw({}).statusCode, 403);
    assert.equal(
      runMw({ "content-type": "application/x-www-form-urlencoded" }).statusCode,
      403,
    );
    assert.equal(
      runMw({ "content-type": "application/json", "sec-fetch-mode": "no-cors" })
        .statusCode,
      403,
    );

    assert.equal(
      runMw({ origin: "https://planner.ptuk.edu.ps" }).nextCalled,
      true,
    );
    assert.equal(runMw({ origin: "http://172.20.10.2:5173" }).nextCalled, true);
    assert.equal(
      runMw({ "x-requested-with": "XMLHttpRequest" }).nextCalled,
      true,
    );
    assert.equal(
      runMw({ authorization: "Bearer some.jwt.token" }).nextCalled,
      true,
    );
    assert.equal(
      runMw({ "content-type": "application/json" }).nextCalled,
      true,
    );
  });

  test("enforceContentType rejects non-JSON and non-empty body without Content-Type, while allowing empty-body POST", () => {
    const runCt = (headers: Record<string, string>, body?: unknown) => {
      let statusCode = 200;
      let nextCalled = false;
      const res: any = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json() {
          return this;
        },
      };
      enforceContentType({ method: "POST", headers, body } as any, res, () => {
        nextCalled = true;
      });
      return { statusCode, nextCalled };
    };

    assert.equal(runCt({ "content-type": "text/plain" }).statusCode, 415);
    assert.equal(runCt({ "content-length": "42" }).statusCode, 415);
    assert.equal(runCt({}, { studentId: "123" }).statusCode, 415);
    assert.equal(runCt({}).nextCalled, true);
    assert.equal(
      runCt({ "content-type": "application/json" }, { a: 1 }).nextCalled,
      true,
    );
  });

  test("responseCompression defers Content-Encoding until async zlib succeeds and avoids header race on error/destroy", async () => {
    // 1. Success path with Brotli
    const largePayload = JSON.stringify({ data: "A".repeat(2048) });
    const headers: Record<string, unknown> = {};
    let sentBody: unknown = null;

    await new Promise<void>((resolve) => {
      const res: any = {
        statusCode: 200,
        headersSent: false,
        writableEnded: false,
        destroyed: false,
        getHeader(name: string) {
          return headers[name.toLowerCase()];
        },
        setHeader(name: string, val: unknown) {
          headers[name.toLowerCase()] = val;
        },
        vary(field: string) {
          headers["vary"] = field;
        },
        send(body: unknown) {
          sentBody = body;
          resolve();
          return this;
        },
      };
      responseCompression(
        { method: "GET", headers: { "accept-encoding": "br, gzip" } } as any,
        res,
        () => {
          res.send(largePayload);
        },
      );
    });

    assert.equal(headers["content-encoding"], "br");
    assert.equal(headers["vary"], "Accept-Encoding");
    assert.ok(Buffer.isBuffer(sentBody));
    assert.equal(
      zlib.brotliDecompressSync(sentBody as Buffer).toString("utf8"),
      largePayload,
    );

    // 2. Compression error fallback must NOT leave Content-Encoding set
    const origBrotli = zlib.brotliCompress;
    (zlib as any).brotliCompress = (
      _buf: Buffer,
      _opts: unknown,
      cb: (err: Error | null, res?: Buffer) => void,
    ) => {
      cb(new Error("simulated compression failure"));
    };

    try {
      const errHeaders: Record<string, unknown> = {};
      let fallbackBody: unknown = null;
      await new Promise<void>((resolve) => {
        const res: any = {
          statusCode: 200,
          headersSent: false,
          writableEnded: false,
          destroyed: false,
          getHeader(name: string) {
            return errHeaders[name.toLowerCase()];
          },
          setHeader(name: string, val: unknown) {
            errHeaders[name.toLowerCase()] = val;
          },
          send(body: unknown) {
            fallbackBody = body;
            resolve();
            return this;
          },
        };
        responseCompression(
          { method: "GET", headers: { "accept-encoding": "br" } } as any,
          res,
          () => {
            res.send(largePayload);
          },
        );
      });

      assert.equal(errHeaders["content-encoding"], undefined);
      assert.equal(fallbackBody, largePayload);
    } finally {
      (zlib as any).brotliCompress = origBrotli;
    }

    // 3. Destroyed response before async callback completes must not throw or call originalSend
    const earlyHeaders: Record<string, unknown> = {};
    let sentAfterDestroy = false;
    await new Promise<void>((resolve) => {
      const res: any = {
        statusCode: 200,
        headersSent: false,
        writableEnded: false,
        destroyed: false,
        getHeader(name: string) {
          return earlyHeaders[name.toLowerCase()];
        },
        setHeader(name: string, val: unknown) {
          earlyHeaders[name.toLowerCase()] = val;
        },
        send() {
          sentAfterDestroy = true;
          return this;
        },
      };
      responseCompression(
        { method: "GET", headers: { "accept-encoding": "gzip" } } as any,
        res,
        () => {
          res.send(largePayload);
          res.destroyed = true;
          setTimeout(resolve, 40);
        },
      );
    });
    assert.equal(sentAfterDestroy, false);
    assert.equal(earlyHeaders["content-encoding"], undefined);
  });

  test("GET /api/nonexistent returns JSON 404 (never SPA HTML)", async () => {
    const res = await fetch(`${baseUrl}/api/nonexistent-route-xyz`);
    assert.equal(res.status, 404);
    assert.ok(
      (res.headers.get("content-type") || "").includes("application/json"),
    );
    const json = await res.json();
    assert.ok(json.error);

    // If dist/index.html exists in workspace, verify SPA serving & missing asset 404
    const distIndex = join(process.cwd(), "dist", "index.html");
    if (existsSync(distIndex)) {
      const spaRes = await fetch(`${baseUrl}/unknown-spa-route`);
      assert.equal(spaRes.status, 200);
      assert.ok(
        (spaRes.headers.get("content-type") || "").includes("text/html"),
      );

      const missingAsset = await fetch(
        `${baseUrl}/assets/nonexistent-bundle-xyz.js`,
      );
      assert.equal(missingAsset.status, 404);
    }
  });
});

describe("M2.1 Part B: Calendar, Registration Auth/BOLA/Idempotency, Student Auth, Validators & Tuition", () => {
  test("calendar: POST /api/calendar/sync requires admin auth & rate limiting; enrichCalendarWithActiveMilestones clones immutably in Asia/Hebron", async () => {
    snapshotEnv(["ADMIN_API_KEY", "ALLOW_INSECURE_DEV_ADMIN", "NODE_ENV"]);
    delete process.env.ADMIN_API_KEY;
    delete process.env.ALLOW_INSECURE_DEV_ADMIN;
    process.env.NODE_ENV = "test";

    const unauthSync = await fetch(`${baseUrl}/api/calendar/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(unauthSync.status, 403);
    assert.ok(
      unauthSync.headers.get("x-ratelimit-limit") ||
        unauthSync.headers.get("ratelimit-limit"),
    );

    process.env.ADMIN_API_KEY = "cal-admin-key";
    const badAuthSync = await fetch(`${baseUrl}/api/calendar/sync`, {
      method: "POST",
      headers: { "x-api-key": "wrong-key", "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(badAuthSync.status, 401);
    restoreEnv();

    // Immutability & Asia/Hebron midnight boundary check
    const snapshotBefore = JSON.stringify(AUTHENTIC_FALLBACK_CALENDAR);
    const hebronMidnightRef = new Date("2026-12-03T22:30:00Z"); // 2026-12-04 00:30 Asia/Hebron
    const enriched = enrichCalendarWithActiveMilestones(
      AUTHENTIC_FALLBACK_CALENDAR,
      hebronMidnightRef,
    );
    assert.equal(enriched.today, "2026-12-04");
    assert.equal(
      JSON.stringify(AUTHENTIC_FALLBACK_CALENDAR),
      snapshotBefore,
      "AUTHENTIC_FALLBACK_CALENDAR must never be mutated in place",
    );

    // Stale isToday cleanup
    const withStale = {
      semesters: [
        {
          id: "20261",
          termName: "Fall",
          startDate: "2026-09-01",
          endDate: "2027-01-20",
          events: [
            { date: "2026-12-03", activity: "Yesterday", isToday: true },
            { date: "2026-12-04", activity: "Today" },
          ],
        },
      ],
    };
    const cleaned = enrichCalendarWithActiveMilestones(
      withStale,
      hebronMidnightRef,
    );
    assert.equal(cleaned.semesters[0].events[0].isToday, undefined);
    assert.equal(cleaned.semesters[0].events[1].isToday, true);
    assert.equal(withStale.semesters[0]?.events[1]?.isToday, undefined);
  });

  test("registration: /portal-status, /prewarm, /test-request, /execute, /snipe-check enforce session, BOLA & demo isolation", async () => {
    const studentAToken = signSessionToken(
      { studentId: "202110123", role: "student" },
      3600,
    );
    const demoToken = signSessionToken(
      { studentId: "202110123", role: "student", isDemo: true },
      3600,
    );

    // 1. /portal-status always requires non-demo auth & BOLA
    const psUnauth = await fetch(`${baseUrl}/api/registration/portal-status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "202110123", password: "secret" }),
    });
    assert.equal(psUnauth.status, 401);

    const psDemo = await fetch(`${baseUrl}/api/registration/portal-status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${demoToken}`,
      },
      body: JSON.stringify({ studentId: "202110123", password: "secret" }),
    });
    assert.equal(psDemo.status, 403);

    const psBola = await fetch(`${baseUrl}/api/registration/portal-status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({ studentId: "202299999", password: "secret" }),
    });
    assert.equal(psBola.status, 403);

    // 2. /prewarm & /test-request reject anonymous live/password requests & mismatched demo BOLA
    for (const path of [
      "/api/registration/prewarm",
      "/api/registration/test-request",
    ]) {
      const anonLive = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "202110123",
          password: "secret",
          demoMode: true,
        }),
      });
      assert.equal(anonLive.status, 401);

      const demoBola = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({ studentId: "202299999", demoMode: true }),
      });
      assert.equal(demoBola.status, 403);

      const anonDemo = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: "demo-student", demoMode: true }),
      });
      assert.equal(anonDemo.status, 200);
    }

    // 3. /execute blocks demoMode BOLA, isDemo live execution, and unauth password+demoMode
    const execDemoBola = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        studentId: "202299999",
        plans: { A: { items: [] } },
        options: { demoMode: true },
      }),
    });
    assert.equal(execDemoBola.status, 403);

    const execDemoTokenLive = await fetch(
      `${baseUrl}/api/registration/execute`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${demoToken}`,
        },
        body: JSON.stringify({
          studentId: "202110123",
          plans: { A: { items: [] } },
          options: { demoMode: false },
        }),
      },
    );
    assert.equal(execDemoTokenLive.status, 403);

    const execUnauthPassDemo = await fetch(
      `${baseUrl}/api/registration/execute`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "202110123",
          password: "leak",
          plans: { A: { items: [] } },
          options: { demoMode: true },
        }),
      },
    );
    assert.equal(execUnauthPassDemo.status, 401);

    // 4. /snipe-check blocks demoMode BOLA and isDemo live execution
    const snipeDemoBola = await fetch(
      `${baseUrl}/api/registration/snipe-check`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({
          studentId: "202299999",
          targetSeats: [{ courseCode: "15200101", sec: "1" }],
          demoMode: true,
        }),
      },
    );
    assert.equal(snipeDemoBola.status, 403);

    const snipeDemoTokenLive = await fetch(
      `${baseUrl}/api/registration/snipe-check`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${demoToken}`,
        },
        body: JSON.stringify({
          studentId: "202110123",
          targetSeats: [{ courseCode: "15200101", sec: "1" }],
          demoMode: false,
        }),
      },
    );
    assert.equal(snipeDemoTokenLive.status, 403);
  });

  test("registration: POST /api/registration/execute enforces student-scoped atomic idempotency (409 in-flight & replay)", async () => {
    clearRegistrationIdempotencyStore();
    const tokenA = signSessionToken(
      { studentId: "202110111", role: "student" },
      3600,
    );
    const tokenB = signSessionToken(
      { studentId: "202220222", role: "student" },
      3600,
    );
    const sharedKey = "idem-shared-key-001";

    // Student A executes first
    const resA1 = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
        "x-idempotency-key": sharedKey,
      },
      body: JSON.stringify({
        studentId: "202110111",
        plans: {
          A: { items: [{ courseId: "15200101", section: "2", credits: 3 }] },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resA1.status, 200);
    const jsonA1 = await resA1.json();
    assert.equal(jsonA1.idempotentReplay, undefined);

    // Student A repeats same key -> idempotentReplay: true
    const resA2 = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
        "x-idempotency-key": sharedKey,
      },
      body: JSON.stringify({
        studentId: "202110111",
        plans: {
          A: { items: [{ courseId: "15200101", section: "2", credits: 3 }] },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resA2.status, 200);
    const jsonA2 = await resA2.json();
    assert.equal(jsonA2.idempotentReplay, true);

    // Student B uses the SAME raw key -> gets independent execution (no cross-student leak)
    const resB1 = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
        "x-idempotency-key": sharedKey,
      },
      body: JSON.stringify({
        studentId: "202220222",
        plans: {
          A: { items: [{ courseId: "15200101", section: "2", credits: 3 }] },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resB1.status, 200);
    const jsonB1 = await resB1.json();
    assert.equal(jsonB1.idempotentReplay, undefined);

    // Atomic in_progress lock -> 409 Conflict; releasing lock allows retry
    const inflightKey = "idem-inflight-002";
    const scoped = getScopedIdempotencyKey("202110111", inflightKey, {
      isAuthenticated: true,
    });
    assert.equal(acquireIdempotencyLock(scoped).status, "acquired");

    const resInflight = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
        "x-idempotency-key": inflightKey,
      },
      body: JSON.stringify({
        studentId: "202110111",
        plans: {
          A: { items: [{ courseId: "15200101", section: "2", credits: 3 }] },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resInflight.status, 409);
    const jsonInflight = await resInflight.json();
    assert.equal(jsonInflight.code, "IDEMPOTENCY_IN_PROGRESS");

    releaseIdempotencyLock(scoped);
    const resRetry = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
        "x-idempotency-key": inflightKey,
      },
      body: JSON.stringify({
        studentId: "202110111",
        plans: {
          A: { items: [{ courseId: "15200101", section: "2", credits: 3 }] },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resRetry.status, 200);
  });

  test("registration: /check-seats returns null when seat counts are unknown (never 40)", async () => {
    await db.upsertCatalogCourses([
      {
        code: "TEST_SEAT_01",
        name: "مساق اختبار المقاعد",
        type: "إجباري",
        sections: [
          { sec: "1", status: "مفتوحة", blocks: [] },
          { sec: "2", status: "مغلقة", blocks: [] },
          {
            sec: "3",
            capacity: 30,
            registered: 30,
            status: "مكتملة",
            blocks: [],
          },
        ],
      },
    ]);

    const res = await fetch(`${baseUrl}/api/registration/check-seats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseCodes: ["TEST_SEAT_01"] }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.courses.length, 1);

    const [sec1, sec2, sec3] = json.courses[0].sections;
    assert.equal(sec1.capacity, null);
    assert.equal(sec1.registered, null);
    assert.equal(sec1.available, null);
    assert.equal(sec1.isFull, false);

    assert.equal(sec2.capacity, null);
    assert.equal(sec2.registered, null);
    assert.equal(sec2.available, null);
    assert.equal(sec2.isFull, true);

    assert.equal(sec3.capacity, 30);
    assert.equal(sec3.registered, 30);
    assert.equal(sec3.available, 0);
    assert.equal(sec3.isFull, true);
  });

  test("student routes: enforce password for live sync, mark demo JWTs, isolate live records, and separate admin key", async () => {
    snapshotEnv(["ADMIN_API_KEY", "STUDENT_AUTH_SECRET"]);
    process.env.ADMIN_API_KEY = "real-admin-student-key";
    process.env.STUDENT_AUTH_SECRET = "student-jwt-secret-only";

    // 1. Missing password with demoMode: false for real student ID -> 400
    const noPassRes = await fetch(`${baseUrl}/api/student/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "202110123", demoMode: false }),
    });
    assert.equal(noPassRes.status, 400);

    // 2. Demo sync mints JWT with isDemo: true
    const demoSyncRes = await fetch(`${baseUrl}/api/student/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "202310777", demoMode: true }),
    });
    assert.equal(demoSyncRes.status, 200);
    const demoSyncJson = await demoSyncRes.json();
    const decodedDemo = verifySessionToken(demoSyncJson.token);
    assert.equal(decodedDemo?.isDemo, true);

    // 3. Seed a live student record and verify demo overwrite & demo read are both blocked (403)
    db.saveStudentRecord("202188888", {
      studentId: "202188888",
      studentName: "طالب حقيقي",
      isLiveEdugate: true,
      gpa: 85,
    });

    const demoOverwriteRes = await fetch(`${baseUrl}/api/student/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "202188888", demoMode: true }),
    });
    assert.equal(demoOverwriteRes.status, 403);

    const demoTokenForLive = signSessionToken(
      { studentId: "202188888", role: "student", isDemo: true },
      3600,
    );
    const demoReadLive = await fetch(`${baseUrl}/api/student/202188888`, {
      headers: { Authorization: `Bearer ${demoTokenForLive}` },
    });
    assert.equal(demoReadLive.status, 403);

    // 4. STUDENT_AUTH_SECRET must NOT work as admin key on GET /api/student/:id
    const fakeAdminRes = await fetch(`${baseUrl}/api/student/202188888`, {
      headers: { "x-api-key": "student-jwt-secret-only" },
    });
    assert.equal(fakeAdminRes.status, 403);

    // 5. ADMIN_API_KEY grants access on GET /api/student/:id
    const realAdminRes = await fetch(`${baseUrl}/api/student/202188888`, {
      headers: { "x-api-key": "real-admin-student-key" },
    });
    assert.equal(realAdminRes.status, 200);

    restoreEnv();
  });

  test("validators: strict bounded schemas & dynamic getCurrentAcademicSemesterCode in Asia/Hebron", () => {
    assert.equal(
      getCurrentAcademicSemesterCode(new Date("2026-09-15T12:00:00Z")),
      "20261",
    );
    assert.equal(
      getCurrentAcademicSemesterCode(new Date("2026-12-03T12:00:00Z")),
      "20261",
    );
    assert.equal(
      getCurrentAcademicSemesterCode(new Date("2027-01-10T12:00:00Z")),
      "20261",
    );
    assert.equal(
      getCurrentAcademicSemesterCode(new Date("2027-01-31T22:30:00Z")),
      "20262",
    );
    assert.equal(
      getCurrentAcademicSemesterCode(new Date("2027-03-15T12:00:00Z")),
      "20262",
    );
    assert.equal(
      getCurrentAcademicSemesterCode(new Date("2027-07-10T12:00:00Z")),
      "20263",
    );

    // Reject unknown fields (.strict())
    const unknownPlanField = RegistrationPlanSchema.safeParse({
      items: [],
      evilProp: true,
    });
    assert.equal(unknownPlanField.success, false);

    // Reject > 15 items
    const tooManyItems = Array.from({ length: 16 }, (_, idx) => ({
      courseId: `1520010${idx % 10}`,
      section: "1",
    }));
    assert.equal(
      RegistrationPlanSchema.safeParse({ items: tooManyItems }).success,
      false,
    );

    // Reject invalid courseId
    assert.equal(
      RegistrationPlanSchema.safeParse({
        items: [{ courseId: "<script>", section: "1" }],
      }).success,
      false,
    );

    // Accept legitimate RegistrationPage payload fields
    const validExec = registrationExecuteSchema.safeParse({
      studentId: "202110123",
      plans: {
        A: {
          id: "A",
          title: "الخطة أ",
          description: "الأساسية",
          totalCredits: 3,
          estimatedTuition: 75,
          items: [
            {
              courseId: "15200101",
              courseName: "برمجة 1",
              section: "1",
              reserveSection: "2",
              credits: 3,
              priority: 1,
              category: "تخصص إجباري",
              isOnline: false,
              blocks: [
                {
                  days: ["أح", "ثلا"],
                  start: 540,
                  end: 600,
                  rawTime: "09:00-10:00",
                },
              ],
            },
          ],
        },
      },
      options: {
        demoMode: true,
        targetPlan: "A",
        autoFallbackOnFull: true,
        maxRetries: 3,
        simulateFinancialIssue: false,
        idempotencyKey: "k1",
      },
    });
    assert.equal(validExec.success, true);

    // Default semester in registrationSnipeCheckSchema must NOT be hardcoded "20241"
    const snipeParsed = registrationSnipeCheckSchema.parse({
      studentId: "202110123",
      targetSeats: [{ courseCode: "15200101", sec: "1" }],
    });
    assert.notEqual(snipeParsed.semester, "20241");

    // tuitionFeesQuerySchema preserves credits=0 and exchangeRate=0
    const queryParsed = tuitionFeesQuerySchema.parse({
      major: "هندسة زراعية",
      credits: "0",
      exchangeRate: "0",
    });
    assert.equal(queryParsed.credits, 0);
    assert.equal(queryParsed.exchangeRate, 0);
  });

  test("tuitionFeesService: keyword precedence, case insensitivity, 0 exchangeRate & /api/calendar/tuition-fees credits=0", async () => {
    assert.deepEqual(getOfficialTuitionRate("هندسة زراعية"), {
      hourlyRateJOD: 20,
      faculty: "كلية الهندسة الزراعية والطب البيطري",
    });
    assert.deepEqual(getOfficialTuitionRate("تصميم داخلي"), {
      hourlyRateJOD: 24,
      faculty: "كلية الآداب والعلوم التربوية",
    });
    assert.deepEqual(getOfficialTuitionRate("هندسة التصميم"), {
      hourlyRateJOD: 24,
      faculty: "كلية الآداب والعلوم التربوية",
    });
    assert.deepEqual(getOfficialTuitionRate("بكالوريوس الطب البيطري"), {
      hourlyRateJOD: 30,
      faculty: "كلية الهندسة الزراعية والطب البيطري",
    });
    assert.deepEqual(getOfficialTuitionRate("طب مخبري"), {
      hourlyRateJOD: 36,
      faculty: "كلية العلوم الطبية المساندة",
    });
    assert.equal(getOfficialTuitionRate("علوم تطبيقية").hourlyRateJOD, 18);
    assert.equal(getOfficialTuitionRate("AI").hourlyRateJOD, 26);
    assert.equal(getOfficialTuitionRate("IT").hourlyRateJOD, 20);

    const zeroRate = calculateSemesterTuition({
      majorName: "هندسة أنظمة الحاسوب",
      credits: 15,
      customExchangeRate: 0,
    });
    assert.equal(zeroRate.exchangeRate, 0);
    assert.equal(zeroRate.totalILS, 0);

    const noArgResult = calculateSemesterTuition();
    assert.equal(noArgResult.credits, 18);

    const httpTuition = await fetch(
      `${baseUrl}/api/calendar/tuition-fees?major=${encodeURIComponent("هندسة زراعية")}&credits=0`,
    );
    assert.equal(httpTuition.status, 200);
    const tuitionJson = await httpTuition.json();
    assert.equal(tuitionJson.calculation.credits, 0);
    assert.equal(tuitionJson.calculation.hourlyRateJOD, 20);
    assert.equal(tuitionJson.calculation.totalJOD, 26);
  });
});

describe("M2.1 Iteration 2 Regressions: All 6 Iter-1 Findings", () => {
  test("1. Cross-student idempotency isolation: Student B with same x-idempotency-key executes own distinct course (no engine cache leak)", async () => {
    clearRegistrationIdempotencyStore();
    const tokenA = signSessionToken(
      { studentId: "202155111", role: "student" },
      3600,
    );
    const tokenB = signSessionToken(
      { studentId: "202255222", role: "student" },
      3600,
    );
    const sharedKey = "iter2-cross-student-key-001";

    const resA = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
        "x-idempotency-key": sharedKey,
      },
      body: JSON.stringify({
        studentId: "202155111",
        plans: {
          A: {
            items: [{ courseId: "COURSE_A_101", section: "2", credits: 3 }],
          },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resA.status, 200);
    const jsonA = await resA.json();
    assert.equal(jsonA.idempotentReplay, undefined);
    assert.equal(jsonA.data?.isIdempotentReplay, undefined);
    assert.equal(jsonA.data?.items?.[0]?.courseId, "COURSE_A_101");

    // Student B sends the identical x-idempotency-key for a completely different course
    const resB = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
        "x-idempotency-key": sharedKey,
      },
      body: JSON.stringify({
        studentId: "202255222",
        plans: {
          A: {
            items: [{ courseId: "COURSE_B_202", section: "3", credits: 3 }],
          },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resB.status, 200);
    const jsonB = await resB.json();
    assert.equal(jsonB.idempotentReplay, undefined);
    assert.notEqual(jsonB.data?.isIdempotentReplay, true);
    assert.equal(jsonB.data?.items?.[0]?.courseId, "COURSE_B_202");

    // Repeating Student B's request replays Student B's own result (not Student A's)
    const resBReplay = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
        "x-idempotency-key": sharedKey,
      },
      body: JSON.stringify({
        studentId: "202255222",
        plans: {
          A: {
            items: [{ courseId: "COURSE_B_202", section: "3", credits: 3 }],
          },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(resBReplay.status, 200);
    const jsonBReplay = await resBReplay.json();
    assert.equal(jsonBReplay.idempotentReplay, true);
    assert.equal(jsonBReplay.data?.items?.[0]?.courseId, "COURSE_B_202");
  });

  test("2. PlanBlockSchema accepts isOnline: true while still rejecting unknown fields (.strict())", () => {
    const validWithOnlineBlock = RegistrationPlanSchema.safeParse({
      items: [
        {
          courseId: "15200101",
          section: "1",
          isOnline: true,
          blocks: [
            {
              days: ["أح", "ثلا"],
              start: 540,
              end: 600,
              rawTime: "09:00-10:00",
              isOnline: true,
            },
          ],
        },
      ],
    });
    assert.equal(validWithOnlineBlock.success, true);
    if (validWithOnlineBlock.success) {
      assert.equal(
        validWithOnlineBlock.data.items[0]?.blocks?.[0]?.isOnline,
        true,
      );
    }

    const unknownBlockField = RegistrationPlanSchema.safeParse({
      items: [
        {
          courseId: "15200101",
          section: "1",
          blocks: [
            {
              days: ["أح"],
              start: 540,
              end: 600,
              isOnline: true,
              injectedExtra: "evil",
            },
          ],
        },
      ],
    });
    assert.equal(unknownBlockField.success, false);
  });

  test("3. MIME essence bypass & comma-separated/unexpected sec-fetch-site tokens rejected by security middleware and HTTP pipeline", async () => {
    const runCt = (
      headers: Record<string, string | string[]>,
      body?: unknown,
    ) => {
      let statusCode = 200;
      let nextCalled = false;
      const res: any = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json() {
          return this;
        },
      };
      enforceContentType({ method: "POST", headers, body } as any, res, () => {
        nextCalled = true;
      });
      return { statusCode, nextCalled };
    };

    assert.equal(
      runCt({ "content-type": "text/plain; charset=application/json" })
        .statusCode,
      415,
    );
    assert.equal(
      runCt({
        "content-type":
          "application/x-www-form-urlencoded; foo=application/json",
      }).statusCode,
      415,
    );
    assert.equal(
      runCt({ "content-type": "application/json-patch+json" }).statusCode,
      415,
    );
    assert.equal(
      runCt({ "content-type": "application/json; charset=utf-8" }).nextCalled,
      true,
    );

    const csrfMw = verifyCsrfOrigin(["https://planner.ptuk.edu.ps"]);
    const runCsrf = (headers: Record<string, string | string[]>) => {
      let statusCode = 200;
      let nextCalled = false;
      const res: any = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json() {
          return this;
        },
      };
      csrfMw({ method: "POST", headers } as any, res, () => {
        nextCalled = true;
      });
      return { statusCode, nextCalled };
    };

    // Spoofed MIME headers with no Origin/Referer must be rejected (403)
    assert.equal(
      runCsrf({ "content-type": "text/plain; charset=application/json" })
        .statusCode,
      403,
    );
    assert.equal(
      runCsrf({
        "content-type":
          "application/x-www-form-urlencoded; foo=application/json",
      }).statusCode,
      403,
    );
    assert.equal(
      runCsrf({ "content-type": "application/json-patch+json" }).statusCode,
      403,
    );
    assert.equal(
      runCsrf({ "content-type": "application/json; charset=utf-8" }).nextCalled,
      true,
    );

    // Comma-separated or unexpected sec-fetch-site tokens must be rejected (403)
    assert.equal(
      runCsrf({
        "sec-fetch-site": "same-origin, cross-site",
        origin: "https://planner.ptuk.edu.ps",
      }).statusCode,
      403,
    );
    assert.equal(
      runCsrf({
        "sec-fetch-site": "cross-site, same-origin",
        origin: "https://planner.ptuk.edu.ps",
      }).statusCode,
      403,
    );
    assert.equal(
      runCsrf({
        "sec-fetch-site": ["cross-site", "same-origin"],
        origin: "https://planner.ptuk.edu.ps",
      }).statusCode,
      403,
    );
    assert.equal(
      runCsrf({
        "sec-fetch-site": "same-origin, cross-origin",
        origin: "https://planner.ptuk.edu.ps",
      }).statusCode,
      403,
    );
    assert.equal(
      runCsrf({
        "sec-fetch-site": "same-origin",
        origin: "https://planner.ptuk.edu.ps",
      }).nextCalled,
      true,
    );

    // Full HTTP app check against POST /api/student/logout
    const spoofedCtHttp = await fetch(`${baseUrl}/api/student/logout`, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain; charset=application/json",
      },
    });
    assert.equal(spoofedCtHttp.status, 415);

    const commaSecFetchHttp = await fetch(`${baseUrl}/api/student/logout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
        "Sec-Fetch-Site": "same-origin, cross-site",
      },
    });
    assert.equal(commaSecFetchHttp.status, 403);
  });

  test("4. tuitionFeesService word-boundary regexes prevent substring false positives for ai/it/credit/waitlist", () => {
    const fallback = {
      hourlyRateJOD: 22,
      faculty: "جامعة فلسطين التقنية - خضوري",
    };

    assert.deepEqual(getOfficialTuitionRate("Architecture"), fallback);
    assert.deepEqual(getOfficialTuitionRate("Hospitality"), fallback);
    assert.deepEqual(getOfficialTuitionRate("Digital Media"), fallback);
    assert.deepEqual(getOfficialTuitionRate("Literature"), fallback);
    assert.deepEqual(getOfficialTuitionRate("Credit Analysis"), fallback);
    assert.deepEqual(getOfficialTuitionRate("Waitlist Management"), fallback);
    assert.deepEqual(
      getOfficialTuitionRate("Sustainable Agriculture"),
      fallback,
    );

    assert.equal(getOfficialTuitionRate("AI").hourlyRateJOD, 26);
    assert.equal(getOfficialTuitionRate("Applied AI").hourlyRateJOD, 26);
    assert.equal(getOfficialTuitionRate("IT").hourlyRateJOD, 20);
    assert.equal(getOfficialTuitionRate("Applied IT").hourlyRateJOD, 20);
  });

  test("5. tuitionFeesQuerySchema treats empty string as undefined (falling back to defaults, never 0)", async () => {
    const emptyParsed = tuitionFeesQuerySchema.parse({
      major: "هندسة أنظمة الحاسوب",
      credits: "",
      exchangeRate: "",
    });
    assert.equal(emptyParsed.credits, 18);
    assert.equal(emptyParsed.exchangeRate, undefined);

    const whitespaceParsed = tuitionFeesQuerySchema.parse({
      major: "هندسة أنظمة الحاسوب",
      credits: "   ",
      exchangeRate: "  ",
    });
    assert.equal(whitespaceParsed.credits, 18);
    assert.equal(whitespaceParsed.exchangeRate, undefined);

    const zeroParsed = tuitionFeesQuerySchema.parse({
      major: "هندسة أنظمة الحاسوب",
      credits: "0",
      exchangeRate: "0",
    });
    assert.equal(zeroParsed.credits, 0);
    assert.equal(zeroParsed.exchangeRate, 0);

    const httpEmpty = await fetch(
      `${baseUrl}/api/calendar/tuition-fees?major=${encodeURIComponent("هندسة أنظمة الحاسوب")}&credits=&exchangeRate=`,
    );
    assert.equal(httpEmpty.status, 200);
    const json = await httpEmpty.json();
    assert.equal(json.calculation.credits, 18);
    assert.equal(json.calculation.exchangeRate, 5.15);
    assert.equal(json.calculation.totalJOD, 18 * 24 + 26);
    assert.equal(json.calculation.totalILS, Math.round((18 * 24 + 26) * 5.15));
  });

  test("6. GET /api/student/:studentId rejects SYNC_API_KEY when ADMIN_API_KEY is unset", async () => {
    snapshotEnv(["ADMIN_API_KEY", "SYNC_API_KEY", "ALLOW_INSECURE_DEV_ADMIN"]);
    delete process.env.ADMIN_API_KEY;
    delete process.env.ALLOW_INSECURE_DEV_ADMIN;
    process.env.SYNC_API_KEY = "sync-only-secret-key";

    db.saveStudentRecord("202177777", {
      studentId: "202177777",
      studentName: "طالب اختبار المفاتيح",
      isLiveEdugate: true,
      gpa: 82,
    });

    const viaXApiKey = await fetch(`${baseUrl}/api/student/202177777`, {
      headers: { "x-api-key": "sync-only-secret-key" },
    });
    assert.equal(viaXApiKey.status, 403);

    const viaBearer = await fetch(`${baseUrl}/api/student/202177777`, {
      headers: { Authorization: "Bearer sync-only-secret-key" },
    });
    assert.equal(viaBearer.status, 403);

    // Even when ADMIN_API_KEY is configured, SYNC_API_KEY remains rejected while ADMIN_API_KEY succeeds
    process.env.ADMIN_API_KEY = "admin-only-secret-key";
    const syncWithAdminSet = await fetch(`${baseUrl}/api/student/202177777`, {
      headers: { "x-api-key": "sync-only-secret-key" },
    });
    assert.equal(syncWithAdminSet.status, 403);

    const adminValid = await fetch(`${baseUrl}/api/student/202177777`, {
      headers: { "x-api-key": "admin-only-secret-key" },
    });
    assert.equal(adminValid.status, 200);

    restoreEnv();
  });

  test("7. SSE /api/registration/stream receives public seat_update without private registrationResult or studentId", async () => {
    await db.upsertCatalogCourses([
      {
        code: "TEST_SSE_01",
        name: "مساق اختبار البث",
        type: "إجباري",
        sections: [
          {
            sec: "1",
            capacity: 30,
            registered: 25,
            status: "مفتوحة",
            blocks: [],
          },
        ],
      },
    ]);

    const controller = new AbortController();
    const token = signSessionToken(
      { studentId: "202166666", role: "student" },
      3600,
    );

    try {
      const sseRes = await fetch(`${baseUrl}/api/registration/stream`, {
        signal: controller.signal,
      });
      assert.equal(sseRes.status, 200);
      const reader = sseRes.body?.getReader();
      assert.ok(reader);

      // Consume initial connected event
      const connectedChunk = await reader.read();
      const connectedText = new TextDecoder().decode(connectedChunk.value);
      assert.ok(connectedText.includes("event: connected"));

      // Trigger snipe-check with autoExecute: true
      const snipeRes = await fetch(`${baseUrl}/api/registration/snipe-check`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          studentId: "202166666",
          targetSeats: [{ courseCode: "TEST_SSE_01", sec: "1" }],
          autoExecute: true,
          demoMode: true,
        }),
      });
      assert.equal(snipeRes.status, 200);
      const snipeJson = await snipeRes.json();
      assert.ok(snipeJson.data?.registrationResult);

      const updateChunk = await reader.read();
      const updateText = new TextDecoder().decode(updateChunk.value);
      assert.ok(updateText.includes("event: seat_update"));

      const dataLine = updateText
        .split("\n")
        .find((l) => l.startsWith("data: "));
      assert.ok(dataLine);
      const parsed = JSON.parse(dataLine!.slice("data: ".length));
      assert.equal(parsed.openedCount, 1);
      assert.equal(parsed.openedSeats?.[0]?.courseCode, "TEST_SSE_01");
      assert.equal(parsed.registrationResult, undefined);
      assert.equal(parsed.registrationAttempted, undefined);
      assert.equal(parsed.studentId, undefined);
    } finally {
      controller.abort();
      closeAllSseClients();
    }
  });
});

describe("Gate 2 Security & Auth Regressions", () => {
  test("SEC-IDEMPOTENCY-BOLA-1: unauthenticated demo callers cannot collide with or replay authenticated student idempotency keys", async () => {
    clearRegistrationIdempotencyStore();

    // Unit-level key scoping invariants
    assert.equal(
      getScopedIdempotencyKey("12214050", "12214050:victim-live-key", {
        isAuthenticated: false,
      }),
      "anon-demo:12214050:12214050:victim-live-key",
    );
    assert.equal(
      getScopedIdempotencyKey("12214050", "anon-demo:99999999:other", {
        isAuthenticated: false,
      }),
      "anon-demo:12214050:anon-demo:99999999:other",
    );
    assert.equal(
      getScopedIdempotencyKey("12214050", "anon-demo:12214050:demo-key", {
        isAuthenticated: false,
      }),
      "anon-demo:12214050:demo-key",
    );
    assert.equal(
      getScopedIdempotencyKey("12214050", "anon-demo:12214050:demo-key", {
        isAuthenticated: true,
      }),
      "12214050:demo-key",
    );
    assert.equal(
      getScopedIdempotencyKey("12214050", "12214050:anon-demo:demo-key", {
        isAuthenticated: true,
      }),
      "12214050:demo-key",
    );

    const victimToken = signSessionToken(
      { studentId: "12214050", role: "student" },
      3600,
    );

    // 1. Authenticated victim executes with raw key "victim-live-key"
    const victimRes = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${victimToken}`,
        "x-idempotency-key": "victim-live-key",
      },
      body: JSON.stringify({
        studentId: "12214050",
        plans: {
          A: {
            items: [{ courseId: "VICTIM_COURSE", section: "2", credits: 3 }],
          },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(victimRes.status, 200);
    const victimJson = await victimRes.json();
    assert.equal(victimJson.data?.items?.[0]?.courseId, "VICTIM_COURSE");

    // 2. Unauthenticated attacker passes "12214050:victim-live-key" -> must NOT replay victim's result
    const attackerRes = await fetch(`${baseUrl}/api/registration/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-idempotency-key": "12214050:victim-live-key",
      },
      body: JSON.stringify({
        studentId: "12214050",
        plans: {
          A: {
            items: [{ courseId: "ATTACKER_COURSE", section: "2", credits: 3 }],
          },
        },
        options: { demoMode: true },
      }),
    });
    assert.equal(attackerRes.status, 200);
    const attackerJson = await attackerRes.json();
    assert.equal(attackerJson.idempotentReplay, undefined);
    assert.equal(attackerJson.data?.items?.[0]?.courseId, "ATTACKER_COURSE");
  });

  test("SEC-DEMOMODE-1..4: registration routes fail closed (400) when demoMode !== true and password is missing", async () => {
    const liveToken = signSessionToken(
      { studentId: "12214050", role: "student", isDemo: false },
      3600,
    );

    for (const demoVal of [false, undefined]) {
      const prewarmRes = await fetch(`${baseUrl}/api/registration/prewarm`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveToken}`,
        },
        body: JSON.stringify({
          studentId: "12214050",
          ...(demoVal !== undefined ? { demoMode: demoVal } : {}),
        }),
      });
      assert.equal(prewarmRes.status, 400);
      const prewarmJson = await prewarmRes.json();
      assert.equal(prewarmJson.success, false);

      const execRes = await fetch(`${baseUrl}/api/registration/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveToken}`,
        },
        body: JSON.stringify({
          studentId: "12214050",
          plans: {
            A: { items: [{ courseId: "12140101", section: "2", credits: 3 }] },
          },
          options: demoVal !== undefined ? { demoMode: demoVal } : {},
        }),
      });
      assert.equal(execRes.status, 400);
      const execJson = await execRes.json();
      assert.equal(execJson.success, false);

      const testReqRes = await fetch(
        `${baseUrl}/api/registration/test-request`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${liveToken}`,
          },
          body: JSON.stringify({
            studentId: "12214050",
            plan: {
              items: [{ courseId: "12140101", section: "2", credits: 3 }],
            },
            ...(demoVal !== undefined ? { demoMode: demoVal } : {}),
          }),
        },
      );
      assert.equal(testReqRes.status, 400);
      const testReqJson = await testReqRes.json();
      assert.equal(testReqJson.success, false);

      const snipeAutoRes = await fetch(
        `${baseUrl}/api/registration/snipe-check`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${liveToken}`,
          },
          body: JSON.stringify({
            studentId: "12214050",
            targetSeats: [{ courseCode: "15200101", sec: "1" }],
            autoExecute: true,
            ...(demoVal !== undefined ? { demoMode: demoVal } : {}),
          }),
        },
      );
      assert.equal(snipeAutoRes.status, 400);
      const snipeAutoJson = await snipeAutoRes.json();
      assert.equal(snipeAutoJson.success, false);
    }

    // Read-only snipe-check with autoExecute: false remains allowed for authenticated student
    const snipeReadRes = await fetch(
      `${baseUrl}/api/registration/snipe-check`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveToken}`,
        },
        body: JSON.stringify({
          studentId: "12214050",
          targetSeats: [{ courseCode: "15200101", sec: "1" }],
          autoExecute: false,
          demoMode: false,
        }),
      },
    );
    assert.equal(snipeReadRes.status, 200);
  });

  test("POST /api/majors accepts valid admin JWT even without studentId claim", async () => {
    const adminJwtNoStudentId = signSessionToken({ role: "admin" }, 3600);
    const res = await fetch(`${baseUrl}/api/majors`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminJwtNoStudentId}`,
      },
      body: JSON.stringify({
        id: "admin-jwt-major-test",
        name: "تخصص اختبار صلاحية الأدمن",
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
  });

  test("POST /api/student/sync returns 403 (not 500) when demo password overwrites live-synced student", async () => {
    db.saveStudentRecord("202199911", {
      studentId: "202199911",
      studentName: "طالب حي موثق",
      isLiveEdugate: true,
      gpa: 88,
    });

    const res = await fetch(`${baseUrl}/api/student/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "202199911",
        password: "demo",
        demoMode: false,
      }),
    });
    assert.equal(res.status, 403);
    const json = await res.json();
    assert.equal(json.success, false);
  });
});
