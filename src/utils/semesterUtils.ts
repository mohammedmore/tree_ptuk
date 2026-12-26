import { Course } from "../data";
import {
  SEMESTERS,
  REGULAR_SEMESTERS,
  getRecommendedSemesterOfCourse,
} from "../constants";
import { isPrerequisiteSatisfied } from "../core/courseProgress";

/**
 * Standardize Arabic and Persian numeral characters to standard western digits.
 */
export function normalizeDigits(str: string): string {
  if (!str) return "";
  return str
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .trim();
}

/**
 * Calculate a strict chronological weight for a semester string.
 * Example:
 *  "الفصل الأول 2023/2024"  -> 20231
 *  "الفصل الثاني 2023/2024" -> 20232
 *  "الدورة الصيفية 2023/2024" -> 20233
 *  "الفصل الأول 2024/2025"  -> 20241
 */
export function parseSemesterWeight(title: string): number {
  if (!title) return 0;
  const clean = normalizeDigits(title);

  // Extract academic year: e.g. 2023/2024 -> 2023, or 2024 -> 2024
  const yearMatch = clean.match(/\b(20\d{2})\b/);
  const startYear = yearMatch?.[1] ? parseInt(yearMatch[1], 10) : 2020;

  let termWeight = 1;
  if (
    clean.includes("صيفي") ||
    clean.includes("الصيفي") ||
    clean.includes("الدورة الصيفية") ||
    clean.toLowerCase().includes("summer")
  ) {
    termWeight = 3;
  } else if (
    clean.includes("الثاني") ||
    clean.includes("ثاني") ||
    clean.includes("2nd") ||
    clean.toLowerCase().includes("second")
  ) {
    termWeight = 2;
  } else if (
    clean.includes("الأول") ||
    clean.includes("اول") ||
    clean.includes("أول") ||
    clean.includes("1st") ||
    clean.toLowerCase().includes("first")
  ) {
    termWeight = 1;
  }

  return startYear * 10 + termWeight;
}

/**
 * Extract 4-digit calendar year from student ID, cohort year, or semester title.
 * Handles:
 *  - Standard 9-digit university IDs: "202310123" -> 2023
 *  - PTUK 8-digit IDs: "12214050" -> 2022, "12301234" -> 2023, "12400001" -> 2024
 *  - Short cohort representations: "2023" -> 2023, "123" -> 2023, "122" -> 2022
 *  - Generic year string in text: "الفصل الأول 2023/2024" -> 2023
 */
export function parseYearPattern(str: string): number | null {
  if (!str) return null;
  const s = normalizeDigits(String(str)).trim();
  // 1. Starts with 20xx (e.g. "202310123" or "2023")
  const startYearMatch = s.match(/^(20\d{2})/);
  if (startYearMatch?.[1]) return parseInt(startYearMatch[1], 10);
  // 2. Starts with PTUK 11x / 12x (e.g. "11914050" -> 2019, "12214050" -> 2022, "12301234" -> 2023)
  const ptukMatch = s.match(/^1([12]\d)/);
  if (ptukMatch?.[1]) return 2000 + parseInt(ptukMatch[1], 10);
  // 3. Isolated 20xx in text (e.g. "الفصل الأول 2023/2024")
  const wordMatch = s.match(/\b(20\d{2})\b/);
  if (wordMatch?.[1]) return parseInt(wordMatch[1], 10);
  return null;
}

/**
 * Extract student's 4-digit admission cohort year (e.g. 2022, 2023, 2024).
 * Handles:
 *  - Explicit cohortYear: "2023", 2023, "123", "1230", "122"
 *  - PTUK student IDs:
 *      - 8-digit IDs starting with 1 + 2-digit year (e.g. 12214050 -> 2022, 12301234 -> 2023)
 *      - 9-digit standard IDs: "202310123" -> 2023
 *  - Transcript history: start year of earliest semester title
 */
export function extractCohortYear(
  student?: {
    cohortYear?: string | number;
    studentId?: string;
    semesters?: { title: string; courses?: any[] }[];
  } | null,
): number | null {
  if (!student) return null;

  // 1. Check explicit cohortYear
  if (student.cohortYear) {
    const parsed = parseYearPattern(String(student.cohortYear));
    if (parsed) return parsed;
  }

  // 2. Check studentId
  if (student.studentId) {
    const parsed = parseYearPattern(String(student.studentId));
    if (parsed) return parsed;
  }

  // 3. Fallback: Oldest semester in transcript
  if (
    student.semesters &&
    Array.isArray(student.semesters) &&
    student.semesters.length > 0
  ) {
    const sorted = [...student.semesters].sort(
      (a, b) => parseSemesterWeight(a.title) - parseSemesterWeight(b.title),
    );
    const earliest = sorted[0]?.title;
    if (earliest) {
      const parsed = parseYearPattern(earliest);
      if (parsed) return parsed;
    }
  }

  return null;
}

/**
 * Map any semester title (from Edugate transcript, profile, or table) to the standard academic planner semester string.
 * Example:
 *  resolveAcademicSemester("الفصل الثاني 2024/2025", "2023") -> "السنة الثانية - الفصل الثاني"
 *  resolveAcademicSemester("الفصل الأول 2023/2024", "2023")  -> "السنة الأولى - الفصل الأول"
 *  resolveAcademicSemester("الدورة الصيفية 2023/2024", "2023") -> "السنة الأولى - الصيفي"
 */
export function resolveAcademicSemester(
  title: string,
  cohortYear?: string | number | null,
  fallbackIndex?: number,
  maxYears = 5,
): string {
  if (!title) {
    if (
      fallbackIndex !== undefined &&
      fallbackIndex >= 0 &&
      fallbackIndex < REGULAR_SEMESTERS.length
    ) {
      return REGULAR_SEMESTERS[fallbackIndex] ?? REGULAR_SEMESTERS[0] ?? "";
    }
    return REGULAR_SEMESTERS[0] ?? "";
  }

  // If already an exact match in SEMESTERS, return as-is
  if (SEMESTERS.includes(title)) {
    return title;
  }

  const clean = normalizeDigits(title);

  // Determine term
  const isSummer =
    clean.includes("صيفي") ||
    clean.includes("الصيفي") ||
    clean.includes("الدورة الصيفية") ||
    clean.toLowerCase().includes("summer");
  const isSecond =
    !isSummer &&
    (clean.includes("الثاني") ||
      clean.includes("ثاني") ||
      clean.includes("2nd") ||
      clean.toLowerCase().includes("second"));
  const termName = isSummer
    ? "الصيفي"
    : isSecond
      ? "الفصل الثاني"
      : "الفصل الأول";

  // Determine academic year level (1 to maxYears)
  const yearMatch = clean.match(/\b(20\d{2})\b/);
  let yearNum = 1;

  // Extract proper 4-digit cohort year
  const numCohort = cohortYear ? parseYearPattern(String(cohortYear)) : null;

  if (yearMatch?.[1] && numCohort && !isNaN(numCohort)) {
    const calendarStartYear = parseInt(yearMatch[1], 10);
    yearNum = Math.max(
      1,
      Math.min(maxYears, calendarStartYear - numCohort + 1),
    );
  } else if (fallbackIndex !== undefined && fallbackIndex >= 0) {
    // If fallbackIndex is provided: regular semester progression
    yearNum = Math.max(
      1,
      Math.min(maxYears, Math.floor(fallbackIndex / 2) + 1),
    );
  }

  const yearWords: Record<number, string> = {
    1: "السنة الأولى",
    2: "السنة الثانية",
    3: "السنة الثالثة",
    4: "السنة الرابعة",
    5: "السنة الخامسة",
  };

  const yearWord = yearWords[yearNum] || "السنة الأولى";
  const resolved = `${yearWord} - ${termName}`;

  return SEMESTERS.includes(resolved) ? resolved : REGULAR_SEMESTERS[0];
}

/**
 * Determine the student's current upcoming/planning semester based on portal standing,
 * transcript history, and completed course curriculum progression.
 * Ensures the student lands on the correct regular semester without prematurely forcing into optional summer terms.
 */
export function determineUpcomingSemester(
  student?: {
    currentSemester?: string;
    cohortYear?: string | number;
    studentId?: string;
    semesters?: { title: string; courses: any[] }[];
    registeredCourses?: any[];
  } | null,
  completedCourses?: Set<string>,
  courses?: Course[],
  options?: {
    maxYears?: number;
    activeMajorId?: string;
  },
): string {
  const cohort = extractCohortYear(student);
  const maxYears = options?.maxYears || 5;
  const availableSemesters = REGULAR_SEMESTERS.slice(0, maxYears * 2);

  // 1. Check if student has registered / in-progress courses in their transcript or profile.
  // Rule: "دائما اذا مسجل مواد يعني الفصل الحالي يعني لازم يخطط للفصل الي بعده"
  // When a student has registered courses, that semester is the CURRENT active semester,
  // so the planner must target the semester immediately following it.
  if (
    student &&
    Array.isArray(student.semesters) &&
    student.semesters.length > 0
  ) {
    const sorted = [...student.semesters].sort(
      (a, b) => parseSemesterWeight(a.title) - parseSemesterWeight(b.title),
    );

    const latestSem = sorted[sorted.length - 1];
    const latestHasRegistered =
      Array.isArray(latestSem?.courses) &&
      latestSem.courses.length > 0 &&
      latestSem.courses.some(
        (c) =>
          c.isRegistered ||
          c.status === "مسجل" ||
          (c.grade === null && !c.isPassed && !c.isFailed),
      );

    const hasAnyRegistered =
      latestHasRegistered ||
      (Array.isArray(student.registeredCourses) &&
        student.registeredCourses.length > 0);

    if (hasAnyRegistered) {
      const regularCountBeforeLatest = sorted
        .slice(0, sorted.length - 1)
        .filter(
          (s) =>
            !s.title.includes("صيفي") &&
            !s.title.includes("الصيفية") &&
            !s.title.toLowerCase().includes("summer"),
        ).length;

      const currentEnrolledSem = resolveAcademicSemester(
        latestSem?.title || student.currentSemester || "",
        cohort,
        regularCountBeforeLatest,
        maxYears,
      );

      return getNextPlanningSemester(currentEnrolledSem);
    }

    // 2. If student has completed/past semesters without active registrations in the latest:
    // Determine next regular semester chronologically
    const completedRegularCount = sorted.filter(
      (s) =>
        !s.title.includes("صيفي") &&
        !s.title.includes("الصيفية") &&
        !s.title.toLowerCase().includes("summer"),
    ).length;

    if (completedRegularCount < availableSemesters.length) {
      return (
        availableSemesters[completedRegularCount] ?? REGULAR_SEMESTERS[0] ?? ""
      );
    }
    return (
      availableSemesters[availableSemesters.length - 1] ??
      REGULAR_SEMESTERS[0] ??
      ""
    );
  }

  // 3. Fallback when student has currentSemester string from portal profile
  if (student?.currentSemester) {
    const isSummerPortal =
      student.currentSemester.includes("صيفي") ||
      student.currentSemester.includes("الصيفي") ||
      student.currentSemester.includes("الصيفية") ||
      student.currentSemester.toLowerCase().includes("summer");

    if (!isSummerPortal) {
      const resolved = resolveAcademicSemester(
        student.currentSemester,
        cohort,
        undefined,
        maxYears,
      );
      if (SEMESTERS.includes(resolved)) {
        if (
          Array.isArray(student.registeredCourses) &&
          student.registeredCourses.length > 0
        ) {
          return getNextPlanningSemester(resolved);
        }
        return resolved;
      }
    }
  }

  // 3. Fallback to completedCourses: Determine highest regular semester completed from course curriculum
  if (
    completedCourses &&
    completedCourses.size > 0 &&
    Array.isArray(courses) &&
    courses.length > 0
  ) {
    let maxRegularIndex = -1;
    for (const c of courses) {
      if (completedCourses.has(c.id)) {
        const rec = getRecommendedSemesterOfCourse(
          c,
          options?.activeMajorId,
          maxYears,
        );
        const idx = availableSemesters.indexOf(rec as any);
        if (idx > maxRegularIndex) {
          maxRegularIndex = idx;
        }
      }
    }

    if (
      maxRegularIndex >= 0 &&
      maxRegularIndex + 1 < availableSemesters.length
    ) {
      return (
        availableSemesters[maxRegularIndex + 1] ?? REGULAR_SEMESTERS[0] ?? ""
      );
    }
  }

  return availableSemesters[0] || REGULAR_SEMESTERS[0] || "";
}

/**
 * Get the next sequential semester when committing or advancing.
 * Regular semesters advance to the next regular semester (skipping optional summer by default).
 * Summer semesters advance to the next regular fall semester.
 */
export function getNextPlanningSemester(currentSem: string): string {
  if (!currentSem) return REGULAR_SEMESTERS[0] ?? "";

  const isSummer = currentSem.includes("صيفي");
  if (!isSummer) {
    const regIdx = REGULAR_SEMESTERS.indexOf(currentSem as any);
    if (regIdx >= 0 && regIdx + 1 < REGULAR_SEMESTERS.length) {
      return REGULAR_SEMESTERS[regIdx + 1] ?? currentSem;
    }
  } else {
    // Advancing from a summer semester goes to next regular semester
    const sIdx = SEMESTERS.indexOf(currentSem);
    if (sIdx >= 0 && sIdx + 1 < SEMESTERS.length) {
      return SEMESTERS[sIdx + 1] ?? currentSem;
    }
  }

  return currentSem;
}

/**
 * Auto-populate recommended courses for an upcoming semester, adhering strictly
 * to the curriculum's recommended semester, prerequisite constraints, and credit hour caps.
 */
export function autoPopulateUpcomingSemester(
  courses: Course[],
  targetSemester: string,
  passedSet: Set<string>,
  existingPlanned: Record<string, string>,
  registeredIds?: string[],
  options?: {
    maxYears?: number;
    activeMajorId?: string;
    creditLimit?: number;
  },
): Record<string, string> {
  const next = { ...existingPlanned };
  const isSummer = targetSemester.includes("صيفي");
  const creditLimit =
    typeof options?.creditLimit === "number" &&
    Number.isFinite(options.creditLimit) &&
    options.creditLimit > 0
      ? options.creditLimit
      : isSummer
        ? 10
        : 19;

  const registeredSet = new Set<string>(registeredIds || []);

  // Remove any registered or passed courses that mistakenly got into next
  for (const cId of Object.keys(next)) {
    if (passedSet.has(cId) || registeredSet.has(cId)) {
      delete next[cId];
    }
  }

  // Combined set of prerequisites satisfied (passed + currently registered in progress)
  const satisfiedPrereqs = new Set<string>([...passedSet, ...registeredSet]);

  // Calculate current planned credits in this semester
  const coursesById = new Map(courses.map((c) => [c.id, c]));
  let currentHours = Object.entries(next)
    .filter(([, s]) => s === targetSemester)
    .reduce((sum, [id]) => sum + (coursesById.get(id)?.credits ?? 0), 0);

  if (currentHours >= creditLimit) {
    return next;
  }

  // 1. Find unpassed & unregistered courses explicitly recommended for this target semester
  const recommendedForSemester = courses.filter((c) => {
    if (passedSet.has(c.id) || registeredSet.has(c.id) || next[c.id])
      return false;
    const rec = getRecommendedSemesterOfCourse(
      c,
      options?.activeMajorId,
      options?.maxYears,
    );
    return rec === targetSemester;
  });

  const isElectiveCategory = (cat?: string) =>
    cat === "متطلب جامعة اختياري" ||
    cat === "متطلب كلية اختياري" ||
    cat === "متطلب تخصص اختياري";

  // Count how many electives are already planned in this semester
  let plannedElectivesCount = Object.entries(next)
    .filter(([, s]) => s === targetSemester)
    .filter(([id]) => isElectiveCategory(coursesById.get(id)?.category)).length;

  // Build dependency unlock map to prioritize bottleneck prerequisite courses
  const unlockCount = new Map<string, number>();
  for (const c of courses) {
    for (const p of c.prerequisites || []) {
      const pIds = String(p)
        .split(/[/|]|\s+OR\s+/i)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const pId of pIds) {
        unlockCount.set(pId, (unlockCount.get(pId) || 0) + 1);
      }
    }
  }

  const getAcademicPriority = (cat: string) => {
    if (cat === "متطلب استدراكي إجباري") return 0;
    if (cat === "متطلب تخصص إجباري" || cat === "متطلب كلية إجباري") return 1;
    if (cat === "متطلب جامعة إجباري") return 2;
    if (cat === "متطلب تخصص اختياري") return 3;
    return 4; // متطلب جامعة/كلية اختياري
  };

  recommendedForSemester.sort((a, b) => {
    const pA = getAcademicPriority(a.category);
    const pB = getAcademicPriority(b.category);
    if (pA !== pB) return pA - pB;
    const uA = unlockCount.get(a.id) || 0;
    const uB = unlockCount.get(b.id) || 0;
    return uB - uA;
  });

  for (const course of recommendedForSemester) {
    const isElective = isElectiveCategory(course.category);
    if (isElective && plannedElectivesCount >= 1 && !isSummer) {
      continue;
    }

    const prereqsMet = (course.prerequisites || []).every((p) =>
      isPrerequisiteSatisfied(String(p), satisfiedPrereqs),
    );
    if (prereqsMet && currentHours + course.credits <= creditLimit) {
      next[course.id] = targetSemester;
      currentHours += course.credits;
      if (isElective) plannedElectivesCount++;
    }
  }

  // 2. If there is still capacity and it is a regular semester, check for missed earlier mandatory courses
  if (!isSummer && currentHours < creditLimit - 2) {
    const targetIdx = REGULAR_SEMESTERS.indexOf(targetSemester as any);
    if (targetIdx > 0) {
      const earlierMissing = courses.filter((c) => {
        if (passedSet.has(c.id) || registeredSet.has(c.id) || next[c.id])
          return false;
        if (
          c.category !== "متطلب تخصص إجباري" &&
          c.category !== "متطلب كلية إجباري"
        )
          return false;
        const rec = getRecommendedSemesterOfCourse(
          c,
          options?.activeMajorId,
          options?.maxYears,
        );
        const recIdx = REGULAR_SEMESTERS.indexOf(rec as any);
        return recIdx >= 0 && recIdx < targetIdx;
      });

      for (const course of earlierMissing) {
        const prereqsMet = (course.prerequisites || []).every((p) =>
          isPrerequisiteSatisfied(String(p), satisfiedPrereqs),
        );
        if (prereqsMet && currentHours + course.credits <= creditLimit) {
          next[course.id] = targetSemester;
          currentHours += course.credits;
        }
      }
    }
  }

  return next;
}

/**
 * Returns the current academic semester code (e.g. "20261", "20252", "20253") based on the calendar date.
 */
export function getDefaultSemesterCode(): string {
  const now = new Date();
  const calYear = now.getFullYear();
  const month = now.getMonth() + 1;
  const termDigit =
    month >= 2 && month <= 5 ? "2" : month >= 6 && month <= 8 ? "3" : "1";
  const academicYear =
    month < 9 && (termDigit === "2" || termDigit === "3")
      ? calYear - 1
      : calYear;
  return `${academicYear}${termDigit}`;
}

