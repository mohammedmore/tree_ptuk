import type { SeedMajorCourse } from "../harness/types.ts";
import { aiMajor, cseMajor } from "./majors.ts";

export interface StudentPersonaProfile {
  studentId: string;
  studentName: string;
  majorId: string;
  majorName: string;
  cohortYear: string;
  college: string;
  degree: string;
  academicStatus: string;
  academicAdvisor: string;
  academicWarning: string;
  currentSemester: string;
  financialBalance: string;
  earnedCredits: number;
  totalCredits: number;
  gpa: number;
  passedCourseIds: string[];
  registeredCourseIds: string[];
  failedCourseIds: string[];
  remainingCourseIds: string[];
  courseGrades: Record<string, number>;
  planCourses: Array<
    SeedMajorCourse & {
      status: "passed" | "registered" | "failed" | "remaining";
      grade?: number;
    }
  >;
  categoryRequirements: Record<string, number>;
  isDemo: boolean;
  isLiveEdugate: boolean;
  lastSyncedAt: string;
  [key: string]: unknown;
}

function buildPlanCourses(
  courses: SeedMajorCourse[],
  passedIds: string[],
  failedIds: string[],
  registeredIds: string[],
  grades: Record<string, number>,
): StudentPersonaProfile["planCourses"] {
  const passedSet = new Set(passedIds);
  const failedSet = new Set(failedIds);
  const registeredSet = new Set(registeredIds);

  return courses.map((course) => {
    const status: "passed" | "registered" | "failed" | "remaining" =
      passedSet.has(course.id)
        ? "passed"
        : registeredSet.has(course.id)
          ? "registered"
          : failedSet.has(course.id)
            ? "failed"
            : "remaining";
    const grade = grades[course.id];
    return {
      ...course,
      code: course.code ?? course.id,
      status,
      ...(typeof grade === "number" ? { grade } : {}),
    };
  });
}

export const regularStudent: StudentPersonaProfile = {
  studentId: "202310101",
  studentName: "أحمد محمود خليل",
  majorId: cseMajor.id,
  majorName: cseMajor.name,
  cohortYear: "2023",
  college: cseMajor.college ?? "كلية الهندسة والتكنولوجيا",
  degree: cseMajor.degree ?? "بكالوريوس هندسة",
  academicStatus: "منتظم",
  academicAdvisor: "د. طارق بركات",
  academicWarning: "لا يوجد",
  currentSemester: "السنة الثانية - الفصل الأول",
  financialBalance: "0.00 دينار",
  earnedCredits: 64,
  totalCredits: 164,
  gpa: 75.5,
  passedCourseIds: [
    "13010006",
    "15010101",
    "15020101",
    "15020105",
    "12140101",
    "15010102",
    "12140102",
  ],
  registeredCourseIds: ["12140203"],
  failedCourseIds: [],
  remainingCourseIds: ["15200099", "15200106", "13020001", "12140308"],
  courseGrades: {
    "13010006": 80,
    "15010101": 74,
    "15020101": 72,
    "15020105": 81,
    "12140101": 78,
    "15010102": 73,
    "12140102": 77,
  },
  planCourses: buildPlanCourses(
    cseMajor.courses,
    [
      "13010006",
      "15010101",
      "15020101",
      "15020105",
      "12140101",
      "15010102",
      "12140102",
    ],
    [],
    ["12140203"],
    {
      "13010006": 80,
      "15010101": 74,
      "15020101": 72,
      "15020105": 81,
      "12140101": 78,
      "15010102": 73,
      "12140102": 77,
    },
  ),
  categoryRequirements: cseMajor.categoryRequirements,
  isDemo: true,
  isLiveEdugate: false,
  lastSyncedAt: "2026-09-15T10:00:00.000Z",
};

export const honorsStudent: StudentPersonaProfile = {
  studentId: "202410202",
  studentName: "سلمى عبد الله زيد",
  majorId: aiMajor.id,
  majorName: aiMajor.name,
  cohortYear: "2024",
  college: aiMajor.college ?? "كلية تكنولوجيا المعلومات والاتصالات",
  degree: aiMajor.degree ?? "بكالوريوس",
  academicStatus: "منتظم",
  academicAdvisor: "د. رانيا الخطيب",
  academicWarning: "لا يوجد",
  currentSemester: "السنة الثالثة - الفصل الأول",
  financialBalance: "0.00 دينار",
  earnedCredits: 78,
  totalCredits: 132,
  gpa: 89.4,
  passedCourseIds: [
    "13010006",
    "15010101",
    "19040112",
    "19040114",
    "15200106",
    "15010102",
    "19040113",
    "19030201",
  ],
  registeredCourseIds: ["19030302"],
  failedCourseIds: [],
  remainingCourseIds: ["15200099"],
  courseGrades: {
    "13010006": 92,
    "15010101": 88,
    "19040112": 91,
    "19040114": 90,
    "15200106": 87,
    "15010102": 89,
    "19040113": 90,
    "19030201": 89,
  },
  planCourses: buildPlanCourses(
    aiMajor.courses,
    [
      "13010006",
      "15010101",
      "19040112",
      "19040114",
      "15200106",
      "15010102",
      "19040113",
      "19030201",
    ],
    [],
    ["19030302"],
    {
      "13010006": 92,
      "15010101": 88,
      "19040112": 91,
      "19040114": 90,
      "15200106": 87,
      "15010102": 89,
      "19040113": 90,
      "19030201": 89,
    },
  ),
  categoryRequirements: aiMajor.categoryRequirements,
  isDemo: true,
  isLiveEdugate: false,
  lastSyncedAt: "2026-09-15T10:00:00.000Z",
};

export const warningStudent: StudentPersonaProfile = {
  studentId: "202310303",
  studentName: "يوسف سامر عودة",
  majorId: cseMajor.id,
  majorName: cseMajor.name,
  cohortYear: "2023",
  college: cseMajor.college ?? "كلية الهندسة والتكنولوجيا",
  degree: cseMajor.degree ?? "بكالوريوس هندسة",
  academicStatus: "تحت الملاحظة",
  academicAdvisor: "د. طارق بركات",
  academicWarning: "إنذار أول",
  currentSemester: "السنة الثانية - الفصل الأول",
  financialBalance: "0.00 دينار",
  earnedCredits: 32,
  totalCredits: 164,
  gpa: 57.8,
  passedCourseIds: ["13010006", "15020101", "12140101"],
  registeredCourseIds: [],
  failedCourseIds: ["15010101"],
  remainingCourseIds: [
    "15200099",
    "15020105",
    "15200106",
    "15010102",
    "12140102",
    "12140203",
    "13020001",
    "12140308",
  ],
  courseGrades: {
    "13010006": 64,
    "15020101": 60,
    "12140101": 62,
    "15010101": 45,
  },
  planCourses: buildPlanCourses(
    cseMajor.courses,
    ["13010006", "15020101", "12140101"],
    ["15010101"],
    [],
    {
      "13010006": 64,
      "15020101": 60,
      "12140101": 62,
      "15010101": 45,
    },
  ),
  categoryRequirements: cseMajor.categoryRequirements,
  isDemo: true,
  isLiveEdugate: false,
  lastSyncedAt: "2026-09-15T10:00:00.000Z",
};

export const transferStudent: StudentPersonaProfile = {
  studentId: "202410404",
  studentName: "مريم نضال جرار",
  majorId: cseMajor.id,
  majorName: cseMajor.name,
  cohortYear: "2024",
  college: cseMajor.college ?? "كلية الهندسة والتكنولوجيا",
  degree: cseMajor.degree ?? "بكالوريوس هندسة",
  academicStatus: "منتظم",
  academicAdvisor: "د. هالة ناصر",
  academicWarning: "لا يوجد",
  currentSemester: "السنة الثانية - الفصل الأول",
  financialBalance: "0.00 دينار",
  earnedCredits: 45,
  totalCredits: 164,
  gpa: 79.2,
  passedCourseIds: ["13010006", "15200099", "15010101", "15010102", "12140101"],
  registeredCourseIds: [],
  failedCourseIds: [],
  remainingCourseIds: [
    "15020101",
    "15020105",
    "15200106",
    "12140102",
    "12140203",
    "13020001",
    "12140308",
  ],
  courseGrades: {
    "13010006": -1,
    "15200099": -1,
    "15010101": 78,
    "15010102": 82,
    "12140101": -1,
  },
  planCourses: buildPlanCourses(
    cseMajor.courses,
    ["13010006", "15200099", "15010101", "15010102", "12140101"],
    [],
    [],
    {
      "13010006": -1,
      "15200099": -1,
      "15010101": 78,
      "15010102": 82,
      "12140101": -1,
    },
  ),
  categoryRequirements: cseMajor.categoryRequirements,
  isDemo: true,
  isLiveEdugate: false,
  lastSyncedAt: "2026-09-15T10:00:00.000Z",
};
