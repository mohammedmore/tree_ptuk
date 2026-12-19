import {
  getStudentRecord,
  getMajorCohortPlan,
  getMajorById,
  upsertMajor,
  saveMajorCohortPlan,
} from "../../db.js";
import { AI_CURRICULUM_COURSES } from "../../majorsData.js";
import {
  extractStudentCohortYear,
  isRemedialCourseCode,
  parseSemesterWeight,
} from "./TranscriptParser.js";
import {
  slugifyMajor,
  applyTopologicalSemestersToCurriculum,
  extractCoursesFromDataTs,
  inferMajorFromCourses,
} from "./CurriculumBuilder.js";

/**
 * Generates deterministic cohort curriculum and demo academic standing
 * for explicit preview/demo mode without touching live university servers.
 */
export class DemoProfileGenerator {
  constructor(repos = {}) {
    this.getStudentRecord = repos.getStudentRecord || getStudentRecord;
    this.getMajorCohortPlan = repos.getMajorCohortPlan || getMajorCohortPlan;
    this.getMajorById = repos.getMajorById || getMajorById;
    this.upsertMajor = repos.upsertMajor || upsertMajor;
    this.saveMajorCohortPlan = repos.saveMajorCohortPlan || saveMajorCohortPlan;
  }

  generateDemoProfile(studentId) {
    const normId = String(studentId || "").trim();
    const cohortYear = extractStudentCohortYear(normId);
    const numYear = parseInt(cohortYear, 10);
    const yearsCompleted = Math.max(
      0,
      Math.min(5, new Date().getFullYear() - numYear),
    );

    const existingSaved = this.getStudentRecord(normId);
    let majorId = existingSaved?.majorId
      ? existingSaved.majorId.split("_")[0]
      : null;
    let majorName = existingSaved?.majorName || null;
    let college = existingSaved?.college || null;

    if (!majorId || !majorName) {
      const inferred = inferMajorFromCourses(
        existingSaved?.planCourses || [],
        normId,
      );
      majorId = inferred.id;
      majorName = inferred.name;
      college = inferred.college;
    }

    const existingCohortPlan = this.getMajorCohortPlan(majorId, cohortYear);
    const baseMajor = existingCohortPlan || this.getMajorById(majorId);

    const isCseMajor =
      majorId === "cse" ||
      (majorName.includes("أنظمة الحاسوب") && !majorName.includes("الذكاء"));
    let baseCourses = [];

    if (
      baseMajor &&
      Array.isArray(baseMajor.courses) &&
      baseMajor.courses.length > 0 &&
      (isCseMajor ||
        !baseMajor.courses.some((c) => (c.id || c.code) === "12110236"))
    ) {
      baseCourses = baseMajor.courses;
    } else if (isCseMajor) {
      baseCourses = extractCoursesFromDataTs();
    } else {
      baseCourses = AI_CURRICULUM_COURSES;
    }

    const coursesWithStatus = baseCourses.map((course, index) => {
      let status = "remaining";
      let grade = null;

      // Placement/introductory courses (remedial English 15200099 and degree-bearing Computer Skills 13010006)
      if (course.id === "15200099" || course.id === "13010006") {
        status = "completed";
        grade = 85;
      } else if (yearsCompleted >= 4 && index < 38) {
        status = "completed";
        grade = 70 + (index % 25);
      } else if (yearsCompleted >= 3 && index < 28) {
        status = "completed";
        grade = 68 + (index % 28);
      } else if (yearsCompleted >= 2 && index < 20) {
        status = "completed";
        grade = 72 + (index % 24);
      } else if (yearsCompleted >= 1 && index < 12) {
        status = "completed";
        grade = 75 + (index % 20);
      } else if (yearsCompleted >= 1 && index >= 12 && index < 17) {
        status = "registered";
      } else if (yearsCompleted === 0 && index < 6) {
        status = "registered";
      }

      return {
        id: course.id,
        code: course.id,
        name: course.name,
        credits: course.credits,
        category: course.category,
        prerequisites: course.prerequisites || [],
        coPrerequisites: course.coPrerequisites || [],
        semester: course.semester,
        recommendedSemester: course.recommendedSemester || course.semester,
        seasonal: course.seasonal || "both",
        status,
        grade,
      };
    });

    const completedCourses = coursesWithStatus.filter(
      (c) => c.status === "completed",
    );
    const registeredCourses = coursesWithStatus.filter(
      (c) => c.status === "registered",
    );
    const remainingCourses = coursesWithStatus.filter(
      (c) => c.status === "remaining",
    );

    const courseGrades = {};
    for (const c of completedCourses) {
      if (typeof c.grade === "number") {
        courseGrades[c.id] = c.grade;
      }
    }

    // Exclude remedial courses (English 15200099, Arabic 15200098) from earned degree credits;
    // Computer Skills (13010006) is degree-bearing.
    const earnedCredits = completedCourses.reduce((sum, c) => {
      if (isRemedialCourseCode(c.id, c.name, c.category)) return sum;
      return sum + (c.credits || 0);
    }, 0);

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

    const cleanMajorKey = `${slugifyMajor(majorName)}_${cohortYear}`;
    const isDiploma = Boolean(
      (college && (college.includes("دبلوم") || college.includes("متوسطة"))) ||
      (majorName && majorName.includes("دبلوم")),
    );
    const isMaster = Boolean(
      (college && college.includes("دراسات عليا")) ||
      (majorName &&
        (majorName.includes("ماجستير") || majorName.includes("Master"))),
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

    const degreeCredits = isDiploma
      ? 72
      : isMaster
        ? 36
        : isFiveYear
          ? 164
          : 132;
    const resolvedDegree = isDiploma
      ? "دبلوم متوسط"
      : isMaster
        ? "ماجستير"
        : "بكالوريوس";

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
      calculatedCategoryReqs["متطلب جامعة اختياري"] = isFiveYear ? 6 : 9;
    }
    if (
      cleanGeneralCourses.some((c) =>
        c.category?.includes("متطلب تخصص اختياري"),
      )
    ) {
      calculatedCategoryReqs["متطلب تخصص اختياري"] = isFiveYear ? 15 : 9;
    }
    if (
      cleanGeneralCourses.some((c) =>
        c.category?.includes("متطلب كلية اختياري"),
      )
    ) {
      calculatedCategoryReqs["متطلب كلية اختياري"] = 3;
    }

    let calculatedTotalCredits = Object.entries(calculatedCategoryReqs).reduce(
      (sum, [cat, cr]) => {
        if (cat.includes("استدراكي")) return sum;
        return sum + cr;
      },
      0,
    );

    const minValidCr = isDiploma ? 60 : isMaster ? 30 : 120;
    const maxValidCr = isDiploma ? 90 : isMaster ? 45 : 175;
    if (
      calculatedTotalCredits < minValidCr ||
      calculatedTotalCredits > maxValidCr
    ) {
      calculatedTotalCredits = degreeCredits;
    }

    const cleanMajorRecord = {
      id: cleanMajorKey,
      code: cleanMajorKey,
      name: majorName,
      cohortYear,
      displayName: `${majorName} - دفعة ${cohortYear}`,
      college:
        college ||
        baseMajor?.college ||
        (isFiveYear
          ? "كلية الهندسة والتكنولوجيا"
          : "كلية تكنولوجيا المعلومات والاتصالات"),
      degree: resolvedDegree,
      totalCredits: calculatedTotalCredits,
      categoryRequirements: calculatedCategoryReqs,
      description: `الخطة الاسترشادية العامة لتخصص ${majorName} (دفعة ${cohortYear})`,
      courses: cleanGeneralCourses,
      updatedAt: new Date().toISOString(),
    };

    this.upsertMajor(cleanMajorRecord);
    this.saveMajorCohortPlan(cleanMajorKey, cohortYear, cleanMajorRecord);

    const gpa =
      completedCourses.length > 0
        ? (
            completedCourses.reduce((sum, c) => {
              if (isRemedialCourseCode(c.id, c.name, c.category)) return sum;
              return sum + (c.grade || 75) * c.credits;
            }, 0) / Math.max(1, earnedCredits)
          ).toFixed(1)
        : "0.0";

    const enrolledCourses = registeredCourses.map((c, idx) => ({
      code: c.id,
      name: c.name,
      sec: String((idx % 3) + 1),
      blocks: [
        {
          days:
            idx % 2 === 0
              ? ["الأحد", "الثلاثاء", "الخميس"]
              : ["الاثنين", "الأربعاء"],
          start: 8.5 + (idx % 4),
          end: 9.5 + (idx % 4),
          rawTime:
            idx % 2 === 0 ? "08:30-09:30 أح ثلا خمـ" : "09:30-11:00 اث ار",
        },
      ],
    }));

    const structuredSemesters = [];
    if (completedCourses.length > 0) {
      const terms = [
        `الفصل الأول ${numYear}/${numYear + 1}`,
        `الفصل الثاني ${numYear}/${numYear + 1}`,
        `الفصل الأول ${numYear + 1}/${numYear + 2}`,
        `الفصل الثاني ${numYear + 1}/${numYear + 2}`,
        `الفصل الأول ${numYear + 2}/${numYear + 3}`,
        `الفصل الثاني ${numYear + 2}/${numYear + 3}`,
        `الفصل الأول ${numYear + 3}/${numYear + 4}`,
        `الفصل الثاني ${numYear + 3}/${numYear + 4}`,
      ];

      const chunkSize = 6;
      for (let i = 0; i < completedCourses.length; i += chunkSize) {
        const termIdx = Math.floor(i / chunkSize);
        const termTitle = terms[termIdx] || `الفصل الدراسي ${termIdx + 1}`;
        const chunk = completedCourses
          .slice(i, i + chunkSize)
          .map((c, cIdx) => ({
            code: c.id,
            name: c.name,
            credits: c.credits || 3,
            grade: c.grade || 76 + ((i + cIdx) % 18),
            status: "ناجح",
            isPassed: true,
            isRegistered: false,
            isFailed: false,
          }));
        structuredSemesters.push({
          title: termTitle,
          courses: chunk,
        });
      }

      structuredSemesters.sort(
        (a, b) => parseSemesterWeight(b.title) - parseSemesterWeight(a.title),
      );
    }

    return {
      studentId: normId,
      studentName: "طالب تجريبي",
      cohortYear,
      majorId: cleanMajorKey,
      majorName,
      college: cleanMajorRecord.college,
      degree: resolvedDegree,
      academicStatus: "منتظم",
      academicAdvisor: "غير محدد (وضع العرض)",
      academicWarning: "لا يوجد",
      currentSemester: `الفصل الثاني ${numYear + Math.max(0, yearsCompleted - 1)}/${numYear + Math.max(1, yearsCompleted)}`,
      financialBalance: "0 دائن",
      earnedCredits,
      totalCredits: calculatedTotalCredits || degreeCredits,
      gpa: parseFloat(gpa),
      courseGrades,
      planCourses: coursesWithStatus,
      passedCourseIds: completedCourses.map((c) => c.id),
      registeredCourseIds: registeredCourses.map((c) => c.id),
      remainingCourseIds: remainingCourses.map((c) => c.id),
      failedCourseIds: [],
      categoryRequirements:
        baseMajor?.categoryRequirements &&
        Object.keys(baseMajor.categoryRequirements).length > 0
          ? baseMajor.categoryRequirements
          : calculatedCategoryReqs,
      enrolledCourses,
      semesters: structuredSemesters,
      transactions: [],
      financial: {
        balance: "0 دائن",
        currency: "دينار أردني (JOD)",
        totalDebit: 0,
        totalCredit: 0,
        payments: [],
      },
      exemptionExams: [
        {
          code: "15200099",
          name: "إنجليزي إستدراكي",
          status: "معفى/ناجح",
          grade: null,
          isPassed: true,
        },
        {
          code: "13010006",
          name: "مهارات الحاسوب وتطبيقاته",
          status: "معفى/ناجح",
          grade: null,
          isPassed: true,
        },
      ],
      isDemo: true,
      isLiveEdugate: false,
      lastSyncedAt: new Date().toISOString(),
    };
  }
}
