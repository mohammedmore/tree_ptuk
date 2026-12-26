import { useMemo } from "react";
import { courses as defaultUniversityCourses, type Course } from "../../data";
import { computeDynamicAdvisoryPlan } from "../../core/advisoryPlan";
import {
  buildCourseDependentsMap,
  calculateDegreeCredits,
  calculateYearlyProgress,
  getAcademicStandingInfo,
  isCourseAvailable as defaultIsCourseAvailable,
  resolveCapstoneThreshold,
  resolveFieldTrainingThreshold,
} from "../../core/courseProgress";
import {
  computeCriticalPath,
  type CriticalPathResult,
} from "../../core/graphLayout";
import * as derived from "./planDerivedHelpers";

interface UsePlanMetricsParams {
  courses: Course[];
  completedCourses: Set<string>;
  courseGrades: Record<string, number>;
  failedCourseIds: string[];
  categoryRequirements?: Record<string, number>;
  externalTotalDegreeCredits?: number;
  activeMajorId?: string;
  activeMajorName?: string;
  deferredSearchQuery: string;
  statusFilter: "all" | "available" | "completed" | "remaining";
  yearFilter: string;
  categoryFilter: string;
  seasonFilter: "all" | "first" | "second" | "summer";
}

export function usePlanMetrics({
  courses,
  completedCourses,
  courseGrades,
  failedCourseIds,
  categoryRequirements,
  externalTotalDegreeCredits,
  activeMajorId,
  activeMajorName,
  deferredSearchQuery,
  statusFilter,
  yearFilter,
  categoryFilter,
  seasonFilter,
}: UsePlanMetricsParams) {
  const coursesById = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses],
  );
  const courseDependentsMap = useMemo(
    () => buildCourseDependentsMap(courses),
    [courses],
  );
  const defaultCoursesById = useMemo(
    () => new Map(defaultUniversityCourses.map((c) => [c.id, c])),
    [],
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set);
  }, [courses]);

  const earnedCredits = useMemo(
    () => calculateDegreeCredits(courses, completedCourses),
    [courses, completedCourses],
  );

  const completedInPlanCount = useMemo(
    () => courses.reduce((count, c) => count + (completedCourses.has(c.id) ? 1 : 0), 0),
    [courses, completedCourses],
  );

  const effectiveCategoryRequirements = useMemo(
    () => derived.resolveEffectiveRequirements(categoryRequirements),
    [categoryRequirements],
  );

  const totalDegreeCredits = useMemo(
    () =>
      derived.resolvePlanTotalDegreeCredits({
        externalTotalDegreeCredits,
        effectiveCategoryRequirements,
        activeMajorId,
      }),
    [externalTotalDegreeCredits, effectiveCategoryRequirements, activeMajorId],
  );

  const currentGpa = useMemo(
    () =>
      derived.resolvePlanCurrentGpa({
        courses,
        courseGrades,
        completedCourses,
        failedCourseIds,
      }),
    [courses, courseGrades, completedCourses, failedCourseIds],
  );

  const standingInfo = useMemo(
    () =>
      getAcademicStandingInfo(currentGpa, earnedCredits, totalDegreeCredits),
    [currentGpa, earnedCredits, totalDegreeCredits],
  );
  const capstoneThreshold = useMemo(
    () => resolveCapstoneThreshold(totalDegreeCredits),
    [totalDegreeCredits],
  );
  const fieldTrainingThreshold = useMemo(
    () => resolveFieldTrainingThreshold(totalDegreeCredits),
    [totalDegreeCredits],
  );

  const availableCoursesSet = useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => {
      if (
        !completedCourses.has(c.id) &&
        defaultIsCourseAvailable(c, completedCourses, courses, {
          cumulativeEarnedCredits: earnedCredits,
          coreqMode: "permissive",
        })
      ) {
        set.add(c.id);
      }
    });
    return set;
  }, [courses, completedCourses, earnedCredits]);

  const availableCoursesList = useMemo(
    () => courses.filter((c) => availableCoursesSet.has(c.id)),
    [courses, availableCoursesSet],
  );

  const advisoryPlan = useMemo(
    () =>
      computeDynamicAdvisoryPlan(courses, {
        totalCredits: totalDegreeCredits,
        majorId: activeMajorId,
        majorName: activeMajorName,
      }),
    [courses, totalDegreeCredits, activeMajorId, activeMajorName],
  );

  const progressPercent = useMemo(() => {
    if (totalDegreeCredits <= 0) return 0;
    return Math.min(
      100,
      Math.round((earnedCredits / totalDegreeCredits) * 100),
    );
  }, [earnedCredits, totalDegreeCredits]);

  const remainingCredits = Math.max(0, totalDegreeCredits - earnedCredits);
  const estimatedSemestersNeeded = Math.ceil(remainingCredits / 16);

  const completedCreditsPerCategory = useMemo(
    () =>
      derived.computeCompletedCreditsPerCategory(completedCourses, coursesById),
    [completedCourses, coursesById],
  );

  const yearlyProgress = useMemo(
    () =>
      calculateYearlyProgress(courses, completedCourses, totalDegreeCredits),
    [courses, completedCourses, totalDegreeCredits],
  );

  const filteredCourseIds = useMemo(
    () =>
      derived.computeFilteredCourseIds({
        courses,
        deferredSearchQuery,
        statusFilter,
        yearFilter,
        categoryFilter,
        seasonFilter,
        completedCourses,
        availableCoursesSet,
        advisoryPlan,
      }),
    [
      courses,
      deferredSearchQuery,
      statusFilter,
      yearFilter,
      categoryFilter,
      seasonFilter,
      completedCourses,
      availableCoursesSet,
      advisoryPlan,
    ],
  );

  const criticalPathResult: CriticalPathResult = useMemo(
    () => computeCriticalPath(courses),
    [courses],
  );

  const allCoursesMapCombined = useMemo(() => {
    const map = new Map<string, Course>(defaultCoursesById);
    courses.forEach((c) => map.set(c.id, c));
    return map;
  }, [courses, defaultCoursesById]);

  return {
    coursesById,
    courseDependentsMap,
    defaultCoursesById,
    allCoursesMapCombined,
    categories,
    earnedCredits,
    completedInPlanCount,
    effectiveCategoryRequirements,
    totalDegreeCredits,
    standingInfo,
    capstoneThreshold,
    fieldTrainingThreshold,
    availableCoursesSet,
    availableCoursesList,
    advisoryPlan,
    progressPercent,
    remainingCredits,
    estimatedSemestersNeeded,
    completedCreditsPerCategory,
    yearlyProgress,
    filteredCourseIds,
    criticalPathResult,
  };
}
