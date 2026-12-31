import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  CAMPUS_TRANSIT_MINUTES,
  CampusTransitPolicy,
  ConflictDetector,
  ConflictExplainer,
  ScheduleCspSolver,
  ScheduleDiversifier,
  ScheduleScorer,
  solveSchedule,
  type CatalogCourse,
  type CatalogSection,
} from "../src/services/scheduleSolver";
import {
  normalizeDayKey,
  parseTimeToMinutes,
  minutesToTimeString,
} from "../src/core/scheduleTimeParser";
import {
  analyzeSectionSwap,
  buildScheduleEntryFromSection,
} from "../src/core/sectionSwap";
import { buildScheduleICalContent } from "../src/services/icalExport";
import {
  autoPlanToGraduation,
  checkSemesterScheduleFeasibility,
  simulateProjectedGpa,
} from "../src/utils/planningEnhancements";
import { formatUserError } from "../src/utils/errorHandler";
import { parseYearPattern } from "../src/utils/semesterUtils";
import {
  destroySessionGuard,
  initSessionGuard,
} from "../src/utils/sessionGuard";
import { ScheduleWorkerPool } from "../src/services/scheduleSolverClient";
import type { Course } from "../src/data";

describe("M1 Solver SOLID & Time/Planning Unit Suite", () => {
  test("parseTimeToMinutes handles decimal hours, integer minutes, HH:MM, 24:00, Arabic/Persian digits, and bounds", () => {
    assert.equal(parseTimeToMinutes(8.5), 510);
    assert.equal(parseTimeToMinutes(24), 1440);
    assert.equal(parseTimeToMinutes(510), 510);
    assert.equal(parseTimeToMinutes(570), 570);
    assert.equal(parseTimeToMinutes("08:30"), 510);
    assert.equal(parseTimeToMinutes("24:00"), 1440);
    assert.equal(parseTimeToMinutes("٠٨:٣٠"), 510);
    assert.equal(parseTimeToMinutes("۰۹:۱۵"), 555);
    assert.equal(parseTimeToMinutes("570"), 570);
    assert.equal(parseTimeToMinutes(-1), null);
    assert.equal(parseTimeToMinutes(1441), null);
    assert.equal(parseTimeToMinutes("25:00"), null);
    assert.equal(minutesToTimeString(510), "08:30");
  });

  test("normalizeDayKey strips Arabic diacritics and normalizes day aliases", () => {
    assert.equal(normalizeDayKey("الأَحَد"), "أح");
    assert.equal(normalizeDayKey("الإثنينِ"), "اث");
    assert.equal(normalizeDayKey("الثُلاثاء"), "ثلا");
  });

  test("CampusTransitPolicy enforces 120-minute buffer across physical campuses and exempts same/empty", () => {
    const policy = new CampusTransitPolicy();
    assert.equal(CAMPUS_TRANSIT_MINUTES, 120);
    assert.equal(
      policy.getRequiredTransitMinutes(
        { campus: "فرع العروب" },
        { campus: "طولكرم" },
      ),
      120,
    );
    assert.equal(
      policy.getRequiredTransitMinutes(
        { campus: "طولكرم" },
        { campus: "المقر الرئيسي" },
      ),
      0,
    );
    assert.equal(
      policy.hasTransitConflict(
        { campus: "العروب" },
        { startMin: 540, endMin: 660 }, // 09:00 - 11:00
        { campus: "طولكرم" },
        { startMin: 779, endMin: 840 }, // 12:59 - 14:00 (119m gap)
      ),
      true,
    );
    assert.equal(
      policy.hasTransitConflict(
        { campus: "العروب" },
        { startMin: 540, endMin: 660 }, // 09:00 - 11:00
        { campus: "طولكرم" },
        { startMin: 780, endMin: 840 }, // 13:00 - 14:00 (exact 120m gap)
      ),
      false,
    );
  });

  test("ConflictDetector unifies minute-encoded and hour-encoded blocks and allows empty/TBA blocks", () => {
    const detector = new ConflictDetector();
    const hourSec: CatalogSection = {
      sec: "1",
      blocks: [{ days: ["أح"], start: 9.5, end: 11.0 }],
    };
    const minuteOverlapSec: CatalogSection = {
      sec: "2",
      blocks: [{ days: ["الأَحَد"], start: 600, end: 690 }], // 10:00 - 11:30
    };
    const minuteAfterSec: CatalogSection = {
      sec: "3",
      blocks: [{ days: ["أح"], start: 660, end: 720 }], // 11:00 - 12:00
    };
    const emptyBlockSec: CatalogSection = { sec: "4", blocks: [] };

    assert.equal(detector.hasConflict([hourSec], minuteOverlapSec), true);
    assert.equal(detector.hasConflict([hourSec], minuteAfterSec), false);
    assert.equal(detector.hasConflict([hourSec], emptyBlockSec), false);
    assert.equal(detector.hasConflict([emptyBlockSec], hourSec), false);
  });

  test("ScheduleScorer.getBlockStats outputs decimal hours even when input blocks use minutes", () => {
    const scorer = new ScheduleScorer();
    const stats = scorer.getBlockStats([
      {
        courseCode: "C1",
        courseName: "M1",
        courseType: "req",
        color: "",
        section: {
          sec: "1",
          blocks: [
            { days: ["أح"], start: 480, end: 570 }, // 08:00 - 09:30
            { days: ["أح"], start: 660, end: 750 }, // 11:00 - 12:30
          ],
        },
      },
    ]);
    assert.equal(stats.earliestStart, 8);
    assert.equal(stats.latestEnd, 12.5);
    assert.equal(stats.maxGap, 1.5);
    assert.equal(stats.totalGap, 1.5);
  });

  test("ScheduleCspSolver preserves original course order, handles zero-section courses, and enforces nodeLimit", () => {
    const solver = new ScheduleCspSolver();
    const courses: CatalogCourse[] = [
      { id: "Z1", code: "Z1", name: "تدريب", sections: [] },
      {
        id: "M1",
        code: "M1",
        name: "مادة 1",
        sections: [{ sec: "1", blocks: [{ days: ["أح"], start: 8, end: 9 }] }],
      },
      {
        id: "M2",
        code: "M2",
        name: "مادة 2",
        sections: [
          { sec: "1", blocks: [{ days: ["أح"], start: 10, end: 11 }] },
        ],
      },
    ];
    const results = solver.generate(courses);
    assert.equal(results.length, 1);
    assert.deepEqual(
      (results[0] ?? []).map((c) => c.courseCode),
      ["Z1", "M1", "M2"],
    );

    const onlyNonMeeting = solver.generate([
      { id: "Z1", code: "Z1", name: "تدريب", sections: [] },
    ]);
    assert.equal(onlyNonMeeting.length, 1);
    assert.equal(onlyNonMeeting[0]?.[0]?.courseCode, "Z1");

    // Node limit bounds combinatorial search cleanly
    const manyCourses: CatalogCourse[] = Array.from({ length: 6 }, (_, i) => ({
      id: `C${i}`,
      code: `C${i}`,
      name: `Course ${i}`,
      sections: Array.from({ length: 5 }, (_, s) => ({
        sec: `${s + 1}`,
        blocks: [
          {
            days: ["أح"],
            start: 8 + i * 1 + s * 0.05,
            end: 8.5 + i * 1 + s * 0.05,
          },
        ],
      })),
    }));
    const bounded = solver.generate(manyCourses, {
      nodeLimit: 10,
      maxResults: 500,
    });
    assert.ok(bounded.length <= 10);

    // Leaf solution reached on the exact nodeLimit-th node must be preserved (1.3b)
    const twoCourses: CatalogCourse[] = [
      {
        id: "A",
        code: "A",
        name: "Course A",
        sections: [{ sec: "1", blocks: [{ days: ["أح"], start: 8, end: 9 }] }],
      },
      {
        id: "B",
        code: "B",
        name: "Course B",
        sections: [{ sec: "1", blocks: [{ days: ["اث"], start: 8, end: 9 }] }],
      },
    ];
    const exactLimit = solver.generate(twoCourses, { nodeLimit: 2 });
    assert.equal(exactLimit.length, 1);

    const legacyExactLimit = solver.solveLegacy(
      [
        {
          id: "A",
          options: [
            {
              section: "1",
              days: ["أح"],
              startTime: "08:00",
              endTime: "09:00",
            },
          ],
        },
        {
          id: "B",
          options: [
            {
              section: "1",
              days: ["اث"],
              startTime: "08:00",
              endTime: "09:00",
            },
          ],
        },
      ],
      { nodeLimit: 2 },
    );
    assert.equal(legacyExactLimit.schedules.length, 1);
  });

  test("ScheduleDiversifier returns diverse schedules when minDifferenceRatio is satisfied", () => {
    const diversifier = new ScheduleDiversifier();
    const mk = (s1: string, s2: string) => [
      {
        courseCode: "A",
        courseName: "A",
        courseType: "",
        color: "",
        section: { sec: s1, blocks: [] },
      },
      {
        courseCode: "B",
        courseName: "B",
        courseType: "",
        color: "",
        section: { sec: s2, blocks: [] },
      },
    ];
    const picked = diversifier.selectDiverseSchedules(
      [mk("1", "1"), mk("1", "2"), mk("2", "2")],
      2,
      0.5,
    );
    assert.equal(picked.length, 2);
    assert.equal(picked[1]?.[0]?.section.sec, "2");
  });

  test("ConflictExplainer distinguishes explicit commuterTimeRange and inter-campus transit conflicts", () => {
    const explainer = new ConflictExplainer();
    const c1: CatalogCourse = {
      id: "C1",
      code: "C1",
      name: "مادة 1",
      sections: [
        {
          sec: "1",
          campus: "العروب",
          blocks: [{ days: ["أح"], start: 9, end: 11 }],
        },
      ],
    };
    const c2: CatalogCourse = {
      id: "C2",
      code: "C2",
      name: "مادة 2",
      sections: [
        {
          sec: "1",
          campus: "طولكرم",
          blocks: [{ days: ["أح"], start: 11.5, end: 13 }],
        },
      ],
    };
    const transitDiag = explainer.explain([c1, c2], {});
    assert.equal(transitDiag.hasConflict, true);
    assert.ok(transitDiag.details.some((d) => d.includes("تنقل بين الحرمين")));

    const commuterDiag = explainer.explain([c1], {
      commuterTimeRange: { earliest: "10:00", latest: "15:00" },
    });
    assert.equal(commuterDiag.hasConflict, true);
    assert.ok(commuterDiag.details.some((d) => d.includes("أوقات الدوام")));
    assert.equal(
      commuterDiag.details.some((d) => d.includes("يدوياً")),
      false,
    );
  });

  test("sectionSwap.buildScheduleEntryFromSection preserves all multi-block timings and analyzeSectionSwap checks multi-block clashes", () => {
    const multiSec: CatalogSection = {
      sec: "1",
      instructor: "د. خالد",
      room: "A101",
      isOnline: false,
      blocks: [
        { days: ["الأَحَد", "ثلا"], start: 8.5, end: 9.5 },
        { days: ["اث"], start: 13 * 60, end: 15 * 60 },
      ],
    };
    const entry = buildScheduleEntryFromSection(multiSec);
    assert.equal(entry.blocks?.length, 2);
    assert.deepEqual(entry.days, ["أح", "ثلا", "اث"]);
    assert.equal(entry.blocks?.[1]?.startTime, "13:00");
    assert.equal(entry.blocks?.[1]?.endTime, "15:00");
    assert.equal(entry.isOnline, false);

    const coursesById = new Map<string, Course>([
      [
        "101",
        {
          id: "101",
          name: "مادة 1",
          credits: 3,
          category: "",
          prerequisites: [],
        },
      ],
      [
        "102",
        {
          id: "102",
          name: "مادة 2",
          credits: 3,
          category: "",
          prerequisites: [],
        },
      ],
    ]);
    const currentSchedule = {
      "101": {
        section: "9",
        day: "خمـ",
        days: ["خمـ"],
        startTime: "08:00",
        endTime: "09:00",
      },
      "102": entry, // clashes on Monday 13:00 - 15:00
    };
    const swap = analyzeSectionSwap(
      "101",
      {
        sec: "2",
        blocks: [{ days: ["الاثنين"], start: 14, end: 15 }],
      },
      currentSchedule,
      coursesById,
    );
    assert.equal(swap.canSwap, false);
    assert.equal(swap.hasConflictWithOtherCourses, true);
    assert.equal(swap.conflictingCourseId, "102");
  });

  test("buildScheduleICalContent preserves 06:00 (never 18:00), handles multi-block, compound keys, and summer 8 weeks", () => {
    const courses = [
      { id: "14010311", name: "تصميم معماري, متقدم; عملي" } as Course,
    ];
    const ics = buildScheduleICalContent(
      {
        "14010311_اث": {
          section: "1",
          instructor: "د. ليلى",
          room: "مرسم 1",
          startTime: "06:00",
          endTime: "07:30",
          days: ["أح"],
          blocks: [
            {
              days: ["أح"],
              start: 6,
              end: 7.5,
              startTime: "06:00",
              endTime: "07:30",
            },
            {
              days: ["اث"],
              start: 14,
              end: 17,
              startTime: "14:00",
              endTime: "17:00",
            },
          ],
        },
      },
      "الفصل الصيفي 2025/2026",
      courses,
      { semesterStartDate: new Date(2026, 5, 21) }, // Sunday June 21, 2026
    );

    assert.ok(
      ics.includes("DTSTART:20260621T060000"),
      "06:00 must remain 06:00",
    );
    assert.ok(
      ics.includes("DTSTART:20260622T140000"),
      "Second block Monday 14:00 must appear",
    );
    assert.ok(
      ics.includes("RRULE:FREQ=WEEKLY;COUNT=8"),
      "Summer must default to 8 weeks",
    );
    assert.ok(
      ics.includes("تصميم معماري\\, متقدم\\; عملي"),
      "Commas and semicolons must be escaped",
    );
  });

  test("planningEnhancements handles 0% grades, strict termMaxCredits, unlocked summer purge, and multi-block sectionsOverlap", () => {
    const gpaRes = simulateProjectedGpa(
      [{ grade: 0, credits: 3 }],
      [{ grade: 100, credits: 3 }],
    );
    assert.equal(gpaRes.termGpa, 100);
    assert.equal(gpaRes.cumulativeGpa, 50);

    const courses: Course[] = [
      {
        id: "C1",
        name: "Zero Credit",
        credits: 0,
        category: "متطلب تخصص إجباري",
        prerequisites: [],
      },
      {
        id: "C2",
        name: "Big 1",
        credits: 8,
        category: "متطلب تخصص إجباري",
        prerequisites: [],
      },
      {
        id: "C3",
        name: "Big 2",
        credits: 8,
        category: "متطلب تخصص إجباري",
        prerequisites: [],
      },
    ];
    const plan = autoPlanToGraduation(
      courses,
      "السنة الأولى - الفصل الأول",
      new Set(),
      { C2: "السنة الأولى - الصيفي" }, // unlocked summer should be purged when includeSummer=false
      new Set(),
      14,
      false,
    );
    assert.equal(plan["C1"], "السنة الأولى - الفصل الأول");
    assert.notEqual(plan["C2"], "السنة الأولى - الصيفي");
    // C2 (8 cr) + C3 (8 cr) = 16 > 14, so C3 must NOT overflow C2's semester
    assert.notEqual(plan["C2"], plan["C3"]);

    const clashCheck = checkSemesterScheduleFeasibility(
      ["A", "B"],
      new Map<string, Course>([
        [
          "A",
          {
            id: "A",
            name: "Course A",
            credits: 3,
            category: "",
            prerequisites: [],
            sections: [
              {
                sec: "1",
                blocks: [{ days: ["الأَحَد"], start: 540, end: 630 }],
              },
            ],
          },
        ],
        [
          "B",
          {
            id: "B",
            name: "Course B",
            credits: 3,
            category: "",
            prerequisites: [],
            sections: [
              {
                sec: "1",
                blocks: [{ days: ["أح"], start: 10, end: 11 }],
              },
            ],
          },
        ],
      ]),
    );
    assert.equal(clashCheck.hasConflict, true);
  });

  test("errorHandler avoids misclassifying 8-digit PTUK course codes as HTTP 401/403/502", () => {
    const err1 = formatUserError(
      "تعذر تسجيل المساق 12140101 بسبب تعارض المواعيد",
    );
    assert.equal(err1.type, "logic");

    const err2 = formatUserError("خطأ في المساق 12140308");
    assert.notEqual(err2.type, "auth");

    const err3 = formatUserError("Request failed with status 401 unauthorized");
    assert.equal(err3.type, "auth");
  });

  test("errorHandler hides local Port 3001 message on deployed hosts and keeps it on localhost", () => {
    const origWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: { location: { hostname: "tree-ptuk-red.vercel.app" } },
      });

      const err502 = formatUserError(new Error("HTTP 502"));
      assert.equal(err502.type, "network");
      assert.equal(err502.canRetry, true);
      assert.equal(err502.message.includes("Port 3001"), false);
      assert.equal(err502.message.includes("npm run start"), false);

      const errFetchRemote = formatUserError(new Error("Failed to fetch"));
      assert.equal(errFetchRemote.type, "network");
      assert.equal(errFetchRemote.canRetry, true);
      assert.equal(errFetchRemote.message.includes("Port 3001"), false);
      assert.equal(errFetchRemote.message.includes("npm run start"), false);

      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: { location: { hostname: "localhost" } },
      });

      const errFetchLocal = formatUserError(new Error("Failed to fetch"));
      assert.equal(errFetchLocal.type, "network");
      assert.equal(errFetchLocal.canRetry, true);
      assert.equal(errFetchLocal.message.includes("Port 3001"), true);
    } finally {
      if (origWindow) {
        Object.defineProperty(globalThis, "window", origWindow);
      } else {
        delete (globalThis as Record<string, unknown>).window;
      }
    }
  });

  test("parseYearPattern supports 2018/2019 PTUK cohort prefixes (118/119)", () => {
    assert.equal(parseYearPattern("11914050"), 2019);
    assert.equal(parseYearPattern("11800123"), 2018);
  });

  test("sessionGuard deduplicates window listeners and tears down cleanly", () => {
    const listeners = new Map<string, Set<unknown>>();
    const origWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        addEventListener: (evt: string, fn: unknown) => {
          if (!listeners.has(evt)) listeners.set(evt, new Set());
          listeners.get(evt)!.add(fn);
        },
        removeEventListener: (evt: string, fn: unknown) => {
          listeners.get(evt)?.delete(fn);
        },
      },
    });

    try {
      destroySessionGuard();
      initSessionGuard();
      initSessionGuard();
      assert.equal(listeners.get("mousedown")?.size, 1);
      destroySessionGuard();
      assert.equal(listeners.get("mousedown")?.size, 0);
    } finally {
      destroySessionGuard();
      if (origWindow) Object.defineProperty(globalThis, "window", origWindow);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });

  test("ConflictExplainer distinguishes explicit commuterExcludedSections from manual excludedSections", () => {
    const explainer = new ConflictExplainer();
    const earlyCourse: CatalogCourse = {
      id: "E1",
      code: "E1",
      name: "مادة مبكرة",
      sections: [
        { sec: "1", blocks: [{ days: ["أح"], start: 7.5, end: 8.5 }] },
      ],
    };
    const midDayCourse: CatalogCourse = {
      id: "M1",
      code: "M1",
      name: "مادة وسط النهار",
      sections: [
        { sec: "1", blocks: [{ days: ["أح"], start: 10, end: 11.5 }] },
      ],
    };

    const earlyDiag = explainer.explain([earlyCourse], {
      commuterExcludedSections: { E1: ["1"] },
    });
    assert.equal(earlyDiag.hasConflict, true);
    assert.ok(earlyDiag.details.some((d) => d.includes("أوقات الدوام")));
    assert.equal(
      earlyDiag.details.some((d) => d.includes("يدوياً")),
      false,
    );

    const manualDiag = explainer.explain([midDayCourse], {
      excludedSections: { M1: ["1"] },
    });
    assert.equal(manualDiag.hasConflict, true);
    assert.ok(manualDiag.details.some((d) => d.includes("يدوياً")));
  });

  test("ScheduleScorer.calculateScheduleQuality, compareSchedules, and ScheduleCspSolver.solveLegacy work consistently", () => {
    const scorer = new ScheduleScorer();
    const compactSched = [
      {
        courseCode: "A",
        courseName: "A",
        courseType: "",
        color: "",
        section: {
          sec: "1",
          blocks: [{ days: ["أح", "ثلا"], start: 10, end: 11 }],
        },
      },
      {
        courseCode: "B",
        courseName: "B",
        courseType: "",
        color: "",
        section: {
          sec: "1",
          blocks: [{ days: ["أح", "ثلا"], start: 11, end: 12 }],
        },
      },
    ];
    const quality = scorer.calculateScheduleQuality(compactSched);
    assert.equal(quality.score, 100);
    assert.equal(quality.tier, "excellent");

    const earlyStats = scorer.getBlockStats([
      {
        courseCode: "A",
        courseName: "A",
        courseType: "",
        color: "",
        section: { sec: "1", blocks: [{ days: ["أح"], start: 8, end: 9 }] },
      },
    ]);
    const lateStats = scorer.getBlockStats([
      {
        courseCode: "B",
        courseName: "B",
        courseType: "",
        color: "",
        section: { sec: "1", blocks: [{ days: ["أح"], start: 14, end: 15 }] },
      },
    ]);
    assert.ok(
      scorer.compareSchedules(
        { stats: earlyStats },
        { stats: lateStats },
        "morning",
      ) < 0,
    );
    assert.ok(
      scorer.compareSchedules(
        { stats: earlyStats },
        { stats: lateStats },
        "late",
      ) > 0,
    );

    const solver = new ScheduleCspSolver();
    const legacy = solver.solveLegacy(
      [
        {
          id: "L1",
          options: [
            {
              section: "1",
              days: ["أح"],
              startTime: "08:00",
              endTime: "09:00",
            },
            {
              section: "2",
              days: ["اث"],
              startTime: "10:00",
              endTime: "11:00",
            },
          ],
        },
      ],
      { offDays: ["أح"], maxResults: 5, nodeLimit: 100 },
    );
    assert.equal(legacy.schedules.length, 1);
    assert.equal(legacy.schedules[0]?.entries[0]?.section, "2");

    const emptyLegacy = solveSchedule([], {});
    assert.deepEqual(emptyLegacy, {
      schedules: [],
      exploredNodes: 0,
      truncated: false,
    });
    assert.deepEqual(solver.solveLegacy([], {}), {
      schedules: [],
      exploredNodes: 0,
      truncated: false,
    });
  });

  test("buildScheduleICalContent handles AM/PM markers and 16-week regular semesters", () => {
    const ics = buildScheduleICalContent(
      {
        "12140101": {
          section: "1",
          instructor: "د. سارة",
          room: "H201",
          startTime: "06:00 AM",
          endTime: "2:00 PM",
          days: ["أح"],
        },
      },
      "الفصل الأول 2025/2026",
      [{ id: "12140101", name: "برمجة 1" } as Course],
      { semesterStartDate: new Date(2025, 8, 7) },
    );
    assert.ok(ics.includes("DTSTART:20250907T060000"));
    assert.ok(ics.includes("DTEND:20250907T140000"));
    assert.ok(ics.includes("RRULE:FREQ=WEEKLY;COUNT=16"));
  });

  test("buildScheduleICalContent preserves non-day suffixes like CS_101 (3.4b) and parses string block.start/end (4.1)", () => {
    const ics = buildScheduleICalContent(
      {
        CS_101: {
          section: "1",
          instructor: "د. سارة",
          room: "H201",
          startTime: "08:00",
          endTime: "09:00",
          days: ["أح"],
          blocks: [
            {
              days: ["أح"],
              start: "06:00 م" as unknown as number,
              end: "07:00 م" as unknown as number,
            },
          ],
        },
      },
      "الفصل الأول 2025/2026",
      [{ id: "CS_101", name: "مقدمة حاسوب" } as Course],
      { semesterStartDate: new Date(2025, 8, 7) },
    );

    assert.ok(
      ics.includes("UID:ptuk-sched-CS_101-أح-0@planner.ptuk"),
      "CS_101 must keep _101 suffix in UID",
    );
    assert.ok(
      ics.includes("CS_101"),
      "CS_101 must keep _101 suffix in DESCRIPTION",
    );
    assert.ok(
      ics.includes("DTSTART:20250907T180000"),
      "String block.start '06:00 م' must parse to 18:00",
    );
    assert.ok(
      ics.includes("DTEND:20250907T190000"),
      "String block.end '07:00 م' must parse to 19:00",
    );
  });

  test("ScheduleWorkerPool evicts crashed/failed workers without breaking other workers and cleans up on terminate", async () => {
    const origWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const origWorker = Object.getOwnPropertyDescriptor(globalThis, "Worker");

    const createdWorkers: Array<{ terminated: boolean }> = [];

    let workerSeq = 0;
    class MockWorker {
      terminated = false;
      onerror?: (err: unknown) => void;
      onmessage?: (ev: unknown) => void;
      onmessageerror?: (ev: unknown) => void;
      private readonly index = workerSeq++;

      constructor() {
        createdWorkers.push(this);
      }

      postMessage(req: { id: string }) {
        if (this.index === 0) {
          // Simulate worker crash on worker 0
          setTimeout(() => {
            this.onerror?.(new Error("worker crash"));
          }, 5);
        } else if (this.index === 1) {
          // Simulate synchronous DataCloneError on worker 1
          throw new Error("DataCloneError");
        } else {
          setTimeout(() => {
            this.onmessage?.({
              data: {
                id: req.id,
                type: "SCHEDULES_GENERATED",
                result: [["ok"]],
              },
            });
          }, 5);
        }
      }

      terminate() {
        this.terminated = true;
      }
    }

    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {},
    });
    Object.defineProperty(globalThis, "Worker", {
      configurable: true,
      value: MockWorker,
    });

    try {
      const pool = new ScheduleWorkerPool(2);
      const res1 = await pool.execute("GENERATE_SCHEDULES", [], {}, () => [
        [{ courseCode: "FALLBACK_1" }] as any,
      ]);
      assert.equal((res1[0]?.[0] as any).courseCode, "FALLBACK_1");
      assert.equal(createdWorkers[0]?.terminated, true);

      const res2 = await pool.execute("GENERATE_SCHEDULES", [], {}, () => [
        [{ courseCode: "FALLBACK_2" }] as any,
      ]);
      assert.equal((res2[0]?.[0] as any).courseCode, "FALLBACK_2");
      assert.equal(createdWorkers[1]?.terminated, true);

      // Worker 2 succeeds without fallback
      const res3 = await pool.execute("GENERATE_SCHEDULES", [], {}, () => []);
      assert.deepEqual(res3, [["ok"]]);
      pool.terminate();
      assert.equal(createdWorkers[2]?.terminated, true);
    } finally {
      if (origWindow) Object.defineProperty(globalThis, "window", origWindow);
      else Reflect.deleteProperty(globalThis, "window");
      if (origWorker) Object.defineProperty(globalThis, "Worker", origWorker);
      else Reflect.deleteProperty(globalThis, "Worker");
    }
  });
});
