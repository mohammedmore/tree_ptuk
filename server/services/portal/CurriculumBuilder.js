import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  saveMajorCohortPlan,
  getMajorCohortPlan,
  getMajorById,
  upsertMajor,
  getCourses,
} from "../../db.js";
import {
  AI_CURRICULUM_COURSES,
  CSE_CURRICULUM_COURSES,
} from "../../majorsData.js";
import {
  EDUGATE_PLAN_SOURCE,
  EDUGATE_LIVE_CURRICULUM_SOURCE,
} from "../majorPlanParser.js";
import { isRemedialCourseCode } from "./TranscriptParser.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const BACKEND_REGULAR_SEMESTERS = [
  "السنة الأولى - الفصل الأول",
  "السنة الأولى - الفصل الثاني",
  "السنة الثانية - الفصل الأول",
  "السنة الثانية - الفصل الثاني",
  "السنة الثالثة - الفصل الأول",
  "السنة الثالثة - الفصل الثاني",
  "السنة الرابعة - الفصل الأول",
  "السنة الرابعة - الفصل الثاني",
  "السنة الخامسة - الفصل الأول",
  "السنة الخامسة - الفصل الثاني",
];

export function slugifyMajor(name) {
  if (!name) return "major";
  return String(name)
    .trim()
    .replace(/[^\u0621-\u064Aa-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function applyTopologicalSemestersToCurriculum(courses, maxYears = 4) {
  if (!Array.isArray(courses) || courses.length === 0) return;
  const maxSemesters = Math.min(10, Math.max(4, maxYears * 2));
  const allowedNames = BACKEND_REGULAR_SEMESTERS.slice(0, maxSemesters);

  const courseMap = new Map();
  courses.forEach((c) => courseMap.set(c.id, c));

  const prereqGraph = new Map();
  courses.forEach((c) => prereqGraph.set(c.id, []));
  courses.forEach((c) => {
    const prereqs = Array.isArray(c.prerequisites) ? c.prerequisites : [];
    prereqs.forEach((p) => {
      const alternatives = String(p)
        .split(/[/|]|\s+(?:OR|او|أو)\s+/i)
        .map((id) => id.trim())
        .filter(Boolean);
      for (const pId of alternatives) {
        if (courseMap.has(pId)) {
          prereqGraph.get(c.id).push(pId);
        }
      }
    });
  });

  const memoDepth = new Map();
  function getDepth(id, visited = new Set()) {
    if (memoDepth.has(id)) return memoDepth.get(id);
    if (visited.has(id)) return 0;
    visited.add(id);
    const prereqs = prereqGraph.get(id) || [];
    if (prereqs.length === 0) {
      memoDepth.set(id, 0);
      return 0;
    }
    let maxP = 0;
    for (const pId of prereqs) {
      const d = getDepth(pId, new Set(visited));
      if (d + 1 > maxP) maxP = d + 1;
    }
    memoDepth.set(id, maxP);
    return maxP;
  }

  const columnMap = new Map();
  courses.forEach((c) => {
    const depth = getDepth(c.id);
    let col = Math.min(maxSemesters - 1, depth);

    const name = c.name || "";
    const cat = c.category || "";

    if (cat.includes("استدراكي") || name.includes("استدراكي")) {
      col = 0;
    } else if (
      c.isGraduationProject ||
      name.includes("مشروع تخرج (2)") ||
      name.includes("مشروع 2") ||
      name.includes("مشروع التخرج 2")
    ) {
      col = Math.max(col, maxSemesters - 1);
    } else if (
      name.includes("مشروع تخرج (1)") ||
      name.includes("مشروع 1") ||
      name.includes("مشروع التخرج 1")
    ) {
      col = Math.max(col, Math.max(0, maxSemesters - 2));
    } else if (name.includes("تدريب ميداني") || name.includes("تدريب عملي")) {
      col = Math.max(col, Math.max(0, maxSemesters - 3));
    }

    columnMap.set(c.id, col);
  });

  let changed = true;
  let guard = 0;
  while (changed && guard < 15) {
    changed = false;
    for (const c of courses) {
      const cCol = columnMap.get(c.id) || 0;
      const prereqs = prereqGraph.get(c.id) || [];
      for (const pId of prereqs) {
        const pCol = columnMap.get(pId) || 0;
        if (cCol <= pCol) {
          columnMap.set(c.id, Math.min(maxSemesters - 1, pCol + 1));
          changed = true;
        }
      }
    }
    guard++;
  }

  courses.forEach((c) => {
    const col = columnMap.get(c.id) || 0;
    const semName = allowedNames[col] || allowedNames[0];
    if (!c.semester) c.semester = semName;
    if (!c.recommendedSemester) c.recommendedSemester = semName;
  });
}

export function extractCoursesFromDataTs() {
  if (Array.isArray(CSE_CURRICULUM_COURSES) && CSE_CURRICULUM_COURSES.length > 0) {
    return CSE_CURRICULUM_COURSES.map((course) => ({
      ...course,
      code: course.id,
      prerequisites: Array.isArray(course.prerequisites)
        ? [...course.prerequisites]
        : [],
      coPrerequisites: Array.isArray(course.coPrerequisites)
        ? [...course.coPrerequisites]
        : [],
    }));
  }

  try {
    const dataTsPath = join(__dirname, "..", "..", "..", "src", "data.ts");
    if (!existsSync(dataTsPath)) return [];
    const content = readFileSync(dataTsPath, "utf8");
    const coursesMatch = content.match(
      /export const courses:\s*Course\[\]\s*=\s*\[([\s\S]*?)\];/,
    );
    if (!coursesMatch) return [];

    const rawCoursesBlock = coursesMatch[1];
    const courseRegex =
      /\{[\s\S]*?id:\s*"([^"]+)"[\s\S]*?name:\s*"([^"]+)"[\s\S]*?prerequisites:\s*(\[[^\]]*\])[\s\S]*?credits:\s*(\d+)[\s\S]*?category:\s*"([^"]+)"([\s\S]*?)\}/g;

    const courses = [];
    let match;
    while ((match = courseRegex.exec(rawCoursesBlock)) !== null) {
      const [, id, name, prereqsRaw, credits, category] = match;
      let prerequisites = [];
      try {
        prerequisites = JSON.parse(prereqsRaw.replace(/'/g, '"'));
      } catch {}
      courses.push({
        id,
        code: id,
        name,
        prerequisites,
        coPrerequisites: [],
        credits: parseInt(credits, 10),
        category,
        seasonal: "both",
      });
    }
    return courses;
  } catch (err) {
    console.warn(
      "⚠️ Failed to parse fallback courses from src/data.ts:",
      err.message,
    );
    return [];
  }
}

/**
 * Accurately infer the student's major and faculty from their course codes and names.
 * Ground Truth rule: A student's registered or completed courses are indisputable evidence of their major.
 */
export function inferMajorFromCourses(courses = [], studentId = "") {
  const normId = String(studentId || "").trim();
  const allCodes = Array.isArray(courses)
    ? courses.map((c) => String(c.id || c.code || ""))
    : [];
  const allNames = Array.isArray(courses)
    ? courses.map((c) => String(c.name || ""))
    : [];

  const hasAi =
    allCodes.some((c) => c.startsWith("1903")) ||
    allNames.some(
      (n) =>
        n.includes("ذكاء اصطناعي") ||
        n.includes("تعلم الالة") ||
        n.includes("رؤية الحاسوب") ||
        n.includes("معالجة اللغات"),
    );
  if (hasAi) {
    return {
      id: "ai",
      name: "الذكاء الاصطناعي",
      college: "كلية تكنولوجيا المعلومات والاتصالات",
    };
  }

  const hasSwe =
    allCodes.some((c) => c.startsWith("1215") || c === "19041343") ||
    allNames.some(
      (n) =>
        n.includes("هندسة برمجيات") ||
        n.includes("فحص البرمجيات") ||
        n.includes("جودة البرمجيات"),
    );
  if (hasSwe) {
    return {
      id: "swe",
      name: "هندسة البرمجيات",
      college: "كلية الهندسة والتكنولوجيا",
    };
  }

  const hasCs =
    allCodes.some((c) => c.startsWith("1904") || c.startsWith("1216")) ||
    allNames.some(
      (n) =>
        n.includes("علم الحاسوب") ||
        n.includes("خوارزميات") ||
        n.includes("نظرية الحوسبة"),
    );
  if (hasCs) {
    return {
      id: "cs",
      name: "علم الحاسوب وتكنولوجيا المعلومات",
      college: "كلية تكنولوجيا المعلومات والاتصالات",
    };
  }

  const hasMis =
    allCodes.some((c) => c.startsWith("1901")) ||
    allNames.some(
      (n) =>
        n.includes("نظم المعلومات الإدارية") || n.includes("أعمال إلكترونية"),
    );
  if (hasMis) {
    return {
      id: "mis",
      name: "نظم المعلومات الإدارية والإنترنت",
      college: "كلية تكنولوجيا المعلومات والاتصالات",
    };
  }

  const hasCse =
    allCodes.some((c) => c.startsWith("1214")) ||
    allNames.some(
      (n) => n.includes("أنظمة الحاسوب") || n.includes("معالجات دقيقة"),
    );
  if (hasCse) {
    return {
      id: "cse",
      name: "هندسة أنظمة الحاسوب",
      college: "كلية الهندسة والتكنولوجيا",
    };
  }

  const hasEe =
    allCodes.some((c) => c.startsWith("1211") || c.startsWith("1212")) &&
    !allCodes.some((c) => c.startsWith("1214"));
  if (hasEe) {
    return {
      id: "ee",
      name: "الهندسة الكهربائية والأتمتة الصناعية",
      college: "كلية الهندسة والتكنولوجيا",
    };
  }

  if (
    normId === "202110123" ||
    normId.startsWith("202110") ||
    normId.includes("cse")
  ) {
    return {
      id: "cse",
      name: "هندسة أنظمة الحاسوب",
      college: "كلية الهندسة والتكنولوجيا",
    };
  }
  if (normId.includes("1903") || normId.includes("ai")) {
    return {
      id: "ai",
      name: "الذكاء الاصطناعي",
      college: "كلية تكنولوجيا المعلومات والاتصالات",
    };
  }
  if (normId.includes("1215") || normId.includes("swe")) {
    return {
      id: "swe",
      name: "هندسة البرمجيات",
      college: "كلية الهندسة والتكنولوجيا",
    };
  }
  if (normId.includes("1216") || normId.includes("cs")) {
    return {
      id: "cs",
      name: "علم الحاسوب وتكنولوجيا المعلومات",
      college: "كلية تكنولوجيا المعلومات والاتصالات",
    };
  }

  return {
    id: "ai",
    name: "الذكاء الاصطناعي",
    college: "كلية تكنولوجيا المعلومات والاتصالات",
  };
}

/**
 * Links prerequisite dependencies and allocates academic semesters for any curriculum.
 */
export function applyCurriculumPrerequisitesAndSemesters(
  courses,
  majorId,
  majorName,
) {
  const PREREQ_MAP = {
    12140102: ["12140101"],
    12140203: ["12140102"],
    12140205: ["12140203"],
    12120208: ["12120207"],
    12110236: ["15010101", "15020102"],
    12110237: ["12110236"],
    12120205: ["12110236"],
    12120206: ["12110237", "12120205"],
    12110316: ["12120207"],
    12140312: ["12140203"],
    12140523: ["12140309", "12140312"],
    12110317: ["12120205"],
    19040113: ["19040112"],
    19030203: ["19040113"],
    19041204: ["19040113"],
    19030201: ["19040113"],
    19041221: ["19040112"],
    19041306: ["19041221", "19030203"],
    19041341: ["19030203"],
    19011304: ["19011200"],
    19041334: ["19041221"],
    19041373: ["19040113"],
    19041371: ["19041334"],
    19041401: ["19041373"],
    19041343: ["19030203"],
    19011407: ["19011200"],
    19030102: ["19040113"],
    19030202: ["19030102", "19041222"],
    19030303: ["19030202"],
    19030304: ["19030303"],
    19030305: ["19030202"],
    19041452: ["19041341"],
    19041461: ["19041452"],
    19041430: ["19030202"],
    19030009: ["19041373"],
    19041506: ["19030009"],
    19030401: ["19030202"],
    19041492: ["19030401"],
    19041491: ["19041306"],
    15010102: ["15010101"],
    15010229: ["15010102"],
    15010230: ["15010229"],
    19041222: ["15010101"],
    15060101: ["15010101"],
    15020102: ["15020101"],
    15200106: ["15200099"],
    15200112: ["15200106"],
  };

  const isAi = majorId === "ai" || (majorName && majorName.includes("الذكاء"));
  const isCse =
    (majorId === "cse" || (majorName && majorName.includes("أنظمة الحاسوب"))) &&
    !isAi;
  const workingCourses = [...courses];
  if (isAi) {
    const existingCodeSet = new Set(
      workingCourses.map((c) => String(c.id || c.code)),
    );
    for (const aiCourse of AI_CURRICULUM_COURSES) {
      if (!existingCodeSet.has(aiCourse.id)) {
        workingCourses.push({
          ...aiCourse,
          status: "remaining",
        });
        existingCodeSet.add(aiCourse.id);
      }
    }
  }

  const courseCodesSet = new Set(
    workingCourses.map((c) => String(c.id || c.code)),
  );
  const aiCourseMap = new Map(AI_CURRICULUM_COURSES.map((c) => [c.id, c]));
  const cseCourseMap = new Map(CSE_CURRICULUM_COURSES.map((c) => [c.id, c]));

  return workingCourses.map((c) => {
    const code = String(c.id || c.code);
    const existingPrereqs = Array.isArray(c.prerequisites)
      ? [...c.prerequisites]
      : [];
    const existingCoPrereqs = Array.isArray(c.coPrerequisites)
      ? [...c.coPrerequisites]
      : [];
    const aiTemplate = aiCourseMap.get(code);
    const cseTemplate = isCse ? cseCourseMap.get(code) : undefined;
    const majorTemplate = cseTemplate || aiTemplate;

    if (cseTemplate && Array.isArray(cseTemplate.coPrerequisites)) {
      for (const coId of cseTemplate.coPrerequisites) {
        if (courseCodesSet.has(coId) && !existingCoPrereqs.includes(coId)) {
          existingCoPrereqs.push(coId);
        }
      }
    }

    const mapped =
      (cseTemplate ? cseTemplate.prerequisites : PREREQ_MAP[code]) ||
      aiTemplate?.prerequisites ||
      [];
    for (const p of mapped) {
      const alternatives = String(p)
        .split(/[/|]|\s+(?:OR|او|أو)\s+/i)
        .map((id) => id.trim())
        .filter(Boolean);
      const validAlts = alternatives.filter((altId) =>
        courseCodesSet.has(altId),
      );
      if (validAlts.length > 0) {
        const normalizedRule = validAlts.join("|");
        if (!existingPrereqs.includes(normalizedRule)) {
          existingPrereqs.push(normalizedRule);
        }
      }
    }

    const cName = c.name || "";
    if (
      !cseTemplate &&
      (cName.includes("(2)") ||
        cName.includes(" 2") ||
        cName.includes("ثاني"))
    ) {
      const baseName1 = cName.replace(/\(2\)| 2|ثاني|الثاني/g, "").trim();
      const p1 = workingCourses.find(
        (other) =>
          (other.id || other.code) !== code &&
          (other.name.includes(`${baseName1} (1)`) ||
            other.name.includes(`${baseName1} 1`) ||
            other.name.includes(`${baseName1} أول`) ||
            other.name.trim() === baseName1),
      );
      if (p1 && !existingPrereqs.includes(p1.id || p1.code)) {
        existingPrereqs.push(p1.id || p1.code);
      }
    }

    if (
      !cseTemplate &&
      existingCoPrereqs.length === 0 &&
      (cName.includes("مختبر") || cName.includes("عملي"))
    ) {
      const baseLecture = cName.replace(/مختبر|عملي/g, "").trim();
      const lecture = workingCourses.find(
        (other) =>
          (other.id || other.code) !== code &&
          !other.name.includes("مختبر") &&
          !other.name.includes("عملي") &&
          other.name.includes(baseLecture),
      );
      if (lecture && !existingPrereqs.includes(lecture.id || lecture.code)) {
        existingPrereqs.push(lecture.id || lecture.code);
      }
    }

    let semester =
      c.semester || c.recommendedSemester || majorTemplate?.semester;
    if (!semester || !semester.includes("السنة")) {
      const level = code.length >= 6 ? parseInt(code.charAt(5), 10) : 1;
      const y = !Number.isNaN(level) && level >= 1 && level <= 5 ? level : 1;
      const yearWord =
        [
          "السنة الأولى",
          "السنة الأولى",
          "السنة الثانية",
          "السنة الثالثة",
          "السنة الرابعة",
          "السنة الخامسة",
        ][y] || "السنة الأولى";

      const hasPrereqInSameYear = existingPrereqs.some((p) => {
        const firstId = String(p).split(/[|/]/)[0].trim();
        const pLevel = firstId.length >= 6 ? parseInt(firstId.charAt(5), 10) : 1;
        return pLevel === y;
      });
      const isSecondPart =
        cName.includes("(2)") ||
        cName.includes(" 2") ||
        cName.includes("ثاني") ||
        cName.includes("الثاني") ||
        cName.includes("مختبر") ||
        cName.includes("عملي");

      const isSem2 = hasPrereqInSameYear || isSecondPart;
      semester = `${yearWord} - ${isSem2 ? "الفصل الثاني" : "الفصل الأول"}`;
    }

    return {
      ...c,
      category: c.category || majorTemplate?.category || "متطلب تخصص إجباري",
      ...(c.electiveGroup || cseTemplate?.electiveGroup
        ? { electiveGroup: c.electiveGroup || cseTemplate?.electiveGroup }
        : {}),
      ...(c.minCredits !== undefined || cseTemplate?.minCredits !== undefined
        ? { minCredits: c.minCredits ?? cseTemplate?.minCredits }
        : {}),
      ...(c.isGraduationProject || cseTemplate?.isGraduationProject
        ? { isGraduationProject: true }
        : {}),
      prerequisites: existingPrereqs,
      coPrerequisites: existingCoPrereqs,
      semester,
      recommendedSemester: semester,
    };
  });
}

/**
 * Builds, normalizes, and persists major cohort curricula with prerequisite-safe
 * topological semesters and category credit requirements.
 */
export class CurriculumBuilder {
  constructor(repos = {}) {
    this.getMajorById = repos.getMajorById || getMajorById;
    this.getMajorCohortPlan = repos.getMajorCohortPlan || getMajorCohortPlan;
    this.upsertMajor = repos.upsertMajor || upsertMajor;
    this.saveMajorCohortPlan = repos.saveMajorCohortPlan || saveMajorCohortPlan;
    this.getCourses = repos.getCourses || getCourses;
  }

  async buildCohortCurriculumAndPersist({
    actualStudentId,
    resolvedCohort,
    majorName: initialMajorName = "",
    college: initialCollege = "",
    scrapedDegree = "",
    structuredSemesters = [],
    scrapedPlanCourses = [],
    scrapedPlanSource = null,
    scrapedMajorCategoryRequirements = {},
    scrapedMajorTotalCredits = 0,
    passedCourseIds = new Set(),
    registeredCourseIds = new Set(),
    failedCourseIds = new Set(),
    courseGrades = {},
    parsedGpa = null,
    isLiveEdugate = false,
  }) {
    const allTranscriptCourses = structuredSemesters.flatMap(
      (s) => s.courses || [],
    );
    const allKnownCourses = [...allTranscriptCourses, ...scrapedPlanCourses];
    const inferredMajor = inferMajorFromCourses(
      allKnownCourses,
      actualStudentId,
    );

    let majorName = initialMajorName;
    let college = initialCollege;
    let majorId = inferredMajor.id;

    if (
      !majorName ||
      (majorName.includes("أنظمة الحاسوب") &&
        !allTranscriptCourses.some((c) => c.code === "12110236"))
    ) {
      majorName = inferredMajor.name;
      college = inferredMajor.college;
      majorId = inferredMajor.id;
    } else {
      majorId = inferredMajor.id || slugifyMajor(majorName);
    }

    const isCseMajor =
      (majorId === "cse" || majorName.includes("أنظمة الحاسوب")) &&
      !majorName.includes("الذكاء") &&
      !majorName.includes("برمجيات") &&
      !majorName.includes("علم الحاسوب");

    const existingCohortPlan = this.getMajorCohortPlan(majorId, resolvedCohort);
    const baseMajor = existingCohortPlan || this.getMajorById(majorId);

    let baseCourses = [];
    let planSource = null;
    if (Array.isArray(scrapedPlanCourses) && scrapedPlanCourses.length > 0) {
      console.log(
        `📋 تم استخدام الخطة المسحوبة مباشرة من بوابة الطالب (${scrapedPlanCourses.length} مادة).`,
      );
      planSource = scrapedPlanSource || EDUGATE_PLAN_SOURCE;
      baseCourses = applyCurriculumPrerequisitesAndSemesters(
        scrapedPlanCourses,
        majorId,
        majorName,
      );
    } else if (
      baseMajor &&
      Array.isArray(baseMajor.courses) &&
      baseMajor.courses.length > 0 &&
      (isCseMajor ||
        !baseMajor.courses.some((c) => (c.id || c.code) === "12110236"))
    ) {
      console.log(
        `📦 استخدام الخطة المعتمدة المحفوظة للتخصص: ${majorName} (${baseMajor.courses.length} مادة).`,
      );
      planSource = baseMajor.planSource || null;
      baseCourses = applyCurriculumPrerequisitesAndSemesters(
        baseMajor.courses,
        majorId,
        majorName,
      );
    } else if (isCseMajor) {
      console.log("📐 استخدام الخطة العامة لهندسة أنظمة الحاسوب.");
      baseCourses = extractCoursesFromDataTs();
    } else if (majorId === "ai" || majorName.includes("الذكاء")) {
      console.log(
        "✨ استخدام الخطة المعتمدة الكاملة لتخصص الذكاء الاصطناعي (132 ساعة).",
      );
      baseCourses = AI_CURRICULUM_COURSES;
    } else {
      console.log(
        `✨ بناء خطة مخصصة ومرتبة لتخصص (${majorName}) من سجل الطالب والكتالوج الجامعي...`,
      );
      const builtCourses = [];
      const seenCodes = new Set();

      for (const sem of structuredSemesters) {
        for (const sc of sem.courses) {
          if (!seenCodes.has(sc.code)) {
            seenCodes.add(sc.code);
            const isRem = isRemedialCourseCode(sc.code, sc.name);
            const isUnivMandatory =
              sc.code.startsWith("1520") || sc.code.startsWith("1301");
            const isUnivElective =
              sc.code.startsWith("1302") || sc.code.startsWith("152002");
            const isFaculty =
              sc.code.startsWith("1501") ||
              sc.code.startsWith("1502") ||
              sc.code.startsWith("1506");

            let category = "متطلب تخصص إجباري";
            if (isRem) category = "متطلب استدراكي إجباري";
            else if (isUnivMandatory) category = "متطلب جامعة إجباري";
            else if (isUnivElective) category = "متطلب جامعة اختياري";
            else if (isFaculty) category = "متطلب كلية إجباري";

            builtCourses.push({
              id: sc.code,
              code: sc.code,
              name: sc.name,
              credits: sc.credits || 3,
              category,
              prerequisites: [],
              coPrerequisites: [],
              semester: sem.title,
              recommendedSemester: sem.title,
            });
          }
        }
      }

      const coreUniversityRequirements = [
        {
          id: "15200099",
          name: "إنجليزي إستدراكي",
          credits: 3,
          category: "متطلب استدراكي إجباري",
          prerequisites: [],
          seasonal: "both",
        },
        {
          id: "13010006",
          name: "مهارات الحاسوب وتطبيقاته",
          credits: 1,
          category: "متطلب جامعة إجباري",
          prerequisites: [],
          seasonal: "both",
        },
        {
          id: "13010007",
          name: "مهارات الاتصال",
          credits: 1,
          category: "متطلب جامعة إجباري",
          prerequisites: [],
          seasonal: "both",
        },
        {
          id: "15200101",
          name: "القضية الفلسطينية",
          credits: 3,
          category: "متطلب جامعة إجباري",
          prerequisites: [],
          seasonal: "both",
        },
        {
          id: "15200102",
          name: "اللغة العربية",
          credits: 3,
          category: "متطلب جامعة إجباري",
          prerequisites: [],
          seasonal: "both",
        },
        {
          id: "15200104",
          name: "خدمة المجتمع",
          credits: 1,
          category: "متطلب جامعة إجباري",
          prerequisites: [],
          seasonal: "both",
        },
        {
          id: "15200106",
          name: "اللغة الإنجليزية (1)",
          credits: 3,
          category: "متطلب جامعة إجباري",
          prerequisites: ["15200099"],
          seasonal: "both",
        },
        {
          id: "15200107",
          name: "الدراسات الإسلامية",
          credits: 3,
          category: "متطلب جامعة إجباري",
          prerequisites: [],
          seasonal: "both",
        },
        {
          id: "15200112",
          name: "اللغة الإنجليزية (2)",
          credits: 3,
          category: "متطلب جامعة إجباري",
          prerequisites: ["15200106"],
          seasonal: "both",
        },
      ];

      for (const core of coreUniversityRequirements) {
        if (!seenCodes.has(core.id)) {
          seenCodes.add(core.id);
          builtCourses.push(core);
        }
      }

      const deptPrefixes = new Set();
      for (const c of builtCourses) {
        if (
          !c.id.startsWith("15") &&
          !c.id.startsWith("13") &&
          c.id.length >= 4
        ) {
          deptPrefixes.add(c.id.substring(0, 4));
        }
      }

      if (deptPrefixes.size > 0) {
        try {
          const catalogCourses = await this.getCourses({});
          for (const catCourse of catalogCourses) {
            const code = catCourse.code || catCourse.id;
            if (code && !seenCodes.has(code)) {
              const matchesDept = Array.from(deptPrefixes).some((p) =>
                code.startsWith(p),
              );
              if (matchesDept) {
                seenCodes.add(code);
                builtCourses.push({
                  id: code,
                  code,
                  name: catCourse.name,
                  credits: Number(catCourse.credits) || 3,
                  category: "متطلب تخصص إجباري",
                  prerequisites: [],
                  coPrerequisites: [],
                  seasonal: "both",
                });
              }
            }
          }
        } catch {}
      }

      baseCourses = applyCurriculumPrerequisitesAndSemesters(
        builtCourses,
        majorId,
        majorName,
      );
    }

    if (!planSource && isLiveEdugate && baseCourses.length > 0) {
      planSource = EDUGATE_LIVE_CURRICULUM_SOURCE;
    }

    const baseCourseIds = new Set(baseCourses.map((c) => c.id || c.code));
    const coursesWithStatus = baseCourses.map((course) => {
      const cId = course.id || course.code;
      let status = "remaining";
      const grade = courseGrades[cId] ?? null;

      if (passedCourseIds.has(cId)) {
        status = "completed";
      } else if (registeredCourseIds.has(cId)) {
        status = "registered";
      } else if (failedCourseIds.has(cId)) {
        status = "failed";
      }

      return {
        id: cId,
        code: cId,
        name: course.name,
        credits: course.credits || 3,
        category: course.category || "متطلب تخصص إجباري",
        prerequisites: course.prerequisites || [],
        coPrerequisites: course.coPrerequisites || [],
        seasonal: course.seasonal || "both",
        semester: course.semester || course.recommendedSemester,
        recommendedSemester: course.recommendedSemester || course.semester,
        status,
        grade,
      };
    });

    for (const [code, grade] of Object.entries(courseGrades)) {
      if (!baseCourseIds.has(code)) {
        const semCourse = structuredSemesters
          .flatMap((s) => s.courses)
          .find((c) => c.code === code);
        const semTitle = structuredSemesters.find((s) =>
          s.courses.some((c) => c.code === code),
        )?.title;
        coursesWithStatus.push({
          id: code,
          code,
          name: semCourse?.name || `مساق ${code}`,
          credits: semCourse?.credits || 3,
          category: isRemedialCourseCode(code, semCourse?.name)
            ? "متطلب استدراكي إجباري"
            : "متطلب اختياري",
          prerequisites: [],
          coPrerequisites: [],
          semester: semTitle,
          recommendedSemester: semTitle,
          status: passedCourseIds.has(code)
            ? "completed"
            : failedCourseIds.has(code)
              ? "failed"
              : "registered",
          grade,
        });
      }
    }

    const completedCourses = coursesWithStatus.filter(
      (c) => c.status === "completed",
    );
    // Exclude remedial courses (English 15200099, Arabic 15200098) from earned degree credits;
    // Computer Skills (13010006) is degree-bearing.
    const earnedCredits = completedCourses.reduce((sum, c) => {
      const code = String(c.code || c.id || "").trim();
      if (isRemedialCourseCode(code, c.name, c.category)) return sum;
      return sum + (c.credits || 0);
    }, 0);

    let gpa = parsedGpa;
    if (gpa === null || Number.isNaN(gpa) || gpa <= 0) {
      let totalQualityPoints = 0;
      let totalGpaHours = 0;
      for (const c of coursesWithStatus) {
        const code = String(c.code || c.id || "").trim();
        if (isRemedialCourseCode(code, c.name, c.category)) continue;
        if (
          typeof c.grade === "number" &&
          c.grade >= 0 &&
          c.grade <= 100 &&
          c.grade !== -1
        ) {
          totalQualityPoints += c.grade * (c.credits || 3);
          totalGpaHours += c.credits || 3;
        }
      }
      gpa =
        totalGpaHours > 0
          ? parseFloat((totalQualityPoints / totalGpaHours).toFixed(2))
          : 0.0;
    }

    const cleanGeneralCourses = coursesWithStatus.map((c) => ({
      id: c.id,
      code: c.code || c.id,
      name: c.name,
      credits: Number(c.credits) || 3,
      category: c.category || "متطلب تخصص إجباري",
      prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
      coPrerequisites: Array.isArray(c.coPrerequisites)
        ? c.coPrerequisites
        : [],
      seasonal: c.seasonal || "both",
      semester: c.semester || c.recommendedSemester,
      recommendedSemester: c.recommendedSemester || c.semester,
    }));

    const isDiploma = Boolean(
      (college && (college.includes("دبلوم") || college.includes("متوسطة"))) ||
      (majorName && majorName.includes("دبلوم")) ||
      (scrapedDegree && scrapedDegree.includes("دبلوم")),
    );
    const isMaster = Boolean(
      (college && college.includes("دراسات عليا")) ||
      (majorName &&
        (majorName.includes("ماجستير") || majorName.includes("Master"))) ||
      (scrapedDegree && scrapedDegree.includes("ماجستير")),
    );
    const isFiveYear = Boolean(
      college &&
      college.includes("هندسة") &&
      !majorName.includes("الذكاء") &&
      !majorName.includes("علم الحاسوب"),
    );

    applyTopologicalSemestersToCurriculum(
      cleanGeneralCourses,
      isDiploma ? 2 : isFiveYear ? 5 : 4,
    );
    const courseSemMap = new Map(
      cleanGeneralCourses.map((c) => [c.id, c.semester]),
    );
    coursesWithStatus.forEach((c) => {
      if (!c.semester) c.semester = courseSemMap.get(c.id);
      if (!c.recommendedSemester)
        c.recommendedSemester = courseSemMap.get(c.id);
    });

    const defaultDegreeCredits = isDiploma
      ? 72
      : isMaster
        ? 36
        : isFiveYear
          ? 164
          : 132;
    const resolvedDegree =
      scrapedDegree ||
      (isDiploma ? "دبلوم متوسط" : isMaster ? "ماجستير" : "بكالوريوس");

    const calculatedCategoryReqs = {};
    for (const c of cleanGeneralCourses) {
      const cat = c.category || "متطلب تخصص إجباري";
      if (!cat.includes("اختياري")) {
        calculatedCategoryReqs[cat] =
          (calculatedCategoryReqs[cat] || 0) + (c.credits || 0);
      }
    }

    if (
      cleanGeneralCourses.some((c) =>
        c.category?.includes("متطلب جامعة اختياري"),
      )
    ) {
      const scrapedCap =
        scrapedMajorCategoryRequirements["متطلب جامعة اختياري"];
      calculatedCategoryReqs["متطلب جامعة اختياري"] =
        scrapedCap && scrapedCap >= 3 && scrapedCap <= 18
          ? scrapedCap
          : isFiveYear
            ? 6
            : 9;
    }
    if (
      cleanGeneralCourses.some((c) =>
        c.category?.includes("متطلب تخصص اختياري"),
      )
    ) {
      const scrapedCap = scrapedMajorCategoryRequirements["متطلب تخصص اختياري"];
      calculatedCategoryReqs["متطلب تخصص اختياري"] =
        scrapedCap && scrapedCap >= 3 && scrapedCap <= 24
          ? scrapedCap
          : isFiveYear
            ? 15
            : 9;
    }
    if (
      cleanGeneralCourses.some((c) =>
        c.category?.includes("متطلب كلية اختياري"),
      )
    ) {
      const scrapedCap = scrapedMajorCategoryRequirements["متطلب كلية اختياري"];
      calculatedCategoryReqs["متطلب كلية اختياري"] =
        scrapedCap && scrapedCap >= 3 && scrapedCap <= 12 ? scrapedCap : 3;
    }

    const calculatedTotalCredits = Object.entries(
      calculatedCategoryReqs,
    ).reduce((sum, [cat, cr]) => {
      if (cat.includes("استدراكي")) return sum;
      return sum + cr;
    }, 0);

    const minValidCr = isDiploma ? 60 : isMaster ? 30 : 120;
    const maxValidCr = isDiploma ? 90 : isMaster ? 45 : 175;
    const finalTotalCredits =
      scrapedMajorTotalCredits >= minValidCr &&
      scrapedMajorTotalCredits <= maxValidCr
        ? scrapedMajorTotalCredits
        : calculatedTotalCredits >= minValidCr &&
            calculatedTotalCredits <= maxValidCr
          ? calculatedTotalCredits
          : defaultDegreeCredits;

    const cleanMajorKey = `${slugifyMajor(majorName)}_${resolvedCohort}`;

    const cleanMajorRecord = {
      id: cleanMajorKey,
      code: cleanMajorKey,
      name: majorName,
      cohortYear: resolvedCohort,
      displayName: `${majorName} - دفعة ${resolvedCohort}`,
      college:
        college ||
        baseMajor?.college ||
        (isFiveYear
          ? "كلية الهندسة والتكنولوجيا"
          : "كلية تكنولوجيا المعلومات والاتصالات"),
      degree: resolvedDegree,
      totalCredits: finalTotalCredits,
      categoryRequirements: calculatedCategoryReqs,
      description: `الخطة الاسترشادية العامة لتخصص ${majorName} (دفعة ${resolvedCohort})`,
      courses: cleanGeneralCourses,
      ...(planSource ? { planSource } : {}),
      updatedAt: new Date().toISOString(),
    };

    this.upsertMajor(cleanMajorRecord);
    this.saveMajorCohortPlan(cleanMajorKey, resolvedCohort, cleanMajorRecord);

    return {
      majorId,
      majorName,
      college,
      cleanMajorKey,
      cleanMajorRecord,
      coursesWithStatus,
      earnedCredits,
      gpa,
      finalTotalCredits,
      resolvedDegree,
      calculatedCategoryReqs,
      planSource,
    };
  }
}
