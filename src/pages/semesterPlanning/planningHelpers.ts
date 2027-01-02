import type { Course } from "../../data";
import {
  REGULAR_SEMESTERS,
  SEMESTERS,
  getRecommendedSemesterOfCourse,
} from "../../constants";
import { resolveMajorDegreeYears } from "../../core/advisoryPlan";
import { isPrerequisiteSatisfied } from "../../core/courseProgress";
import type {
  StudentSyncProfile,
  StudentSemesterCourse,
} from "../../services/studentService";
import {
  parseSemesterWeight,
  resolveAcademicSemester,
} from "../../utils/semesterUtils";
import type {
  CoursePrereqStatus,
  CourseSeasonInfo,
  TranscriptSemesterRecord,
} from "./types";

export function fitPlanWithinSemesterCreditLimit(
  courses: Course[],
  currentPlan: Record<string, string>,
  proposedPlan: Record<string, string>,
  semesterName: string,
  creditLimit: number,
): { plannedCourses: Record<string, string>; omittedCourses: number } {
  const retainedCourseIds = new Set(
    courses
      .filter((course) => currentPlan[course.id] === semesterName)
      .map((course) => course.id),
  );
  let retainedCredits = courses.reduce(
    (sum, course) =>
      retainedCourseIds.has(course.id) ? sum + course.credits : sum,
    0,
  );
  let omittedCourses = 0;

  courses.forEach((course) => {
    if (
      proposedPlan[course.id] !== semesterName ||
      retainedCourseIds.has(course.id)
    ) {
      return;
    }

    if (retainedCredits + course.credits > creditLimit) {
      omittedCourses += 1;
      return;
    }

    retainedCourseIds.add(course.id);
    retainedCredits += course.credits;
  });

  return {
    plannedCourses: Object.fromEntries(
      Object.entries(proposedPlan).filter(
        ([courseId, plannedSemester]) =>
          plannedSemester !== semesterName || retainedCourseIds.has(courseId),
      ),
    ),
    omittedCourses,
  };
}

function getSemesterYearNumber(semName: string): number {
  if (semName.includes("الأولى")) return 1;
  if (semName.includes("الثانية")) return 2;
  if (semName.includes("الثالثة")) return 3;
  if (semName.includes("الرابعة")) return 4;
  if (semName.includes("الخامسة")) return 5;
  return 1;
}

export function getScopedSemestersForMajor(options: {
  totalCredits?: number;
  majorId?: string;
  majorName?: string;
  plannedCourses: Record<string, string>;
  transcriptSemestersMap: Map<string, TranscriptSemesterRecord>;
  lockedSemesters: Set<string>;
}): {
  scopedSemesters: string[];
  maxYears: number;
} {
  const {
    totalCredits,
    majorId,
    majorName,
    plannedCourses,
    transcriptSemestersMap,
    lockedSemesters,
  } = options;

  const { maxYears } = resolveMajorDegreeYears(
    totalCredits,
    majorId,
    majorName,
  );
  const plannedSemestersSet = new Set(Object.values(plannedCourses));

  const scopedSemesters = SEMESTERS.filter((sem) => {
    const semYear = getSemesterYearNumber(sem);
    if (semYear <= maxYears) return true;
    if (plannedSemestersSet.has(sem)) return true;
    if (transcriptSemestersMap.has(sem)) return true;
    if (lockedSemesters.has(sem)) return true;
    return false;
  });

  return { scopedSemesters, maxYears };
}

export function buildTranscriptSemestersMap(params: {
  currentStudent: StudentSyncProfile | null;
  cohortYear: string | number | null;
  completedCourses: Set<string>;
  coursesById: Map<string, Course>;
  courseGrades: Record<string, number>;
  upcomingPlanningSemester: string;
}): Map<string, TranscriptSemesterRecord> {
  const {
    currentStudent,
    cohortYear,
    completedCourses,
    coursesById,
    courseGrades,
    upcomingPlanningSemester,
  } = params;

  const map = new Map<string, TranscriptSemesterRecord>();

  if (currentStudent?.semesters && currentStudent.semesters.length > 0) {
    const chronologicalSemesters = [...currentStudent.semesters].sort(
      (a, b) => parseSemesterWeight(a.title) - parseSemesterWeight(b.title),
    );

    let regularSemIndex = 0;

    chronologicalSemesters.forEach((sem) => {
      const isSummer =
        sem.title.includes("صيفي") ||
        sem.title.includes("الصيفية") ||
        sem.title.toLowerCase().includes("summer");

      const resolved = resolveAcademicSemester(
        sem.title,
        cohortYear,
        isSummer ? undefined : regularSemIndex,
      );

      if (!isSummer) {
        regularSemIndex++;
      }

      const totalCredits = sem.courses.reduce(
        (sum, c) => sum + (c.credits || 0),
        0,
      );
      const passedCredits = sem.courses
        .filter((c) => c.isPassed)
        .reduce((sum, c) => sum + (c.credits || 0), 0);
      const registeredCredits = sem.courses
        .filter(
          (c) =>
            c.isRegistered ||
            c.status === "مسجل" ||
            (c.grade === null && !c.isPassed && !c.isFailed),
        )
        .reduce((sum, c) => sum + (c.credits || 0), 0);

      const graded = sem.courses.filter(
        (c) =>
          typeof c.grade === "number" &&
          !isNaN(c.grade) &&
          c.credits > 0 &&
          c.grade >= 0,
      );
      const gpa =
        graded.length > 0
          ? graded.reduce(
              (sum, c) => sum + (c.grade as number) * c.credits,
              0,
            ) / graded.reduce((sum, c) => sum + c.credits, 0)
          : null;

      const isCurrentOrInProgress =
        registeredCredits > 0 ||
        (passedCredits === 0 && totalCredits > 0 && graded.length === 0);

      const existing = map.get(resolved);
      if (existing) {
        existing.courses.push(...sem.courses);
        existing.totalCredits += totalCredits;
        existing.passedCredits += passedCredits;
        existing.registeredCredits += registeredCredits;
        existing.isCurrentOrInProgress =
          existing.isCurrentOrInProgress || isCurrentOrInProgress;
        existing.originalTitle = `${existing.originalTitle} + ${sem.title}`;
      } else {
        map.set(resolved, {
          originalTitle: sem.title,
          courses: [...sem.courses],
          totalCredits,
          passedCredits,
          registeredCredits,
          isCurrentOrInProgress,
          gpa,
        });
      }
    });
  } else if (completedCourses.size > 0) {
    completedCourses.forEach((courseId) => {
      const c = coursesById.get(courseId);
      if (!c) return;

      const recSem = getRecommendedSemesterOfCourse(c) || REGULAR_SEMESTERS[0];
      const recIdx = SEMESTERS.indexOf(recSem);
      const upcomingIdx = SEMESTERS.indexOf(upcomingPlanningSemester);
      if (upcomingIdx >= 0 && recIdx >= upcomingIdx) {
        return;
      }

      const grade =
        courseGrades[c.id] ?? currentStudent?.courseGrades?.[c.id] ?? null;

      const semCourse: StudentSemesterCourse = {
        code: c.id,
        name: c.name,
        credits: c.credits,
        grade,
        status: "ناجح",
        isPassed: true,
        isRegistered: false,
        isFailed: false,
      };

      const existing = map.get(recSem);
      if (existing) {
        existing.courses.push(semCourse);
        existing.totalCredits += c.credits;
        existing.passedCredits += c.credits;
        const graded = existing.courses.filter(
          (cr) =>
            typeof cr.grade === "number" &&
            !isNaN(cr.grade) &&
            cr.credits > 0 &&
            cr.grade >= 0,
        );
        existing.gpa =
          graded.length > 0
            ? graded.reduce(
                (sum, cr) => sum + (cr.grade as number) * cr.credits,
                0,
              ) / graded.reduce((sum, cr) => sum + cr.credits, 0)
            : null;
      } else {
        map.set(recSem, {
          originalTitle: recSem,
          courses: [semCourse],
          totalCredits: c.credits,
          passedCredits: c.credits,
          registeredCredits: 0,
          isCurrentOrInProgress: false,
          gpa: typeof grade === "number" && grade >= 0 ? grade : null,
        });
      }
    });
  }

  return map;
}

export function checkCourseSeasonality(
  course: Course,
  semesterName: string,
): CourseSeasonInfo {
  const semSummer = semesterName.includes("صيفي");
  const semFirst = semesterName.includes("الأول");
  const semSecond = semesterName.includes("الثاني");

  let isMismatch = false;
  let label = "";

  if (course.availableSemesters && course.availableSemesters.length > 0) {
    if (semSummer && !course.availableSemesters.includes("summer")) {
      isMismatch = true;
      label = "لا يطرح بالصيفي";
    } else if (semFirst && !course.availableSemesters.includes("first")) {
      isMismatch = true;
      label = "يطرح بالفصل الثاني فقط";
    } else if (semSecond && !course.availableSemesters.includes("second")) {
      isMismatch = true;
      label = "يطرح بالفصل الأول فقط";
    }
  } else if (course.seasonal) {
    if (course.seasonal === "first") {
      label = "فصل أول فقط";
      if (semSecond || semSummer) isMismatch = true;
    } else if (course.seasonal === "second") {
      label = "فصل ثاني فقط";
      if (semFirst || semSummer) isMismatch = true;
    } else if (course.seasonal === "both") {
      label = "كلا الفصلين";
      if (semSummer) isMismatch = true;
    }
  }

  return {
    isMismatch,
    label,
    isSeasonal: Boolean(course.seasonal || course.availableSemesters?.length),
  };
}

export function checkCoursePrerequisites(params: {
  course: Course;
  semesterName: string;
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  creditsBeforeSemesterMap: Map<string, number>;
  baseCompletedCredits: number;
  coursesById: Map<string, Course>;
}): CoursePrereqStatus {
  const {
    course,
    semesterName,
    completedCourses,
    plannedCourses,
    creditsBeforeSemesterMap,
    baseCompletedCredits,
    coursesById,
  } = params;

  const semIdx = SEMESTERS.indexOf(semesterName);
  const missingPrereqs: string[] = [];
  let creditThresholdViolated = false;

  if (course.minCredits && course.minCredits > 0) {
    const creditsBeforeThisSem =
      creditsBeforeSemesterMap.get(semesterName) ?? baseCompletedCredits;
    if (creditsBeforeThisSem < course.minCredits) {
      creditThresholdViolated = true;
    }
  }

  if (course.prerequisites && course.prerequisites.length > 0) {
    for (const prereqRule of course.prerequisites) {
      const rule = String(prereqRule).trim();
      if (isPrerequisiteSatisfied(rule, completedCourses)) continue;

      const alternatives = rule
        .split(/[/|]|\s+OR\s+/i)
        .map((s) => s.trim())
        .filter(Boolean);

      const satisfiedEarlier = alternatives.some((altId) => {
        const plannedSem = plannedCourses[altId];
        if (!plannedSem) return false;
        const plannedSemIdx = SEMESTERS.indexOf(plannedSem);
        return plannedSemIdx >= 0 && plannedSemIdx < semIdx;
      });

      if (!satisfiedEarlier) {
        missingPrereqs.push(rule);
      }
    }
  }

  if (course.coPrerequisites && course.coPrerequisites.length > 0) {
    for (const coId of course.coPrerequisites) {
      if (completedCourses.has(coId)) continue;
      const plannedSem = plannedCourses[coId];
      const plannedSemIdx = plannedSem ? SEMESTERS.indexOf(plannedSem) : -1;
      const satisfiedSameOrEarlier =
        plannedSem === semesterName ||
        (plannedSemIdx >= 0 && (semIdx < 0 || plannedSemIdx <= semIdx));
      if (!satisfiedSameOrEarlier) {
        missingPrereqs.push(coId);
      }
    }
  }

  const missingPrereqNames = missingPrereqs.map((rule) => {
    const alts = rule
      .split(/[/|]|\s+OR\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);
    return alts.map((id) => coursesById.get(id)?.name || id).join(" أو ");
  });

  return {
    ok: missingPrereqs.length === 0 && !creditThresholdViolated,
    missingPrereqs,
    missingPrereqNames,
    creditThresholdViolated,
    minCreditsRequired: course.minCredits,
  };
}
