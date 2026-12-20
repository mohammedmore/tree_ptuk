import { useMemo, useCallback } from "react";
import type { Course } from "../../data";
import { REGULAR_SEMESTERS, SEMESTERS } from "../../constants";
import type { StudentSyncProfile } from "../../types";
import {
  determineUpcomingSemester,
  extractCohortYear,
} from "../../utils/semesterUtils";
import {
  computeMultipleCriticalTracks,
  checkSemesterScheduleFeasibility,
} from "../../utils/planningEnhancements";
import { calculateDegreeCredits } from "../../core/courseProgress";
import {
  getStudentCreditLimits,
  hasStudentAcademicWarning,
} from "../../core/academicPolicy";
import * as helpers from "./planningHelpers";
import * as derived from "./planningDerivedHelpers";

interface UseSemesterPlanningDerivedParams {
  courses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  currentPlanningSemester: string | null;
  completedCreditsPerCategory: Record<string, number>;
  categoryRequirementsProp?: Record<string, number>;
  currentStudent: StudentSyncProfile | null;
  courseGrades: Record<string, number>;
  effectiveMajorId?: string;
  effectiveMajorName?: string;
  lockedSemesters: Set<string>;
  deferredSearchQuery: string;
  hourFilter: number | null;
}

export function useSemesterPlanningDerived({
  courses,
  completedCourses,
  plannedCourses,
  currentPlanningSemester,
  completedCreditsPerCategory,
  categoryRequirementsProp,
  currentStudent,
  courseGrades,
  effectiveMajorId,
  effectiveMajorName,
  lockedSemesters,
  deferredSearchQuery,
  hourFilter,
}: UseSemesterPlanningDerivedParams) {
  const effectiveCategoryRequirements = useMemo(
    () =>
      derived.resolveEffectiveCategoryRequirements(
        categoryRequirementsProp,
        currentStudent,
      ),
    [categoryRequirementsProp, currentStudent],
  );

  const coursesById = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses],
  );

  const upcomingPlanningSemester = useMemo(
    () => determineUpcomingSemester(currentStudent, completedCourses, courses),
    [currentStudent, completedCourses, courses],
  );

  const cohortYear = useMemo(
    () => extractCohortYear(currentStudent),
    [currentStudent],
  );

  const transcriptSemestersMap = useMemo(
    () =>
      helpers.buildTranscriptSemestersMap({
        currentStudent,
        cohortYear,
        completedCourses,
        coursesById,
        courseGrades,
        upcomingPlanningSemester,
      }),
    [
      currentStudent,
      cohortYear,
      completedCourses,
      coursesById,
      courseGrades,
      upcomingPlanningSemester,
    ],
  );

  const resolvedDegreeCreditsForYears = useMemo(
    () =>
      derived.resolveDegreeCreditsForMajor({
        currentStudent,
        effectiveMajorId,
        effectiveMajorName,
        categoryRequirementsProp,
      }),
    [
      currentStudent,
      effectiveMajorId,
      effectiveMajorName,
      categoryRequirementsProp,
    ],
  );

  const { scopedSemesters } = useMemo(
    () =>
      helpers.getScopedSemestersForMajor({
        totalCredits: resolvedDegreeCreditsForYears,
        majorId: effectiveMajorId,
        majorName: effectiveMajorName,
        plannedCourses,
        transcriptSemestersMap,
        lockedSemesters,
      }),
    [
      resolvedDegreeCreditsForYears,
      effectiveMajorId,
      effectiveMajorName,
      plannedCourses,
      transcriptSemestersMap,
      lockedSemesters,
    ],
  );

  const activeSemester = useMemo(() => {
    if (
      currentPlanningSemester &&
      scopedSemesters.includes(currentPlanningSemester)
    ) {
      return currentPlanningSemester;
    }
    if (scopedSemesters.includes(upcomingPlanningSemester)) {
      return upcomingPlanningSemester;
    }
    return scopedSemesters[0] || REGULAR_SEMESTERS[0] || "";
  }, [currentPlanningSemester, scopedSemesters, upcomingPlanningSemester]);

  const activeTranscriptRecord = transcriptSemestersMap.get(activeSemester);
  const isTranscriptSemester = Boolean(activeTranscriptRecord);
  const currentSemesterIndex = SEMESTERS.indexOf(activeSemester);

  const hasAcademicWarning = useMemo(
    () => hasStudentAcademicWarning(currentStudent),
    [currentStudent],
  );

  const previousCompletedSemester = useMemo(
    () =>
      derived.findPreviousCompletedSemester(
        activeSemester,
        transcriptSemestersMap,
      ),
    [activeSemester, transcriptSemestersMap],
  );

  const isAutoHighGpaEligible = useMemo(
    () =>
      derived.computeAutoHighGpaEligibility({
        hasAcademicWarning,
        previousCompletedSemester,
        currentStudent,
        completedCreditsPerCategory,
      }),
    [
      hasAcademicWarning,
      previousCompletedSemester,
      currentStudent,
      completedCreditsPerCategory,
    ],
  );

  const getSemesterCreditLimit = useCallback(
    (semName: string, isHighGpa: boolean) =>
      getStudentCreditLimits({
        student: currentStudent,
        semesterName: semName,
        isHighGpa,
      }).maxCredits,
    [currentStudent],
  );

  const baseCompletedCredits = useMemo(
    () => calculateDegreeCredits(courses, completedCourses),
    [courses, completedCourses],
  );

  const creditsBeforeSemesterMap = useMemo(
    () =>
      derived.computeCreditsBeforeSemesterMap({
        baseCompletedCredits,
        plannedCourses,
        coursesById,
        completedCourses,
      }),
    [baseCompletedCredits, plannedCourses, coursesById, completedCourses],
  );

  const checkPrereqsForSemester = useCallback(
    (course: Course, semesterName: string) =>
      helpers.checkCoursePrerequisites({
        course,
        semesterName,
        completedCourses,
        plannedCourses,
        creditsBeforeSemesterMap,
        baseCompletedCredits,
        coursesById,
      }),
    [
      completedCourses,
      plannedCourses,
      creditsBeforeSemesterMap,
      baseCompletedCredits,
      coursesById,
    ],
  );

  const bottleneckMap = useMemo(
    () => computeMultipleCriticalTracks(courses),
    [courses],
  );

  const registeredCourseCodes = useMemo(
    () =>
      derived.collectRegisteredCourseCodes(
        currentStudent,
        transcriptSemestersMap,
      ),
    [currentStudent, transcriptSemestersMap],
  );

  const allPrev = useMemo(
    () =>
      derived.collectPreviousOrCompletedIds({
        completedCourses,
        registeredCourseCodes,
        plannedCourses,
        currentSemesterIndex,
      }),
    [
      completedCourses,
      registeredCourseCodes,
      plannedCourses,
      currentSemesterIndex,
    ],
  );

  const currentSemesterPlannedIds = useMemo(
    () =>
      Object.entries(plannedCourses)
        .filter(([, s]) => s === activeSemester)
        .map(([id]) => id),
    [plannedCourses, activeSemester],
  );

  const currentPlannedCredits = useMemo(
    () =>
      currentSemesterPlannedIds.reduce(
        (sum, id) => sum + (coursesById.get(id)?.credits ?? 0),
        0,
      ),
    [currentSemesterPlannedIds, coursesById],
  );

  const scheduleFeasibility = useMemo(
    () =>
      checkSemesterScheduleFeasibility(currentSemesterPlannedIds, coursesById),
    [currentSemesterPlannedIds, coursesById],
  );

  const estimatedTuition = useMemo(
    () =>
      derived.computeEstimatedSemesterTuition(
        currentPlannedCredits,
        currentStudent?.majorName,
      ),
    [currentPlannedCredits, currentStudent?.majorName],
  );

  const cumulativeEarnedCredits = useMemo(
    () => calculateDegreeCredits(courses, allPrev),
    [courses, allPrev],
  );

  const { availableCoursesCount, groupedAvailable } = useMemo(
    () =>
      derived.filterAndGroupAvailableCourses({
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
      }),
    [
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
    ],
  );

  const categoryProgress = useMemo(
    () =>
      derived.computeCumulativeCategoryProgress({
        completedCreditsPerCategory,
        courses,
        completedCourses,
        plannedCourses,
        currentSemesterIndex,
        coursesById,
      }),
    [
      completedCreditsPerCategory,
      courses,
      completedCourses,
      plannedCourses,
      currentSemesterIndex,
      coursesById,
    ],
  );

  return {
    effectiveCategoryRequirements,
    coursesById,
    upcomingPlanningSemester,
    transcriptSemestersMap,
    scopedSemesters,
    activeSemester,
    activeTranscriptRecord,
    isTranscriptSemester,
    currentSemesterIndex,
    hasAcademicWarning,
    isAutoHighGpaEligible,
    getSemesterCreditLimit,
    checkPrereqsForSemester,
    bottleneckMap,
    registeredCourseCodes,
    allPrev,
    currentSemesterPlannedIds,
    currentPlannedCredits,
    scheduleFeasibility,
    estimatedTuition,
    availableCoursesCount,
    groupedAvailable,
    categoryProgress,
  };
}
