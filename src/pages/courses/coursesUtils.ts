import type { Course } from "../../data";
import {
  calculateGPA,
  isDegreeCreditBearing,
  isRemedialCourse,
} from "../../core/courseProgress";
import {
  courseRecommendedSemesters,
  getRecommendedSemesterOfCourse,
} from "../../constants";

export interface YearCourseGroup {
  id: string;
  title: string;
  courses: Course[];
  totalCredits: number;
  completedCredits: number;
}

/**
 * Computes graded attempted credits matching PTUK GPA policy (`calculateGPA`):
 * - Excludes remedial courses
 * - Excludes ungraded transfer/exempted credits (`grade === -1`)
 * - Includes graded completed courses and graded/failed attempted courses
 */
export function computeGradedAttemptedCredits(
  courses: readonly Course[],
  completedCourses: ReadonlySet<string>,
  courseGrades: Record<string, number> = {},
  failedCourseIds: ReadonlySet<string> = new Set(),
): { gradedCredits: number; hasExplicitGrades: boolean } {
  let explicitGradedCredits = 0;
  let completedNonTransferCredits = 0;
  let hasExplicitGrades = false;

  for (const c of courses) {
    if (isRemedialCourse(c) || !isDegreeCreditBearing(c)) continue;

    const rawGrade = courseGrades[c.id];
    if (rawGrade === -1) continue;

    const isCompleted = completedCourses.has(c.id);
    const isFailed = failedCourseIds.has(c.id);
    const hasNumericGrade =
      typeof rawGrade === "number" &&
      Number.isFinite(rawGrade) &&
      rawGrade >= 0;

    if (hasNumericGrade && (isCompleted || isFailed)) {
      hasExplicitGrades = true;
      explicitGradedCredits += c.credits;
    } else if (isFailed) {
      hasExplicitGrades = true;
      explicitGradedCredits += c.credits;
    } else if (hasNumericGrade) {
      hasExplicitGrades = true;
      explicitGradedCredits += c.credits;
    }

    if (isCompleted) {
      completedNonTransferCredits += c.credits;
    }
  }

  return {
    gradedCredits: hasExplicitGrades
      ? explicitGradedCredits
      : completedNonTransferCredits,
    hasExplicitGrades,
  };
}

export function computeEffectiveBaseGpa(
  courses: readonly Course[],
  completedCourses: ReadonlySet<string>,
  courseGrades: Record<string, number> = {},
  failedCourseIds: ReadonlySet<string> = new Set(),
  currentGpa?: number,
): { baseGpa: number; gradedCredits: number } {
  const { gradedCredits, hasExplicitGrades } = computeGradedAttemptedCredits(
    courses,
    completedCourses,
    courseGrades,
    failedCourseIds,
  );

  if (hasExplicitGrades && gradedCredits > 0) {
    return {
      baseGpa: calculateGPA(
        courses,
        courseGrades,
        completedCourses,
        failedCourseIds,
        {},
        false,
      ),
      gradedCredits,
    };
  }

  return {
    baseGpa: typeof currentGpa === "number" && currentGpa > 0 ? currentGpa : 0,
    gradedCredits,
  };
}

export function calculateCourseGpaImpact(
  baseGpa: number,
  gradedAttemptedCredits: number,
  courseCredits: number,
  expectedGrade: number,
  options?: { isRetake?: boolean; previousGrade?: number },
): { newGpa: number; diff: number } {
  if (courseCredits <= 0) {
    return {
      newGpa: Math.round(baseGpa * 10) / 10,
      diff: 0,
    };
  }

  if (gradedAttemptedCredits <= 0) {
    const diff =
      baseGpa > 0 ? Math.round((expectedGrade - baseGpa) * 10) / 10 : 0;
    return { newGpa: expectedGrade, diff };
  }

  const totalPoints = baseGpa * gradedAttemptedCredits;

  if (options?.isRetake) {
    const oldGrade =
      typeof options.previousGrade === "number" && options.previousGrade >= 0
        ? options.previousGrade
        : 0;
    const newTotalPoints =
      totalPoints - oldGrade * courseCredits + expectedGrade * courseCredits;
    const newGpa =
      Math.round((newTotalPoints / gradedAttemptedCredits) * 10) / 10;
    const diff = Math.round((newGpa - baseGpa) * 10) / 10;
    return { newGpa, diff };
  }

  const newCredits = gradedAttemptedCredits + courseCredits;
  const newTotalPoints = totalPoints + expectedGrade * courseCredits;
  const newGpa =
    newCredits > 0
      ? Math.round((newTotalPoints / newCredits) * 10) / 10
      : expectedGrade;
  const diff = Math.round((newGpa - baseGpa) * 10) / 10;
  return { newGpa, diff };
}

export function groupCoursesByYear(
  filteredCourses: readonly Course[],
  completedCourses: ReadonlySet<string>,
): YearCourseGroup[] {
  const groups: YearCourseGroup[] = [
    {
      id: "year-1",
      title: "السنة الأولى",
      courses: [],
      totalCredits: 0,
      completedCredits: 0,
    },
    {
      id: "year-2",
      title: "السنة الثانية",
      courses: [],
      totalCredits: 0,
      completedCredits: 0,
    },
    {
      id: "year-3",
      title: "السنة الثالثة",
      courses: [],
      totalCredits: 0,
      completedCredits: 0,
    },
    {
      id: "year-4",
      title: "السنة الرابعة",
      courses: [],
      totalCredits: 0,
      completedCredits: 0,
    },
    {
      id: "year-5",
      title: "السنة الخامسة ومشاريع التخرج",
      courses: [],
      totalCredits: 0,
      completedCredits: 0,
    },
    {
      id: "electives-remedial",
      title: "متطلبات اختيارية واستدراكية",
      courses: [],
      totalCredits: 0,
      completedCredits: 0,
    },
  ];

  filteredCourses.forEach((c) => {
    const sem =
      getRecommendedSemesterOfCourse(c) ||
      courseRecommendedSemesters[c.id] ||
      "";
    let targetIndex = 5;
    if (sem.includes("السنة الأولى")) targetIndex = 0;
    else if (sem.includes("السنة الثانية")) targetIndex = 1;
    else if (sem.includes("السنة الثالثة")) targetIndex = 2;
    else if (sem.includes("السنة الرابعة")) targetIndex = 3;
    else if (sem.includes("السنة الخامسة")) targetIndex = 4;
    else if (
      c.category?.includes("استدراكي") ||
      c.category?.includes("اختياري")
    ) {
      targetIndex = 5;
    }

    const group = groups[targetIndex];
    if (!group) return;
    group.courses.push(c);
    group.totalCredits += c.credits;
    if (completedCourses.has(c.id)) {
      group.completedCredits += c.credits;
    }
  });

  return groups.filter((g) => g.courses.length > 0);
}
