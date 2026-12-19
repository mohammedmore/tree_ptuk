import type { Course } from "../../../data";
import {
  getRecommendedSemesterOfCourse,
  getYearFromId,
  getYearOfCourse,
} from "../../../constants";
import { resolveMajorDegreeYears } from "../../../core/advisoryPlan";
import { isCourseAvailable } from "../../../core/courseProgress";
import { normalizeArabicText, wordsMatch } from "../../../utils";
import type {
  CatalogCourse,
  CatalogScheduleFilters,
} from "../../../services/scheduleSolver";
import {
  toDecimalHour,
  type EligibleCourseGroup,
  type EligibleCourseItem,
} from "./types";

export function buildEligibleMajorCourses(params: {
  courses: Course[];
  completedSet: Set<string>;
  openCatalogCoursesMap: Map<string, CatalogCourse>;
  plannedCourses: Record<string, string>;
  selectedSemester: string;
  selectedYearName: string;
}): EligibleCourseItem[] {
  const {
    courses,
    completedSet,
    openCatalogCoursesMap,
    plannedCourses,
    selectedSemester,
    selectedYearName,
  } = params;

  return courses
    .filter((course) => {
      if (completedSet.has(course.id)) return false;
      if (!openCatalogCoursesMap.has(course.id)) return false;
      if (!isCourseAvailable(course, completedSet, courses)) return false;
      return true;
    })
    .map((course) => {
      const catalogCourse = openCatalogCoursesMap.get(course.id)!;
      const recSemester = getRecommendedSemesterOfCourse(course);
      const plannedSemester = plannedCourses[course.id];
      const recYear = recSemester.split(" - ")[0] || "";
      const yearDigit = getYearFromId(course.id);
      const selectedYearDigit = selectedYearName.replace("السنة ", "").trim();
      return {
        ...course,
        sectionsCount: catalogCourse.sections?.length ?? 0,
        sections: catalogCourse.sections ?? [],
        recommendedSemester: recSemester,
        isDesignatedSemester:
          recSemester === selectedSemester ||
          plannedSemester === selectedSemester,
        isDesignatedYear:
          recYear === selectedYearName ||
          plannedSemester?.startsWith(selectedYearName) ||
          yearDigit === selectedYearDigit,
      };
    });
}

export function groupEligibleCourses(params: {
  eligibleMajorCourses: EligibleCourseItem[];
  eligibleGroupBy: "year" | "category";
  retakeCourseIds: Set<string>;
  totalDegreeCredits?: number;
  activeMajorId?: string;
}): EligibleCourseGroup[] {
  const {
    eligibleMajorCourses,
    eligibleGroupBy,
    retakeCourseIds,
    totalDegreeCredits,
    activeMajorId,
  } = params;

  if (eligibleMajorCourses.length === 0) return [];
  const retakeCourses = eligibleMajorCourses.filter((c) =>
    retakeCourseIds.has(c.id),
  );
  const retakeGroup: EligibleCourseGroup[] =
    retakeCourses.length > 0
      ? [
          {
            id: "retake-priority",
            title: "مساقات الإعادة للتحسين (أولوية رفع المعدل)",
            courses: retakeCourses,
          },
        ]
      : [];

  if (eligibleGroupBy === "year") {
    const allYearNames = [
      "السنة الأولى",
      "السنة الثانية",
      "السنة الثالثة",
      "السنة الرابعة",
      "السنة الخامسة",
    ];
    const maxYears = resolveMajorDegreeYears(
      totalDegreeCredits,
      activeMajorId,
    ).maxYears;
    const yearOrder = [
      ...allYearNames.slice(0, maxYears),
      "مساقات عامة / أخرى",
    ];
    const groupsMap = new Map<string, EligibleCourseItem[]>();
    for (const course of eligibleMajorCourses) {
      let yName = "مساقات عامة / أخرى";
      const rec = course.recommendedSemester || "";
      if (rec.startsWith("السنة ")) {
        const parsed = (rec.split(" - ")[0] ?? "").trim();
        yName = yearOrder.includes(parsed)
          ? parsed
          : allYearNames[maxYears - 1] || "مساقات عامة / أخرى";
      } else {
        const yNum = parseInt(getYearOfCourse(course, undefined, maxYears), 10);
        yName =
          !isNaN(yNum) && yNum >= 1 && yNum <= maxYears
            ? allYearNames[yNum - 1] || "مساقات عامة / أخرى"
            : "مساقات عامة / أخرى";
      }
      const existing = groupsMap.get(yName) ?? [];
      existing.push(course);
      groupsMap.set(yName, existing);
    }
    return [
      ...retakeGroup,
      ...yearOrder
        .filter((y) => (groupsMap.get(y)?.length ?? 0) > 0)
        .map((y) => ({ id: y, title: y, courses: groupsMap.get(y)! })),
    ];
  }

  const categoryOrder = [
    "متطلب تخصص إجباري",
    "متطلب كلية إجباري",
    "متطلب جامعة إجباري",
    "متطلب تخصص اختياري",
    "متطلب جامعة اختياري",
    "متطلب استدراكي إجباري",
  ];
  const groupsMap = new Map<string, EligibleCourseItem[]>();
  for (const course of eligibleMajorCourses) {
    const cat = (course.category || "متطلبات أخرى").trim();
    const existing = groupsMap.get(cat) ?? [];
    existing.push(course);
    groupsMap.set(cat, existing);
  }
  const sortedCategories = Array.from(groupsMap.keys()).sort((a, b) => {
    const idxA = categoryOrder.indexOf(a);
    const idxB = categoryOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b, "ar");
  });
  return [
    ...retakeGroup,
    ...sortedCategories.map((cat) => ({
      id: cat,
      title: cat,
      courses: groupsMap.get(cat)!,
    })),
  ];
}

export function buildEffectiveScheduleFilters(params: {
  scheduleFilters: CatalogScheduleFilters;
  earliestClassTime: string;
  latestClassTime: string;
  preferredDoctor: string | null;
  selectedCourses: CatalogCourse[];
}): CatalogScheduleFilters {
  const {
    scheduleFilters,
    earliestClassTime,
    latestClassTime,
    preferredDoctor,
    selectedCourses,
  } = params;

  const commuterExcludedSections: Record<string, string[]> = {};
  if (earliestClassTime || latestClassTime) {
    const minHour = earliestClassTime ? toDecimalHour(earliestClassTime) : 0;
    const maxHour = latestClassTime ? toDecimalHour(latestClassTime) : 24;
    selectedCourses.forEach((course) => {
      const courseCode = String(course.code ?? course.id);
      const excluded = new Set<string>();
      course.sections?.forEach((sec) => {
        const violates = sec.blocks?.some((b) => {
          if (!b.days || b.days.length === 0) return false;
          const bStart = toDecimalHour(b.start);
          const bEnd = toDecimalHour(b.end);
          return (
            (minHour > 0 && bStart < minHour) ||
            (maxHour < 24 && bEnd > maxHour)
          );
        });
        if (violates) excluded.add(String(sec.sec));
      });
      if (excluded.size > 0) {
        commuterExcludedSections[courseCode] = Array.from(excluded);
      }
    });
  }

  const pinnedSections: Record<string, string> = {
    ...(scheduleFilters.pinnedSections ?? {}),
  };
  if (preferredDoctor && preferredDoctor.trim()) {
    const docQuery = preferredDoctor.trim();
    selectedCourses.forEach((course) => {
      const courseCode = String(course.code ?? course.id);
      if (!pinnedSections[courseCode]) {
        const matchingSec = course.sections?.find(
          (sec) =>
            wordsMatch(sec.instructor || "", docQuery) ||
            normalizeArabicText(sec.instructor || "").includes(
              normalizeArabicText(docQuery),
            ),
        );
        if (matchingSec) {
          pinnedSections[courseCode] = String(matchingSec.sec);
        }
      }
    });
  }

  return {
    ...scheduleFilters,
    excludedSections: { ...(scheduleFilters.excludedSections ?? {}) },
    commuterExcludedSections,
    commuterTimeRange:
      earliestClassTime || latestClassTime
        ? {
            earliest: earliestClassTime || undefined,
            latest: latestClassTime || undefined,
          }
        : undefined,
    pinnedSections,
  };
}
