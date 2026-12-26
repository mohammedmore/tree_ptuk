import {
  categoryRequirements as defaultCategoryRequirements,
  type Course,
} from "../../data";
import { TOTAL_CREDITS, getYearOfCourse, isCseMajor } from "../../constants";
import type { AdvisoryPlanResult } from "../../core/advisoryPlan";
import { calculateGPA } from "../../core/courseProgress";
import { fetchMajorPlan, setActiveMajorId } from "../../services/majorService";
import { getCachedStudentProfile } from "../../services/studentService";
import { useAcademicStore } from "../../stores";
import { normalizeArabicText } from "../../utils";

export function resolvePlanTotalDegreeCredits(params: {
  externalTotalDegreeCredits?: number;
  effectiveCategoryRequirements: Record<string, number>;
  activeMajorId?: string;
}): number {
  const {
    externalTotalDegreeCredits,
    effectiveCategoryRequirements,
    activeMajorId,
  } = params;
  if (
    externalTotalDegreeCredits &&
    externalTotalDegreeCredits >= 60 &&
    externalTotalDegreeCredits <= 260
  ) {
    return externalTotalDegreeCredits;
  }
  const sum = Object.entries(effectiveCategoryRequirements).reduce(
    (acc, [cat, val]) =>
      cat.includes("استدراكي")
        ? acc
        : acc + (typeof val === "number" ? val : 0),
    0,
  );
  if (sum >= 60 && sum <= 260) return sum;
  const student = getCachedStudentProfile();
  if (
    student?.totalCredits &&
    student.totalCredits >= 60 &&
    student.totalCredits <= 260 &&
    (!activeMajorId || !student.majorId || student.majorId === activeMajorId)
  ) {
    return student.totalCredits;
  }
  return isCseMajor(activeMajorId) ? TOTAL_CREDITS : 132;
}

export function resolvePlanCurrentGpa(params: {
  courses: Course[];
  courseGrades: Record<string, number>;
  completedCourses: Set<string>;
  failedCourseIds: string[];
}): number {
  const student = getCachedStudentProfile();
  if (typeof student?.gpa === "number" && student.gpa > 0) return student.gpa;
  return calculateGPA(
    params.courses,
    params.courseGrades,
    params.completedCourses,
    new Set(params.failedCourseIds),
  );
}

export function resolveEffectiveRequirements(
  categoryRequirements?: Record<string, number>,
): Record<string, number> {
  if (categoryRequirements && Object.keys(categoryRequirements).length > 0) {
    return categoryRequirements;
  }
  return defaultCategoryRequirements;
}

export function computeFilteredCourseIds(params: {
  courses: Course[];
  deferredSearchQuery: string;
  statusFilter: "all" | "available" | "completed" | "remaining";
  yearFilter: string;
  categoryFilter: string;
  seasonFilter: "all" | "first" | "second" | "summer";
  completedCourses: Set<string>;
  availableCoursesSet: Set<string>;
  advisoryPlan: AdvisoryPlanResult;
}): Set<string> | null {
  const {
    courses,
    deferredSearchQuery,
    statusFilter,
    yearFilter,
    categoryFilter,
    seasonFilter,
    completedCourses,
    availableCoursesSet,
    advisoryPlan,
  } = params;

  const rawQ = deferredSearchQuery.trim();
  const q = rawQ.toLowerCase();
  const normQ = normalizeArabicText(rawQ);
  const hasAnyFilter =
    rawQ.length > 0 ||
    statusFilter !== "all" ||
    yearFilter !== "all" ||
    categoryFilter !== "all" ||
    seasonFilter !== "all";

  if (!hasAnyFilter) return null;

  const matched = new Set<string>();
  courses.forEach((c) => {
    const matchesSearch =
      !rawQ ||
      c.id.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      (normQ.length > 0 && normalizeArabicText(c.name).includes(normQ));
    if (!matchesSearch) return;

    const isCompleted = completedCourses.has(c.id);
    const isAvailable = availableCoursesSet.has(c.id);
    if (statusFilter === "completed" && !isCompleted) return;
    if (statusFilter === "available" && (isCompleted || !isAvailable)) return;
    if (statusFilter === "remaining" && isCompleted) return;

    if (yearFilter !== "all") {
      const cYear = getYearOfCourse(
        c,
        advisoryPlan.courseSemesterMap,
        advisoryPlan.maxYears,
      );
      if (cYear !== yearFilter) return;
    }
    if (categoryFilter !== "all" && c.category !== categoryFilter) return;

    if (seasonFilter !== "all") {
      if (
        Array.isArray(c.availableSemesters) &&
        c.availableSemesters.length > 0
      ) {
        if (!c.availableSemesters.includes(seasonFilter)) return;
      } else if (c.seasonal) {
        if (
          seasonFilter === "first" &&
          c.seasonal !== "first" &&
          c.seasonal !== "both"
        )
          return;
        if (
          seasonFilter === "second" &&
          c.seasonal !== "second" &&
          c.seasonal !== "both"
        )
          return;
        if (
          seasonFilter === "summer" &&
          c.seasonal !== "summer" &&
          c.seasonal !== "both"
        )
          return;
      } else if (seasonFilter === "summer") {
        // Only filter out courses lacking seasonal metadata if the plan actually has seasonal tags
        const planHasSeasonalTags = courses.some(
          (item) =>
            Boolean(item.seasonal) ||
            (Array.isArray(item.availableSemesters) &&
              item.availableSemesters.length > 0),
        );
        if (planHasSeasonalTags) return;
      }
    }

    matched.add(c.id);
  });
  return matched;
}

export function computeCompletedCreditsPerCategory(
  completedCourses: Set<string>,
  coursesById: Map<string, Course>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  completedCourses.forEach((id) => {
    const c = coursesById.get(id);
    if (c && c.category) {
      counts[c.category] = (counts[c.category] || 0) + c.credits;
    }
  });
  return counts;
}

export async function executeMajorTransferMigration(params: {
  newMajorId: string;
  completedCourses: Set<string>;
  coursesById: Map<string, Course>;
  plannedCourses: Record<string, string>;
  selectedElectives?: Record<string, string>;
  setPlannedCourses?: (p: Record<string, string>) => void;
  setSelectedElectives?: (e: Record<string, string>) => void;
}): Promise<{ majorName: string; migratedCount: number }> {
  const {
    newMajorId,
    completedCourses,
    coursesById,
    plannedCourses,
    selectedElectives,
    setPlannedCourses,
    setSelectedElectives,
  } = params;

  const detail = await fetchMajorPlan(newMajorId);
  const targetCourses = Array.isArray(detail.courses) ? [...detail.courses] : [];
  const targetIds = new Set(targetCourses.map((c) => c.id));

  const migratedCompleted = new Set<string>();
  completedCourses.forEach((code) => {
    const orig = coursesById.get(code);
    if (targetIds.has(code)) {
      migratedCompleted.add(code);
    } else if (
      orig &&
      (orig.category?.includes("جامعة") || orig.category?.includes("حرة"))
    ) {
      migratedCompleted.add(code);
      targetCourses.push(orig);
      targetIds.add(code);
    }
  });

  const migratedPlanned: Record<string, string> = {};
  Object.entries(plannedCourses).forEach(([cId, sem]) => {
    if (targetIds.has(cId) && !migratedCompleted.has(cId)) {
      migratedPlanned[cId] = sem;
    }
  });

  const store = useAcademicStore.getState();
  if (targetCourses.length > 0) store.setCourses(targetCourses);
  store.setActiveMajor(newMajorId, detail.name, detail.categoryRequirements);
  store.setCompletedCourses(migratedCompleted);
  if (setPlannedCourses) setPlannedCourses(migratedPlanned);
  else store.setPlannedCourses(migratedPlanned);

  if (setSelectedElectives && selectedElectives) {
    const filteredElectives = Object.fromEntries(
      Object.entries(selectedElectives).filter(([, cId]) => targetIds.has(cId)),
    );
    setSelectedElectives(filteredElectives);
  }
  setActiveMajorId(newMajorId, detail.name);

  return { majorName: detail.name, migratedCount: migratedCompleted.size };
}
