import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeCategoryRequirements } from "../src/stores/useAcademicStore";
import {
  computeDynamicAdvisoryPlan,
  getMajorElectiveSlots,
  parseExplicitSemesterIndex,
} from "../src/core/advisoryPlan";
import {
  buildCourseDependentsMap,
  calculateYearlyProgress,
  extractPrerequisiteIds,
} from "../src/core/courseProgress";
import { computeCriticalPath as computeGraphCriticalPath } from "../src/core/graphLayout";
import {
  buildMobileSemestersData,
  computeCourseDependencies,
} from "../src/pages/plan/planHelpers";
import { resolvePlanTotalDegreeCredits } from "../src/pages/plan/planDerivedHelpers";
import { buildCategoryItems } from "../src/components/planner/listViewHelpers";
import type { Course } from "../src/data";
import {
  CSE_CATEGORY_REQUIREMENTS,
  CSE_CURRICULUM_COURSES,
} from "../server/majorsData.js";

test("sanitizeCategoryRequirements preserves diploma (72 cr) and 4-year bachelor (132 cr) requirements", () => {
  const diplomaReqs = {
    "متطلب استدراكي إجباري": 3,
    "متطلب جامعة إجباري": 12,
    "متطلب جامعة اختياري": 3,
    "متطلب تخصص إجباري": 51,
    "متطلب تخصص اختياري": 6,
  };
  const sanitizedDiploma = sanitizeCategoryRequirements(
    diplomaReqs,
    "دبلوم تكنولوجيا المعلومات",
  );
  assert.deepEqual(sanitizedDiploma, diplomaReqs);

  const bachelorReqs = {
    "متطلب استدراكي إجباري": 3,
    "متطلب جامعة إجباري": 18,
    "متطلب جامعة اختياري": 9,
    "متطلب كلية إجباري": 21,
    "متطلب تخصص إجباري": 75,
    "متطلب تخصص اختياري": 9,
  };
  const sanitizedBachelor = sanitizeCategoryRequirements(
    bachelorReqs,
    "هندسة البرمجيات",
  );
  assert.deepEqual(sanitizedBachelor, bachelorReqs);
});

test("server/majorsData.js CSE_CATEGORY_REQUIREMENTS matches CSE_CURRICULUM_COURSES and sums to 164", () => {
  const nonRemedialSum = Object.entries(CSE_CATEGORY_REQUIREMENTS).reduce(
    (sum, [cat, val]) => (cat.includes("استدراكي") ? sum : sum + val),
    0,
  );
  assert.equal(nonRemedialSum, 164);

  const actualByCat: Record<string, number> = {};
  for (const c of CSE_CURRICULUM_COURSES) {
    actualByCat[c.category] = (actualByCat[c.category] || 0) + c.credits;
  }
  assert.equal(
    actualByCat["متطلب جامعة إجباري"],
    CSE_CATEGORY_REQUIREMENTS["متطلب جامعة إجباري"],
  );
  assert.equal(
    actualByCat["متطلب كلية إجباري"],
    CSE_CATEGORY_REQUIREMENTS["متطلب كلية إجباري"],
  );
  assert.equal(
    actualByCat["متطلب تخصص إجباري"],
    CSE_CATEGORY_REQUIREMENTS["متطلب تخصص إجباري"],
  );
});

test("parseExplicitSemesterIndex does not confuse year 2 with semester 2", () => {
  assert.equal(parseExplicitSemesterIndex("سنة 2 - الفصل الأول", 10), 2);
  assert.equal(parseExplicitSemesterIndex("السنة 2 - الفصل الأول", 10), 2);
  assert.equal(parseExplicitSemesterIndex("سنة 2 - الفصل الثاني", 10), 3);
  assert.equal(parseExplicitSemesterIndex("سنة 2 - فصل 2", 10), 3);
});

test("computeDynamicAdvisoryPlan schedules compulsory courses without crowding from large elective pools", () => {
  const courses: Course[] = [
    ...Array.from({ length: 12 }, (_, i) => ({
      id: `COMP${i + 1}`,
      name: `مساق إجباري ${i + 1}`,
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: [],
    })),
    ...Array.from({ length: 24 }, (_, i) => ({
      id: `ELEC${i + 1}`,
      name: `مساق اختياري ${i + 1}`,
      credits: 3,
      category: "متطلب تخصص اختياري",
      prerequisites: [],
    })),
  ];

  const plan = computeDynamicAdvisoryPlan(courses, {
    totalCredits: 132,
    majorId: "cs-2024",
    majorName: "علم الحاسوب",
  });

  // 12 compulsory courses (36 cr) should fit cleanly in the first 2 semesters (0 and 1)
  const compulsoryCols = courses
    .filter((c) => c.id.startsWith("COMP"))
    .map((c) => plan.courseColumnMap[c.id]);
  assert.ok(
    compulsoryCols.every((col) => col === 0 || col === 1),
    `Expected compulsory courses in first 2 semesters, got: ${compulsoryCols.join(",")}`,
  );
});

test("buildCourseDependentsMap, computeCourseDependencies, and graphLayout computeCriticalPath support OR-prerequisites and dynamic majors", () => {
  const customMajorCourses: Course[] = [
    {
      id: "M101",
      name: "أساسيات 1",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: [],
    },
    {
      id: "M102",
      name: "أساسيات بديلة",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: [],
    },
    {
      id: "M201",
      name: "متوسط",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: ["M101|M102"],
    },
    {
      id: "M201L",
      name: "مختبر متوسط",
      credits: 1,
      category: "متطلب تخصص إجباري",
      prerequisites: [],
      coPrerequisites: ["M201"],
    },
    {
      id: "M301",
      name: "متقدم",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: ["M201"],
    },
    {
      id: "M499",
      name: "مشروع تخرج",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: ["M301"],
      isGraduationProject: true,
    },
  ];

  assert.deepEqual(extractPrerequisiteIds("M101|M102"), ["M101", "M102"]);
  assert.deepEqual(extractPrerequisiteIds("M101 OR M102"), ["M101", "M102"]);

  const depsMap = buildCourseDependentsMap(customMajorCourses);
  assert.deepEqual(depsMap.get("M101"), ["M201"]);
  assert.deepEqual(depsMap.get("M102"), ["M201"]);
  assert.deepEqual(depsMap.get("M201"), ["M301"]);

  const coursesById = new Map(customMajorCourses.map((c) => [c.id, c]));
  const labPath = computeCourseDependencies("M201L", coursesById, depsMap);
  assert.equal(labPath.ancestors.has("M201"), true);
  assert.equal(labPath.ancestors.has("M101"), true);

  const rootPath = computeCourseDependencies("M101", coursesById, depsMap);
  assert.equal(rootPath.descendants.has("M201"), true);
  assert.equal(rootPath.descendants.has("M499"), true);

  const crit = computeGraphCriticalPath(customMajorCourses);
  assert.equal(crit.maxChainLength, 4);
  assert.equal(crit.courseIds.has("M499"), true);
  assert.equal(crit.courseIds.has("M201"), true);
  assert.equal(
    crit.courseIds.has("M101") || crit.courseIds.has("M102"),
    true,
  );
});

test("buildMobileSemestersData and ListView buildCategoryItems display electives for non-CSE majors", () => {
  const aiCourses: Course[] = [
    {
      id: "AI101",
      name: "مقدمة في الذكاء الاصطناعي",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: [],
      semester: "السنة الأولى - الفصل الأول",
    },
    {
      id: "AI410",
      name: "رؤية حاسوبية اختيارية",
      credits: 3,
      category: "متطلب تخصص اختياري",
      prerequisites: [],
      semester: "السنة الأولى - الفصل الأول",
    },
  ];

  const advisoryPlan = computeDynamicAdvisoryPlan(aiCourses, {
    totalCredits: 132,
    majorId: "ai-2024",
    majorName: "الذكاء الاصطناعي",
  });

  const mobile = buildMobileSemestersData({
    planCourses: aiCourses,
    completedCourses: new Set(),
    plannedCourses: {},
    selectedElectives: {},
    advisoryPlan,
    activeMajorId: "ai-2024",
    totalDegreeCredits: 132,
  });
  const sem0Ids = (mobile.coursesByColumn[0] || []).map((c) => c.id);
  assert.equal(sem0Ids.includes("AI101"), true);
  assert.equal(sem0Ids.includes("AI410"), true);

  const { electiveDefs, semesterSlots } = getMajorElectiveSlots("ai-2024", 132);
  const listItems = buildCategoryItems({
    cat: {
      key: "السنة الأولى - الفصل الأول",
      label: "السنة الأولى - الفصل الأول",
      badge: "",
      isSemester: true,
    },
    activeCourses: aiCourses,
    courses: aiCourses,
    coursesById: new Map(aiCourses.map((c) => [c.id, c])),
    advisoryPlan,
    activeMajorId: "ai-2024",
    semesterSlots,
    electiveDefs,
    selectedElectives: {},
    completedCourses: new Set(),
    completedCreditsPerCategory: {},
    hideCompletedInList: false,
    searchQuery: "",
  });
  const listedIds = listItems.itemsList
    .filter((i) => i.type === "course")
    .map((i) => i.course.id);
  assert.equal(listedIds.includes("AI101"), true);
  assert.equal(listedIds.includes("AI410"), true);
});

test("resolvePlanTotalDegreeCredits prioritizes active major categoryRequirements sum", () => {
  const total = resolvePlanTotalDegreeCredits({
    effectiveCategoryRequirements: {
      "متطلب استدراكي إجباري": 3,
      "متطلب جامعة إجباري": 12,
      "متطلب تخصص إجباري": 54,
      "متطلب تخصص اختياري": 6,
    },
    activeMajorId: "diploma-it",
  });
  assert.equal(total, 72);
});

test("calculateYearlyProgress reaches 100% for a year without taking every elective in the catalog", () => {
  const yearCourses: Course[] = [
    {
      id: "C401",
      name: "مادة إجبارية سنة 4",
      credits: 3,
      category: "متطلب تخصص إجباري",
      prerequisites: [],
      semester: "السنة الرابعة - الفصل الأول",
    },
    {
      id: "E401",
      name: "اختياري 1",
      credits: 3,
      category: "متطلب تخصص اختياري",
      prerequisites: [],
      semester: "السنة الرابعة - الفصل الأول",
    },
    {
      id: "E402",
      name: "اختياري 2",
      credits: 3,
      category: "متطلب تخصص اختياري",
      prerequisites: [],
      semester: "السنة الرابعة - الفصل الأول",
    },
    {
      id: "E403",
      name: "اختياري 3",
      credits: 3,
      category: "متطلب تخصص اختياري",
      prerequisites: [],
      semester: "السنة الرابعة - الفصل الأول",
    },
  ];

  const progress = calculateYearlyProgress(
    yearCourses,
    new Set(["C401", "E401"]),
    132,
  );
  const year4 = progress.find((y) => y.year === 4);
  assert.ok(year4);
  assert.equal(year4.percentage, 100);
  assert.equal(year4.completedCredits, 6);
  assert.equal(year4.totalCredits, 6);
});
