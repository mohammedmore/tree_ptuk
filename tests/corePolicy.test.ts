import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  TuitionCalculator,
  OFFICIAL_FIXED_FEES,
  getOfficialTuitionRate,
  calculateSemesterTuition,
} from "../src/services/tuitionFeesService";
import {
  DefaultAcademicPolicy,
  calculateOfficialTuition,
  getOfficialDegreeTotalCredits,
  hasStudentAcademicWarning,
  isSectionOnline,
} from "../src/core/academicPolicy";
import { resolveMajorDegreeYears } from "../src/core/advisoryPlan";
import {
  getSectionCapacityDetails,
  isSectionClosed,
  toggleTrackSection,
  trackMultipleSections,
  getTrackedSeats,
} from "../src/core/seatTracker";
import {
  generate8Charcode,
  shareScheduleToCloud,
  type SharedScheduleSnapshot,
} from "../src/core/sharedSchedules";
import {
  normalizeAppStorageValue,
  writeAppStorageValue,
} from "../src/appStorage";
import {
  calculatePlanGaps,
  checkPlanFinancialBalance,
  checkPlanPrerequisites,
  checkSectionTimeConflict,
  createDefaultRegistrationPlans,
  exportPlansToShareCode,
  generateRegistrationCalendarICS,
  importPlansFromShareCode,
  validatePlanCollisions,
  type RegistrationSectionItem,
} from "../src/core/semesterRegistration";
import {
  drainOfflineQueue,
  enqueueMutation,
  getOfflineQueue,
} from "../src/core/offlineQueue";
import { getCourseDetails } from "../src/core/courseExplanations";
import { computeGraphLayout } from "../src/core/graphLayout";
import {
  PRESET_SCENARIOS,
  getStoredScenarios,
  importScenarioFromShareCode,
  renameScenario,
  saveScenario,
} from "../src/core/planScenarios";
import {
  duplicateSemesterDraft,
  getSemesterDrafts,
  saveSemesterDrafts,
} from "../src/core/scheduleDrafts";
import type { Course } from "../src/data";

function withMockStorage<T>(
  run: (store: Map<string, string>) => T | Promise<T>,
): T | Promise<T> {
  const store = new Map<string, string>();
  const origWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k),
      },
      location: { origin: "http://localhost:5173" },
    },
  });

  const finalize = () => {
    if (origWindow) Object.defineProperty(globalThis, "window", origWindow);
    else Reflect.deleteProperty(globalThis, "window");
  };

  try {
    const out = run(store);
    if (out instanceof Promise) {
      return out.finally(finalize);
    }
    finalize();
    return out;
  } catch (err) {
    finalize();
    throw err;
  }
}

describe("M1 Core Policy, Tuition, Registration & Storage Suite", () => {
  test("TuitionCalculator enforces keyword precedence and preserves explicit 0 values", () => {
    const calc = new TuitionCalculator();

    assert.equal(calc.getOfficialRate("الهندسة الزراعية").hourlyRateJOD, 20);
    assert.equal(
      calc.getOfficialRate("الهندسة الزراعية").faculty,
      "كلية الهندسة الزراعية والطب البيطري",
    );
    assert.equal(calc.getOfficialRate("هندسة التصميم").hourlyRateJOD, 24);
    assert.equal(
      calc.getOfficialRate("هندسة التصميم").faculty,
      "كلية الآداب والعلوم التربوية",
    );
    assert.equal(calc.getOfficialRate("التصميم الجرافيكي").hourlyRateJOD, 24);
    assert.equal(calc.getOfficialRate("الطب البيطري").hourlyRateJOD, 30);
    assert.equal(calc.getOfficialRate("الطب المخبري").hourlyRateJOD, 36);
    assert.equal(calc.getOfficialRate("AI").hourlyRateJOD, 26);
    assert.equal(calc.getOfficialRate("IT").hourlyRateJOD, 20);
    assert.equal(calc.getOfficialRate("هندسة الحاسوب").hourlyRateJOD, 24);
    assert.equal(getOfficialTuitionRate("تطبيقات الحاسوب").hourlyRateJOD, 20);
    assert.equal(
      getOfficialTuitionRate("تطبيقات الحاسوب").faculty,
      "كلية تكنولوجيا المعلومات والذكاء الاصطناعي",
    );
    assert.equal(getOfficialTuitionRate("هندسة تطبيقية").hourlyRateJOD, 24);
    assert.equal(
      getOfficialTuitionRate("هندسة تطبيقية").faculty,
      "كلية الهندسة والتكنولوجيا",
    );
    assert.equal(getOfficialTuitionRate("علوم تطبيقية").hourlyRateJOD, 18);
    assert.equal(
      getOfficialTuitionRate("علوم تطبيقية").faculty,
      "كلية العلوم التطبيقية",
    );
    assert.equal(getOfficialTuitionRate("هندسة زراعة").hourlyRateJOD, 20);
    assert.equal(
      getOfficialTuitionRate("هندسة زراعة").faculty,
      "كلية الهندسة الزراعية والطب البيطري",
    );

    const zeroRateSem = calculateSemesterTuition({
      majorName: "علم الحاسوب",
      credits: 0,
      customExchangeRate: 0,
    });
    assert.equal(zeroRateSem.creditsFeeJOD, 0);
    assert.equal(zeroRateSem.exchangeRate, 0);
    assert.equal(zeroRateSem.totalILS, 0);

    const zeroDetailed = calc.calculateDetailed(10, {
      hourlyRate: 0,
      fixedFees: 0,
      exchangeRate: 0,
    });
    assert.equal(zeroDetailed.hourlyRate, 0);
    assert.equal(zeroDetailed.fixedFees, 0);
    assert.equal(zeroDetailed.totalJOD, 0);
    assert.equal(zeroDetailed.totalILS, 0);
    assert.equal(OFFICIAL_FIXED_FEES.defaultExchangeRateILS, 5.15);
    assert.equal(getOfficialTuitionRate("هندسة برمجيات").hourlyRateJOD, 20);
  });

  test("academicPolicy handles corrupt ptuk_hourly_rate, warning variants, remedial normalization, and multi-block online check", () => {
    withMockStorage((store) => {
      store.set("ptuk_hourly_rate", "not-a-number");
      const t = calculateOfficialTuition(10, {
        majorName: "علم الحاسوب",
      } as any);
      assert.equal(Number.isFinite(t.totalJOD), true);
      assert.equal(t.hourlyRate, 20);
      assert.equal(t.fixedFees, 26);
    });

    assert.equal(
      hasStudentAcademicWarning({
        gpa: 70,
        academicWarning: "لايوجد انذار",
      } as any),
      false,
    );
    assert.equal(
      hasStudentAcademicWarning({
        gpa: 70,
        academicWarning: "غير متوفر",
      } as any),
      false,
    );

    const policy = new DefaultAcademicPolicy({
      totalCredits: 140,
      capstoneCreditThreshold: 0,
    });
    assert.equal(policy.capstoneCreditThreshold, 0);
    assert.equal(policy.isRemedialCourse("999", "إنجليزي إستدراكي"), true);
    assert.equal(
      getOfficialDegreeTotalCredits({ majorName: "الهندسة الزراعية" } as any),
      132,
    );
    assert.equal(
      resolveMajorDegreeYears(undefined, undefined, "هندسة الحاسوب").maxYears,
      5,
    );

    assert.equal(
      isSectionOnline({
        blocks: [
          { days: [], start: 0, end: 0 },
          { days: ["أح"], start: 10, end: 11 },
        ],
      }),
      false,
    );
  });

  test("seatTracker avoids fabricated 40 capacity and sets isSectionClosed(undefined) to false", () => {
    assert.equal(isSectionClosed(undefined), false);
    assert.equal(isSectionClosed(""), false);
    assert.equal(isSectionClosed("مغلقة"), true);

    const unknownCap = getSectionCapacityDetails({ sec: "1" });
    assert.equal(unknownCap.registered, null);
    assert.equal(unknownCap.capacity, null);
    assert.equal(unknownCap.available, null);
    assert.equal(unknownCap.label, "غير محدد");

    const closedUnknownCap = getSectionCapacityDetails({
      sec: "2",
      status: "مغلقة",
    });
    assert.equal(closedUnknownCap.capacity, null);
    assert.equal(closedUnknownCap.isFull, true);
    assert.ok(closedUnknownCap.label.includes("مغلقة"));

    const explicitCap = getSectionCapacityDetails({
      sec: "3",
      status: "38/40",
    });
    assert.equal(explicitCap.registered, 38);
    assert.equal(explicitCap.capacity, 40);
    assert.equal(explicitCap.available, 2);

    withMockStorage(() => {
      const tracked = toggleTrackSection(
        "CS101",
        "Intro",
        "1",
        "Dr. A",
        "R1",
        true,
        null,
        null,
      );
      assert.equal(tracked, true);
      const count = trackMultipleSections([
        {
          courseCode: "CS102",
          courseName: "DS",
          sec: "2",
          registered: null,
          capacity: null,
        },
      ]);
      assert.equal(count, 1);
      assert.equal(getTrackedSeats().length, 2);
    });
  });

  test("sharedSchedules generates 8-char code in Node without window and omits expires_at on cloud insert", async () => {
    const code = generate8Charcode();
    assert.match(code, /^[A-HJ-KM-NP-Z2-9]{8}$/);
    const dummySnap: SharedScheduleSnapshot = {
      version: 2,
      name: "test",
      exportedAt: new Date().toISOString(),
      plannedCourses: {},
      completedCourses: [],
      weeklySchedule: {},
      courses: [],
    };

    const insertedPayloads: Array<Record<string, unknown>> = [];
    let attemptCount = 0;
    const mockClient = {
      from: (table: string) => {
        assert.equal(table, "shared_schedules");
        return {
          insert: async (payload: Record<string, unknown>) => {
            insertedPayloads.push(payload);
            attemptCount += 1;
            if (attemptCount === 1) {
              return { error: { code: "23505", message: "duplicate key" } };
            }
            return { error: null };
          },
        };
      },
    } as any;

    const returnedCode = await shareScheduleToCloud(dummySnap, {
      expiresInDays: 120,
      pinCode: "1234",
      supabaseClient: mockClient,
    });
    assert.match(returnedCode, /^[A-HJ-KM-NP-Z2-9]{8}$/);
    assert.equal(insertedPayloads.length, 2, "Should retry on 23505 collision");
    const secondInsert = insertedPayloads[1];
    assert.ok(secondInsert);
    assert.equal(
      "expires_at" in secondInsert,
      false,
      "Insert payload must NOT include expires_at (revoked for anon)",
    );
    assert.deepEqual(Object.keys(secondInsert).sort(), ["id", "schedule_data"]);
    assert.ok(
      typeof (secondInsert.schedule_data as SharedScheduleSnapshot).pinHash ===
        "string",
    );
  });

  test("appStorage canonicalizes legacy ${code}_${day} keys while preserving CS_101 and multi-block fields", () => {
    const sem = "السنة الأولى - الفصل الأول";
    const normalized = normalizeAppStorageValue(
      "weekly_schedule",
      {
        [sem]: {
          "12140101_أح": { startTime: "08:00", endTime: "09:30", days: ["أح"] },
          "12140101_ثلا": {
            startTime: "08:00",
            endTime: "09:30",
            days: ["ثلا"],
          },
          CS_101: {
            startTime: "10:00",
            endTime: "11:00",
            days: ["اث"],
            isOnline: true,
            blocks: [{ days: ["اث"], start: 10, end: 11 }],
          },
        },
      },
      {},
    ) as Record<string, Record<string, any>>;

    const semSched = normalized[sem];
    assert.ok(semSched);
    assert.ok(semSched["12140101"]);
    assert.equal(semSched["12140101_أح"], undefined);
    assert.deepEqual(semSched["12140101"].days, ["أح", "ثلا"]);
    assert.ok(semSched["CS_101"]);
    assert.equal(semSched["CS_101"].isOnline, true);
    assert.equal(semSched["CS_101"].blocks.length, 1);

    withMockStorage((store) => {
      const ok = writeAppStorageValue("failed_course_ids", ["CS101"]);
      assert.equal(ok, true);
      assert.ok(store.has("failed_course_ids"));
    });
  });

  test("semesterRegistration validates OR prereqs, Arabic/comma balance, gaps on Saturday/nested, share tuition, and ICS minutes", () => {
    const catalog: Course[] = [
      {
        id: "CS201",
        name: "DS",
        credits: 3,
        category: "",
        prerequisites: ["CS101|CS102"],
      },
    ];
    const items: RegistrationSectionItem[] = [
      {
        courseId: "CS201",
        courseName: "DS",
        section: "1",
        credits: 3,
        priority: 1,
      },
    ];
    assert.equal(
      checkPlanPrerequisites(items, new Set(["CS102"]), catalog).length,
      0,
    );

    const bal1 = checkPlanFinancialBalance(10, "1,250 دائن", 25);
    assert.equal(bal1.balanceNum, 1250);
    assert.equal(bal1.isSufficient, true);
    const bal2 = checkPlanFinancialBalance(10, "٣٠٠ دائن", 25);
    assert.equal(bal2.balanceNum, 300);

    const clashDiags = validatePlanCollisions([
      {
        courseId: "A",
        courseName: "A",
        section: "1",
        credits: 3,
        priority: 1,
        blocks: [
          { days: ["أح"], start: 540, end: 630 },
          { days: ["ثلا"], start: 540, end: 630 },
        ],
      },
      {
        courseId: "B",
        courseName: "B",
        section: "1",
        credits: 3,
        priority: 1,
        blocks: [
          { days: ["أح"], start: 9.5, end: 11 },
          { days: ["ثلا"], start: 9.5, end: 11 },
        ],
      },
    ]);
    assert.equal(
      clashDiags.length,
      1,
      "Must emit 1 diagnostic per colliding pair",
    );

    const onlineNoClash = checkSectionTimeConflict(
      [{ days: ["أح"], start: 9, end: 10 }],
      [
        {
          courseId: "ONL",
          courseName: "Online",
          section: "1",
          credits: 3,
          priority: 1,
          timeText: "إلكتروني Online",
          blocks: [{ days: ["أح"], start: 9, end: 10 }],
        },
      ],
    );
    assert.equal(onlineNoClash.hasConflict, false);

    // Saturday + nested intervals gap calculation
    const gaps = calculatePlanGaps([
      {
        courseId: "A",
        courseName: "A",
        section: "1",
        credits: 3,
        priority: 1,
        blocks: [{ days: ["السبت"], start: 8, end: 12 }],
      },
      {
        courseId: "B",
        courseName: "B",
        section: "1",
        credits: 3,
        priority: 1,
        blocks: [{ days: ["السبت"], start: 9, end: 10 }],
      },
      {
        courseId: "C",
        courseName: "C",
        section: "1",
        credits: 3,
        priority: 1,
        blocks: [{ days: ["السبت"], start: 13, end: 14 }],
      },
    ]);
    assert.equal(gaps.dayGaps["السبت"], 1);
    assert.equal(gaps.totalGapHours, 1);

    // Share import recomputes estimatedTuition
    const plans = createDefaultRegistrationPlans();
    plans.A.items.push({
      courseId: "CS101",
      courseName: "برمجة",
      section: "1",
      credits: 4,
      priority: 1,
    });
    const code = exportPlansToShareCode(plans);
    const imported = importPlansFromShareCode(code);
    assert.equal(imported?.A.totalCredits, 4);
    assert.equal(imported?.A.estimatedTuition, 100);

    // 8.9999 must roll over cleanly without :60
    const ics = generateRegistrationCalendarICS([
      {
        courseId: "CS1",
        courseName: "Test",
        section: "1",
        credits: 3,
        priority: 1,
        blocks: [{ days: ["أح"], start: 8.9999, end: 10.5 }],
      },
    ]);
    assert.equal(ics.includes("T086000"), false);
    assert.ok(ics.includes("T090000"));
  });

  test("offlineQueue recovers from non-array JSON and preserves concurrent mutations during drain", async () => {
    await withMockStorage(async (store) => {
      store.set("ptuk_offline_mutation_queue_v1", '{"bad":true}');
      assert.deepEqual(getOfflineQueue(), []);

      enqueueMutation("SAVE_PLAN", { id: 1 });
      const count = await drainOfflineQueue(async () => {
        enqueueMutation("UPDATE_DRAFT", { id: 2 });
        return true;
      });
      assert.equal(count, 1);
      const remaining = getOfflineQueue();
      assert.equal(remaining.length, 1);
      assert.equal(remaining[0]?.type, "UPDATE_DRAFT");
    });
  });

  test("courseExplanations removes bogus keywords/typos and guards missing prerequisites", () => {
    const detail = getCourseDetails(
      {
        id: "SH1",
        name: "شريعة إسلامية",
        category: "متطلب تخصص إجباري",
        credits: 2,
        prerequisites: [],
      },
      [{ id: "D1", name: "D1", category: "", credits: 3 } as Course],
      new Set(),
    );
    assert.notEqual(detail.trackName, "مسار البرمجيات والأنظمة الذكية");
    assert.equal(detail.advice.includes("لصليبي"), false);
    assert.ok(detail.advice.includes("لصيفي"));
  });

  test("graphLayout invalidates cache when courseSemesterMap values change and refreshes node.data", () => {
    const nodes = [
      {
        id: "A",
        position: { x: 0, y: 0 },
        data: { label: "Old A", credits: 3 },
      },
      {
        id: "B",
        position: { x: 0, y: 0 },
        data: { label: "Old B", credits: 3 },
      },
    ];
    const layout1 = computeGraphLayout({
      nodes,
      edges: [],
      courseSemesterMap: { A: 0, B: 1 },
    });
    const layout2 = computeGraphLayout({
      nodes: [
        {
          id: "A",
          position: { x: 0, y: 0 },
          data: { label: "New A", credits: 3 },
        },
        {
          id: "B",
          position: { x: 0, y: 0 },
          data: { label: "New B", credits: 3 },
        },
      ],
      edges: [],
      courseSemesterMap: { A: 2, B: 0 },
    });
    const a1 = layout1.nodes.find((n) => n.id === "A")!;
    const a2 = layout2.nodes.find((n) => n.id === "A")!;
    assert.notEqual(a1.position.x, a2.position.x);
    assert.equal((a2.data as { label: string }).label, "New A");
  });

  test("planScenarios preserves preset immutability and validates share import; scheduleDrafts deep-clones", () => {
    withMockStorage((store) => {
      const origName = PRESET_SCENARIOS[0]?.name;
      const presets = getStoredScenarios();
      if (presets[0]) {
        presets[0].name = "Mutated";
      }
      assert.equal(PRESET_SCENARIOS[0]?.name, origName);

      const s1 = saveScenario("Plan 1", { C1: "S1" });
      const s2 = saveScenario("Plan 2", { C2: "S2" });
      assert.notEqual(s1.id, s2.id);
      assert.equal(renameScenario(s1.id, "Renamed Plan"), true);

      assert.equal(
        importScenarioFromShareCode(
          `PTUK-PLAN-${Buffer.from(JSON.stringify({ p: ["not-an-object"] })).toString("base64")}`,
        ),
        null,
      );

      // scheduleDrafts malformed recovery + deep clone
      store.set("ptuk_schedule_drafts_v1_S1", JSON.stringify([{ bad: 1 }]));
      const drafts = getSemesterDrafts("S1", {
        C1: { startTime: "08:00", endTime: "09:00", days: ["أح"] },
      });
      assert.equal(drafts.length, 1);
      saveSemesterDrafts("S1", drafts);
      const firstDraft = drafts[0];
      assert.ok(firstDraft);
      const dup = duplicateSemesterDraft("S1", firstDraft.id);
      assert.ok(dup);
      dup.schedule["C1"]?.days?.push("ثلا");
      assert.deepEqual(firstDraft.schedule["C1"]?.days, ["أح"]);
    });
  });
});
