import { normalizeDayKey, parseTimeToMinutes } from "../scheduleTimeParser";
import { isSectionClosed as isSectionStatusClosed } from "../seatTracker";
import {
  isRegistrationBlockOnline,
  isRegistrationItemOnline,
} from "./planValidation";
import type {
  PlanKey,
  RegistrationPlan,
  RegistrationSectionItem,
  SectionSaturationInfo,
} from "./types";

/**
 * Resolves a fallback section for a course:
 * 1. Checks if the current plan item defines a reserveSection fallback.
 * 2. Cascades across Plans B and C if no reserveSection or if cascading further.
 */
export function resolveCascadingFallback(
  courseId: string,
  currentPlan: PlanKey,
  plans: Record<PlanKey, RegistrationPlan>,
): {
  fallbackPlan: PlanKey;
  item: RegistrationSectionItem;
  isReserveSection?: boolean;
} | null {
  const currentItem = plans[currentPlan]?.items?.find(
    (i) => i.courseId === courseId,
  );
  if (
    currentItem &&
    currentItem.reserveSection &&
    currentItem.reserveSection.trim() !== "" &&
    currentItem.reserveSection.trim() !== currentItem.section.trim()
  ) {
    return {
      fallbackPlan: currentPlan,
      item: {
        ...currentItem,
        section: currentItem.reserveSection.trim(),
      },
      isReserveSection: true,
    };
  }

  const planOrder: PlanKey[] =
    currentPlan === "A" ? ["B", "C"] : currentPlan === "B" ? ["C"] : [];

  for (const nextPlan of planOrder) {
    const candidate = plans[nextPlan]?.items?.find(
      (i) => i.courseId === courseId,
    );
    if (candidate) {
      return { fallbackPlan: nextPlan, item: candidate };
    }
  }

  return null;
}

/**
 * Sorts registration items by critical priority (labs, single-sections, limited-seat first).
 */
export function sortRegistrationItemsByPriority(
  items: RegistrationSectionItem[],
): RegistrationSectionItem[] {
  return [...items].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    if (a.credits === 1 && b.credits > 1) return -1;
    if (b.credits === 1 && a.credits > 1) return 1;
    const aIsCore = (a.category || "").includes("إجباري");
    const bIsCore = (b.category || "").includes("إجباري");
    if (aIsCore && !bIsCore) return -1;
    if (!aIsCore && bIsCore) return 1;
    const nameDiff = a.courseName.localeCompare(b.courseName, "ar");
    if (nameDiff !== 0) return nameDiff;
    const idDiff = String(a.courseId).localeCompare(String(b.courseId));
    if (idDiff !== 0) return idDiff;
    return String(a.section).localeCompare(String(b.section));
  });
}

/**
 * Calculates total gap hours (waiting time between lectures) for a plan across weekdays (Saturday-Thursday).
 */
export function calculatePlanGaps(items: RegistrationSectionItem[]): {
  totalGapHours: number;
  dayGaps: Record<string, number>;
} {
  const weekdays = [
    "السبت",
    "الأحد",
    "الاثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
  ];
  const dayGaps: Record<string, number> = {};
  let totalGapMinutes = 0;

  for (const day of weekdays) {
    const dayKey = normalizeDayKey(day);
    const dayBlocks: Array<{ start: number; end: number }> = [];

    for (const item of items) {
      if (isRegistrationItemOnline(item)) continue;
      if (!item.blocks) continue;
      for (const b of item.blocks) {
        if (isRegistrationBlockOnline(b)) continue;
        const matchesDay = b.days.some((d) => normalizeDayKey(d) === dayKey);
        if (!matchesDay) continue;

        const startMin = parseTimeToMinutes(b.start);
        const endMin = parseTimeToMinutes(b.end);
        if (startMin !== null && endMin !== null && endMin > startMin) {
          dayBlocks.push({ start: startMin, end: endMin });
        }
      }
    }

    if (dayBlocks.length <= 1) {
      dayGaps[day] = 0;
      continue;
    }

    dayBlocks.sort((a, b) => a.start - b.start);
    let currentDayGapMinutes = 0;
    let currentMaxEnd = dayBlocks[0]?.end ?? 0;

    for (let i = 1; i < dayBlocks.length; i++) {
      const nextBlock = dayBlocks[i];
      if (!nextBlock) continue;
      const gap = nextBlock.start - currentMaxEnd;
      if (gap > 0) {
        currentDayGapMinutes += gap;
      }
      currentMaxEnd = Math.max(currentMaxEnd, nextBlock.end);
    }

    const roundedGap = Math.round((currentDayGapMinutes / 60) * 10) / 10;
    dayGaps[day] = roundedGap;
    totalGapMinutes += currentDayGapMinutes;
  }

  return {
    totalGapHours: Math.round((totalGapMinutes / 60) * 10) / 10,
    dayGaps,
  };
}

/**
 * Automatically calculates a recommended priority level (1 = critical/lab, 2 = standard, 3 = elective).
 */
export function autoDetermineItemPriority(item: {
  credits: number;
  category?: string;
  courseName?: string;
}): number {
  if (item.credits === 1) return 1;
  const cat = item.category || "";
  if (cat.includes("تخصص إجباري") || cat.includes("كلية إجباري")) return 1;
  if (cat.includes("اختياري") || cat.includes("حرة")) return 3;
  return 2;
}

/**
 * Compares Plans A, B, and C side-by-side to show section differences and credits.
 */
export function comparePlansSideBySide(
  plans: Record<PlanKey, RegistrationPlan>,
): {
  courses: Array<{
    courseId: string;
    courseName: string;
    credits: number;
    sectionA?: string;
    sectionB?: string;
    sectionC?: string;
    isIdentical: boolean;
  }>;
  metrics: Record<
    PlanKey,
    {
      totalCredits: number;
      totalCourses: number;
      totalGaps: number;
    }
  >;
} {
  const courseMap = new Map<
    string,
    { courseId: string; courseName: string; credits: number }
  >();

  for (const key of ["A", "B", "C"] as PlanKey[]) {
    for (const item of plans[key]?.items || []) {
      if (!courseMap.has(item.courseId)) {
        courseMap.set(item.courseId, {
          courseId: item.courseId,
          courseName: item.courseName,
          credits: item.credits,
        });
      }
    }
  }

  const courses = Array.from(courseMap.values()).map((c) => {
    const secA = plans.A?.items?.find(
      (i) => i.courseId === c.courseId,
    )?.section;
    const secB = plans.B?.items?.find(
      (i) => i.courseId === c.courseId,
    )?.section;
    const secC = plans.C?.items?.find(
      (i) => i.courseId === c.courseId,
    )?.section;
    const isIdentical = secA === secB && secB === secC;

    return {
      courseId: c.courseId,
      courseName: c.courseName,
      credits: c.credits,
      sectionA: secA,
      sectionB: secB,
      sectionC: secC,
      isIdentical,
    };
  });

  const metrics: Record<
    PlanKey,
    { totalCredits: number; totalCourses: number; totalGaps: number }
  > = {
    A: {
      totalCredits: plans.A?.totalCredits || 0,
      totalCourses: plans.A?.items?.length || 0,
      totalGaps: calculatePlanGaps(plans.A?.items || []).totalGapHours,
    },
    B: {
      totalCredits: plans.B?.totalCredits || 0,
      totalCourses: plans.B?.items?.length || 0,
      totalGaps: calculatePlanGaps(plans.B?.items || []).totalGapHours,
    },
    C: {
      totalCredits: plans.C?.totalCredits || 0,
      totalCourses: plans.C?.items?.length || 0,
      totalGaps: calculatePlanGaps(plans.C?.items || []).totalGapHours,
    },
  };

  return { courses, metrics };
}

/**
 * Swaps item priority order up or down (Point 26).
 */
export function movePlanItemPriority(
  items: RegistrationSectionItem[],
  courseId: string,
  direction: "up" | "down",
): RegistrationSectionItem[] {
  const index = items.findIndex((i) => i.courseId === courseId);
  if (index === -1) return items;
  if (direction === "up" && index === 0) return items;
  if (direction === "down" && index === items.length - 1) return items;

  const targetIndex = direction === "up" ? index - 1 : index + 1;
  const newItems = [...items];
  const temp = newItems[index];
  const target = newItems[targetIndex];
  if (!temp || !target) return items;
  newItems[index] = target;
  newItems[targetIndex] = temp;

  return newItems.map((item, idx) => ({
    ...item,
    priority: idx + 1,
  }));
}

/**
 * Section saturation calculator (Point 15).
 */
export function calculateSectionSaturation(
  registered: number = 0,
  capacity: number = 40,
): SectionSaturationInfo {
  const safeCap = Math.max(1, capacity);
  const safeReg = Math.max(0, registered);
  const available = Math.max(0, safeCap - safeReg);
  const percent = Math.min(100, Math.round((safeReg / safeCap) * 100));

  let status: "open" | "critical" | "full" = "open";
  let badgeText = `${available} مقعد متاح`;

  if (available === 0 || safeReg >= safeCap) {
    status = "full";
    badgeText = "ممتلئة بالكامل";
  } else if (available <= 2) {
    status = "critical";
    badgeText = `حرجة - مهددة بالإغلاق (بقي ${available} مقعد)`;
  } else if (percent >= 85 || available <= 5) {
    status = "critical";
    badgeText = `مهددة بالإغلاق (${available} مقاعد)`;
  }

  return {
    registered: safeReg,
    capacity: safeCap,
    available,
    percent,
    status,
    badgeText,
  };
}

/**
 * Checks if a section is closed (explicit closed status or capacity reached) - Point 4.
 */
export function isSectionClosed(
  registered?: number | null,
  capacity?: number | null,
  status?: string | null,
): boolean {
  if (status && isSectionStatusClosed(status)) {
    return true;
  }
  if (
    capacity !== undefined &&
    capacity !== null &&
    registered !== undefined &&
    registered !== null &&
    Number.isFinite(capacity) &&
    Number.isFinite(registered)
  ) {
    return registered >= capacity;
  }
  return false;
}

/**
 * Filters sections by meeting pattern (2 days vs 3 days) - Point 6.
 */
export function filterSectionsByMeetingPattern<
  T extends { blocks?: Array<{ days?: string[] }> },
>(sections: T[], pattern: "all" | "2days" | "3days"): T[] {
  if (pattern === "all") return sections;
  return sections.filter((sec) => {
    const days = new Set<string>();
    (sec.blocks || []).forEach((b) => {
      (b.days || []).forEach((d) => {
        const k = normalizeDayKey(d);
        if (k) days.add(k);
      });
    });
    if (pattern === "2days") {
      return days.size === 2;
    }
    if (pattern === "3days") {
      return days.size === 3;
    }
    return true;
  });
}
