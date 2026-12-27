import { z } from "zod";

/**
 * Normalizes Arabic-Indic (٠-٩) and Persian (۰-۹) digits to standard ASCII (0-9)
 */
function normalizeDigits(val) {
  if (typeof val !== "string") return "";
  return val
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .trim();
}

/**
 * Computes PTUK's current academic semester code (e.g., "20261", "20262", "20263")
 * using the Asia/Hebron timezone.
 * - Fall ("1"): September–January (`month >= 9` uses `year`, `month === 1` uses `year - 1`)
 * - Spring ("2"): February–May (`year - 1`)
 * - Summer ("3"): June–August (`year - 1`)
 * @param {Date} [date]
 * @returns {string}
 */
export function getCurrentAcademicSemesterCode(date = new Date()) {
  const safeDate =
    date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hebron",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(safeDate);

  const year = Number(
    parts.find((p) => p.type === "year")?.value || safeDate.getUTCFullYear(),
  );
  const month = Number(
    parts.find((p) => p.type === "month")?.value || safeDate.getUTCMonth() + 1,
  );

  if (month >= 9 || month <= 1) {
    const academicYear = month >= 9 ? year : year - 1;
    return `${academicYear}1`;
  }
  if (month >= 2 && month <= 5) {
    return `${year - 1}2`;
  }
  return `${year - 1}3`;
}

const studentIdRule = z
  .string({ required_error: "الرقم الجامعي مطلوب" })
  .transform(normalizeDigits)
  .pipe(
    z
      .string()
      .min(3, "معرف الطالب يجب أن يتكون من 3 أحرف/أرقام على الأقل")
      .max(40, "معرف الطالب طويل جداً")
      .regex(
        /^[a-zA-Z0-9._\-@]{3,40}$/,
        "صيغة اسم المستخدم أو الرقم الجامعي غير صالحة",
      ),
  );

const courseCodeRule = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._-]{2,32}$/, "رمز المساق غير صالح");

const PlanBlockSchema = z
  .object({
    days: z.array(z.string().max(20)).max(10),
    start: z.number().finite().min(0).max(1440),
    end: z.number().finite().min(0).max(1440),
    rawTime: z.string().max(100).optional(),
    isOnline: z.boolean().optional(),
  })
  .strict();

export const RegistrationPlanItemSchema = z
  .object({
    courseId: courseCodeRule,
    courseName: z.string().max(200).optional(),
    section: z
      .string()
      .trim()
      .min(1, "رقم الشعبة مطلوب")
      .max(20, "رقم الشعبة غير صالح"),
    credits: z.number().finite().min(0).max(24).optional(),
    instructor: z.string().max(200).optional().nullable(),
    room: z.string().max(100).optional().nullable(),
    timeText: z.string().max(200).optional().nullable(),
    priority: z.number().int().min(1).max(100).optional(),
    category: z.string().max(100).optional().nullable(),
    reserveSection: z.string().max(20).optional().nullable(),
    isOnline: z.boolean().optional(),
    blocks: z.array(PlanBlockSchema).max(10).optional(),
  })
  .strict();

export const RegistrationPlanSchema = z
  .object({
    id: z.enum(["A", "B", "C"]).optional(),
    name: z.string().max(150).optional(),
    title: z.string().max(150).optional(),
    description: z.string().max(500).optional(),
    items: z
      .array(RegistrationPlanItemSchema)
      .max(15, "الحد الأقصى للمساقات في الخطة الواحدة هو 15 مساقاً"),
    totalCredits: z.number().finite().min(0).max(60).optional(),
    estimatedTuition: z.number().finite().min(0).max(100000).optional(),
  })
  .strict();

const RegistrationPlansMapSchema = z
  .object({
    A: RegistrationPlanSchema.optional(),
    B: RegistrationPlanSchema.optional(),
    C: RegistrationPlanSchema.optional(),
  })
  .strict();

export const studentLoginSchema = z
  .object({
    studentId: studentIdRule,
    password: z
      .string()
      .max(128, "كلمة المرور يجب ألا تتجاوز 128 حرفاً")
      .optional()
      .nullable(),
    demoMode: z.boolean().optional().default(false),
    forceLive: z.boolean().optional().default(false),
  })
  .strict();

export const studentParamSchema = z
  .object({
    studentId: studentIdRule,
  })
  .strict();

export const registrationPrewarmSchema = z
  .object({
    studentId: studentIdRule
      .optional()
      .or(z.literal(""))
      .transform((val) => val || "demo-student"),
    password: z
      .string()
      .max(128, "كلمة المرور يجب ألا تتجاوز 128 حرفاً")
      .optional()
      .nullable(),
    demoMode: z.boolean().optional().default(false),
  })
  .strict();

export const registrationPortalStatusSchema = z
  .object({
    studentId: studentIdRule,
    password: z
      .string({ required_error: "كلمة المرور مطلوبة للتحقق من حالة البوابة" })
      .min(1, "كلمة المرور مطلوبة")
      .max(128, "كلمة المرور غير صالحة أو طويلة جداً"),
  })
  .strict();

export const registrationExecuteSchema = z
  .object({
    studentId: studentIdRule,
    password: z
      .string()
      .max(128, "كلمة المرور يجب ألا تتجاوز 128 حرفاً")
      .optional()
      .nullable(),
    plans: RegistrationPlansMapSchema.refine(
      (val) => Boolean(val.A || val.B || val.C),
      {
        message: "الخطط الثلاث (أ، ب، ج) مطلوبة لإتمام التسجيل",
      },
    ),
    semester: z
      .string()
      .regex(/^\d{4,6}$/, "رمز الفصل غير صالح")
      .optional(),
    options: z
      .object({
        demoMode: z.boolean().optional(),
        targetPlan: z.enum(["A", "B", "C"]).optional(),
        autoFallbackOnFull: z.boolean().optional(),
        requireAllOrNothing: z.boolean().optional(),
        maxRetries: z.number().int().min(0).max(10).optional(),
        simulateFinancialIssue: z.boolean().optional(),
        semester: z
          .string()
          .regex(/^\d{4,6}$/, "رمز الفصل غير صالح")
          .optional(),
        idempotencyKey: z.string().max(128).optional(),
      })
      .strict()
      .optional(),
    idempotencyKey: z.string().max(128).optional(),
  })
  .strict();

export const registrationTestRequestSchema = z
  .object({
    studentId: studentIdRule,
    password: z.string().max(128).optional().nullable(),
    plan: RegistrationPlanSchema.optional().default(() => ({ items: [] })),
    demoMode: z.boolean().optional().default(false),
    semester: z
      .string()
      .regex(/^\d{4,6}$/, "رمز الفصل غير صالح")
      .optional()
      .default(() => getCurrentAcademicSemesterCode()),
  })
  .strict();

export const registrationCheckSeatsSchema = z
  .object({
    courseCodes: z
      .array(
        z
          .string()
          .trim()
          .max(20, "رمز المساق غير صالح")
          .regex(/^[a-zA-Z0-9_-]{2,20}$/, "رمز المساق غير صالح"),
      )
      .max(100, "لا يمكن فحص أكثر من 100 مساق في طلب واحد")
      .optional()
      .default([]),
  })
  .strict();

export const registrationSnipeCheckSchema = z
  .object({
    studentId: studentIdRule,
    password: z.string().max(128).optional().nullable(),
    targetSeats: z
      .array(
        z
          .object({
            courseCode: z
              .string()
              .trim()
              .min(2, "رمز المساق غير صالح")
              .max(20, "رمز المساق غير صالح")
              .regex(/^[a-zA-Z0-9._-]{2,20}$/, "رمز المساق غير صالح"),
            sec: z
              .string()
              .trim()
              .min(1, "رقم الشعبة غير صالح")
              .max(10, "رقم الشعبة غير صالح"),
            courseName: z.string().max(200).optional(),
          })
          .strict(),
      )
      .min(1, "يجب تحديد شعبة واحدة على الأقل للمراقبة")
      .max(50, "لا يمكن مراقبة أكثر من 50 شعبة في طلب واحد"),
    autoExecute: z.boolean().optional().default(false),
    plan: z
      .union([RegistrationPlanSchema, RegistrationPlansMapSchema])
      .optional(),
    semester: z
      .string()
      .regex(/^\d{4,6}$/, "رمز الفصل غير صالح")
      .optional()
      .default(() => getCurrentAcademicSemesterCode()),
    demoMode: z.boolean().optional().default(false),
  })
  .strict();

const emptyStringToUndefined = (val) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

export const tuitionFeesQuerySchema = z
  .object({
    major: z.string().max(150).optional().default(""),
    credits: z.preprocess(
      emptyStringToUndefined,
      z.coerce
        .number()
        .int("عدد الساعات يجب أن يكون عدداً صحيحاً")
        .min(0, "عدد الساعات يجب أن يكون 0 على الأقل")
        .max(30, "عدد الساعات يجب ألا يتجاوز 30 ساعة")
        .optional()
        .default(18),
    ),
    freshman: z.enum(["true", "false", "1", "0"]).optional().default("false"),
    exchangeRate: z.preprocess(
      emptyStringToUndefined,
      z.coerce
        .number()
        .finite("سعر الصرف غير صالح")
        .min(0, "سعر الصرف يجب أن يكون 0 على الأقل")
        .max(100, "سعر الصرف يتجاوز الحد المسموح")
        .optional(),
    ),
  })
  .strict();

export const syncPtukSchema = z
  .object({
    cookie: z
      .string({ required_error: "مطلوب إرسال cookie في جسم الطلب" })
      .min(1, "قيمة cookie غير صالحة")
      .max(4096, "قيمة cookie تتجاوز الحد المسموح"),
    viewState: z
      .string({ required_error: "مطلوب إرسال viewState في جسم الطلب" })
      .min(1, "قيمة viewState غير صالحة")
      .max(8192, "قيمة viewState تتجاوز الحد المسموح"),
    branch: z.string().max(10).optional().default("1"),
  })
  .strict();

export const coursesQuerySchema = z
  .object({
    codes: z.string().max(500).optional(),
    search: z.string().max(200, "استعلام بحث طويل جداً.").optional(),
    majorId: z.string().max(60).optional(),
    limit: z.coerce.number().int().min(1).max(3000).optional().default(2000),
    offset: z.coerce.number().int().min(0).optional().default(0),
    compact: z.enum(["true", "false", "1", "0"]).optional(),
    fields: z.string().max(200).optional(),
  })
  .strict();

export const courseCodeParamSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "رمز المساق غير صالح.")
      .max(20, "رمز المساق غير صالح.")
      .regex(/^[a-zA-Z0-9_-]{2,20}$/, "رمز المساق غير صالح."),
  })
  .strict();

export const majorParamSchema = z
  .object({
    majorId: z
      .string()
      .trim()
      .min(2, "معرف التخصص غير صالح.")
      .max(60, "معرف التخصص غير صالح.")
      .regex(/^[a-zA-Z0-9_\-\u0600-\u06FF]{2,60}$/, "معرف التخصص غير صالح."),
  })
  .strict();

export const majorBodySchema = z
  .object({
    id: z.string().trim().min(2).max(50),
    name: z.string().trim().min(2).max(200),
    code: z.string().max(50).optional(),
    cohortYear: z.string().max(20).optional(),
    semesters: z.array(z.any()).max(20).optional(),
    categories: z.array(z.any()).max(50).optional(),
    description: z.string().max(1000).optional(),
  })
  .strict();

export const extensionImportSchema = z
  .object({
    studentId: z.string().trim().max(40).optional(),
    domMetadata: z.record(z.string(), z.any()).optional(),
    landingRaw: z.string().max(200000).optional(),
    transcriptRawText: z.string().max(400000).optional(),
    semesterTables: z.array(z.any()).max(80).optional(),
    scrapedExams: z.array(z.any()).max(100).optional(),
    scrapedPlanResult: z.union([z.record(z.string(), z.any()), z.array(z.any())]).optional().nullable(),
    transactions: z.array(z.any()).max(200).optional(),
    financialPayments: z.array(z.any()).max(200).optional(),
  })
  .strict();

export const exchangeImportSchema = z
  .object({
    code: z
      .string({ required_error: "رمز الاستيراد مطلوب" })
      .trim()
      .regex(/^[a-fA-F0-9]{24,96}$/, "رمز الاستيراد غير صالح أو منتهي الصلاحية."),
  })
  .strict();

export const pasteImportSchema = z
  .object({
    content: z
      .string({ required_error: "يرجى لصق النص المنسوخ من بوابة Edugate أولاً." })
      .trim()
      .min(10, "النص الملصوق قصير جداً. يرجى نسخ كامل صفحة السجل الأكاديمي أو الخطة الدراسية.")
      .max(950000, "حجم المحتوى كبير جداً؛ يرجى نسخ نص الصفحة أو رفع ملف HTML أصغر."),
  })
  .strict();

/**
 * Express middleware to validate request query parameters with Zod schema.
 */
export function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      return res.status(400).json({
        error: firstIssue ? firstIssue.message : "معاملات استعلام غير صالحة.",
        details: result.error.issues,
      });
    }
    req.query = result.data;
    next();
  };
}

/**
 * Express middleware to validate request body with Zod schema.
 * Replaces req.body with parsed/sanitized result.
 */
export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      return res.status(400).json({
        error: firstIssue
          ? firstIssue.message
          : "البيانات المدخلة غير مطابقة للشروط المطلوبة.",
        details: result.error.issues,
      });
    }
    req.body = result.data;
    req.validatedBody = result.data;
    next();
  };
}

/**
 * Express middleware to validate request URL params with Zod schema.
 */
export function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      return res.status(400).json({
        error: firstIssue ? firstIssue.message : "معرف غير صالح.",
        details: result.error.issues,
      });
    }
    req.params = result.data;
    next();
  };
}
