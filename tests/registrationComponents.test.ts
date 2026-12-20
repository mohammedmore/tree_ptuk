import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  calculateDetailedTuition,
  calculateSectionSaturation,
  isSectionClosed,
  sortRegistrationItemsByPriority,
  movePlanItemPriority,
  checkPlanCreditLimits,
  RegistrationSectionItem,
} from "../src/core/semesterRegistration";
import {
  PlanItemsTable,
  parseTuitionNumericInput,
  formatSeatAvailabilityLabel,
} from "../src/components/registration";
import type { Course } from "../src/data";
import {
  clearPersistedIdempotencyKey,
  extractTimesFromItem,
  formatEntryDays,
  formatEntryTimeText,
  getOrCreatePersistedIdempotencyKey,
  getRegistrationCreditLimits,
  scheduleEntryToRegistrationBlocks,
} from "../src/pages/registration/registrationHelpers";
import {
  findCompatibleElectives,
  mergeCatalogIntoCourses,
} from "../src/pages/registration/catalogMergeHelpers";

const ROOT_DIR = path.resolve(process.cwd());

test("calculateDetailedTuition accurately handles credits, fixed fees, and exchange rate", () => {
  const result = calculateDetailedTuition(18, {
    hourlyRate: 30,
    fixedFees: 25,
    exchangeRate: 5.2,
    currency: "JOD",
  });

  assert.equal(result.hourlyRate, 30);
  assert.equal(result.fixedFees, 25);
  assert.equal(result.creditsCostJOD, 18 * 30); // 540
  assert.equal(result.totalJOD, 540 + 25); // 565
  assert.equal(result.totalILS, Math.round(565 * 5.2)); // 2938
});

test("calculateDetailedTuition handles zero credits gracefully", () => {
  const result = calculateDetailedTuition(0, {
    hourlyRate: 35,
    fixedFees: 25,
    exchangeRate: 5.0,
    currency: "JOD",
  });

  assert.equal(result.creditsCostJOD, 0);
  assert.equal(result.totalJOD, 25);
  assert.equal(result.totalILS, 125);
});

test("TuitionSummaryWidget allows explicit 0 JOD fixed fees without coercing to 25 (A19)", () => {
  assert.equal(parseTuitionNumericInput("0", 25, 0), 0);
  assert.equal(parseTuitionNumericInput("15", 25, 0), 15);
  assert.equal(parseTuitionNumericInput("not-a-number", 25, 0), 25);
  assert.equal(parseTuitionNumericInput("-10", 25, 0), 25);

  const zeroFixedResult = calculateDetailedTuition(15, {
    hourlyRate: 20,
    fixedFees: 0,
    exchangeRate: 5.2,
    currency: "JOD",
  });
  assert.equal(zeroFixedResult.fixedFees, 0);
  assert.equal(zeroFixedResult.totalJOD, 300);
  assert.equal(zeroFixedResult.totalILS, 1560);

  const widgetSource = fs.readFileSync(
    path.join(ROOT_DIR, "src/components/registration/TuitionSummaryWidget.tsx"),
    "utf8",
  );
  assert.equal(widgetSource.includes("|| 25"), false);
  assert.ok(widgetSource.includes("BaseModal"));
  assert.ok(widgetSource.includes("htmlFor"));
});

test("calculateSectionSaturation accurately classifies normal, critical, and full states", () => {
  const normal = calculateSectionSaturation(20, 40);
  assert.equal(normal.status, "open");
  assert.equal(normal.percent, 50);

  const critical = calculateSectionSaturation(38, 40);
  assert.equal(critical.status, "critical");
  assert.equal(critical.percent, 95);

  const full = calculateSectionSaturation(40, 40);
  assert.equal(full.status, "full");
  assert.equal(full.percent, 100);
});

test("calculateSectionSaturation handles zero capacity safely without division by zero", () => {
  const safeZero = calculateSectionSaturation(0, 0);
  assert.equal(safeZero.status, "critical");
  assert.equal(safeZero.percent, 0);
});

test("isSectionClosed identifies closed sections correctly", () => {
  assert.equal(isSectionClosed(40, 40), true);
  assert.equal(isSectionClosed(42, 40), true);
  assert.equal(isSectionClosed(39, 40), false);
  assert.equal(isSectionClosed(undefined, 40), false);
  assert.equal(isSectionClosed(null, null, "مغلقة"), true);
  assert.equal(isSectionClosed(null, null, "مفتوحة"), false);
});

test("PlanItemsTable labels closed null/null sections as مغلقة (غير محدد) and مغلقة in <option>", () => {
  const courseMap = new Map<string, Course>([
    [
      "15200106",
      {
        id: "15200106",
        name: "لغة إنجليزية",
        prerequisites: [],
        credits: 3,
        category: "متطلب جامعة إجباري",
        sections: [
          {
            sec: "9",
            instructor: "د. سامي خليل",
            status: "مغلقة",
            capacity: null,
            registered: null,
          },
          {
            sec: "1",
            instructor: "د. أحمد",
            status: "مفتوحة",
            capacity: 25,
            registered: 16,
          },
          {
            sec: "2",
            instructor: "د. سارة",
            status: "مفتوحة",
            capacity: null,
            registered: null,
          },
        ],
      },
    ],
  ]);

  const html = renderToStaticMarkup(
    React.createElement(PlanItemsTable, {
      items: [
        {
          courseId: "15200106",
          courseName: "لغة إنجليزية",
          credits: 3,
          section: "9",
          priority: 2,
        },
      ],
      activeTab: "A",
      courseMap,
      enrolledCoursesMap: new Map(),
      seatWatchList: [],
      currentWeeklySchedule: {},
      onMovePriority: () => {},
      onUpdateSection: () => {},
      onSetReserveSection: () => {},
      onRemoveItem: () => {},
      onOpenAddModal: () => {},
      onImportWeeklySchedule: () => {},
      onAddWatchedSection: () => {},
    }),
  );

  assert.ok(
    html.includes("مغلقة (غير محدد)"),
    "Closed null/null section badge must render مغلقة (غير محدد)",
  );
  assert.equal(
    html.includes("مفتوحة (غير محدد)"),
    false,
    "Closed null/null section badge must not render مفتوحة (غير محدد)",
  );
  assert.ok(
    html.includes("شعبة 9 - د. سامي خليل (مغلقة)"),
    "Closed null/null section <option> must indicate (مغلقة)",
  );
  assert.ok(
    html.includes("شعبة 2 - د. سارة (متاحة)"),
    "Open null/null section <option> must indicate (متاحة)",
  );
});

test("movePlanItemPriority respects boundary conditions and shifts properly", () => {
  const items: RegistrationSectionItem[] = [
    { courseId: "A", courseName: "A", credits: 3, section: "1", priority: 1 },
    { courseId: "B", courseName: "B", credits: 3, section: "1", priority: 2 },
    { courseId: "C", courseName: "C", credits: 3, section: "1", priority: 3 },
  ];

  const topUp = movePlanItemPriority(items, "A", "up");
  assert.equal(topUp[0]?.courseId, "A");

  const bottomDown = movePlanItemPriority(items, "C", "down");
  assert.equal(bottomDown[2]?.courseId, "C");

  const midUp = movePlanItemPriority(items, "B", "up");
  assert.equal(midUp[0]?.courseId, "B");
  assert.equal(midUp[0]?.priority, 1);
  assert.equal(midUp[1]?.courseId, "A");
  assert.equal(midUp[1]?.priority, 2);
});

test("sortRegistrationItemsByPriority sorts priority 1 first then by credit hours", () => {
  const items: RegistrationSectionItem[] = [
    {
      courseId: "CS101",
      courseName: "برمجة عامة",
      credits: 3,
      section: "1",
      priority: 3,
    },
    {
      courseId: "LAB101",
      courseName: "مختبر حاسوب",
      credits: 1,
      section: "2",
      priority: 1,
    },
    {
      courseId: "MATH101",
      courseName: "تفاضل وتكامل",
      credits: 4,
      section: "1",
      priority: 2,
    },
  ];

  const sorted = sortRegistrationItemsByPriority(items);
  assert.equal(sorted[0]?.courseId, "LAB101");
  assert.equal(sorted[1]?.courseId, "MATH101");
  assert.equal(sorted[2]?.courseId, "CS101");
});

test("getRegistrationCreditLimits enforces honors/graduating 21/12, normal 19/10, and warning 14/6 caps (B3)", () => {
  const honorRegular = getRegistrationCreditLimits(
    { gpa: 86, academicWarning: "لا يوجد" } as any,
    "السنة الرابعة - الفصل الأول",
  );
  assert.equal(honorRegular.maxCredits, 21);
  assert.equal(honorRegular.minCredits, 12);

  const honorSummer = getRegistrationCreditLimits(
    { gpa: 84, academicWarning: "لا يوجد" } as any,
    "السنة الرابعة - الفصل الصيفي",
  );
  assert.equal(honorSummer.maxCredits, 12);
  assert.equal(honorSummer.isSummer, true);

  const graduatingRegular = getRegistrationCreditLimits(
    { gpa: 70, academicWarning: "لا يوجد" } as any,
    "السنة الخامسة - الفصل الثاني",
    { isGraduating: true },
  );
  assert.equal(graduatingRegular.maxCredits, 21);

  const normalRegular = getRegistrationCreditLimits(
    { gpa: 75, academicWarning: "لا يوجد" } as any,
    "السنة الثانية - الفصل الأول",
  );
  assert.equal(normalRegular.maxCredits, 19);

  const warningRegular = getRegistrationCreditLimits(
    { gpa: 56, academicWarning: "إنذار أكاديمي" } as any,
    "السنة الثانية - الفصل الأول",
  );
  assert.equal(warningRegular.maxCredits, 14);
  assert.equal(warningRegular.hasAcademicWarning, true);

  const warningSummer = getRegistrationCreditLimits(
    { gpa: 56, academicWarning: "إنذار" } as any,
    "السنة الثانية - الفصل الصيفي",
  );
  assert.equal(warningSummer.maxCredits, 6);

  const honorPlanDiags = checkPlanCreditLimits(20, "الفصل الأول", {
    gpa: 86,
  });
  assert.equal(honorPlanDiags.length, 0);
});

test("multi-block extraction and day formatting never produce 'undefined' and preserve all blocks (A8, B6)", () => {
  assert.equal(formatEntryDays({ days: ["أح", "ثلا"] }), "أح، ثلا");
  assert.equal(formatEntryDays({ day: "خمـ" }), "خمـ");
  assert.equal(formatEntryDays({}), "");

  const normalizedEntry = {
    startTime: "08:30",
    endTime: "09:30",
    days: ["اث", "ار"],
    section: "1",
  };
  const formattedSingle = formatEntryTimeText(normalizedEntry);
  assert.equal(formattedSingle, "08:30-09:30 اث، ار");
  assert.equal(formattedSingle.includes("undefined"), false);

  const multiEntry = {
    startTime: "09:00",
    endTime: "10:00",
    days: ["أح", "ثلا", "ار"],
    blocks: [
      {
        days: ["أح", "ثلا"],
        start: 9,
        end: 10,
        startTime: "09:00",
        endTime: "10:00",
      },
      {
        days: ["ار"],
        start: 11,
        end: 13,
        startTime: "11:00",
        endTime: "13:00",
      },
    ],
  };
  const formattedMulti = formatEntryTimeText(multiEntry);
  assert.ok(formattedMulti.includes("09:00-10:00 أح، ثلا"));
  assert.ok(formattedMulti.includes("11:00-13:00 ار"));

  const regBlocks = scheduleEntryToRegistrationBlocks(multiEntry);
  assert.equal(regBlocks.length, 2);
  assert.deepEqual(regBlocks[0]?.days, ["أح", "ثلا"]);
  assert.deepEqual(regBlocks[1]?.days, ["ار"]);

  const extracted = extractTimesFromItem({
    blocks: [
      { days: ["أح", "ثلا"], start: 9, end: 10 },
      { days: ["ار"], start: 11, end: 13 },
    ],
  });
  assert.deepEqual(extracted.days, ["أح", "ثلا", "ار"]);
  assert.equal(extracted.blocks.length, 2);
  assert.equal(extracted.startTime, "09:00");
  assert.equal(extracted.endTime, "10:00");

  // Multi-block conflict check in findCompatibleElectives
  const electives = findCompatibleElectives(
    [
      {
        id: "ELEC101",
        name: "مادة اختيارية",
        prerequisites: [],
        credits: 3,
        category: "متطلب جامعة اختياري",
        sections: [
          {
            sec: "1",
            blocks: [
              { days: ["أح"], start: 8, end: 9 },
              { days: ["ار"], start: 11, end: 13 }, // collides with existing item block
            ],
          },
          {
            sec: "2",
            blocks: [{ days: ["سب"], start: 10, end: 12 }],
          },
        ],
      },
    ],
    [
      {
        courseId: "CORE201",
        courseName: "برمجة متقدمة",
        section: "1",
        credits: 3,
        priority: 1,
        blocks: [{ days: ["ار"], start: 11.5, end: 12.5 }],
      },
    ],
    new Set(),
  );
  assert.equal(electives.length, 1);
  assert.equal(electives[0]?.compatibleSection, "2");
});

test("mergeCatalogIntoCourses hydrates study-plan courses with live catalog sections (A6)", () => {
  const { mergedCourses, catalogCoursesMap } = mergeCatalogIntoCourses(
    [
      {
        id: "12140101",
        name: "مقدمة في البرمجة",
        prerequisites: [],
        credits: 3,
        category: "متطلب كلية إجباري",
      },
    ],
    [
      {
        id: "12140101",
        name: "مقدمة في البرمجة",
        sections: [
          {
            sec: "1",
            instructor: "د. أحمد",
            capacity: 40,
            registered: 32,
            blocks: [{ days: ["أح", "ثلا"], start: 9, end: 10 }],
          } as any,
        ],
      },
      {
        id: "15200120",
        name: "مهارات حرة",
        category: "متطلب جامعة اختياري",
        sections: [
          {
            sec: "3",
            blocks: [{ days: ["اث"], start: 13, end: 14 }],
          },
        ],
      },
    ],
  );

  assert.equal(mergedCourses.length, 2);
  assert.equal(catalogCoursesMap.get("12140101")?.sections?.length, 1);
  assert.equal(catalogCoursesMap.get("15200120")?.sections?.length, 1);
});

test("mergeCatalogIntoCourses normalizes Arabic-Indic and whitespace course codes", () => {
  const { mergedCourses } = mergeCatalogIntoCourses(
    [
      {
        id: " ١٢١٤٠١٠١ ",
        name: "برمجة",
        prerequisites: [],
        credits: 3,
        category: "متطلب تخصص إجباري",
      },
    ],
    [
      {
        id: "12140101",
        name: "برمجة",
        sections: [
          {
            sec: "2",
            blocks: [{ days: ["أح"], start: 9, end: 10 }],
          },
        ],
      },
    ],
  );

  assert.equal(mergedCourses.length, 1);
  assert.equal(mergedCourses[0]?.id, "12140101");
  assert.equal(mergedCourses[0]?.sections?.length, 1);
  assert.equal(mergedCourses[0]?.sections?.[0]?.sec, "2");
});

test("persisted idempotencyKey is reused across retries and reset only on mutation or completion (A7)", () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };

  const key1 = getOrCreatePersistedIdempotencyKey(
    "الفصل الأول",
    "A",
    mockStorage,
  );
  const key2 = getOrCreatePersistedIdempotencyKey(
    "الفصل الأول",
    "A",
    mockStorage,
  );
  assert.equal(
    key1,
    key2,
    "Retry for same semester and plan must reuse idempotencyKey",
  );

  const keyPlanB = getOrCreatePersistedIdempotencyKey(
    "الفصل الأول",
    "B",
    mockStorage,
  );
  assert.notEqual(
    keyPlanB,
    key1,
    "Plan switch generates a new scoped attempt key",
  );

  clearPersistedIdempotencyKey(mockStorage);
  const keyAfterReset = getOrCreatePersistedIdempotencyKey(
    "الفصل الأول",
    "B",
    mockStorage,
  );
  assert.notEqual(
    keyAfterReset,
    keyPlanB,
    "Clearing after terminal completion/mutation generates a fresh key",
  );
});

test("SeatWatcherPanel, PlanItemsTable, and useSeatWatcher enforce snipeCheck, SSE, aria-live, BaseModal, htmlFor, and valid icon (D6, C4)", () => {
  assert.equal(
    formatSeatAvailabilityLabel({
      courseId: "CS101",
      courseName: "CS",
      section: "1",
      isAvailable: false,
    }),
    "ممتلئة (غير محدد)",
  );
  assert.equal(
    formatSeatAvailabilityLabel({
      courseId: "CS101",
      courseName: "CS",
      section: "1",
      isAvailable: true,
      available: 3,
    }),
    "شاغر (3 مقعد!)",
  );

  const seatWatcherHookSrc = fs.readFileSync(
    path.join(ROOT_DIR, "src/pages/registration/useSeatWatcher.ts"),
    "utf8",
  );
  assert.ok(seatWatcherHookSrc.includes("snipeCheck"));
  assert.ok(seatWatcherHookSrc.includes("useRealtimeRegistrationStream"));
  assert.ok(seatWatcherHookSrc.includes("/favicon.svg"));
  assert.equal(seatWatcherHookSrc.includes("/vite.svg"), false);

  const seatWatcherPanelSrc = fs.readFileSync(
    path.join(ROOT_DIR, "src/components/registration/SeatWatcherPanel.tsx"),
    "utf8",
  );
  assert.ok(seatWatcherPanelSrc.includes('aria-live="polite"'));
  assert.ok(seatWatcherPanelSrc.includes("BaseModal"));
  assert.ok(seatWatcherPanelSrc.includes("htmlFor"));

  const planTableSrc = fs.readFileSync(
    path.join(ROOT_DIR, "src/components/registration/PlanItemsTable.tsx"),
    "utf8",
  );
  const labelTags = planTableSrc.match(/<label\b[\s\S]*?>/g) || [];
  const disconnectedLabels = labelTags.filter(
    (tag) => !tag.includes("htmlFor"),
  );
  assert.equal(disconnectedLabels.length, 0);
});
