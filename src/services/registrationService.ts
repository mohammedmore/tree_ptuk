import type {
  PlanKey,
  RegistrationPlan,
  RegistrationExecutionSummary,
} from "../core/semesterRegistration";
import { apiClient, ApiError } from "./apiClient";

export interface PrewarmResult {
  success: boolean;
  sessionReady: boolean;
  pingMs: number;
  serverStatus: string;
  message: string;
  timestamp?: string;
  serverTimestamp?: number;
}

export interface CheckSeatsResult {
  code: string;
  name: string;
  sections: Array<{
    sec: string;
    capacity?: number;
    registered?: number;
    available?: number;
    isFull: boolean;
  }>;
}

export interface PortalStatusResult {
  isOpen: boolean;
  status: string;
  message: string;
  rawNotice?: string;
}

export interface RegistrationTestResult {
  success: boolean;
  dryRun: boolean;
  timestamp: string;
  pingMs: number;
  httpStatus: number;
  statusCategory: "ready" | "warning" | "error";
  statusTitle: string;
  statusDescription: string;
  errorType?: string;
  errorRawDetail?: string;
  requestDetails: {
    endpoint: string;
    method: string;
    headers: Record<string, string>;
    payloadData: Record<string, any>;
  };
  validatedItems: Array<{
    courseId: string;
    courseName: string;
    section: string;
    credits?: number;
    isValid: boolean;
    message: string;
    seatsAvailable?: number;
  }>;
}

export interface SnipeCheckTargetSeat {
  courseCode: string;
  sec: string;
  courseName?: string;
}

export interface SnipeCheckRequest {
  studentId: string;
  password?: string;
  targetSeats: SnipeCheckTargetSeat[];
  autoExecute?: boolean;
  plan?: RegistrationPlan | Record<PlanKey, RegistrationPlan>;
  semester?: string;
  demoMode?: boolean;
}

export interface SnipeCheckSeatStatus {
  courseCode: string;
  sec: string;
  courseName?: string;
  capacity: number | null;
  registered: number | null;
  available: number | null;
  isFull: boolean;
  statusText?: string;
}

export interface SnipeCheckResult {
  checkedAt: string;
  checkedCount: number;
  openedCount: number;
  openedSeats: SnipeCheckSeatStatus[];
  seats?: SnipeCheckSeatStatus[];
  registrationResult?: RegistrationExecutionSummary | null;
}

function shouldFallbackToDemoSimulation(
  err: unknown,
  demoMode: boolean,
): boolean {
  if (demoMode !== true) return false;
  if (
    err instanceof ApiError &&
    (err.status === 400 ||
      err.status === 401 ||
      err.status === 403 ||
      err.status === 409 ||
      err.status === 429)
  ) {
    return false;
  }
  return true;
}

/**
 * Checks real-time availability of https://edugate.ptuk.edu.ps/student/onlineRegistration
 */
export async function checkPortalRegistrationStatus(
  studentId: string,
  password: string,
): Promise<PortalStatusResult> {
  const json = await apiClient.post<{
    success?: boolean;
    data: PortalStatusResult;
  }>(
    "/api/registration/portal-status",
    { studentId, password },
    { timeoutMs: 15000 },
  );
  return json.data;
}

/**
 * Pre-warms session with university registration portal to ensure fast connection before 8:00 AM.
 */
export async function prewarmRegistration(
  studentId: string,
  password?: string,
  demoMode = false,
): Promise<PrewarmResult> {
  const isExplicitDemo = demoMode === true;

  try {
    const effectiveId = studentId || (isExplicitDemo ? "demo-student" : "");
    return await apiClient.post<PrewarmResult>(
      "/api/registration/prewarm",
      {
        studentId: effectiveId,
        password,
        demoMode: isExplicitDemo,
      },
      { timeoutMs: 6000 },
    );
  } catch (err: unknown) {
    if (!shouldFallbackToDemoSimulation(err, isExplicitDemo)) {
      throw err instanceof Error
        ? err
        : new Error("فشل الاتصال المسبق ببوابة Edugate.");
    }
    return {
      success: true,
      sessionReady: true,
      pingMs: 38,
      serverStatus: "ready",
      message: "جلسة التسجيل جاهزة ومجهزة مسبقاً (محاكاة داخلية).",
    };
  }
}

/**
 * Executes multi-plan registration batch with cascading fallback (A -> B -> C).
 */
export async function executeRegistration(
  studentId: string,
  password: string | undefined,
  plans: Record<PlanKey, RegistrationPlan>,
  options: {
    demoMode?: boolean;
    targetPlan?: PlanKey;
    autoFallbackOnFull?: boolean;
    requireAllOrNothing?: boolean;
    maxRetries?: number;
    simulateFinancialIssue?: boolean;
    semester?: string;
    idempotencyKey?: string;
  } = {},
): Promise<RegistrationExecutionSummary> {
  const isExplicitDemo = options.demoMode === true;

  try {
    const headers: Record<string, string> = {};
    if (options.idempotencyKey) {
      headers["x-idempotency-key"] = options.idempotencyKey;
    }

    const json = await apiClient.post<{
      success?: boolean;
      data?: RegistrationExecutionSummary;
      error?: string;
    }>(
      "/api/registration/execute",
      {
        studentId,
        password,
        plans,
        semester: options.semester,
        options: {
          ...options,
          demoMode: isExplicitDemo,
        },
        idempotencyKey: options.idempotencyKey,
      },
      {
        headers,
        timeoutMs: 15000,
      },
    );

    if (json.data) return json.data;
    throw new Error(json.error || "فشل تنفيذ التسجيل");
  } catch (err: unknown) {
    if (!shouldFallbackToDemoSimulation(err, isExplicitDemo)) {
      throw err instanceof Error
        ? err
        : new Error("فشل الاتصال المباشر ببوابة الجامعة Edugate.");
    }

    // Client-side fallback execution (strictly Demo mode only)
    const targetPlan = options.targetPlan || "A";
    const items = plans[targetPlan]?.items || [];
    const results = items.map((item) => ({
      courseId: item.courseId,
      courseName: item.courseName,
      section: item.section,
      originalPlan: targetPlan,
      effectivePlan: targetPlan,
      effectiveSection: item.section,
      status: "registered" as const,
      message: `تم تثبيت تسجيل الشعبة (${item.section}) بنجاح (وضع المحاكاة).`,
      retriesCount: 1,
      timestamp: new Date().toISOString(),
      fallbackUsed: false,
    }));

    return {
      status: "completed",
      activePlan: targetPlan,
      startTime: Date.now(),
      endTime: Date.now() + 650,
      durationMs: 650,
      totalItems: items.length,
      registeredCount: items.length,
      failedCount: 0,
      items: results,
      diagnostics: [],
    };
  }
}

/**
 * Fetches real-time seat capacities for given course codes.
 */
export async function checkSeatsAvailability(
  courseCodes: string[],
): Promise<CheckSeatsResult[]> {
  if (!Array.isArray(courseCodes) || courseCodes.length === 0) {
    return [];
  }

  try {
    const json = await apiClient.post<{
      courses?: Array<{
        code: string;
        name: string;
        sections: Array<{
          sec: string;
          capacity?: number | null;
          registered?: number | null;
          available?: number | null;
          isFull: boolean;
        }>;
      }>;
    }>(
      "/api/registration/check-seats",
      { courseCodes },
      { timeoutMs: 8000, skipAuth: true },
    );
    if (!Array.isArray(json.courses)) return [];
    return json.courses.map((course) => ({
      code: course.code,
      name: course.name,
      sections: Array.isArray(course.sections)
        ? course.sections.map((s) => ({
            sec: s.sec,
            capacity: typeof s.capacity === "number" ? s.capacity : undefined,
            registered:
              typeof s.registered === "number" ? s.registered : undefined,
            available:
              typeof s.available === "number" ? s.available : undefined,
            isFull: Boolean(s.isFull),
          }))
        : [],
    }));
  } catch {
    return [];
  }
}

/**
 * Inspects target closed sections via Seat Sniper and optionally auto-registers on vacancy.
 */
export async function snipeCheck(
  params: SnipeCheckRequest,
): Promise<SnipeCheckResult> {
  const isExplicitDemo = params.demoMode === true;
  const json = await apiClient.post<{
    success?: boolean;
    data: SnipeCheckResult;
    error?: string;
  }>(
    "/api/registration/snipe-check",
    {
      studentId: params.studentId,
      password: params.password,
      targetSeats: params.targetSeats,
      autoExecute: Boolean(params.autoExecute),
      plan: params.plan,
      semester: params.semester || getDefaultSemesterCode(),
      demoMode: isExplicitDemo,
    },
    { timeoutMs: 15000 },
  );

  if (!json.data) {
    throw new Error(json.error || "فشل التحقق من توفر المقاعد للقناص.");
  }
  return json.data;
}

export function getDefaultSemesterCode(): string {
  const now = new Date();
  const calYear = now.getFullYear();
  const month = now.getMonth() + 1;
  const termDigit =
    month >= 2 && month <= 5 ? "2" : month >= 6 && month <= 8 ? "3" : "1";
  const academicYear =
    month < 9 && (termDigit === "2" || termDigit === "3")
      ? calYear - 1
      : calYear;
  return `${academicYear}${termDigit}`;
}

/**
 * Runs a dry-run test request to inspect and verify the HTTP payload and university server status
 * without actually registering or modifying the student's record.
 */
export async function testRegistrationRequest(
  studentId: string,
  password: string | undefined,
  plan: RegistrationPlan,
  semester = getDefaultSemesterCode(),
  demoMode = false,
): Promise<RegistrationTestResult> {
  const isExplicitDemo = demoMode === true;

  try {
    const json = await apiClient.post<{
      success?: boolean;
      data?: RegistrationTestResult;
      error?: string;
    }>(
      "/api/registration/test-request",
      {
        studentId,
        password,
        plan,
        semester,
        demoMode: isExplicitDemo,
      },
      { timeoutMs: 8000 },
    );

    if (json.data) return json.data;
    throw new Error(json.error || "فشل الفحص التجريبي للطلب");
  } catch (err: unknown) {
    if (!shouldFallbackToDemoSimulation(err, isExplicitDemo)) {
      throw err instanceof Error
        ? err
        : new Error("فشل الفحص المباشر للطلب مع بوابة Edugate.");
    }

    // Client-side fallback dry-run inspection (strictly Demo mode only)
    const items = plan.items || [];
    return {
      success: true,
      dryRun: true,
      timestamp: new Date().toISOString(),
      pingMs: 35,
      httpStatus: 200,
      statusCategory: "ready",
      statusTitle: "الطلب سليم والاتصال بالبوابة جاهز (محاكاة)",
      statusDescription:
        "تم فحص تركيبة الطلب والتأكد من مطابقة أرقام المواد والشعب محلياً في وضع المحاكاة دون أي اتصال أو تسجيل فعلي.",
      requestDetails: {
        endpoint: "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/stdReg.xhtml",
        method: "POST",
        headers: {
          Host: "edugate.ptuk.edu.ps",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Cookie: "JSESSIONID=[DEMO_MODE_SIMULATION]",
          "User-Agent": "PTUK-Planner-DryRun/1.0",
        },
        payloadData: {
          "javax.faces.ViewState": "[DEMO_VIEWSTATE]",
          studentNo: studentId,
          termNo: semester,
          coursesCount: items.length,
          courses: items.map((i) => ({
            courseCode: i.courseId,
            courseName: i.courseName,
            sectionNo: i.section,
            creditHours: i.credits,
          })),
        },
      },
      validatedItems: items.map((i) => ({
        courseId: i.courseId,
        courseName: i.courseName,
        section: i.section,
        credits: i.credits,
        isValid: true,
        message: "الشعبة مدخلة بصيغة صحيحة وجاهزة للإرسال (محاكاة).",
      })),
    };
  }
}
