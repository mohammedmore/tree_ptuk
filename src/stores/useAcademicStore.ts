import { create } from "zustand";
import type { Course } from "../data";
import {
  courses as defaultCourses,
  categoryRequirements as defaultCategoryRequirements,
} from "../data";
import type { StudentSyncProfile } from "../services/studentService";
import { getCachedStudentProfile } from "../services/studentService";
import {
  getActiveMajorId,
  getActiveMajorName,
  setActiveMajorId,
} from "../services/majorService";
import { triggerHaptic } from "../utils/haptics";
import { SEMESTERS } from "../constants";
import { readAppStorageValue, writeAppStorageValue } from "../appStorage";
import { determineUpcomingSemester } from "../utils/semesterUtils";

const DEFAULT_SELECTED_ELECTIVES: Record<string, string> = {
  univ_1: "13020001",
  univ_2: "13020009",
  univ_3: "13020026",
  spec_1: "12140416",
  spec_2: "12140549",
  spec_3: "12140505",
  spec_4: "12140510",
  spec_5: "12140526",
};

const DEFAULT_PLANNING_SEMESTER = SEMESTERS[0] || "السنة الأولى - الفصل الأول";
const DEFAULT_END_SEMESTER = "السنة الخامسة - الفصل الثاني";

function hasLocalStorage(): boolean {
  try {
    return typeof window !== "undefined" && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function safeReadAppStorage<T>(key: string, fallback: T): T {
  if (!hasLocalStorage()) return fallback;
  return readAppStorageValue<T>(key, fallback, () => {});
}

function safeWriteAppStorage(key: string, value: unknown): void {
  if (!hasLocalStorage()) return;
  writeAppStorageValue(key, value);
}

export function sanitizeCategoryRequirements(
  reqs?: Record<string, number> | null,
  majorName = "",
): Record<string, number> {
  if (!reqs || Object.keys(reqs).length === 0) {
    return defaultCategoryRequirements;
  }

  const normalizedName = majorName.toLowerCase();
  const isDiplomaName =
    normalizedName.includes("دبلوم") || normalizedName.includes("diploma");
  const isFiveYear =
    !isDiplomaName &&
    (normalizedName.includes("أنظمة الحاسوب") ||
      (normalizedName.includes("هندسة") &&
        !normalizedName.includes("برمجيات") &&
        !normalizedName.includes("الذكاء") &&
        !normalizedName.includes("ذكاء") &&
        !normalizedName.includes("زراع") &&
        !normalizedName.includes("علوم الحاسوب") &&
        !normalizedName.includes("علم الحاسوب")));

  const rawSum = Object.entries(reqs).reduce((acc, [cat, cr]) => {
    if (cat.includes("استدراكي")) return acc;
    return acc + (typeof cr === "number" ? cr : 0);
  }, 0);
  const isDiploma = isDiplomaName || (rawSum >= 60 && rawSum <= 85);

  const clean: Record<string, number> = { ...reqs };
  if (clean["متطلب تخصص اختياري"] && clean["متطلب تخصص اختياري"] > 21) {
    clean["متطلب تخصص اختياري"] = isDiploma ? 6 : isFiveYear ? 15 : 9;
  }
  if (clean["متطلب جامعة اختياري"] && clean["متطلب جامعة اختياري"] > 12) {
    clean["متطلب جامعة اختياري"] = isDiploma ? 3 : isFiveYear ? 6 : 9;
  }
  if (clean["متطلب كلية اختياري"] && clean["متطلب كلية اختياري"] > 9) {
    clean["متطلب كلية اختياري"] = 3;
  }

  const sum = Object.entries(clean).reduce((acc, [cat, cr]) => {
    if (cat.includes("استدراكي")) return acc;
    return acc + (typeof cr === "number" ? cr : 0);
  }, 0);

  if (sum < 60 || sum > 220) {
    return defaultCategoryRequirements;
  }

  return clean;
}

export interface AcademicState {
  courses: Course[];
  activeMajorId: string;
  activeMajorName: string;
  categoryRequirements: Record<string, number>;
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  currentPlanningSemester: string;
  exemptedCourses: Set<string>;
  registeredCourses: Set<string>;
  courseGrades: Record<string, number>;
  courseMarks: Record<string, number>;
  failedCourseIds: string[];
  selectedElectives: Record<string, string>;
  lockedSemesters: Set<string>;
  planStartSemester: string;
  planEndSemester: string;
  hidePastSemesters: boolean;
  currentStudent: StudentSyncProfile | null;

  // Actions
  setCourses: (courses: Course[]) => void;
  setActiveMajor: (
    id: string,
    name?: string,
    requirements?: Record<string, number>,
  ) => void;
  setCategoryRequirements: (reqs: Record<string, number>) => void;
  setCompletedCourses: (
    completed: Set<string> | ((prev: Set<string>) => Set<string>),
  ) => void;
  toggleCompleteCourse: (courseId: string) => void;
  setPlannedCourses: (
    planned:
      | Record<string, string>
      | ((prev: Record<string, string>) => Record<string, string>),
  ) => void;
  planCourse: (courseId: string, semester?: string) => void;
  unplanCourse: (courseId: string) => void;
  setCurrentPlanningSemester: (semester: string) => void;
  setCourseGrades: (
    grades:
      | Record<string, number>
      | ((prev: Record<string, number>) => Record<string, number>),
  ) => void;
  setCourseGrade: (courseId: string, grade: number) => void;
  setCourseMarks: (
    marks:
      | Record<string, number>
      | ((prev: Record<string, number>) => Record<string, number>),
  ) => void;
  setFailedCourseIds: (ids: string[] | ((prev: string[]) => string[])) => void;
  setSelectedElectives: (
    electives:
      | Record<string, string>
      | ((prev: Record<string, string>) => Record<string, string>),
  ) => void;
  setLockedSemesters: (
    locked: Set<string> | ((prev: Set<string>) => Set<string>),
  ) => void;
  toggleLockSemester: (semester: string) => void;
  setPlanStartSemester: (semester: string) => void;
  setPlanEndSemester: (semester: string) => void;
  setHidePastSemesters: (hide: boolean) => void;
  setExemptedCourses: (
    exempted: Set<string> | ((prev: Set<string>) => Set<string>),
  ) => void;
  setStudentProfile: (profile: StudentSyncProfile | null) => void;
  syncFromStudentProfile: (profile: StudentSyncProfile) => void;
  hydrateFromStorage: () => void;
  resetAcademicProgress: () => void;
  resetForLogout: () => void;
}

function buildInitialAcademicSnapshot() {
  const initialStudent = getCachedStudentProfile();
  const savedMajorId = getActiveMajorId();

  let initialCourses = defaultCourses;
  let cachedCategoryRequirements: Record<string, number> | null = null;
  if (initialStudent?.planCourses?.length) {
    initialCourses = initialStudent.planCourses;
  } else if (hasLocalStorage() && savedMajorId) {
    try {
      const cachedPlan = window.localStorage.getItem(
        `ptuk_major_plan_${savedMajorId.toLowerCase().trim()}`,
      );
      if (cachedPlan) {
        const parsed = JSON.parse(cachedPlan);
        if (Array.isArray(parsed?.courses) && parsed.courses.length > 0) {
          initialCourses = parsed.courses;
        }
        if (
          parsed?.categoryRequirements &&
          typeof parsed.categoryRequirements === "object" &&
          Object.keys(parsed.categoryRequirements).length > 0
        ) {
          cachedCategoryRequirements = parsed.categoryRequirements;
        }
      }
    } catch {
      // Ignore cached major plan parse failure
    }
  }

  const storedCompleted = safeReadAppStorage<Set<string>>(
    "completed_courses",
    new Set<string>(),
  );
  const completedCourses =
    storedCompleted.size > 0
      ? storedCompleted
      : new Set<string>(initialStudent?.passedCourseIds || []);

  const storedFailed = safeReadAppStorage<string[]>("failed_course_ids", []);
  const failedCourseIds =
    storedFailed.length > 0
      ? storedFailed
      : [...(initialStudent?.failedCourseIds || [])];

  const storedGrades = safeReadAppStorage<Record<string, number>>(
    "course_grades",
    {},
  );
  const courseGrades =
    Object.keys(storedGrades).length > 0
      ? storedGrades
      : { ...(initialStudent?.courseGrades || {}) };

  const activeMajorId =
    initialStudent?.majorId ||
    (initialStudent?.majorName
      ? initialStudent.majorName.trim().replace(/\s+/g, "-")
      : savedMajorId || "cse-2023");

  const resolvedMajorName =
    initialStudent?.majorName ||
    getActiveMajorName() ||
    "الخطة الدراسية الجامعية";

  return {
    courses: initialCourses,
    activeMajorId,
    activeMajorName: resolvedMajorName,
    categoryRequirements:
      initialStudent?.categoryRequirements &&
      Object.keys(initialStudent.categoryRequirements).length > 0
        ? sanitizeCategoryRequirements(
            initialStudent.categoryRequirements,
            resolvedMajorName,
          )
        : cachedCategoryRequirements
          ? sanitizeCategoryRequirements(
              cachedCategoryRequirements,
              resolvedMajorName,
            )
          : defaultCategoryRequirements,
    completedCourses,
    plannedCourses: safeReadAppStorage<Record<string, string>>(
      "planned_courses",
      {},
    ),
    currentPlanningSemester: safeReadAppStorage<string>(
      "selected_planning_semester",
      DEFAULT_PLANNING_SEMESTER,
    ),
    exemptedCourses: new Set<string>(),
    registeredCourses: new Set<string>(
      initialStudent?.registeredCourseIds || [],
    ),
    courseGrades,
    courseMarks: safeReadAppStorage<Record<string, number>>("course_marks", {}),
    failedCourseIds,
    selectedElectives: safeReadAppStorage<Record<string, string>>(
      "selected_electives_map",
      DEFAULT_SELECTED_ELECTIVES,
    ),
    lockedSemesters: safeReadAppStorage<Set<string>>(
      "ptuk_locked_semesters",
      new Set<string>(),
    ),
    planStartSemester: safeReadAppStorage<string>(
      "plan_start_semester",
      DEFAULT_PLANNING_SEMESTER,
    ),
    planEndSemester: safeReadAppStorage<string>(
      "plan_end_semester",
      DEFAULT_END_SEMESTER,
    ),
    hidePastSemesters: safeReadAppStorage<boolean>(
      "hide_past_semesters",
      false,
    ),
    currentStudent: initialStudent,
  };
}

export const useAcademicStore = create<AcademicState>((set, get) => ({
  ...buildInitialAcademicSnapshot(),

  setCourses: (courses) => set({ courses }),

  setActiveMajor: (id, name, requirements) =>
    set((state) => {
      const nextName = name ?? state.activeMajorName;
      return {
        activeMajorId: id,
        activeMajorName: nextName,
        categoryRequirements:
          requirements && Object.keys(requirements).length > 0
            ? sanitizeCategoryRequirements(requirements, nextName)
            : state.categoryRequirements,
      };
    }),

  setCategoryRequirements: (categoryRequirements) =>
    set({ categoryRequirements }),

  setCompletedCourses: (completed) =>
    set((state) => {
      const next =
        typeof completed === "function"
          ? completed(state.completedCourses)
          : completed;
      safeWriteAppStorage("completed_courses", next);
      return { completedCourses: next };
    }),

  toggleCompleteCourse: (courseId) =>
    set((state) => {
      const nextCompleted = new Set(state.completedCourses);
      const nextPlanned = { ...state.plannedCourses };

      if (nextCompleted.has(courseId)) {
        nextCompleted.delete(courseId);
        triggerHaptic("light");
      } else {
        nextCompleted.add(courseId);
        triggerHaptic("success");
        if (nextPlanned[courseId]) {
          delete nextPlanned[courseId];
        }
      }

      safeWriteAppStorage("completed_courses", nextCompleted);
      safeWriteAppStorage("planned_courses", nextPlanned);
      return {
        completedCourses: nextCompleted,
        plannedCourses: nextPlanned,
      };
    }),

  setPlannedCourses: (planned) =>
    set((state) => {
      const next =
        typeof planned === "function" ? planned(state.plannedCourses) : planned;
      safeWriteAppStorage("planned_courses", next);
      return { plannedCourses: next };
    }),

  planCourse: (courseId, semester) =>
    set((state) => {
      const nextPlanned = { ...state.plannedCourses };
      if (nextPlanned[courseId]) {
        delete nextPlanned[courseId];
        triggerHaptic("light");
      } else {
        nextPlanned[courseId] =
          semester ||
          state.currentPlanningSemester ||
          DEFAULT_PLANNING_SEMESTER;
        triggerHaptic("selection");
      }
      safeWriteAppStorage("planned_courses", nextPlanned);
      return { plannedCourses: nextPlanned };
    }),

  unplanCourse: (courseId) =>
    set((state) => {
      if (!state.plannedCourses[courseId]) return state;
      const next = { ...state.plannedCourses };
      delete next[courseId];
      safeWriteAppStorage("planned_courses", next);
      return { plannedCourses: next };
    }),

  setCurrentPlanningSemester: (currentPlanningSemester) => {
    safeWriteAppStorage("selected_planning_semester", currentPlanningSemester);
    set({ currentPlanningSemester });
  },

  setCourseGrades: (grades) =>
    set((state) => {
      const next =
        typeof grades === "function" ? grades(state.courseGrades) : grades;
      safeWriteAppStorage("course_grades", next);
      return { courseGrades: next };
    }),

  setCourseGrade: (courseId, grade) =>
    set((state) => {
      const next = {
        ...state.courseGrades,
        [courseId]: grade,
      };
      safeWriteAppStorage("course_grades", next);
      return { courseGrades: next };
    }),

  setCourseMarks: (marks) =>
    set((state) => {
      const next =
        typeof marks === "function" ? marks(state.courseMarks) : marks;
      safeWriteAppStorage("course_marks", next);
      return { courseMarks: next };
    }),

  setFailedCourseIds: (ids) =>
    set((state) => {
      const next = typeof ids === "function" ? ids(state.failedCourseIds) : ids;
      safeWriteAppStorage("failed_course_ids", next);
      return { failedCourseIds: next };
    }),

  setSelectedElectives: (electives) =>
    set((state) => {
      const next =
        typeof electives === "function"
          ? electives(state.selectedElectives)
          : electives;
      safeWriteAppStorage("selected_electives_map", next);
      return { selectedElectives: next };
    }),

  setLockedSemesters: (locked) =>
    set((state) => {
      const next =
        typeof locked === "function" ? locked(state.lockedSemesters) : locked;
      safeWriteAppStorage("ptuk_locked_semesters", next);
      return { lockedSemesters: next };
    }),

  toggleLockSemester: (semester) =>
    set((state) => {
      const next = new Set(state.lockedSemesters);
      if (next.has(semester)) {
        next.delete(semester);
      } else {
        next.add(semester);
      }
      safeWriteAppStorage("ptuk_locked_semesters", next);
      return { lockedSemesters: next };
    }),

  setPlanStartSemester: (planStartSemester) => {
    safeWriteAppStorage("plan_start_semester", planStartSemester);
    set({ planStartSemester });
  },

  setPlanEndSemester: (planEndSemester) => {
    safeWriteAppStorage("plan_end_semester", planEndSemester);
    set({ planEndSemester });
  },

  setHidePastSemesters: (hidePastSemesters) => {
    safeWriteAppStorage("hide_past_semesters", hidePastSemesters);
    set({ hidePastSemesters });
  },

  setExemptedCourses: (exempted) =>
    set((state) => ({
      exemptedCourses:
        typeof exempted === "function"
          ? exempted(state.exemptedCourses)
          : exempted,
    })),

  syncFromStudentProfile: (profile) => {
    const state = get();
    const allPassed = new Set<string>(profile.passedCourseIds || []);

    if (Array.isArray(profile.semesters)) {
      for (const sem of profile.semesters) {
        for (const sc of sem.courses || []) {
          if (sc.isPassed) allPassed.add(sc.code);
        }
      }
    }

    if (Array.isArray(profile.exemptionExams)) {
      for (const ex of profile.exemptionExams) {
        if (ex.isPassed && ex.code) allPassed.add(ex.code);
        const isEng =
          ex.code === "15200099" ||
          ex.code === "15200106" ||
          /انجليزي|إنجليزية|English/i.test(ex.examName || "");
        if (isEng && typeof ex.grade === "number" && ex.grade >= 80) {
          allPassed.add("15200099");
          allPassed.add("15200106");
        }
      }
    }

    if (allPassed.has("15200112")) {
      allPassed.add("15200106");
      allPassed.add("15200099");
    }
    if (allPassed.has("15200106")) {
      allPassed.add("15200099");
    }

    const effectiveCourses =
      Array.isArray(profile.planCourses) && profile.planCourses.length > 0
        ? (profile.planCourses as Course[])
        : state.courses;

    const extractedGrades: Record<string, number> = {
      ...(profile.courseGrades || {}),
    };
    if (
      Object.keys(extractedGrades).length === 0 &&
      Array.isArray(profile.planCourses)
    ) {
      for (const c of profile.planCourses) {
        if (typeof c?.grade === "number" && !Number.isNaN(c.grade)) {
          const code = String(c.id || c.code || "").trim();
          if (code) extractedGrades[code] = c.grade;
        }
      }
    }

    const isSameStudent =
      state.currentStudent?.studentId &&
      state.currentStudent.studentId === profile.studentId;
    const mergedGrades = isSameStudent
      ? { ...state.courseGrades, ...extractedGrades }
      : extractedGrades;

    const failedIds = Array.isArray(profile.failedCourseIds)
      ? [...profile.failedCourseIds]
      : isSameStudent
        ? state.failedCourseIds
        : [];

    const registeredSet = new Set<string>(profile.registeredCourseIds || []);

    const resolvedMajorId =
      profile.majorId ||
      (profile.majorName
        ? profile.majorName.trim().replace(/\s+/g, "-")
        : state.activeMajorId);
    const resolvedMajorName = profile.majorName || state.activeMajorName;
    const didSwitchMajor = Boolean(
      resolvedMajorId && resolvedMajorId !== state.activeMajorId,
    );

    const effectiveCourseIds = new Set(effectiveCourses.map((c) => c.id));
    const nextPlanned: Record<string, string> = {};
    for (const [courseId, semName] of Object.entries(state.plannedCourses)) {
      if (
        (effectiveCourseIds.size === 0 || effectiveCourseIds.has(courseId)) &&
        !allPassed.has(courseId) &&
        !registeredSet.has(courseId)
      ) {
        nextPlanned[courseId] = semName;
      }
    }

    const upcomingSem = determineUpcomingSemester(
      profile,
      allPassed,
      effectiveCourses,
    );
    const shouldAlignPlanningSem =
      didSwitchMajor ||
      !state.currentPlanningSemester ||
      (state.currentPlanningSemester.includes("صيفي") &&
        !upcomingSem.includes("صيفي"));
    const nextPlanningSem = shouldAlignPlanningSem
      ? upcomingSem
      : state.currentPlanningSemester;

    const nextCategoryRequirements =
      profile.categoryRequirements &&
      Object.keys(profile.categoryRequirements).length > 0
        ? sanitizeCategoryRequirements(
            profile.categoryRequirements,
            profile.majorName || "",
          )
        : state.categoryRequirements;

    if (resolvedMajorId) {
      setActiveMajorId(resolvedMajorId, resolvedMajorName);
    }

    safeWriteAppStorage("completed_courses", allPassed);
    safeWriteAppStorage("failed_course_ids", failedIds);
    safeWriteAppStorage("course_grades", mergedGrades);
    safeWriteAppStorage("planned_courses", nextPlanned);
    safeWriteAppStorage("selected_planning_semester", nextPlanningSem);

    set({
      currentStudent: profile,
      courses: effectiveCourses,
      activeMajorId: resolvedMajorId,
      activeMajorName: resolvedMajorName,
      categoryRequirements: nextCategoryRequirements,
      completedCourses: allPassed,
      registeredCourses: registeredSet,
      failedCourseIds: failedIds,
      courseGrades: mergedGrades,
      plannedCourses: nextPlanned,
      currentPlanningSemester: nextPlanningSem,
    });
  },

  setStudentProfile: (currentStudent) => {
    if (currentStudent) {
      get().syncFromStudentProfile(currentStudent);
    } else {
      set({ currentStudent: null });
    }
  },

  hydrateFromStorage: () => {
    set(buildInitialAcademicSnapshot());
  },

  resetAcademicProgress: () => {
    const emptyCompleted = new Set<string>();
    const emptyPlanned: Record<string, string> = {};
    const emptyGrades: Record<string, number> = {};
    const emptyMarks: Record<string, number> = {};
    const emptyFailed: string[] = [];

    safeWriteAppStorage("completed_courses", emptyCompleted);
    safeWriteAppStorage("planned_courses", emptyPlanned);
    safeWriteAppStorage("course_grades", emptyGrades);
    safeWriteAppStorage("course_marks", emptyMarks);
    safeWriteAppStorage("failed_course_ids", emptyFailed);

    set({
      completedCourses: emptyCompleted,
      plannedCourses: emptyPlanned,
      courseGrades: emptyGrades,
      courseMarks: emptyMarks,
      failedCourseIds: emptyFailed,
    });
  },

  resetForLogout: () => {
    set({
      courses: defaultCourses,
      activeMajorId: "cse-2023",
      activeMajorName: "الخطة الدراسية الجامعية",
      categoryRequirements: defaultCategoryRequirements,
      completedCourses: new Set<string>(),
      plannedCourses: {},
      currentPlanningSemester: DEFAULT_PLANNING_SEMESTER,
      exemptedCourses: new Set<string>(),
      registeredCourses: new Set<string>(),
      courseGrades: {},
      courseMarks: {},
      failedCourseIds: [],
      selectedElectives: DEFAULT_SELECTED_ELECTIVES,
      lockedSemesters: new Set<string>(),
      planStartSemester: DEFAULT_PLANNING_SEMESTER,
      planEndSemester: DEFAULT_END_SEMESTER,
      hidePastSemesters: false,
      currentStudent: null,
    });
  },
}));
