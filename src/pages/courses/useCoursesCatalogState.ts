import { useMemo } from "react";
import type { Course } from "../../data";
import { isCourseAvailable as defaultIsCourseAvailable } from "../../core/courseProgress";
import type { CatalogCourse } from "../../services/scheduleSolver";
import { normalizeArabicText, matchDoctorName } from "../../utils";
import type {
  CoursesStatusFilter,
  ElectiveBucketSummary,
} from "./CoursesHeaderFilters";
import { groupCoursesByYear } from "./coursesUtils";

interface UseCoursesCatalogStateParams {
  courses: Course[];
  completedCourses: Set<string>;
  courseGrades?: Record<string, number>;
  categoryRequirements: Record<string, number>;
  catalogMap: Record<string, CatalogCourse>;
  trackedMap: Record<string, boolean>;
  searchQuery: string;
  statusFilter: CoursesStatusFilter;
  categoryFilter: string;
  selectedInstructor: string;
  seasonalFilter: string;
}

export function useCoursesCatalogState({
  courses,
  completedCourses,
  courseGrades,
  categoryRequirements,
  catalogMap,
  trackedMap,
  searchQuery,
  statusFilter,
  categoryFilter,
  selectedInstructor,
  seasonalFilter,
}: UseCoursesCatalogStateParams) {
  const coursesById = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses],
  );

  const unlockedMap = useMemo(() => {
    const map: Record<string, Course[]> = {};
    for (const c of courses) {
      for (const prereqRule of c.prerequisites || []) {
        const ids = prereqRule
          .split(/[/|]|\s+OR\s+/i)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const prereqId of ids) {
          if (!map[prereqId]) map[prereqId] = [];
          map[prereqId].push(c);
        }
      }
    }
    return map;
  }, [courses]);

  const { allInstructors, doctorCourseCountMap } = useMemo(() => {
    const instructors = new Set<string>();
    const countMap: Record<string, number> = {};
    for (const catCourse of Object.values(catalogMap)) {
      const seen = new Set<string>();
      for (const s of catCourse.sections || []) {
        const inst = s.instructor?.trim();
        if (inst && inst !== "غير محدد" && inst !== "TBA") {
          instructors.add(inst);
          seen.add(inst);
        }
      }
      seen.forEach((inst) => {
        countMap[inst] = (countMap[inst] || 0) + 1;
      });
    }
    return {
      allInstructors: Array.from(instructors).sort(),
      doctorCourseCountMap: countMap,
    };
  }, [catalogMap]);

  const electiveBuckets = useMemo<ElectiveBucketSummary[]>(() => {
    const buckets: ElectiveBucketSummary[] = [];
    Object.entries(categoryRequirements).forEach(([cat, reqCredits]) => {
      if (cat.includes("اختياري") && reqCredits > 0) {
        const catCourses = courses.filter((c) => c.category === cat);
        const compCourses = catCourses.filter((c) =>
          completedCourses.has(c.id),
        );
        const compCredits = compCourses.reduce((sum, c) => sum + c.credits, 0);
        const typicalCredits =
          catCourses.length > 0
            ? Math.max(
                1,
                Math.min(
                  ...catCourses
                    .map((c) => c.credits)
                    .filter((cr) => Number.isFinite(cr) && cr > 0),
                ),
              )
            : cat.includes("جامعة")
              ? 2
              : 3;
        buckets.push({
          category: cat,
          requiredCredits: reqCredits,
          completedCredits: compCredits,
          completedCoursesCount: compCourses.length,
          totalCoursesCount: Math.ceil(reqCredits / typicalCredits),
          isFulfilled: compCredits >= reqCredits,
        });
      }
    });
    return buckets;
  }, [categoryRequirements, courses, completedCourses]);

  const totalEquivalentCredits = useMemo(
    () =>
      courses.reduce(
        (sum, c) =>
          completedCourses.has(c.id) && courseGrades?.[c.id] === -1
            ? sum + c.credits
            : sum,
        0,
      ),
    [courses, completedCourses, courseGrades],
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set);
  }, [courses]);

  const fulfilledCategoryCourseIds = useMemo(() => {
    const requiredByCat = new Map(
      Object.entries(categoryRequirements).map(([cat, cr]) => [
        normalizeArabicText(cat),
        Number(cr),
      ]),
    );
    const completedByCat = new Map<string, number>();
    courses.forEach((course) => {
      if (!completedCourses.has(course.id) || !course.category) return;
      const cat = normalizeArabicText(course.category);
      completedByCat.set(cat, (completedByCat.get(cat) || 0) + course.credits);
    });
    return new Set(
      courses
        .filter((course) => {
          if (!course.category) return false;
          const cat = normalizeArabicText(course.category);
          const req = requiredByCat.get(cat);
          return (
            typeof req === "number" &&
            req > 0 &&
            (completedByCat.get(cat) || 0) >= req
          );
        })
        .map((c) => c.id),
    );
  }, [categoryRequirements, completedCourses, courses]);

  const remainingCoursesSet = useMemo(
    () =>
      new Set(
        courses
          .filter(
            (c) =>
              !completedCourses.has(c.id) &&
              !fulfilledCategoryCourseIds.has(c.id),
          )
          .map((c) => c.id),
      ),
    [completedCourses, courses, fulfilledCategoryCourseIds],
  );

  const availableCoursesSet = useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => {
      if (
        !completedCourses.has(c.id) &&
        !fulfilledCategoryCourseIds.has(c.id) &&
        defaultIsCourseAvailable(c, completedCourses, courses)
      ) {
        set.add(c.id);
      }
    });
    return set;
  }, [courses, completedCourses, fulfilledCategoryCourseIds]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      const q = searchQuery.toLowerCase().trim();
      const catCourse = catalogMap[c.id];
      if (
        selectedInstructor !== "all" &&
        !catCourse?.sections?.some(
          (s) => s.instructor?.trim() === selectedInstructor,
        )
      ) {
        return false;
      }
      if (
        seasonalFilter === "seasonal-only" &&
        (!c.seasonal || c.seasonal === "both")
      )
        return false;
      if (
        seasonalFilter === "first" &&
        c.seasonal !== "first" &&
        c.seasonal !== "both"
      )
        return false;
      if (
        seasonalFilter === "second" &&
        c.seasonal !== "second" &&
        c.seasonal !== "both"
      )
        return false;
      if (seasonalFilter === "summer" && c.seasonal !== "summer") return false;
      if (q) {
        const matchesCode = c.id.toLowerCase().includes(q);
        const matchesName =
          c.name.toLowerCase().includes(q) ||
          normalizeArabicText(c.name).includes(normalizeArabicText(q));
        const matchesInst = catCourse?.sections?.some((s) =>
          s.instructor ? matchDoctorName(s.instructor, q).matches : false,
        );
        const matchesRoom = catCourse?.sections?.some((s) =>
          s.room?.toLowerCase().includes(q),
        );
        if (!matchesCode && !matchesName && !matchesInst && !matchesRoom)
          return false;
      }
      if (statusFilter === "completed" && !completedCourses.has(c.id))
        return false;
      if (statusFilter === "remaining" && !remainingCoursesSet.has(c.id))
        return false;
      if (statusFilter === "available" && !availableCoursesSet.has(c.id))
        return false;
      if (statusFilter === "tracked" && !trackedMap[c.id]) return false;
      if (categoryFilter !== "all" && c.category !== categoryFilter)
        return false;
      return true;
    });
  }, [
    courses,
    searchQuery,
    statusFilter,
    categoryFilter,
    selectedInstructor,
    seasonalFilter,
    completedCourses,
    remainingCoursesSet,
    availableCoursesSet,
    trackedMap,
    catalogMap,
  ]);

  const yearGroups = useMemo(
    () => groupCoursesByYear(filteredCourses, completedCourses),
    [filteredCourses, completedCourses],
  );

  return {
    coursesById,
    unlockedMap,
    allInstructors,
    doctorCourseCountMap,
    electiveBuckets,
    totalEquivalentCredits,
    categories,
    fulfilledCategoryCourseIds,
    remainingCoursesSet,
    availableCoursesSet,
    filteredCourses,
    yearGroups,
  };
}
