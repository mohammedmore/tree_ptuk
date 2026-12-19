import type { Course } from "../../data";
import type { StudentSyncProfile } from "../../services/studentService";
import { normalizeArabicText } from "../../utils";
import { getStudentCreditLimits } from "../academicPolicy";
import { isPrerequisiteSatisfied } from "../courseProgress";
import { normalizeDayKey, parseTimeToMinutes } from "../scheduleTimeParser";
import { DEFAULT_CREDIT_HOUR_COST } from "./planStorage";
import type { PlanDiagnostic, RegistrationSectionItem } from "./types";

const VIRTUAL_ONLINE_ROOMS = new Set([
  "1000",
  "2050",
  "5000",
  "10000",
  "11111",
]);

function hasOnlineKeyword(text: string): boolean {
  const norm = normalizeArabicText(text);
  return (
    norm.includes("الكتروني") ||
    norm.includes("online") ||
    norm.includes("عن بعد") ||
    norm.includes("moodle") ||
    norm.includes("مسجل")
  );
}

export function isRegistrationItemOnline(
  item: RegistrationSectionItem,
): boolean {
  if (item.isOnline === true) return true;
  const r = (item.room || "").trim();
  if (
    VIRTUAL_ONLINE_ROOMS.has(r) ||
    r.includes("5000") ||
    r.includes("10000")
  ) {
    return true;
  }
  return hasOnlineKeyword(`${item.timeText || ""} ${r}`);
}

export function isRegistrationBlockOnline(b: {
  isOnline?: boolean;
  room?: string;
  rawTime?: string;
  days?: string[];
  start?: number;
  end?: number;
}): boolean {
  if (b.isOnline === true) return true;
  if (b.start === 0 && b.end === 0) return true;
  if (!b.days || b.days.length === 0) return true;
  const r = (b.room || "").trim();
  if (
    VIRTUAL_ONLINE_ROOMS.has(r) ||
    r.includes("5000") ||
    r.includes("10000")
  ) {
    return true;
  }
  if (
    typeof b.start === "number" &&
    ((b.start >= 16 && b.start <= 24) || b.start >= 16 * 60)
  ) {
    return true;
  }
  return hasOnlineKeyword(`${b.rawTime || ""} ${r}`);
}

/**
 * Checks for time collisions between sections inside a plan.
 */
export function validatePlanCollisions(
  items: RegistrationSectionItem[],
): PlanDiagnostic[] {
  const diagnostics: PlanDiagnostic[] = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (!a || !b) continue;

      if (isRegistrationItemOnline(a) || isRegistrationItemOnline(b)) {
        continue;
      }

      if (
        !a.blocks ||
        !b.blocks ||
        a.blocks.length === 0 ||
        b.blocks.length === 0
      ) {
        continue;
      }

      let pairHasConflict = false;
      for (const blockA of a.blocks) {
        if (isRegistrationBlockOnline(blockA)) continue;
        const startA = parseTimeToMinutes(blockA.start);
        const endA = parseTimeToMinutes(blockA.end);
        if (startA === null || endA === null || endA <= startA) continue;

        for (const blockB of b.blocks) {
          if (isRegistrationBlockOnline(blockB)) continue;
          const startB = parseTimeToMinutes(blockB.start);
          const endB = parseTimeToMinutes(blockB.end);
          if (startB === null || endB === null || endB <= startB) continue;

          const commonDays = (blockA.days || []).some((dayA) => {
            const normA = normalizeDayKey(dayA);
            return (blockB.days || []).some(
              (dayB) => normA !== null && normA === normalizeDayKey(dayB),
            );
          });

          if (commonDays && startA < endB && startB < endA) {
            diagnostics.push({
              type: "error",
              code: "TIME_CONFLICT",
              title: "تعارض في أوقات المحاضرات",
              detail: `يوجد تعارض زمني بين مساق "${a.courseName}" (شعبة ${a.section}) ومساق "${b.courseName}" (شعبة ${b.section}).`,
              courseId: a.courseId,
              suggestedAction: `اختر شعبة بديلة لمساق ${b.courseName} لتفادي رفض التسجيل تلقائياً.`,
            });
            pairHasConflict = true;
            break;
          }
        }
        if (pairHasConflict) break;
      }
    }
  }

  return diagnostics;
}

/**
 * Validates course prerequisites against student passed courses (supports OR prerequisites).
 */
export function checkPlanPrerequisites(
  items: RegistrationSectionItem[],
  passedCourseIds: ReadonlySet<string>,
  catalogCourses: readonly Course[],
): PlanDiagnostic[] {
  const diagnostics: PlanDiagnostic[] = [];
  const courseMap = new Map(catalogCourses.map((c) => [c.id, c]));

  for (const item of items) {
    const course = courseMap.get(item.courseId);
    if (
      !course ||
      !Array.isArray(course.prerequisites) ||
      course.prerequisites.length === 0
    ) {
      continue;
    }

    const missingPrereqs: string[] = [];
    for (const prereqRule of course.prerequisites) {
      if (!isPrerequisiteSatisfied(prereqRule, passedCourseIds)) {
        const altNames = prereqRule
          .split(/[/|]|\s+OR\s+/i)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((altId) => courseMap.get(altId)?.name || altId);
        missingPrereqs.push(altNames.join(" أو ") || prereqRule);
      }
    }

    if (missingPrereqs.length > 0) {
      diagnostics.push({
        type: "error",
        code: "PREREQ_MISSING",
        title: "عدم استيفاء المتطلب السابق",
        detail: `مساق "${item.courseName}" يتطلب اجتياز: ${missingPrereqs.join("، ")}.`,
        courseId: item.courseId,
        suggestedAction:
          "لا يمكن تثبيت هذه الشعبة حتى يتم إنهاء المتطلبات السابقة أولاً.",
      });
    }
  }

  return diagnostics;
}

/**
 * Parses financial balance text and checks whether it covers tuition cost.
 */
export function checkPlanFinancialBalance(
  totalCredits: number,
  financialBalanceText?: string,
  creditHourCost: number = DEFAULT_CREDIT_HOUR_COST,
): {
  isSufficient: boolean;
  balanceNum: number;
  requiredCost: number;
  deficit: number;
  diagnostic?: PlanDiagnostic;
} {
  const safeCredits = Math.max(
    0,
    Number.isFinite(totalCredits) ? totalCredits : 0,
  );
  const safeCost = Math.max(
    0,
    Number.isFinite(creditHourCost) ? creditHourCost : DEFAULT_CREDIT_HOUR_COST,
  );
  const requiredCost = safeCredits * safeCost;
  let balanceNum = 0;

  if (financialBalanceText) {
    const normalizedText = financialBalanceText
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/,/g, "");
    const digitsMatch = normalizedText.match(/-?\d+(?:\.\d+)?/);
    if (digitsMatch) {
      balanceNum = parseFloat(digitsMatch[0]);
      if (normalizedText.includes("مدين") && balanceNum > 0) {
        balanceNum = -balanceNum;
      }
    }
  }

  const deficit = Math.max(0, requiredCost - balanceNum);
  const isSufficient = balanceNum >= requiredCost || requiredCost === 0;

  let diagnostic: PlanDiagnostic | undefined;
  if (!isSufficient && deficit > 0) {
    diagnostic = {
      type: "warning",
      code: "INSUFFICIENT_FUNDS",
      title: "الرصيد المالي غير كافٍ لتثبيت التسجيل",
      detail: `رصيدك الجامعي الحالي (${balanceNum} د.أ) أقل من تكلفة الساعات المطلوبة (${requiredCost} د.أ). النقص المالي التقديري: ${deficit} د.أ.`,
      suggestedAction:
        "ينصح بتسديد رسوم الساعات مسبقاً لدى الدائرة المالية أو عبر قنوات الدفع الإلكتروني لتفادي رفض تثبيت الشعب.",
    };
  }

  return {
    isSufficient,
    balanceNum,
    requiredCost,
    deficit,
    diagnostic,
  };
}

/**
 * Validates plan credit load against PTUK academic regulations via shared AcademicPolicy.
 */
export function checkPlanCreditLimits(
  totalCredits: number,
  semester: string = "",
  options: {
    hasAcademicWarning?: boolean;
    isGraduating?: boolean;
    gpa?: number;
  } = {},
): PlanDiagnostic[] {
  const diagnostics: PlanDiagnostic[] = [];
  const limits = getStudentCreditLimits({
    student: {
      gpa: options.gpa,
      academicWarning: options.hasAcademicWarning ? "إنذار" : undefined,
    } as StudentSyncProfile,
    semesterName: semester,
    isSummer: semester.includes("الصيفي") || semester.includes("صيفي"),
    isGraduating: options.isGraduating,
  });

  if (totalCredits > limits.maxCredits) {
    diagnostics.push({
      type: "error",
      code: "CREDIT_LIMIT_EXCEEDED",
      title: "تجاوز الحد الأعلى للعبء الدراسي",
      detail: `إجمالي الساعات المحددة (${totalCredits} س) يتجاوز الحد الأقصى المسموح به رسمياً (${limits.maxCredits} س)${
        limits.hasAcademicWarning
          ? " للطالب الواقع تحت الملاحظة الأكاديمية"
          : limits.isSummer
            ? " في الفصل الصيفي"
            : ""
      }.`,
      suggestedAction: `احذف أو انقل بعض المواد البديلة إلى الخطة (ب) لتخفيض العبء إلى ${limits.maxCredits} ساعة كحد أقصى.`,
    });
  } else if (totalCredits > 0 && totalCredits < limits.minCredits) {
    diagnostics.push({
      type: "warning",
      code: "CREDIT_LIMIT_EXCEEDED",
      title: "أقل من الحد الأدنى للعبء الدراسي",
      detail: `إجمالي الساعات المسجلة (${totalCredits} س) أقل من الحد الأدنى للعبء الدراسي الفصلي (${limits.minCredits} س) وفق تعليمات خضوري.`,
      suggestedAction:
        "أضف مساقاً إضافياً للوصول للحد الأدنى (12 ساعة) لتجنب تأخير التخرج أو مشاكل تثبيت القسط.",
    });
  }

  return diagnostics;
}

/**
 * Detects whether a candidate section introduces a time conflict with existing items.
 */
export function checkSectionTimeConflict(
  candidateBlocks:
    | {
        days?: string[];
        start: number;
        end: number;
        isOnline?: boolean;
        room?: string;
        rawTime?: string;
      }[]
    | undefined,
  existingItems: RegistrationSectionItem[],
  ignoreCourseId?: string,
): { hasConflict: boolean; conflictingCourseName?: string } {
  if (!candidateBlocks || candidateBlocks.length === 0) {
    return { hasConflict: false };
  }

  for (const item of existingItems) {
    if (ignoreCourseId && item.courseId === ignoreCourseId) continue;
    if (!item.blocks || item.blocks.length === 0) continue;
    if (isRegistrationItemOnline(item)) continue;

    for (const candBlock of candidateBlocks) {
      if (isRegistrationBlockOnline(candBlock)) continue;
      const cStart = parseTimeToMinutes(candBlock.start);
      const cEnd = parseTimeToMinutes(candBlock.end);
      if (cStart === null || cEnd === null || cEnd <= cStart) continue;

      for (const itemBlock of item.blocks) {
        if (isRegistrationBlockOnline(itemBlock)) continue;
        const iStart = parseTimeToMinutes(itemBlock.start);
        const iEnd = parseTimeToMinutes(itemBlock.end);
        if (iStart === null || iEnd === null || iEnd <= iStart) continue;

        const commonDays = (candBlock.days || []).some((dayA) => {
          const normA = normalizeDayKey(dayA);
          return (itemBlock.days || []).some(
            (dayB) => normA !== null && normA === normalizeDayKey(dayB),
          );
        });

        if (commonDays && cStart < iEnd && iStart < cEnd) {
          return {
            hasConflict: true,
            conflictingCourseName: item.courseName,
          };
        }
      }
    }
  }

  return { hasConflict: false };
}
