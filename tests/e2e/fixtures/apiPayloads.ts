import type { SeedCourse, SeedMajor } from "../harness/types.ts";
import { normalCatalog } from "./catalogs.ts";
import { aiMajor, cseMajor } from "./majors.ts";
import type { StudentPersonaProfile } from "./students.ts";

export type RegistrationPlanKey = "A" | "B" | "C";

export interface FixtureRegistrationItem {
  courseId: string;
  courseName: string;
  section: string;
  credits: number;
  instructor?: string;
  room?: string;
  timeText?: string;
  priority: number;
  category?: string;
  reserveSection?: string;
  isOnline?: boolean;
  blocks?: Array<{
    days: string[];
    start: number;
    end: number;
    rawTime?: string;
  }>;
}

export interface FixtureRegistrationPlan {
  id: RegistrationPlanKey;
  title: string;
  description: string;
  items: FixtureRegistrationItem[];
  totalCredits: number;
  estimatedTuition: number;
}

const PLAN_TITLES: Record<
  RegistrationPlanKey,
  { title: string; description: string }
> = {
  A: {
    title: "الخطة (أ) - الخطة الأساسية",
    description: "الجدول المثالي المفضل بأفضل أوقات المحاضرات والدكاترة",
  },
  B: {
    title: "الخطة (ب) - البديل الأول",
    description: "شعب ومواعيد بديلة في حال امتلاء إحدى شعب الخطة الأولى",
  },
  C: {
    title: "الخطة (ج) - خطة الطوارئ",
    description: "خطة احتياطية مرنة لضمان تثبيت الساعات المعتمدة",
  },
};

export function buildRegistrationPlan(
  planId: RegistrationPlanKey,
  items: FixtureRegistrationItem[],
  creditHourCost = 25,
): FixtureRegistrationPlan {
  const totalCredits = items.reduce((sum, item) => sum + item.credits, 0);
  const meta = PLAN_TITLES[planId];
  return {
    id: planId,
    title: meta.title,
    description: meta.description,
    items,
    totalCredits,
    estimatedTuition: totalCredits * creditHourCost,
  };
}

export function buildRegistrationPlansABC(
  itemsA: FixtureRegistrationItem[],
  itemsB: FixtureRegistrationItem[] = [],
  itemsC: FixtureRegistrationItem[] = [],
  creditHourCost = 25,
): Record<RegistrationPlanKey, FixtureRegistrationPlan> {
  return {
    A: buildRegistrationPlan("A", itemsA, creditHourCost),
    B: buildRegistrationPlan("B", itemsB, creditHourCost),
    C: buildRegistrationPlan("C", itemsC, creditHourCost),
  };
}

export function buildMockCoursesPayload(
  courses: SeedCourse[] = normalCatalog,
): SeedCourse[] {
  return courses.map((course) => ({
    ...course,
    sections: course.sections.map((section) => ({
      ...section,
      blocks: section.blocks.map((block) => ({
        ...block,
        days: [...block.days],
      })),
    })),
  }));
}

export function buildMockMajorsPayload(
  majors: SeedMajor[] = [cseMajor, aiMajor],
): Array<{
  id: string;
  code: string;
  name: string;
  cohortYear: string;
  displayName: string;
  college: string;
  degree: string;
  totalCredits: number;
  categoryRequirements: Record<string, number>;
  coursesCount: number;
}> {
  return majors.map((major) => ({
    id: major.id,
    code: major.code,
    name: major.name,
    cohortYear: major.cohortYear,
    displayName:
      major.displayName ?? `${major.name} - دفعة ${major.cohortYear}`,
    college: major.college ?? "كلية الهندسة والتكنولوجيا",
    degree: major.degree ?? "بكالوريوس",
    totalCredits: major.totalCredits,
    categoryRequirements: { ...major.categoryRequirements },
    coursesCount: major.courses.length,
  }));
}

export function buildMockStudentSyncResponse(
  profile: StudentPersonaProfile,
  token = "e2e-mock-student-token",
): {
  success: true;
  message: string;
  token: string;
  data: StudentPersonaProfile;
} {
  return {
    success: true,
    message: "تمت مزامنة بيانات الطالب بنجاح.",
    token,
    data: profile,
  };
}

export interface MockSharedScheduleSnapshot {
  version: 2;
  name: string;
  exportedAt: string;
  plannedCourses: Record<string, string>;
  completedCourses: Array<{
    courseCode: string;
    courseName: string;
    credits: number;
    category: string;
    grade?: number | null;
  }>;
  courseGrades: Record<string, number>;
  failedCourseIds: string[];
  selectedElectives: Record<string, string>;
  preferences: {
    planStartSemester: string;
    planEndSemester: string;
    hidePastSemesters: boolean;
    darkMode: boolean;
  };
  weeklySchedule: Record<
    string,
    Record<
      string,
      {
        courseId: string;
        startTime: string;
        endTime: string;
        section: string;
        instructor: string;
        room: string;
        days: string[];
      }
    >
  >;
  courses: Array<{
    courseId: string;
    courseCode: string;
    courseName: string;
    credits: number;
    category: string;
    semester: string;
    color: string;
    section: string;
    startTime: string;
    endTime: string;
    days: string[];
    instructor: string;
    room: string;
  }>;
}

export function buildMockSharedScheduleSnapshot(
  overrides?: Partial<MockSharedScheduleSnapshot>,
): MockSharedScheduleSnapshot {
  return {
    version: 2,
    name: "خطة تجريبية مشتركة",
    exportedAt: "2026-09-15T12:00:00.000Z",
    plannedCourses: {
      "12140203": "السنة الثانية - الفصل الأول",
      "13020001": "السنة الثانية - الفصل الأول",
    },
    completedCourses: [
      {
        courseCode: "15010101",
        courseName: "تفاضل وتكامل (1)",
        credits: 3,
        category: "متطلب كلية إجباري",
        grade: 78,
      },
    ],
    courseGrades: {
      "15010101": 78,
    },
    failedCourseIds: [],
    selectedElectives: {},
    preferences: {
      planStartSemester: "السنة الأولى - الفصل الأول",
      planEndSemester: "السنة الخامسة - الفصل الثاني",
      hidePastSemesters: false,
      darkMode: false,
    },
    weeklySchedule: {
      "السنة الثانية - الفصل الأول": {
        "12140203": {
          courseId: "12140203",
          startTime: "13:30",
          endTime: "15:00",
          section: "1",
          instructor: "د. هالة ناصر",
          room: "B301",
          days: ["أح", "ثلا"],
        },
      },
    },
    courses: [
      {
        courseId: "12140203",
        courseCode: "12140203",
        courseName: "تراكيب البيانات",
        credits: 3,
        category: "متطلب تخصص إجباري",
        semester: "السنة الثانية - الفصل الأول",
        color: "#0ea5e9",
        section: "1",
        startTime: "13:30",
        endTime: "15:00",
        days: ["أح", "ثلا"],
        instructor: "د. هالة ناصر",
        room: "B301",
      },
    ],
    ...overrides,
  };
}
