import express from "express";
import {
  prewarmSession,
  executeRegistrationBatch,
  testRegistrationRequest,
  checkOnlineRegistrationStatus,
} from "../services/registrationEngine.js";
import { getCourses } from "../db.js";
import { authenticateStudentSession } from "../middleware/security.js";
import { maskStudentId } from "../services/securityVault.js";
import {
  validateBody,
  getCurrentAcademicSemesterCode,
  registrationPrewarmSchema,
  registrationPortalStatusSchema,
  registrationExecuteSchema,
  registrationTestRequestSchema,
  registrationCheckSeatsSchema,
  registrationSnipeCheckSchema,
} from "../validators.js";
import { snipeAndRegister } from "../services/seatSniperService.js";
import {
  IDEMPOTENCY_TTL_MS,
  clearRegistrationIdempotencyStore,
  getScopedIdempotencyKey,
  getIdempotencyEntry,
  acquireIdempotencyLock,
  completeIdempotencyLock,
  releaseIdempotencyLock,
} from "../services/registration/idempotencyStore.js";

export {
  IDEMPOTENCY_TTL_MS,
  clearRegistrationIdempotencyStore,
  getScopedIdempotencyKey,
  getIdempotencyEntry,
  acquireIdempotencyLock,
  completeIdempotencyLock,
  releaseIdempotencyLock,
};

const router = express.Router();

/**
 * Shared authentication, BOLA, and demo-isolation guard for registration routes.
 */
function authorizeRegistrationAccess(
  req,
  res,
  targetStudentId,
  {
    allowDemo = false,
    demoMode = false,
    hasPassword = false,
    requirePasswordForLive = true,
    bolaMessage,
  } = {},
) {
  const isDemoSimulation = allowDemo && demoMode === true && !hasPassword;

  if (!req.studentSession) {
    if (isDemoSimulation) {
      return { authorized: true, effectiveDemoMode: true };
    }
    res.status(401).json({
      error:
        "طلب غير مصرح به: يجب تسجيل الدخول وتوفير رمز الجلسة لتنفيذ التسجيل.",
    });
    return { authorized: false };
  }

  // Authenticated session: ALWAYS enforce BOLA even when demoMode is true
  const sessionStudentId = req.studentSession.studentId;
  const actualStudentId = req.studentSession.actualStudentId;
  const isSelf =
    sessionStudentId === targetStudentId || actualStudentId === targetStudentId;

  if (!isSelf && req.studentSession.role !== "admin") {
    res.status(403).json({
      error:
        bolaMessage ||
        "طلب مرفوض: غير مصرح لك بتنفيذ عملية تسجيل لطالب آخر (BOLA Violation).",
    });
    return { authorized: false };
  }

  // Demo session tokens are strictly confined to passwordless simulation mode
  if (req.studentSession.isDemo && !isDemoSimulation) {
    res.status(403).json({
      error:
        "طلب مرفوض: جلسات المعاينة التجريبية لا تسمح بالاتصال المباشر ببوابة الجامعة.",
    });
    return { authorized: false };
  }

  const effectiveDemoMode =
    isDemoSimulation || Boolean(req.studentSession.isDemo);

  if (requirePasswordForLive && effectiveDemoMode !== true && !hasPassword) {
    res.status(400).json({
      success: false,
      error:
        "كلمة المرور مطلوبة للتنفيذ الحي عبر البوابة، أو يجب تفعيل وضع المحاكاة (demoMode: true).",
    });
    return { authorized: false };
  }

  return {
    authorized: true,
    effectiveDemoMode,
  };
}

// Active Server-Sent Events (SSE) subscriber connections
const activeSseClients = new Set();

/**
 * Broadcasts real-time events to all connected clients (e.g. seat openings, registration results)
 */
export function broadcastRegistrationEvent(eventType, payload = {}) {
  const sanitizedPayload =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? { ...payload }
      : payload;
  if (sanitizedPayload && typeof sanitizedPayload === "object") {
    delete sanitizedPayload.registrationResult;
    delete sanitizedPayload.password;
    delete sanitizedPayload.token;
    delete sanitizedPayload.authHash;
    delete sanitizedPayload.studentRecord;
  }
  const message = `event: ${eventType}\ndata: ${JSON.stringify(sanitizedPayload)}\n\n`;
  for (const client of activeSseClients) {
    try {
      client.write(message);
    } catch {
      activeSseClients.delete(client);
    }
  }
}

/**
 * Gracefully terminates all active SSE connections during server shutdown or deployment.
 */
export function closeAllSseClients() {
  for (const client of activeSseClients) {
    try {
      client.write(
        'event: shutdown\ndata: {"message":"Server gracefully closing connection"}\n\n',
      );
      client.end();
    } catch {}
  }
  activeSseClients.clear();
}

/**
 * GET /api/registration/stream
 * Real-time SSE channel for seat sniping, section status changes, and registration status.
 */
router.get("/stream", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  const initialPayload = {
    status: "connected",
    connectedClients: activeSseClients.size + 1,
    timestamp: new Date().toISOString(),
  };
  res.write(`event: connected\ndata: ${JSON.stringify(initialPayload)}\n\n`);

  activeSseClients.add(res);

  // Keep-alive heartbeat every 20 seconds
  const heartbeatTimer = setInterval(() => {
    try {
      res.write(":ping\n\n");
    } catch {
      clearInterval(heartbeatTimer);
      activeSseClients.delete(res);
    }
  }, 20000);

  req.on("close", () => {
    clearInterval(heartbeatTimer);
    activeSseClients.delete(res);
  });
});

/**
 * POST /api/registration/prewarm
 * Warm up session cookies and check university registration gateway latency.
 */
router.post(
  "/prewarm",
  authenticateStudentSession,
  validateBody(registrationPrewarmSchema),
  async (req, res) => {
    const { studentId, password, demoMode } = req.body;
    const cleanId = studentId;
    const cleanPass =
      typeof password === "string" && password.trim()
        ? password.trim()
        : undefined;

    const auth = authorizeRegistrationAccess(req, res, cleanId, {
      allowDemo: true,
      demoMode: demoMode === true,
      hasPassword: Boolean(cleanPass),
    });
    if (!auth.authorized) return;

    try {
      const result = await prewarmSession({
        studentId: cleanId,
        password: auth.effectiveDemoMode ? undefined : cleanPass,
        demoMode: auth.effectiveDemoMode,
      });
      return res.json(result);
    } catch (err) {
      console.error(
        "Prewarm session error",
        maskStudentId(cleanId),
        err?.name || "PrewarmError",
      );
      const status =
        err?.statusCode === 400 || err?.statusCode === 401
          ? err.statusCode
          : 500;
      return res.status(status).json({
        success: false,
        error:
          status === 500
            ? "فشل فحص جاهزية بوابة التسجيل."
            : err.message || "فشل فحص جاهزية بوابة التسجيل.",
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { message: err.message }),
      });
    }
  },
);

/**
 * POST /api/registration/portal-status
 * Inspects real-time availability of https://edugate.ptuk.edu.ps/student/onlineRegistration
 */
router.post(
  "/portal-status",
  authenticateStudentSession,
  validateBody(registrationPortalStatusSchema),
  async (req, res) => {
    const { studentId, password } = req.body;
    const cleanId = studentId;
    const cleanPass =
      typeof password === "string" && password.trim()
        ? password.trim()
        : undefined;

    const auth = authorizeRegistrationAccess(req, res, cleanId, {
      allowDemo: false,
      demoMode: false,
      hasPassword: Boolean(cleanPass),
    });
    if (!auth.authorized) return;

    try {
      const result = await checkOnlineRegistrationStatus(cleanId, cleanPass);
      return res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      console.error(
        "Portal status check error",
        maskStudentId(cleanId),
        err?.name || "PortalStatusError",
      );
      return res.status(500).json({
        success: false,
        error: "فشل التحقق من حالة بوابة التسجيل.",
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { message: err.message }),
      });
    }
  },
);

/**
 * POST /api/registration/execute
 * Execute prioritized fast registration batch with automatic plan cascading (A -> B -> C).
 * Protected against Broken Object Level Authorization (OWASP API1:2023 BOLA / IDOR)
 * and concurrent duplicate submissions via atomic student-scoped idempotency locking.
 */
router.post(
  "/execute",
  authenticateStudentSession,
  validateBody(registrationExecuteSchema),
  async (req, res) => {
    const {
      studentId,
      password,
      plans,
      semester,
      options = {},
      idempotencyKey: bodyKey,
    } = req.body;

    const cleanId = studentId;
    const cleanPass =
      typeof password === "string" && password.trim()
        ? password.trim()
        : undefined;

    const auth = authorizeRegistrationAccess(req, res, cleanId, {
      allowDemo: true,
      demoMode: options?.demoMode === true,
      hasPassword: Boolean(cleanPass),
    });
    if (!auth.authorized) return;

    const rawIdempotencyKey =
      req.headers["x-idempotency-key"] || bodyKey || options?.idempotencyKey;
    const idempotencyKey =
      typeof rawIdempotencyKey === "string" ? rawIdempotencyKey.trim() : "";

    let scopedKey = null;
    if (idempotencyKey) {
      scopedKey = getScopedIdempotencyKey(cleanId, idempotencyKey, {
        isAuthenticated: Boolean(req.studentSession),
      });
      if (scopedKey) {
        const lockResult = acquireIdempotencyLock(scopedKey);
        if (lockResult.status === "completed") {
          return res.json({
            success: true,
            data: lockResult.data,
            idempotentReplay: true,
          });
        }
        if (lockResult.status === "in_progress") {
          return res.status(409).json({
            success: false,
            code: "IDEMPOTENCY_IN_PROGRESS",
            error: "عملية التسجيل مطابقة قيد التنفيذ بالفعل، يرجى الانتظار.",
          });
        }
      }
    }

    try {
      const effectiveSemester =
        semester || options.semester || getCurrentAcademicSemesterCode();
      const effectivePassword = auth.effectiveDemoMode ? undefined : cleanPass;

      const summary = await executeRegistrationBatch({
        studentId: cleanId,
        password: effectivePassword,
        plans,
        semester: effectiveSemester,
        idempotencyKey: scopedKey || undefined,
        options: {
          ...options,
          demoMode: auth.effectiveDemoMode,
          semester: effectiveSemester,
          idempotencyKey: scopedKey || undefined,
          idempotencyLockHeld: Boolean(scopedKey),
        },
      });

      if (scopedKey) {
        completeIdempotencyLock(scopedKey, summary);
      }

      return res.json({
        success: true,
        data: summary,
      });
    } catch (err) {
      if (scopedKey) {
        releaseIdempotencyLock(scopedKey);
      }
      console.error(
        "Registration batch execution error",
        maskStudentId(cleanId),
        err?.name || "ExecutionError",
      );
      const status =
        err?.statusCode === 400 || err?.statusCode === 401
          ? err.statusCode
          : err?.code === "IDEMPOTENCY_IN_PROGRESS"
            ? 409
            : 500;
      return res.status(status).json({
        success: false,
        error:
          status === 500
            ? "حدث خطأ أثناء معالجة طلب التسجيل."
            : err.message || "حدث خطأ أثناء معالجة طلب التسجيل.",
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { message: err.message }),
      });
    }
  },
);

/**
 * POST /api/registration/test-request
 * Dry run test to inspect the exact HTTP request payload sent to the university portal.
 */
router.post(
  "/test-request",
  authenticateStudentSession,
  validateBody(registrationTestRequestSchema),
  async (req, res) => {
    const { studentId, password, plan, demoMode, semester } = req.body;
    const cleanId = studentId;
    const cleanPass =
      typeof password === "string" && password.trim()
        ? password.trim()
        : undefined;

    const auth = authorizeRegistrationAccess(req, res, cleanId, {
      allowDemo: true,
      demoMode: demoMode === true,
      hasPassword: Boolean(cleanPass),
    });
    if (!auth.authorized) return;

    try {
      const result = await testRegistrationRequest({
        studentId: cleanId,
        password: auth.effectiveDemoMode ? undefined : cleanPass,
        plan: plan || { items: [] },
        demoMode: auth.effectiveDemoMode,
        semester: semester || getCurrentAcademicSemesterCode(),
      });

      return res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      console.error(
        "Test registration request error",
        maskStudentId(cleanId),
        err?.name || "TestRequestError",
      );
      const status =
        err?.statusCode === 400 || err?.statusCode === 401
          ? err.statusCode
          : 500;
      return res.status(status).json({
        success: false,
        error:
          status === 500
            ? "فشل التحقق من الطلب التجريبي."
            : err.message || "فشل التحقق من الطلب التجريبي.",
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { message: err.message }),
      });
    }
  },
);

/**
 * POST /api/registration/check-seats
 * Quickly check seats availability for specified sections without fabricating unknown capacity numbers.
 */
router.post(
  "/check-seats",
  validateBody(registrationCheckSeatsSchema),
  async (req, res) => {
    try {
      const { courseCodes = [] } = req.body;
      if (!Array.isArray(courseCodes) || courseCodes.length === 0) {
        return res.json({ courses: [] });
      }

      const courses = await getCourses({ codes: courseCodes });
      const formatted = courses.map((c) => ({
        code: c.code,
        name: c.name,
        sections: (c.sections || []).map((s) => {
          const hasCapacity =
            typeof s.capacity === "number" &&
            Number.isFinite(s.capacity) &&
            s.capacity >= 0;
          const hasRegistered =
            typeof s.registered === "number" &&
            Number.isFinite(s.registered) &&
            s.registered >= 0;

          const capacity = hasCapacity ? s.capacity : null;
          const registered = hasRegistered ? s.registered : null;
          const available =
            hasCapacity && hasRegistered
              ? Math.max(0, capacity - registered)
              : null;

          const statusText = String(s.status || "")
            .trim()
            .toLowerCase();
          const markedClosed =
            statusText.includes("مغلق") ||
            statusText.includes("ممتلئ") ||
            statusText.includes("مكتمل") ||
            statusText.includes("closed") ||
            statusText.includes("full");

          const isFull =
            markedClosed || (available !== null && available === 0);

          return {
            sec: s.sec,
            capacity,
            registered,
            available,
            isFull,
          };
        }),
      }));

      return res.json({ courses: formatted });
    } catch (err) {
      console.error("Check seats error:", err?.name || "CheckSeatsError");
      return res.status(500).json({ error: "فشل التحقق من سعة الشعب." });
    }
  },
);

/**
 * POST /api/registration/snipe-check
 * Inspects target closed sections, identifies vacancies, and triggers instant registration if autoExecute is enabled.
 */
router.post(
  "/snipe-check",
  authenticateStudentSession,
  validateBody(registrationSnipeCheckSchema),
  async (req, res) => {
    const {
      studentId,
      password,
      targetSeats,
      autoExecute,
      plan,
      semester,
      demoMode,
    } = req.body;
    const cleanPass =
      typeof password === "string" && password.trim()
        ? password.trim()
        : undefined;

    const auth = authorizeRegistrationAccess(req, res, studentId, {
      allowDemo: true,
      demoMode: demoMode === true,
      hasPassword: Boolean(cleanPass),
      requirePasswordForLive: Boolean(autoExecute),
      bolaMessage:
        "طلب مرفوض: غير مصرح لك بمراقبة مقاعد لحساب طالب آخر (BOLA Violation).",
    });
    if (!auth.authorized) return;

    try {
      const outcome = await snipeAndRegister({
        studentId,
        password: auth.effectiveDemoMode ? undefined : cleanPass,
        targetSeats,
        autoExecute: Boolean(autoExecute),
        plan,
        semester: semester || getCurrentAcademicSemesterCode(),
        demoMode: auth.effectiveDemoMode,
      });

      if (outcome && outcome.openedCount > 0) {
        broadcastRegistrationEvent("seat_update", {
          openedCount: outcome.openedCount,
          openedSeats: (outcome.openedSeats || []).map((seat) => ({
            courseCode: seat.courseCode,
            sec: seat.sec,
            courseName: seat.courseName,
            capacity: seat.capacity,
            registered: seat.registered,
            available: seat.available,
            isFull: seat.isFull,
            statusText: seat.statusText,
          })),
          timestamp: new Date().toISOString(),
        });
      }

      return res.json({
        success: true,
        data: outcome,
      });
    } catch (err) {
      console.error(
        "Seat sniper check error",
        maskStudentId(studentId),
        err?.name || "SnipeCheckError",
      );
      const status =
        err?.statusCode === 400 || err?.statusCode === 401
          ? err.statusCode
          : 500;
      return res.status(status).json({
        success: false,
        error:
          status === 500
            ? "فشل التحقق من توفر المقاعد للقناص."
            : err.message || "فشل التحقق من توفر المقاعد للقناص.",
        ...(process.env.NODE_ENV === "production"
          ? {}
          : { message: err.message }),
      });
    }
  },
);

export default router;
