import type { Course, ScheduleEntry } from "../../../data";
import type { MultiBlockScheduleEntry } from "../../../core/sectionSwap";
import { parseTimeToMinutes } from "../../../core/scheduleTimeParser";
import { normalizeDayKey } from "../../../services/scheduleSolver";
import type {
  CatalogSection,
  GeneratedScheduleCourse,
} from "../../../services/scheduleSolver";

export const DAYS = [
  "السبت",
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
] as const;

export const DAY_KEYS = ["سب", "أح", "اث", "ثلا", "ار", "خمـ"] as const;

export const DAY_NAME_BY_KEY = new Map<string, string>(
  DAY_KEYS.map((key, index) => [key, DAYS[index] ?? key]),
);

export const GRID_START_MINUTES = 8 * 60; // 08:00 (480)
export const GRID_END_MINUTES = 18 * 60; // 18:00 (1080)
export const BASE_GRID_START_HOUR = 8;
export const BASE_GRID_END_HOUR = 18;
export const HOURS = Array.from({ length: 11 }, (_, i) => i + 8);

export const FILTER_DAY_OPTIONS = DAY_KEYS.map((key, index) => ({
  key,
  label: DAYS[index] ?? key,
}));

export function toDecimalHour(value: number | string | undefined): number {
  const mins = parseTimeToMinutes(value);
  if (mins !== null) return mins / 60;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 24 ? value / 60 : value;
  }
  return 8;
}

export function formatScheduleTime(hourOrMinutes: number): string {
  const decimalHour = toDecimalHour(hourOrMinutes);
  const totalMinutes = Math.round(decimalHour * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export interface CourseColorPalette {
  id: string;
  border: string;
  bg: string;
  text: string;
  badge: string;
  dot: string;
}

export const COURSE_COLOR_PALETTES: CourseColorPalette[] = [
  {
    id: "blue",
    border: "border-blue-500/80 dark:border-blue-400/80",
    bg: "bg-blue-500/12 dark:bg-blue-950/40",
    text: "text-blue-700 dark:text-blue-300",
    badge: "bg-blue-500/20 text-blue-800 dark:text-blue-200 border-blue-500/30",
    dot: "bg-blue-500",
  },
  {
    id: "emerald",
    border: "border-emerald-500/80 dark:border-emerald-400/80",
    bg: "bg-emerald-500/12 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    badge:
      "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-500/30",
    dot: "bg-emerald-500",
  },
  {
    id: "purple",
    border: "border-purple-500/80 dark:border-purple-400/80",
    bg: "bg-purple-500/12 dark:bg-purple-950/40",
    text: "text-purple-700 dark:text-purple-300",
    badge:
      "bg-purple-500/20 text-purple-800 dark:text-purple-200 border-purple-500/30",
    dot: "bg-purple-500",
  },
  {
    id: "amber",
    border: "border-amber-500/80 dark:border-amber-400/80",
    bg: "bg-amber-500/12 dark:bg-amber-950/40",
    text: "text-amber-800 dark:text-amber-300",
    badge:
      "bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/30",
    dot: "bg-amber-500",
  },
  {
    id: "rose",
    border: "border-rose-500/80 dark:border-rose-400/80",
    bg: "bg-rose-500/12 dark:bg-rose-950/40",
    text: "text-rose-700 dark:text-rose-300",
    badge: "bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-500/30",
    dot: "bg-rose-500",
  },
  {
    id: "cyan",
    border: "border-cyan-500/80 dark:border-cyan-400/80",
    bg: "bg-cyan-500/12 dark:bg-cyan-950/40",
    text: "text-cyan-800 dark:text-cyan-300",
    badge: "bg-cyan-500/20 text-cyan-900 dark:text-cyan-200 border-cyan-500/30",
    dot: "bg-cyan-500",
  },
  {
    id: "indigo",
    border: "border-indigo-500/80 dark:border-indigo-400/80",
    bg: "bg-indigo-500/12 dark:bg-indigo-950/40",
    text: "text-indigo-700 dark:text-indigo-300",
    badge:
      "bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 border-indigo-500/30",
    dot: "bg-indigo-500",
  },
  {
    id: "teal",
    border: "border-teal-500/80 dark:border-teal-400/80",
    bg: "bg-teal-500/12 dark:bg-teal-950/40",
    text: "text-teal-700 dark:text-teal-300",
    badge: "bg-teal-500/20 text-teal-800 dark:text-teal-200 border-teal-500/30",
    dot: "bg-teal-500",
  },
  {
    id: "orange",
    border: "border-orange-500/80 dark:border-orange-400/80",
    bg: "bg-orange-500/12 dark:bg-orange-950/40",
    text: "text-orange-800 dark:text-orange-300",
    badge:
      "bg-orange-500/20 text-orange-900 dark:text-orange-200 border-orange-500/30",
    dot: "bg-orange-500",
  },
  {
    id: "fuchsia",
    border: "border-fuchsia-500/80 dark:border-fuchsia-400/80",
    bg: "bg-fuchsia-500/12 dark:bg-fuchsia-950/40",
    text: "text-fuchsia-700 dark:text-fuchsia-300",
    badge:
      "bg-fuchsia-500/20 text-fuchsia-800 dark:text-fuchsia-200 border-fuchsia-500/30",
    dot: "bg-fuchsia-500",
  },
  {
    id: "lime",
    border: "border-lime-500/80 dark:border-lime-400/80",
    bg: "bg-lime-500/12 dark:bg-lime-950/40",
    text: "text-lime-800 dark:text-lime-300",
    badge: "bg-lime-500/20 text-lime-900 dark:text-lime-200 border-lime-500/30",
    dot: "bg-lime-500",
  },
  {
    id: "red",
    border: "border-red-500/80 dark:border-red-400/80",
    bg: "bg-red-500/12 dark:bg-red-950/40",
    text: "text-red-700 dark:text-red-300",
    badge: "bg-red-500/20 text-red-800 dark:text-red-200 border-red-500/30",
    dot: "bg-red-500",
  },
];

export const getCoursePalette = (
  courseCode: string,
  index?: number,
): CourseColorPalette => {
  const fallbackPalette = COURSE_COLOR_PALETTES[0] as CourseColorPalette;
  if (typeof index === "number" && index >= 0) {
    return (
      COURSE_COLOR_PALETTES[index % COURSE_COLOR_PALETTES.length] ??
      fallbackPalette
    );
  }
  let hash = 0;
  for (let i = 0; i < courseCode.length; i++) {
    hash = (hash * 31 + courseCode.charCodeAt(i)) >>> 0;
  }
  return (
    COURSE_COLOR_PALETTES[hash % COURSE_COLOR_PALETTES.length] ??
    fallbackPalette
  );
};

export interface EligibleCourseItem extends Course {
  sectionsCount: number;
  sections: CatalogSection[];
  recommendedSemester: string;
  isDesignatedSemester: boolean;
  isDesignatedYear: boolean;
}

export interface EligibleCourseGroup {
  id: string;
  title: string;
  courses: EligibleCourseItem[];
}

/**
 * Converts a generated solver schedule into canonical Record<courseId, ScheduleEntry>
 * iterating ALL blocks in section.blocks (never truncating multi-block courses to blocks[0]).
 */
export function buildScheduleEntriesFromGenerated(
  scheduleToAdopt: GeneratedScheduleCourse[],
): Record<string, ScheduleEntry> {
  const result: Record<string, MultiBlockScheduleEntry> = {};
  for (const item of scheduleToAdopt) {
    const rawBlocks = Array.isArray(item.section.blocks)
      ? item.section.blocks
      : [];
    const normalizedBlocks = rawBlocks.map((b) => {
      const canonicalDays = (b.days ?? []).map((d) => normalizeDayKey(d) ?? d);
      return {
        days: canonicalDays,
        start: toDecimalHour(b.start),
        end: toDecimalHour(b.end),
        startTime: formatScheduleTime(b.start),
        endTime: formatScheduleTime(b.end),
        rawTime: b.rawTime,
      };
    });

    const days = normalizedBlocks.flatMap((b) =>
      b.days.map((d) => DAY_NAME_BY_KEY.get(d) ?? d),
    );
    const uniqueDays = Array.from(new Set(days)).filter(Boolean);
    const primaryBlock = normalizedBlocks[0];

    result[item.courseCode] = {
      startTime: primaryBlock ? primaryBlock.startTime : "08:00",
      endTime: primaryBlock ? primaryBlock.endTime : "09:30",
      section: item.section.sec,
      instructor: item.section.instructor ?? "",
      room: item.section.room ?? "",
      days: uniqueDays,
      blocks: normalizedBlocks,
    };
  }
  return result;
}

export function formatSectionCapacityDisplay(
  capInfo: {
    registered: number | null;
    capacity: number | null;
    isFull: boolean;
    label?: string;
  },
  options?: { compact?: boolean; withUnit?: boolean },
): { text: string; title: string } {
  const hasCounts =
    typeof capInfo.registered === "number" &&
    Number.isFinite(capInfo.registered) &&
    typeof capInfo.capacity === "number" &&
    Number.isFinite(capInfo.capacity) &&
    capInfo.capacity > 0;
  if (hasCounts) {
    const ratio = `${capInfo.registered}/${capInfo.capacity}`;
    return {
      text: options?.withUnit ? `${ratio} طالب` : ratio,
      title: `العدد الحالي: ${capInfo.registered} من أصل ${capInfo.capacity} طالب`,
    };
  }
  const fallbackText = options?.compact
    ? capInfo.isFull
      ? "مغلق"
      : "غير محدد"
    : capInfo.isFull
      ? "مغلقة (غير محدد)"
      : "غير محدد";
  return {
    text: fallbackText,
    title: capInfo.label || fallbackText,
  };
}
