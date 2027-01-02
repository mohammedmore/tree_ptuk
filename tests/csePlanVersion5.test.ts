import assert from "node:assert/strict";
import { test } from "node:test";
import {
  courses,
  categoryRequirements as CATEGORY_REQUIREMENTS,
  UNIVERSITY_ELECTIVE_GROUPS,
  courseDependentsMap,
} from "../src/data";
import {
  ELECTIVE_SLOTS_DEFS,
  SEMESTERS,
  courseCommonNames,
  courseRecommendedSemesters,
} from "../src/constants";
import {
  computeDynamicAdvisoryPlan,
  getMajorElectiveSlots,
  REGULAR_SEMESTER_NAMES,
} from "../src/core/advisoryPlan";
import {
  calculateYearlyProgress,
  formatPrerequisiteRule,
  isCourseAvailable,
} from "../src/core/courseProgress";
import { computeGraphLayout } from "../src/core/graphLayout";
import { buildCategoryItems } from "../src/components/planner/listViewHelpers";
import { checkCoursePrerequisites } from "../src/pages/semesterPlanning/planningHelpers";
import { autoPlanToGraduation } from "../src/utils/planningEnhancements";
import {
  CSE_CATEGORY_REQUIREMENTS,
  CSE_CURRICULUM_COURSES,
  CSE_UNIVERSITY_ELECTIVE_GROUPS,
} from "../server/majorsData.js";
import { normalizeEdugateMajorPlan } from "../server/services/majorPlanParser.js";
import { parseEdugatePasteOrHtml } from "../server/services/portal/EdugatePasteParser.js";
import {
  applyCurriculumPrerequisitesAndSemesters,
  extractCoursesFromDataTs,
} from "../server/services/portal/CurriculumBuilder.js";

test("CSE Version 5 catalog matches official PTUK totals (164 degree + 3 remedial, 123 courses) and frontend/backend parity", () => {
  assert.equal(courses.length, 123);
  assert.equal(CSE_CURRICULUM_COURSES.length, 123);

  const countByCat: Record<string, number> = {};
  const creditsByCat: Record<string, number> = {};
  for (const c of courses) {
    countByCat[c.category] = (countByCat[c.category] || 0) + 1;
    creditsByCat[c.category] = (creditsByCat[c.category] || 0) + c.credits;
  }

  assert.equal(countByCat["متطلب استدراكي إجباري"], 1);
  assert.equal(creditsByCat["متطلب استدراكي إجباري"], 3);
  assert.equal(countByCat["متطلب جامعة إجباري"], 8);
  assert.equal(creditsByCat["متطلب جامعة إجباري"], 18);
  assert.equal(countByCat["متطلب جامعة اختياري"], 36);
  assert.equal(creditsByCat["متطلب جامعة اختياري"], 72);
  assert.equal(countByCat["متطلب كلية إجباري"], 8);
  assert.equal(creditsByCat["متطلب كلية إجباري"], 18);
  assert.equal(countByCat["متطلب تخصص إجباري"], 41);
  assert.equal(creditsByCat["متطلب تخصص إجباري"], 107);
  assert.equal(countByCat["متطلب تخصص اختياري"], 29);
  assert.equal(creditsByCat["متطلب تخصص اختياري"], 87);

  const requiredDegreeTotal = Object.entries(CATEGORY_REQUIREMENTS).reduce(
    (sum, [cat, cr]) => (cat.includes("استدراكي") ? sum : sum + cr),
    0,
  );
  assert.equal(requiredDegreeTotal, 164);
  assert.deepEqual(CATEGORY_REQUIREMENTS, CSE_CATEGORY_REQUIREMENTS);
  assert.deepEqual(UNIVERSITY_ELECTIVE_GROUPS, CSE_UNIVERSITY_ELECTIVE_GROUPS);

  // Verify all 3 university elective groups cover all 36 courses (7 + 13 + 16)
  const groupCounts = new Map<string, number>();
  for (const c of courses.filter((x) => x.category === "متطلب جامعة اختياري")) {
    assert.ok(c.electiveGroup, `Course ${c.id} missing electiveGroup`);
    assert.equal(c.credits, 2);
    groupCounts.set(
      c.electiveGroup!,
      (groupCounts.get(c.electiveGroup!) || 0) + 1,
    );
  }
  assert.equal(groupCounts.size, 3);
  assert.deepEqual(
    UNIVERSITY_ELECTIVE_GROUPS.map((g) => groupCounts.get(g.label)),
    [7, 13, 16],
  );

  // Verify frontend/backend parity for every course
  const backendMap = new Map(CSE_CURRICULUM_COURSES.map((c: any) => [c.id, c]));
  for (const fe of courses) {
    const be: any = backendMap.get(fe.id);
    assert.ok(be, `Backend missing course ${fe.id}`);
    assert.equal(be.name, fe.name, `Name mismatch for ${fe.id}`);
    assert.equal(be.credits, fe.credits, `Credits mismatch for ${fe.id}`);
    assert.equal(be.category, fe.category, `Category mismatch for ${fe.id}`);
    assert.deepEqual(
      be.prerequisites,
      fe.prerequisites,
      `Prerequisites mismatch for ${fe.id}`,
    );
    assert.deepEqual(
      be.coPrerequisites || [],
      fe.coPrerequisites || [],
      `Co-prerequisites mismatch for ${fe.id}`,
    );
    assert.equal(
      be.electiveGroup,
      fe.electiveGroup,
      `electiveGroup mismatch for ${fe.id}`,
    );
    assert.equal(be.semester, fe.semester, `Semester mismatch for ${fe.id}`);
  }
});

test("All 7 audited CSE prerequisite fixes, co-requisites, and OR-prerequisite unlocking work correctly", () => {
  const byId = new Map(courses.map((c) => [c.id, c]));

  assert.deepEqual(byId.get("12110237")?.prerequisites, ["12110236"]);
  assert.deepEqual(byId.get("12120206")?.prerequisites, [
    "12110237",
    "12120205",
  ]);
  assert.equal(byId.get("12120206")?.coPrerequisites, undefined);
  assert.deepEqual(byId.get("12140203")?.prerequisites, ["12140102"]);
  assert.deepEqual(byId.get("15010325")?.prerequisites, []);
  assert.deepEqual(byId.get("12140505")?.prerequisites, []);
  assert.deepEqual(byId.get("12140528")?.prerequisites, ["12140308|12140413"]);
  assert.deepEqual(byId.get("12140531")?.prerequisites, []);
  assert.equal(byId.get("12140524")?.isGraduationProject, true);

  // Co-requisites verified against official advisory plan
  assert.deepEqual(byId.get("15020105")?.coPrerequisites, ["15020101"]);
  assert.deepEqual(byId.get("15020106")?.coPrerequisites, ["15020102"]);
  assert.deepEqual(byId.get("12140208")?.coPrerequisites, ["12140203"]);
  assert.deepEqual(byId.get("12120207")?.coPrerequisites, ["12120205"]);
  assert.deepEqual(byId.get("12140314")?.coPrerequisites, ["12140309"]);
  assert.deepEqual(byId.get("12140313")?.coPrerequisites, ["12140312"]);

  // Dependent map splits OR-prerequisites
  assert.ok(courseDependentsMap.get("12140308")?.includes("12140528"));
  assert.ok(courseDependentsMap.get("12140413")?.includes("12140528"));

  // OR-prerequisite unlocking for 12140528
  const parallel = byId.get("12140528")!;
  assert.equal(isCourseAvailable(parallel, new Set(), courses), false);
  assert.equal(
    isCourseAvailable(parallel, new Set(["12140308"]), courses),
    true,
  );
  assert.equal(
    isCourseAvailable(parallel, new Set(["12140413"]), courses),
    true,
  );

  // Formatting OR-prerequisite rule
  const formatted = formatPrerequisiteRule(
    "12140308|12140413",
    (id) => byId.get(id)?.name || id,
  );
  assert.equal(formatted, "نظم تشغيل أو معمارية الحاسوب");

  // Planning helper handles OR-prereq & co-requisites
  const missingParallel = checkCoursePrerequisites({
    course: parallel,
    semesterName: "خريف 2027",
    completedCourses: new Set(),
    plannedCourses: {},
    creditsBeforeSemesterMap: new Map(),
    baseCompletedCredits: 0,
    coursesById: byId,
  });
  assert.equal(missingParallel.ok, false);
  assert.ok(missingParallel.missingPrereqNames[0]?.includes("أو"));

  const okParallel = checkCoursePrerequisites({
    course: parallel,
    semesterName: "خريف 2027",
    completedCourses: new Set(["12140413"]),
    plannedCourses: {},
    creditsBeforeSemesterMap: new Map(),
    baseCompletedCredits: 0,
    coursesById: byId,
  });
  assert.equal(okParallel.ok, true);

  const physLab = byId.get("15020105")!;
  const targetSem = SEMESTERS[0]!;
  const coreqSameSem = checkCoursePrerequisites({
    course: physLab,
    semesterName: targetSem,
    completedCourses: new Set(),
    plannedCourses: { "15020101": targetSem },
    creditsBeforeSemesterMap: new Map(),
    baseCompletedCredits: 0,
    coursesById: byId,
  });
  assert.equal(coreqSameSem.ok, true);

  const coreqMissing = checkCoursePrerequisites({
    course: physLab,
    semesterName: targetSem,
    completedCourses: new Set(),
    plannedCourses: {},
    creditsBeforeSemesterMap: new Map(),
    baseCompletedCredits: 0,
    coursesById: byId,
  });
  assert.equal(coreqMissing.ok, false);
  assert.deepEqual(coreqMissing.missingPrereqs, ["15020101"]);

  // Common name mappings fixed
  assert.equal(courseCommonNames["15200102"], "عربي");
  assert.equal(courseCommonNames["15200101"], "فلسطينية");
  assert.equal(courseCommonNames["15200107"], "إسلامية");
  assert.equal(courseCommonNames["12140536"], "برمجة مرئية");
});

test("Official 10-semester CSE advisory plan matches PDF 2 credit totals (15,15,18,17,18,17,16,18,15,15 = 164)", () => {
  const advisoryPlan = computeDynamicAdvisoryPlan(courses, {
    totalCredits: 164,
    majorId: "cse",
    majorName: "هندسة أنظمة الحاسوب",
  });

  // Remedial 15200099 must not push 15200106 out of Year 1 Sem 1 or 15200112 out of Year 1 Sem 2
  assert.equal(advisoryPlan.courseColumnMap["15200099"], 0);
  assert.equal(advisoryPlan.courseColumnMap["15200106"], 0);
  assert.equal(advisoryPlan.courseColumnMap["15200112"], 1);

  const graph = computeGraphLayout({
    nodes: [
      {
        id: "15200099",
        position: { x: 0, y: 0 },
        data: { course: courses.find((c) => c.id === "15200099") },
      },
      {
        id: "15200106",
        position: { x: 0, y: 0 },
        data: { course: courses.find((c) => c.id === "15200106") },
      },
      {
        id: "15200112",
        position: { x: 0, y: 0 },
        data: { course: courses.find((c) => c.id === "15200112") },
      },
    ],
    edges: [
      { id: "e1", source: "15200099", target: "15200106" },
      { id: "e2", source: "15200106", target: "15200112" },
    ],
    courseSemesterMap: advisoryPlan.courseColumnMap,
    layoutMode: "catalog",
  });
  const eng1Node = graph.nodes.find((n) => n.id === "15200106");
  const remNode = graph.nodes.find((n) => n.id === "15200099");
  const eng2Node = graph.nodes.find((n) => n.id === "15200112");
  assert.ok(eng1Node && remNode && eng2Node);
  assert.equal(eng1Node.position.x, remNode.position.x);
  assert.notEqual(eng2Node.position.x, eng1Node.position.x);

  const { electiveDefs, semesterSlots } = getMajorElectiveSlots("cse", 164);
  const coursesById = new Map(courses.map((c) => [c.id, c]));

  const semTotals = REGULAR_SEMESTER_NAMES.map((semName) => {
    const result = buildCategoryItems({
      cat: { key: semName, label: semName, badge: "", isSemester: true },
      activeCourses: courses,
      courses,
      coursesById,
      advisoryPlan,
      activeMajorId: "cse",
      semesterSlots,
      electiveDefs,
      selectedElectives: {},
      completedCourses: new Set(),
      completedCreditsPerCategory: {},
      hideCompletedInList: false,
      searchQuery: "",
    });
    return result.totalCr;
  });

  assert.deepEqual(semTotals, [15, 15, 18, 17, 18, 17, 16, 18, 15, 15]);
  assert.equal(
    semTotals.reduce((a, b) => a + b, 0),
    164,
  );

  // Yearly progress uses official recommended semesters (12210444 is Y3 S1 despite digit 4; 15010325 is Y5 S1 despite digit 3)
  assert.equal(
    courseRecommendedSemesters["12210444"],
    "السنة الثالثة - الفصل الأول",
  );
  assert.equal(
    courseRecommendedSemesters["15010325"],
    "السنة الخامسة - الفصل الأول",
  );
  const yearly = calculateYearlyProgress(courses, new Set());
  assert.equal(yearly.length, 5);
  assert.deepEqual(
    yearly.map((y) => y.totalCredits),
    [30, 31, 35, 28, 19],
  );
});

test("University elective slots are scoped by group and autoPlanToGraduation selects 1 course per group (3x2 = 6 cr)", () => {
  const byId = new Map(courses.map((c) => [c.id, c]));
  const univSlots = [
    ELECTIVE_SLOTS_DEFS.univ_1!,
    ELECTIVE_SLOTS_DEFS.univ_2!,
    ELECTIVE_SLOTS_DEFS.univ_3!,
  ];
  const groups = new Set(univSlots.map((s) => s.electiveGroup));
  assert.equal(groups.size, 3);
  for (const slot of univSlots) {
    const defCourse = byId.get(slot.defaultCourseId);
    assert.ok(defCourse, `Missing default course ${slot.defaultCourseId}`);
    assert.equal(defCourse.electiveGroup, slot.electiveGroup);
  }

  const plannedMap = autoPlanToGraduation(
    courses,
    "خريف 2026",
    new Set(["15200099"]),
    {},
    new Set(),
    18,
    false,
    CATEGORY_REQUIREMENTS,
    new Set(),
  );

  const plannedUnivElectives = Object.keys(plannedMap)
    .map((id) => byId.get(id))
    .filter(
      (c): c is NonNullable<typeof c> =>
        Boolean(c && c.category === "متطلب جامعة اختياري"),
    );

  assert.equal(plannedUnivElectives.length, 3);
  assert.equal(
    new Set(plannedUnivElectives.map((c) => c.electiveGroup)).size,
    3,
  );
});

test("Backend parsers and CurriculumBuilder handle Edugate Version 5 format, OR-prerequisites, 3-digit credits, and 3x2 university electives", () => {
  // normalizeEdugateMajorPlan accepts OR-prerequisites
  const normalized = normalizeEdugateMajorPlan({
    courses: [
      {
        id: "12140308",
        name: "نظم تشغيل",
        credits: 3,
        category: "متطلب تخصص إجباري",
        prerequisites: [],
      },
      {
        id: "12140413",
        name: "معمارية الحاسوب",
        credits: 3,
        category: "متطلب تخصص إجباري",
        prerequisites: [],
      },
      {
        id: "12140528",
        name: "الحوسبة المتوازية",
        credits: 3,
        category: "متطلب تخصص اختياري",
        prerequisites: ["(12140308) او (12140413)"],
      },
    ],
    categoryRequirements: {
      "متطلب تخصص إجباري": 107,
    },
    totalDegreeCredits: 164,
  });
  assert.deepEqual(normalized.courses[2]?.prerequisites, ["12140308|12140413"]);
  assert.throws(() =>
    normalizeEdugateMajorPlan({
      courses: [
        {
          id: "12140528",
          name: "الحوسبة المتوازية",
          credits: 3,
          category: "متطلب تخصص اختياري",
          prerequisites: ["bad|12140413"],
        },
      ],
    }),
  );

  // EdugatePasteParser (plain text matching official PDF 1 headings & OR-prereq)
  const samplePaste = `
الخطة الدراسية
ساعات الخطة : 164
متطلب جامعة إختيارية : ( 2 ) ساعة / ساعات
13020001\tاللغة التركية (1)\t2
متطلب جامعة إختيارية : ( 2 ) ساعة / ساعات
13020008\tالأخلاق والقيم الإسلامية\t2
متطلب جامعة إختيارية : ( 2 ) ساعة / ساعات
13020021\tإدارة الوقت وضغوط العمل\t2
متطلب تخصص إجبارية : ( 107 ) ساعة / ساعات
12140308\tنظم تشغيل\t3\t12140203
متطلب تخصص إختيارية : ( 15 ) ساعة / ساعات
12140528\tالحوسبة المتوازية\t3\t(12140308) او (12140413)
`;
  const parsed: any = parseEdugatePasteOrHtml(samplePaste);
  assert.ok(parsed.scrapedPlanResult);
  assert.equal(parsed.scrapedPlanResult.totalDegreeCredits, 164);
  assert.equal(
    parsed.scrapedPlanResult.categoryRequirements["متطلب جامعة اختياري"],
    6,
  );
  assert.equal(
    parsed.scrapedPlanResult.categoryRequirements["متطلب تخصص إجباري"],
    107,
  );
  assert.equal(
    parsed.scrapedPlanResult.categoryRequirements["متطلب تخصص اختياري"],
    15,
  );
  const parsedParallel = parsed.scrapedPlanResult.courses.find(
    (c: any) => c.id === "12140528",
  );
  assert.deepEqual(parsedParallel?.prerequisites, ["12140308|12140413"]);

  // CurriculumBuilder canonical CSE extraction & enrichment
  const extracted = extractCoursesFromDataTs();
  assert.equal(extracted.length, 123);
  const extractedLab = extracted.find((c: any) => c.id === "15020105");
  assert.deepEqual(extractedLab?.coPrerequisites, ["15020101"]);

  const enriched = applyCurriculumPrerequisitesAndSemesters(
    [
      { id: "15020101", name: "فيزياء عامة 1", credits: 3, category: "متطلب كلية إجباري", prerequisites: [] },
      { id: "15020105", name: "فيزياء عامة عملية 1", credits: 1, category: "متطلب كلية إجباري", prerequisites: [] },
      { id: "12140204", name: "تراكيب متقطعة", credits: 3, category: "متطلب تخصص إجباري", prerequisites: [] },
      { id: "15010325", name: "تحليل عددي", credits: 3, category: "متطلب تخصص إجباري", prerequisites: [] },
      { id: "12140308", name: "نظم تشغيل", credits: 3, category: "متطلب تخصص إجباري", prerequisites: [] },
      { id: "12140413", name: "معمارية الحاسوب", credits: 3, category: "متطلب تخصص إجباري", prerequisites: [] },
      { id: "12140528", name: "الحوسبة المتوازية", credits: 3, category: "متطلب تخصص اختياري", prerequisites: [] },
    ],
    "cse",
    "هندسة أنظمة الحاسوب",
  );
  const enrichedById = new Map(enriched.map((c: any) => [c.id, c]));
  assert.deepEqual(enrichedById.get("15020105")?.prerequisites, []);
  assert.deepEqual(enrichedById.get("15020105")?.coPrerequisites, ["15020101"]);
  assert.deepEqual(enrichedById.get("12140204")?.prerequisites, []);
  assert.deepEqual(enrichedById.get("15010325")?.prerequisites, []);
  assert.deepEqual(enrichedById.get("12140528")?.prerequisites, [
    "12140308|12140413",
  ]);
});
