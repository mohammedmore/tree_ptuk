import type { Course, ScheduleEntry } from "../../data";
import type { MultiBlockScheduleEntry } from "../../core/sectionSwap";
import {
  normalizeDayKey,
  parseTimeToMinutes,
  minutesToTimeString,
} from "../../core/scheduleTimeParser";

export const DAYS = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "السبت",
];
export const DAY_KEYS = ["أح", "اث", "ثلا", "ار", "خمـ", "سب"];

export const SESSION_COLORS = [
  { bg: "bg-[var(--c1-bg)]", bar: "bg-[var(--c1-bar)]" },
  { bg: "bg-[var(--c2-bg)]", bar: "bg-[var(--c2-bar)]" },
  { bg: "bg-[var(--c3-bg)]", bar: "bg-[var(--c3-bar)]" },
  { bg: "bg-[var(--c4-bg)]", bar: "bg-[var(--c4-bar)]" },
  { bg: "bg-[var(--c5-bg)]", bar: "bg-[var(--c5-bar)]" },
  { bg: "bg-[var(--c6-bg)]", bar: "bg-[var(--c6-bar)]" },
];

export interface ScheduledLectureItem {
  key: string;
  rawCourseId: string;
  courseId: string;
  courseName: string;
  entry: ScheduleEntry;
  startTime: string;
  endTime: string;
  dayIndex: number;
  startRow: number;
  durationRows: number;
  isConflict?: boolean;
  conflictWithNames?: string[];
}

export interface ScheduleGapItem {
  key: string;
  dayIndex: number;
  startRow: number;
  durationRows: number;
  minutes: number;
  prevCourseName: string;
  nextCourseName: string;
}

export interface UnscheduledOnlineItem {
  rawCourseId: string;
  courseId: string;
  courseName: string;
  entry: ScheduleEntry;
  isOnline: boolean;
}

export function parseTimeToRow(timeStr: string): number {
  if (!timeStr) return 0;
  const clean = timeStr.replace(/[٠-٩]/g, (d) =>
    String("٠١٢٣٤٥٦٧٨٩".indexOf(d)),
  );
  const parts = clean.split(":").map(Number);
  let h = parts[0];
  const m = parts[1];
  if (h === undefined || Number.isNaN(h)) return 0;
  if (h >= 1 && h <= 6) {
    h += 12;
  }
  return h - 8 + (m || 0) / 60;
}

export function isScheduleEntryOnline(entry: ScheduleEntry): boolean {
  const room = (entry.room || entry.location || "").trim();
  return Boolean(
    entry.isOnline === true ||
    /^\d{4,5}$/.test(room) ||
    room.includes("5000") ||
    room.includes("10000") ||
    room.includes("الكتروني") ||
    room.includes("online") ||
    room.includes("عن بعد") ||
    room.includes("moodle"),
  );
}

function resolveBlockTimeStr(
  timeStr: string | undefined,
  numOrStrVal: string | number | undefined,
  fallback: string,
): string {
  if (timeStr && timeStr.trim()) return timeStr;
  if (numOrStrVal !== undefined && numOrStrVal !== null) {
    const mins = parseTimeToMinutes(numOrStrVal);
    if (mins !== null) return minutesToTimeString(mins);
  }
  return fallback;
}

export function buildScheduledItems(
  currentSchedule: Record<string, ScheduleEntry | MultiBlockScheduleEntry>,
  coursesById: Map<string, Course>,
  resolveCleanCourseId: (rawId: string) => string,
): ScheduledLectureItem[] {
  const items: ScheduledLectureItem[] = [];

  Object.entries(currentSchedule).forEach(([rawCourseId, entry]) => {
    if (!entry) return;
    const courseId = resolveCleanCourseId(rawCourseId);
    const c = coursesById.get(courseId) ?? coursesById.get(rawCourseId);
    const name = c ? c.name : courseId;
    const multi = entry as MultiBlockScheduleEntry;

    const blocks =
      Array.isArray(multi.blocks) && multi.blocks.length > 0
        ? multi.blocks.map((b) => ({
            days: b.days || [],
            startTime: resolveBlockTimeStr(
              b.startTime,
              b.start,
              entry.startTime || "08:00",
            ),
            endTime: resolveBlockTimeStr(
              b.endTime,
              b.end,
              entry.endTime || "09:00",
            ),
          }))
        : Array.isArray(multi.blocks) && multi.blocks.length === 0
          ? []
          : [
              {
                days: entry.days || (entry.day ? [entry.day] : []),
                startTime: entry.startTime || "08:00",
                endTime: entry.endTime || "09:00",
              },
            ];

    blocks.forEach((block, blockIdx) => {
      block.days.forEach((dayName) => {
        const canonicalKey = normalizeDayKey(dayName);
        let dayIdx = canonicalKey ? DAY_KEYS.indexOf(canonicalKey) : -1;
        if (dayIdx === -1) {
          dayIdx = DAYS.indexOf(dayName);
        }
        if (dayIdx !== -1) {
          const startR = parseTimeToRow(block.startTime);
          const endR = parseTimeToRow(block.endTime);
          const dur = Math.max(0.5, endR - startR);

          items.push({
            key: `${rawCourseId}-${blockIdx}-${dayName}`,
            rawCourseId,
            courseId,
            courseName: name,
            entry,
            startTime: block.startTime,
            endTime: block.endTime,
            dayIndex: dayIdx,
            startRow: startR,
            durationRows: dur,
          });
        }
      });
    });
  });

  for (let i = 0; i < items.length; i++) {
    const itemA = items[i];
    if (!itemA || isScheduleEntryOnline(itemA.entry)) continue;
    for (let j = i + 1; j < items.length; j++) {
      const itemB = items[j];
      if (!itemB || isScheduleEntryOnline(itemB.entry)) continue;
      if (itemA.courseId === itemB.courseId) continue;
      if (itemA.dayIndex === itemB.dayIndex) {
        const iStart = itemA.startRow;
        const iEnd = itemA.startRow + itemA.durationRows;
        const jStart = itemB.startRow;
        const jEnd = itemB.startRow + itemB.durationRows;

        if (Math.max(iStart, jStart) < Math.min(iEnd, jEnd)) {
          itemA.isConflict = true;
          itemB.isConflict = true;
          const iList =
            itemA.conflictWithNames || (itemA.conflictWithNames = []);
          if (!iList.includes(itemB.courseName)) {
            iList.push(itemB.courseName);
          }
          const jList =
            itemB.conflictWithNames || (itemB.conflictWithNames = []);
          if (!jList.includes(itemA.courseName)) {
            jList.push(itemA.courseName);
          }
        }
      }
    }
  }

  return items;
}

export function computeScheduleGaps(
  scheduledList: readonly ScheduledLectureItem[],
): ScheduleGapItem[] {
  const gaps: ScheduleGapItem[] = [];

  for (let d = 0; d < DAYS.length; d++) {
    const dayItems = scheduledList
      .filter((it) => it.dayIndex === d)
      .sort((a, b) => a.startRow - b.startRow);

    for (let i = 0; i < dayItems.length - 1; i++) {
      const curr = dayItems[i];
      const next = dayItems[i + 1];
      if (!curr || !next) continue;
      const currEnd = curr.startRow + curr.durationRows;
      const nextStart = next.startRow;
      const gapRows = nextStart - currEnd;

      if (gapRows >= 1.5) {
        gaps.push({
          key: `gap-${d}-${curr.courseId}-${next.courseId}-${i}`,
          dayIndex: d,
          startRow: currEnd,
          durationRows: gapRows,
          minutes: Math.round(gapRows * 60),
          prevCourseName: curr.courseName,
          nextCourseName: next.courseName,
        });
      }
    }
  }
  return gaps;
}

export function computeGapStats(
  scheduledList: readonly ScheduledLectureItem[],
): { totalGaps: number; rating: string } {
  let totalGaps = 0;
  const dayGroups: Record<number, Array<{ start: number; end: number }>> = {};

  scheduledList.forEach((item) => {
    if (!dayGroups[item.dayIndex]) dayGroups[item.dayIndex] = [];
    dayGroups[item.dayIndex]!.push({
      start: item.startRow,
      end: item.startRow + item.durationRows,
    });
  });

  Object.values(dayGroups).forEach((blocks) => {
    if (blocks.length <= 1) return;
    blocks.sort((a, b) => a.start - b.start);
    for (let i = 0; i < blocks.length - 1; i++) {
      const gap = blocks[i + 1]!.start - blocks[i]!.end;
      if (gap > 0) totalGaps += gap;
    }
  });

  const rounded = Math.round(totalGaps * 10) / 10;
  const rating =
    rounded === 0
      ? "جدول متراص ممتاز"
      : rounded <= 3
        ? "جدول متوازن"
        : "فترات انتظار طويلة";
  return { totalGaps: rounded, rating };
}

export function buildUnscheduledOrOnlineList(
  currentSchedule: Record<string, ScheduleEntry | MultiBlockScheduleEntry>,
  coursesById: Map<string, Course>,
  resolveCleanCourseId: (rawId: string) => string,
): UnscheduledOnlineItem[] {
  const list: UnscheduledOnlineItem[] = [];
  Object.entries(currentSchedule).forEach(([rawCourseId, entry]) => {
    if (!entry) return;
    const courseId = resolveCleanCourseId(rawCourseId);
    const multi = entry as MultiBlockScheduleEntry;
    const blockDays = Array.isArray(multi.blocks)
      ? multi.blocks.flatMap((b) => b.days || [])
      : [];
    const days =
      blockDays.length > 0
        ? blockDays
        : entry.days || (entry.day ? [entry.day] : []);
    const isOnline = isScheduleEntryOnline(entry);

    if (days.length === 0 || isOnline) {
      const courseName =
        coursesById.get(courseId)?.name ||
        coursesById.get(rawCourseId)?.name ||
        courseId;
      list.push({
        rawCourseId,
        courseId,
        courseName,
        entry,
        isOnline,
      });
    }
  });
  return list;
}
