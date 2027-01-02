import {
  courseCommonNames,
  getRecommendedSemesterOfCourse,
  type ElectiveSlotDef,
} from "../../constants";
import type { AdvisoryPlanResult } from "../../core/advisoryPlan";
import { isDegreeCreditBearing } from "../../core/courseProgress";
import type { Course } from "../../data";

export type ListGroupBy = "category" | "semester";

export interface ListCategory {
  key: string;
  label: string;
  badge: string;
  req?: number;
  isSemester: boolean;
}

export type ListItem =
  { type: "course"; course: Course } | { type: "slot"; slotId: string };

export function buildListViewCategories(params: {
  listGroupBy: ListGroupBy;
  categoryRequirements?: Record<string, number>;
  courses: Course[];
  allowedSemesterNames: string[];
}): ListCategory[] {
  const { listGroupBy, categoryRequirements, courses, allowedSemesterNames } =
    params;

  if (listGroupBy === "category") {
    const catOrder = [
      "متطلب استدراكي إجباري",
      "متطلب جامعة إجباري",
      "متطلب جامعة اختياري",
      "متطلب كلية إجباري",
      "متطلب كلية اختياري",
      "متطلب تخصص إجباري",
      "متطلب تخصص اختياري",
    ];
    const badgeMap: Record<string, string> = {
      "متطلب استدراكي إجباري": "bg-slate-100 text-slate-800 border-slate-200",
      "متطلب جامعة إجباري": "bg-blue-100 text-blue-800 border-blue-200",
      "متطلب جامعة اختياري": "bg-indigo-100 text-indigo-800 border-indigo-200",
      "متطلب كلية إجباري": "bg-teal-100 text-teal-800 border-teal-200",
      "متطلب كلية اختياري":
        "bg-emerald-100 text-emerald-800 border-emerald-200",
      "متطلب تخصص إجباري": "bg-purple-100 text-purple-800 border-purple-200",
      "متطلب تخصص اختياري": "bg-pink-100 text-pink-800 border-pink-200",
    };
    const labelMap: Record<string, string> = {
      "متطلب استدراكي إجباري": "المتطلبات الاستدراكية",
      "متطلب جامعة إجباري": "متطلبات الجامعة الإجبارية",
      "متطلب جامعة اختياري": "متطلبات الجامعة الاختيارية",
      "متطلب كلية إجباري": "متطلبات الكلية الإجبارية",
      "متطلب كلية اختياري": "متطلبات الكلية الاختيارية",
      "متطلب تخصص إجباري": "متطلبات التخصص الإجبارية",
      "متطلب تخصص اختياري": "متطلبات التخصص الاختيارية",
    };

    const allCats = new Set<string>();
    if (categoryRequirements) {
      Object.keys(categoryRequirements).forEach((k) => allCats.add(k));
    }
    courses.forEach((c) => {
      if (c.category) allCats.add(c.category);
    });

    const sortedCats = Array.from(allCats).sort((a, b) => {
      const idxA = catOrder.indexOf(a);
      const idxB = catOrder.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    return sortedCats.map((key) => {
      const req =
        categoryRequirements?.[key] ??
        courses
          .filter((c) => c.category === key)
          .reduce((sum, c) => sum + c.credits, 0);
      return {
        key,
        label: labelMap[key] || key,
        badge: badgeMap[key] || "bg-gray-100 text-gray-800 border-gray-200",
        req,
        isSemester: false,
      };
    });
  }

  return allowedSemesterNames.map((s) => ({
    key: s,
    label: s,
    badge: "bg-indigo-50 text-indigo-800 border-indigo-200",
    isSemester: true,
  }));
}

export function buildCategoryItems(params: {
  cat: ListCategory;
  activeCourses: Course[];
  courses: Course[];
  coursesById: Map<string, Course>;
  advisoryPlan: AdvisoryPlanResult;
  activeMajorId?: string;
  semesterSlots: Record<string, string[]>;
  electiveDefs: Record<string, ElectiveSlotDef>;
  selectedElectives: Record<string, string>;
  completedCourses: ReadonlySet<string>;
  completedCreditsPerCategory: Record<string, number>;
  hideCompletedInList: boolean;
  searchQuery: string;
}): { itemsList: ListItem[]; totalCr: number; doneCr: number } {
  const {
    cat,
    activeCourses,
    courses,
    coursesById,
    advisoryPlan,
    activeMajorId,
    semesterSlots,
    electiveDefs,
    selectedElectives,
    completedCourses,
    completedCreditsPerCategory,
    hideCompletedInList,
    searchQuery,
  } = params;

  let itemsList: ListItem[];
  let totalCr: number;
  let doneCr: number;

  if (cat.isSemester) {
    const semCourses = activeCourses.filter((course) => {
      const sem =
        advisoryPlan.courseSemesterMap[course.id] ||
        getRecommendedSemesterOfCourse(
          course,
          activeMajorId,
          advisoryPlan.maxYears,
        );
      return sem === cat.key;
    });
    const hasExplicitSlots = Object.keys(electiveDefs).length > 0;
    const displayedSemCourses = hasExplicitSlots
      ? semCourses.filter((course) => !course.category.includes("اختياري"))
      : semCourses;
    const slots = hasExplicitSlots ? semesterSlots[cat.key] || [] : [];
    itemsList = [
      ...displayedSemCourses.map(
        (course): ListItem => ({ type: "course", course }),
      ),
      ...slots.map((slotId): ListItem => ({ type: "slot", slotId })),
    ];

    totalCr = itemsList.reduce((sum, item) => {
      if (item.type === "course") {
        return isDegreeCreditBearing(item.course)
          ? sum + item.course.credits
          : sum;
      }
      const slotDef = electiveDefs[item.slotId];
      const matchingCourses = courses.filter(
        (c) =>
          c.category === slotDef?.category &&
          (!slotDef?.electiveGroup || c.electiveGroup === slotDef.electiveGroup),
      );
      const defaultCourse = slotDef
        ? coursesById.get(slotDef.defaultCourseId) || matchingCourses[0]
        : undefined;
      return sum + (defaultCourse?.credits || 3);
    }, 0);

    doneCr = itemsList.reduce((sum, item) => {
      const cId =
        item.type === "course"
          ? item.course.id
          : selectedElectives[item.slotId];
      if (cId && completedCourses.has(cId)) {
        const course = coursesById.get(cId);
        if (course && isDegreeCreditBearing(course)) {
          return sum + (course.credits || 0);
        }
      }
      return sum;
    }, 0);
  } else {
    totalCr = cat.req || 0;
    doneCr = completedCreditsPerCategory[cat.key] || 0;
    itemsList = activeCourses
      .filter((course) => course.category === cat.key)
      .map((course): ListItem => ({ type: "course", course }));
  }

  if (hideCompletedInList) {
    itemsList = itemsList.filter((item) => {
      const cId =
        item.type === "course"
          ? item.course.id
          : selectedElectives[item.slotId];
      return !cId || !completedCourses.has(cId);
    });
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    itemsList = itemsList.filter((item) => {
      const slotCourseId =
        item.type === "slot" ? selectedElectives[item.slotId] : undefined;
      const c =
        item.type === "course"
          ? item.course
          : slotCourseId
            ? coursesById.get(slotCourseId)
            : undefined;
      return (
        c?.name.toLowerCase().includes(q) ||
        c?.id.includes(q) ||
        (courseCommonNames[c?.id || ""] || "").toLowerCase().includes(q)
      );
    });
  }

  return { itemsList, totalCr, doneCr };
}
