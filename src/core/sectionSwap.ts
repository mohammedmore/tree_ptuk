import type { ScheduleEntry, Course } from "../data";
import type { CatalogSection } from "../services/scheduleSolver";
import { normalizeDayKey, hasConflict } from "../services/scheduleSolver";
import {
  parseTimeToMinutes as parseSafeMinutes,
  minutesToTimeString,
} from "./scheduleTimeParser";

export interface ScheduleBlockEntry {
  days: string[];
  start: number;
  end: number;
  startTime?: string;
  endTime?: string;
  rawTime?: string;
  isOnline?: boolean;
}

export interface MultiBlockScheduleEntry extends ScheduleEntry {
  blocks?: ScheduleBlockEntry[];
  isOnline?: boolean;
}

export interface SwapAnalysis {
  isAlreadyEnrolledInCourse: boolean;
  isSameSection: boolean;
  currentSectionNumber?: string;
  targetSectionNumber: string;
  canSwap: boolean;
  hasConflictWithOtherCourses: boolean;
  conflictingCourseId?: string;
  conflictingCourseName?: string;
  conflictingDay?: string;
  conflictingTime?: string;
}

function parseFlexibleTimeToMinutes(timeVal: unknown): number | null {
  if (timeVal === undefined || timeVal === null) return null;
  if (typeof timeVal === "number") {
    return parseSafeMinutes(timeVal);
  }

  const clean = String(timeVal)
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .trim();
  if (!clean) return null;

  const amPmMatch = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م)$/i.exec(clean);
  if (amPmMatch) {
    let hours = Number(amPmMatch[1]);
    const minutes = Number(amPmMatch[2] ?? "0");
    const marker = (amPmMatch[3] ?? "").toLowerCase();

    if (
      Number.isNaN(hours) ||
      Number.isNaN(minutes) ||
      minutes < 0 ||
      minutes > 59 ||
      hours < 0 ||
      hours > 23
    ) {
      return null;
    }

    if (marker === "pm" || marker === "م") {
      if (hours >= 1 && hours < 12) hours += 12;
    } else if (marker === "am" || marker === "ص") {
      if (hours === 12) hours = 0;
    }

    return hours * 60 + minutes;
  }

  return parseSafeMinutes(clean);
}

function parseTimeToMinutes(timeVal: string | number | undefined): number {
  return parseFlexibleTimeToMinutes(timeVal) ?? 0;
}

/**
 * Normalizes section blocks into standard solver blocks for conflict checking
 */
function sectionToBlocks(section: CatalogSection): Array<{
  days: string[];
  start: number;
  end: number;
  rawTime?: string;
  isOnline?: boolean;
}> {
  if (Array.isArray(section.blocks) && section.blocks.length > 0) {
    return section.blocks.map((b) => ({
      days: (b.days || []).map(normalizeDayKey).filter(Boolean) as string[],
      start: parseTimeToMinutes(b.start),
      end: parseTimeToMinutes(b.end),
      ...(b.rawTime !== undefined ? { rawTime: b.rawTime } : {}),
      ...(b.isOnline !== undefined ? { isOnline: b.isOnline } : {}),
    }));
  }
  return [];
}

/**
 * Normalizes a ScheduleEntry (including multi-block entries) into solver blocks
 */
function scheduleEntryToBlocks(
  entry: ScheduleEntry | MultiBlockScheduleEntry,
): Array<{
  days: string[];
  start: number;
  end: number;
  rawTime?: string;
  isOnline?: boolean;
}> {
  const multi = entry as MultiBlockScheduleEntry;
  if (Array.isArray(multi.blocks)) {
    return multi.blocks.map((b) => ({
      days: (b.days || []).map(normalizeDayKey).filter(Boolean) as string[],
      start: parseTimeToMinutes(b.startTime ?? b.start),
      end: parseTimeToMinutes(b.endTime ?? b.end),
      ...(b.rawTime !== undefined ? { rawTime: b.rawTime } : {}),
      ...(b.isOnline !== undefined ? { isOnline: b.isOnline } : {}),
    }));
  }

  const rawDays =
    entry.days && entry.days.length > 0
      ? entry.days
      : entry.day
        ? [entry.day]
        : [];
  const days = rawDays.map(normalizeDayKey).filter(Boolean) as string[];
  if (days.length === 0) {
    return [];
  }
  return [
    {
      days,
      start: parseTimeToMinutes(entry.startTime),
      end: parseTimeToMinutes(entry.endTime),
    },
  ];
}

/**
 * Analyzes whether a target section can be swapped cleanly into the student's current weekly schedule
 * without introducing time clashes with any other course.
 */
export function analyzeSectionSwap(
  courseId: string,
  targetSection: CatalogSection,
  currentSchedule: Record<string, ScheduleEntry | MultiBlockScheduleEntry>,
  coursesById: Map<string, Course>,
): SwapAnalysis {
  const currentEntry = currentSchedule[courseId];
  const targetSecNum = String(targetSection.sec).trim();

  if (!currentEntry) {
    return {
      isAlreadyEnrolledInCourse: false,
      isSameSection: false,
      targetSectionNumber: targetSecNum,
      canSwap: false,
      hasConflictWithOtherCourses: false,
    };
  }

  const currentSecNum = String(currentEntry.section || "").trim();
  if (currentSecNum === targetSecNum) {
    return {
      isAlreadyEnrolledInCourse: true,
      isSameSection: true,
      currentSectionNumber: currentSecNum,
      targetSectionNumber: targetSecNum,
      canSwap: false,
      hasConflictWithOtherCourses: false,
    };
  }

  // Check conflicts with all other courses in currentSchedule
  const targetBlocks = sectionToBlocks(targetSection);
  let conflictingCourseId: string | undefined;
  let conflictingCourseName: string | undefined;
  let conflictingDay: string | undefined;
  let conflictingTime: string | undefined;
  let conflictFound = false;

  for (const [otherId, otherEntry] of Object.entries(currentSchedule)) {
    if (otherId === courseId) continue; // Exclude the course being replaced

    const otherMulti = otherEntry as MultiBlockScheduleEntry;
    const otherBlocks = scheduleEntryToBlocks(otherEntry);
    const mockSec1: CatalogSection = {
      sec: targetSecNum,
      blocks: targetBlocks,
      isOnline: targetSection.isOnline,
      room: targetSection.room,
      campus: targetSection.campus,
      building: targetSection.building,
      rawTime: targetSection.rawTime,
    };
    const mockSec2: CatalogSection = {
      sec: otherEntry.section || "1",
      blocks: otherBlocks,
      isOnline: otherMulti.isOnline,
      room: otherEntry.room || otherEntry.location,
    };

    if (hasConflict([mockSec2], mockSec1)) {
      conflictFound = true;
      conflictingCourseId = otherId;
      conflictingCourseName = coursesById.get(otherId)?.name || otherId;

      let matchedDay: string | undefined;
      let matchedOtherBlock: (typeof otherBlocks)[number] | undefined;

      for (const otherBlock of otherBlocks) {
        for (const candidateBlock of targetBlocks) {
          const sharedDay = otherBlock.days.find((d) =>
            candidateBlock.days.includes(d),
          );
          if (!sharedDay) continue;
          const pairSec2: CatalogSection = {
            ...mockSec2,
            blocks: [otherBlock],
          };
          const pairSec1: CatalogSection = {
            ...mockSec1,
            blocks: [candidateBlock],
          };
          if (hasConflict([pairSec2], pairSec1)) {
            matchedDay = sharedDay;
            matchedOtherBlock = otherBlock;
            break;
          }
        }
        if (matchedOtherBlock) break;
      }

      conflictingDay = matchedDay || otherBlocks[0]?.days[0] || otherEntry.day;
      conflictingTime = matchedOtherBlock
        ? `${minutesToTimeString(matchedOtherBlock.start)} - ${minutesToTimeString(matchedOtherBlock.end)}`
        : `${otherEntry.startTime} - ${otherEntry.endTime}`;
      break;
    }
  }

  return {
    isAlreadyEnrolledInCourse: true,
    isSameSection: false,
    currentSectionNumber: currentSecNum,
    targetSectionNumber: targetSecNum,
    canSwap: !conflictFound,
    hasConflictWithOtherCourses: conflictFound,
    conflictingCourseId,
    conflictingCourseName,
    conflictingDay,
    conflictingTime,
  };
}

function formatScheduleTime(
  hour: number | string | undefined,
  defaultTime = "08:00",
): string {
  if (hour === undefined || hour === null) return defaultTime;
  const mins = parseFlexibleTimeToMinutes(hour);
  if (mins === null) return defaultTime;
  return minutesToTimeString(mins);
}

/**
 * Builds a ScheduleEntry drop-in object from a CatalogSection while preserving all multi-block timings.
 */
export function buildScheduleEntryFromSection(
  section: CatalogSection,
): MultiBlockScheduleEntry {
  const rawBlocks = Array.isArray(section.blocks) ? section.blocks : [];
  const normalizedBlocks: ScheduleBlockEntry[] = [];
  const uniqueDays: string[] = [];
  const seenDays = new Set<string>();

  for (const block of rawBlocks) {
    const normalizedBlockDays: string[] = [];
    for (const rawDay of block.days || []) {
      const canonical = normalizeDayKey(rawDay) ?? String(rawDay).trim();
      if (!canonical) continue;
      normalizedBlockDays.push(canonical);
      if (!seenDays.has(canonical)) {
        seenDays.add(canonical);
        uniqueDays.push(canonical);
      }
    }

    const startMin = parseFlexibleTimeToMinutes(block.start);
    const endMin = parseFlexibleTimeToMinutes(block.end);
    const startTime =
      startMin !== null ? minutesToTimeString(startMin) : "08:00";
    const endTime = endMin !== null ? minutesToTimeString(endMin) : "09:15";

    normalizedBlocks.push({
      days: normalizedBlockDays,
      start: startMin !== null ? startMin / 60 : Number(block.start) || 0,
      end: endMin !== null ? endMin / 60 : Number(block.end) || 0,
      startTime,
      endTime,
      ...(block.rawTime !== undefined ? { rawTime: block.rawTime } : {}),
      ...(block.isOnline !== undefined ? { isOnline: block.isOnline } : {}),
    });
  }

  const firstBlock = normalizedBlocks[0];
  const primaryDay = uniqueDays[0] || (rawBlocks.length > 0 ? "الأحد" : "");

  return {
    section: String(section.sec),
    instructor: section.instructor || "غير محدد",
    room: section.room || "غير محددة",
    day: primaryDay,
    days: uniqueDays,
    startTime: firstBlock
      ? formatScheduleTime(firstBlock.startTime ?? firstBlock.start, "08:00")
      : "08:00",
    endTime: firstBlock
      ? formatScheduleTime(firstBlock.endTime ?? firstBlock.end, "09:15")
      : "09:15",
    ...(section.isOnline !== undefined ? { isOnline: section.isOnline } : {}),
    blocks: normalizedBlocks,
  };
}
