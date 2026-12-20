import type { Course } from "../../data";
import { TOTAL_CREDITS } from "../../constants";
import { isRemedialCourse } from "../../core/courseProgress";
import { getCachedStudentProfile } from "../../services/studentService";
import { normalizeArabicText } from "../../utils";

export interface DistinctionInfo {
  hasAnyFailedCourse: boolean;
  isFirstClass: boolean;
  isSecondClass: boolean;
  isHonorGPAWithoutHonorsStatus: boolean;
  minSemesterGPAFor85: number | null;
}

export interface ProbationRecoveryAnalysis {
  isUnderWarning: boolean;
  plannedCredits: number;
  requiredSemesterGPA: number;
  isPossible: boolean;
  difficulty: "easy" | "realistic" | "challenging" | "critical" | "impossible";
  difficultyLabel: string;
}

const CATEGORY_ORDER = [
  "متطلب تخصص إجباري",
  "متطلب تخصص اختياري",
  "متطلب كلية إجباري",
  "متطلب كلية اختياري",
  "متطلب جامعة إجباري",
  "متطلب جامعة اختياري",
  "متطلب استدراكي إجباري",
];

export function computeEffectiveTotalCredits(
  totalDegreeCredits?: number,
  categoryRequirements?: Record<string, number>,
): number {
  if (totalDegreeCredits && totalDegreeCredits >= 60) {
    return totalDegreeCredits;
  }
  const student = getCachedStudentProfile();
  if (
    student?.totalCredits &&
    student.totalCredits >= 60 &&
    student.totalCredits <= 260
  ) {
    return student.totalCredits;
  }
  if (categoryRequirements && Object.keys(categoryRequirements).length > 0) {
    const sum = Object.entries(categoryRequirements).reduce(
      (acc, [cat, val]) => {
        if (cat.includes("استدراكي")) return acc;
        return acc + (Number(val) || 0);
      },
      0,
    );
    if (sum >= 60 && sum <= 260) return sum;
  }
  return TOTAL_CREDITS;
}

export function computeGradedAttemptedCredits(
  existingCourses: readonly Course[],
  courseGrades: Record<string, number>,
  failedCourseIds: ReadonlySet<string>,
): number {
  return existingCourses.reduce((sum, c) => {
    if (isRemedialCourse(c)) return sum;
    const g = courseGrades[c.id];
    if (g !== undefined && g !== null && g !== -1) return sum + c.credits;
    if (failedCourseIds.has(c.id)) return sum + c.credits;
    return sum;
  }, 0);
}

export function computeDistinctionInfo(
  cumulativeGPA: number,
  gradedCredits: number,
  failedCourseIds: ReadonlySet<string>,
  existingCourses: readonly Course[],
  courseGrades: Record<string, number>,
): DistinctionInfo {
  const hasAnyFailedCourse =
    failedCourseIds.size > 0 ||
    existingCourses.some((c) => {
      const g = courseGrades[c.id];
      return typeof g === "number" && g >= 0 && g < 50;
    });

  const isFirstClass = cumulativeGPA >= 90 && !hasAnyFailedCourse;
  const isSecondClass =
    cumulativeGPA >= 85 && cumulativeGPA < 90 && !hasAnyFailedCourse;
  const isHonorGPAWithoutHonorsStatus =
    cumulativeGPA >= 85 && hasAnyFailedCourse;

  let minSemesterGPAFor85: number | null = null;
  if (cumulativeGPA >= 85 && gradedCredits > 0) {
    const targetPts = 85.0 * (gradedCredits + 15);
    const curPts = cumulativeGPA * gradedCredits;
    minSemesterGPAFor85 = Math.max(
      0,
      Math.min(100, Math.round(((targetPts - curPts) / 15) * 10) / 10),
    );
  }

  return {
    hasAnyFailedCourse,
    isFirstClass,
    isSecondClass,
    isHonorGPAWithoutHonorsStatus,
    minSemesterGPAFor85,
  };
}

export function computeProbationRecoveryAnalysis(
  cumulativeGPA: number,
  isWarning: boolean,
  probationPlannedCredits: number,
  existingCourses: readonly Course[],
  courseGrades: Record<string, number>,
  failedCourseIds: ReadonlySet<string>,
  gradedCredits: number,
): ProbationRecoveryAnalysis {
  const isUnderWarning = cumulativeGPA < 60 || isWarning;
  const N = probationPlannedCredits;
  const effectiveGradedCredits = Math.max(gradedCredits, 1);
  const currentTotalPoints = existingCourses.reduce((sum, c) => {
    if (isRemedialCourse(c)) return sum;
    const g = courseGrades[c.id];
    if (typeof g === "number" && g > 0) return sum + g * c.credits;
    if (failedCourseIds.has(c.id)) {
      return sum + (typeof g === "number" && g >= 0 ? g : 40) * c.credits;
    }
    return sum;
  }, 0);

  const targetCumulativeGPA = 60.0;
  const newTotalCredits = effectiveGradedCredits + N;
  const targetCumulativePoints = targetCumulativeGPA * newTotalCredits;
  const pointsNeeded = targetCumulativePoints - currentTotalPoints;
  const requiredSemesterGPA = pointsNeeded / N;
  const roundedRequiredGPA = Math.round(requiredSemesterGPA * 10) / 10;

  const isPossible = requiredSemesterGPA <= 100;
  let difficulty: ProbationRecoveryAnalysis["difficulty"] = "realistic";
  let difficultyLabel = "واقعي وقابل للتحقيق";

  if (!isPossible) {
    difficulty = "impossible";
    difficultyLabel = "غير ممكن بمواد جديدة فقط";
  } else if (requiredSemesterGPA <= 65) {
    difficulty = "easy";
    difficultyLabel = "سهل التحقيق";
  } else if (requiredSemesterGPA <= 75) {
    difficulty = "realistic";
    difficultyLabel = "واقعي وقابل للتحقيق";
  } else if (requiredSemesterGPA <= 85) {
    difficulty = "challenging";
    difficultyLabel = "يتطلب جهداً وتركيزاً مرتفعاً";
  } else {
    difficulty = "critical";
    difficultyLabel = "حرج جداً (يتطلب تفوقاً)";
  }

  return {
    isUnderWarning,
    plannedCredits: N,
    requiredSemesterGPA: roundedRequiredGPA,
    isPossible,
    difficulty,
    difficultyLabel,
  };
}

export function groupAndFilterSimulatorCourses(
  courses: readonly Course[],
  whatIfGrades: Record<string, number>,
  courseGrades: Record<string, number>,
  searchQuery: string,
): Array<[string, Course[]]> {
  const available = courses.filter(
    (c) =>
      !Object.prototype.hasOwnProperty.call(whatIfGrades, c.id) &&
      courseGrades[c.id] !== -1,
  );

  const normQ = normalizeArabicText(searchQuery.trim().toLowerCase());
  const filtered = available.filter((c) => {
    if (!normQ) return true;
    const normName = normalizeArabicText(c.name.toLowerCase());
    return normName.includes(normQ) || c.id.includes(searchQuery.trim());
  });

  const groups: Record<string, Course[]> = {};
  for (const c of filtered) {
    const cat = c.category || "متطلبات أخرى";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(c);
  }

  return Object.entries(groups).sort(([catA], [catB]) => {
    const idxA = CATEGORY_ORDER.indexOf(catA);
    const idxB = CATEGORY_ORDER.indexOf(catB);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return catA.localeCompare(catB);
  });
}
