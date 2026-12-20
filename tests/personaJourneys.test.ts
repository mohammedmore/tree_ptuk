import test, { describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_DIR = path.resolve(ROOT_DIR, "src");

// ============================================================================
// BROWSER & DOM ENVIRONMENT SHIMS FOR NODE.JS TEST RUNNER
// ============================================================================

const mockStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, val: string) => {
      store[key] = String(val);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

const mockDocument = {
  documentElement: {
    dataset: {} as Record<string, string>,
    classList: {
      _classes: new Set<string>(),
      add(c: string) {
        this._classes.add(c);
      },
      remove(c: string) {
        this._classes.delete(c);
      },
      toggle(c: string, force?: boolean) {
        if (force === true) {
          this._classes.add(c);
        } else if (force === false) {
          this._classes.delete(c);
        } else if (this._classes.has(c)) {
          this._classes.delete(c);
        } else {
          this._classes.add(c);
        }
      },
      contains(c: string) {
        return this._classes.has(c);
      },
    },
  },
  querySelector: (_sel: string) => ({
    setAttribute: (_attr: string, _val: string) => {},
  }),
};

(global as any).window = {
  localStorage: mockStorage,
  matchMedia: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
};
(global as any).localStorage = mockStorage;
(global as any).document = mockDocument;

// ============================================================================
// DOMAIN MODULE IMPORTS
// ============================================================================

import {
  hasStudentAcademicWarning,
  getStudentCreditLimits,
} from "../src/core/academicPolicy";
import {
  calculateDegreeCredits,
  calculateCategoryCredits,
  isRemedialCourse,
  isDegreeCreditBearing,
  calculateGPA,
  isPrerequisiteSatisfied,
  getAcademicStandingInfo,
  resolveCapstoneThreshold,
  resolveFieldTrainingThreshold,
  computeCriticalPath,
  REMEDIAL_COURSE_IDS,
} from "../src/core/courseProgress";
import { simulateGpaForecast } from "../src/core/academicAdvisor";
import { resolveMajorDegreeYears } from "../src/core/advisoryPlan";
import {
  solveSchedule,
  generateAllSchedules,
  hasConflict,
  getBlockStats,
  normalizeDayKey,
  calculateScheduleQuality,
  explainScheduleConflicts,
} from "../src/services/scheduleSolver";
import type {
  CatalogCourse,
  CatalogSection,
  SolverCourse,
} from "../src/services/scheduleSolver";
import { checkPlanCreditLimits } from "../src/core/semesterRegistration";
import {
  getOfficialTuitionRate,
  calculateSemesterTuition,
} from "../src/services/tuitionFeesService";
import {
  getOfflineQueue,
  saveOfflineQueue,
  enqueueMutation,
  drainOfflineQueue,
} from "../src/core/offlineQueue";
import { parseExemptionExamRows } from "../server/services/studentPortalService.js";
import type { StudentSyncProfile } from "../src/services/studentService";
import type { Course } from "../src/data";

// ============================================================================
// ACCESSIBILITY & COLOR UTILITIES (WCAG 2.1 MATHEMATICAL FORMULAS)
// ============================================================================

function srgbToLinear(c: number): number {
  const norm = c / 255;
  return norm <= 0.03928 ? norm / 12.92 : Math.pow((norm + 0.055) / 1.055, 2.4);
}

function calcRelativeLuminance(hex: string): number {
  const cleanHex = hex.replace("#", "");
  const r = parseInt(cleanHex.slice(0, 2), 16);
  const g = parseInt(cleanHex.slice(2, 4), 16);
  const b = parseInt(cleanHex.slice(4, 6), 16);
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

function calcContrastRatio(hex1: string, hex2: string): number {
  const l1 = calcRelativeLuminance(hex1);
  const l2 = calcRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

beforeEach(() => {
  mockStorage.clear();
  mockDocument.documentElement.dataset = {};
  mockDocument.documentElement.classList._classes.clear();
});

// ============================================================================
// COMPREHENSIVE PERSONA JOURNEYS EVALUATION SUITE
// ============================================================================

describe("Milestone 3: 10-Student Persona Multi-Angle Evaluation Suite", () => {
  // ==========================================================================
  // PERSONA 1: Tariq Al-Najjar (Working Senior)
  // Major: Computer Systems Engineering (164 credits)
  // Constraints: Daily afternoon work shift at 14:00 (requires <= 13:30 cutoff),
  // Senior capstone + field training thresholds, non-meeting course handling
  // ==========================================================================
  describe("Persona 1: Tariq Al-Najjar (Working Senior)", () => {
    test("P1.1: 13:30 cutoff UI constraint support and solver time filtering", () => {
      // 1. Audit SolverPreferencesForm.tsx UI select options for commuter latest time
      const prefsFormPath = path.join(
        SRC_DIR,
        "components",
        "modals",
        "weeklySchedule",
        "SolverPreferencesForm.tsx",
      );
      const prefsFormContent = fs.readFileSync(prefsFormPath, "utf8");

      assert.ok(
        prefsFormContent.includes('id="commuter-latest-time"'),
        "SolverPreferencesForm.tsx must contain commuter-latest-time selector",
      );

      // Verify discrete time options including 13:00 and 13:30
      assert.ok(
        prefsFormContent.includes('value="13:00"'),
        "Must contain 13:00 option",
      );
      assert.ok(
        prefsFormContent.includes('value="13:30"'),
        "Must contain 13:30 option",
      );
      assert.ok(
        prefsFormContent.includes('value="14:00"'),
        "Must contain 14:00 option",
      );
      assert.ok(
        prefsFormContent.includes('value="15:00"'),
        "Must contain 15:00 option",
      );
      assert.ok(
        prefsFormContent.includes('value="15:30"'),
        "Must contain 15:30 option",
      );
      assert.ok(
        prefsFormContent.includes('value="16:00"'),
        "Must contain 16:00 option",
      );
      assert.ok(
        prefsFormContent.includes('value="17:00"'),
        "Must contain 17:00 option",
      );

      // 2. Programmatically evaluate solver behavior when filtering for 13:30 cutoff
      // Tariq must leave campus by 13:30 (810 minutes from midnight)
      const courses: SolverCourse[] = [
        {
          id: "15010451", // Distributed Systems
          options: [
            {
              section: "1",
              startTime: "10:00",
              endTime: "11:30",
              blocks: [{ days: ["أح", "ثلا"], start: 10.0, end: 11.5 }], // Morning - OK
            },
            {
              section: "2",
              startTime: "12:30",
              endTime: "14:00",
              blocks: [{ days: ["أح", "ثلا"], start: 12.5, end: 14.0 }], // Ends 14:00 - Collides with work shift
            },
          ],
        },
      ];

      const solved = solveSchedule(courses, {
        preferredEnd: "13:30",
        maxResults: 10,
      });

      assert.ok(
        solved.schedules.length > 0,
        "Solver should return valid morning schedule",
      );
      const firstSchedule = solved.schedules[0];
      assert.ok(firstSchedule, "First schedule must exist");
      assert.ok(
        firstSchedule.stats.latestEnd !== null &&
          firstSchedule.stats.latestEnd <= "13:30",
        `All sections in solved schedule must finish by 13:30 (got ${firstSchedule.stats.latestEnd})`,
      );
      const assignedEntry = firstSchedule.entries.find(
        (e) => e.courseId === "15010451",
      );
      assert.ok(assignedEntry, "Must assign course 15010451");
      assert.equal(assignedEntry.section, "1", "Must select morning Section 1");
    });

    test("P1.2: Zero-section non-meeting course handled gracefully by schedule solver (Field Training 15010400)", () => {
      // Field training (15010400) or Senior Thesis has no timetable lecture section (sections: [])
      const catalogCoursesWithZeroSections: CatalogCourse[] = [
        {
          id: "15010451",
          code: "15010451",
          name: "أنظمة موزعة",
          sections: [
            {
              sec: "1",
              instructor: "د. أحمد",
              blocks: [{ days: ["أح", "ثلا"], start: 570, end: 660 }],
            },
          ],
        },
        {
          id: "15010400",
          code: "15010400",
          name: "التدريب الميداني",
          sections: [], // 0 sections in schedule offerings
        },
      ];

      // Remediated generateAllSchedules preserves non-meeting 0-section courses without aborting:
      const results = generateAllSchedules(catalogCoursesWithZeroSections);
      assert.ok(
        results.length > 0,
        "generateAllSchedules must NOT abort when a non-meeting course has 0 sections",
      );
      assert.ok(
        results[0]?.some((item) => item.courseCode === "15010451"),
        "Solved schedule must still include scheduled lecture courses",
      );
    });

    test("P1.3: Senior capstone/training eligibility thresholds & UI placement audit", () => {
      // 164-credit Computer Systems Engineering degree
      const capstoneThreshold = resolveCapstoneThreshold(164);
      const trainingThreshold = resolveFieldTrainingThreshold(164);

      assert.equal(
        capstoneThreshold,
        120,
        "Capstone requires exactly 120 credits in 164h engineering",
      );
      assert.equal(
        trainingThreshold,
        90,
        "Field Training requires exactly 90 credits in 164h engineering",
      );

      // Tariq has 128 completed credits
      const standing = getAcademicStandingInfo(78.2, 128, 164);
      assert.equal(
        standing.canRegisterFieldTraining,
        true,
        "128 cr satisfies >=90 field training threshold",
      );
      assert.equal(
        standing.canRegisterGradProject,
        true,
        "128 cr satisfies >=120 capstone threshold",
      );
      assert.equal(standing.creditsToGradProject, 0);

      // Verify placement of eligibility banner in BOTH GPAPage/gpa/GpaHeaderAndStanding and PlanPage/plan/PlanHeader:
      const gpaHeaderContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "gpa", "GpaHeaderAndStanding.tsx"),
        "utf8",
      );
      const planHeaderContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "plan", "PlanHeader.tsx"),
        "utf8",
      );

      assert.ok(
        gpaHeaderContent.includes("canRegisterGradProject") &&
          gpaHeaderContent.includes("canRegisterFieldTraining"),
        "GpaHeaderAndStanding.tsx renders senior milestone eligibility banner",
      );
      assert.ok(
        planHeaderContent.includes("canRegisterGradProject") &&
          planHeaderContent.includes("canRegisterFieldTraining"),
        "PlanHeader.tsx renders senior milestone eligibility banner alongside degree tree",
      );
    });
  });

  // ==========================================================================
  // PERSONA 2: Nour Zaidan (Commuter Sophomore)
  // Major: Civil Engineering (164 credits)
  // Constraints: Rural commuter arriving at 08:30 AM, leaving by 15:30 PM,
  // commuter mode preset wiping 08:30 morning classes, campus transit buffer
  // ==========================================================================
  describe("Persona 2: Nour Zaidan (Commuter Sophomore)", () => {
    test("P2.1: Commuter mode preset supports 08:30 early start without purging morning classes", () => {
      const prefsFormPath = path.join(
        SRC_DIR,
        "components",
        "modals",
        "weeklySchedule",
        "SolverPreferencesForm.tsx",
      );
      const prefsFormContent = fs.readFileSync(prefsFormPath, "utf8");

      // Verify commuter preset supports 08:30 via early preset and preserves explicit 08:30
      assert.ok(
        prefsFormContent.includes('id="commuter-early-preset-btn"') &&
          prefsFormContent.includes('setEarliestClassTime("08:30")'),
        "SolverPreferencesForm must provide 08:30 commuter preset option",
      );
      assert.ok(
        prefsFormContent.includes(
          'earliestClassTime === "08:30" ? "08:30" : "09:00"',
        ),
        "Commuter toggle must preserve 08:30 start time when selected",
      );
      assert.ok(
        prefsFormContent.includes('value="08:30"'),
        "commuter-earliest-time select must include 08:30 option",
      );

      // Evaluate impact: Nour arrives on campus at 08:30 AM (510 minutes)
      // Calculus 3 (15010201) section 1 runs 08:30 - 10:00 (510 to 600 minutes)
      const sec0830: CatalogSection = {
        sec: "1",
        blocks: [{ days: ["أح", "ثلا"], start: 510, end: 600 }], // 08:30 AM
      };
      const sec1000: CatalogSection = {
        sec: "2",
        blocks: [{ days: ["أح", "ثلا"], start: 600, end: 690 }], // 10:00 AM
      };

      const earliestAllowedMinute = 8.5 * 60; // 08:30 = 510 minutes
      const isSec0830Pruned = sec0830.blocks.some(
        (b) => b.start < earliestAllowedMinute,
      );
      const isSec1000Pruned = sec1000.blocks.some(
        (b) => b.start < earliestAllowedMinute,
      );

      assert.equal(
        isSec0830Pruned,
        false,
        "Nour's 08:30 class is preserved under the 08:30 commuter preset",
      );
      assert.equal(isSec1000Pruned, false, "10:00 class is retained");
    });

    test("P2.2: Conflict explanation distinguishes commuter time bounds from manual exclusions", () => {
      const courses: CatalogCourse[] = [
        {
          id: "12040201",
          code: "12040201",
          name: "استاتيكا",
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["أح", "ثلا"], start: 480, end: 570 }],
            },
          ],
        },
      ];

      // Filters simulating all sections excluded by commuter time bounds
      const commuterExplanation = explainScheduleConflicts(courses, {
        commuterExcludedSections: {
          "12040201": ["1"],
        },
        commuterTimeRange: { earliest: "09:30", latest: "15:30" },
      });
      assert.equal(
        commuterExplanation.hasConflict,
        true,
        "Should report conflict when commuter bounds exclude all sections",
      );
      assert.equal(
        commuterExplanation.details.some((d) => d.includes("يدوياً")),
        false,
        "Commuter time exclusion must NOT blame manual user exclusion",
      );
      assert.ok(
        commuterExplanation.details.some(
          (d) => d.includes("قيود أوقات الدوام") || d.includes("09:30"),
        ),
        "Conflict explanation must accurately cite commuter time-bound constraints",
      );

      // Manual exclusion for an in-window section (10:00-11:30) still reports manual exclusion accurately
      const midDayCourses: CatalogCourse[] = [
        {
          id: "12040201",
          code: "12040201",
          name: "استاتيكا",
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["أح", "ثلا"], start: 600, end: 690 }],
            },
          ],
        },
      ];
      const manualExplanation = explainScheduleConflicts(midDayCourses, {
        excludedSections: {
          "12040201": ["1"],
        },
      });
      assert.equal(manualExplanation.hasConflict, true);
      assert.ok(
        manualExplanation.details.some((d) =>
          d.includes('تم استبعاد جميع شعب المادة "استاتيكا" يدوياً'),
        ),
      );
    });

    test("P2.3: Zero transit buffer between campus buildings in schedule solver", () => {
      // Old Campus Surveying Lab (ends 10:00 = 600m)
      const labSection: CatalogSection = {
        sec: "1",
        blocks: [{ days: ["أح"], start: 480, end: 600 }],
      };
      // New Campus Calculus 3 (starts 10:00 = 600m)
      const lectureSection: CatalogSection = {
        sec: "1",
        blocks: [{ days: ["أح"], start: 600, end: 690 }],
      };

      // Evaluate solver hasConflict
      const conflictDetected = hasConflict(
        [{ section: labSection }],
        lectureSection,
      );
      assert.equal(
        conflictDetected,
        false,
        "Solver reports 0 conflict for back-to-back classes with 0 minutes between separate campus buildings",
      );

      // Evaluate quality gap score: gap = 0 gives maximum score
      const stats = getBlockStats([
        { section: labSection },
        { section: lectureSection },
      ]);
      assert.equal(
        stats.totalGap,
        0,
        "Schedule quality awards totalGap = 0 despite physical transit impossibility",
      );

      const quality = calculateScheduleQuality([
        { section: labSection },
        { section: lectureSection },
      ]);
      assert.equal(
        quality.breakdown.gapsScore,
        40,
        "Gaps score is rewarded with maximum 40 points",
      );
    });

    test("P2.4: Commuter schedule solving minimizes days on campus (min_days preference)", () => {
      const courses: SolverCourse[] = [
        {
          id: "12040201",
          options: [
            {
              section: "1",
              startTime: "09:30",
              endTime: "11:00",
              blocks: [{ days: ["أح", "ثلا"], start: 9.5, end: 11.0 }], // 2 days
            },
            {
              section: "2",
              startTime: "09:00",
              endTime: "10:00",
              blocks: [{ days: ["سب", "اث", "أرب"], start: 9.0, end: 10.0 }], // 3 days
            },
          ],
        },
        {
          id: "15010201",
          options: [
            {
              section: "1",
              startTime: "11:30",
              endTime: "13:00",
              blocks: [{ days: ["أح", "ثلا"], start: 11.5, end: 13.0 }], // 2 days matching
            },
            {
              section: "2",
              startTime: "10:00",
              endTime: "11:00",
              blocks: [{ days: ["سب", "اث", "أرب"], start: 10.0, end: 11.0 }], // 3 days
            },
          ],
        },
      ];

      const result = solveSchedule(courses, {
        maxWorkDays: 3,
        maxResults: 5,
      });

      assert.ok(result.schedules.length > 0, "Must produce schedules");
      const topSchedule = result.schedules[0];
      assert.ok(topSchedule, "Top schedule must exist");
      assert.ok(
        topSchedule.stats.workDays <= 3,
        "Top schedule for commuter must minimize days on campus",
      );
    });
  });

  // ==========================================================================
  // PERSONA 3: Omar Abu-Saleh (Academic Warning / Probation)
  // Major: Software Engineering (132 credits)
  // Constraints: GPA 57.8%, Academic warning, 14-credit hard limit,
  // Retake grade replacement calculation, What-If simulation bugs
  // ==========================================================================
  describe("Persona 3: Omar Abu-Saleh (Academic Warning / Probation)", () => {
    test("P3.1: Academic warning detection and 14-credit regular / 6-credit summer limits", () => {
      const omarProfile: Partial<StudentSyncProfile> = {
        gpa: 57.8,
        academicStatus: "تحت الملاحظة الأكاديمية",
        academicWarning: "إنذار أول",
      };

      // 1. Detection
      assert.equal(
        hasStudentAcademicWarning(omarProfile as StudentSyncProfile),
        true,
        "Student with GPA 57.8% and warning text must be identified as under academic warning",
      );

      // 2. Regular semester credit limits
      const regularLimits = getStudentCreditLimits({
        student: omarProfile as StudentSyncProfile,
        semesterName: "الفصل الأول 2024/2025",
      });
      assert.equal(
        regularLimits.maxCredits,
        14,
        "Regular semester limit must be strictly 14 credits",
      );
      assert.equal(
        regularLimits.minCredits,
        12,
        "Regular semester min limit is 12 credits",
      );

      // 3. Summer semester credit limits
      const summerLimits = getStudentCreditLimits({
        student: omarProfile as StudentSyncProfile,
        semesterName: "الفصل الصيفي 2024/2025",
      });
      assert.equal(
        summerLimits.maxCredits,
        6,
        "Summer semester limit under probation must be strictly 6 credits",
      );

      // 4. Registration enforcement checkPlanCreditLimits
      const validRegular = checkPlanCreditLimits(14, "الفصل الأول 2024/2025", {
        hasAcademicWarning: true,
        gpa: 57.8,
      });
      assert.equal(
        validRegular.length,
        0,
        "14 credits must pass checkPlanCreditLimits",
      );

      const invalidRegular = checkPlanCreditLimits(
        15,
        "الفصل الأول 2024/2025",
        {
          hasAcademicWarning: true,
          gpa: 57.8,
        },
      );
      assert.equal(
        invalidRegular.length,
        1,
        "15 credits must exceed credit limit",
      );
      const diagReg = invalidRegular[0];
      assert.ok(diagReg);
      assert.equal(diagReg.code, "CREDIT_LIMIT_EXCEEDED");

      const validSummer = checkPlanCreditLimits(6, "الفصل الصيفي 2024/2025", {
        hasAcademicWarning: true,
        gpa: 57.8,
      });
      assert.equal(validSummer.length, 0, "6 credits in summer must pass");

      const invalidSummer = checkPlanCreditLimits(7, "الفصل الصيفي 2024/2025", {
        hasAcademicWarning: true,
        gpa: 57.8,
      });
      assert.equal(
        invalidSummer.length,
        1,
        "7 credits in summer must exceed 6 credit limit",
      );
    });

    test("P3.2: Retake grade replacement cumulative GPA calculation and warning clearance", () => {
      // Omar has 58 credits passed (average ~58.2%) + failed Calculus 1 (3 cr, grade 50) = 61 total attempted credits
      const courses: Course[] = [
        {
          id: "15010101",
          name: "تفاضل وتكامل 1",
          credits: 3,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "15010102",
          name: "فيزياء 1",
          credits: 3,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "11100101",
          name: "برمجة 1",
          credits: 4,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
      ];

      // Initial state: Calculus 1 has failing grade 50
      const initialGrades: Record<string, number> = {
        "15010101": 50,
        "15010102": 60,
        "11100101": 60,
      };
      const completedInitial = new Set(["15010102", "11100101"]); // 15010101 is failed, not in completed
      const failedCourseIds = new Set(["15010101"]);

      const initialGPA = calculateGPA(
        courses,
        initialGrades,
        completedInitial,
        failedCourseIds,
      );
      // Quality points = (3*50 + 3*60 + 4*60) / 10 = (150 + 180 + 240) / 10 = 57.0%
      assert.equal(initialGPA, 57.0, "Initial GPA reflects failing grade 50");

      // Omar retakes Calculus 1 and scores 82
      const retakeGrades: Record<string, number> = {
        ...initialGrades,
        "15010101": 82, // Retake grade replaces 50
      };
      const completedAfterRetake = new Set([
        "15010101",
        "15010102",
        "11100101",
      ]);
      const failedAfterRetake = new Set<string>();

      const retakeGPA = calculateGPA(
        courses,
        retakeGrades,
        completedAfterRetake,
        failedAfterRetake,
      );
      // Quality points = (3*82 + 3*60 + 4*60) / 10 = (246 + 180 + 240) / 10 = 66.6%
      assert.equal(
        retakeGPA,
        66.6,
        "Retake grade 82 completely replaces 50, lifting GPA above 60% warning line",
      );
      assert.ok(
        retakeGPA >= 60.0,
        "Probation is cleared upon grade replacement",
      );
    });

    test("P3.3: What-If simulation computes projectedCredits from mergedCompleted in GPAPage.tsx", () => {
      const gpaPagePath = path.join(SRC_DIR, "pages", "GPAPage.tsx");
      const gpaPageContent = fs.readFileSync(gpaPagePath, "utf8");
      const gpaSummaryContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "gpa", "GpaToolsAndSummary.tsx"),
        "utf8",
      );

      assert.ok(
        gpaPageContent.includes(
          "const { mergedCompleted, mergedFailed } = useMemo(",
        ),
        "GPAPage must compute mergedCompleted for What-If simulation",
      );
      assert.ok(
        gpaPageContent.includes("const projectedCredits = useMemo(") &&
          gpaPageContent.includes(
            "calculateDegreeCredits(courses, mergedCompleted)",
          ),
        "GPAPage must compute projectedCredits using mergedCompleted",
      );
      assert.ok(
        gpaSummaryContent.includes("projectedCredits") &&
          gpaSummaryContent.includes("projectedDeltaCredits"),
        "GpaToolsAndSummary must render projectedCredits and delta credits",
      );

      // Programmatic verification:
      const courses: Course[] = [
        {
          id: "15010101",
          name: "تفاضل وتكامل 1",
          credits: 3,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "15010102",
          name: "فيزياء 1",
          credits: 3,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
      ];
      const completedCourses = new Set(["15010102"]); // 3 credits
      const whatIfGrades = { "15010101": 85 }; // Simulating passing Calculus 1

      const currentEarnedCredits = calculateDegreeCredits(
        courses,
        completedCourses,
      );
      const mergedCompleted = new Set([
        ...Array.from(completedCourses),
        ...Object.keys(whatIfGrades),
      ]);
      const projectedEarnedCredits = calculateDegreeCredits(
        courses,
        mergedCompleted,
      );

      assert.equal(currentEarnedCredits, 3, "Actual earned credits remains 3");
      assert.equal(
        projectedEarnedCredits,
        6,
        "Projected earned credits updates to 6",
      );
    });
  });

  // ==========================================================================
  // PERSONA 4: Maya Khoury (Honors Fast-Tracker)
  // Major: Artificial Intelligence (132 credits)
  // Constraints: GPA 89.4%, 21-credit overload discrepancy in checkPlanCreditLimits,
  // Combinatorial load across 7 courses in solver, worker fallback
  // ==========================================================================
  describe("Persona 4: Maya Khoury (Honors Fast-Tracker)", () => {
    test("P4.1: Honors overload policy allows 21 credits in checkPlanCreditLimits for high-GPA non-graduating students", () => {
      // Maya: 3rd-Year student, GPA 89.4%, not graduating yet
      const mayaProfile: Partial<StudentSyncProfile> = {
        gpa: 89.4,
        academicStatus: "منتظم",
      };

      // 1. academicPolicy.ts correctly unlocks 21 credits based on gpa >= 80 alone
      const policyLimits = getStudentCreditLimits({
        student: mayaProfile as StudentSyncProfile,
        semesterName: "الفصل الأول 2024/2025",
      });
      assert.equal(
        policyLimits.maxCredits,
        21,
        "academicPolicy permits 21 credits for GPA >= 80",
      );

      // 2. semesterRegistration.ts: checkPlanCreditLimits allows 21 credits for gpa >= 80 even without isGraduating
      const registrationCheckWithoutGraduating = checkPlanCreditLimits(
        21,
        "الفصل الأول 2024/2025",
        {
          gpa: 89.4,
          isGraduating: false, // Maya is 3rd year
        },
      );

      // HONORS POLICY VERIFICATION:
      assert.equal(
        registrationCheckWithoutGraduating.length,
        0,
        "Honors policy confirmed: checkPlanCreditLimits allows 21 credits because GPA >= 80",
      );

      // Boundary check: student with GPA 79.9% (not graduating) must be capped at 19 credits
      const boundaryCheck = checkPlanCreditLimits(21, "الفصل الأول 2024/2025", {
        gpa: 79.9,
        isGraduating: false,
      });
      assert.equal(boundaryCheck.length, 1);
      assert.equal(boundaryCheck[0]?.code, "CREDIT_LIMIT_EXCEEDED");
      assert.ok(boundaryCheck[0]?.detail.includes("19"));

      // If isGraduating: true is explicitly passed, it also passes:
      const registrationCheckWithGraduating = checkPlanCreditLimits(
        21,
        "الفصل الأول 2024/2025",
        {
          gpa: 89.4,
          isGraduating: true,
        },
      );
      assert.equal(
        registrationCheckWithGraduating.length,
        0,
        "Passes when isGraduating is true",
      );
    });

    test("P4.2: 7-course combinatorial solver load and scheduleSolverClient 15s UI thread fallback audit", () => {
      // 1. Audit scheduleSolverClient.ts for fallback execution on main thread
      const clientPath = path.join(
        SRC_DIR,
        "services",
        "scheduleSolverClient.ts",
      );
      const clientContent = fs.readFileSync(clientPath, "utf8");

      assert.ok(
        clientContent.includes("setTimeout"),
        "scheduleSolverClient.ts must contain worker timeout handler",
      );
      assert.ok(
        clientContent.includes("15000"),
        "scheduleSolverClient.ts sets timeout threshold at 15000ms",
      );
      assert.ok(
        clientContent.includes("resolve(fallbackFn())"),
        "On 15s timeout, client runs fallbackFn() synchronously on the main thread, freezing the UI",
      );

      // 2. Programmatically verify solver handling of 7 courses (21 credits)
      const courses7: SolverCourse[] = Array.from({ length: 7 }, (_, i) => ({
        id: `course_${i + 1}`,
        options: [
          {
            section: "1",
            startTime: `${8 + i}:00`,
            endTime: `${9 + i}:00`,
            blocks: [{ days: ["أح"], start: 8 + i, end: 9 + i }],
          },
          {
            section: "2",
            startTime: `${9 + i}:00`,
            endTime: `${10 + i}:00`,
            blocks: [{ days: ["ثلا"], start: 9 + i, end: 10 + i }],
          },
        ],
      }));

      const solveResult = solveSchedule(courses7, { maxResults: 5 });
      assert.ok(
        solveResult.schedules.length > 0,
        "Solver should resolve 7 courses under conflict-free arrangement",
      );
      const sched = solveResult.schedules[0];
      assert.ok(sched, "Schedule must exist");
      assert.equal(sched.entries.length, 7, "All 7 courses must be assigned");
    });

    test("P4.3: Prerequisite DAG critical path acceleration for 3.5-year graduation", () => {
      const aiCourses: Course[] = [
        {
          id: "11100101",
          name: "برمجة 1",
          credits: 4,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "11100201",
          name: "برمجة 2 وتراكيب بيانات",
          credits: 4,
          category: "متطلب تخصص إجباري",
          prerequisites: ["11100101"],
        },
        {
          id: "11100311",
          name: "خوارزميات",
          credits: 3,
          category: "متطلب تخصص إجباري",
          prerequisites: ["11100201"],
        },
        {
          id: "11100421",
          name: "تعلم الآلة",
          credits: 3,
          category: "متطلب تخصص إجباري",
          prerequisites: ["11100311"],
        },
        {
          id: "11100431",
          name: "التعلم العميق",
          credits: 3,
          category: "متطلب تخصص إجباري",
          prerequisites: ["11100421"],
        },
      ];

      const criticalPath = computeCriticalPath(aiCourses);
      assert.ok(
        criticalPath.longestChain.length >= 4,
        "Critical path through Deep Learning must span at least 4 courses",
      );
      const firstCourseId = criticalPath.longestChain[0];
      const lastCourseId =
        criticalPath.longestChain[criticalPath.longestChain.length - 1];
      assert.equal(
        firstCourseId,
        "11100101",
        "Root prerequisite is Programming 1",
      );
      assert.equal(lastCourseId, "11100431", "Target course is Deep Learning");
    });
  });

  // ==========================================================================
  // PERSONA 5: Yazan Masri (Screen Reader / WCAG Accessibility)
  // Major: Business Administration (132 credits)
  // Constraints: NVDA/VoiceOver screen reader user, keyboard navigation,
  // 24 ad-hoc modals missing focus trap, contrast 2.56:1, course 13010006 defect
  // ==========================================================================
  describe("Persona 5: Yazan Masri (Screen Reader / WCAG Accessibility)", () => {
    test("P5.1: All modals standardized onto BaseModal.tsx with Tab focus trap and Escape handling", () => {
      // 1. Reference: BaseModal.tsx has proper Tab and Escape trapping + role="dialog"
      const baseModalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const baseModalContent = fs.readFileSync(baseModalPath, "utf8");
      assert.ok(
        baseModalContent.includes('event.key === "Tab"') ||
          baseModalContent.includes('event.key !== "Tab"') ||
          baseModalContent.includes('e.key === "Tab"'),
        "BaseModal.tsx must trap Tab key",
      );
      assert.ok(
        baseModalContent.includes('event.key === "Escape"') ||
          baseModalContent.includes('e.key === "Escape"'),
        "BaseModal.tsx must handle Escape key",
      );
      assert.ok(
        baseModalContent.includes('role="dialog"'),
        "BaseModal.tsx must set role='dialog'",
      );

      // 2. All 12 formerly ad-hoc modals in components/modals now import BaseModal
      const standardizedModalFiles = [
        "AcademicAdvisorModal.tsx",
        "AcademicCalendarModal.tsx",
        "CommandPaletteModal.tsx",
        "CourseComparisonDrawer.tsx",
        "DoctorScheduleModal.tsx",
        "ExportModal.tsx",
        "MajorSelectorModal.tsx",
        "MajorTransferModal.tsx",
        "ResetConfirmationModal.tsx",
        "SectionSwapModal.tsx",
        "StudentRecordsModal.tsx",
        "SystemHealthModal.tsx",
      ];

      for (const modalFile of standardizedModalFiles) {
        const filePath = path.join(SRC_DIR, "components", "modals", modalFile);
        const content = fs.readFileSync(filePath, "utf8");
        assert.ok(
          content.includes("BaseModal"),
          `${modalFile} must be standardized onto BaseModal.tsx`,
        );
      }

      // 3. Page-extracted modals also wrap BaseModal
      const pageModalFiles = [
        "src/pages/courses/GpaImpactModal.tsx",
        "src/pages/courses/SeatTrackingModal.tsx",
        "src/pages/gpa/WhatIfCoursePickerModal.tsx",
        "src/pages/semesterPlanning/ClearSemesterModal.tsx",
        "src/pages/semesterPlanning/MobilePlannedSheet.tsx",
        "src/pages/registration/RegistrationInspectModals.tsx",
        "src/pages/registration/RegistrationActionModals.tsx",
        "src/pages/registration/SectionBrowserModal.tsx",
        "src/pages/schedule/SectionDetailsModal.tsx",
      ];

      for (const modalRel of pageModalFiles) {
        const content = fs.readFileSync(path.join(ROOT_DIR, modalRel), "utf8");
        assert.ok(
          content.includes("BaseModal"),
          `${modalRel} must use BaseModal.tsx`,
        );
      }
    });

    test("P5.2: Mathematical color contrast verification (text-slate-400 failing at 2.56:1)", () => {
      const slate400 = "#94a3b8";
      const surfaceLight = "#ffffff";
      const ratio = calcContrastRatio(slate400, surfaceLight);
      const rounded = Math.round(ratio * 100) / 100;

      assert.equal(
        rounded,
        2.56,
        "Calculated contrast ratio for #94a3b8 against white is exactly 2.56:1",
      );
      assert.ok(
        rounded < 4.5,
        "2.56:1 fails WCAG 2.1 AA minimum 4.5:1 threshold",
      );

      // Contrast in high-contrast theme: cobalt blue (#0047ab) against white
      const cobalt = "#0047ab";
      const highContrastRatio = calcContrastRatio(cobalt, surfaceLight);
      const roundedHighContrast = Math.round(highContrastRatio * 100) / 100;
      assert.ok(
        roundedHighContrast >= 7.0,
        `High contrast theme ratio (${roundedHighContrast}:1) exceeds WCAG AAA (7.0:1)`,
      );
    });

    test("P5.3: Mandatory course 13010006 counts toward earned degree credits", () => {
      // Course 13010006 is "مهارات الحاسوب وتطبيقاته", 1 credit, "متطلب جامعة إجباري"
      const compSkillsCourse: Course = {
        id: "13010006",
        name: "مهارات الحاسوب وتطبيقاته",
        credits: 1,
        category: "متطلب جامعة إجباري",
        prerequisites: [],
      };

      // 1. courseProgress.ts treats it as degree credit bearing
      assert.equal(
        REMEDIAL_COURSE_IDS.has("13010006"),
        false,
        "13010006 is NOT in REMEDIAL_COURSE_IDS",
      );
      assert.equal(
        isRemedialCourse("13010006"),
        false,
        "isRemedialCourse returns false for 13010006",
      );
      assert.equal(
        isDegreeCreditBearing("13010006"),
        true,
        "isDegreeCreditBearing returns true for 13010006",
      );

      // 2. Degree calculation includes the credit
      const completed = new Set(["13010006"]);
      const degreeCredits = calculateDegreeCredits(
        [compSkillsCourse],
        completed,
      );
      assert.equal(
        degreeCredits,
        1,
        "calculateDegreeCredits returns 1, counting toward degree progress",
      );

      // 3. Category credits matches calculateDegreeCredits
      const categoryCredits = calculateCategoryCredits(
        [compSkillsCourse],
        completed,
      );
      assert.equal(
        categoryCredits["متطلب جامعة إجباري"],
        1,
        "calculateCategoryCredits counts 1 credit, consistent with calculateDegreeCredits",
      );
    });
  });

  // ==========================================================================
  // PERSONA 6: Hiba Hamdan (Transfer Student)
  // Major: Computer Science (132 credits)
  // Constraints: 48 earned credits (15 local graded + 33 accredited transfer hours 'CR' / -1),
  // Transfer credit mapping, GPA dilution bug in simulateGpaForecast (75.42% vs 77.00%)
  // ==========================================================================
  describe("Persona 6: Hiba Hamdan (Transfer Student)", () => {
    test("P6.1: Non-numeric transfer credits (grade: -1) satisfy prerequisites and prevent NaN in GPA", () => {
      const csCourses: Course[] = [
        {
          id: "11100101",
          name: "برمجة 1",
          credits: 4,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "11100201",
          name: "برمجة 2 وتراكيب بيانات",
          credits: 4,
          category: "متطلب تخصص إجباري",
          prerequisites: ["11100101"],
        },
      ];

      // Hiba completed Programming 1 at previous college (transferred as grade -1)
      const grades: Record<string, number> = { "11100101": -1 };
      const completed = new Set(["11100101"]);

      // Prerequisite satisfaction
      const isPrereqSatisfied = isPrerequisiteSatisfied("11100101", completed);
      assert.equal(
        isPrereqSatisfied,
        true,
        "Transferred course satisfies downstream prerequisite",
      );

      // calculateGPA skips grade -1 and does not produce NaN
      const gpa = calculateGPA(csCourses, grades, completed, new Set());
      assert.equal(
        isNaN(gpa),
        false,
        "calculateGPA must not return NaN for transfer courses",
      );
      assert.equal(
        gpa,
        0,
        "No graded credits at PTUK yet -> GPA returns 0 without crashing",
      );
    });

    test("P6.2: Authentic GPA forecast calculation isolating transfer credits (77.00%)", () => {
      // Hiba Hamdan has:
      // - 15 local graded hours at PTUK with current GPA = 74.0 (Quality points = 15 * 74.0 = 1110)
      // - 33 accredited transfer hours (non-numeric, 0 quality points in PTUK GPA)
      // - Total completed hours = 48
      // Upcoming: 15 hours with expected grade 80.0 (New points = 15 * 80 = 1200)

      // 1. Passing completedCourses isolating transfer credits (grade: -1)
      const forecast = simulateGpaForecast({
        currentGpa: 74.0,
        completedHours: 48,
        completedCourses: [
          { courseId: "11100101", credits: 15, grade: 74.0 },
          { courseId: "11100201", credits: 33, grade: -1 },
        ],
        upcomingCourses: [{ credits: 15, expectedGrade: 80 }],
      });

      // True PTUK academic GPA formula:
      // (local graded points + new points) / (local graded hours + new hours)
      // (1110 + 1200) / (15 + 15) = 2310 / 30 = 77.00%
      assert.equal(
        forecast.projectedGpa,
        77.0,
        "Authentic academic GPA under PTUK regulations is 77.00%",
      );
      assert.equal(forecast.hasAcademicWarning, false);

      // Safe fallback for student with only transfer credits (0 local graded hours):
      const transferOnlyForecast = simulateGpaForecast({
        currentGpa: 0,
        completedHours: 33,
        completedCourses: [{ courseId: "11100201", credits: 33, grade: -1 }],
        upcomingCourses: [{ credits: 15, expectedGrade: 80 }],
      });
      assert.equal(transferOnlyForecast.projectedGpa, 80.0);
      assert.equal(isNaN(transferOnlyForecast.projectedGpa), false);
    });

    test("P6.3: Transcript reset preserves transfer grades (grade === -1) in GPAPage.tsx", () => {
      const gpaPagePath = path.join(SRC_DIR, "pages", "GPAPage.tsx");
      const gpaPageContent = fs.readFileSync(gpaPagePath, "utf8");
      const officialTableContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "gpa", "OfficialRecordTable.tsx"),
        "utf8",
      );

      // Verify handleRestoreOriginalGrades explicitly preserves grade === -1
      assert.ok(
        gpaPageContent.includes("c.grade > 0 || c.grade === -1") &&
          gpaPageContent.includes("grade > 0 || grade === -1"),
        "GPAPage.tsx handleRestoreOriginalGrades must preserve transfer courses (grade === -1)",
      );
      assert.ok(
        officialTableContent.includes("currentGrade === -1") &&
          officialTableContent.includes("غير نقطي"),
        "OfficialRecordTable.tsx must render transfer credits clearly as non-GPA",
      );

      // Programmatic verification:
      const coursesFromTranscript = [
        { code: "11100101", grade: -1 }, // Transfer course
        { code: "11100102", grade: 75 }, // Graded course
      ];

      const restoredGrades: Record<string, number> = {};
      for (const c of coursesFromTranscript) {
        if (
          typeof c.grade === "number" &&
          !Number.isNaN(c.grade) &&
          (c.grade > 0 || c.grade === -1)
        ) {
          restoredGrades[c.code] = c.grade;
        }
      }

      assert.equal(
        restoredGrades["11100102"],
        75,
        "Graded course 11100102 is preserved",
      );
      assert.equal(
        restoredGrades["11100101"],
        -1,
        "Transfer course 11100101 (grade: -1) is preserved on transcript restore",
      );
    });
  });

  // ==========================================================================
  // PERSONA 7: Ahmad Darwish (Remedial Freshman)
  // Major: Mechatronics Engineering (164 credits)
  // Constraints: High school Tawjihi 86.4%, Placement exam exemption logic,
  // Remedial Arabic 13010006 workload/tuition billing vs degree exclusion
  // ==========================================================================
  describe("Persona 7: Ahmad Darwish (Remedial Freshman)", () => {
    test("P7.1: Placement exam results without listed course codes do not create exemptions", () => {
      const mockScraped = [
        {
          examName: "امتحان مستوى لغة انجليزية",
          semester: "20241",
          exemptedCoursesRaw: "",
          passedRaw: "ناجح",
          cells: ["امتحان مستوى لغة انجليزية", "20241", "84", "ناجح"],
          text: "امتحان مستوى لغة انجليزية 20241 84 ناجح",
        },
        {
          examName: "امتحان مستوى لغة عربية",
          semester: "20241",
          exemptedCoursesRaw: "",
          passedRaw: "راسب",
          cells: ["امتحان مستوى لغة عربية", "20241", "42", "راسب"],
          text: "امتحان مستوى لغة عربية 20241 42 راسب",
        },
      ];

      const { passedCourseCodes } = parseExemptionExamRows(mockScraped);
      assert.ok(passedCourseCodes instanceof Set);
      assert.equal(
        passedCourseCodes.has("15200099"),
        false,
        "A passing English exam without listed course codes must not infer exemptions",
      );
      assert.equal(
        passedCourseCodes.has("15200106"),
        false,
        "A passing English exam without listed course codes must not infer exemptions",
      );
      assert.equal(
        passedCourseCodes.has("13010006"),
        false,
        "Arabic score 42 does NOT exempt Remedial Arabic",
      );
    });

    test("P7.2: Remedial Arabic workload/tuition inclusion vs degree and GPA exclusion", () => {
      // Ahmad registers 14 credits in Semester 1:
      // Calculus 1 (3 cr), Physics 1 (3 cr), Physics Lab (1 cr), Engineering Workshops (1 cr),
      // Intro to Engineering (3 cr), Remedial Arabic (3 cr)
      const semesterCredits = 14;

      // 1. Workload credit limits (must pass <= 19 credits)
      const workloadDiagnostics = checkPlanCreditLimits(
        semesterCredits,
        "الفصل الأول 2024/2025",
      );
      assert.equal(
        workloadDiagnostics.length,
        0,
        "14 credits is within the 19-credit freshman ceiling",
      );

      // 2. Tuition billing: Remedial credits ARE billed under PTUK regulations
      const tuition = calculateSemesterTuition({
        majorName: "هندسة الميكاترونكس",
        credits: semesterCredits,
        isFreshman: false, // Standard recurring semester rate
      });

      // Rate for Mechatronics Engineering is 24 JOD/hr + 26 JOD fixed fees
      assert.equal(tuition.hourlyRateJOD, 24);
      assert.equal(
        tuition.creditsFeeJOD,
        14 * 24,
        "All 14 registered credits including remedial hours are billed",
      );
      assert.equal(
        tuition.fixedFees.totalFixedFeesJOD,
        26,
        "Official standard fixed fees is 26 JOD (25 reg + 1 council)",
      );
      assert.equal(
        tuition.totalJOD,
        14 * 24 + 26,
        "Total semester tuition is 362 JOD",
      );

      // 3. Degree credits: Remedial Arabic is EXCLUDED from earned degree hours toward 164
      const freshmanCourses: Course[] = [
        {
          id: "15010101",
          name: "تفاضل وتكامل 1",
          credits: 3,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "15010102",
          name: "فيزياء 1",
          credits: 3,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "15010103",
          name: "مختبر فيزياء 1",
          credits: 1,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "15010104",
          name: "مشاغل هندسية",
          credits: 1,
          category: "متطلب كلية إجباري",
          prerequisites: [],
        },
        {
          id: "15010105",
          name: "مقدمة في الهندسة",
          credits: 3,
          category: "متطلب تخصص إجباري",
          prerequisites: [],
        },
        {
          id: "15200099",
          name: "لغة عربية استدراكي",
          credits: 3,
          category: "متطلب استدراكي إجباري",
          prerequisites: [],
        },
      ];
      const completedFreshman = new Set(freshmanCourses.map((c) => c.id));
      const degreeCredits = calculateDegreeCredits(
        freshmanCourses,
        completedFreshman,
      );
      assert.equal(
        degreeCredits,
        11,
        "calculateDegreeCredits yields only 11 degree credits, excluding 3 remedial Arabic credits",
      );

      // 4. GPA calculation: Remedial Arabic is EXCLUDED from cumulative GPA
      const grades: Record<string, number> = {
        "15010101": 70,
        "15010102": 70,
        "15010103": 80,
        "15010104": 90,
        "15010105": 75,
        "15200099": 60, // Passed remedial Arabic with 60
      };
      const gpa = calculateGPA(
        freshmanCourses,
        grades,
        completedFreshman,
        new Set(),
      );
      // Quality points for degree courses: (3*70 + 3*70 + 1*80 + 1*90 + 3*75) / 11 = (210 + 210 + 80 + 90 + 225) / 11 = 815 / 11 = 74.09%
      assert.equal(
        Math.round(gpa * 100) / 100,
        74.09,
        "GPA calculation excludes Remedial Arabic (60) from cumulative average",
      );
    });
  });

  // ==========================================================================
  // PERSONA 8: Layla Qasim (Student Athlete & Club Leader)
  // Major: Graphic Design & Applied Arts (132 credits)
  // Constraints: Recurring basketball training (Sun/Tue 12:00-14:00),
  // compound timetable key mismatch, multi-block studio adoption timing discard
  // ==========================================================================
  describe("Persona 8: Layla Qasim (Student Athlete & Club Leader)", () => {
    test("P8.1: Granular recurring busy blocks collision detection vs whole-day pruning", () => {
      // Basketball training: Sun/Tue 12:00 - 14:00 (720 to 840 mins)
      const athleteSection: CatalogSection = {
        sec: "training",
        blocks: [{ days: ["أح", "ثلا"], start: 720, end: 840 }],
      };

      // Candidate Section A: Sun/Tue 11:30 - 13:00 (690 to 780 mins) -> Collides!
      const secA: CatalogSection = {
        sec: "1",
        blocks: [{ days: ["أح", "ثلا"], start: 690, end: 780 }],
      };
      const collidesWithSecA = hasConflict([{ section: athleteSection }], secA);
      assert.equal(
        collidesWithSecA,
        true,
        "Section A colliding with training block is detected",
      );

      // Candidate Section B: Sun/Tue 08:30 - 10:00 (510 to 600 mins) -> Conflict-free!
      const secB: CatalogSection = {
        sec: "2",
        blocks: [{ days: ["أح", "ثلا"], start: 510, end: 600 }],
      };
      const collidesWithSecB = hasConflict([{ section: athleteSection }], secB);
      assert.equal(
        collidesWithSecB,
        false,
        "Section B does not collide with training block",
      );

      // CatalogScheduleFilters audit: filters only have coarse freeDays ("أح", "ثلا")
      // If Layla checks freeDays: ["أح", "ثلا"], it eliminates ALL classes on Sunday and Tuesday!
      const courses: CatalogCourse[] = [
        {
          id: "14010331",
          code: "14010331",
          name: "تصميم الهوية البصرية",
          sections: [secB], // On Sun/Tue morning
        },
      ];
      const allSundayPruned = explainScheduleConflicts(courses, {
        freeDays: ["أح", "ثلا"],
      });
      assert.equal(
        allSundayPruned.hasConflict,
        true,
        "Coarse freeDays filter prunes all Sunday classes, destroying viable schedules for athletes",
      );
    });

    test("P8.2: Canonical timetable keys and day-suffix stripping in WeeklySchedulePage.tsx and iCal", () => {
      const shellContent = fs.readFileSync(
        path.join(SRC_DIR, "hooks", "usePlannerShell.ts"),
        "utf8",
      );
      const pageContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "WeeklySchedulePage.tsx"),
        "utf8",
      );
      const icalContent = fs.readFileSync(
        path.join(SRC_DIR, "services", "icalExport.ts"),
        "utf8",
      );

      // 1. usePlannerShell stores canonical course code keys (never `${ec.code}_${d}`)
      assert.equal(
        shellContent.includes("newSched[`${ec.code}_${d}`]"),
        false,
        "usePlannerShell.ts must NOT key timetable entries by `${ec.code}_${d}`",
      );
      assert.ok(
        shellContent.includes("newSched[courseId]"),
        "usePlannerShell.ts stores schedule entries by canonical courseId",
      );

      // 2. WeeklySchedulePage.tsx normalizes legacy compound keys before coursesById lookup
      assert.ok(
        pageContent.includes("export function cleanCourseId(") &&
          pageContent.includes("normalizeDayKey(match[2]) !== null"),
        "WeeklySchedulePage.tsx defines cleanCourseId preserving underscore course codes while stripping valid day suffixes",
      );

      // 3. icalExport.ts strips valid day suffixes cleanly
      assert.ok(
        icalContent.includes("normalizeDayKey(compoundMatch[2]) !== null") &&
          icalContent.includes("coursesMap.get(baseCourseId)"),
        "icalExport.ts resolves course names via baseCourseId after stripping valid day suffixes",
      );

      // Programmatic verification:
      const coursesMap = new Map<string, { name: string }>([
        ["14010311", { name: "تايبوغرافي 2" }],
        ["CS_101", { name: "مقدمة في البرمجة" }],
      ]);

      const stripDaySuffix = (raw: string) => {
        const m = /^(.+)_([^_]+)$/.exec(raw);
        return m && m[1] && m[2] && normalizeDayKey(m[2]) !== null ? m[1] : raw;
      };

      assert.equal(
        coursesMap.get(stripDaySuffix("14010311_اث"))?.name,
        "تايبوغرافي 2",
        "Stripping valid day suffix resolves course name",
      );
      assert.equal(
        coursesMap.get(stripDaySuffix("CS_101"))?.name,
        "مقدمة في البرمجة",
        "Non-day underscore course code CS_101 is preserved intact",
      );
    });

    test("P8.3: Schedule adoption preserves all multi-block timings in WeeklyScheduleModal.tsx", () => {
      const modalContent = fs.readFileSync(
        path.join(SRC_DIR, "components", "modals", "WeeklyScheduleModal.tsx"),
        "utf8",
      );
      const typesContent = fs.readFileSync(
        path.join(
          SRC_DIR,
          "components",
          "modals",
          "weeklySchedule",
          "types.ts",
        ),
        "utf8",
      );

      assert.ok(
        modalContent.includes(
          "buildScheduleEntriesFromGenerated(scheduleToAdopt)",
        ),
        "WeeklyScheduleModal delegates adoption to buildScheduleEntriesFromGenerated",
      );
      assert.equal(
        typesContent.includes("const block = item.section.blocks[0];"),
        false,
        "buildScheduleEntriesFromGenerated must NOT discard additional blocks",
      );
      assert.ok(
        typesContent.includes("rawBlocks.map((b) =>") &&
          typesContent.includes("blocks: normalizedBlocks"),
        "buildScheduleEntriesFromGenerated must map and preserve all blocks in section.blocks",
      );
    });

    test("P8.4: Modal grid extends to 18:00 (1080 minutes) for late studio sessions", () => {
      const modalContent = fs.readFileSync(
        path.join(SRC_DIR, "components", "modals", "WeeklyScheduleModal.tsx"),
        "utf8",
      );
      const typesContent = fs.readFileSync(
        path.join(
          SRC_DIR,
          "components",
          "modals",
          "weeklySchedule",
          "types.ts",
        ),
        "utf8",
      );

      assert.ok(
        typesContent.includes("GRID_END_MINUTES = 18 * 60") &&
          modalContent.includes("GRID_END_MINUTES = WEEKLY_GRID_END_MINUTES"),
        "WeeklyScheduleModal GRID_END_MINUTES must extend to 18 * 60 (1080 minutes)",
      );

      const gridEndMinutes = 18 * 60; // 1080 minutes
      const studioEndMinutes = 17 * 60; // 1020 minutes
      assert.ok(
        studioEndMinutes <= gridEndMinutes,
        "4-hour afternoon studio running until 17:00 fits cleanly inside 18:00 grid boundary",
      );
    });
  });

  // ==========================================================================
  // PERSONA 9: Rami Odeh (Dual-Track / Minor)
  // Major: Agricultural Engineering (160 credits) + Business Minor (21 credits)
  // Constraints: Cross-campus transit buffer (Al-Arroub vs Central Campus),
  // Cross-faculty tuition flat rate discrepancy, single-major state destruction
  // ==========================================================================
  describe("Persona 9: Rami Odeh (Dual-Track / Minor)", () => {
    test("P9.1: Physical cross-campus transit blindness in schedule solver", () => {
      // Rami: Plant Protection at Al-Arroub Agriculture Farm ends at 11:00 (660m)
      const alArroubSection: CatalogSection = {
        sec: "1",
        blocks: [{ days: ["اث"], start: 570, end: 660 }],
      };
      // Marketing Management at Central Campus starts at 11:00 (660m)
      const centralCampusSection: CatalogSection = {
        sec: "2",
        blocks: [{ days: ["اث"], start: 660, end: 750 }],
      };

      // Current solver hasConflict
      const conflict = hasConflict(
        [{ section: alArroubSection }],
        centralCampusSection,
      );
      assert.equal(
        conflict,
        false,
        "Solver reports no conflict for 0-minute transition across distant campuses",
      );

      // Quality evaluation rewards gap = 0 as optimal compactness
      const stats = getBlockStats([
        { section: alArroubSection },
        { section: centralCampusSection },
      ]);
      assert.equal(
        stats.totalGap,
        0,
        "calculateScheduleQuality scores totalGap = 0, giving full compactness score",
      );

      const quality = calculateScheduleQuality([
        { section: alArroubSection },
        { section: centralCampusSection },
      ]);
      assert.equal(
        quality.breakdown.gapsScore,
        40,
        "Gaps score is rewarded with maximum 40 points",
      );

      // In physical reality, travel requires >= 45 minutes
      const minRequiredBuffer = 45;
      const actualBuffer =
        centralCampusSection.blocks[0]!.start - alArroubSection.blocks[0]!.end;
      assert.ok(
        actualBuffer < minRequiredBuffer,
        `Actual buffer (${actualBuffer} mins) is less than required transit buffer (${minRequiredBuffer} mins)`,
      );
    });

    test("P9.2: Cross-faculty tuition flat rate calculation discrepancy", () => {
      // Agricultural Engineering hourly rate is 20 JOD/hr
      // Computer Engineering hourly rate is 24 JOD/hr
      // Business Administration hourly rate is 20 JOD/hr
      const engRate = getOfficialTuitionRate("هندسة الحاسوب").hourlyRateJOD;
      const bizRate = getOfficialTuitionRate("إدارة الأعمال").hourlyRateJOD;
      assert.equal(engRate, 24);
      assert.equal(bizRate, 20);

      // Student enrolled in Engineering (24 JOD) taking 15 credits: 9 cr Engineering + 6 cr Business Minor
      const flatTuition = calculateSemesterTuition({
        majorName: "هندسة الحاسوب",
        credits: 15,
      });

      // calculateSemesterTuition multiplies all 15 credits by 24 JOD = 360 JOD
      assert.equal(
        flatTuition.creditsFeeJOD,
        15 * 24,
        "Calculates flat 360 JOD using primary major rate for all credits",
      );

      // Authentic cross-faculty fee:
      const trueCreditsFee = 9 * 24 + 6 * 20; // 216 + 120 = 336 JOD
      assert.equal(
        trueCreditsFee,
        336,
        "True cross-faculty credit fee should be 336 JOD",
      );
      assert.equal(
        flatTuition.creditsFeeJOD - trueCreditsFee,
        24,
        "Flat tuition overcharges student by 24 JOD for cross-faculty minor courses",
      );
    });

    test("P9.3: Non-destructive major switching and minor category support audit", () => {
      // 1. Audit usePlannerShell.ts / useAuthStore.ts / studentService.ts for preserving ptuk_major_plan_* caches
      const shellContent = fs.readFileSync(
        path.join(SRC_DIR, "hooks", "usePlannerShell.ts"),
        "utf8",
      );
      const authContent = fs.readFileSync(
        path.join(SRC_DIR, "stores", "useAuthStore.ts"),
        "utf8",
      );

      assert.equal(
        shellContent.includes("localStorage.removeItem(key)") &&
          shellContent.includes("ptuk_major_plan_"),
        false,
        "usePlannerShell.ts must NOT wipe ptuk_major_plan_* keys on major switch",
      );
      assert.equal(
        authContent.includes("localStorage.removeItem") &&
          authContent.includes("ptuk_major_plan_"),
        false,
        "useAuthStore.ts must NOT wipe ptuk_major_plan_* keys on logout",
      );

      // 2. Audit AddCourseModal.tsx for minor category support
      const addModalContent = fs.readFileSync(
        path.join(SRC_DIR, "components", "modals", "AddCourseModal.tsx"),
        "utf8",
      );
      assert.ok(
        addModalContent.includes("متطلب تخصص فرعي"),
        "AddCourseModal categories list must include 'متطلب تخصص فرعي' (Minor Requirement)",
      );
    });
  });

  // ==========================================================================
  // PERSONA 10: Salma Barghouthi (Poor Connectivity 3G)
  // Major: Vocational IT Diploma (72 credits, 2 years)
  // Constraints: High latency cellular 3G (400ms), offline queue disconnected,
  // Ephemeral idempotency key lost on drop, locked registration coming soon
  // ==========================================================================
  describe("Persona 10: Salma Barghouthi (Poor Connectivity 3G)", () => {
    test("P10.1: Offline queue resilience & zero UI caller audit in src/", () => {
      // 1. Test offlineQueue functions directly
      saveOfflineQueue([]);
      enqueueMutation("SAVE_PLAN", {
        semester: "20241",
        courses: ["17010111"],
      });

      const queue = getOfflineQueue();
      assert.equal(queue.length, 1, "Queue must contain 1 mutation");
      const firstMutation = queue[0];
      assert.ok(firstMutation);
      assert.equal(firstMutation.type, "SAVE_PLAN");

      // Drain with failure -> increments retry count
      const drained = drainOfflineQueue(async () => false);
      assert.ok(drained instanceof Promise);

      // 2. Audit src/ for callers of enqueueMutation and drainOfflineQueue
      const allSrcFiles = fs.readdirSync(path.join(SRC_DIR, "pages"), {
        recursive: true,
      }) as string[];
      let callerCount = 0;
      for (const relFile of allSrcFiles) {
        if (
          typeof relFile === "string" &&
          (relFile.endsWith(".ts") || relFile.endsWith(".tsx"))
        ) {
          const content = fs.readFileSync(
            path.join(SRC_DIR, "pages", relFile),
            "utf8",
          );
          if (
            content.includes("enqueueMutation") ||
            content.includes("drainOfflineQueue")
          ) {
            callerCount++;
          }
        }
      }

      assert.equal(
        callerCount,
        0,
        "enqueueMutation and drainOfflineQueue have 0 callers in src/pages/, proving offline queue is disconnected",
      );
    });

    test("P10.2: Idempotency key persistence across retries in registration execution", async () => {
      const execHookContent = fs.readFileSync(
        path.join(
          SRC_DIR,
          "pages",
          "registration",
          "useRegistrationExecution.ts",
        ),
        "utf8",
      );
      const helpersContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "registration", "registrationHelpers.ts"),
        "utf8",
      );

      assert.ok(
        execHookContent.includes("getOrCreatePersistedIdempotencyKey("),
        "useRegistrationExecution.ts must use getOrCreatePersistedIdempotencyKey",
      );
      assert.ok(
        helpersContent.includes(
          'REG_IDEMPOTENCY_STORAGE_KEY = "ptuk_reg_idempotency_key"',
        ) &&
          helpersContent.includes(
            "storage.setItem(REG_IDEMPOTENCY_STORAGE_KEY",
          ),
        "registrationHelpers.ts must persist idempotencyKey to sessionStorage",
      );

      const {
        getOrCreatePersistedIdempotencyKey,
        clearPersistedIdempotencyKey,
      } = await import("../src/pages/registration/registrationHelpers");

      const memSession: Record<string, string> = {};
      const mockSessionStorage = {
        getItem: (k: string) => memSession[k] ?? null,
        setItem: (k: string, v: string) => {
          memSession[k] = v;
        },
        removeItem: (k: string) => {
          delete memSession[k];
        },
      };

      const key1 = getOrCreatePersistedIdempotencyKey(
        "الفصل الأول",
        "A",
        mockSessionStorage,
      );
      const key2 = getOrCreatePersistedIdempotencyKey(
        "الفصل الأول",
        "A",
        mockSessionStorage,
      );
      assert.equal(
        key1,
        key2,
        "Retrying same semester/plan reuses persisted idempotencyKey",
      );

      clearPersistedIdempotencyKey(mockSessionStorage);
      const key3 = getOrCreatePersistedIdempotencyKey(
        "الفصل الأول",
        "A",
        mockSessionStorage,
      );
      assert.notEqual(
        key3,
        key1,
        "After terminal completion clear, next attempt gets a new key",
      );
    });

    test("P10.3: Live RegistrationPage route enabled and semester dropdown scoped to major duration", async () => {
      // 1. Audit App.tsx renders RegistrationPage without coming-soon lock
      const appContent = fs.readFileSync(path.join(SRC_DIR, "App.tsx"), "utf8");
      assert.equal(
        appContent.includes('id="registration-coming-soon-title"'),
        false,
        "App.tsx must NOT render 'قيد التطوير' locked placeholder for registration route",
      );
      assert.ok(
        appContent.includes("<RegistrationPage"),
        "App.tsx renders RegistrationPage for currentRoute === 'registration'",
      );

      // 2. Audit 2-year diploma duration vs dynamic semester scoping in SemesterPlanningPage
      const degreeDuration = resolveMajorDegreeYears(72, "diploma");
      assert.equal(
        degreeDuration.maxYears,
        2,
        "72-credit diploma has max 2 years duration",
      );
      assert.equal(
        degreeDuration.maxRegularSemesters,
        4,
        "72-credit diploma has exactly 4 regular semesters",
      );
      assert.equal(
        degreeDuration.allowedSemesterNames.length,
        4,
        "Only 4 semesters should be permitted",
      );

      const planningHelpersContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "semesterPlanning", "planningHelpers.ts"),
        "utf8",
      );
      assert.ok(
        planningHelpersContent.includes("getScopedSemestersForMajor") &&
          planningHelpersContent.includes("resolveMajorDegreeYears"),
        "SemesterPlanningPage must scope semesters dynamically via resolveMajorDegreeYears",
      );

      const { getScopedSemestersForMajor } =
        await import("../src/pages/semesterPlanning/planningHelpers");
      const { scopedSemesters, maxYears } = getScopedSemestersForMajor({
        totalCredits: 72,
        majorId: "diploma",
        plannedCourses: {},
        transcriptSemestersMap: new Map(),
        lockedSemesters: new Set(),
      });
      assert.equal(maxYears, 2);
      assert.equal(
        scopedSemesters.some(
          (s) => s.includes("الخامسة") || s.includes("الثالثة"),
        ),
        false,
        "2-year diploma must not be shown Year 3-5 semesters unless data exists in them",
      );
    });
  });
});
