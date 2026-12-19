import type { Course } from "../../data";
import { categoryRequirements as defaultCategoryRequirements } from "../../data";
import { SEMESTERS, isCseMajor } from "../../constants";
import type { StudentSyncProfile } from "../../types";
import { parseSemesterWeight } from "../../utils/semesterUtils";
import {
  calculateCategoryCredits,
  calculateDegreeCredits,
  isCourseAvailable as defaultIsCourseAvailable,
} from "../../core/courseProgress";
import { calculateDetailedTuition } from "../../core/semesterRegistration";
import { getOfficialTuitionRate } from "../../services/tuitionFeesService";
import type { TranscriptSemesterRecord } from "./types";

export function computeEstimatedSemesterTuition(
  currentPlannedCredits: number,
  majorName?: string,
) {
  let rate = 25;
  try {
    const saved = localStorage.getItem("ptuk_hourly_rate");
    if (saved) rate = Number(saved);
    else if (majorName) {
      rate = getOfficialTuitionRate(majorName).hourlyRateJOD;
    }
  } catch {
    // Ignore storage errors
  }
  return calculateDetailedTuition(currentPlannedCredits, { hourlyRate: rate });
}

export function resolveEffectiveCategoryRequirements(
  categoryRequirementsProp?: Record<string, number>,
  currentStudent?: StudentSyncProfile | null,
): Record<string, number> {
  if (
    categoryRequirementsProp &&
    Object.keys(categoryRequirementsProp).length > 0
  ) {
    return categoryRequirementsProp;
  }
  if (
    currentStudent?.categoryRequirements &&
    Object.keys(currentStudent.categoryRequirements).length > 0
  ) {
    return currentStudent.categoryRequirements;
  }
  return defaultCategoryRequirements;
}

export function resolveDegreeCreditsForMajor(params: {
  currentStudent?: StudentSyncProfile | null;
  effectiveMajorId?: string;
  effectiveMajorName?: string;
  categoryRequirementsProp?: Record<string, number>;
}): number | undefined {
  const {
    currentStudent,
    effectiveMajorId,
    effectiveMajorName,
    categoryRequirementsProp,
  } = params;
  if (
    typeof currentStudent?.totalCredits === "number" &&
    currentStudent.totalCredits >= 60 &&
    currentStudent.totalCredits <= 260
  ) {
    return currentStudent.totalCredits;
  }
  const lowerId = (effectiveMajorId || "").toLowerCase();
  const lowerName = (effectiveMajorName || "").toLowerCase();
  if (
    lowerId.includes("diploma") ||
    lowerId.includes("دبلوم") ||
    lowerName.includes("دبلوم")
  ) {
    return undefined;
  }
  if (isCseMajor(effectiveMajorId)) return 164;
  if (
    categoryRequirementsProp &&
    Object.keys(categoryRequirementsProp).length > 0
  ) {
    const sum = Object.entries(categoryRequirementsProp).reduce(
      (acc, [cat, val]) =>
        cat.includes("استدراكي") ? acc : acc + (Number(val) || 0),
      0,
    );
    if (sum >= 60 && sum <= 260) return sum;
  }
  return undefined;
}

export function findPreviousCompletedSemester(
  activeSemester: string,
  transcriptSemestersMap: Map<string, TranscriptSemesterRecord>,
): TranscriptSemesterRecord | null {
  const activeWeight = parseSemesterWeight(activeSemester);
  const prevList = Array.from(transcriptSemestersMap.values())
    .filter(
      (s) =>
        !s.isCurrentOrInProgress &&
        parseSemesterWeight(s.originalTitle) < activeWeight,
    )
    .sort(
      (a, b) =>
        parseSemesterWeight(a.originalTitle) -
        parseSemesterWeight(b.originalTitle),
    );
  return prevList[prevList.length - 1] || null;
}

export function computeAutoHighGpaEligibility(params: {
  hasAcademicWarning: boolean;
  previousCompletedSemester: TranscriptSemesterRecord | null;
  currentStudent?: StudentSyncProfile | null;
  completedCreditsPerCategory: Record<string, number>;
}): boolean {
  const {
    hasAcademicWarning,
    previousCompletedSemester,
    currentStudent,
    completedCreditsPerCategory,
  } = params;
  if (hasAcademicWarning) return false;
  const prevQualified = Boolean(
    previousCompletedSemester &&
    previousCompletedSemester.passedCredits >= 12 &&
    (previousCompletedSemester.gpa ?? 0) >= 80,
  );
  if (
    (typeof currentStudent?.gpa === "number" && currentStudent.gpa >= 80) ||
    prevQualified
  ) {
    return true;
  }
  const totalRequired =
    typeof currentStudent?.totalCredits === "number" &&
    currentStudent.totalCredits > 60
      ? currentStudent.totalCredits
      : 132;
  const completedTotal = Object.values(completedCreditsPerCategory).reduce(
    (a, b) => a + b,
    0,
  );
  const remaining = Math.max(0, totalRequired - completedTotal);
  return remaining > 0 && remaining <= 21;
}

export function computeCreditsBeforeSemesterMap(params: {
  baseCompletedCredits: number;
  plannedCourses: Record<string, string>;
  coursesById: Map<string, Course>;
  completedCourses: Set<string>;
}): Map<string, number> {
  const {
    baseCompletedCredits,
    plannedCourses,
    coursesById,
    completedCourses,
  } = params;
  const map = new Map<string, number>();
  const perSem: Record<string, number> = {};
  for (const [id, sem] of Object.entries(plannedCourses)) {
    if (completedCourses.has(id)) continue;
    const c = coursesById.get(id);
    if (c && c.credits) perSem[sem] = (perSem[sem] || 0) + c.credits;
  }
  let running = baseCompletedCredits;
  for (const sem of SEMESTERS) {
    map.set(sem, running);
    running += perSem[sem] || 0;
  }
  return map;
}

export function collectRegisteredCourseCodes(
  currentStudent: StudentSyncProfile | null | undefined,
  transcriptSemestersMap: Map<string, TranscriptSemesterRecord>,
): Set<string> {
  const set = new Set<string>(currentStudent?.registeredCourseIds || []);
  transcriptSemestersMap.forEach((rec) => {
    rec.courses.forEach((c) => {
      if (
        rec.isCurrentOrInProgress ||
        c.isRegistered ||
        c.status === "مسجل" ||
        (c.grade === null && !c.isPassed && !c.isFailed)
      ) {
        set.add(c.code);
      }
    });
  });
  return set;
}

export function collectPreviousOrCompletedIds(params: {
  completedCourses: Set<string>;
  registeredCourseCodes: Set<string>;
  plannedCourses: Record<string, string>;
  currentSemesterIndex: number;
}): Set<string> {
  const {
    completedCourses,
    registeredCourseCodes,
    plannedCourses,
    currentSemesterIndex,
  } = params;
  const prev = new Set(completedCourses);
  registeredCourseCodes.forEach((code) => prev.add(code));
  if (currentSemesterIndex >= 0) {
    Object.entries(plannedCourses).forEach(([id, semester]) => {
      const idx = SEMESTERS.indexOf(semester);
      if (idx >= 0 && idx < currentSemesterIndex) prev.add(id);
    });
  }
  return prev;
}

export function filterAndGroupAvailableCourses(params: {
  courses: Course[];
  completedCourses: Set<string>;
  registeredCourseCodes: Set<string>;
  plannedCourses: Record<string, string>;
  currentSemesterIndex: number;
  allPrev: Set<string>;
  currentSemesterPlannedIds: string[];
  cumulativeEarnedCredits: number;
  deferredSearchQuery: string;
  hourFilter: number | null;
}) {
  const {
    courses,
    completedCourses,
    registeredCourseCodes,
    plannedCourses,
    currentSemesterIndex,
    allPrev,
    currentSemesterPlannedIds,
    cumulativeEarnedCredits,
    deferredSearchQuery,
    hourFilter,
  } = params;

  const currentPlannedSet = new Set(currentSemesterPlannedIds);
  const availableCourses = courses.filter((c) => {
    if (completedCourses.has(c.id) || registeredCourseCodes.has(c.id))
      return false;
    const plannedSem = plannedCourses[c.id];
    const plannedIdx = plannedSem ? SEMESTERS.indexOf(plannedSem) : -1;
    if (plannedIdx >= 0 && plannedIdx < currentSemesterIndex) return false;
    return defaultIsCourseAvailable(c, allPrev, courses, {
      currentPlannedCourses: currentPlannedSet,
      cumulativeEarnedCredits,
      coreqMode: "permissive",
    });
  });

  const q = deferredSearchQuery.trim().toLowerCase();
  const filteredAvailable = availableCourses.filter((c) => {
    if (
      q &&
      !c.name.toLowerCase().includes(q) &&
      !c.id.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (typeof hourFilter === "number" && c.credits !== hourFilter) {
      return false;
    }
    return true;
  });

  const groupedAvailable: Record<string, Course[]> = {};
  filteredAvailable.forEach((c) => {
    const cat = c.category || "متطلب تخصص";
    if (!groupedAvailable[cat]) groupedAvailable[cat] = [];
    groupedAvailable[cat].push(c);
  });

  return {
    availableCoursesCount: availableCourses.length,
    groupedAvailable,
  };
}

export function computeCumulativeCategoryProgress(params: {
  completedCreditsPerCategory: Record<string, number>;
  courses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  currentSemesterIndex: number;
  coursesById: Map<string, Course>;
}): Record<string, number> {
  const {
    completedCreditsPerCategory,
    courses,
    completedCourses,
    plannedCourses,
    currentSemesterIndex,
    coursesById,
  } = params;
  const base: Record<string, number> =
    Object.keys(completedCreditsPerCategory).length > 0
      ? { ...completedCreditsPerCategory }
      : calculateCategoryCredits(courses, completedCourses);

  Object.entries(plannedCourses).forEach(([courseId, semester]) => {
    const idx = SEMESTERS.indexOf(semester);
    if (completedCourses.has(courseId) || idx < 0 || idx > currentSemesterIndex)
      return;
    const c = coursesById.get(courseId);
    if (c && c.category) {
      base[c.category] = (base[c.category] || 0) + c.credits;
    }
  });
  return base;
}

export { calculateDegreeCredits };
