import crypto from "node:crypto";
import express from "express";
import {
  authenticateAndSyncStudent,
  importStudentFromExtension,
  importStudentFromPaste,
} from "../services/studentPortalService.js";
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
  extensionImportSchema,
  exchangeImportSchema,
  pasteImportSchema,
} from "../validators.js";
import { extractBearerToken } from "../utils/extractBearerToken.js";

const router = express.Router();

const EXTENSION_HANDOFF_TTL_MS = 2 * 60 * 1000;
const EXTENSION_HANDOFF_MAX_ENTRIES = 200;
const extensionHandoffStore = new Map();

function pruneExpiredHandoffs(now = Date.now()) {
  for (const [key, entry] of extensionHandoffStore.entries()) {
    if (!entry || entry.expiresAt <= now) {
      extensionHandoffStore.delete(key);
    }
  }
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
        "Student sync error",
        maskStudentId(rawStudentId),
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
 * POST /api/student/import-extension
 * Receives Edugate DOM data extracted by the student's authenticated browser extension,
 * parses transcript + major plan via the canonical CurriculumBuilder pipeline,
 * and returns a short-lived one-time handoff code for the web app.
 */
router.post(
  "/import-extension",
  authLimiter,
  validateBody(extensionImportSchema),
  async (req, res) => {
    try {
      const studentRecord = await importStudentFromExtension(req.body);
      const clientSafeData = sanitizeStudentRecordForClient(studentRecord);

      pruneExpiredHandoffs();
      if (extensionHandoffStore.size >= EXTENSION_HANDOFF_MAX_ENTRIES) {
        const oldestKey = extensionHandoffStore.keys().next().value;
        if (oldestKey) extensionHandoffStore.delete(oldestKey);
      }

      const handoffCode = crypto.randomBytes(24).toString("hex");
      extensionHandoffStore.set(handoffCode, {
        record: clientSafeData,
        studentId: studentRecord.studentId,
        cohortYear: studentRecord.cohortYear,
        expiresAt: Date.now() + EXTENSION_HANDOFF_TTL_MS,
      });

      return res.json({
        success: true,
        message: "تم استيراد بياناتك الأكاديمية من الإضافة بنجاح.",
        handoffCode,
        summary: {
          studentId: clientSafeData.studentId,
          studentName: clientSafeData.studentName,
          majorName: clientSafeData.majorName,
          passedCount: Array.isArray(clientSafeData.passedCourseIds)
            ? clientSafeData.passedCourseIds.length
            : 0,
          registeredCount: Array.isArray(clientSafeData.registeredCourseIds)
            ? clientSafeData.registeredCourseIds.length
            : 0,
          planCount: Array.isArray(clientSafeData.planCourses)
            ? clientSafeData.planCourses.length
            : 0,
          gpa: clientSafeData.gpa ?? null,
        },
      });
    } catch (err) {
      const msg = typeof err?.message === "string" ? err.message : "";
      console.error(
        "Extension import error",
        err?.name || "ExtensionImportError",
      );
      const isValidationLike =
        msg.includes("لم يتم العثور") ||
        msg.includes("غير صالح") ||
        msg.includes("السجل الأكاديمي");
      return res.status(isValidationLike ? 422 : 500).json({
        success: false,
        error:
          isValidationLike || process.env.NODE_ENV !== "production"
            ? msg || "تعذر معالجة البيانات المستوردة من إضافة المتصفح."
            : "تعذر معالجة البيانات المستوردة من إضافة المتصفح.",
      });
    }
  },
);

/**
 * POST /api/student/exchange-import
 * Consumes a single-use extension handoff code, issues a signed student session JWT,
 * and returns the sanitized imported profile to the web app.
 */
router.post(
  "/exchange-import",
  authLimiter,
  validateBody(exchangeImportSchema),
  (req, res) => {
    const { code } = req.body;
    pruneExpiredHandoffs();
    const entry = extensionHandoffStore.get(code);
    // Single-use: always delete immediately on lookup
    extensionHandoffStore.delete(code);

    if (!entry || entry.expiresAt <= Date.now()) {
      return res.status(404).json({
        success: false,
        error:
          "رمز الاستيراد غير صالح أو انتهت صلاحيته. يرجى الضغط على زر المزامنة في الإضافة مجدداً.",
      });
    }

    const token = signSessionToken(
      {
        studentId: entry.studentId,
        actualStudentId: entry.studentId,
        cohortYear: entry.cohortYear,
        role: "student",
        isDemo: false,
      },
      7 * 24 * 3600,
    );

    return res.json({
      success: true,
      message: "تم تطبيق بياناتك المستوردة من إضافة Edugate بنجاح.",
      token,
      data: entry.record,
    });
  },
);

/**
 * POST /api/student/import-paste
 * Parses copied text (Ctrl+A -> Ctrl+C on desktop or Select All -> Copy on mobile)
 * or saved HTML from an authenticated PTUK Edugate page, persists the verified
 * curriculum + student record, and issues a signed session token.
 */
router.post(
  "/import-paste",
  authLimiter,
  validateBody(pasteImportSchema),
  async (req, res) => {
    try {
      const { content } = req.body;
      const studentRecord = await importStudentFromPaste(content);
      const clientSafeData = sanitizeStudentRecordForClient(studentRecord);

      const token = signSessionToken(
        {
          studentId: studentRecord.studentId,
          actualStudentId: studentRecord.studentId,
          cohortYear: studentRecord.cohortYear,
          role: "student",
          isDemo: false,
        },
        7 * 24 * 3600,
      );

      return res.json({
        success: true,
        message: "تم استيراد السجل الأكاديمي والخطة الدراسية بنجاح.",
        token,
        data: clientSafeData,
      });
    } catch (err) {
      const msg = typeof err?.message === "string" ? err.message : "";
      console.error("Paste import error", err?.name || "PasteImportError");
      const isUserInputError =
        msg.includes("لم يتم العثور") ||
        msg.includes("يرجى لصق") ||
        msg.includes("قصير") ||
        msg.includes("السجل الأكاديمي");
      return res.status(isUserInputError ? 422 : 500).json({
        success: false,
        error:
          isUserInputError || process.env.NODE_ENV !== "production"
            ? msg ||
              "لم يتم التعرف على بيانات السجل أو الخطة في النص الملصوق. تأكد من نسخ كامل صفحة السجل الأكاديمي أو الخطة من Edugate."
            : "تعذر استيراد البيانات حالياً. تأكد من نسخ كامل صفحة السجل الأكاديمي أو الخطة من Edugate.",
      });
    }
  },
);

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
        "Get student record error",
        maskStudentId(req.params?.studentId),
        err?.name || "ReadStudentError",
      );
      return res.status(500).json({ error: "فشل في قراءة بيانات الطالب." });
    }
  },
);

export default router;
