import {
  normalizeDayKey,
  parseTimeToMinutes,
} from "../../core/scheduleTimeParser";
import { ConflictDetector } from "./ConflictDetector";
import { ScheduleDiversifier } from "./ScheduleDiversifier";
import { getLegacyMeetingBlocks, ScheduleScorer } from "./ScheduleScorer";
import type {
  CatalogCourse,
  CatalogScheduleFilters,
  CatalogSection,
  GeneratedScheduleCourse,
  MeetingOption,
  ScheduleStats,
  SolvedSchedule,
  SolverConstraints,
  SolverCourse,
} from "./types";

function sectionKey(section?: CatalogSection): string {
  return String(section?.sec ?? "").trim();
}

function buildSyntheticNonMeetingCourse(
  course: CatalogCourse,
): GeneratedScheduleCourse {
  return {
    courseCode: String(course.code ?? course.id ?? ""),
    courseName: String(course.name ?? ""),
    courseType: String(course.type ?? course.category ?? ""),
    color: String(course.color ?? ""),
    section: {
      sec: "غير محدد",
      blocks: [],
      isOnline: true,
      rawTime: "بدون أوقات",
    },
  };
}

function normalizeSectionConstraints(filters: CatalogScheduleFilters = {}) {
  const excludedSections = new Map<string, Set<string>>(
    Object.entries(filters.excludedSections ?? {}).map(
      ([courseCode, sections]) => [
        courseCode,
        new Set((sections ?? []).map(String)),
      ],
    ),
  );
  const commuterExcludedSections = new Map<string, Set<string>>(
    Object.entries(filters.commuterExcludedSections ?? {}).map(
      ([courseCode, sections]) => [
        courseCode,
        new Set((sections ?? []).map(String)),
      ],
    ),
  );
  const pinnedSections = new Map<string, string>(
    Object.entries(filters.pinnedSections ?? {}).map(
      ([courseCode, section]) => [courseCode, String(section)],
    ),
  );
  return { excludedSections, commuterExcludedSections, pinnedSections };
}

export class ScheduleCspSolver {
  constructor(
    private readonly detector: ConflictDetector = new ConflictDetector(),
    private readonly scorer: ScheduleScorer = new ScheduleScorer(detector),
    private readonly diversifier: ScheduleDiversifier = new ScheduleDiversifier(),
  ) {}

  public getEligibleSectionsForCourse(
    course: CatalogCourse,
    filters: CatalogScheduleFilters = {},
  ): CatalogSection[] {
    const offDays = new Set(
      (filters.freeDays ?? []).map(normalizeDayKey).filter(Boolean) as string[],
    );
    const { excludedSections, commuterExcludedSections, pinnedSections } =
      normalizeSectionConstraints(filters);
    const earliestCommuterMin = filters.commuterTimeRange?.earliest
      ? parseTimeToMinutes(filters.commuterTimeRange.earliest)
      : null;
    const latestCommuterMin = filters.commuterTimeRange?.latest
      ? parseTimeToMinutes(filters.commuterTimeRange.latest)
      : null;

    const courseCode = String(course.code ?? course.id ?? "");
    const exclusions = excludedSections.get(courseCode) ?? new Set<string>();
    const commuterExclusions =
      commuterExcludedSections.get(courseCode) ?? new Set<string>();
    const pinned = pinnedSections.get(courseCode);

    return (course.sections ?? []).filter((section) => {
      const secKey = sectionKey(section);
      if (exclusions.has(secKey) || commuterExclusions.has(secKey)) {
        return false;
      }
      if (pinned && secKey !== pinned) return false;

      if (filters.genderPreference && filters.genderPreference !== "all") {
        const secGender = section.gender || "";
        if (
          filters.genderPreference === "male" &&
          (secGender.includes("طالبات") || secGender.includes("إناث"))
        ) {
          return false;
        }
        if (
          filters.genderPreference === "female" &&
          (secGender.includes("طلاب") || secGender.includes("ذكور"))
        ) {
          return false;
        }
      }

      const isOnline = this.detector.isOnlineComponent(section);
      const isTba = this.detector.isTbaSection(section);

      if (
        offDays.size > 0 &&
        !isOnline &&
        !isTba &&
        (section.blocks ?? []).some((block) =>
          (block.days ?? [])
            .map(normalizeDayKey)
            .some((day) => day && offDays.has(day)),
        )
      ) {
        return false;
      }

      if (
        (earliestCommuterMin !== null || latestCommuterMin !== null) &&
        !isOnline &&
        !isTba
      ) {
        const blocks = this.detector.normalizeSectionBlocks(section);
        const violatesCommuter = blocks.some((b) => {
          if (b.isOnline || !b.isValid) return false;
          if (
            earliestCommuterMin !== null &&
            b.startMin < earliestCommuterMin
          ) {
            return true;
          }
          if (latestCommuterMin !== null && b.endMin > latestCommuterMin) {
            return true;
          }
          return false;
        });
        if (violatesCommuter) return false;
      }

      return true;
    });
  }

  public generate(
    courses: CatalogCourse[] = [],
    filters: CatalogScheduleFilters = {},
  ): GeneratedScheduleCourse[][] {
    if (!Array.isArray(courses) || courses.length === 0) return [];

    const nonMeetingCourses: Array<{
      originalIndex: number;
      entry: GeneratedScheduleCourse;
    }> = [];
    const preparedCourses: Array<{
      course: CatalogCourse;
      courseCode: string;
      originalIndex: number;
      initialCandidates: CatalogSection[];
    }> = [];

    courses.forEach((course, idx) => {
      if (!Array.isArray(course.sections) || course.sections.length === 0) {
        nonMeetingCourses.push({
          originalIndex: idx,
          entry: buildSyntheticNonMeetingCourse(course),
        });
      } else {
        preparedCourses.push({
          course,
          courseCode: String(course.code ?? course.id ?? ""),
          originalIndex: idx,
          initialCandidates: this.getEligibleSectionsForCourse(course, filters),
        });
      }
    });

    if (preparedCourses.length === 0) {
      const onlyNonMeeting = new Array<GeneratedScheduleCourse>(courses.length);
      for (const item of nonMeetingCourses) {
        onlyNonMeeting[item.originalIndex] = item.entry;
      }
      return [onlyNonMeeting];
    }

    if (preparedCourses.some((c) => c.initialCandidates.length === 0)) {
      return [];
    }

    const maxGap =
      typeof filters.maxGap === "number" && Number.isFinite(filters.maxGap)
        ? Math.max(0, filters.maxGap)
        : null;
    const maxResults =
      typeof filters.maxResults === "number" && filters.maxResults > 0
        ? filters.maxResults
        : 500;
    const nodeLimit =
      typeof filters.nodeLimit === "number" && filters.nodeLimit > 0
        ? filters.nodeLimit
        : 50000;

    // MRV (Minimum Remaining Values): search courses with fewest candidates first
    preparedCourses.sort(
      (a, b) => a.initialCandidates.length - b.initialCandidates.length,
    );

    const results: Array<{
      schedule: GeneratedScheduleCourse[];
      stats: ScheduleStats;
    }> = [];
    const current: Array<{
      originalIndex: number;
      entry: GeneratedScheduleCourse;
    }> = [];
    let exploredNodes = 0;

    const backtrack = (
      index: number,
      remainingDomains: CatalogSection[][],
    ): void => {
      if (results.length >= maxResults) return;

      if (index === preparedCourses.length) {
        const currentEntries = current.map((c) => c.entry);
        const stats = this.scorer.getBlockStats(currentEntries);
        if (maxGap !== null && stats.maxGap > maxGap) return;

        // O(N) original course order restoration via originalIndex
        const orderedSchedule = new Array<GeneratedScheduleCourse>(
          courses.length,
        );
        for (const item of current) {
          orderedSchedule[item.originalIndex] = item.entry;
        }
        for (const item of nonMeetingCourses) {
          orderedSchedule[item.originalIndex] = item.entry;
        }

        results.push({
          schedule: orderedSchedule,
          stats,
        });
        return;
      }

      if (exploredNodes >= nodeLimit) return;

      const currentCourse = preparedCourses[index];
      const candidateSections = remainingDomains[index];
      if (!currentCourse || !candidateSections) return;
      const currentAssigned = current.map((c) => c.entry);

      for (const section of candidateSections) {
        if (results.length >= maxResults || exploredNodes >= nodeLimit) return;
        exploredNodes += 1;

        if (this.detector.hasConflict(currentAssigned, section)) continue;

        let forwardCheckPassed = true;
        const nextDomains: CatalogSection[][] = new Array(
          preparedCourses.length,
        );

        for (let j = index + 1; j < preparedCourses.length; j++) {
          const filteredFutureCandidates = (remainingDomains[j] ?? []).filter(
            (futureSec) => !this.detector.hasConflict([{ section }], futureSec),
          );
          if (filteredFutureCandidates.length === 0) {
            forwardCheckPassed = false;
            break;
          }
          nextDomains[j] = filteredFutureCandidates;
        }

        if (!forwardCheckPassed) {
          continue;
        }

        current.push({
          originalIndex: currentCourse.originalIndex,
          entry: {
            courseCode: currentCourse.courseCode,
            courseName: String(currentCourse.course.name ?? ""),
            courseType: String(
              currentCourse.course.type ?? currentCourse.course.category ?? "",
            ),
            color: String(currentCourse.course.color ?? ""),
            section,
          },
        });

        backtrack(index + 1, nextDomains);
        current.pop();
      }
    };

    backtrack(
      0,
      preparedCourses.map((c) => c.initialCandidates),
    );

    const preference = filters.timePreference;
    const sortedSchedules = results
      .sort((a, b) => this.scorer.compareSchedules(a, b, preference))
      .map(({ schedule }) => schedule);

    if (filters.diverseSolutions) {
      return this.diversifier.selectDiverseSchedules(
        sortedSchedules,
        maxResults,
      );
    }
    return sortedSchedules;
  }

  public solveLegacy(
    courses: SolverCourse[],
    constraints: SolverConstraints = {},
  ): {
    schedules: SolvedSchedule[];
    exploredNodes: number;
    truncated: boolean;
  } {
    if (!Array.isArray(courses) || courses.length === 0) {
      return { schedules: [], exploredNodes: 0, truncated: false };
    }

    const maxResults = Math.max(1, Math.min(100, constraints.maxResults ?? 16));
    const nodeLimit = Math.max(1, constraints.nodeLimit ?? 50000);
    const maxWorkDays = Number.isInteger(constraints.maxWorkDays)
      ? Math.max(1, Math.min(6, constraints.maxWorkDays ?? 6))
      : 6;

    const offDays = new Set(
      (constraints.offDays ?? [])
        .map(normalizeDayKey)
        .filter(Boolean) as string[],
    );
    const startLimit = parseTimeToMinutes(constraints.preferredStart);
    const endLimit = parseTimeToMinutes(constraints.preferredEnd);

    const normalizeCandidates = (course: SolverCourse): MeetingOption[] => {
      const candidates = course.options ?? course.candidates ?? [];
      return candidates.filter((candidate) => {
        const blocks = getLegacyMeetingBlocks(candidate);
        if (blocks.length === 0) return false;

        const hasOffDay = blocks.some((b) =>
          b.days.some((day) => offDays.has(day)),
        );
        if (hasOffDay) return false;

        return blocks.every(
          (b) =>
            (startLimit === null || b.start >= startLimit) &&
            (endLimit === null || b.end <= endLimit),
        );
      });
    };

    const hasMeetingConflict = (
      candidate: MeetingOption,
      assigned: MeetingOption[],
    ): boolean => {
      const candidateBlocks = getLegacyMeetingBlocks(candidate);
      if (candidateBlocks.length === 0) return true;

      for (let i = 0; i < candidateBlocks.length; i++) {
        const b1 = candidateBlocks[i];
        if (!b1) continue;
        for (let j = i + 1; j < candidateBlocks.length; j++) {
          const b2 = candidateBlocks[j];
          if (!b2) continue;
          const sharedDay = b1.days.some((d) => b2.days.includes(d));
          if (sharedDay && b1.start < b2.end && b2.start < b1.end) {
            return true;
          }
        }
      }

      return assigned.some((entry) => {
        const entryBlocks = getLegacyMeetingBlocks(entry);
        if (entryBlocks.length === 0) return true;

        return candidateBlocks.some((cb) =>
          entryBlocks.some(
            (eb) =>
              cb.days.some((day) => eb.days.includes(day)) &&
              cb.start < eb.end &&
              eb.start < cb.end,
          ),
        );
      });
    };

    const prepared = (courses ?? [])
      .map((course) => ({
        course,
        candidates: normalizeCandidates(course),
      }))
      .sort(
        (first, second) => first.candidates.length - second.candidates.length,
      );

    if (prepared.some(({ candidates }) => candidates.length === 0)) {
      return { schedules: [], exploredNodes: 0, truncated: false };
    }

    const schedules: SolvedSchedule[] = [];
    const assigned: Array<{ course: SolverCourse; option: MeetingOption }> = [];
    let exploredNodes = 0;
    let truncated = false;

    const visit = (index: number) => {
      if (schedules.length >= maxResults) {
        truncated = true;
        return;
      }
      if (index === prepared.length) {
        const entries = assigned.map(({ course, option }) => ({
          courseId: course.id,
          ...option,
        }));
        schedules.push({
          entries,
          stats: this.scorer.getMeetingStats(entries),
          score: 0,
        });
        return;
      }
      if (exploredNodes >= nodeLimit) {
        truncated = true;
        return;
      }

      const nextPrepared = prepared[index];
      if (!nextPrepared) return;
      const { course, candidates } = nextPrepared;
      for (const option of candidates) {
        exploredNodes += 1;
        if (
          hasMeetingConflict(
            option,
            assigned.map(({ option: assignedOption }) => assignedOption),
          )
        ) {
          continue;
        }

        const candidateBlocks = getLegacyMeetingBlocks(option);
        const days = new Set([
          ...assigned.flatMap(({ option: assignedOption }) =>
            getLegacyMeetingBlocks(assignedOption).flatMap((b) => b.days),
          ),
          ...candidateBlocks.flatMap((b) => b.days),
        ]);
        if (days.size > maxWorkDays) continue;

        assigned.push({ course, option });
        visit(index + 1);
        assigned.pop();
        if (schedules.length >= maxResults || exploredNodes >= nodeLimit) break;
      }
    };

    visit(0);
    return { schedules, exploredNodes, truncated };
  }
}
