import type { ScheduleEntry, Course } from "../data";
import type { MultiBlockScheduleEntry } from "../core/sectionSwap";
import {
  minutesToTimeString,
  parseTimeToMinutes,
} from "../core/scheduleTimeParser";
import { normalizeDayKey } from "./scheduleSolver";

// Mapping from canonical day key to Day-of-Week index (0: Sunday, 1: Monday, ..., 6: Saturday)
const DAY_INDEX_MAP: Record<string, number> = {
  أح: 0, // Sunday
  اث: 1, // Monday
  ثلا: 2, // Tuesday
  ار: 3, // Wednesday
  خمـ: 4, // Thursday
  سب: 6, // Saturday
};

export interface ICalExportOptions {
  semesterStartDate?: Date | string;
  weeksCount?: number;
}

function getNextDateForDay(targetDayIndex: number, anchorDate?: Date): Date {
  const base =
    anchorDate && !Number.isNaN(anchorDate.getTime()) ? anchorDate : new Date();
  const currentDay = base.getDay();
  let diff = targetDayIndex - currentDay;
  if (diff < 0) {
    diff += 7;
  }
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + diff);
}

function parseTimeString24h(timeStr: string | number | undefined): {
  hours: number;
  minutes: number;
} {
  if (typeof timeStr === "number" && Number.isFinite(timeStr)) {
    const mins = parseTimeToMinutes(timeStr);
    if (mins !== null) {
      return { hours: Math.floor(mins / 60), minutes: mins % 60 };
    }
  }
  const clean = String(timeStr ?? "08:00")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .trim();

  const amPmMatch = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م)?$/i.exec(clean);
  if (amPmMatch) {
    let hours = Number(amPmMatch[1]);
    let minutes = Number(amPmMatch[2] ?? "0");
    const marker = (amPmMatch[3] || "").toLowerCase();

    if (marker === "pm" || marker === "م") {
      if (hours >= 1 && hours < 12) hours += 12;
    } else if (marker === "am" || marker === "ص") {
      if (hours === 12) hours = 0;
    }

    if (Number.isNaN(hours) || hours < 0 || hours > 23) hours = 8;
    if (Number.isNaN(minutes) || minutes < 0 || minutes > 59) minutes = 0;
    return { hours, minutes };
  }

  const fallbackMins = parseTimeToMinutes(clean);
  if (fallbackMins !== null) {
    const clamped = Math.max(0, Math.min(1439, fallbackMins));
    return { hours: Math.floor(clamped / 60), minutes: clamped % 60 };
  }
  return { hours: 8, minutes: 0 };
}

function parseBlockTimeToHourMinute(val: unknown): string | undefined {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return undefined;
    const mins = parseTimeToMinutes(val);
    return mins !== null ? minutesToTimeString(mins) : undefined;
  }

  const clean = String(val)
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .trim();
  if (!clean) return undefined;

  const amPmMatch = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م)$/i.exec(clean);
  if (amPmMatch) {
    let hours = Number(amPmMatch[1]);
    const minutes = Number(amPmMatch[2] ?? "0");
    const marker = (amPmMatch[3] || "").toLowerCase();

    if (
      Number.isNaN(hours) ||
      Number.isNaN(minutes) ||
      minutes < 0 ||
      minutes > 59 ||
      hours < 0 ||
      hours > 23
    ) {
      return undefined;
    }

    if (marker === "pm" || marker === "م") {
      if (hours >= 1 && hours < 12) hours += 12;
    } else if (marker === "am" || marker === "ص") {
      if (hours === 12) hours = 0;
    }

    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  const mins = parseTimeToMinutes(clean);
  return mins !== null ? minutesToTimeString(mins) : undefined;
}

function formatICSDate(date: Date, timeVal: string | number): string {
  const { hours, minutes } = parseTimeString24h(timeVal);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  return `${year}${month}${day}T${hh}${mm}00`;
}

function escapeICSText(str: string): string {
  return (str || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

export function buildScheduleICalContent(
  schedule: Record<string, ScheduleEntry | MultiBlockScheduleEntry>,
  semesterName: string,
  courses: Course[] | Map<string, { name: string }>,
  options: ICalExportOptions = {},
): string {
  const coursesMap =
    courses instanceof Map
      ? courses
      : new Map(courses.map((c) => [c.id, { name: c.name }]));

  const anchorDate = options.semesterStartDate
    ? new Date(options.semesterStartDate)
    : undefined;
  const weeksCount =
    typeof options.weeksCount === "number" &&
    Number.isFinite(options.weeksCount) &&
    options.weeksCount > 0
      ? Math.round(options.weeksCount)
      : semesterName.includes("صيفي")
        ? 8
        : 16;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PTUK Academic Planner//AR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeICSText(`جدول ${semesterName}`)}`,
    "X-WR-TIMEZONE:Asia/Hebron",
  ];

  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

  let eventCount = 0;

  for (const [courseId, entry] of Object.entries(schedule)) {
    if (!entry) continue;
    const compoundMatch = /^(.+)_([^_]+)$/.exec(courseId);
    const baseCourseId =
      compoundMatch &&
      compoundMatch[1] !== undefined &&
      compoundMatch[2] !== undefined &&
      normalizeDayKey(compoundMatch[2]) !== null
        ? compoundMatch[1]
        : courseId;
    const course = coursesMap.get(courseId) ?? coursesMap.get(baseCourseId);
    const courseName = course ? course.name : baseCourseId || courseId;

    const multiEntry = entry as MultiBlockScheduleEntry;
    const blocks =
      Array.isArray(multiEntry.blocks) && multiEntry.blocks.length > 0
        ? multiEntry.blocks.map((b) => ({
            days: b.days || [],
            startTime:
              b.startTime ||
              parseBlockTimeToHourMinute(b.start as unknown) ||
              entry.startTime,
            endTime:
              b.endTime ||
              parseBlockTimeToHourMinute(b.end as unknown) ||
              entry.endTime,
          }))
        : entry.startTime && entry.endTime
          ? [
              {
                days: entry.days || (entry.day ? [entry.day] : []),
                startTime: entry.startTime,
                endTime: entry.endTime,
              },
            ]
          : [];

    for (const block of blocks) {
      if (!block.startTime || !block.endTime) continue;
      for (const rawDay of block.days) {
        const dayKey = normalizeDayKey(rawDay) ?? rawDay;
        const dayIndex = DAY_INDEX_MAP[dayKey];
        if (dayIndex === undefined) continue;

        const startDate = getNextDateForDay(dayIndex, anchorDate);
        const dtStart = formatICSDate(startDate, block.startTime);
        const dtEnd = formatICSDate(startDate, block.endTime);
        const uid = `ptuk-sched-${baseCourseId}-${dayKey}-${eventCount++}@planner.ptuk`;

        const summary =
          `${courseName} ${entry.section ? `(شعبة ${entry.section})` : ""}`.trim();
        const location =
          entry.room || entry.location || "جامعة فلسطين التقنية - خضوري";
        const description = `المساق: ${courseName} (${baseCourseId})\nالشعبة: ${entry.section || "—"}\nالمدرس: ${entry.instructor || "غير محدد"}\nالقاعة: ${location}`;

        lines.push(
          "BEGIN:VEVENT",
          `UID:${uid}`,
          `DTSTAMP:${nowStamp}`,
          `DTSTART:${dtStart}`,
          `DTEND:${dtEnd}`,
          `RRULE:FREQ=WEEKLY;COUNT=${weeksCount}`,
          `SUMMARY:${escapeICSText(summary)}`,
          `LOCATION:${escapeICSText(location)}`,
          `DESCRIPTION:${escapeICSText(description)}`,
          "STATUS:CONFIRMED",
          "END:VEVENT",
        );
      }
    }
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function exportScheduleToICal(
  schedule: Record<string, ScheduleEntry | MultiBlockScheduleEntry>,
  semesterName: string,
  courses: Course[] | Map<string, { name: string }>,
  options: ICalExportOptions = {},
): void {
  const icsContent = buildScheduleICalContent(
    schedule,
    semesterName,
    courses,
    options,
  );
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const safeSemesterName = semesterName.replace(/[/\\?%*:|"<>]/g, "_").trim();
  link.download = `جدول_${safeSemesterName || "الدراسي"}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadScheduleImage(
  elementId: string,
  filename = "schedule.png",
): Promise<void> {
  const node = document.getElementById(elementId);
  if (!node) {
    throw new Error(`العنصر ${elementId} غير موجود في الصفحة`);
  }

  // Point 20: Code-splitting html-to-image via dynamic import
  const { toPng } = await import("html-to-image");

  const isDark =
    typeof document !== "undefined" &&
    (document.documentElement.classList.contains("dark") ||
      document.documentElement.getAttribute("data-theme") === "dark");
  const bgColor = isDark ? "#111827" : "#ffffff";

  const dataUrl = await toPng(node, {
    cacheBust: true,
    quality: 0.98,
    backgroundColor: bgColor,
    pixelRatio: 2,
  });

  const safeFilename =
    filename.replace(/[/\\?%*:|"<>]/g, "_").trim() || "schedule.png";
  const link = document.createElement("a");
  link.download = safeFilename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
