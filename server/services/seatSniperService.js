import { getCourses } from "../db.js";
import { executeRegistrationBatch } from "./registrationEngine.js";
import { edugateCircuitBreaker } from "../utils/circuitBreaker.js";
import { getCurrentAcademicSemesterCode } from "../validators.js";
import {
  sqliteSaveTrackedSeats,
  sqliteGetTrackedSeats,
  sqliteRemoveTrackedSeat,
} from "../sqliteDb.js";

/**
 * Normalizes section number to standard string (e.g., "1", "01" -> "1").
 */
function normalizeSec(sec) {
  if (!sec) return "1";
  const trimmed = String(sec).trim();
  const parsed = parseInt(trimmed, 10);
  return Number.isNaN(parsed) ? trimmed : String(parsed);
}

/**
 * Checks authentic seat availability for specified target sections.
 * Returns `null` for `capacity`, `registered`, and `available` when counts are unknown
 * (never fabricates `40`).
 *
 * @param {Array<{ courseCode: string, sec: string, courseName?: string }>} targetSeats
 * @returns {Promise<Array<{ courseCode: string, sec: string, courseName: string, capacity: number | null, registered: number | null, available: number | null, isFull: boolean, instructor: string, time: string, statusText: string }>>}
 */
export async function checkTargetSeatsAvailability(targetSeats = []) {
  if (!Array.isArray(targetSeats) || targetSeats.length === 0) {
    return [];
  }

  const courseCodes = Array.from(
    new Set(targetSeats.map((s) => s.courseCode.trim())),
  );
  const courses = await getCourses({ codes: courseCodes });

  const courseMap = new Map();
  courses.forEach((c) => {
    courseMap.set(c.code, c);
  });

  return targetSeats.map((target) => {
    const course = courseMap.get(target.courseCode.trim());
    const targetSecNormalized = normalizeSec(target.sec);

    if (!course) {
      return {
        courseCode: target.courseCode,
        sec: target.sec,
        courseName: target.courseName || target.courseCode,
        capacity: 0,
        registered: 0,
        available: 0,
        isFull: true,
        instructor: "غير متاح",
        time: "",
        statusText: "المساق غير مدرج في جدول الفصل الحالي",
      };
    }

    const section = (course.sections || []).find(
      (s) => normalizeSec(s.sec) === targetSecNormalized,
    );

    if (!section) {
      return {
        courseCode: target.courseCode,
        sec: target.sec,
        courseName: course.name,
        capacity: 0,
        registered: 0,
        available: 0,
        isFull: true,
        instructor: "غير متاح",
        time: "",
        statusText: `الشعبة ${target.sec} غير معروضة في جدول المساق`,
      };
    }

    const hasCapacity =
      typeof section.capacity === "number" &&
      Number.isFinite(section.capacity) &&
      section.capacity >= 0;
    const hasRegistered =
      typeof section.registered === "number" &&
      Number.isFinite(section.registered) &&
      section.registered >= 0;

    const capacity = hasCapacity ? section.capacity : null;
    const registered = hasRegistered ? section.registered : null;
    const available =
      hasCapacity && hasRegistered ? Math.max(0, capacity - registered) : null;

    const statusLower = (section.status || "").toLowerCase();
    const isExplicitlyClosed =
      statusLower.includes("مغلق") ||
      statusLower.includes("ممتلئ") ||
      statusLower.includes("مكتمل") ||
      statusLower.includes("closed") ||
      statusLower.includes("full");

    const isFull =
      isExplicitlyClosed || (available !== null && available === 0);

    const statusText = isFull
      ? "مغلقة / مكتملة"
      : available !== null
        ? `متاح (${available} مقعد شاغر)`
        : "مفتوحة (عدد المقاعد غير معلن)";

    return {
      courseCode: target.courseCode,
      sec: section.sec,
      courseName: course.name,
      capacity,
      registered,
      available,
      isFull,
      instructor: section.instructor || "غير محدد",
      time: section.rawTime || "",
      statusText,
    };
  });
}

function normalizePlansInput(plan, firstOpened) {
  if (!plan) {
    return {
      A: {
        name: "خطة القناص الفورية",
        items: [
          {
            courseId: firstOpened.courseCode,
            courseName: firstOpened.courseName,
            section: firstOpened.sec,
            priority: 1,
          },
        ],
      },
    };
  }
  if (Array.isArray(plan.items) && !plan.A) {
    return { A: plan };
  }
  return plan;
}

/**
 * Checks seats and, if an opened section is detected and autoExecute is enabled,
 * immediately executes registration using cascading fallback.
 */
export async function snipeAndRegister({
  studentId,
  password,
  targetSeats = [],
  autoExecute = false,
  plan,
  semester = getCurrentAcademicSemesterCode(),
  demoMode = false,
}) {
  const isExplicitDemo = demoMode === true;
  const cleanPassword = typeof password === "string" ? password.trim() : "";

  if (autoExecute && !isExplicitDemo && !cleanPassword) {
    const err = new Error(
      "كلمة المرور مطلوبة للتنفيذ التلقائي الحي، أو يجب تفعيل وضع المحاكاة (demoMode: true).",
    );
    err.statusCode = 400;
    err.code = "PASSWORD_REQUIRED";
    throw err;
  }

  const checkTimestamp = new Date().toISOString();
  const seatsStatus = await checkTargetSeatsAvailability(targetSeats);

  const openedSeats = seatsStatus.filter(
    (s) => !s.isFull && (s.available === null || s.available > 0),
  );
  let registrationResult = null;

  if (autoExecute && openedSeats.length > 0) {
    const circuit = edugateCircuitBreaker.canExecute();
    if (!circuit.allowed) {
      return {
        checkedAt: checkTimestamp,
        totalChecked: seatsStatus.length,
        openedCount: openedSeats.length,
        openedSeats,
        allSeats: seatsStatus,
        registrationAttempted: false,
        registrationResult: {
          success: false,
          message: circuit.reason,
        },
      };
    }

    const firstOpened = openedSeats[0];
    const targetPlans = normalizePlansInput(plan, firstOpened);

    registrationResult = await executeRegistrationBatch({
      studentId,
      password: isExplicitDemo ? undefined : cleanPassword,
      plans: targetPlans,
      semester,
      options: {
        targetPlan: "A",
        demoMode: isExplicitDemo,
        autoFallbackOnFull: true,
        semester,
      },
    });
  }

  return {
    checkedAt: checkTimestamp,
    totalChecked: seatsStatus.length,
    openedCount: openedSeats.length,
    openedSeats,
    allSeats: seatsStatus,
    registrationAttempted: Boolean(autoExecute && openedSeats.length > 0),
    registrationResult,
  };
}

export {
  sqliteSaveTrackedSeats,
  sqliteGetTrackedSeats,
  sqliteRemoveTrackedSeat,
};
