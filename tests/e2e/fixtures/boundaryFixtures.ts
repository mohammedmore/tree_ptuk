import type { SeedCourse } from "../harness/types.ts";
import type {
  FixtureRegistrationItem,
  MockSharedScheduleSnapshot,
} from "./apiPayloads.ts";
import type { StudentPersonaProfile } from "./students.ts";
import { cseMajor } from "./majors.ts";

/**
 * Boundary courses for Tier 2/3/4 E2E tests:
 * - 12140310 (Tulkarm, 12:59-14:00): exactly 119 minutes after 12140308 (Al-Arroub 09:30-11:00) -> MUST fail 120m transit buffer
 * - 12140311 (Tulkarm, 13:00-14:30): exactly 120 minutes after 12140308 (Al-Arroub 09:30-11:00) -> MUST pass 120m transit buffer
 * - 12140450 (Evening, 18:30-20:00): tests schedule grid >= 18:00 (1080 min)
 * - 15010999 (0-credit seminar): tests 0-credit GPA / advisor weight preservation
 * - CS_101 (underscore ID): tests canonical courseId preservation vs legacy `${code}_${day}` stripping
 */
export const boundaryCatalog: SeedCourse[] = [
  {
    id: "12140310",
    code: "12140310",
    name: "مختبر شبكات الحاسوب (حد فاصل 119 دقيقة)",
    type: "متطلب تخصص إجباري",
    category: "متطلب تخصص إجباري",
    credits: 1,
    prerequisites: [],
    semester: "السنة الثالثة - الفصل الأول",
    recommendedSemester: "السنة الثالثة - الفصل الأول",
    seasonal: "both",
    sections: [
      {
        sec: "1",
        instructor: "د. أيمن شحادة",
        room: "B210",
        building: "المبنى الهندسي (B)",
        campus: "طولكرم",
        status: "مفتوح",
        capacity: 30,
        registered: 10,
        blocks: [
          {
            days: ["اث", "ار"],
            start: 12 + 59 / 60,
            end: 14,
            rawTime: "12:59 - 14:00",
          },
        ],
      },
    ],
  },
  {
    id: "12140311",
    code: "12140311",
    name: "مختبر أمن الشبكات (حد فاصل 120 دقيقة)",
    type: "متطلب تخصص إجباري",
    category: "متطلب تخصص إجباري",
    credits: 1,
    prerequisites: [],
    semester: "السنة الثالثة - الفصل الأول",
    recommendedSemester: "السنة الثالثة - الفصل الأول",
    seasonal: "both",
    sections: [
      {
        sec: "1",
        instructor: "د. أيمن شحادة",
        room: "B211",
        building: "المبنى الهندسي (B)",
        campus: "طولكرم",
        status: "مفتوح",
        capacity: 30,
        registered: 10,
        blocks: [
          {
            days: ["اث", "ار"],
            start: 13,
            end: 14.5,
            rawTime: "13:00 - 14:30",
          },
        ],
      },
    ],
  },
  {
    id: "12140450",
    code: "12140450",
    name: "مواضيع متقدمة مسائية",
    type: "متطلب تخصص اختياري",
    category: "متطلب تخصص اختياري",
    credits: 3,
    prerequisites: [],
    semester: "السنة الرابعة - الفصل الأول",
    recommendedSemester: "السنة الرابعة - الفصل الأول",
    seasonal: "both",
    sections: [
      {
        sec: "1",
        instructor: "د. عماد أبو بكر",
        room: "B401",
        building: "المبنى الهندسي (B)",
        campus: "طولكرم",
        status: "مفتوح",
        capacity: 30,
        registered: 12,
        blocks: [
          {
            days: ["أح", "ثلا"],
            start: 18.5,
            end: 20,
            rawTime: "18:30 - 20:00",
          },
        ],
      },
    ],
  },
  {
    id: "15010999",
    code: "15010999",
    name: "ندوة التخرج التوجيهية",
    type: "متطلب جامعة إجباري",
    category: "متطلب جامعة إجباري",
    credits: 0,
    prerequisites: [],
    semester: "السنة الرابعة - الفصل الأول",
    recommendedSemester: "السنة الرابعة - الفصل الأول",
    seasonal: "both",
    sections: [
      {
        sec: "1",
        instructor: "د. طارق بركات",
        room: "E101",
        building: "مبنى خضوري2 (E)",
        campus: "طولكرم",
        status: "مفتوح",
        capacity: 100,
        registered: 20,
        blocks: [
          {
            days: ["خمـ"],
            start: 12,
            end: 13,
            rawTime: "12:00 - 13:00",
          },
        ],
      },
    ],
  },
  {
    id: "CS_101",
    code: "CS_101",
    name: "مقدمة علوم الحاسوب (رمز بشرطة)",
    type: "متطلب تخصص اختياري",
    category: "متطلب تخصص اختياري",
    credits: 3,
    prerequisites: [],
    semester: "السنة الثانية - الفصل الأول",
    recommendedSemester: "السنة الثانية - الفصل الأول",
    seasonal: "both",
    sections: [
      {
        sec: "1",
        instructor: "د. هالة ناصر",
        room: "B105",
        building: "المبنى الهندسي (B)",
        campus: "طولكرم",
        status: "مفتوح",
        capacity: 35,
        registered: 10,
        blocks: [
          {
            days: ["سب"],
            start: 10,
            end: 11.5,
            rawTime: "10:00 - 11:30",
          },
        ],
      },
    ],
  },
];

/**
 * Student persona with GPA at the exact honors boundary (80.0) and "لا يوجد" warning string.
 */
export const honorsBoundaryStudent: StudentPersonaProfile = {
  studentId: "202410800",
  studentName: "ليلى حسام الشريف",
  majorId: cseMajor.id,
  majorName: cseMajor.name,
  cohortYear: "2024",
  college: cseMajor.college ?? "كلية الهندسة والتكنولوجيا",
  degree: cseMajor.degree ?? "بكالوريوس هندسة",
  academicStatus: "منتظم",
  academicAdvisor: "د. طارق بركات",
  academicWarning: "لا يوجد",
  currentSemester: "السنة الثالثة - الفصل الأول",
  financialBalance: "0.00 دينار",
  earnedCredits: 90,
  totalCredits: 164,
  gpa: 80.0,
  passedCourseIds: [
    "13010006",
    "15010101",
    "15020101",
    "15020105",
    "12140101",
    "15010102",
    "12140102",
    "12140203",
  ],
  registeredCourseIds: [],
  failedCourseIds: [],
  remainingCourseIds: ["15200099", "15200106", "13020001", "12140308"],
  courseGrades: {
    "13010006": 80,
    "15010101": 80,
    "15020101": 80,
    "15020105": 80,
    "12140101": 80,
    "15010102": 80,
    "12140102": 80,
    "12140203": 80,
  },
  planCourses: cseMajor.courses.map((course) => ({
    ...course,
    code: course.code ?? course.id,
    status: [
      "13010006",
      "15010101",
      "15020101",
      "15020105",
      "12140101",
      "15010102",
      "12140102",
      "12140203",
    ].includes(course.id)
      ? "passed"
      : "remaining",
  })),
  categoryRequirements: cseMajor.categoryRequirements,
  isDemo: true,
  isLiveEdugate: false,
  lastSyncedAt: "2026-09-15T10:00:00.000Z",
};

/**
 * Sample registration items for Plan A/B/C fallback and closed-section scenarios.
 */
export const closedPlanAItems: FixtureRegistrationItem[] = [
  {
    courseId: "12140418",
    courseName: "هندسة البرمجيات",
    section: "1", // closed (30/30)
    credits: 3,
    instructor: "د. عماد أبو بكر",
    room: "B305",
    priority: 1,
    category: "متطلب تخصص إجباري",
  },
];

export const openPlanBItems: FixtureRegistrationItem[] = [
  {
    courseId: "12140418",
    courseName: "هندسة البرمجيات",
    section: "2", // open (null capacity)
    credits: 3,
    instructor: "د. عماد أبو بكر",
    room: "B306",
    priority: 1,
    category: "متطلب تخصص إجباري",
  },
];

export const openPlanCItems: FixtureRegistrationItem[] = [
  {
    courseId: "13020001",
    courseName: "اللغة العبرية",
    section: "1",
    credits: 2,
    instructor: "أ. وائل حمدان",
    room: "E105",
    priority: 1,
    category: "متطلب جامعة اختياري",
  },
];

export function buildLegacyScheduleSnapshot(): MockSharedScheduleSnapshot {
  return {
    version: 2,
    name: "خطة بمفاتيح مجدولة قديمة",
    exportedAt: "2026-09-15T12:00:00.000Z",
    plannedCourses: {
      "15010101": "السنة الثانية - الفصل الأول",
      CS_101: "السنة الثانية - الفصل الأول",
    },
    completedCourses: [
      {
        courseCode: "13010006",
        courseName: "مهارات الحاسوب وتطبيقاته",
        credits: 1,
        category: "متطلب جامعة إجباري",
        grade: -1,
      },
    ],
    courseGrades: {
      "13010006": -1,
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
        "15010101_أح": {
          courseId: "15010101",
          startTime: "08:30",
          endTime: "09:30",
          section: "1",
          instructor: "د. خالد منصور",
          room: "B101",
          days: ["أح"],
        },
        CS_101: {
          courseId: "CS_101",
          startTime: "10:00",
          endTime: "11:30",
          section: "1",
          instructor: "د. هالة ناصر",
          room: "B105",
          days: ["سب"],
        },
      },
    },
    courses: [],
  };
}
