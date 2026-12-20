import type { Course, ScheduleEntry } from "../../data";
import {
  autoDetermineItemPriority,
  checkPlanCreditLimits,
  checkPlanFinancialBalance,
  checkPlanPrerequisites,
  validatePlanCollisions,
  type PlanDiagnostic,
  type PlanKey,
  type RegistrationExecutionSummary,
  type RegistrationPlan,
  type RegistrationSectionItem,
} from "../../core/semesterRegistration";
import { isPrerequisiteSatisfied } from "../../core/courseProgress";
import {
  normalizeDayKey,
  parseTimeToMinutes,
} from "../../core/scheduleTimeParser";
import type { CatalogCourse } from "../../services/scheduleSolver";
import {
  decimalHoursToTimeString,
  extractTimesFromItem,
  type CourseSectionInfo,
  type RegistrationCourse,
} from "./registrationHelpers";

export function normalizeCatalogCourseId(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
}

function findCourseByNormalizedId(
  courseMap: Map<string, RegistrationCourse>,
  normalizedId: string,
): RegistrationCourse | undefined {
  if (!normalizedId) return undefined;
  const direct = courseMap.get(normalizedId);
  if (direct) return direct;
  for (const [key, course] of courseMap.entries()) {
    if (normalizeCatalogCourseId(key) === normalizedId) return course;
  }
  return undefined;
}

export function convertWeeklyScheduleToRegistrationItems(
  currentWeeklySchedule: Record<string, ScheduleEntry>,
  courseMap: Map<string, RegistrationCourse>,
  formatTimeText: (entry: ScheduleEntry) => string,
  toBlocks: (entry: ScheduleEntry) => RegistrationSectionItem["blocks"],
): RegistrationSectionItem[] {
  const importedItems: RegistrationSectionItem[] = [];
  for (const [courseId, entry] of Object.entries(currentWeeklySchedule)) {
    const normalizedCourseId = normalizeCatalogCourseId(courseId);
    const course =
      findCourseByNormalizedId(courseMap, normalizedCourseId) ??
      courseMap.get(courseId);
    const resolvedCourseId = course?.id || normalizedCourseId || courseId;
    const courseName = course?.name || courseId;
    const credits = course?.credits || 3;
    const section = entry.section || "1";
    importedItems.push({
      courseId: resolvedCourseId,
      courseName,
      section,
      credits,
      instructor: entry.instructor,
      room: entry.room,
      timeText: formatTimeText(entry),
      priority: autoDetermineItemPriority({
        credits,
        category: course?.category,
        courseName,
      }),
      category: course?.category,
      isOnline: entry.isOnline,
      blocks: toBlocks(entry),
    });
  }
  return importedItems;
}

export function copyPlanItemsWithAlternativeSections(
  items: RegistrationSectionItem[],
  courseMap: Map<string, RegistrationCourse>,
): RegistrationSectionItem[] {
  return items.map((item) => {
    const course = courseMap.get(item.courseId);
    const sections = course?.sections || [];
    let nextSec = String(parseInt(item.section, 10) + 1 || "2");
    let matchedSec: CourseSectionInfo | undefined;
    if (sections.length > 1) {
      const currentIdx = sections.findIndex(
        (s) => String(s.sec).trim() === String(item.section).trim(),
      );
      if (currentIdx >= 0 && currentIdx + 1 < sections.length) {
        matchedSec = sections[currentIdx + 1];
        if (matchedSec) {
          nextSec = String(matchedSec.sec);
        }
      }
    }
    return {
      ...item,
      section: nextSec,
      ...(matchedSec
        ? {
            instructor: matchedSec.instructor || item.instructor,
            timeText: formatSectionBlocksText(matchedSec),
            room: matchedSec.room || item.room,
            blocks: matchedSec.blocks?.map((b) => ({
              days: b.days || [],
              start: Number(b.start) || 0,
              end: Number(b.end) || 0,
              rawTime: b.rawTime,
            })),
          }
        : {}),
    };
  });
}

export function buildWeeklyScheduleFromSummary(
  summary: RegistrationExecutionSummary,
  sourcePlans: Record<PlanKey, RegistrationPlan>,
  fallbackPlan: RegistrationPlan,
): Record<string, ScheduleEntry> {
  const newSched: Record<string, ScheduleEntry> = {};
  for (const item of summary.items) {
    if (item.status === "registered") {
      const planItem =
        sourcePlans[item.effectivePlan]?.items.find(
          (i) => i.courseId === item.courseId,
        ) || fallbackPlan.items.find((i) => i.courseId === item.courseId);

      const extracted = extractTimesFromItem(planItem || {});
      newSched[item.courseId] = {
        day: extracted.days[0] || "",
        startTime: extracted.startTime,
        endTime: extracted.endTime,
        section: item.effectiveSection,
        instructor: planItem?.instructor,
        room: planItem?.room,
        days: extracted.days,
        isOnline: extracted.isOnline,
        ...(extracted.blocks.length > 0 ? { blocks: extracted.blocks } : {}),
      } as ScheduleEntry;
    }
  }
  return newSched;
}

export function computeRegistrationDiagnostics(params: {
  plan: RegistrationPlan;
  passedCourseIds: ReadonlySet<string>;
  mergedCourses: RegistrationCourse[];
  financialBalance: string | undefined;
  hourlyRate: number;
  selectedSemester: string;
  hasAcademicWarning: boolean;
  gpa: number | undefined;
}): PlanDiagnostic[] {
  const {
    plan,
    passedCourseIds,
    mergedCourses,
    financialBalance,
    hourlyRate,
    selectedSemester,
    hasAcademicWarning,
    gpa,
  } = params;
  const collisions = validatePlanCollisions(plan.items);
  const prereqs = checkPlanPrerequisites(
    plan.items,
    passedCourseIds,
    mergedCourses,
  );
  const creditDiags = checkPlanCreditLimits(
    plan.totalCredits,
    selectedSemester,
    { hasAcademicWarning, gpa },
  );
  const fin = checkPlanFinancialBalance(
    plan.totalCredits,
    financialBalance,
    hourlyRate,
  );
  const list: PlanDiagnostic[] = [...collisions, ...prereqs, ...creditDiags];
  if (fin.diagnostic) list.push(fin.diagnostic);
  return list;
}

export function formatSectionBlocksText(sec?: CourseSectionInfo): string {
  if (!sec) return "حسب جدول الشعبة";
  if (sec.timeText && sec.timeText.trim() !== "") return sec.timeText;
  if (!Array.isArray(sec.blocks) || sec.blocks.length === 0) {
    return sec.isOnline ? "تعليم إلكتروني" : "حسب جدول الشعبة";
  }

  const parts = sec.blocks
    .map((b) => {
      const daysStr = (b.days || []).join("، ");
      const timeStr =
        b.rawTime ||
        (Number(b.start) > 0 || Number(b.end) > 0
          ? `${decimalHoursToTimeString(b.start)}-${decimalHoursToTimeString(b.end)}`
          : "");
      if (daysStr && timeStr) return `${timeStr} ${daysStr}`;
      return timeStr || daysStr;
    })
    .filter(Boolean);

  return parts.length > 0 ? parts.join(" | ") : "حسب جدول الشعبة";
}

export function buildRegistrationItemFromCourse(
  course: RegistrationCourse,
  sectionOverride?: string,
): RegistrationSectionItem {
  const sections = course.sections || [];
  const chosenSec =
    sectionOverride || (sections[0] ? String(sections[0].sec) : "1");
  const secObj = sections.find(
    (s) => String(s.sec).trim() === String(chosenSec).trim(),
  );
  const autoPri = autoDetermineItemPriority({
    credits: course.credits || 3,
    category: course.category,
    courseName: course.name,
  });

  return {
    courseId: course.id,
    courseName: course.name,
    section: chosenSec,
    credits: course.credits || 3,
    priority: autoPri,
    category: course.category,
    instructor: secObj?.instructor,
    timeText: formatSectionBlocksText(secObj),
    room: secObj?.room,
    isOnline: secObj?.isOnline,
    blocks: secObj?.blocks?.map((b) => ({
      days: b.days || [],
      start: Number(b.start) || 0,
      end: Number(b.end) || 0,
      rawTime: b.rawTime,
      ...(b.isOnline !== undefined ? { isOnline: b.isOnline } : {}),
    })),
  };
}

export function mergeCatalogIntoCourses(
  planCourses: (Course | RegistrationCourse)[],
  catalogCourses: CatalogCourse[],
): {
  mergedCourses: RegistrationCourse[];
  catalogCoursesMap: Map<string, RegistrationCourse>;
} {
  const normalizeId = normalizeCatalogCourseId;
  const catalogById = new Map<string, CatalogCourse>();
  for (const cat of catalogCourses) {
    if (cat?.id) {
      catalogById.set(normalizeId(cat.id), cat);
    }
  }

  const seenIds = new Set<string>();
  const mergedCourses: RegistrationCourse[] = [];

  for (const rawCourse of planCourses) {
    const id = normalizeId(rawCourse.id);
    seenIds.add(id);
    const catalogMatch = catalogById.get(id);
    const existingSections = (rawCourse as RegistrationCourse).sections;
    const catalogSections = catalogMatch?.sections as
      CourseSectionInfo[] | undefined;

    const resolvedSections =
      catalogSections && catalogSections.length > 0
        ? catalogSections
        : existingSections && existingSections.length > 0
          ? existingSections
          : catalogSections || existingSections || [];

    mergedCourses.push({
      ...rawCourse,
      id,
      name: rawCourse.name || catalogMatch?.name || id,
      category:
        rawCourse.category ||
        catalogMatch?.category ||
        catalogMatch?.type ||
        "متطلب تخصص",
      sections: resolvedSections,
    });
  }

  for (const cat of catalogCourses) {
    const id = normalizeId(cat.id);
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    mergedCourses.push({
      id,
      name: cat.name || id,
      prerequisites: Array.isArray((cat as any).prerequisites)
        ? (cat as any).prerequisites
        : [],
      credits:
        typeof (cat as any).credits === "number" &&
        Number.isFinite((cat as any).credits)
          ? (cat as any).credits
          : 3,
      category: cat.category || cat.type || "متطلب جامعة اختياري",
      sections: (cat.sections as CourseSectionInfo[] | undefined) || [],
    });
  }

  const catalogCoursesMap = new Map<string, RegistrationCourse>(
    mergedCourses.map((c) => [c.id, c]),
  );

  return { mergedCourses, catalogCoursesMap };
}

function isBlockOnline(
  block: {
    days?: string[];
    start?: number;
    end?: number;
    rawTime?: string;
    isOnline?: boolean;
  },
  section?: { room?: string; timeText?: string; isOnline?: boolean },
): boolean {
  if (block.isOnline || section?.isOnline) return true;
  const room = String(section?.room || "").trim();
  const timeText = String(
    section?.timeText || block.rawTime || "",
  ).toLowerCase();
  if (
    /^\d{4,5}$/.test(room) ||
    room.includes("5000") ||
    room.includes("10000") ||
    timeText.includes("الكتروني") ||
    timeText.includes("online")
  ) {
    return true;
  }
  return (
    !block.days ||
    block.days.length === 0 ||
    (block.start === 0 && block.end === 0)
  );
}

export function findCompatibleElectives(
  courses: RegistrationCourse[],
  currentPlanItems: RegistrationSectionItem[],
  passedCourseIds: ReadonlySet<string>,
  limit = 6,
): Array<{
  course: RegistrationCourse;
  compatibleSection: string;
  timeText: string;
}> {
  const currentPlannedIds = new Set(currentPlanItems.map((i) => i.courseId));
  const currentBlocks = currentPlanItems.flatMap((item) =>
    (item.blocks || []).map((b) => ({
      block: b,
      room: item.room,
      timeText: item.timeText,
      isOnline: item.isOnline,
    })),
  );

  const candidates = courses.filter((c) => {
    if (passedCourseIds.has(c.id) || currentPlannedIds.has(c.id)) return false;
    const cat = c.category || "";
    if (!cat.includes("اختياري") && !cat.includes("حرة")) return false;
    if (c.prerequisites && c.prerequisites.length > 0) {
      const hasAllPrereqs = c.prerequisites.every((prereqRule) =>
        isPrerequisiteSatisfied(prereqRule, passedCourseIds),
      );
      if (!hasAllPrereqs) return false;
    }
    return true;
  });

  const results: Array<{
    course: RegistrationCourse;
    compatibleSection: string;
    timeText: string;
  }> = [];

  for (const c of candidates) {
    for (const s of c.sections || []) {
      let hasConflict = false;
      for (const b of s.blocks || []) {
        if (isBlockOnline(b, s)) continue;
        const bStart = parseTimeToMinutes(b.start);
        const bEnd = parseTimeToMinutes(b.end);
        if (bStart === null || bEnd === null || bEnd <= bStart) continue;

        for (const cbEntry of currentBlocks) {
          if (isBlockOnline(cbEntry.block, cbEntry)) continue;
          const cbStart = parseTimeToMinutes(cbEntry.block.start);
          const cbEnd = parseTimeToMinutes(cbEntry.block.end);
          if (cbStart === null || cbEnd === null || cbEnd <= cbStart) continue;

          const dayOverlap = (b.days || []).some((d) => {
            const normD = normalizeDayKey(d);
            return (cbEntry.block.days || []).some(
              (cd) => normD !== null && normD === normalizeDayKey(cd),
            );
          });

          if (dayOverlap && bStart < cbEnd && bEnd > cbStart) {
            hasConflict = true;
            break;
          }
        }
        if (hasConflict) break;
      }

      if (!hasConflict) {
        results.push({
          course: c,
          compatibleSection: String(s.sec),
          timeText: formatSectionBlocksText(s),
        });
        break;
      }
    }
    if (results.length >= limit) break;
  }

  return results;
}
