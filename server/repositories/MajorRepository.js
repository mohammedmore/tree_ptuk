import {
  AI_CURRICULUM_COURSES,
  AI_CATEGORY_REQUIREMENTS,
  CSE_CURRICULUM_COURSES,
  CSE_CATEGORY_REQUIREMENTS,
} from "../majorsData.js";
import {
  sqliteGetMajors,
  sqliteGetMajorById,
  sqliteUpsertMajor,
  sqliteUpsertCohortPlan,
  sqliteGetCohortPlan,
} from "../sqliteDb.js";

const LEGACY_DUMMY_MAJOR_IDS = new Set(["cse", "swe", "cs", "ee"]);

function isCorruptedNonCseMajor(major) {
  if (!major) return false;
  const id = String(major.id || "").toLowerCase();
  const isCse =
    id.includes("cse") ||
    major.name?.includes("أنظمة الحاسوب") ||
    major.name?.includes("هندسة الحاسوب");
  const hasCircuits =
    Array.isArray(major.courses) &&
    major.courses.some((c) => (c.id || c.code) === "12110236");
  return !isCse && hasCircuits;
}

function isValidListedMajor(m) {
  if (!m || !m.id) return false;
  const id = String(m.id).toLowerCase();
  if (!m.cohortYear || m.cohortYear === "m.m.") return false;
  if (LEGACY_DUMMY_MAJOR_IDS.has(id)) return false;
  if (!Array.isArray(m.courses) || m.courses.length < 10) return false;
  if (
    typeof m.totalCredits === "number" &&
    m.totalCredits > 0 &&
    m.totalCredits < 60
  ) {
    return false;
  }
  const hasStructuredPlanMetadata =
    typeof m.totalCredits === "number" &&
    m.totalCredits >= 60 &&
    m.categoryRequirements &&
    typeof m.categoryRequirements === "object" &&
    Object.keys(m.categoryRequirements).length >= 3;
  if (m.courses.length < 25 && !hasStructuredPlanMetadata) return false;
  if (isCorruptedNonCseMajor(m)) return false;
  return true;
}

export class MajorRepository {
  getMajors() {
    const rawMajors = sqliteGetMajors();
    const list = rawMajors
      .filter(isValidListedMajor)
      .sort((a, b) =>
        String(b.cohortYear || "").localeCompare(String(a.cohortYear || "")),
      )
      .map((m) => ({
        id: m.id,
        code: m.code || m.id,
        name: m.name,
        cohortYear: m.cohortYear,
        displayName:
          m.displayName ||
          (m.cohortYear ? `${m.name} - دفعة ${m.cohortYear}` : m.name),
        college: m.college || "كلية الهندسة والتكنولوجيا",
        degree: m.degree || "بكالوريوس",
        totalCredits: m.totalCredits || 0,
        categoryRequirements: m.categoryRequirements || {},
        description: m.description,
        coursesCount: Array.isArray(m.courses) ? m.courses.length : 0,
      }));

    if (
      !list.some(
        (m) => m.id === "cse-2023" || m.name?.includes("أنظمة الحاسوب"),
      )
    ) {
      list.unshift({
        id: "cse-2023",
        code: "CSE-2023",
        name: "هندسة أنظمة الحاسوب",
        cohortYear: "2023",
        displayName: "هندسة أنظمة الحاسوب - دفعة 2023",
        college: "كلية الهندسة والتكنولوجيا",
        degree: "بكالوريوس هندسة",
        totalCredits: 164,
        categoryRequirements: structuredClone(CSE_CATEGORY_REQUIREMENTS),
        description: "الخطة الاسترشادية لتخصص هندسة أنظمة الحاسوب (دفعة 2023)",
        coursesCount: CSE_CURRICULUM_COURSES.length,
      });
    }

    return list;
  }

  getMajorById(majorId) {
    if (!majorId) return null;
    const id = String(majorId).toLowerCase().trim();
    const candidate = sqliteGetMajorById(id);

    if (!candidate) {
      if (id === "ai" || id.includes("ذكاء") || id.startsWith("ai_")) {
        return {
          id: "ai",
          code: "AI-132",
          name: "الذكاء الاصطناعي",
          college: "كلية تكنولوجيا المعلومات والاتصالات",
          degree: "بكالوريوس",
          totalCredits: 132,
          categoryRequirements: structuredClone(AI_CATEGORY_REQUIREMENTS),
          courses: structuredClone(AI_CURRICULUM_COURSES),
        };
      }
      if (
        id === "cse" ||
        id.includes("أنظمة-الحاسوب") ||
        id.startsWith("cse") ||
        id === "cse-2023"
      ) {
        return {
          id: "cse-2023",
          code: "CSE-2023",
          name: "هندسة أنظمة الحاسوب",
          cohortYear: "2023",
          college: "كلية الهندسة والتكنولوجيا",
          degree: "بكالوريوس هندسة",
          totalCredits: 164,
          categoryRequirements: structuredClone(CSE_CATEGORY_REQUIREMENTS),
          courses: structuredClone(CSE_CURRICULUM_COURSES),
        };
      }
      return null;
    }

    if (isCorruptedNonCseMajor(candidate)) {
      return null;
    }

    return candidate;
  }

  upsertMajor(major) {
    if (!major || !major.id) {
      throw new Error("Major must have an id.");
    }
    const id = String(major.id).toLowerCase().trim();
    const existing = sqliteGetMajorById(id) || {};
    const merged = {
      ...existing,
      ...major,
      id,
    };
    sqliteUpsertMajor(merged);
    return merged;
  }

  saveMajorCohortPlan(majorId, cohortYear, planData) {
    if (!majorId || !cohortYear) {
      throw new Error("majorId and cohortYear are required.");
    }
    const record = {
      ...planData,
      majorId,
      cohortYear,
      updatedAt: new Date().toISOString(),
    };
    sqliteUpsertCohortPlan(majorId, cohortYear, record);
    return record;
  }

  getMajorCohortPlan(majorId, cohortYear) {
    const plan = sqliteGetCohortPlan(majorId, cohortYear);
    if (plan) return plan;
    return this.getMajorById(majorId);
  }
}
