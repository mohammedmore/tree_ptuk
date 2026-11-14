import express from "express";
import { authenticateAndSyncStudent } from "../services/studentPortalService.js";
import { getStudentRecord } from "../db.js";
import { authLimiter } from "../middleware/rateLimiters.js";
import { authenticateStudentSession } from "../middleware/security.js";
import {
  signSessionToken,
  timingSafeEqualStrings,
  isAccountLocked,
  recordFailedLogin,
  recordSuccessfulLogin,
  revokeSessionToken,
  sanitizeStudentRecordForClient,
  maskStudentId,
} from "../services/securityVault.js";
import {
  validateBody,
  validateParams,
  studentLoginSchema,
  studentParamSchema,
} from "../validators.js";

const router = express.Router();

function extractBearerToken(headerValue) {
  if (typeof headerValue !== "string") return null;
  const match = headerValue.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token || null;
}

/**
 * POST /api/student/sync
 * Authenticate student with University ID and Password, then synchronize plan and schedule.
 * Returns a cryptographically signed session token bound to the student ID.
 * Protected by auth rate limiter, account lockout protection, and fail-closed Zod validation.
 */
router.post(
  "/sync",
  authLimiter,
  validateBody(studentLoginSchema),
  async (req, res) => {
    try {
      const { studentId, password, demoMode, forceLive } = req.body;
      const trimmedId = studentId;
      const cleanPassword = typeof password === "string" ? password.trim() : "";
      const isExplicitDemoId =
        trimmedId.toLowerCase() === "demo" ||
        trimmedId.toLowerCase().startsWith("demo_");

      // Require password for non-demo sync unless using an explicit demo account ID
      if (!demoMode && !cleanPassword && !isExplicitDemoId) {
        return res.status(400).json({
          success: false,
          error:
            "كلمة المرور مطلوبة للمزامنة الحية، أو فعّل وضع المعاينة التجريبية (demoMode).",
        });
      }

      // Prevent demoMode from overwriting an existing live-synced student record
      if (demoMode) {
        const existingRecord = getStudentRecord(trimmedId);
        if (existingRecord && existingRecord.isLiveEdugate) {
          return res.status(403).json({
            success: false,
            error:
              "طلب مرفوض: لا يمكن استبدال سجل طالب موثق ببيانات معاينة تجريبية.",
          });
        }
      }

      // ─── Account-Based Velocity Check (Brute-Force & Botnet Shield) ─
      const lockStatus = isAccountLocked(trimmedId);
      if (lockStatus.locked) {
        return res.status(429).json({
          error: `تم قفل الحساب مؤقتاً لحمايته بسبب تكرار محاولات الدخول الخاطئة. يرجى المحاولة بعد ${lockStatus.remainingSeconds} ثانية.`,
          locked: true,
          remainingSeconds: lockStatus.remainingSeconds,
        });
      }

      const studentRecord = await authenticateAndSyncStudent(
        trimmedId,
        cleanPassword || undefined,
        {
          demoMode: Boolean(demoMode),
          forceLive: Boolean(forceLive),
        },
      );

      // Reset failed counter on successful authentication
      recordSuccessfulLogin(trimmedId);

      const isDemoSession = Boolean(studentRecord?.isDemo || demoMode);

      // Issue tamper-proof signed session token (7-day validity)
      const token = signSessionToken(
        {
          studentId: trimmedId,
          actualStudentId: studentRecord.studentId || trimmedId,
          cohortYear: studentRecord.cohortYear,
          role: "student",
          isDemo: isDemoSession,
        },
        7 * 24 * 3600,
      );

      // Zero-Leak Sanitization: strip sensitive hashes & credentials before responding
      const clientSafeData = sanitizeStudentRecordForClient(studentRecord);

      return res.json({
        success: true,
        message: studentRecord.fromCache
          ? "تم استرجاع السجل الأكاديمي فورياً من الذاكرة السريعة."
          : "تمت مزامنة بيانات الطالب بنجاح.",
        token,
        data: clientSafeData,
      });
    } catch (err) {
      const rawStudentId = req.body?.studentId;
      const msg = typeof err?.message === "string" ? err.message : "";
      const isAuthError =
        msg.includes("بيانات الدخول") ||
        msg.includes("كلمة المرور") ||
        msg.includes("اسم المستخدم") ||
        msg.includes("الرقم الجامعي");

      if (isAuthError && rawStudentId) {
        recordFailedLogin(String(rawStudentId).trim());
      }

      console.error(
        `Student sync error (${maskStudentId(rawStudentId)}):`,
        err?.name || "SyncError",
      );
      const isForbidden =
        err?.statusCode === 403 ||
        msg.includes("طلب مرفوض") ||
        msg.includes("لا يمكن استبدال سجل طالب موثق");
      const status = isForbidden
        ? 403
        : isAuthError
          ? 401
          : msg.includes("Edugate") || msg.includes("بوابة")
            ? 502
            : 500;

      const safeError =
        status === 500 && process.env.NODE_ENV === "production"
          ? "فشلت عملية مزامنة بيانات الطالب."
          : msg || "فشلت عملية مزامنة بيانات الطالب.";

      return res.status(status).json({
        success: false,
        error: safeError,
      });
    }
  },
);

/**
 * POST /api/student/logout
 * Revokes the session token and invalidates it immediately across all servers.
 */
router.post("/logout", (req, res) => {
  const rawAuthorization = req.headers?.["authorization"];
  const rawXAuthToken = req.headers?.["x-auth-token"];
  let token = null;

  if (typeof rawAuthorization === "string") {
    token = extractBearerToken(rawAuthorization);
  } else if (typeof rawXAuthToken === "string") {
    token = extractBearerToken(rawXAuthToken) || rawXAuthToken.trim();
  }

  if (token) {
    revokeSessionToken(token);
  }

  return res.json({
    success: true,
    message: "تم تسجيل الخروج وإلغاء صلاحية الجلسة بنجاح.",
  });
});

/**
 * GET /api/student/:studentId
 * Get cached student record.
 * Protected against IDOR:
 * Only allows access if:
 * 1) Request includes a valid student session token for this studentId (and non-demo for live records).
 * 2) OR request includes an admin session or valid ADMIN_API_KEY (aligned with requireAdminAuth).
 */
router.get(
  "/:studentId",
  validateParams(studentParamSchema),
  authenticateStudentSession,
  (req, res) => {
    try {
      const { studentId } = req.params;
      const normId = studentId;

      const session = req.studentSession;
      const isAdminSession = Boolean(session && session.role === "admin");

      const expectedAdminKey = process.env.ADMIN_API_KEY;
      const apiKeyHeader =
        typeof req.headers?.["x-api-key"] === "string"
          ? req.headers["x-api-key"].trim()
          : null;
      const bearerKey = extractBearerToken(req.headers?.["authorization"]);
      const rawProvidedKey = apiKeyHeader || bearerKey;

      const isAdminKey = Boolean(
        expectedAdminKey &&
        rawProvidedKey &&
        timingSafeEqualStrings(rawProvidedKey, expectedAdminKey),
      );
      const isAdmin = isAdminSession || isAdminKey;

      const isOwnerStudent = Boolean(
        session &&
        (session.studentId === normId || session.actualStudentId === normId),
      );

      if (!isAdmin && !isOwnerStudent) {
        return res.status(403).json({
          error: "غير مصرح. يجب تسجيل الدخول للوصول إلى هذا السجل الأكاديمي.",
        });
      }

      const record = getStudentRecord(normId);

      if (!record) {
        return res
          .status(404)
          .json({ error: "لم يتم العثور على سجل مسبق للطالب." });
      }

      // Demo session tokens cannot read live-synced Edugate records
      if (!isAdmin && session?.isDemo && record.isLiveEdugate) {
        return res.status(403).json({
          error: "غير مصرح: جلسة المعاينة لا يمكنها قراءة سجل طالب حي.",
        });
      }

      // Zero-Leak Sanitization: Never expose authHash or sensitive internals in student records
      const clientSafeRecord = sanitizeStudentRecordForClient(record);

      return res.json({ success: true, data: clientSafeRecord });
    } catch (err) {
      console.error(
        `Get student record error (${maskStudentId(req.params?.studentId)}):`,
        err?.name || "ReadStudentError",
      );
      return res.status(500).json({ error: "فشل في قراءة بيانات الطالب." });
    }
  },
);

export default router;
