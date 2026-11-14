import { AI_CURRICULUM_COURSES } from "../majorsData.js";
import { sqliteSaveStudent, sqliteGetStudent } from "../sqliteDb.js";

const CSE_GENUINE_CODES = [
  "15200099",
  "13010006",
  "13010007",
  "15200101",
  "15200102",
  "15200104",
  "15200106",
  "15200107",
  "15200112",
];

function sanitizeAndEnrichStudentRecord(record) {
  if (!record || typeof record !== "object") return { record, mutated: false };
  let mutated = false;
  const copy = { ...record };

  const isCse =
    copy.majorId?.includes("cse") ||
    copy.majorName?.includes("أنظمة الحاسوب") ||
    copy.majorName?.includes("هندسة الحاسوب");
  const hasCircuits =
    Array.isArray(copy.planCourses) &&
    copy.planCourses.some((c) => (c.id || c.code) === "12110236");

  if (!isCse && hasCircuits) {
    const genuineCodes = new Set([
      ...(copy.passedCourseIds || []),
      ...(copy.registeredCourseIds || []),
      ...(copy.failedCourseIds || []),
      ...(copy.semesters || []).flatMap((s) =>
        (s.courses || []).map((c) => c.code),
      ),
      ...(copy.exemptionExams || []).map((e) => e.code),
      ...CSE_GENUINE_CODES,
    ]);

    copy.planCourses = copy.planCourses.filter((c) => {
      const code = c.id || c.code;
      if (genuineCodes.has(code)) return true;
      if (
        code.startsWith("1211") ||
        code.startsWith("12140420") ||
        code.startsWith("12140414")
      ) {
        return false;
      }
      return true;
    });

    copy.remainingCourseIds = copy.planCourses
      .filter((c) => c.status === "remaining")
      .map((c) => c.id || c.code);
    mutated = true;
  }

  if (
    !isCse &&
    Array.isArray(copy.planCourses) &&
    (copy.majorName?.includes("الذكاء") || copy.majorId?.includes("ai"))
  ) {
    const aiMap = new Map(AI_CURRICULUM_COURSES.map((c) => [c.id, c]));
    copy.planCourses = copy.planCourses.map((c) => {
      const code = String(c.id || c.code);
      const aiTemplate = aiMap.get(code);
      if (
        aiTemplate &&
        (!c.semester || !c.prerequisites || c.prerequisites.length === 0)
      ) {
        mutated = true;
        return {
          ...c,
          category: c.category || aiTemplate.category,
          prerequisites:
            c.prerequisites && c.prerequisites.length > 0
              ? c.prerequisites
              : aiTemplate.prerequisites,
          semester: c.semester || aiTemplate.semester,
          recommendedSemester:
            c.recommendedSemester || aiTemplate.recommendedSemester,
        };
      }
      return c;
    });
  }

  return { record: copy, mutated };
}

export class StudentRepository {
  constructor({ encryptPayload, decryptPayload }) {
    if (
      typeof encryptPayload !== "function" ||
      typeof decryptPayload !== "function"
    ) {
      throw new Error(
        "StudentRepository requires encryptPayload and decryptPayload functions.",
      );
    }
    this.encryptPayload = encryptPayload;
    this.decryptPayload = decryptPayload;
  }

  /**
   * Encrypts and persists ONLY the target student's row in SQLite.
   */
  saveStudentRecord(studentId, data) {
    if (!studentId) {
      throw new Error("studentId is required.");
    }
    const normId = String(studentId).trim();
    const { record: sanitized } = sanitizeAndEnrichStudentRecord(data || {});
    const recordToSave = {
      ...sanitized,
      updatedAt: new Date().toISOString(),
    };
    const encrypted = this.encryptPayload(recordToSave);
    sqliteSaveStudent(normId, encrypted);
    return recordToSave;
  }

  /**
   * Reads and decrypts ONLY the target student's row from SQLite.
   */
  getStudentRecord(studentId) {
    if (!studentId) return null;
    const normId = String(studentId).trim();
    const encrypted = sqliteGetStudent(normId);
    if (!encrypted) return null;

    const decrypted = this.decryptPayload(encrypted);
    if (!decrypted) return null;

    let parsed;
    try {
      parsed = JSON.parse(decrypted);
    } catch {
      return null;
    }

    const { record, mutated } = sanitizeAndEnrichStudentRecord(parsed);
    if (mutated) {
      const reEncrypted = this.encryptPayload(record);
      sqliteSaveStudent(normId, reEncrypted);
    }

    return record;
  }
}
