import type { Course } from "../data";
import {
  courses as defaultCseCourses,
  categoryRequirements as defaultCategoryRequirements,
  aiCourses as defaultAiCourses,
  aiCategoryRequirements as defaultAiCategoryRequirements,
} from "../data";
import { apiClient } from "./apiClient";
import {
  hasVerifiedEdugatePlan,
  isVerifiedEdugatePlanSource,
  STORAGE_STUDENT_KEY,
  StudentSyncProfile,
} from "./studentService";
import { extractCohortYear } from "../utils/semesterUtils";

export interface MajorSummary {
  id: string;
  code: string;
  name: string;
  cohortYear?: string;
  displayName?: string;
  college: string;
  degree: string;
  totalCredits: number;
  categoryRequirements: Record<string, number>;
  planSource?: string;
  description?: string;
  coursesCount?: number;
}

export interface MajorDetail extends MajorSummary {
  courses: Course[];
}

const STORAGE_ACTIVE_MAJOR_KEY = "ptuk_active_major_id";
const STORAGE_MAJORS_CACHE_KEY = "ptuk_majors_list_cache";
const STORAGE_MAJOR_PLAN_PREFIX = "ptuk_major_plan_";

export const FALLBACK_MAJORS: MajorSummary[] = [
  {
    id: "cse-2023",
    code: "CSE-2023",
    name: "هندسة أنظمة الحاسوب",
    cohortYear: "2023",
    displayName: "هندسة أنظمة الحاسوب - دفعة 2023",
    college: "كلية الهندسة والتكنولوجيا",
    degree: "بكالوريوس هندسة",
    totalCredits: 164,
    categoryRequirements: defaultCategoryRequirements,
    description: "الخطة الدراسية المعتمدة لتخصص هندسة أنظمة الحاسوب",
    coursesCount: defaultCseCourses.length,
  },
  {
    id: "ai-2024",
    code: "AI-2024",
    name: "الذكاء الاصطناعي",
    cohortYear: "2024",
    displayName: "الذكاء الاصطناعي - دفعة 2024",
    college: "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
    degree: "بكالوريوس",
    totalCredits: 132,
    categoryRequirements: defaultAiCategoryRequirements,
    description: "الخطة الدراسية المعتمدة لتخصص الذكاء الاصطناعي",
    coursesCount: defaultAiCourses.length,
  },
];

const isValidMajor = (m: any): boolean =>
  Boolean(
    m &&
    m.name &&
    m.cohortYear &&
    m.cohortYear !== "m.m." &&
    !["cse", "swe", "cs", "ee"].includes(m.id?.toLowerCase?.() || ""),
  );

function inferDegreeAndCredits(student: Partial<StudentSyncProfile> = {}) {
  const isDiploma = Boolean(
    student.degree?.includes("دبلوم") ||
    student.majorName?.includes("دبلوم") ||
    student.college?.includes("متوسطة") ||
    student.college?.includes("دبلوم"),
  );
  const isMaster = Boolean(
    student.degree?.includes("ماجستير") ||
    student.majorName?.includes("ماجستير") ||
    student.college?.includes("دراسات عليا"),
  );
  const isFiveYear = Boolean(
    student.college?.includes("هندسة") &&
    !student.majorName?.includes("الذكاء") &&
    !student.majorName?.includes("علم الحاسوب"),
  );
  const defaultCredits = isDiploma
    ? 72
    : isMaster
      ? 36
      : isFiveYear
        ? 164
        : 132;
  const degree =
    student.degree ||
    (isDiploma ? "دبلوم متوسط" : isMaster ? "ماجستير" : "بكالوريوس");
  const totalCredits = hasVerifiedEdugatePlan(student)
    ? student.totalCredits || 0
    : student.totalCredits && student.totalCredits >= 60
      ? student.totalCredits
      : defaultCredits;
  return { degree, totalCredits };
}

function mergeStudentMajor(list: MajorSummary[]): MajorSummary[] {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const studentRaw = window.localStorage.getItem(STORAGE_STUDENT_KEY);
      if (studentRaw) {
        const student = JSON.parse(studentRaw) as StudentSyncProfile;
        if (
          student &&
          student.majorName &&
          (student.isDemo || hasVerifiedEdugatePlan(student))
        ) {
          const studentMajorId = student.majorId || student.majorName;
          if (
            !list.some(
              (m) => m.id === studentMajorId || m.name === student.majorName,
            )
          ) {
            const { degree, totalCredits } = inferDegreeAndCredits(student);
            return [
              {
                id: studentMajorId,
                code: student.cohortYear
                  ? `BATCH-${student.cohortYear}`
                  : "MY-MAJOR",
                name: student.majorName,
                cohortYear: String(
                  extractCohortYear(student) ||
                    student.cohortYear ||
                    new Date().getFullYear(),
                ),
                college: student.college || "جامعة فلسطين التقنية - خضوري",
                degree,
                totalCredits,
                categoryRequirements: student.categoryRequirements || {},
                coursesCount: Array.isArray(student.planCourses)
                  ? student.planCourses.length
                  : undefined,
              },
              ...list,
            ];
          }
        }
      }
    } catch {
      // Ignore invalid cached student profile
    }
  }
  return list;
}

export async function fetchMajors(): Promise<MajorSummary[]> {
  try {
    const list = await apiClient.get<MajorSummary[]>("/api/majors", {
      timeoutMs: 4000,
      skipAuth: true,
    });
    if (Array.isArray(list)) {
      const validList = mergeStudentMajor(list.filter(isValidMajor));
      for (const fb of FALLBACK_MAJORS) {
        if (!validList.some((m) => m.id === fb.id || m.name === fb.name)) {
          validList.push(fb);
        }
      }
      if (typeof window !== "undefined" && window.localStorage) {
        try {
          window.localStorage.setItem(
            STORAGE_MAJORS_CACHE_KEY,
            JSON.stringify(validList),
          );
        } catch {
          // ignore storage quota error
        }
      }
      return validList.length > 0
        ? validList
        : mergeStudentMajor(FALLBACK_MAJORS);
    }
  } catch {
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        const cached = window.localStorage.getItem(STORAGE_MAJORS_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            const valid = mergeStudentMajor(parsed.filter(isValidMajor));
            return valid.length > 0
              ? valid
              : mergeStudentMajor(FALLBACK_MAJORS);
          }
        }
      } catch {
        // ignore storage read / parse errors
      }
    }
  }

  return mergeStudentMajor(FALLBACK_MAJORS);
}

export async function fetchMajorPlan(majorId: string): Promise<MajorDetail> {
  const normId = majorId.toLowerCase().trim();

  // 1. Immediately check if cached synced student profile matches this major
  let cachedStudent: StudentSyncProfile | null = null;
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const studentRaw = window.localStorage.getItem(STORAGE_STUDENT_KEY);
      if (studentRaw) {
        const student = JSON.parse(studentRaw) as StudentSyncProfile;
        cachedStudent = student;
        const studentMajorId = (student.majorId || student.majorName || "")
          .toLowerCase()
          .trim();
        if (
          (studentMajorId === normId ||
            student.majorName?.toLowerCase?.().trim() === normId) &&
          (student.isDemo || hasVerifiedEdugatePlan(student)) &&
          Array.isArray(student.planCourses) &&
          student.planCourses.length > 0
        ) {
          const { degree, totalCredits } = inferDegreeAndCredits(student);
          const detail: MajorDetail = {
            id: student.majorId || normId,
            code: student.cohortYear ? `BATCH-${student.cohortYear}` : normId,
            name: student.majorName || "تخصص الطالب",
            cohortYear: String(
              extractCohortYear(student) ||
                student.cohortYear ||
                new Date().getFullYear(),
            ),
            college: student.college || "جامعة فلسطين التقنية - خضوري",
            degree,
            totalCredits,
            categoryRequirements: student.categoryRequirements || {},
            courses: student.planCourses,
            planSource: student.planSource,
          };
          window.localStorage.setItem(
            `${STORAGE_MAJOR_PLAN_PREFIX}${normId}`,
            JSON.stringify(detail),
          );
          return detail;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  if (cachedStudent && !cachedStudent.isDemo) {
    throw new Error(
      "لا يمكن عرض خطة هذا التخصص قبل جلب خطة الطالب الموثقة من بوابة الجامعة.",
    );
  }

  // 2. Fetch from backend API
  try {
    const detail = await apiClient.get<MajorDetail>(
      `/api/majors/${encodeURIComponent(normId)}`,
      { timeoutMs: 5000, skipAuth: true },
    );
    if (
      detail &&
      Array.isArray(detail.courses) &&
      detail.courses.length > 0 &&
      (!cachedStudent ||
        cachedStudent.isDemo ||
        isVerifiedEdugatePlanSource(detail.planSource))
    ) {
      const isCse =
        normId.includes("cse") || detail.name?.includes("أنظمة الحاسوب");
      const hasCircuits = detail.courses.some((c) => c.id === "12110236");
      if (isCse || !hasCircuits) {
        if (typeof window !== "undefined" && window.localStorage) {
          try {
            window.localStorage.setItem(
              `${STORAGE_MAJOR_PLAN_PREFIX}${normId}`,
              JSON.stringify(detail),
            );
          } catch {
            // ignore quota errors
          }
        }
        return detail;
      }
    }
  } catch {
    // Fall back to local cache / built-in curriculum
  }

  // 3. Check cached plan in localStorage
  if (typeof window !== "undefined" && window.localStorage) {
    const cached = window.localStorage.getItem(
      `${STORAGE_MAJOR_PLAN_PREFIX}${normId}`,
    );
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (
          isVerifiedEdugatePlanSource(parsed?.planSource) &&
          Array.isArray(parsed?.courses) &&
          parsed.courses.length > 0
        ) {
          return parsed;
        }
      } catch {
        // ignore parse errors
      }
    }

    // 4. Re-check student profile
    try {
      const studentRaw = window.localStorage.getItem(STORAGE_STUDENT_KEY);
      if (studentRaw) {
        const student = JSON.parse(studentRaw) as StudentSyncProfile;
        if (
          (student.isDemo || hasVerifiedEdugatePlan(student)) &&
          Array.isArray(student.planCourses) &&
          student.planCourses.length > 0
        ) {
          const { degree, totalCredits } = inferDegreeAndCredits(student);
          return {
            id: student.majorId || normId,
            code: student.cohortYear ? `BATCH-${student.cohortYear}` : normId,
            name: student.majorName || "تخصص الطالب",
            cohortYear: String(
              extractCohortYear(student) ||
                student.cohortYear ||
                new Date().getFullYear(),
            ),
            college: student.college || "جامعة فلسطين التقنية - خضوري",
            degree,
            totalCredits,
            categoryRequirements: student.categoryRequirements || {},
            courses: student.planCourses,
            planSource: student.planSource,
          };
        }
        if (cachedStudent && !cachedStudent.isDemo) {
          throw new Error(
            "لم يتم العثور على خطة موثقة من بوابة الجامعة لهذا الطالب.",
          );
        }
      }
    } catch {
      // ignore parse errors
    }
  }

  // Built-in fallback: look up in FALLBACK_MAJORS or clean major
  const isCse = normId.includes("cse") || normId.includes("أنظمة-الحاسوب");
  const isAi = normId.includes("ai") || normId.includes("ذكاء");
  const fallback = FALLBACK_MAJORS.find(
    (m) => m.id?.toLowerCase().trim() === normId,
  );
  return {
    id: normId || fallback?.id || (isAi ? "ai-2024" : "default"),
    code: fallback?.code || normId || (isAi ? "AI-2024" : "DEFAULT"),
    name:
      fallback?.name ||
      (isCse
        ? "هندسة أنظمة الحاسوب"
        : isAi
          ? "الذكاء الاصطناعي"
          : "تخصص الطالب"),
    college:
      fallback?.college ||
      (isAi
        ? "كلية تكنولوجيا المعلومات والذكاء الاصطناعي"
        : "جامعة فلسطين التقنية - خضوري"),
    degree: fallback?.degree || "بكالوريوس",
    totalCredits: fallback?.totalCredits || (isCse ? 164 : 132),
    categoryRequirements:
      fallback?.categoryRequirements ||
      (isAi ? defaultAiCategoryRequirements : defaultCategoryRequirements),
    courses: isCse ? defaultCseCourses : isAi ? defaultAiCourses : [],
  };
}

export function getActiveMajorId(): string {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const studentRaw = window.localStorage.getItem(STORAGE_STUDENT_KEY);
      if (studentRaw) {
        const student = JSON.parse(studentRaw) as StudentSyncProfile;
        if (student?.majorId) return student.majorId;
        if (student?.majorName) {
          if (
            student.majorName.includes("ذكاء") ||
            student.majorName.toLowerCase().includes("ai")
          )
            return "ai-2024";
          if (student.majorName.includes("برمجيات")) return "swe";
          if (student.majorName.includes("علم الحاسوب")) return "cs";
          if (student.majorName.includes("دبلوم")) return "diploma";
          if (!student.majorName.includes("أنظمة الحاسوب"))
            return "custom-major";
        }
      }
    } catch {
      // ignore
    }
    const saved = window.localStorage.getItem(STORAGE_ACTIVE_MAJOR_KEY);
    if (saved && !["cse", "swe", "cs", "ee"].includes(saved.toLowerCase())) {
      return saved;
    }
  }
  return "cse-2023";
}

export function getActiveMajorName(): string {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const studentRaw = window.localStorage.getItem(STORAGE_STUDENT_KEY);
      if (studentRaw) {
        const student = JSON.parse(studentRaw) as StudentSyncProfile;
        if (student?.majorName) return student.majorName;
      }
    } catch {
      // ignore
    }
    const saved = window.localStorage.getItem("ptuk_active_major_name");
    if (saved) return saved;
  }
  return "الخطة الدراسية الجامعية";
}

export function setActiveMajorId(majorId: string, majorName?: string): void {
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(STORAGE_ACTIVE_MAJOR_KEY, majorId);
    if (majorName) {
      window.localStorage.setItem("ptuk_active_major_name", majorName);
    }
  }
}

export function clearActiveMajor(): void {
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.removeItem(STORAGE_ACTIVE_MAJOR_KEY);
    window.localStorage.removeItem("ptuk_active_major_name");
  }
}
