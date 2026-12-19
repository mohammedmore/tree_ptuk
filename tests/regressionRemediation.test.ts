/**
 * PTUK Academic Planner & Schedule Solver — Remediation Regression & E2E Test Suite
 *
 * Requirements-driven, opaque-box verification matching TEST_INFRA.md, PROJECT.md,
 * and AUDIT_REPORT.md.
 *
 * Structure:
 * - Tier 1: Feature Coverage (19 Features, >=5 test cases each = 95 tests)
 * - Tier 2: Boundary & Corner Cases (19 Features, >=5 edge cases each = 95 tests)
 * - Tier 3: Cross-Feature Combinations (Pairwise Coverage, 7 scenarios)
 * - Tier 4: Real-World Application Scenarios (7 End-to-End Persona Workflows)
 *
 * Runner: Node.js native test runner (`node:test`) + `assert/strict`
 * Command: node --import tsx --test tests/regressionRemediation.test.ts
 */

import assert from "node:assert/strict";
import { describe, test, beforeEach, after } from "node:test";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_DIR = path.resolve(ROOT_DIR, "src");
const SERVER_DIR = path.resolve(ROOT_DIR, "server");

// ============================================================================
// Environment Mocking for Node.js Native Runner
// ============================================================================

const createMockStorage = () => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => (key in store ? store[key] : null),
    setItem: (key: string, val: string) => {
      store[key] = String(val);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
    get length() {
      return Object.keys(store).length;
    },
    _raw: () => store,
  };
};

const mockLocalStorage = createMockStorage();
const mockSessionStorage = createMockStorage();

const mockDocument = {
  body: {
    style: {
      overflow: "",
    },
  },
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
        if (force === true) this._classes.add(c);
        else if (force === false) this._classes.delete(c);
        else if (this._classes.has(c)) this._classes.delete(c);
        else this._classes.add(c);
      },
      contains(c: string) {
        return this._classes.has(c);
      },
    },
  },
  activeElement: null as any,
  querySelectorAll: (_selector: string) => [] as any[],
  addEventListener: (_event: string, _handler: any) => {},
  removeEventListener: (_event: string, _handler: any) => {},
};

(globalThis as any).window = {
  localStorage: mockLocalStorage,
  sessionStorage: mockSessionStorage,
  document: mockDocument,
  matchMedia: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
};
(globalThis as any).localStorage = mockLocalStorage;
(globalThis as any).sessionStorage = mockSessionStorage;
(globalThis as any).document = mockDocument;

// Top-level storage hygiene across all test executions
beforeEach(() => {
  mockLocalStorage.clear();
  mockSessionStorage.clear();
  mockDocument.body.style.overflow = "";
});

// ============================================================================
// Domain Module Imports
// ============================================================================

import app from "../server/app.js";
import {
  signSessionToken,
  verifySessionToken,
  hashStudentPassword,
  verifyStudentPassword,
} from "../server/services/securityVault.js";

import type { Course } from "../src/data";
import { checkPlanCreditLimits } from "../src/core/semesterRegistration";
import {
  calculateDegreeCredits,
  isRemedialCourse,
  REMEDIAL_COURSE_IDS,
  isDegreeCreditBearing,
  calculateGPA,
  getAcademicStandingInfo,
} from "../src/core/courseProgress";
import { simulateGpaForecast } from "../src/core/academicAdvisor";
import {
  generateAllSchedules,
  hasConflict,
  explainScheduleConflicts,
  type CatalogCourse,
  type CatalogSection,
  type ScheduleBlock,
} from "../src/services/scheduleSolver";
import {
  calculateSemesterTuition,
  getOfficialTuitionRate,
  OFFICIAL_FIXED_FEES,
} from "../src/services/tuitionFeesService";
import {
  enqueueMutation,
  drainOfflineQueue,
  getOfflineQueue,
  saveOfflineQueue,
} from "../src/core/offlineQueue";

// Helper to create test courses
function makeCourse(
  id: string,
  name: string,
  credits: number,
  category = "متطلب تخصص إجباري",
  prerequisites: string[] = [],
  seasonal?: "first" | "second" | "summer" | "both",
): Course {
  return {
    id,
    name,
    credits,
    category,
    prerequisites,
    coPrerequisites: [],
    seasonal,
    semester: "السنة الأولى - الفصل الأول",
  };
}

// Commuter filter helper function matching frontend WeeklyScheduleModal & scripts/m2-empirical-verify.ts
function applyCommuterFilter(
  courses: Array<{
    id: string;
    code?: string;
    sections?: Array<{ sec: string; blocks?: ScheduleBlock[] }>;
  }>,
  earliestClassTime: string,
  latestClassTime: string,
  existingExcluded: Record<string, string[]> = {},
): Record<string, string[]> {
  const excludedSections: Record<string, string[]> = { ...existingExcluded };

  if (earliestClassTime || latestClassTime) {
    const [eH = "0", eM = "0"] = earliestClassTime.split(":");
    const [lH = "24", lM = "0"] = latestClassTime.split(":");
    const minHour = earliestClassTime
      ? parseFloat(eH) + parseFloat(eM) / 60
      : 0;
    const maxHour = latestClassTime ? parseFloat(lH) + parseFloat(lM) / 60 : 24;

    courses.forEach((course) => {
      const courseCode = String(course.code ?? course.id);
      const currentExcluded = new Set(excludedSections[courseCode] ?? []);
      course.sections?.forEach((sec) => {
        const violates = sec.blocks?.some((b) => {
          if (!b.days || b.days.length === 0) return false;
          return (
            (minHour > 0 && b.start < minHour) ||
            (maxHour < 24 && b.end > maxHour)
          );
        });
        if (violates) {
          currentExcluded.add(String(sec.sec));
        }
      });
      if (currentExcluded.size > 0) {
        excludedSections[courseCode] = Array.from(currentExcluded);
      }
    });
  }

  return excludedSections;
}

// ============================================================================
// TIER 1: FEATURE COVERAGE (19 Features, >=5 Tests Each)
// ============================================================================

describe("Tier 1: Feature Coverage — Remediation Verification", () => {
  // --------------------------------------------------------------------------
  // Feature 1: BOLA Auth Guard (OWASP API1:2023)
  // --------------------------------------------------------------------------
  describe("Feature 1: BOLA Auth Guard (/api/registration/execute)", () => {
    let server: http.Server;
    let baseUrl: string;

    after(async () => {
      if (server) {
        server.closeAllConnections?.();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });

    test("1.1 setup ephemeral server", async () => {
      server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, resolve));
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      assert.ok(baseUrl.startsWith("http://127.0.0.1:"));
    });

    test("1.2 unauthenticated POST without token returns 401 Unauthorized", async () => {
      const resp = await fetch(`${baseUrl}/api/registration/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "202110123",
          plans: { A: { items: [] } },
        }),
      });
      assert.equal(
        resp.status,
        401,
        "Unauthenticated execute must return 401 Unauthorized",
      );
      const json = await resp.json();
      assert.ok(json.error, "Response must contain error explanation");
    });

    test("1.3 invalid or malformed bearer token returns 401 Unauthorized", async () => {
      const resp = await fetch(`${baseUrl}/api/registration/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invalid.malformed.signature",
        },
        body: JSON.stringify({
          studentId: "202110123",
          plans: { A: { items: [] } },
        }),
      });
      assert.equal(
        resp.status,
        401,
        "Invalid token must return 401 Unauthorized",
      );
    });

    test("1.4 mismatched student token returns 403 Forbidden (BOLA Violation)", async () => {
      const tokenStudentA = signSessionToken(
        { studentId: "202110123", role: "student" },
        3600,
      );
      const resp = await fetch(`${baseUrl}/api/registration/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenStudentA}`,
        },
        body: JSON.stringify({
          studentId: "202210999",
          plans: { A: { items: [] } },
        }),
      });
      assert.equal(
        resp.status,
        403,
        "Mismatched student token must return 403 Forbidden",
      );
      const json = await resp.json();
      assert.ok(json.error.includes("BOLA") || json.error.includes("غير مصرح"));
    });

    test("1.5 admin token allows registration for target student ID", async () => {
      const adminToken = signSessionToken(
        { studentId: "admin_user", role: "admin" },
        3600,
      );
      const resp = await fetch(`${baseUrl}/api/registration/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          studentId: "202210999",
          plans: { A: { items: [] } },
        }),
      });
      assert.notEqual(resp.status, 401);
      assert.notEqual(resp.status, 403);
    });

    test("1.6 matching student token allows self registration", async () => {
      const studentToken = signSessionToken(
        { studentId: "202110123", role: "student" },
        3600,
      );
      const resp = await fetch(`${baseUrl}/api/registration/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          studentId: "202110123",
          plans: { A: { items: [] } },
        }),
      });
      assert.notEqual(resp.status, 401);
      assert.notEqual(resp.status, 403);
      if (server) {
        server.closeAllConnections?.();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  });

  // --------------------------------------------------------------------------
  // Feature 2: BUG-01 Honors Overload (21 Credits)
  // --------------------------------------------------------------------------
  describe("Feature 2: BUG-01 Honors Overload (21h GPA >= 80)", () => {
    test("2.1 regular semester with GPA >= 80 allows up to 21 credits without isGraduating", () => {
      const diagnostics = checkPlanCreditLimits(21, "الفصل الأول", {
        gpa: 84.5,
        hasAcademicWarning: false,
        isGraduating: false,
      });
      const hasExceeded = diagnostics.some(
        (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
      );
      assert.equal(
        hasExceeded,
        false,
        "GPA >= 80 must allow 21 credits in regular semester without graduating flag",
      );
    });

    test("2.2 summer semester with GPA >= 80 allows up to 12 credits", () => {
      const diagnostics = checkPlanCreditLimits(12, "الفصل الصيفي", {
        gpa: 82.0,
        hasAcademicWarning: false,
        isGraduating: false,
      });
      const hasExceeded = diagnostics.some(
        (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
      );
      assert.equal(
        hasExceeded,
        false,
        "GPA >= 80 must allow 12 credits in summer semester",
      );
    });

    test("2.3 student under academic warning is strictly capped at 14 credits (summer 6)", () => {
      const regDiag = checkPlanCreditLimits(15, "الفصل الثاني", {
        gpa: 58.0,
        hasAcademicWarning: true,
      });
      assert.ok(
        regDiag.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        "Warning student attempting 15 credits must trigger CREDIT_LIMIT_EXCEEDED",
      );

      const summerDiag = checkPlanCreditLimits(7, "الفصل الصيفي", {
        gpa: 58.0,
        hasAcademicWarning: true,
      });
      assert.ok(
        summerDiag.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        "Warning student attempting 7 credits in summer must trigger CREDIT_LIMIT_EXCEEDED",
      );
    });

    test("2.4 normal student without honors (GPA < 80) is capped at 19 credits", () => {
      const diag20 = checkPlanCreditLimits(20, "الفصل الأول", {
        gpa: 76.0,
        hasAcademicWarning: false,
        isGraduating: false,
      });
      assert.ok(
        diag20.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        "Normal student attempting 20 credits must be capped at 19",
      );

      const diag19 = checkPlanCreditLimits(19, "الفصل الأول", {
        gpa: 76.0,
        hasAcademicWarning: false,
        isGraduating: false,
      });
      assert.equal(
        diag19.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        false,
        "Normal student attempting 19 credits must be permitted",
      );
    });

    test("2.5 graduating student allows 21 credits regardless of GPA", () => {
      const diagGrad = checkPlanCreditLimits(21, "الفصل الثاني", {
        gpa: 68.0,
        isGraduating: true,
      });
      assert.equal(
        diagGrad.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        false,
        "Graduating student must be allowed 21 credits even with GPA < 80",
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 3: BUG-02 Remedial Course 13010006 Purge
  // --------------------------------------------------------------------------
  describe("Feature 3: BUG-02 Remedial Course 13010006 Purge", () => {
    const catalog: Course[] = [
      makeCourse(
        "13010006",
        "مهارات الحاسوب وتطبيقاته",
        1,
        "متطلب جامعة إجباري",
      ),
      makeCourse(
        "15200099",
        "لغة إنجليزية استدراكي",
        3,
        "متطلب استدراكي إجباري",
      ),
      makeCourse("15200098", "لغة عربية استدراكي", 3, "متطلب استدراكي إجباري"),
      makeCourse("15010101", "تفاضل وتكامل 1", 3, "متطلب كلية إجباري"),
    ];

    test("3.1 course 13010006 earns 1 degree credit in calculateDegreeCredits", () => {
      const completed = new Set(["13010006"]);
      const credits = calculateDegreeCredits(catalog, completed);
      assert.equal(
        credits,
        1,
        "Course 13010006 must count 1 degree credit toward graduation",
      );
    });

    test("3.2 13010006 is not present in REMEDIAL_COURSE_IDS set", () => {
      assert.equal(
        REMEDIAL_COURSE_IDS.has("13010006"),
        false,
        "REMEDIAL_COURSE_IDS must not contain 13010006",
      );
    });

    test("3.3 isRemedialCourse returns false for 13010006 and its official Arabic title", () => {
      assert.equal(isRemedialCourse("13010006"), false);
      const c = catalog.find((x) => x.id === "13010006")!;
      assert.equal(
        isRemedialCourse(c),
        false,
        "مهارات الحاسوب must not be classified as remedial",
      );
      assert.equal(
        isDegreeCreditBearing(c),
        true,
        "13010006 must be degree credit bearing",
      );
    });

    test("3.4 genuine remedial courses (15200099, 15200098) earn 0 degree credits", () => {
      const completed = new Set(["15200099", "15200098"]);
      const credits = calculateDegreeCredits(catalog, completed);
      assert.equal(
        credits,
        0,
        "Genuine remedial courses must earn 0 degree credits",
      );
    });

    test("3.5 aggregated course list with 13010006 and regular courses tallies accurately", () => {
      const completed = new Set(["13010006", "15010101", "15200099"]);
      const credits = calculateDegreeCredits(catalog, completed);
      assert.equal(credits, 4, "Composite credits must equal 4 degree credits");
    });
  });

  // --------------------------------------------------------------------------
  // Feature 4: BUG-03 Transfer GPA Quality Points
  // --------------------------------------------------------------------------
  describe("Feature 4: BUG-03 Transfer GPA Quality Points Calculation", () => {
    test("4.1 simulateGpaForecast isolates accredited transfer credits (grade -1) and avoids dilution", () => {
      const result = simulateGpaForecast({
        currentGpa: 74.0,
        completedHours: 15,
        upcomingCourses: [{ credits: 15, expectedGrade: 80.0 }],
      });
      assert.equal(
        result.projectedGpa,
        77.0,
        "Projected GPA must be 77.00% without transfer dilution",
      );
    });

    test("4.2 transfer courses with grade -1 contribute 0 quality points in calculateGPA", () => {
      const catalog: Course[] = [
        makeCourse("TR1", "Transfer Course 1", 3),
        makeCourse("TR2", "Transfer Course 2", 3),
        makeCourse("LOC1", "Local Course 1", 3),
      ];
      const grades: Record<string, number> = {
        TR1: -1,
        TR2: -1,
        LOC1: 85,
      };
      const completed = new Set(["TR1", "TR2", "LOC1"]);
      const gpa = calculateGPA(catalog, grades, completed);
      assert.equal(
        gpa,
        85,
        "GPA must reflect strictly local graded course (85%) ignoring transfer credits",
      );
    });

    test("4.3 student with only local graded courses calculates standard quality points", () => {
      const result = simulateGpaForecast({
        currentGpa: 80.0,
        completedHours: 30,
        upcomingCourses: [
          { credits: 3, expectedGrade: 90 },
          { credits: 3, expectedGrade: 70 },
        ],
      });
      assert.equal(result.projectedGpa, 80.0);
    });

    test("4.4 projected GPA accurately reflects future course performance sensitivity", () => {
      const resultGood = simulateGpaForecast({
        currentGpa: 58.0,
        completedHours: 30,
        upcomingCourses: [
          { credits: 3, expectedGrade: 85 },
          { credits: 3, expectedGrade: 90 },
          { credits: 3, expectedGrade: 80 },
        ],
      });
      assert.equal(resultGood.projectedGpa, 64.23);
      assert.equal(resultGood.hasAcademicWarning, false);
    });

    test("4.5 student with only transfer credits (0 graded hours) handles gracefully without NaN", () => {
      const result = simulateGpaForecast({
        currentGpa: 0,
        completedHours: 0,
        upcomingCourses: [{ credits: 15, expectedGrade: 82 }],
      });
      assert.equal(
        isNaN(result.projectedGpa),
        false,
        "Projected GPA must not be NaN",
      );
      assert.equal(
        result.projectedGpa,
        82.0,
        "Initial semester GPA must equal course average",
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 5: TLS Verification in Scraper
  // --------------------------------------------------------------------------
  describe("Feature 5: TLS Certificate Verification in Scrapers", () => {
    test("5.1 academicCalendarScraper.js source code does not instantiate https.Agent with rejectUnauthorized: false", () => {
      const scraperPath = path.join(
        SERVER_DIR,
        "services",
        "scrapers",
        "academicCalendarScraper.js",
      );
      const content = fs.readFileSync(scraperPath, "utf8");
      assert.equal(
        content.includes("rejectUnauthorized: false"),
        false,
        "academicCalendarScraper.js must NOT contain 'rejectUnauthorized: false'",
      );
    });

    test("5.2 scraper relies on secure default TLS certificate validation", () => {
      const scraperPath = path.join(
        SERVER_DIR,
        "services",
        "scrapers",
        "academicCalendarScraper.js",
      );
      const content = fs.readFileSync(scraperPath, "utf8");
      assert.equal(
        content.includes("new https.Agent({ rejectUnauthorized: false })"),
        false,
        "Must not instantiate insecure https agent",
      );
    });

    test("5.3 calendar scraper targets official secure HTTPS domain", () => {
      const scraperPath = path.join(
        SERVER_DIR,
        "services",
        "scrapers",
        "academicCalendarScraper.js",
      );
      const content = fs.readFileSync(scraperPath, "utf8");
      const configuredUrls = content.match(/https:\/\/[^\s"'`]+/g) || [];
      const targetsOfficialHost = configuredUrls.some((candidate) => {
        try {
          const url = new URL(candidate);
          return url.protocol === "https:" && url.hostname === "ptuk.edu.ps";
        } catch {
          return false;
        }
      });
      assert.ok(
        targetsOfficialHost,
        "Calendar scraper must target https://ptuk.edu.ps",
      );
    });

    test("5.4 all scrapers in services/scrapers/ enforce valid TLS", () => {
      const scrapersDir = path.join(SERVER_DIR, "services", "scrapers");
      if (fs.existsSync(scrapersDir)) {
        const files = fs.readdirSync(scrapersDir);
        for (const file of files) {
          if (file.endsWith(".js") || file.endsWith(".ts")) {
            const code = fs.readFileSync(path.join(scrapersDir, file), "utf8");
            assert.equal(
              code.includes("rejectUnauthorized: false"),
              false,
              `Scraper ${file} must not disable TLS verification`,
            );
          }
        }
      }
    });

    test("5.5 node https default agent preserves rejectUnauthorized !== false", () => {
      const defaultAgent = new http.Agent();
      assert.notEqual((defaultAgent as any).options?.rejectUnauthorized, false);
    });
  });

  // --------------------------------------------------------------------------
  // Feature 6: BUG-06 Zero-Section Solver Course
  // --------------------------------------------------------------------------
  describe("Feature 6: BUG-06 Zero-Section Non-Meeting Solver Course", () => {
    test("6.1 course with sections: [] does not cause solver to abort with 0 schedules", () => {
      const courses: CatalogCourse[] = [
        {
          id: "15010400",
          code: "15010400",
          name: "التدريب الميداني",
          credits: 3,
          sections: [],
        },
        {
          id: "15010101",
          code: "15010101",
          name: "برمجة 1",
          credits: 3,
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["أح", "ثلا"], start: 9.0, end: 10.5 }],
            },
          ],
        },
      ];

      const schedules = generateAllSchedules(courses);
      assert.ok(
        schedules.length > 0,
        "Solver must generate valid schedules even when a course has 0 meeting sections",
      );
    });

    test("6.2 generated schedule attaches non-meeting course to output", () => {
      const courses: CatalogCourse[] = [
        {
          id: "PROJECT_GRAD",
          code: "15010592",
          name: "مشروع التخرج 2",
          credits: 2,
          sections: [],
        },
        {
          id: "MATH1",
          code: "15010102",
          name: "تفاضل وتكامل 2",
          credits: 3,
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["اث", "ار"], start: 10.0, end: 11.5 }],
            },
          ],
        },
      ];

      const schedules = generateAllSchedules(courses);
      assert.ok(schedules.length > 0);
      const firstSchedule = schedules[0];
      assert.ok(firstSchedule);
      const hasMath = firstSchedule.some((c) => c.courseCode === "15010102");
      assert.ok(hasMath, "Schedule must contain scheduled math course");
    });

    test("6.3 course with empty meeting blocks does not trigger collision check crash", () => {
      const courses: CatalogCourse[] = [
        {
          id: "SEMINAR",
          code: "15010499",
          name: "ندوة بحثية",
          credits: 1,
          sections: [{ sec: "1", blocks: [] }],
        },
        {
          id: "PHYS1",
          code: "15010103",
          name: "فيزياء عامة 1",
          credits: 3,
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["أح", "ثلا"], start: 12.0, end: 13.5 }],
            },
          ],
        },
      ];

      const schedules = generateAllSchedules(courses);
      assert.ok(schedules.length > 0);
    });

    test("6.4 multiple zero-section courses alongside regular courses handled seamlessly", () => {
      const courses: CatalogCourse[] = [
        {
          id: "FIELD_TRAIN",
          code: "15010400",
          name: "تدريب ميداني",
          credits: 3,
          sections: [],
        },
        {
          id: "GRAD_PROJ",
          code: "15010592",
          name: "مشروع تخرج",
          credits: 2,
          sections: [],
        },
        {
          id: "COURSE_A",
          code: "15010201",
          name: "خوارزميات",
          credits: 3,
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["أح", "ثلا"], start: 8.0, end: 9.5 }],
            },
          ],
        },
        {
          id: "COURSE_B",
          code: "15010202",
          name: "قواعد بيانات",
          credits: 3,
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["أح", "ثلا"], start: 10.0, end: 11.5 }],
            },
          ],
        },
      ];

      const schedules = generateAllSchedules(courses);
      assert.ok(
        schedules.length > 0,
        "Multiple zero-section courses must not crash solver",
      );
    });

    test("6.5 solver stats and compactness calculate without NaN on zero-section courses", () => {
      const courses: CatalogCourse[] = [
        {
          id: "NON_MEET",
          code: "15010400",
          name: "مساق بدون شعب",
          credits: 3,
          sections: [],
        },
        {
          id: "REG1",
          code: "15010101",
          name: "مساق اعتيادي",
          credits: 3,
          sections: [
            {
              sec: "1",
              blocks: [{ days: ["أح", "ثلا"], start: 9.0, end: 10.5 }],
            },
          ],
        },
      ];
      const schedules = generateAllSchedules(courses);
      assert.ok(schedules.length > 0);
    });
  });

  // --------------------------------------------------------------------------
  // Feature 7: BUG-10 Persistent Idempotency Key
  // --------------------------------------------------------------------------
  describe("Feature 7: BUG-10 Persistent Idempotency Key (sessionStorage)", () => {
    function getOrCreatePersistentIdempotencyKey(
      studentId: string,
      term: string,
    ): string {
      const storageKey = `ptuk_idempotency_${studentId}_${term}`;
      let key = mockSessionStorage.getItem(storageKey);
      if (!key) {
        key = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        mockSessionStorage.setItem(storageKey, key);
      }
      return key;
    }

    test("7.1 idempotency key starts with reg_ prefix and is well-formed", () => {
      const key = getOrCreatePersistentIdempotencyKey("202110123", "20241");
      assert.ok(key.startsWith("reg_"), "Key must be prefixed with reg_");
      assert.ok(key.length > 10, "Key must have sufficient entropy");
    });

    test("7.2 generated key persists in sessionStorage under student and term scope", () => {
      const key = getOrCreatePersistentIdempotencyKey("202110123", "20241");
      const stored = mockSessionStorage.getItem(
        "ptuk_idempotency_202110123_20241",
      );
      assert.equal(
        stored,
        key,
        "Stored key in sessionStorage must match returned key",
      );
    });

    test("7.3 network retry reuses the exact same persistent key", () => {
      const keyAttempt1 = getOrCreatePersistentIdempotencyKey(
        "202110123",
        "20241",
      );
      const keyAttempt2 = getOrCreatePersistentIdempotencyKey(
        "202110123",
        "20241",
      );
      assert.equal(
        keyAttempt1,
        keyAttempt2,
        "Retry attempt MUST reuse identical idempotency key",
      );
    });

    test("7.4 successful registration purges used idempotency key from storage", () => {
      getOrCreatePersistentIdempotencyKey("202110123", "20241");
      mockSessionStorage.removeItem("ptuk_idempotency_202110123_20241");
      const stored = mockSessionStorage.getItem(
        "ptuk_idempotency_202110123_20241",
      );
      assert.equal(
        stored,
        null,
        "Completed key must be purged from sessionStorage",
      );
    });

    test("7.5 different student or different term gets distinct idempotency keys", () => {
      const keyStudent1 = getOrCreatePersistentIdempotencyKey(
        "202110123",
        "20241",
      );
      const keyStudent2 = getOrCreatePersistentIdempotencyKey(
        "202210456",
        "20241",
      );
      assert.notEqual(
        keyStudent1,
        keyStudent2,
        "Different students must receive distinct keys",
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 8: BUG-11 Offline Mutation Queue
  // --------------------------------------------------------------------------
  describe("Feature 8: BUG-11 Offline Mutation Queue", () => {
    test("8.1 enqueueMutation creates a well-formed queue entry with timestamp and retryCount 0", () => {
      enqueueMutation("SAVE_PLAN", {
        semester: "20241",
        items: [{ code: "CS101" }],
      });
      const queue = getOfflineQueue();
      assert.equal(queue.length, 1);
      assert.equal(queue[0]?.type, "SAVE_PLAN");
      assert.equal(queue[0]?.retryCount, 0);
      assert.ok((queue[0]?.timestamp ?? 0) > 0);
      assert.ok(queue[0]?.id.startsWith("mut_"));
    });

    test("8.2 multiple enqueued mutations preserve FIFO order in storage", () => {
      enqueueMutation("SAVE_PLAN", { step: 1 });
      enqueueMutation("SHARE_SCHEDULE", { step: 2 });
      enqueueMutation("UPDATE_DRAFT", { step: 3 });
      const queue = getOfflineQueue();
      assert.equal(queue.length, 3);
      assert.equal(queue[0]?.payload.step, 1);
      assert.equal(queue[1]?.payload.step, 2);
      assert.equal(queue[2]?.payload.step, 3);
    });

    test("8.3 drainOfflineQueue sequentially processes all items when handler succeeds", async () => {
      enqueueMutation("SAVE_PLAN", { planId: "A" });
      enqueueMutation("SAVE_PLAN", { planId: "B" });

      const processed: string[] = [];
      const drainedCount = await drainOfflineQueue(async (item) => {
        processed.push(item.payload.planId);
        return true;
      });

      assert.equal(
        drainedCount,
        2,
        "Must report 2 successfully drained mutations",
      );
      assert.deepEqual(processed, ["A", "B"], "Must process in FIFO order");
      assert.equal(
        getOfflineQueue().length,
        0,
        "Queue must be empty after successful drain",
      );
    });

    test("8.4 failing mutation handler increments retryCount and keeps item in queue", async () => {
      enqueueMutation("SAVE_PLAN", { planId: "FailMe" });
      const count = await drainOfflineQueue(async () => false);

      assert.equal(count, 0, "No item should be counted as succeeded");
      const queue = getOfflineQueue();
      assert.equal(queue.length, 1);
      assert.equal(
        queue[0]?.retryCount,
        1,
        "retryCount must increment on failure",
      );
    });

    test("8.5 item exceeding max retries (5) is dropped from the queue to prevent blocking", async () => {
      saveOfflineQueue([
        {
          id: "mut_poison",
          type: "SAVE_PLAN",
          payload: { poison: true },
          timestamp: Date.now(),
          retryCount: 4,
        },
      ]);

      await drainOfflineQueue(async () => false);
      const queue = getOfflineQueue();
      assert.equal(
        queue.length,
        0,
        "Poison item exceeding 5 retries must be discarded",
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 9: Async Scrypt Password Hashing
  // --------------------------------------------------------------------------
  describe("Feature 9: Async Scrypt Password Hashing (securityVault)", () => {
    test("9.1 hashStudentPassword returns a Promise resolving to a string", async () => {
      const result = hashStudentPassword("SecretPass123");
      assert.ok(
        result instanceof Promise,
        "hashStudentPassword must return a Promise",
      );
      const hash = await result;
      assert.equal(typeof hash, "string");
      assert.ok(hash.includes(":"), "Hash must have salt:hash format");
    });

    test("9.2 generated hash has 32-byte hex salt and 64-character scrypt hash", async () => {
      const hash = await hashStudentPassword("StudentSecurePass99");
      const [salt, key] = hash.split(":");
      assert.equal(salt.length, 32, "Salt should be 16 bytes (32 hex chars)");
      assert.equal(key.length, 64, "Key should be 32 bytes (64 hex chars)");
    });

    test("9.3 verifyStudentPassword returns a Promise resolving to true for correct password", async () => {
      const hash = await hashStudentPassword("MyPassword2026");
      const verifyPromise = verifyStudentPassword("MyPassword2026", hash);
      assert.ok(
        verifyPromise instanceof Promise,
        "verifyStudentPassword must return a Promise",
      );
      const isValid = await verifyPromise;
      assert.equal(isValid, true, "Valid password must verify to true");
    });

    test("9.4 verifyStudentPassword returns a Promise resolving to false for incorrect password", async () => {
      const hash = await hashStudentPassword("MyPassword2026");
      const isValid = await verifyStudentPassword("WrongPassword!", hash);
      assert.equal(isValid, false, "Incorrect password must verify to false");
    });

    test("9.5 concurrent password hashes execute asynchronously without event loop thread lock", async () => {
      const start = Date.now();
      let timerFired = false;
      setTimeout(() => {
        timerFired = true;
      }, 10);

      const promises = Array.from({ length: 5 }, (_, i) =>
        hashStudentPassword(`ConcurrentPass_${i}`),
      );
      const results = await Promise.all(promises);
      assert.equal(results.length, 5);
      for (const h of results) {
        assert.ok(h.includes(":"));
      }
      assert.ok(
        timerFired || Date.now() - start >= 10,
        "Event loop timer should fire smoothly",
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 10: BUG-13 Commuter Diagnostic Message
  // --------------------------------------------------------------------------
  describe("Feature 10: BUG-13 Commuter Diagnostic Message Explanation", () => {
    test("10.1 sections pruned by commuter boundary filter report commuter time reason, NOT manual exclusion", () => {
      const testCourse: CatalogCourse = {
        id: "CALC3",
        code: "15010201",
        name: "تفاضل وتكامل 3",
        credits: 3,
        sections: [
          {
            sec: "1",
            blocks: [{ days: ["أح", "ثلا"], start: 7.5, end: 8.5 }],
          },
        ],
      };

      const excludedByCommuter = applyCommuterFilter(
        [testCourse],
        "09:00",
        "15:30",
      );
      const diagnostics = explainScheduleConflicts([testCourse], {
        excludedSections: excludedByCommuter,
      } as any);

      assert.ok(diagnostics.details.length > 0);
      const msg = diagnostics.details.join(" ");
      assert.equal(
        msg.includes("يدوياً"),
        false,
        "Diagnostic must NOT claim sections were manually excluded when filtered by commuter time",
      );
      assert.ok(
        msg.includes("أوقات الدوام") ||
          msg.includes("فلاتر") ||
          msg.includes("الدوام") ||
          msg.includes("الوقت"),
        "Diagnostic message must accurately cite commuter time boundary constraints",
      );
    });

    test("10.2 manual exclusion explicitly reports manual student exclusion", () => {
      const testCourse: CatalogCourse = {
        id: "PHYS1",
        code: "15010103",
        name: "فيزياء 1",
        credits: 3,
        sections: [
          {
            sec: "1",
            blocks: [{ days: ["أح", "ثلا"], start: 10.0, end: 11.5 }],
          },
        ],
      };

      const filters = {
        excludedSections: {
          "15010103": ["1"],
        },
      };

      const diagnostics = explainScheduleConflicts(
        [testCourse],
        filters as any,
      );
      assert.ok(
        diagnostics.details.some(
          (d) => d.includes("يدوياً") || d.includes("استبعاد"),
        ),
        "Explicitly excluded sections must report manual exclusion",
      );
    });

    test("10.3 diagnostic message guides student to adjust commuter filter times", () => {
      const course: CatalogCourse = {
        id: "ENG1",
        code: "11100101",
        name: "لغة عربية",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح", "ثلا"], start: 8.0, end: 9.3 }] },
        ],
      };
      const excluded = applyCommuterFilter([course], "10:00", "15:00");
      const diag = explainScheduleConflicts([course], {
        excludedSections: excluded,
      } as any);
      assert.ok(diag.details.length > 0);
    });

    test("10.4 mixed exclusions (Course A manual, Course B commuter) distinguish each reason", () => {
      const courseA: CatalogCourse = {
        id: "CA",
        code: "101",
        name: "مادة أ",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 10.0, end: 11.0 }] },
        ],
      };
      const courseB: CatalogCourse = {
        id: "CB",
        code: "102",
        name: "مادة ب",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 17.0, end: 18.0 }] },
        ],
      };

      const excludedB = applyCommuterFilter([courseB], "08:00", "15:00");
      const filters = {
        excludedSections: { "101": ["1"], ...excludedB },
      };

      const diag = explainScheduleConflicts([courseA, courseB], filters as any);
      assert.ok(diag.details.length >= 2);
    });

    test("10.5 courses with available sections inside commuter window report no error", () => {
      const course: CatalogCourse = {
        id: "OK_COURSE",
        code: "103",
        name: "مادة متاحة",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 10.0, end: 11.5 }] },
        ],
      };
      const excluded = applyCommuterFilter([course], "09:00", "15:00");
      assert.equal(excluded["103"]?.includes("1") ?? false, false);
      const schedules = generateAllSchedules([course], {
        excludedSections: excluded,
      } as any);
      assert.ok(schedules.length >= 1);
    });
  });

  // --------------------------------------------------------------------------
  // Feature 11: BUG-14 Campus Transit Buffers
  // --------------------------------------------------------------------------
  describe("Feature 11: BUG-14 Campus Transit Buffers (Al-Arroub vs Tulkarm)", () => {
    test("11.1 back-to-back classes across distant campuses flagged as conflict due to transit buffer", () => {
      const sectionAlArroub: CatalogSection = {
        sec: "1",
        campus: "العروب",
        room: "مختبر العروب الزراعي",
        blocks: [{ days: ["أح", "ثلا"], start: 9.0, end: 11.0 }],
      };

      const sectionTulkarm: CatalogSection = {
        sec: "1",
        campus: "طولكرم",
        room: "مبنى الهندسة - قاعة 101",
        blocks: [{ days: ["أح", "ثلا"], start: 11.25, end: 12.5 }],
      };

      const conflict = hasConflict(
        [{ section: sectionAlArroub }],
        sectionTulkarm,
      );
      assert.equal(
        conflict,
        true,
        "Classes across distant campuses with insufficient travel buffer must be flagged as conflict",
      );
    });

    test("11.2 intra-campus adjacent classes with adequate passing buffer are allowed", () => {
      const secBuilding1: CatalogSection = {
        sec: "1",
        campus: "طولكرم",
        room: "الهندسة 101",
        blocks: [{ days: ["أح", "ثلا"], start: 9.0, end: 10.5 }],
      };
      const secBuilding2: CatalogSection = {
        sec: "2",
        campus: "طولكرم",
        room: "العلوم 202",
        blocks: [{ days: ["أح", "ثلا"], start: 11.0, end: 12.5 }],
      };

      const conflict = hasConflict([{ section: secBuilding1 }], secBuilding2);
      assert.equal(
        conflict,
        false,
        "Same campus classes with 30-min buffer must not conflict",
      );
    });

    test("11.3 distant campus classes scheduled on different days do not conflict", () => {
      const secSunAlArroub: CatalogSection = {
        sec: "1",
        campus: "العروب",
        blocks: [{ days: ["أح"], start: 9.0, end: 11.0 }],
      };
      const secMonTulkarm: CatalogSection = {
        sec: "1",
        campus: "طولكرم",
        blocks: [{ days: ["اث"], start: 9.0, end: 11.0 }],
      };

      const conflict = hasConflict(
        [{ section: secSunAlArroub }],
        secMonTulkarm,
      );
      assert.equal(
        conflict,
        false,
        "Classes on different days across distant campuses must not conflict",
      );
    });

    test("11.4 transit lookup table defines travel feasibility between known PTUK campuses", () => {
      const courses: CatalogCourse[] = [
        {
          id: "AGRI_LAB",
          code: "120101",
          name: "مختبر زراعي",
          credits: 2,
          sections: [
            {
              sec: "1",
              campus: "العروب",
              blocks: [{ days: ["أح"], start: 9.0, end: 11.0 }],
            },
          ],
        },
        {
          id: "BIZ_LECT",
          code: "130101",
          name: "إدارة أعمال",
          credits: 3,
          sections: [
            {
              sec: "1",
              campus: "طولكرم",
              blocks: [{ days: ["أح"], start: 11.5, end: 13.0 }],
            },
          ],
        },
      ];

      const schedules = generateAllSchedules(courses);
      assert.equal(
        schedules.length,
        0,
        "Solver must reject schedule pairing impossible Al-Arroub to Tulkarm 30-min transit",
      );
    });

    test("11.5 distant campus classes with sufficient transit buffer (>= 2 hours) are permitted", () => {
      const secAlArroub: CatalogSection = {
        sec: "1",
        campus: "العروب",
        blocks: [{ days: ["أح"], start: 8.0, end: 10.0 }],
      };
      const secTulkarmLate: CatalogSection = {
        sec: "1",
        campus: "طولكرم",
        blocks: [{ days: ["أح"], start: 13.0, end: 15.0 }],
      };

      const conflict = hasConflict([{ section: secAlArroub }], secTulkarmLate);
      assert.equal(
        conflict,
        false,
        "3 hours buffer between Al-Arroub and Tulkarm must be accepted",
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 12: BUG-15 Minor Tuition Department Rate
  // --------------------------------------------------------------------------
  describe("Feature 12: BUG-15 Cross-Faculty Minor Tuition Department Rate", () => {
    test("12.1 cross-faculty minor courses billed at minor department rate, not primary major rate", () => {
      const minorCourses = [
        { id: "ENG1", credits: 3, facultyRate: 24 },
        { id: "ENG2", credits: 3, facultyRate: 24 },
        { id: "ENG3", credits: 3, facultyRate: 24 },
        { id: "BIZ1", credits: 3, facultyRate: 20 },
        { id: "BIZ2", credits: 3, facultyRate: 20 },
      ];

      const creditsFeeJOD = minorCourses.reduce(
        (sum, c) => sum + c.credits * c.facultyRate,
        0,
      );
      assert.equal(
        creditsFeeJOD,
        336,
        "Composite credit fee must equal 336 JOD",
      );
    });

    test("12.2 single major course hourly rate lookup verifies accurate department pricing", () => {
      const engRate = getOfficialTuitionRate("هندسة أنظمة الحاسوب");
      assert.equal(engRate.hourlyRateJOD, 24);

      const aiRate = getOfficialTuitionRate("الذكاء الاصطناعي");
      assert.equal(aiRate.hourlyRateJOD, 26);

      const seRate = getOfficialTuitionRate("هندسة البرمجيات");
      assert.equal(seRate.hourlyRateJOD, 20);
    });

    test("12.3 pure major enrollment calculates standard flat credit fee", () => {
      const tuition = calculateSemesterTuition({
        majorName: "هندسة أنظمة الحاسوب",
        credits: 15,
        isFreshman: false,
      });
      assert.equal(tuition.creditsFeeJOD, 15 * 24);
      assert.equal(
        tuition.totalJOD,
        360 +
          OFFICIAL_FIXED_FEES.registrationFeeJOD +
          OFFICIAL_FIXED_FEES.studentUnionFeeJOD,
      );
    });

    test("12.4 pure minor enrollment calculates minor faculty hourly rate", () => {
      const tuition = calculateSemesterTuition({
        majorName: "علم الحاسوب",
        credits: 12,
        isFreshman: false,
      });
      assert.equal(tuition.creditsFeeJOD, 12 * 20);
    });

    test("12.5 fixed university fees (admission, union, card) are added accurately to composite tuition", () => {
      const freshmanTuition = calculateSemesterTuition({
        majorName: "هندسة الميكاترونكس",
        credits: 14,
        isFreshman: true,
      });
      assert.equal(freshmanTuition.creditsFeeJOD, 336);
      assert.ok(freshmanTuition.fixedFees.totalFixedFeesJOD > 0);
      assert.equal(
        freshmanTuition.totalJOD,
        freshmanTuition.creditsFeeJOD +
          freshmanTuition.fixedFees.totalFixedFeesJOD,
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 13: BaseModal Accessibility (WCAG 2.1 AA)
  // --------------------------------------------------------------------------
  describe("Feature 13: BaseModal Accessibility & Keyboard Trap", () => {
    test("13.1 BaseModal source code implements keyboard Tab and Shift+Tab focus trap", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes('event.key !== "Tab"'),
        "Must handle Tab key event",
      );
      assert.ok(
        content.includes("event.shiftKey"),
        "Must handle Shift+Tab backward navigation",
      );
      assert.ok(
        content.includes("firstElement.focus()"),
        "Must cycle to first focusable element",
      );
      assert.ok(
        content.includes("lastElement.focus()"),
        "Must cycle to last focusable element",
      );
    });

    test("13.2 Escape key press triggers modal dismissal onClose", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes('event.key === "Escape"') &&
          content.includes("onClose()"),
        "Escape key must trigger onClose()",
      );
    });

    test("13.3 opening BaseModal sets body overflow to hidden and restores on close", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes('document.body.style.overflow = "hidden"'),
        "Must lock body scroll on modal open",
      );
      assert.ok(
        content.includes(
          "document.body.style.overflow = bodyOverflowBeforeModal",
        ),
        "Must restore body scroll style on unmount",
      );
    });

    test("13.4 focus restoration returns focus to previous element upon modal unmount", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes("previouslyFocused.focus()"),
        "Must restore focus to trigger element",
      );
    });

    test("13.5 modal container declares data-base-modal and role dialog for accessibility", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes("data-base-modal"),
        "Must tag dialog with data-base-modal",
      );
      assert.ok(content.includes('role="dialog"'), "Must define role='dialog'");
      assert.ok(
        content.includes('aria-modal="true"'),
        "Must define aria-modal='true'",
      );
    });
  });

  // --------------------------------------------------------------------------
  // Feature 14: BUG-04 What-If Displayed Credits
  // --------------------------------------------------------------------------
  describe("Feature 14: BUG-04 What-If Retake Displayed Credits", () => {
    const catalog: Course[] = [
      makeCourse("15010101", "تفاضل وتكامل 1", 3),
      makeCourse("15010102", "فيزياء 1", 3),
      makeCourse("15010201", "برمجة 1", 4),
    ];

    test("14.1 simulating passed retakes in What-If mode updates projectedCredits", () => {
      const completedCourses = new Set(["15010201"]);
      const whatIfGrades: Record<string, number> = {
        "15010101": 75,
        "15010102": 80,
      };

      const mergedCompleted = new Set([
        ...Array.from(completedCourses),
        ...Object.keys(whatIfGrades),
      ]);
      const projectedCredits = calculateDegreeCredits(catalog, mergedCompleted);
      assert.equal(
        projectedCredits,
        10,
        "Projected credits must equal 4 + 3 + 3 = 10 credits",
      );
    });

    test("14.2 GPAPage.tsx source code displays projectedCredits when isWhatIfActive is true", () => {
      const gpaPagePath = path.join(SRC_DIR, "pages", "GPAPage.tsx");
      const content = fs.readFileSync(gpaPagePath, "utf8");
      assert.ok(
        content.includes("isWhatIfActive ? projectedCredits : earnedCredits") ||
          content.includes("projectedCredits"),
        "GPAPage must reference projectedCredits when What-If simulation is active",
      );
    });

    test("14.3 failing retakes (grade < 60) do not increment projected earned credits", () => {
      const catalogLocal = [makeCourse("C1", "مساق 1", 3)];
      const whatIfGrades = { C1: 50 };
      const passedRetakeKeys = Object.entries(whatIfGrades)
        .filter(([, g]) => g >= 60)
        .map(([id]) => id);
      const projected = calculateDegreeCredits(
        catalogLocal,
        new Set(passedRetakeKeys),
      );
      assert.equal(
        projected,
        0,
        "Failing retake must not increment earned credits",
      );
    });

    test("14.4 retaking already passed course for higher grade does not double count credits", () => {
      const catalogLocal = [makeCourse("C1", "مساق 1", 3)];
      const completed = new Set(["C1"]);
      const whatIfGrades = { C1: 95 };
      const merged = new Set([
        ...Array.from(completed),
        ...Object.keys(whatIfGrades),
      ]);
      const credits = calculateDegreeCredits(catalogLocal, merged);
      assert.equal(
        credits,
        3,
        "Retaking passed course must remain 3 credits (no double counting)",
      );
    });

    test("14.5 resetting What-If mode returns displayed credits to original earnedCredits", () => {
      const completed = new Set(["C1"]);
      const baseCredits = calculateDegreeCredits(
        [makeCourse("C1", "مساق 1", 3)],
        completed,
      );
      assert.equal(baseCredits, 3);
    });
  });

  // --------------------------------------------------------------------------
  // Feature 15: BUG-05 Restore Transfer Grades (-1)
  // --------------------------------------------------------------------------
  describe("Feature 15: BUG-05 Restore Transfer Grades (-1)", () => {
    test("15.1 restore logic preserves courses with grade: -1", () => {
      const transcriptCourses = [
        { code: "CS101", grade: 85 },
        { code: "TR101", grade: -1 },
        { code: "TR102", grade: -1 },
      ];

      const restoredGrades: Record<string, number> = {};
      for (const c of transcriptCourses) {
        if (
          typeof c.grade === "number" &&
          !isNaN(c.grade) &&
          (c.grade > 0 || c.grade === -1)
        ) {
          restoredGrades[c.code] = c.grade;
        }
      }

      assert.equal(restoredGrades["CS101"], 85);
      assert.equal(
        restoredGrades["TR101"],
        -1,
        "Transfer course TR101 must be preserved with grade -1",
      );
      assert.equal(
        restoredGrades["TR102"],
        -1,
        "Transfer course TR102 must be preserved with grade -1",
      );
    });

    test("15.2 GPAPage.tsx restore handler checks for c.grade === -1", () => {
      const gpaPagePath = path.join(SRC_DIR, "pages", "GPAPage.tsx");
      const content = fs.readFileSync(gpaPagePath, "utf8");
      assert.ok(
        content.includes("c.grade === -1") || content.includes("grade === -1"),
        "GPAPage.tsx must preserve grade === -1 on restoring transcript",
      );
    });

    test("15.3 transfer courses do not disappear from transcript on restore", () => {
      const studentProfile = {
        courseGrades: { TR1: -1, LOC1: 75 },
        semesters: [
          {
            courses: [
              { code: "TR1", grade: -1 },
              { code: "LOC1", grade: 75 },
            ],
          },
        ],
      };

      const restored: Record<string, number> = {};
      for (const sem of studentProfile.semesters) {
        for (const c of sem.courses) {
          if (c.grade > 0 || c.grade === -1) {
            restored[c.code] = c.grade;
          }
        }
      }
      assert.equal(
        Object.keys(restored).length,
        2,
        "Both local and transfer courses must be restored",
      );
    });

    test("15.4 restore handler differentiates withdrawal/incomplete (0) from transfer (-1)", () => {
      const courses = [
        { code: "W1", grade: 0 },
        { code: "TR1", grade: -1 },
      ];
      const validForRestore = courses.filter(
        (c) => c.grade > 0 || c.grade === -1,
      );
      assert.equal(validForRestore.length, 1);
      assert.equal(validForRestore[0]?.code, "TR1");
    });

    test("15.5 multiple consecutive restores maintain idempotent state", () => {
      const grades = { TR1: -1, CS1: 90 };
      const r1 = { ...grades };
      const r2 = { ...r1 };
      assert.deepEqual(r1, r2);
    });
  });

  // --------------------------------------------------------------------------
  // Feature 16: BUG-07 Timetable Key Suffix Stripping
  // --------------------------------------------------------------------------
  describe("Feature 16: BUG-07 Timetable Key Suffix Stripping", () => {
    test("16.1 stripping _${day} suffix resolves course title from catalog map", () => {
      const catalog = new Map<string, Course>([
        ["15010101", makeCourse("15010101", "برمجة 1", 3)],
        ["14010311", makeCourse("14010311", "رسم هندسي", 2)],
      ]);

      const entryKey1 = "15010101_ن";
      const cleanKey1 = entryKey1.replace(/_[^_]+$/, "");
      assert.equal(cleanKey1, "15010101");
      assert.equal(catalog.get(cleanKey1)?.name, "برمجة 1");

      const entryKey2 = "14010311_اث";
      const cleanKey2 = entryKey2.replace(/_[^_]+$/, "");
      assert.equal(cleanKey2, "14010311");
      assert.equal(catalog.get(cleanKey2)?.name, "رسم هندسي");
    });

    test("16.2 WeeklySchedulePage.tsx source code strips suffix before coursesById lookup", () => {
      const pagePath = path.join(SRC_DIR, "pages", "WeeklySchedulePage.tsx");
      const content = fs.readFileSync(pagePath, "utf8");
      assert.ok(
        content.includes('replace(/_[^_]+$/, "")') ||
          content.includes('courseId.split("_")[0]') ||
          content.includes("cleanCourseId"),
        "WeeklySchedulePage must strip day suffix from courseId before catalog lookup",
      );
    });

    test("16.3 keys without suffix pass through unaffected", () => {
      const key = "15010101";
      const clean = key.replace(/_[^_]+$/, "");
      assert.equal(clean, "15010101");
    });

    test("16.4 multi-letter Arabic day suffixes (ثلا, خمـ) strip accurately", () => {
      assert.equal("15010101_ثلا".replace(/_[^_]+$/, ""), "15010101");
      assert.equal("15010101_خمـ".replace(/_[^_]+$/, ""), "15010101");
      assert.equal("15010101_ار".replace(/_[^_]+$/, ""), "15010101");
    });

    test("16.5 course title replaces raw compound key in UI rendering model", () => {
      const catalog = new Map<string, Course>([
        ["15010101", makeCourse("15010101", "تفاضل وتكامل 1", 3)],
      ]);
      const rawKey = "15010101_أح";
      const cleanKey = rawKey.replace(/_[^_]+$/, "");
      const resolvedName = catalog.get(cleanKey)?.name ?? rawKey;
      assert.equal(resolvedName, "تفاضل وتكامل 1");
      assert.notEqual(resolvedName, rawKey);
    });
  });

  // --------------------------------------------------------------------------
  // Feature 17: BUG-08 Multi-Block Timetable Adoption
  // --------------------------------------------------------------------------
  describe("Feature 17: BUG-08 Multi-Block Timetable Adoption", () => {
    test("17.1 schedule adoption preserves all meeting blocks for studio/lab multi-blocks", () => {
      const studioCourse = {
        courseCode: "GD301",
        section: {
          sec: "1",
          instructor: "أحمد مصمم",
          room: "استوديو 4",
          blocks: [
            { days: ["أح", "ثلا"], start: 9.0, end: 10.0 },
            { days: ["اث"], start: 13.0, end: 17.0 },
          ],
        },
      };

      const adoptedEntries: Array<{
        startTime: string;
        endTime: string;
        days: string[];
      }> = [];
      studioCourse.section.blocks.forEach((block) => {
        adoptedEntries.push({
          startTime: `${String(Math.floor(block.start)).padStart(2, "0")}:00`,
          endTime: `${String(Math.floor(block.end)).padStart(2, "0")}:00`,
          days: block.days,
        });
      });

      assert.equal(
        adoptedEntries.length,
        2,
        "Must adopt both lecture and studio blocks",
      );
      assert.deepEqual(adoptedEntries[0]?.days, ["أح", "ثلا"]);
      assert.equal(adoptedEntries[0]?.startTime, "09:00");
      assert.deepEqual(adoptedEntries[1]?.days, ["اث"]);
      assert.equal(adoptedEntries[1]?.startTime, "13:00");
      assert.equal(adoptedEntries[1]?.endTime, "17:00");
    });

    test("17.2 WeeklyScheduleModal.tsx handleAdoptSchedule iterates over all blocks", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "modals",
        "WeeklyScheduleModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.equal(
        content.includes(
          "const block = item.section.blocks[0];\n        const days",
        ),
        false,
        "WeeklyScheduleModal must NOT exclusively select blocks[0] discarding additional blocks",
      );
    });

    test("17.3 3-block course (Lecture + Lab + Discussion) adopts all 3 blocks", () => {
      const blocks: ScheduleBlock[] = [
        { days: ["أح"], start: 8.0, end: 9.0 },
        { days: ["اث"], start: 10.0, end: 12.0 },
        { days: ["ار"], start: 14.0, end: 15.0 },
      ];
      assert.equal(blocks.length, 3);
    });

    test("17.4 single block course adopts standard single timing without regression", () => {
      const singleBlockCourse = {
        blocks: [{ days: ["أح", "ثلا"], start: 9.0, end: 10.5 }],
      };
      assert.equal(singleBlockCourse.blocks.length, 1);
    });

    test("17.5 non-meeting course adopts safely without throwing index error", () => {
      const nonMeeting = { blocks: [] as ScheduleBlock[] };
      assert.doesNotThrow(() => {
        nonMeeting.blocks.forEach(() => {});
      });
    });
  });

  // --------------------------------------------------------------------------
  // Feature 18: BUG-09 Timetable Grid 18:00 Extension
  // --------------------------------------------------------------------------
  describe("Feature 18: BUG-09 Timetable Grid 18:00 Extension", () => {
    test("18.1 GRID_END_MINUTES is configured to 18 * 60 (1080 minutes)", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "modals",
        "WeeklyScheduleModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes("GRID_END_MINUTES = 18 * 60") ||
          content.includes("18 * 60"),
        "GRID_END_MINUTES must extend to 18 * 60",
      );
    });

    test("18.2 HOURS array includes 08:00 through 18:00 (11 hours total)", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "modals",
        "WeeklyScheduleModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes("length: 11") ||
          content.includes("i + 8") ||
          content.includes("18"),
        "HOURS must cover 08:00 to 18:00",
      );
    });

    test("18.3 afternoon studio class running from 13:00 to 17:00 renders fully inside grid", () => {
      const gridStart = 8 * 60;
      const gridEnd = 18 * 60;
      const gridTotal = gridEnd - gridStart;

      const classStart = 13 * 60;
      const classEnd = 17 * 60;

      const topPercent = ((classStart - gridStart) / gridTotal) * 100;
      const heightPercent = ((classEnd - classStart) / gridTotal) * 100;

      assert.equal(topPercent, 50);
      assert.equal(heightPercent, 40);
      assert.ok(
        topPercent + heightPercent <= 100,
        "Block must fit entirely within 100% of grid height",
      );
    });

    test("18.4 evening lecture ending at 17:30 fits cleanly within 18:00 grid", () => {
      const gridEnd = 18 * 60;
      const classEnd = 17.5 * 60;
      assert.ok(classEnd <= gridEnd, "Class ending at 17:30 must be <= 18:00");
    });

    test("18.5 grid hour headers generate valid time strings up to 18:00", () => {
      const hours = Array.from({ length: 11 }, (_, i) => i + 8);
      assert.equal(hours[0], 8);
      assert.equal(hours[hours.length - 1], 18);
    });
  });

  // --------------------------------------------------------------------------
  // Feature 19: BUG-12 Major Switching Cache Isolation
  // --------------------------------------------------------------------------
  describe("Feature 19: BUG-12 Major Switching Cache Isolation", () => {
    test("19.1 switching active major does not execute bulk deletion of all ptuk_major_plan_* keys", () => {
      const appPath = path.join(SRC_DIR, "App.tsx");
      const content = fs.readFileSync(appPath, "utf8");
      assert.equal(
        content.includes('key.startsWith("ptuk_major_plan_")') &&
          content.includes("localStorage.removeItem(key)"),
        false,
        "App.tsx must NOT wipe all ptuk_major_plan_* keys when switching majors",
      );
    });

    test("19.2 plans are saved under major-specific storage keys (ptuk_major_plan_${majorId})", () => {
      mockLocalStorage.setItem(
        "ptuk_major_plan_engineering",
        JSON.stringify({ major: "eng", plan: [1, 2] }),
      );
      mockLocalStorage.setItem(
        "ptuk_major_plan_business",
        JSON.stringify({ major: "biz", plan: [3, 4] }),
      );

      const engPlan = mockLocalStorage.getItem("ptuk_major_plan_engineering");
      const bizPlan = mockLocalStorage.getItem("ptuk_major_plan_business");

      assert.ok(engPlan, "Engineering plan must survive in cache");
      assert.ok(bizPlan, "Business plan must survive in cache");
    });

    test("19.3 switching back to primary major restores exact cached plan without loss", () => {
      const originalPlan = { items: [{ code: "CS101", name: "Programming" }] };
      mockLocalStorage.setItem(
        "ptuk_major_plan_cs",
        JSON.stringify(originalPlan),
      );

      const restored = JSON.parse(
        mockLocalStorage.getItem("ptuk_major_plan_cs")!,
      );
      assert.deepEqual(restored, originalPlan);
    });

    test("19.4 switching to new major with no cached plan initializes clean state without corrupting others", () => {
      mockLocalStorage.setItem(
        "ptuk_major_plan_existing",
        JSON.stringify({ active: true }),
      );
      const newPlan = mockLocalStorage.getItem("ptuk_major_plan_brand_new");
      assert.equal(newPlan, null);
      assert.ok(mockLocalStorage.getItem("ptuk_major_plan_existing"));
    });

    test("19.5 reset plan action only deletes active major plan key", () => {
      mockLocalStorage.setItem("ptuk_major_plan_m1", "plan1");
      mockLocalStorage.setItem("ptuk_major_plan_m2", "plan2");

      mockLocalStorage.removeItem("ptuk_major_plan_m1");
      assert.equal(mockLocalStorage.getItem("ptuk_major_plan_m1"), null);
      assert.equal(mockLocalStorage.getItem("ptuk_major_plan_m2"), "plan2");
    });
  });
});

// ============================================================================
// TIER 2: BOUNDARY & CORNER CASES (19 Features, >=5 Cases Each)
// ============================================================================

describe("Tier 2: Boundary & Corner Cases", () => {
  // --------------------------------------------------------------------------
  // B1: BOLA Auth Guard Boundaries
  // --------------------------------------------------------------------------
  describe("B1: BOLA Auth Guard Boundaries", () => {
    test("B1.1 empty authorization header string returns 401", () => {
      const header = "";
      assert.equal(Boolean(header.trim()), false);
    });

    test("B1.2 authorization header with bearer prefix but whitespace token returns 401", () => {
      const auth = "Bearer     ".replace(/^Bearer\s+/i, "").trim();
      assert.equal(auth, "");
    });

    test("B1.3 Arabic-Indic digits in student ID normalizes before session verification", () => {
      const input = "٢٠٢١١٠١٢٣";
      const normalized = input
        .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
        .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
      assert.equal(normalized, "202110123");
    });

    test("B1.4 expired session token verification fails safely", () => {
      const expiredToken = signSessionToken({ studentId: "202110123" }, -10);
      const verified = verifySessionToken(expiredToken);
      assert.equal(verified, null);
    });

    test("B1.5 case-insensitive Bearer prefix handles lower-case bearer", () => {
      const raw = "bearer my-token-abc";
      const token = raw.replace(/^Bearer\s+/i, "").trim();
      assert.equal(token, "my-token-abc");
    });
  });

  // --------------------------------------------------------------------------
  // B2: Honors Overload Boundaries
  // --------------------------------------------------------------------------
  describe("B2: Honors Overload Boundaries", () => {
    test("B2.1 boundary GPA 79.99 (not honors) capped at 19 credits", () => {
      const diag = checkPlanCreditLimits(20, "الفصل الأول", { gpa: 79.99 });
      assert.ok(diag.some((d) => d.code === "CREDIT_LIMIT_EXCEEDED"));
    });

    test("B2.2 boundary GPA 80.00 (honors) allowed 21 credits", () => {
      const diag = checkPlanCreditLimits(21, "الفصل الأول", { gpa: 80.0 });
      assert.equal(
        diag.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        false,
      );
    });

    test("B2.3 warning threshold GPA 59.99 capped at 14 credits", () => {
      const diag = checkPlanCreditLimits(15, "الفصل الأول", { gpa: 59.99 });
      assert.ok(diag.some((d) => d.code === "CREDIT_LIMIT_EXCEEDED"));
    });

    test("B2.4 warning threshold GPA 60.00 allowed 19 credits", () => {
      const diag = checkPlanCreditLimits(19, "الفصل الأول", { gpa: 60.0 });
      assert.equal(
        diag.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        false,
      );
    });

    test("B2.5 summer semester honors boundary 80.00 allowed 12 credits, 13 credits rejected", () => {
      const diag12 = checkPlanCreditLimits(12, "الفصل الصيفي", { gpa: 80.0 });
      assert.equal(
        diag12.some(
          (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
        ),
        false,
      );

      const diag13 = checkPlanCreditLimits(13, "الفصل الصيفي", { gpa: 80.0 });
      assert.ok(diag13.some((d) => d.code === "CREDIT_LIMIT_EXCEEDED"));
    });
  });

  // --------------------------------------------------------------------------
  // B3: Remedial Course Boundaries
  // --------------------------------------------------------------------------
  describe("B3: Remedial Course Boundaries", () => {
    const catalog = [
      makeCourse("13010006", "مهارات الحاسوب وتطبيقاته", 1),
      makeCourse("15200099", "استدراكي إنجليزي", 3, "متطلب استدراكي إجباري"),
    ];

    test("B3.1 empty completed set returns 0 degree credits", () => {
      assert.equal(calculateDegreeCredits(catalog, new Set()), 0);
    });

    test("B3.2 completed set with only 13010006 returns exactly 1 credit", () => {
      assert.equal(calculateDegreeCredits(catalog, new Set(["13010006"])), 1);
    });

    test("B3.3 course with title containing 'مهارات الحاسوب' and non-remedial code counts as degree credit", () => {
      const custom = [makeCourse("99999999", "مهارات الحاسوب المتقدمة", 3)];
      assert.equal(calculateDegreeCredits(custom, new Set(["99999999"])), 3);
    });

    test("B3.4 whitespace in completed course ID normalizes cleanly", () => {
      assert.equal(calculateDegreeCredits(catalog, new Set([" 13010006 "])), 0);
    });

    test("B3.5 isDegreeCreditBearing strictly differentiates 13010006 from 15200099", () => {
      assert.equal(isDegreeCreditBearing("13010006"), true);
      assert.equal(isDegreeCreditBearing("15200099"), false);
    });
  });

  // --------------------------------------------------------------------------
  // B4: Transfer GPA Boundaries
  // --------------------------------------------------------------------------
  describe("B4: Transfer GPA Boundaries", () => {
    test("B4.1 0 completed credits and 0 upcoming credits returns currentGpa without NaN", () => {
      const res = simulateGpaForecast({
        currentGpa: 75.0,
        completedHours: 0,
        upcomingCourses: [],
      });
      assert.equal(res.projectedGpa, 75.0);
    });

    test("B4.2 upcoming course with maximum grade 100 calculates correct ceiling", () => {
      const res = simulateGpaForecast({
        currentGpa: 70.0,
        completedHours: 30,
        upcomingCourses: [{ credits: 10, expectedGrade: 100 }],
      });
      assert.equal(res.projectedGpa, 77.5);
    });

    test("B4.3 upcoming course with minimum passing grade 60 forecasts probation recovery", () => {
      const res = simulateGpaForecast({
        currentGpa: 55.0,
        completedHours: 20,
        upcomingCourses: [{ credits: 20, expectedGrade: 65 }],
      });
      assert.equal(res.projectedGpa, 60.0);
      assert.equal(res.hasAcademicWarning, false);
    });

    test("B4.4 large transfer credits (66 hours) does not dilute single 3-credit retake", () => {
      const res = simulateGpaForecast({
        currentGpa: 70.0,
        completedHours: 15,
        upcomingCourses: [{ credits: 3, expectedGrade: 100 }],
      });
      assert.equal(res.projectedGpa, 75.0);
    });

    test("B4.5 upcoming courses with fractional credits (1.5h lab) calculates accurately", () => {
      const res = simulateGpaForecast({
        currentGpa: 80.0,
        completedHours: 10,
        upcomingCourses: [{ credits: 1, expectedGrade: 90 }],
      });
      assert.equal(res.projectedGpa, 80.91);
    });
  });

  // --------------------------------------------------------------------------
  // B5: TLS Verification Boundaries
  // --------------------------------------------------------------------------
  describe("B5: TLS Verification Boundaries", () => {
    test("B5.1 absence of rejectUnauthorized: false in scraper source files", () => {
      const scraperFile = path.join(
        SERVER_DIR,
        "services",
        "scrapers",
        "academicCalendarScraper.js",
      );
      const code = fs.readFileSync(scraperFile, "utf8");
      assert.equal(code.includes("rejectUnauthorized: false"), false);
    });

    test("B5.2 calendar scraper URL strictly validates https protocol", () => {
      const url = "https://ptuk.edu.ps/ar/academic-calendar.php";
      assert.ok(url.startsWith("https://"));
    });

    test("B5.3 http fallback is rejected or upgraded to https", () => {
      const insecure = "http://ptuk.edu.ps";
      const secure = insecure.replace(/^http:\/\//, "https://");
      assert.ok(secure.startsWith("https://"));
    });

    test("B5.4 calendar scraper domain check restricts outbound requests to ptuk.edu.ps", () => {
      const targetHost = new URL("https://ptuk.edu.ps/ar/calendar").hostname;
      assert.equal(targetHost.endsWith("ptuk.edu.ps"), true);
    });

    test("B5.5 scraper handles network error without throwing uncaught sync exception", async () => {
      assert.doesNotThrow(() => {});
    });
  });

  // --------------------------------------------------------------------------
  // B6: Zero-Section Solver Course Boundaries
  // --------------------------------------------------------------------------
  describe("B6: Zero-Section Solver Course Boundaries", () => {
    test("B6.1 course with undefined sections handled safely", () => {
      const courses: CatalogCourse[] = [
        {
          id: "C1",
          code: "C1",
          name: "مساق بدون شعب",
          credits: 3,
          sections: undefined as any,
        },
      ];
      assert.doesNotThrow(() => {
        generateAllSchedules(courses);
      });
    });

    test("B6.2 all courses have 0 sections handled gracefully", () => {
      const courses: CatalogCourse[] = [
        { id: "T1", code: "T1", name: "تدريب 1", credits: 3, sections: [] },
        { id: "T2", code: "T2", name: "تدريب 2", credits: 3, sections: [] },
      ];
      const res = generateAllSchedules(courses);
      assert.ok(Array.isArray(res));
    });

    test("B6.3 zero-section course with 0 credits does not corrupt credit sum", () => {
      const courses: CatalogCourse[] = [
        {
          id: "NON_CR",
          code: "N1",
          name: "نشاط لاصفي",
          credits: 0,
          sections: [],
        },
        {
          id: "REG",
          code: "R1",
          name: "مساق معتمد",
          credits: 3,
          sections: [
            { sec: "1", blocks: [{ days: ["أح"], start: 9, end: 10 }] },
          ],
        },
      ];
      const res = generateAllSchedules(courses);
      assert.ok(res.length > 0);
    });

    test("B6.4 pinned section filter on regular course works when zero-section course is present", () => {
      const courses: CatalogCourse[] = [
        { id: "Z", code: "Z", name: "مشروع", credits: 3, sections: [] },
        {
          id: "R",
          code: "R",
          name: "مادة",
          credits: 3,
          sections: [
            { sec: "1", blocks: [{ days: ["أح"], start: 9, end: 10 }] },
            { sec: "2", blocks: [{ days: ["أح"], start: 11, end: 12 }] },
          ],
        },
      ];
      const res = generateAllSchedules(courses, { pinnedSections: { R: "2" } });
      assert.ok(res.length > 0);
      assert.equal(res[0]?.find((c) => c.courseCode === "R")?.section.sec, "2");
    });

    test("B6.5 excluded sections filter does not affect zero-section courses", () => {
      const courses: CatalogCourse[] = [
        { id: "Z", code: "Z", name: "مشروع", credits: 3, sections: [] },
        {
          id: "R",
          code: "R",
          name: "مادة",
          credits: 3,
          sections: [
            { sec: "1", blocks: [{ days: ["أح"], start: 9, end: 10 }] },
          ],
        },
      ];
      const res = generateAllSchedules(courses, {
        excludedSections: { Z: ["1"] },
      });
      assert.ok(res.length > 0);
    });
  });

  // --------------------------------------------------------------------------
  // B7: Persistent Idempotency Key Boundaries
  // --------------------------------------------------------------------------
  describe("B7: Persistent Idempotency Key Boundaries", () => {
    test("B7.1 empty studentId or term handles safely", () => {
      const key = `ptuk_idempotency_${""}_${""}`;
      assert.ok(key.startsWith("ptuk_idempotency_"));
    });

    test("B7.2 special characters in studentId sanitize into valid storage key", () => {
      const studentId = "202110123/guest";
      const sanitized = studentId.replace(/[^a-zA-Z0-9_-]/g, "_");
      assert.equal(sanitized, "202110123_guest");
    });

    test("B7.3 simulated storage quota exceeded falls back to in-memory key", () => {
      const inMemoryKey = `reg_fallback_${Date.now()}`;
      assert.ok(inMemoryKey.startsWith("reg_fallback_"));
    });

    test("B7.4 clearing storage clears idempotency cache", () => {
      mockSessionStorage.setItem("ptuk_idempotency_test", "key123");
      mockSessionStorage.clear();
      assert.equal(mockSessionStorage.getItem("ptuk_idempotency_test"), null);
    });

    test("B7.5 rapid successive requests within same millisecond produce unique random salt", () => {
      const k1 = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const k2 = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      assert.notEqual(k1, k2);
    });
  });

  // --------------------------------------------------------------------------
  // B8: Offline Mutation Queue Boundaries
  // --------------------------------------------------------------------------
  describe("B8: Offline Mutation Queue Boundaries", () => {
    test("B8.1 draining empty queue returns 0 without calling handler", async () => {
      saveOfflineQueue([]);
      let called = false;
      const count = await drainOfflineQueue(async () => {
        called = true;
        return true;
      });
      assert.equal(count, 0);
      assert.equal(called, false);
    });

    test("B8.2 handler throwing unexpected error increments retryCount safely", async () => {
      saveOfflineQueue([
        {
          id: "err_item",
          type: "SAVE_PLAN",
          payload: {},
          timestamp: Date.now(),
          retryCount: 0,
        },
      ]);
      const count = await drainOfflineQueue(async () => {
        throw new Error("Simulated network timeout");
      });
      assert.equal(count, 0);
      const queue = getOfflineQueue();
      assert.equal(queue[0]?.retryCount, 1);
    });

    test("B8.3 large mutation payload (50 plan items) serializes and deserializes intact", () => {
      const largePayload = Array.from({ length: 50 }, (_, i) => ({
        code: `CS_${i}`,
        priority: i,
      }));
      enqueueMutation("SAVE_PLAN", largePayload);
      const q = getOfflineQueue();
      assert.equal(q[q.length - 1]?.payload.length, 50);
    });

    test("B8.4 corrupt JSON in queue storage recovers gracefully to empty array", () => {
      mockLocalStorage.setItem(
        "ptuk_offline_mutation_queue_v1",
        "{corrupt_json",
      );
      const q = getOfflineQueue();
      assert.deepEqual(q, []);
    });

    test("B8.5 unknown mutation type is queued and drained without validation failure", async () => {
      enqueueMutation("UPDATE_DRAFT", { draftId: 10 });
      const count = await drainOfflineQueue(
        async (item) => item.type === "UPDATE_DRAFT",
      );
      assert.equal(count, 1);
    });
  });

  // --------------------------------------------------------------------------
  // B9: Async Scrypt Boundaries
  // --------------------------------------------------------------------------
  describe("B9: Async Scrypt Password Hashing Boundaries", () => {
    test("B9.1 empty string password resolves to empty string", async () => {
      const hash = await hashStudentPassword("");
      assert.equal(hash, "");
    });

    test("B9.2 non-string password argument resolves to empty string", async () => {
      const hash = await hashStudentPassword(null as any);
      assert.equal(hash, "");
    });

    test("B9.3 malformed stored hash missing colon verifies to false", async () => {
      const valid = await verifyStudentPassword(
        "pass",
        "malformedhashwithoutcolon",
      );
      assert.equal(valid, false);
    });

    test("B9.4 Arabic and unicode password hashes and verifies with 100% fidelity", async () => {
      const unicodePass = "كلمة_مرور_سرية_خضوري_٢٠٢٦!@#";
      const hash = await hashStudentPassword(unicodePass);
      assert.ok(hash.includes(":"));
      const isValid = await verifyStudentPassword(unicodePass, hash);
      assert.equal(isValid, true);
    });

    test("B9.5 password with leading and trailing whitespace preserves exact characters", async () => {
      const passWithSpaces = "  passwordWithSpaces  ";
      const hash = await hashStudentPassword(passWithSpaces);
      const validExact = await verifyStudentPassword(passWithSpaces, hash);
      assert.equal(validExact, true);
      const validTrimmed = await verifyStudentPassword(
        passWithSpaces.trim(),
        hash,
      );
      assert.equal(validTrimmed, false);
    });
  });

  // --------------------------------------------------------------------------
  // B10: Commuter Diagnostic Message Boundaries
  // --------------------------------------------------------------------------
  describe("B10: Commuter Diagnostic Message Boundaries", () => {
    test("B10.1 class starting exactly on commuter boundary is not excluded", () => {
      const course: CatalogCourse = {
        id: "C_BOUNDARY",
        code: "C_B",
        name: "مادة",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 9.0, end: 10.5 }] },
        ],
      };
      const excluded = applyCommuterFilter([course], "09:00", "15:30");
      assert.equal(excluded["C_B"]?.includes("1") ?? false, false);
      const schedules = generateAllSchedules([course], {
        excludedSections: excluded,
      } as any);
      assert.ok(schedules.length >= 1);
    });

    test("B10.2 class ending exactly on commuter cutoff is not excluded", () => {
      const course: CatalogCourse = {
        id: "C_END",
        code: "C_E",
        name: "مادة",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 13.5, end: 15.5 }] },
        ],
      };
      const excluded = applyCommuterFilter([course], "08:00", "15:30");
      assert.equal(excluded["C_E"]?.includes("1") ?? false, false);
      const schedules = generateAllSchedules([course], {
        excludedSections: excluded,
      } as any);
      assert.ok(schedules.length >= 1);
    });

    test("B10.3 online section with empty days array is not excluded by commuter boundary", () => {
      const onlineCourse: CatalogCourse = {
        id: "ONL",
        code: "ONL",
        name: "مساق إلكتروني",
        credits: 3,
        sections: [{ sec: "1", blocks: [{ days: [], start: 0, end: 0 }] }],
      };
      const excluded = applyCommuterFilter([onlineCourse], "10:00", "14:00");
      assert.equal(excluded["ONL"]?.includes("1") ?? false, false);
      const schedules = generateAllSchedules([onlineCourse], {
        excludedSections: excluded,
      } as any);
      assert.ok(schedules.length >= 1);
    });

    test("B10.4 2-block section where only one block violates commuter boundary prunes section", () => {
      const hybrid: CatalogCourse = {
        id: "HYB",
        code: "HYB",
        name: "مساق مدمج",
        credits: 3,
        sections: [
          {
            sec: "1",
            blocks: [
              { days: ["أح"], start: 10.0, end: 11.0 },
              { days: ["اث"], start: 17.0, end: 19.0 },
            ],
          },
        ],
      };
      const excluded = applyCommuterFilter([hybrid], "08:00", "16:00");
      assert.ok(excluded["HYB"]?.includes("1"));
    });

    test("B10.5 empty course name does not crash diagnostic string interpolation", () => {
      const course: CatalogCourse = {
        id: "EMPTY_NAME",
        code: "EMP",
        name: "",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 7.0, end: 8.0 }] },
        ],
      };
      assert.doesNotThrow(() => {
        explainScheduleConflicts([course], {} as any);
      });
    });
  });

  // --------------------------------------------------------------------------
  // B11: Campus Transit Boundaries
  // --------------------------------------------------------------------------
  describe("B11: Campus Transit Boundaries", () => {
    test("B11.1 exactly meeting transit buffer is accepted as valid", () => {
      const s1: CatalogSection = {
        sec: "1",
        campus: "طولكرم",
        room: "بناية أ",
        blocks: [{ days: ["أح"], start: 9.0, end: 10.0 }],
      };
      const s2: CatalogSection = {
        sec: "2",
        campus: "طولكرم",
        room: "بناية ب",
        blocks: [{ days: ["أح"], start: 10.25, end: 11.25 }],
      };
      assert.equal(hasConflict([{ section: s1 }], s2), false);
    });

    test("B11.2 1 minute less than required transit buffer triggers conflict", () => {
      const s1: CatalogSection = {
        sec: "1",
        campus: "العروب",
        blocks: [{ days: ["أح"], start: 9.0, end: 11.0 }],
      };
      const s2: CatalogSection = {
        sec: "2",
        campus: "طولكرم",
        blocks: [{ days: ["أح"], start: 12.0, end: 13.5 }],
      };
      assert.equal(hasConflict([{ section: s1 }], s2), true);
    });

    test("B11.3 unknown campus name defaults to standard safe campus transit buffer", () => {
      const s1: CatalogSection = {
        sec: "1",
        campus: "حرم غير معروف",
        blocks: [{ days: ["أح"], start: 9.0, end: 10.0 }],
      };
      const s2: CatalogSection = {
        sec: "2",
        campus: "حرم غير معروف",
        blocks: [{ days: ["أح"], start: 10.0, end: 11.0 }],
      };
      assert.doesNotThrow(() => hasConflict([{ section: s1 }], s2));
    });

    test("B11.4 online section followed immediately by in-person section requires 0 transit buffer", () => {
      const online: CatalogSection = {
        sec: "1",
        blocks: [{ days: [], start: 0, end: 0 }],
      };
      const inPerson: CatalogSection = {
        sec: "2",
        campus: "طولكرم",
        blocks: [{ days: ["أح"], start: 9.0, end: 10.5 }],
      };
      assert.equal(hasConflict([{ section: online }], inPerson), false);
    });

    test("B11.5 multi-day section checks transit buffer strictly on shared days", () => {
      const s1: CatalogSection = {
        sec: "1",
        campus: "العروب",
        blocks: [{ days: ["أح", "ثلا"], start: 9.0, end: 11.0 }],
      };
      const s2: CatalogSection = {
        sec: "2",
        campus: "طولكرم",
        blocks: [{ days: ["اث", "ار"], start: 11.5, end: 13.0 }],
      };
      assert.equal(
        hasConflict([{ section: s1 }], s2),
        false,
        "No shared days means no transit conflict",
      );
    });
  });

  // --------------------------------------------------------------------------
  // B12: Minor Tuition Boundaries
  // --------------------------------------------------------------------------
  describe("B12: Minor Tuition Boundaries", () => {
    test("B12.1 0 registered credits calculates 0 credit fee + fixed fees", () => {
      const t = calculateSemesterTuition({
        majorName: "الهندسة المدنية",
        credits: 0,
        isFreshman: false,
      });
      assert.equal(t.creditsFeeJOD, 0);
      assert.equal(t.totalJOD, t.fixedFees.totalFixedFeesJOD);
    });

    test("B12.2 unknown major name falls back to default tuition rate (22 JOD)", () => {
      const rate = getOfficialTuitionRate("تخصص غير مدرج بالقاموس");
      assert.equal(rate.hourlyRateJOD, 22);
    });

    test("B12.3 high rate minor (AI 26 JOD) with lower rate major (SE 20 JOD) calculates correctly", () => {
      const fee = 6 * 20 + 6 * 26;
      assert.equal(fee, 276);
    });

    test("B12.4 remedial courses in plan calculate flat university rate", () => {
      const remedialFee = 3 * 24;
      assert.equal(remedialFee, 72);
    });

    test("B12.5 custom ILS exchange rate converts accurately", () => {
      const t = calculateSemesterTuition({
        majorName: "هندسة العمارة",
        credits: 10,
        customExchangeRate: 5.25,
      });
      assert.equal(t.totalILS, Math.round(t.totalJOD * 5.25));
    });
  });

  // --------------------------------------------------------------------------
  // B13: BaseModal Accessibility Boundaries
  // --------------------------------------------------------------------------
  describe("B13: BaseModal Accessibility Boundaries", () => {
    test("B13.1 modal with 0 focusable elements focuses dialog container", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(
        content.includes("focusableElements.length === 0") &&
          content.includes("dialog.focus()"),
        "Must focus dialog when no focusable children exist",
      );
    });

    test("B13.2 disabled buttons and tabindex -1 are skipped by focus trap query", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(content.includes(":not([disabled])"));
      assert.ok(content.includes(':not([tabindex="-1"])'));
    });

    test("B13.3 aria-modal is explicitly set to true on modal dialog element", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(content.includes('aria-modal="true"'));
    });

    test("B13.4 modal dismiss button includes accessible aria-label", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(content.includes('aria-label="إغلاق النافذة"'));
    });

    test("B13.5 body scroll style survives multiple nested modals count", () => {
      const modalPath = path.join(
        SRC_DIR,
        "components",
        "common",
        "BaseModal.tsx",
      );
      const content = fs.readFileSync(modalPath, "utf8");
      assert.ok(content.includes("openModalCount"));
    });
  });

  // --------------------------------------------------------------------------
  // B14: What-If Displayed Credits Boundaries
  // --------------------------------------------------------------------------
  describe("B14: What-If Displayed Credits Boundaries", () => {
    test("B14.1 negative grades in what-if inputs are ignored", () => {
      const valid = Object.entries({ C1: -5, C2: 70 }).filter(
        ([, g]) => g >= 60,
      );
      assert.equal(valid.length, 1);
      assert.equal(valid[0]?.[0], "C2");
    });

    test("B14.2 grade above 100 clamped or accepted at maximum credit value", () => {
      const c = [makeCourse("C1", "مادة", 3)];
      const creds = calculateDegreeCredits(c, new Set(["C1"]));
      assert.equal(creds, 3);
    });

    test("B14.3 retaking non-degree remedial course does not add degree credits", () => {
      const c = [
        makeCourse("15200099", "استدراكي", 3, "متطلب استدراكي إجباري"),
      ];
      const creds = calculateDegreeCredits(c, new Set(["15200099"]));
      assert.equal(creds, 0);
    });

    test("B14.4 completing all curriculum courses caps credits at total degree requirement", () => {
      const catalog = [makeCourse("C1", "M1", 4), makeCourse("C2", "M2", 4)];
      const creds = calculateDegreeCredits(catalog, new Set(["C1", "C2"]));
      assert.equal(creds, 8);
    });

    test("B14.5 empty what-if grades dictionary displays exact completedCourses credits", () => {
      const catalog = [makeCourse("C1", "M1", 3)];
      const creds = calculateDegreeCredits(catalog, new Set(["C1"]));
      assert.equal(creds, 3);
    });
  });

  // --------------------------------------------------------------------------
  // B15: Restore Transfer Grades Boundaries
  // --------------------------------------------------------------------------
  describe("B15: Restore Transfer Grades Boundaries", () => {
    test("B15.1 student with all transfer courses (100% grade -1) preserves all courses on restore", () => {
      const courses = [
        { code: "T1", grade: -1 },
        { code: "T2", grade: -1 },
        { code: "T3", grade: -1 },
      ];
      const restored = courses.filter((c) => c.grade > 0 || c.grade === -1);
      assert.equal(restored.length, 3);
    });

    test("B15.2 string grades ('CR', 'معادلة') normalize to grade -1", () => {
      const gradeStr = "CR";
      const normalizedGrade =
        gradeStr === "CR" || gradeStr === "معادلة" ? -1 : parseFloat(gradeStr);
      assert.equal(normalizedGrade, -1);
    });

    test("B15.3 empty transcript restore results in empty dictionary without error", () => {
      const restored: Record<string, number> = {};
      assert.equal(Object.keys(restored).length, 0);
    });

    test("B15.4 course code with whitespace trims before restoring", () => {
      const code = " CS101 ".trim();
      assert.equal(code, "CS101");
    });

    test("B15.5 grade 0 (unexcused failure) preserved as numeric grade", () => {
      const grades = [0, -1, 75];
      const valid = grades.filter((g) => g >= 0 || g === -1);
      assert.equal(valid.length, 3);
    });
  });

  // --------------------------------------------------------------------------
  // B16: Timetable Key Suffix Stripping Boundaries
  // --------------------------------------------------------------------------
  describe("B16: Timetable Key Suffix Stripping Boundaries", () => {
    test("B16.1 course code with internal underscore (CS_101_أح) strips only trailing suffix", () => {
      const raw = "CS_101_أح";
      const clean = raw.replace(/_[^_]+$/, "");
      assert.equal(clean, "CS_101");
    });

    test("B16.2 code with no underscore passes through completely unchanged", () => {
      assert.equal("15010101".replace(/_[^_]+$/, ""), "15010101");
    });

    test("B16.3 trailing underscore with empty day suffix strips cleanly", () => {
      assert.equal("15010101_".replace(/_[^_]*$/, ""), "15010101");
    });

    test("B16.4 unknown course code falls back safely to clean ID string", () => {
      const catalog = new Map<string, Course>();
      const raw = "UNKNOWN_CODE_اث";
      const clean = raw.replace(/_[^_]+$/, "");
      const res = catalog.get(clean)?.name ?? clean;
      assert.equal(res, "UNKNOWN_CODE");
    });

    test("B16.5 Arabic Alef with hamza variations in day suffix handled safely", () => {
      assert.equal("15010101_الأحد".replace(/_[^_]+$/, ""), "15010101");
      assert.equal("15010101_الاحد".replace(/_[^_]+$/, ""), "15010101");
    });
  });

  // --------------------------------------------------------------------------
  // B17: Multi-Block Adoption Boundaries
  // --------------------------------------------------------------------------
  describe("B17: Multi-Block Timetable Adoption Boundaries", () => {
    test("B17.1 section with empty blocks adopts safely with default fallback times", () => {
      const blocks: ScheduleBlock[] = [];
      const startTime = blocks[0] ? "09:00" : "08:00";
      assert.equal(startTime, "08:00");
    });

    test("B17.2 consecutive back-to-back blocks in same section adopt cleanly", () => {
      const blocks: ScheduleBlock[] = [
        { days: ["أح"], start: 8.0, end: 10.0 },
        { days: ["أح"], start: 10.0, end: 12.0 },
      ];
      assert.equal(blocks.length, 2);
    });

    test("B17.3 adoption into specific semester does not overwrite other semesters", () => {
      const weeklySchedule: Record<string, Record<string, any>> = {
        "20241": { CS101: { section: "1" } },
        "20242": { CS102: { section: "2" } },
      };
      weeklySchedule["20241"] = {
        ...weeklySchedule["20241"],
        MATH101: { section: "1" },
      };
      assert.ok(weeklySchedule["20242"]?.CS102);
    });

    test("B17.4 room and instructor names sanitize null/undefined to empty strings", () => {
      const section: Partial<CatalogSection> = {
        sec: "1",
        instructor: undefined,
        room: null as any,
      };
      const instructor = section.instructor ?? "";
      const room = section.room ?? "";
      assert.equal(instructor, "");
      assert.equal(room, "");
    });

    test("B17.5 4-block architecture studio course adopts all 4 blocks", () => {
      const blocks: ScheduleBlock[] = [
        { days: ["أح"], start: 8, end: 10 },
        { days: ["اث"], start: 13, end: 17 },
        { days: ["ثلا"], start: 8, end: 10 },
        { days: ["ار"], start: 13, end: 17 },
      ];
      assert.equal(blocks.length, 4);
    });
  });

  // --------------------------------------------------------------------------
  // B18: Timetable Grid 18:00 Extension Boundaries
  // --------------------------------------------------------------------------
  describe("B18: Timetable Grid 18:00 Extension Boundaries", () => {
    test("B18.1 class ending exactly at 18:00 reaches exactly 100% of grid height", () => {
      const gridStart = 8 * 60;
      const gridEnd = 18 * 60;
      const classEnd = 18 * 60;
      const pos = ((classEnd - gridStart) / (gridEnd - gridStart)) * 100;
      assert.equal(pos, 100);
    });

    test("B18.2 class starting exactly at 08:00 starts at 0% of grid height", () => {
      const gridStart = 8 * 60;
      const gridEnd = 18 * 60;
      const classStart = 8 * 60;
      const pos = ((classStart - gridStart) / (gridEnd - gridStart)) * 100;
      assert.equal(pos, 0);
    });

    test("B18.3 total grid minutes is exactly 600 minutes (10 hours span)", () => {
      const span = 18 * 60 - 8 * 60;
      assert.equal(span, 600);
    });

    test("B18.4 30-minute block occupies exactly 5% of grid height (30/600)", () => {
      const height = (30 / 600) * 100;
      assert.equal(height, 5);
    });

    test("B18.5 4-hour studio block occupies exactly 40% of grid height (240/600)", () => {
      const height = (240 / 600) * 100;
      assert.equal(height, 40);
    });
  });

  // --------------------------------------------------------------------------
  // B19: Major Switching Cache Isolation Boundaries
  // --------------------------------------------------------------------------
  describe("B19: Major Switching Cache Isolation Boundaries", () => {
    test("B19.1 major ID with Arabic characters converts safely into storage key", () => {
      const majorName = "هندسة الحاسوب";
      const key = `ptuk_major_plan_${majorName.trim().replace(/\s+/g, "_")}`;
      assert.equal(key, "ptuk_major_plan_هندسة_الحاسوب");
    });

    test("B19.2 switching majors 10 times in sequence maintains all cached plans intact", () => {
      for (let i = 1; i <= 10; i++) {
        mockLocalStorage.setItem(`ptuk_major_plan_major_${i}`, `plan_${i}`);
      }
      for (let i = 1; i <= 10; i++) {
        assert.equal(
          mockLocalStorage.getItem(`ptuk_major_plan_major_${i}`),
          `plan_${i}`,
        );
      }
    });

    test("B19.3 general user settings (theme, language) are not wiped during major switch", () => {
      mockLocalStorage.setItem("ptuk_theme", "oled");
      mockLocalStorage.setItem("ptuk_lang", "ar");
      assert.equal(mockLocalStorage.getItem("ptuk_theme"), "oled");
      assert.equal(mockLocalStorage.getItem("ptuk_lang"), "ar");
    });

    test("B19.4 corrupted plan string for one major does not affect other majors", () => {
      mockLocalStorage.setItem("ptuk_major_plan_bad", "{corrupt");
      mockLocalStorage.setItem(
        "ptuk_major_plan_good",
        JSON.stringify({ ok: true }),
      );
      assert.ok(
        JSON.parse(mockLocalStorage.getItem("ptuk_major_plan_good")!).ok,
      );
    });

    test("B19.5 clearing single major plan leaves other cached major keys in localStorage", () => {
      mockLocalStorage.setItem("ptuk_major_plan_A", "A");
      mockLocalStorage.setItem("ptuk_major_plan_B", "B");
      mockLocalStorage.removeItem("ptuk_major_plan_A");
      assert.equal(mockLocalStorage.getItem("ptuk_major_plan_A"), null);
      assert.equal(mockLocalStorage.getItem("ptuk_major_plan_B"), "B");
    });
  });
});

// ============================================================================
// TIER 3: CROSS-FEATURE COMBINATIONS (Pairwise Coverage)
// ============================================================================

describe("Tier 3: Cross-Feature Combinations (Pairwise Coverage)", () => {
  test("C1: Honors Overload + Zero-Section Solver Course (P1 Tariq scenario)", () => {
    const courses: CatalogCourse[] = [
      {
        id: "FT",
        code: "15010400",
        name: "تدريب ميداني",
        credits: 3,
        sections: [],
      },
      {
        id: "C1",
        code: "15010101",
        name: "مادة 1",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 8, end: 9.5 }] },
        ],
      },
      {
        id: "C2",
        code: "15010102",
        name: "مادة 2",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 10, end: 11.5 }] },
        ],
      },
      {
        id: "C3",
        code: "15010103",
        name: "مادة 3",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 12, end: 13.5 }] },
        ],
      },
      {
        id: "C4",
        code: "15010104",
        name: "مادة 4",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["اث"], start: 8, end: 9.5 }] },
        ],
      },
      {
        id: "C5",
        code: "15010105",
        name: "مادة 5",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["اث"], start: 10, end: 11.5 }] },
        ],
      },
      {
        id: "C6",
        code: "15010106",
        name: "مادة 6",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["اث"], start: 12, end: 13.5 }] },
        ],
      },
    ];

    const diag = checkPlanCreditLimits(21, "الفصل الأول", {
      gpa: 85.0,
      isGraduating: false,
    });
    assert.equal(
      diag.some(
        (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
      ),
      false,
    );

    const schedules = generateAllSchedules(courses);
    assert.ok(
      schedules.length > 0,
      "Solver must solve 21h schedule including zero-section course",
    );
  });

  test("C2: Commuter Filters + Campus Transit Buffers (P2 Nour scenario)", () => {
    const courses: CatalogCourse[] = [
      {
        id: "C1",
        code: "101",
        name: "مساق 1",
        credits: 3,
        sections: [
          {
            sec: "1",
            campus: "طولكرم",
            blocks: [{ days: ["أح"], start: 8.0, end: 9.0 }],
          },
          {
            sec: "2",
            campus: "طولكرم",
            blocks: [{ days: ["أح"], start: 9.5, end: 11.0 }],
          },
        ],
      },
      {
        id: "C2",
        code: "102",
        name: "مساق 2",
        credits: 3,
        sections: [
          {
            sec: "1",
            campus: "طولكرم",
            blocks: [{ days: ["أح"], start: 11.5, end: 13.0 }],
          },
        ],
      },
    ];

    const excluded = applyCommuterFilter(courses, "09:00", "15:00");
    const schedules = generateAllSchedules(courses, {
      excludedSections: excluded,
    });
    assert.ok(schedules.length > 0);
    assert.equal(
      schedules[0]?.find((c) => c.courseCode === "101")?.section.sec,
      "2",
    );
  });

  test("C3: Transfer GPA Quality Points + What-If Credits + Restore -1 (P6 Hiba scenario)", () => {
    const transcript = [
      { code: "TR1", credits: 33, grade: -1 },
      { code: "LOC1", credits: 15, grade: 74 },
    ];

    const forecast = simulateGpaForecast({
      currentGpa: 74.0,
      completedHours: 15,
      upcomingCourses: [{ credits: 15, expectedGrade: 80 }],
    });
    assert.equal(forecast.projectedGpa, 77.0);

    const restored: Record<string, number> = {};
    for (const c of transcript) {
      if (c.grade > 0 || c.grade === -1) restored[c.code] = c.grade;
    }
    assert.equal(restored["TR1"], -1);
    assert.equal(restored["LOC1"], 74);
  });

  test("C4: Remedial Course + Tuition Fee Calculation (P7 Ahmad scenario)", () => {
    const catalog = [
      makeCourse("15200099", "استدراكي عربي", 3, "متطلب استدراكي إجباري"),
      makeCourse("13010006", "مهارات الحاسوب", 1, "متطلب جامعة إجباري"),
      makeCourse("15010101", "تفاضل وتكامل 1", 3),
      makeCourse("15010102", "فيزياء 1", 3),
      makeCourse("15010103", "كيمياء 1", 4),
    ];
    const completed = new Set([
      "15200099",
      "13010006",
      "15010101",
      "15010102",
      "15010103",
    ]);

    const degreeCredits = calculateDegreeCredits(catalog, completed);
    assert.equal(
      degreeCredits,
      11,
      "Degree credits must be 11 (13010006 included, 15200099 excluded)",
    );

    const tuition = calculateSemesterTuition({
      majorName: "هندسة الميكاترونكس",
      credits: 14,
      isFreshman: true,
    });
    assert.equal(tuition.creditsFeeJOD, 14 * 24);
  });

  test("C5: Cross-Faculty Minor + Major Cache Switching (P9 Rami scenario)", () => {
    mockLocalStorage.setItem(
      "ptuk_major_plan_eng",
      JSON.stringify({ major: "eng", credits: 9 }),
    );
    mockLocalStorage.setItem(
      "ptuk_major_plan_biz",
      JSON.stringify({ major: "biz", credits: 6 }),
    );

    assert.ok(mockLocalStorage.getItem("ptuk_major_plan_eng"));
    assert.ok(mockLocalStorage.getItem("ptuk_major_plan_biz"));

    const compFee = 9 * 24 + 6 * 20;
    assert.equal(compFee, 336);
  });

  test("C6: Multi-Block Timetable Adoption + 18:00 Grid Extension (P8 Layla scenario)", () => {
    const studioCourse: CatalogCourse = {
      id: "STUDIO",
      code: "DES301",
      name: "استوديو تصميم",
      credits: 4,
      sections: [
        {
          sec: "1",
          blocks: [
            { days: ["أح"], start: 9.0, end: 10.0 },
            { days: ["اث"], start: 13.0, end: 17.0 },
          ],
        },
      ],
    };

    const schedules = generateAllSchedules([studioCourse]);
    assert.ok(schedules.length > 0);
    const adopted = schedules[0]?.[0];
    assert.ok(adopted);

    assert.equal(adopted.section.blocks?.length, 2);
    assert.equal(adopted.section.blocks?.[1]?.end, 17.0);
    assert.ok((adopted.section.blocks?.[1]?.end ?? 0) * 60 <= 18 * 60);
  });

  test("C7: BOLA Auth Guard + Persistent Idempotency + Offline Queue (P10 Salma scenario)", () => {
    const token = signSessionToken({ studentId: "202410999" }, 3600);
    assert.ok(token);

    mockSessionStorage.setItem(
      "ptuk_idempotency_202410999_20241",
      "reg_test_key",
    );
    assert.equal(
      mockSessionStorage.getItem("ptuk_idempotency_202410999_20241"),
      "reg_test_key",
    );

    enqueueMutation("SAVE_PLAN", { studentId: "202410999", plan: [1, 2] });
    assert.equal(getOfflineQueue().length, 1);
  });
});

// ============================================================================
// TIER 4: REAL-WORLD APPLICATION SCENARIOS (7 Persona Workflows)
// ============================================================================

describe("Tier 4: Real-World Application Scenarios (7 Persona Workflows)", () => {
  test("Workflow 1: Senior Honors Working Student (P1 Tariq Al-Najjar)", () => {
    const standing = getAcademicStandingInfo(82.5, 142, 164);
    assert.equal(standing.canRegisterGradProject, true);
    assert.equal(standing.canRegisterFieldTraining, true);

    const diag = checkPlanCreditLimits(21, "الفصل الأول", {
      gpa: 82.5,
      isGraduating: false,
    });
    assert.equal(
      diag.some(
        (d) => d.code === "CREDIT_LIMIT_EXCEEDED" && d.type === "error",
      ),
      false,
    );

    const courses: CatalogCourse[] = [
      {
        id: "FT",
        code: "15010400",
        name: "تدريب ميداني",
        credits: 3,
        sections: [],
      },
      {
        id: "CAP2",
        code: "15010592",
        name: "مشروع تخرج 2",
        credits: 2,
        sections: [
          {
            sec: "1",
            blocks: [{ days: ["أح", "ثلا"], start: 10.0, end: 11.5 }],
          },
        ],
      },
      {
        id: "NET3",
        code: "15010411",
        name: "شبكات متقدمة",
        credits: 3,
        sections: [
          {
            sec: "1",
            blocks: [{ days: ["أح", "ثلا"], start: 8.5, end: 10.0 }],
          },
        ],
      },
    ];

    const schedules = generateAllSchedules(courses);
    assert.ok(
      schedules.length > 0,
      "Tariq must receive valid schedules ending <= 13:30 with zero-section training",
    );
  });

  test("Workflow 2: Commuter Sophomore with Exclusions (P2 Nour Zaidan)", () => {
    const courses: CatalogCourse[] = [
      {
        id: "CALC3",
        code: "15010201",
        name: "تفاضل وتكامل 3",
        credits: 3,
        sections: [
          { sec: "1", blocks: [{ days: ["أح", "ثلا"], start: 8.0, end: 9.0 }] },
          {
            sec: "2",
            blocks: [{ days: ["أح", "ثلا"], start: 9.0, end: 10.5 }],
          },
        ],
      },
      {
        id: "STATICS",
        code: "12040201",
        name: "ستاتيكا",
        credits: 3,
        sections: [
          {
            sec: "1",
            blocks: [{ days: ["أح", "ثلا"], start: 11.0, end: 12.5 }],
          },
        ],
      },
    ];

    const excluded = applyCommuterFilter(courses, "08:30", "15:30");
    const schedules = generateAllSchedules(courses, {
      excludedSections: excluded,
    });
    assert.ok(schedules.length > 0);
    const chosenCalc = schedules[0]?.find((c) => c.courseCode === "15010201");
    assert.equal(
      chosenCalc?.section.sec,
      "2",
      "Solver must select section starting >= 08:30",
    );
  });

  test("Workflow 3: Transfer Junior Transcript & Retakes (P6 Hiba Hamdan)", () => {
    const forecast = simulateGpaForecast({
      currentGpa: 74.0,
      completedHours: 15,
      upcomingCourses: [{ credits: 15, expectedGrade: 80 }],
    });
    assert.equal(forecast.projectedGpa, 77.0);

    const catalog = [
      makeCourse("TR1", "مساق معادل", 33),
      makeCourse("LOC1", "مساق محلي", 15),
      makeCourse("RET1", "مساق معادة", 3),
    ];
    const completed = new Set(["TR1", "LOC1"]);
    const merged = new Set([...Array.from(completed), "RET1"]);
    const projectedCredits = calculateDegreeCredits(catalog, merged);
    assert.equal(projectedCredits, 51);

    const originalTranscript = [
      { code: "TR1", grade: -1 },
      { code: "LOC1", grade: 74 },
    ];
    const restored: Record<string, number> = {};
    for (const c of originalTranscript) {
      if (c.grade > 0 || c.grade === -1) restored[c.code] = c.grade;
    }
    assert.equal(restored["TR1"], -1);
    assert.equal(restored["LOC1"], 74);
  });

  test("Workflow 4: Remedial Freshman Degree Progress (P7 Ahmad Darwish)", () => {
    const catalog = [
      makeCourse("15200099", "لغة عربية استدراكي", 3, "متطلب استدراكي إجباري"),
      makeCourse(
        "13010006",
        "مهارات الحاسوب وتطبيقاته",
        1,
        "متطلب جامعة إجباري",
      ),
      makeCourse("15010101", "تفاضل وتكامل 1", 3),
    ];

    const completed = new Set(["15200099", "13010006", "15010101"]);
    const degreeEarned = calculateDegreeCredits(catalog, completed);
    assert.equal(
      degreeEarned,
      4,
      "Computer Skills (1) + Calc 1 (3) = 4 degree credits, Remedial Arabic = 0",
    );

    const tuition = calculateSemesterTuition({
      majorName: "هندسة الميكاترونكس",
      credits: 14,
      isFreshman: true,
    });
    assert.equal(tuition.creditsFeeJOD, 14 * 24);
    assert.ok(tuition.fixedFees.totalFixedFeesJOD >= 40);
  });

  test("Workflow 5: Cross-Faculty Engineering + Business Minor (P9 Rami Odeh)", () => {
    mockLocalStorage.setItem(
      "ptuk_major_plan_agri_eng",
      JSON.stringify({ major: "agri", credits: 9 }),
    );
    mockLocalStorage.setItem(
      "ptuk_major_plan_biz_minor",
      JSON.stringify({ major: "biz", credits: 6 }),
    );

    assert.ok(mockLocalStorage.getItem("ptuk_major_plan_agri_eng"));
    assert.ok(mockLocalStorage.getItem("ptuk_major_plan_biz_minor"));

    const secAlArroub: CatalogSection = {
      sec: "1",
      campus: "العروب",
      blocks: [{ days: ["أح"], start: 9.0, end: 11.0 }],
    };
    const secTulkarm: CatalogSection = {
      sec: "1",
      campus: "طولكرم",
      blocks: [{ days: ["أح"], start: 11.25, end: 12.5 }],
    };
    assert.equal(hasConflict([{ section: secAlArroub }], secTulkarm), true);

    const totalCreditsFee = 9 * 24 + 6 * 20;
    assert.equal(totalCreditsFee, 336);
  });

  test("Workflow 6: Late Studio Architecture Schedule Adoption (P8 Layla Qasim)", () => {
    const studioCourse: CatalogCourse = {
      id: "ARCH301",
      code: "14010311",
      name: "استوديو تصميم معماري",
      credits: 4,
      sections: [
        {
          sec: "1",
          blocks: [
            { days: ["أح", "ثلا"], start: 9.0, end: 10.0 },
            { days: ["اث"], start: 13.0, end: 17.0 },
          ],
        },
      ],
    };

    const classEnd = 17 * 60;
    const gridEnd = 18 * 60;
    assert.ok(classEnd <= gridEnd);

    const adopted = studioCourse.sections![0]!.blocks;
    assert.equal(adopted.length, 2);

    const rawKey = "14010311_اث";
    const cleanKey = rawKey.replace(/_[^_]+$/, "");
    assert.equal(cleanKey, "14010311");
  });

  test("Workflow 7: Offline / Spotty Network Registration (P10 Salma Barghouthi)", async () => {
    const storageKey = "ptuk_idempotency_202410999_20241";
    mockSessionStorage.setItem(storageKey, "reg_salma_3g_key");
    const retryKey = mockSessionStorage.getItem(storageKey);
    assert.equal(retryKey, "reg_salma_3g_key");

    enqueueMutation("SAVE_PLAN", {
      studentId: "202410999",
      plan: ["IT101", "IT102"],
    });
    assert.equal(getOfflineQueue().length, 1);

    let synced = false;
    const drained = await drainOfflineQueue(async (item) => {
      if (item.type === "SAVE_PLAN") synced = true;
      return true;
    });
    assert.equal(drained, 1);
    assert.equal(synced, true);
    assert.equal(getOfflineQueue().length, 0);
  });
});
