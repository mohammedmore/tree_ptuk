import {
  normalizeDayKey,
  parseTimeToMinutes,
} from "../../core/scheduleTimeParser";
import { ConflictDetector } from "./ConflictDetector";
import {
  KNOWN_DAYS,
  type CatalogScheduleFilters,
  type CatalogSection,
  type GeneratedScheduleCourse,
  type MeetingOption,
  type MeetingStats,
  type ScheduleQualityIndex,
  type ScheduleStats,
} from "./types";

function extractDays(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "object" && value !== null) {
    const record = value as { day?: unknown; days?: unknown };
    if (Array.isArray(record.days)) return record.days.map(String);
    if (typeof record.day === "string") return [record.day];
    if (typeof record.days === "string") return [record.days];
  }
  return [];
}

export function getLegacyMeetingBlocks(
  meeting: unknown,
): Array<{ days: string[]; start: number; end: number }> {
  if (!meeting || typeof meeting !== "object") return [];
  const rec = meeting as Record<string, unknown>;

  if (Array.isArray(rec.blocks) && rec.blocks.length > 0) {
    const parsedBlocks: Array<{ days: string[]; start: number; end: number }> =
      [];
    for (const rawBlock of rec.blocks) {
      if (!rawBlock || typeof rawBlock !== "object") continue;
      const b = rawBlock as Record<string, unknown>;
      const days = Array.isArray(b.days)
        ? (b.days.map(normalizeDayKey).filter(Boolean) as string[])
        : [];
      const start = parseTimeToMinutes(b.start ?? b.startTime);
      const end = parseTimeToMinutes(b.end ?? b.endTime);
      if (days.length > 0 && start !== null && end !== null && end > start) {
        parsedBlocks.push({ days, start, end });
      }
    }
    return parsedBlocks;
  }

  const start = parseTimeToMinutes(rec.startTime ?? rec.start);
  const end = parseTimeToMinutes(rec.endTime ?? rec.end);
  const days = extractDays(rec)
    .map(normalizeDayKey)
    .filter(Boolean) as string[];
  if (start !== null && end !== null && end > start && days.length > 0) {
    return [{ days, start, end }];
  }
  return [];
}

export class ScheduleScorer {
  constructor(
    private readonly detector: ConflictDetector = new ConflictDetector(),
  ) {}

  public getBlockStats(
    schedule: Array<
      GeneratedScheduleCourse | CatalogSection | { section: CatalogSection }
    >,
  ): ScheduleStats {
    const byDayMinutes: Record<
      string,
      Array<{ start: number; end: number }>
    > = Object.fromEntries(KNOWN_DAYS.map((day) => [day, []]));

    for (const item of schedule) {
      const section =
        item && typeof item === "object" && "section" in item
          ? item.section
          : (item as CatalogSection);
      if (
        !section ||
        this.detector.isOnlineComponent(section) ||
        this.detector.isTbaSection(section)
      ) {
        continue;
      }

      for (const block of section.blocks ?? []) {
        if (this.detector.isOnlineComponent(block)) continue;
        const startMin = parseTimeToMinutes(block.start);
        const endMin = parseTimeToMinutes(block.end);
        if (startMin === null || endMin === null || endMin <= startMin) {
          continue;
        }
        for (const rawDay of block.days ?? []) {
          const day = normalizeDayKey(rawDay);
          if (day && byDayMinutes[day]) {
            byDayMinutes[day].push({ start: startMin, end: endMin });
          }
        }
      }
    }

    const byDay: Record<string, Array<{ start: number; end: number }>> = {};
    for (const day of KNOWN_DAYS) {
      byDay[day] = (byDayMinutes[day] ?? []).map((b) => ({
        start: b.start / 60,
        end: b.end / 60,
      }));
    }

    const usedDays = Object.keys(byDayMinutes).filter(
      (day) => (byDayMinutes[day] ?? []).length > 0,
    );
    let maxGapMinutes = 0;
    let totalGapMinutes = 0;
    let maxClasses = 0;
    const allStarts: number[] = [];
    const allEnds: number[] = [];

    for (const blocks of Object.values(byDayMinutes)) {
      if (blocks.length === 0) continue;
      maxClasses = Math.max(maxClasses, blocks.length);

      const orderedBlocks = [...blocks].sort(
        (first, second) => first.start - second.start,
      );

      const firstBlock = orderedBlocks[0];
      if (!firstBlock) continue;
      const currentStart = firstBlock.start;
      let currentEnd = firstBlock.end;
      let teachingTime = 0;

      for (const b of orderedBlocks) {
        teachingTime += Math.max(0, b.end - b.start);
      }

      for (let index = 1; index < orderedBlocks.length; index += 1) {
        const nextBlock = orderedBlocks[index];
        if (!nextBlock) continue;
        const gap = Math.max(0, nextBlock.start - currentEnd);
        maxGapMinutes = Math.max(maxGapMinutes, gap);
        currentEnd = Math.max(currentEnd, nextBlock.end);
      }

      const span = Math.max(0, currentEnd - currentStart);
      totalGapMinutes += Math.max(0, span - teachingTime);

      allStarts.push(currentStart);
      allEnds.push(currentEnd);
    }

    return {
      byDay,
      usedDays,
      maxGap: maxGapMinutes / 60,
      totalGap: totalGapMinutes / 60,
      maxClasses,
      earliestStart: allStarts.length ? Math.min(...allStarts) / 60 : 99,
      latestEnd: allEnds.length ? Math.max(...allEnds) / 60 : 0,
    };
  }

  public calculateScheduleQuality(
    schedule: Array<
      GeneratedScheduleCourse | CatalogSection | { section: CatalogSection }
    >,
  ): ScheduleQualityIndex {
    const stats = this.getBlockStats(schedule);
    const numDays = stats.usedDays.length;
    const totalGapHours = stats.totalGap;

    let daysScore = 40;
    if (numDays === 4) daysScore = 35;
    else if (numDays === 5) daysScore = 25;
    else if (numDays >= 6) daysScore = 15;
    else if (numDays === 0) daysScore = 0;

    const gapsScore = Math.max(0, Math.round(40 - totalGapHours * 6));

    let timingScore = 20;
    if (
      stats.earliestStart < 8.25 &&
      stats.earliestStart > 0 &&
      stats.earliestStart !== 99
    ) {
      timingScore -= 4;
    }
    if (stats.latestEnd > 16.25) timingScore -= 4;
    timingScore = Math.max(0, timingScore);

    const totalScore = Math.min(
      100,
      Math.max(0, daysScore + gapsScore + timingScore),
    );

    let tier: ScheduleQualityIndex["tier"] = "good";
    let tone: ScheduleQualityIndex["tone"] = "ok";
    let badge = "جدول متوازن";
    if (totalScore >= 85) {
      tier = "excellent";
      tone = "ok";
      badge = "جدول ممتاز ومريح";
    } else if (totalScore >= 70) {
      tier = "good";
      tone = "ok";
      badge = "جدول متوازن وجيد";
    } else if (totalScore >= 55) {
      tier = "fair";
      tone = "warn";
      badge = "جدول متوسط";
    } else {
      tier = "demanding";
      tone = "warn";
      badge = "جدول مجهد (فراغات كثيرة)";
    }

    const summary = `${totalScore}/100 • دوام ${numDays} أيام • ${
      totalGapHours > 0 ? `${totalGapHours.toFixed(1)} س فراغ` : "بدون فراغات"
    }`;

    return {
      score: totalScore,
      tier,
      tone,
      badge,
      summary,
      breakdown: {
        daysScore,
        gapsScore,
        timingScore,
      },
    };
  }

  public compareSchedules(
    first: { stats: ScheduleStats },
    second: { stats: ScheduleStats },
    preference?: CatalogScheduleFilters["timePreference"],
  ): number {
    if (preference === "min_days") {
      if (first.stats.usedDays.length !== second.stats.usedDays.length) {
        return first.stats.usedDays.length - second.stats.usedDays.length;
      }
      return first.stats.totalGap - second.stats.totalGap;
    }
    if (preference === "compact") {
      if (first.stats.totalGap !== second.stats.totalGap) {
        return first.stats.totalGap - second.stats.totalGap;
      }
      return first.stats.maxGap - second.stats.maxGap;
    }
    if (preference === "morning") {
      return (
        first.stats.earliestStart - second.stats.earliestStart ||
        first.stats.latestEnd - second.stats.latestEnd
      );
    }
    if (preference === "late") {
      return (
        second.stats.latestEnd - first.stats.latestEnd ||
        second.stats.earliestStart - first.stats.earliestStart
      );
    }
    return 0;
  }

  public getMeetingStats(schedule: unknown[]): MeetingStats {
    const allBlocks = schedule.flatMap(getLegacyMeetingBlocks);
    const daySet = new Set(allBlocks.flatMap((b) => b.days));
    const totalMinutes = allBlocks.reduce(
      (total, { start, end }) => total + (end - start),
      0,
    );
    const earliest = allBlocks.length
      ? Math.min(...allBlocks.map(({ start }) => start))
      : null;
    const latest = allBlocks.length
      ? Math.max(...allBlocks.map(({ end }) => end))
      : null;
    const format = (minutes: number | null) =>
      minutes === null
        ? null
        : `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
            minutes % 60,
          ).padStart(2, "0")}`;

    return {
      courseCount: schedule.length,
      workDays: daySet.size,
      days: [...daySet],
      totalHours: Number((totalMinutes / 60).toFixed(1)),
      earliestStart: format(earliest),
      latestEnd: format(latest),
    };
  }

  public getStats(
    schedule:
      | GeneratedScheduleCourse[]
      | MeetingOption[]
      | Record<string, MeetingOption> = [],
  ): ScheduleStats | MeetingStats {
    const entries: unknown[] = Array.isArray(schedule)
      ? schedule
      : Object.values(schedule ?? {});
    if (entries.length === 0) return this.getBlockStats([]);
    if (
      entries.some((entry) => {
        if (!entry || typeof entry !== "object") return false;
        const sec = (entry as { section?: unknown }).section;
        return (
          typeof sec === "object" &&
          sec !== null &&
          Array.isArray((sec as { blocks?: unknown }).blocks)
        );
      })
    ) {
      return this.getBlockStats(entries as GeneratedScheduleCourse[]);
    }
    return this.getMeetingStats(entries);
  }
}
